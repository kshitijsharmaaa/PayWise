from decimal import Decimal
from io import BytesIO
from zipfile import ZipFile

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from employees.models import Department, Designation, Employee
from salary_components.models import SalaryComponent
from leaves.models import LeaveRequest
from attendance.models import Attendance

from .models import PayrollAdjustment, PayrollDeductionRule, PayrollPeriod, PayrollRecord
from .services import (
    PayrollAuthorizationError,
    PayrollWorkflowError,
    approve_payroll,
    mark_payroll_paid,
    process_payroll,
)
from .payslips import render_payslip_pdf


class PayrollModelAndCalculationTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        user_model = get_user_model()
        cls.employee_user = user_model.objects.create_user(username='payroll-employee')
        cls.other_user = user_model.objects.create_user(username='payroll-other')
        cls.processor = user_model.objects.create_user(username='payroll-processor', is_staff=True)
        department = Department.objects.create(name='Payroll Ops')
        designation = Designation.objects.create(title='Payroll Analyst')
        cls.employee = Employee.objects.create(
            user=cls.employee_user,
            employee_id='PAY-001',
            department=department,
            designation=designation,
            hire_date='2024-01-01',
            date_of_birth='1990-01-01',
        )
        cls.other_employee = Employee.objects.create(
            user=cls.other_user,
            employee_id='PAY-002',
            department=department,
            designation=designation,
            hire_date='2024-01-01',
            date_of_birth='1992-01-01',
        )

    def make_period(self, **overrides):
        values = {'start_date': '2026-01-01', 'end_date': '2026-01-31'}
        values.update(overrides)
        return PayrollPeriod.objects.create(**values)

    def make_record(self, employee=None, period=None, basic='1000.00', **overrides):
        basic_salary = Decimal(basic)
        values = {
            'employee': employee or self.employee,
            'period': period or self.make_period(),
            'basic_salary': basic_salary,
            'total_allowances': Decimal('0.00'),
            'total_bonuses': Decimal('0.00'),
            'gross_salary': basic_salary,
            'total_deductions': Decimal('0.00'),
            'net_salary': basic_salary,
        }
        values.update(overrides)
        return PayrollRecord.objects.create(**values)

    def test_payroll_period_rejects_reversed_dates(self):
        period = PayrollPeriod(start_date='2026-02-01', end_date='2026-01-31')
        with self.assertRaises(ValidationError):
            period.full_clean()

    def test_approved_unpaid_leave_is_deducted_using_working_day_policy(self):
        from leaves.models import LeavePolicy
        LeavePolicy.objects.create(effective_from='2026-01-01', working_weekdays=[0, 1, 2, 3, 4], unpaid_leave_divisor='working_days')
        period = self.make_period(start_date='2026-02-01', end_date='2026-02-28')
        leave = LeaveRequest.objects.create(
            employee=self.employee, leave_type=LeaveRequest.LeaveType.UNPAID,
            start_date='2026-02-02', end_date='2026-02-03', reason='Personal unpaid leave',
            status=LeaveRequest.Status.APPROVED, reviewer=self.processor, reviewed_at=timezone.now(),
        )
        record = self.make_record(period=period, basic='20000.00')
        processed = process_payroll(record.pk, self.processor)
        # February 2026 has 20 configured weekdays, and the request covers two.
        self.assertEqual(processed.unpaid_leave_deduction, Decimal('2000.00'))
        self.assertEqual(processed.total_deductions, Decimal('2000.00'))
        self.assertEqual(processed.net_salary, Decimal('18000.00'))

    def test_effective_dated_configured_deduction_rules_are_eligible_and_snapshotted(self):
        PayrollDeductionRule.objects.create(
            code='pf-test', name='Configured retirement deduction', method='percentage', rate='10.0000',
            salary_base='basic', minimum_salary='1000.00', cap_amount='1500.00',
            eligible_employment_types=['full_time'], effective_from='2026-01-01',
        )
        period = self.make_period(start_date='2026-02-01', end_date='2026-02-28')
        record = self.make_record(period=period, basic='20000.00')
        processed = process_payroll(record.pk, self.processor)
        self.assertEqual(processed.statutory_deductions, Decimal('1500.00'))
        self.assertEqual(processed.total_deductions, Decimal('1500.00'))
        snapshot = processed.deduction_snapshots.get()
        self.assertEqual(snapshot.rule_code, 'pf-test')
        self.assertEqual(snapshot.amount, Decimal('1500.00'))

    def test_attendance_absence_and_half_day_apply_only_when_policy_enables_it(self):
        from leaves.models import LeavePolicy
        LeavePolicy.objects.create(
            effective_from='2026-01-01', working_weekdays=[0, 1, 2, 3, 4],
            unpaid_leave_divisor='working_days', deduct_attendance_absence=True,
        )
        period = self.make_period(start_date='2026-02-01', end_date='2026-02-28')
        Attendance.objects.create(employee=self.employee, attendance_date='2026-02-02', status='absent')
        Attendance.objects.create(employee=self.employee, attendance_date='2026-02-03', status='half_day')
        Attendance.objects.create(employee=self.employee, attendance_date='2026-02-07', status='absent')
        record = self.make_record(period=period, basic='20000.00')
        processed = process_payroll(record.pk, self.processor)
        self.assertEqual(processed.attendance_deduction, Decimal('1500.00'))
        self.assertEqual(processed.total_deductions, Decimal('1500.00'))

    def test_finalized_payslip_pdf_uses_actual_payroll_data_and_is_scoped(self):
        period = self.make_period()
        record = self.make_record(
            period=period, basic='25000.00', status=PayrollRecord.Status.APPROVED,
            processed_by=self.processor, processed_at=timezone.now(),
            approved_by=self.processor, approved_at=timezone.now(),
        )
        self.assertTrue(render_payslip_pdf(record).startswith(b'%PDF-1.4'))
        client = APIClient(); client.force_authenticate(self.employee_user)
        response = client.get(reverse('payroll-record-payslip', args=[record.pk]))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response['Content-Type'], 'application/pdf')
        self.assertTrue(response.content.startswith(b'%PDF-1.4'))
        staff_client = APIClient(); staff_client.force_authenticate(self.processor)
        archive = staff_client.get(reverse('payroll-period-payslips-zip', args=[period.pk]))
        self.assertEqual(archive.status_code, status.HTTP_200_OK)
        with ZipFile(BytesIO(archive.content)) as bundle:
            self.assertEqual(bundle.namelist(), ['PAY-001-2026-01-01.pdf'])

    def test_database_rejects_reversed_period_dates(self):
        with self.assertRaises(IntegrityError), transaction.atomic():
            PayrollPeriod.objects.create(start_date='2026-02-01', end_date='2026-01-31')

    def test_duplicate_employee_and_period_record_is_rejected(self):
        period = self.make_period()
        self.make_record(period=period)
        with self.assertRaises(IntegrityError), transaction.atomic():
            self.make_record(period=period)

    def test_negative_and_inconsistent_payroll_amounts_are_rejected(self):
        record = self.make_record()
        record.net_salary = Decimal('999.00')
        with self.assertRaises(ValidationError):
            record.full_clean()
        with self.assertRaises(IntegrityError), transaction.atomic():
            PayrollRecord.objects.create(
                employee=self.other_employee,
                period=record.period,
                basic_salary=Decimal('-1.00'),
                total_allowances=Decimal('0.00'),
                total_bonuses=Decimal('0.00'),
                gross_salary=Decimal('-1.00'),
                total_deductions=Decimal('0.00'),
                net_salary=Decimal('-1.00'),
            )

    def test_calculation_uses_decimal_allowances_deductions_and_adjustments(self):
        period = self.make_period()
        record = self.make_record(period=period, basic='1234.56')
        SalaryComponent.objects.create(
            employee=self.employee,
            component_type='allowance',
            name='Housing',
            amount=Decimal('100.25'),
            effective_start_date='2025-12-15',
            effective_end_date='2026-01-05',
        )
        SalaryComponent.objects.create(
            employee=self.employee,
            component_type='allowance',
            name='Inactive allowance',
            amount=Decimal('999.00'),
            is_active=False,
            effective_start_date='2026-01-01',
        )
        SalaryComponent.objects.create(
            employee=self.employee,
            component_type='deduction',
            name='Insurance',
            amount=Decimal('40.10'),
            effective_start_date='2026-01-20',
        )
        SalaryComponent.objects.create(
            employee=self.employee,
            component_type='allowance',
            name='Future component',
            amount=Decimal('700.00'),
            effective_start_date='2026-02-01',
        )
        PayrollAdjustment.objects.create(
            payroll_record=record,
            adjustment_type='bonus',
            amount=Decimal('50.05'),
            reason='Quarterly bonus',
            created_by=self.processor,
        )
        PayrollAdjustment.objects.create(
            payroll_record=record,
            adjustment_type='deduction',
            amount=Decimal('10.01'),
            reason='Equipment adjustment',
            created_by=self.processor,
        )

        processed = process_payroll(record.pk, self.processor)

        self.assertEqual(processed.total_allowances, Decimal('100.25'))
        self.assertEqual(processed.total_bonuses, Decimal('50.05'))
        self.assertEqual(processed.gross_salary, Decimal('1384.86'))
        self.assertEqual(processed.total_deductions, Decimal('50.11'))
        self.assertEqual(processed.net_salary, Decimal('1334.75'))
        self.assertEqual(processed.status, PayrollRecord.Status.PROCESSED)
        self.assertEqual(processed.processed_by, self.processor)
        self.assertIsNotNone(processed.processed_at)

    def test_processed_record_retains_snapshot_when_salary_component_changes(self):
        record = self.make_record()
        component = SalaryComponent.objects.create(
            employee=self.employee,
            component_type='allowance',
            name='Phone',
            amount=Decimal('25.00'),
            effective_start_date='2026-01-01',
        )
        processed = process_payroll(record.pk, self.processor)
        component.amount = Decimal('80.00')
        component.save(update_fields=['amount'])
        processed.refresh_from_db()
        self.assertEqual(processed.total_allowances, Decimal('25.00'))
        self.assertEqual(processed.net_salary, Decimal('1025.00'))
        with self.assertRaises(PayrollWorkflowError):
            process_payroll(record.pk, self.processor)

    def test_negative_net_payroll_cannot_be_processed(self):
        period = self.make_period()
        record = self.make_record(period=period, basic='25.00')
        SalaryComponent.objects.create(
            employee=self.employee,
            component_type='deduction',
            name='High deduction',
            amount=Decimal('30.00'),
            effective_start_date='2026-01-01',
        )
        with self.assertRaises(PayrollWorkflowError):
            process_payroll(record.pk, self.processor)
        record.refresh_from_db()
        self.assertEqual(record.status, PayrollRecord.Status.DRAFT)

    def test_transition_services_reject_ordinary_users(self):
        draft = self.make_record()
        processed = self.make_record(
            employee=self.other_employee,
            period=draft.period,
            status=PayrollRecord.Status.PROCESSED,
            processed_by=self.processor,
            processed_at=timezone.now(),
        )
        approved_period = self.make_period(
            start_date='2026-02-01',
            end_date='2026-02-28',
        )
        approved = self.make_record(
            period=approved_period,
            status=PayrollRecord.Status.APPROVED,
            processed_by=self.processor,
            processed_at=timezone.now(),
            approved_by=self.processor,
            approved_at=timezone.now(),
        )

        with self.assertRaises(PayrollAuthorizationError):
            process_payroll(draft.pk, self.employee_user)
        with self.assertRaises(PayrollAuthorizationError):
            approve_payroll(processed.pk, self.employee_user)
        with self.assertRaises(PayrollAuthorizationError):
            mark_payroll_paid(approved.pk, self.employee_user)

    def test_services_reject_invalid_status_transitions(self):
        draft = self.make_record()
        with self.assertRaises(PayrollWorkflowError):
            approve_payroll(draft.pk, self.processor)
        with self.assertRaises(PayrollWorkflowError):
            mark_payroll_paid(draft.pk, self.processor)


class PayrollAPITests(TestCase):
    @classmethod
    def setUpTestData(cls):
        user_model = get_user_model()
        cls.employee_user = user_model.objects.create_user(username='payroll-api-employee')
        cls.other_user = user_model.objects.create_user(username='payroll-api-other')
        cls.hr_one = user_model.objects.create_user(username='payroll-hr-one', is_staff=True)
        cls.hr_two = user_model.objects.create_user(username='payroll-hr-two', is_staff=True)
        department = Department.objects.create(name='Payroll API')
        designation = Designation.objects.create(title='Payroll API Analyst')
        cls.employee = Employee.objects.create(
            user=cls.employee_user,
            employee_id='PAPI-001',
            department=department,
            designation=designation,
            hire_date='2024-01-01',
            date_of_birth='1990-01-01',
        )
        cls.other_employee = Employee.objects.create(
            user=cls.other_user,
            employee_id='PAPI-002',
            department=department,
            designation=designation,
            hire_date='2024-01-01',
            date_of_birth='1992-01-01',
        )
        cls.period = PayrollPeriod.objects.create(
            start_date='2026-02-01',
            end_date='2026-02-28',
        )

    def setUp(self):
        self.client = APIClient()

    def create_record(self, employee=None, status_value='draft', **overrides):
        basic = Decimal('1000.00')
        fields = {
            'employee': employee or self.employee,
            'period': self.period,
            'basic_salary': basic,
            'total_allowances': Decimal('0.00'),
            'total_bonuses': Decimal('0.00'),
            'gross_salary': basic,
            'total_deductions': Decimal('0.00'),
            'net_salary': basic,
            'status': status_value,
        }
        if status_value in {'processed', 'approved', 'paid'}:
            fields.update(processed_by=self.hr_one, processed_at='2026-03-01T10:00:00Z')
        if status_value in {'approved', 'paid'}:
            fields.update(approved_by=self.hr_two, approved_at='2026-03-01T11:00:00Z')
        if status_value == 'paid':
            fields.update(paid_by=self.hr_two, paid_at='2026-03-02T10:00:00Z')
        fields.update(overrides)
        return PayrollRecord.objects.create(**fields)

    def test_payroll_endpoints_require_authentication(self):
        for url in [
            reverse('payroll-record-list'),
            reverse('payroll-period-list'),
            reverse('payroll-adjustment-list'),
        ]:
            with self.subTest(url=url):
                self.assertEqual(self.client.get(url).status_code, status.HTTP_401_UNAUTHORIZED)

    def test_employee_sees_only_own_approved_or_paid_payroll(self):
        own_approved = self.create_record(status_value='approved')
        self.create_record(employee=self.other_employee, status_value='paid')
        draft_period = PayrollPeriod.objects.create(
            start_date='2026-03-01',
            end_date='2026-03-31',
        )
        self.create_record(status_value='draft', period=draft_period)
        self.client.force_authenticate(self.employee_user)
        response = self.client.get(reverse('payroll-record-list'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual([row['id'] for row in response.data], [own_approved.pk])

    def test_employee_cannot_retrieve_another_employees_payroll(self):
        other_record = self.create_record(employee=self.other_employee, status_value='approved')
        self.client.force_authenticate(self.employee_user)
        response = self.client.get(reverse('payroll-record-detail', args=[other_record.pk]))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_employee_cannot_create_or_run_workflow_actions(self):
        record = self.create_record()
        self.client.force_authenticate(self.employee_user)
        create_response = self.client.post(
            reverse('payroll-record-list'),
            {
                'employee': self.employee.pk,
                'period': self.period.pk,
                'basic_salary': '1000.00',
            },
            format='json',
        )
        process_response = self.client.post(
            reverse('payroll-record-process', args=[record.pk])
        )
        self.assertEqual(create_response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(process_response.status_code, status.HTTP_403_FORBIDDEN)

    def test_staff_can_create_process_approve_and_mark_paid(self):
        self.client.force_authenticate(self.hr_one)
        create_response = self.client.post(
            reverse('payroll-record-list'),
            {
                'employee': self.employee.pk,
                'period': self.period.pk,
                'basic_salary': '1000.10',
            },
            format='json',
        )
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
        record_id = create_response.data['id']
        self.assertEqual(create_response.data['gross_salary'], '1000.10')
        process_response = self.client.post(
            reverse('payroll-record-process', args=[record_id])
        )
        self.assertEqual(process_response.status_code, status.HTTP_200_OK)
        self.assertEqual(process_response.data['status'], 'processed')
        self.assertEqual(process_response.data['processed_by'], self.hr_one.pk)
        self.assertIsNotNone(process_response.data['processed_at'])
        self.client.force_authenticate(self.hr_two)
        approve_response = self.client.post(
            reverse('payroll-record-approve', args=[record_id])
        )
        self.assertEqual(approve_response.status_code, status.HTTP_200_OK)
        self.assertEqual(approve_response.data['status'], 'approved')
        self.assertEqual(approve_response.data['approved_by'], self.hr_two.pk)
        self.assertIsNotNone(approve_response.data['approved_at'])
        paid_response = self.client.post(
            reverse('payroll-record-mark-paid', args=[record_id])
        )
        self.assertEqual(paid_response.status_code, status.HTTP_200_OK)
        self.assertEqual(paid_response.data['status'], 'paid')
        self.assertEqual(paid_response.data['paid_by'], self.hr_two.pk)
        self.assertIsNotNone(paid_response.data['paid_at'])

    def test_processer_cannot_approve_and_transitions_are_pending_only(self):
        self.client.force_authenticate(self.hr_one)
        record = self.create_record()
        paid_draft = self.client.post(
            reverse('payroll-record-mark-paid', args=[record.pk])
        )
        self.assertEqual(paid_draft.status_code, status.HTTP_400_BAD_REQUEST)
        approve_draft = self.client.post(
            reverse('payroll-record-approve', args=[record.pk])
        )
        self.assertEqual(approve_draft.status_code, status.HTTP_400_BAD_REQUEST)
        process_response = self.client.post(
            reverse('payroll-record-process', args=[record.pk])
        )
        self.assertEqual(process_response.status_code, status.HTTP_200_OK)
        self_approval = self.client.post(
            reverse('payroll-record-approve', args=[record.pk])
        )
        self.assertEqual(self_approval.status_code, status.HTTP_400_BAD_REQUEST)
        self.client.force_authenticate(self.hr_two)
        approved = self.client.post(reverse('payroll-record-approve', args=[record.pk]))
        self.assertEqual(approved.status_code, status.HTTP_200_OK)
        repeated = self.client.post(reverse('payroll-record-approve', args=[record.pk]))
        self.assertEqual(repeated.status_code, status.HTTP_400_BAD_REQUEST)

    def test_only_staff_can_manage_periods_and_adjustments(self):
        self.client.force_authenticate(self.employee_user)
        period_create = self.client.post(
            reverse('payroll-period-list'),
            {'start_date': '2026-03-01', 'end_date': '2026-03-31'},
            format='json',
        )
        adjustment_create = self.client.post(
            reverse('payroll-adjustment-list'),
            {
                'payroll_record': self.create_record().pk,
                'adjustment_type': 'bonus',
                'amount': '10.00',
                'reason': 'Bonus',
            },
            format='json',
        )
        self.assertEqual(period_create.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(adjustment_create.status_code, status.HTTP_403_FORBIDDEN)

    def test_adjustment_records_creator_and_cannot_change_after_processing(self):
        self.client.force_authenticate(self.hr_one)
        record = self.create_record()
        response = self.client.post(
            reverse('payroll-adjustment-list'),
            {
                'payroll_record': record.pk,
                'adjustment_type': 'bonus',
                'amount': '25.00',
                'reason': 'Spot bonus',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        adjustment = PayrollAdjustment.objects.get(pk=response.data['id'])
        self.assertEqual(adjustment.created_by, self.hr_one)
        self.client.post(reverse('payroll-record-process', args=[record.pk]))
        update_response = self.client.patch(
            reverse('payroll-adjustment-detail', args=[adjustment.pk]),
            {'amount': '30.00'},
            format='json',
        )
        self.assertEqual(update_response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_staff_can_create_update_and_delete_adjustments_while_draft(self):
        self.client.force_authenticate(self.hr_one)
        record = self.create_record()
        create_response = self.client.post(
            reverse('payroll-adjustment-list'),
            {
                'payroll_record': record.pk,
                'adjustment_type': 'bonus',
                'amount': '25.00',
                'reason': 'Spot bonus',
            },
            format='json',
        )
        self.assertEqual(create_response.status_code, status.HTTP_201_CREATED)
        adjustment_id = create_response.data['id']
        update_response = self.client.patch(
            reverse('payroll-adjustment-detail', args=[adjustment_id]),
            {'amount': '30.00', 'reason': 'Approved spot bonus'},
            format='json',
        )
        self.assertEqual(update_response.status_code, status.HTTP_200_OK)
        self.assertEqual(update_response.data['created_by'], self.hr_one.pk)
        delete_response = self.client.delete(
            reverse('payroll-adjustment-detail', args=[adjustment_id])
        )
        self.assertEqual(delete_response.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(PayrollAdjustment.objects.filter(pk=adjustment_id).exists())

    def test_no_adjustment_operation_succeeds_after_processing(self):
        self.client.force_authenticate(self.hr_one)
        record = self.create_record()
        adjustment = PayrollAdjustment.objects.create(
            payroll_record=record,
            adjustment_type='bonus',
            amount=Decimal('25.00'),
            reason='Spot bonus',
            created_by=self.hr_one,
        )
        self.client.post(reverse('payroll-record-process', args=[record.pk]))

        create_response = self.client.post(
            reverse('payroll-adjustment-list'),
            {
                'payroll_record': record.pk,
                'adjustment_type': 'deduction',
                'amount': '5.00',
                'reason': 'Late correction',
            },
            format='json',
        )
        update_response = self.client.patch(
            reverse('payroll-adjustment-detail', args=[adjustment.pk]),
            {'amount': '30.00'},
            format='json',
        )
        delete_response = self.client.delete(
            reverse('payroll-adjustment-detail', args=[adjustment.pk])
        )

        self.assertEqual(create_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(update_response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(delete_response.status_code, status.HTTP_400_BAD_REQUEST)
        adjustment.refresh_from_db()
        self.assertEqual(adjustment.amount, Decimal('25.00'))
