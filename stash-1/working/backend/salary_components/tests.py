from decimal import Decimal
from concurrent.futures import ThreadPoolExecutor
from datetime import date
from threading import Barrier
from unittest import skipUnless

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError, close_old_connections, connection, transaction
from django.test import TestCase, TransactionTestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient

from employees.models import Department, Designation, Employee
from .models import SalaryAssignment, SalaryComponent
from .services import create_salary_component, update_salary_component


class SalaryComponentValidationTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        user_model = get_user_model()
        user = user_model.objects.create_user(username='salary-validation')
        department = Department.objects.create(name='Payroll')
        designation = Designation.objects.create(title='Analyst')
        cls.employee = Employee.objects.create(
            user=user,
            employee_id='SAL-001',
            department=department,
            designation=designation,
            hire_date='2024-01-01',
            date_of_birth='1990-01-01',
        )

    def component(self, **overrides):
        values = {
            'employee': self.employee,
            'component_type': SalaryComponent.ComponentType.ALLOWANCE,
            'name': 'Transport',
            'amount': Decimal('100.00'),
            'effective_start_date': '2026-01-01',
        }
        values.update(overrides)
        return SalaryComponent(**values)

    def test_amount_must_be_positive(self):
        with self.assertRaises(ValidationError):
            self.component(amount=Decimal('0')).full_clean()

    def test_component_type_must_be_valid(self):
        with self.assertRaises(ValidationError):
            self.component(component_type='bonus').full_clean()

    def test_end_date_cannot_precede_start_date(self):
        with self.assertRaises(ValidationError):
            self.component(effective_end_date='2025-12-31').full_clean()

    def test_active_duplicate_periods_cannot_overlap(self):
        SalaryComponent.objects.create(
            **{
                'employee': self.employee,
                'component_type': SalaryComponent.ComponentType.ALLOWANCE,
                'name': 'Transport',
                'amount': Decimal('100.00'),
                'effective_start_date': '2026-01-01',
                'effective_end_date': '2026-06-30',
            }
        )
        with self.assertRaises(ValidationError):
            self.component(effective_start_date='2026-06-30').full_clean()

    def test_non_overlapping_periods_are_allowed(self):
        SalaryComponent.objects.create(
            employee=self.employee,
            component_type=SalaryComponent.ComponentType.ALLOWANCE,
            name='Transport',
            amount=Decimal('100.00'),
            effective_start_date='2026-01-01',
            effective_end_date='2026-06-30',
        )
        self.component(effective_start_date='2026-07-01').full_clean()

    def test_open_ended_active_component_blocks_later_overlap_case_insensitively(self):
        SalaryComponent.objects.create(
            employee=self.employee,
            component_type=SalaryComponent.ComponentType.ALLOWANCE,
            name='Transport',
            amount=Decimal('100.00'),
            effective_start_date='2026-01-01',
        )
        with self.assertRaises(ValidationError) as error:
            self.component(name='tRaNsPoRt', effective_start_date='2028-01-01').full_clean()
        self.assertIn('name', error.exception.message_dict)

    def test_update_excludes_component_itself_from_overlap_check(self):
        component = SalaryComponent.objects.create(
            employee=self.employee,
            component_type=SalaryComponent.ComponentType.ALLOWANCE,
            name='Transport',
            amount=Decimal('100.00'),
            effective_start_date='2026-01-01',
            effective_end_date='2026-06-30',
        )
        component.amount = Decimal('125.00')
        component.full_clean()

    def test_different_name_or_component_type_does_not_conflict(self):
        SalaryComponent.objects.create(
            employee=self.employee,
            component_type=SalaryComponent.ComponentType.ALLOWANCE,
            name='Transport',
            amount=Decimal('100.00'),
            effective_start_date='2026-01-01',
            effective_end_date='2026-06-30',
        )
        self.component(name='Commuter', effective_start_date='2026-03-01').full_clean()
        self.component(
            component_type=SalaryComponent.ComponentType.DEDUCTION,
            effective_start_date='2026-03-01',
        ).full_clean()

    def test_inactive_component_does_not_block_new_active_component(self):
        SalaryComponent.objects.create(
            employee=self.employee,
            component_type=SalaryComponent.ComponentType.ALLOWANCE,
            name='Transport',
            amount=Decimal('100.00'),
            is_active=False,
            effective_start_date='2026-01-01',
        )
        self.component(effective_start_date='2026-03-01').full_clean()

    def test_salary_assignment_rejects_overlapping_periods_and_negative_db_amount(self):
        SalaryAssignment.objects.create(
            employee=self.employee,
            basic_salary=Decimal('25000.00'),
            effective_start_date='2026-01-01',
            effective_end_date='2026-06-30',
        )
        with self.assertRaises(ValidationError):
            SalaryAssignment(
                employee=self.employee,
                basic_salary=Decimal('26000.00'),
                effective_start_date='2026-06-30',
            ).full_clean()
        with self.assertRaises(IntegrityError), transaction.atomic():
            SalaryAssignment.objects.create(
                employee=self.employee,
                basic_salary=Decimal('-1.00'),
                effective_start_date='2026-07-01',
            )

    def test_database_rejects_invalid_amount(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            SalaryComponent.objects.create(
                employee=self.employee,
                component_type='allowance',
                name='Invalid',
                amount=Decimal('-1.00'),
                effective_start_date='2026-01-01',
            )


class SalaryComponentAPITests(TestCase):
    @classmethod
    def setUpTestData(cls):
        user_model = get_user_model()
        cls.owner = user_model.objects.create_user(username='salary-owner')
        cls.other_user = user_model.objects.create_user(username='salary-other')
        cls.staff = user_model.objects.create_user(username='salary-hr', is_staff=True)
        department = Department.objects.create(name='Compensation')
        designation = Designation.objects.create(title='Coordinator')
        cls.employee = Employee.objects.create(
            user=cls.owner,
            employee_id='SAL-101',
            department=department,
            designation=designation,
            hire_date='2024-01-01',
            date_of_birth='1990-01-01',
        )
        cls.other_employee = Employee.objects.create(
            user=cls.other_user,
            employee_id='SAL-102',
            department=department,
            designation=designation,
            hire_date='2024-01-01',
            date_of_birth='1992-01-01',
        )
        cls.component = SalaryComponent.objects.create(
            employee=cls.employee,
            component_type='allowance',
            name='Housing',
            amount=Decimal('500.00'),
            effective_start_date='2026-01-01',
        )
        cls.other_component = SalaryComponent.objects.create(
            employee=cls.other_employee,
            component_type='deduction',
            name='Insurance',
            amount=Decimal('50.00'),
            effective_start_date='2026-01-01',
        )

    def setUp(self):
        self.client = APIClient()

    def test_unauthenticated_access_is_rejected(self):
        response = self.client.get(reverse('salary-component-list'))
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_employee_list_is_scoped_to_own_components(self):
        self.client.force_authenticate(self.owner)
        response = self.client.get(reverse('salary-component-list'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual([row['id'] for row in response.data], [self.component.pk])

    def test_employee_cannot_retrieve_another_employees_component(self):
        self.client.force_authenticate(self.owner)
        response = self.client.get(
            reverse('salary-component-detail', args=[self.other_component.pk])
        )
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_employee_cannot_create_update_or_deactivate_components(self):
        self.client.force_authenticate(self.owner)
        create_response = self.client.post(
            reverse('salary-component-list'),
            {
                'employee': self.employee.pk,
                'component_type': 'allowance',
                'name': 'Meal',
                'amount': '25.00',
                'effective_start_date': '2026-01-01',
            },
            format='json',
        )
        update_response = self.client.patch(
            reverse('salary-component-detail', args=[self.component.pk]),
            {'amount': '750.00'},
            format='json',
        )
        deactivate_response = self.client.post(
            reverse('salary-component-deactivate', args=[self.component.pk])
        )
        self.component.refresh_from_db()
        self.assertEqual(create_response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(update_response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(deactivate_response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.component.amount, Decimal('500.00'))
        self.assertTrue(self.component.is_active)

    def test_staff_can_create_update_and_deactivate_components(self):
        self.client.force_authenticate(self.staff)
        create_response = self.client.post(
            reverse('salary-component-list'),
            {
                'employee': self.other_employee.pk,
                'component_type': 'allowance',
                'name': 'Meal',
                'amount': '25.00',
                'effective_start_date': '2026-01-01',
            },
            format='json',
        )
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
        update_response = self.client.patch(
            reverse('salary-component-detail', args=[self.component.pk]),
            {'amount': '750.00'},
            format='json',
        )
        self.assertEqual(update_response.status_code, status.HTTP_200_OK)
        deactivate_response = self.client.post(
            reverse('salary-component-deactivate', args=[self.component.pk])
        )
        self.assertEqual(deactivate_response.status_code, status.HTTP_200_OK)
        self.component.refresh_from_db()
        self.assertFalse(self.component.is_active)

    def test_overlapping_component_returns_clear_api_validation_error(self):
        self.client.force_authenticate(self.staff)
        response = self.client.post(
            reverse('salary-component-list'),
            {
                'employee': self.employee.pk,
                'component_type': 'allowance',
                'name': 'hOuSiNg',
                'amount': '700.00',
                'effective_start_date': '2027-01-01',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('name', response.data)
        self.assertIn('overlapping effective period', str(response.data['name']))

    def test_delete_is_not_supported(self):
        self.client.force_authenticate(self.staff)
        response = self.client.delete(
            reverse('salary-component-detail', args=[self.component.pk])
        )
        self.assertEqual(response.status_code, status.HTTP_405_METHOD_NOT_ALLOWED)


@skipUnless(connection.vendor == 'postgresql', 'PostgreSQL row-lock concurrency test')
class SalaryComponentPostgreSQLConcurrencyTests(TransactionTestCase):
    reset_sequences = True

    def setUp(self):
        user = get_user_model().objects.create_user(username='salary-concurrency-hr', is_staff=True)
        department = Department.objects.create(name='Concurrency')
        designation = Designation.objects.create(title='Concurrency Analyst')
        self.employee = Employee.objects.create(
            user=user,
            employee_id='SAL-CONCURRENT',
            department=department,
            designation=designation,
            hire_date='2024-01-01',
            date_of_birth='1990-01-01',
        )

    def test_same_employee_concurrent_overlaps_only_allow_one_insert(self):
        barrier = Barrier(2)

        def create_component(amount):
            close_old_connections()
            try:
                barrier.wait(timeout=10)
                create_salary_component({
                    'employee': self.employee,
                    'component_type': SalaryComponent.ComponentType.ALLOWANCE,
                    'name': 'Transit',
                    'amount': Decimal(amount),
                    'is_active': True,
                    'effective_start_date': '2026-01-01',
                    'effective_end_date': None,
                    'description': '',
                })
                return 'created'
            except ValidationError:
                return 'overlap-rejected'
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as executor:
            results = list(executor.map(create_component, ['100.00', '200.00']))

        self.assertCountEqual(results, ['created', 'overlap-rejected'])
        self.assertEqual(
            SalaryComponent.objects.filter(
                employee=self.employee,
                component_type=SalaryComponent.ComponentType.ALLOWANCE,
                name__iexact='Transit',
                is_active=True,
            ).count(),
            1,
        )

    def test_same_employee_concurrent_updates_cannot_create_an_overlap(self):
        first = SalaryComponent.objects.create(
            employee=self.employee,
            component_type=SalaryComponent.ComponentType.ALLOWANCE,
            name='Transit',
            amount=Decimal('100.00'),
            effective_start_date='2026-01-01',
            effective_end_date='2026-06-30',
        )
        second = SalaryComponent.objects.create(
            employee=self.employee,
            component_type=SalaryComponent.ComponentType.ALLOWANCE,
            name='transit',
            amount=Decimal('200.00'),
            effective_start_date='2026-08-01',
        )
        barrier = Barrier(2)

        def update_component(component_id, new_date_field, new_date):
            close_old_connections()
            try:
                barrier.wait(timeout=10)
                update_salary_component(component_id, {new_date_field: new_date})
                return 'updated'
            except ValidationError:
                return 'overlap-rejected'
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as executor:
            results = list(executor.map(
                lambda args: update_component(*args),
                [
                    (first.pk, 'effective_end_date', '2026-07-15'),
                    (second.pk, 'effective_start_date', '2026-07-10'),
                ],
            ))

        self.assertCountEqual(results, ['updated', 'overlap-rejected'])
        first.refresh_from_db()
        second.refresh_from_db()
        self.assertFalse(
            first.effective_start_date <= second.effective_start_date
            and (first.effective_end_date is None or first.effective_end_date >= second.effective_start_date)
        )


class SalaryAssignmentAPITests(TestCase):
    @classmethod
    def setUpTestData(cls):
        user_model = get_user_model()
        cls.owner = user_model.objects.create_user(username='assignment-owner')
        cls.other_user = user_model.objects.create_user(username='assignment-other')
        cls.staff = user_model.objects.create_user(username='assignment-hr', is_staff=True)
        department = Department.objects.create(name='Salary Assignment')
        designation = Designation.objects.create(title='Salary Analyst')
        cls.employee = Employee.objects.create(
            user=cls.owner,
            employee_id='ASSIGN-001',
            department=department,
            designation=designation,
            hire_date='2024-01-01',
            date_of_birth='1990-01-01',
        )
        cls.other_employee = Employee.objects.create(
            user=cls.other_user,
            employee_id='ASSIGN-002',
            department=department,
            designation=designation,
            hire_date='2024-01-01',
            date_of_birth='1992-01-01',
        )

    def setUp(self):
        self.client = APIClient()

    def payload(self, employee=None, **overrides):
        data = {
            'employee': (employee or self.employee).pk,
            'basic_salary': '25000.00',
            'effective_start_date': '2026-01-01',
            'components': [
                {'component_type': 'allowance', 'name': 'Housing', 'amount': '5000.50'},
                {'component_type': 'deduction', 'name': 'Insurance', 'amount': '1250.25'},
            ],
        }
        data.update(overrides)
        return data

    def test_unauthenticated_access_is_rejected(self):
        response = self.client.get(reverse('salary-assignment-list'))
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_hr_assignment_persists_and_saves_components_atomically(self):
        self.client.force_authenticate(self.staff)
        response = self.client.post(reverse('salary-assignment-list'), self.payload(), format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        assignment = SalaryAssignment.objects.get(pk=response.data['id'])
        self.assertEqual(assignment.basic_salary, Decimal('25000.00'))
        self.assertEqual(
            list(SalaryComponent.objects.filter(employee=self.employee).values_list('amount', flat=True)),
            [Decimal('5000.50'), Decimal('1250.25')],
        )

    def test_invalid_net_salary_rolls_back_assignment_and_components(self):
        self.client.force_authenticate(self.staff)
        response = self.client.post(
            reverse('salary-assignment-list'),
            self.payload(components=[{'component_type': 'deduction', 'name': 'Large', 'amount': '30000.00'}]),
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(SalaryAssignment.objects.filter(employee=self.employee).exists())
        self.assertFalse(SalaryComponent.objects.filter(employee=self.employee).exists())

    def test_negative_basic_salary_is_rejected(self):
        self.client.force_authenticate(self.staff)
        response = self.client.post(
            reverse('salary-assignment-list'),
            self.payload(basic_salary='-1.00', components=[]),
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(SalaryAssignment.objects.filter(employee=self.employee).exists())

    def test_employee_cannot_assign_or_revise_salary(self):
        self.client.force_authenticate(self.owner)
        response = self.client.post(reverse('salary-assignment-list'), self.payload(), format='json')
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_employee_only_lists_and_retrieves_own_assignment(self):
        own = SalaryAssignment.objects.create(
            employee=self.employee,
            basic_salary=Decimal('25000.00'),
            effective_start_date='2026-01-01',
        )
        other = SalaryAssignment.objects.create(
            employee=self.other_employee,
            basic_salary=Decimal('30000.00'),
            effective_start_date='2026-01-01',
        )
        self.client.force_authenticate(self.owner)
        response = self.client.get(reverse('salary-assignment-list'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual([row['id'] for row in response.data], [own.pk])
        self.assertEqual(
            self.client.get(reverse('salary-assignment-detail', args=[own.pk])).status_code,
            status.HTTP_200_OK,
        )
        self.assertEqual(
            self.client.get(reverse('salary-assignment-detail', args=[other.pk])).status_code,
            status.HTTP_404_NOT_FOUND,
        )

    def test_new_revision_closes_previous_period_without_overwriting_it(self):
        self.client.force_authenticate(self.staff)
        first = self.client.post(
            reverse('salary-assignment-list'),
            self.payload(components=[{'component_type': 'allowance', 'name': 'Housing', 'amount': '5000.50'}]),
            format='json',
        )
        second = self.client.post(
            reverse('salary-assignment-list'),
            self.payload(
                basic_salary='28000.00',
                effective_start_date='2026-07-01',
                components=[{'component_type': 'allowance', 'name': 'Housing', 'amount': '6000.50'}],
            ),
            format='json',
        )
        self.assertEqual(first.status_code, status.HTTP_201_CREATED, first.data)
        self.assertEqual(second.status_code, status.HTTP_201_CREATED, second.data)
        original = SalaryAssignment.objects.get(pk=first.data['id'])
        self.assertEqual(original.basic_salary, Decimal('25000.00'))
        self.assertEqual(original.effective_end_date, date(2026, 6, 30))
        self.assertEqual(SalaryAssignment.objects.get(pk=second.data['id']).basic_salary, Decimal('28000.00'))
        old_component = SalaryComponent.objects.get(employee=self.employee, effective_start_date='2026-01-01')
        new_component = SalaryComponent.objects.get(employee=self.employee, effective_start_date='2026-07-01')
        self.assertEqual(old_component.effective_end_date, date(2026, 6, 30))
        self.assertEqual(old_component.amount, Decimal('5000.50'))
        self.assertEqual(new_component.amount, Decimal('6000.50'))
