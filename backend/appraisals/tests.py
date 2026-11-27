from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from django.test import TestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient

from employees.models import Department, Designation, Employee
from payroll.models import PayrollPeriod, PayrollRecord
from payroll.services import process_payroll

from .models import Appraisal, AppraisalDecisionHistory, SalaryHistory
from .services import calculate_hike, current_salary_as_of


class AppraisalWorkflowTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        user_model = get_user_model()
        cls.hr = user_model.objects.create_user(username='appraisal-hr', is_staff=True)
        cls.other_hr = user_model.objects.create_user(username='appraisal-hr-two', is_staff=True)
        cls.employee_user = user_model.objects.create_user(username='appraisal-employee')
        department = Department.objects.create(name='People Operations')
        designation = Designation.objects.create(title='People Partner')
        cls.employee = Employee.objects.create(
            user=cls.employee_user, employee_id='APR-001', first_name='Riya', last_name='Sen',
            email='riya@example.com', department=department, designation=designation,
            hire_date='2022-01-01', date_of_birth='1991-01-01', address='Example Road',
        )

    def setUp(self):
        self.client = APIClient()
        self.client.force_authenticate(self.hr)

    def payload(self, **overrides):
        return {
            'employee': self.employee.pk,
            'appraisal_period': 'FY 2026-27',
            'current_salary': '40000.00',
            'performance_rating': '4.25',
            'hike_percentage': '10.00',
            'appraisal_remarks': 'Strong delivery.',
            'appraisal_date': '2026-04-01',
            'effective_date': '2026-04-01',
            **overrides,
        }

    def create_appraisal(self, **overrides):
        response = self.client.post(reverse('appraisal-list'), self.payload(**overrides), format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        return response.data

    def test_decimal_hike_calculation_and_zero_hike(self):
        self.assertEqual(calculate_hike(Decimal('40000.00'), Decimal('10.00')), (Decimal('4000.00'), Decimal('44000.00')))
        self.assertEqual(calculate_hike(Decimal('40000.00'), Decimal('0.00')), (Decimal('0.00'), Decimal('40000.00')))

    def test_negative_salary_and_invalid_percentage_are_rejected(self):
        for payload, field in [
            (self.payload(current_salary='-10.00'), 'current_salary'),
            (self.payload(hike_percentage='-1.00'), 'hike_percentage'),
            (self.payload(hike_percentage='100.01'), 'hike_percentage'),
            (self.payload(hike_percentage='abc'), 'hike_percentage'),
        ]:
            with self.subTest(field=field, value=payload[field]):
                response = self.client.post(reverse('appraisal-list'), payload, format='json')
                self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
                self.assertIn(field, response.data)

    def test_missing_or_invalid_employee_is_rejected(self):
        missing = self.client.post(reverse('appraisal-list'), self.payload(employee=''), format='json')
        nonexistent = self.client.post(reverse('appraisal-list'), self.payload(employee=99999), format='json')
        self.assertEqual(missing.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(nonexistent.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('employee', nonexistent.data)

    def test_create_calculates_and_records_pending_audit(self):
        data = self.create_appraisal()
        self.assertEqual(data['employee_id'], self.employee.employee_id)
        self.assertEqual(data['employee_name'], 'Riya Sen')
        self.assertEqual(data['hike_amount'], '4000.00')
        self.assertEqual(data['revised_salary'], '44000.00')
        self.assertEqual(data['decision'], Appraisal.Decision.PENDING)
        self.assertEqual(len(data['decision_history']), 1)
        self.assertEqual(data['decision_history'][0]['decision'], Appraisal.Decision.PENDING)

    def test_pending_appraisal_edit_recalculates_salary(self):
        data = self.create_appraisal()
        response = self.client.patch(reverse('appraisal-detail', args=[data['id']]), {
            'hike_percentage': '0.00',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        self.assertEqual(response.data['hike_amount'], '0.00')
        self.assertEqual(response.data['revised_salary'], '40000.00')

    def test_hold_reason_is_required_and_hold_is_audited(self):
        appraisal = self.create_appraisal()
        url = reverse('appraisal-decision', args=[appraisal['id']])
        missing = self.client.post(url, {'decision': 'on_hold'}, format='json')
        self.assertEqual(missing.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('hold_reason', missing.data)
        held = self.client.post(url, {'decision': 'on_hold', 'hold_reason': 'Waiting for review'}, format='json')
        self.assertEqual(held.status_code, status.HTTP_200_OK)
        self.assertEqual(held.data['decision'], 'on_hold')
        self.assertEqual(held.data['decision_history'][-1]['hold_reason'], 'Waiting for review')

    def test_approval_records_actor_audit_and_effective_salary(self):
        appraisal = self.create_appraisal()
        response = self.client.post(reverse('appraisal-decision', args=[appraisal['id']]), {
            'decision': 'approved', 'decision_remarks': 'Approved for next cycle.',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK, response.data)
        record = Appraisal.objects.get(pk=appraisal['id'])
        self.assertEqual(record.decision, Appraisal.Decision.APPROVED)
        self.assertEqual(record.decided_by, self.hr)
        self.assertIsNotNone(record.decided_at)
        self.assertEqual(record.salary_change.base_salary, Decimal('44000.00'))
        self.assertEqual(record.salary_change.created_by, self.hr)
        self.assertEqual(record.salary_change.effective_from.isoformat(), '2026-04-01')
        self.assertEqual(record.decision_history.count(), 2)
        self.assertEqual(record.decision_history.last().actor, self.hr)

    def test_duplicate_approval_is_rejected_and_does_not_add_history(self):
        appraisal = self.create_appraisal()
        url = reverse('appraisal-decision', args=[appraisal['id']])
        body = {'decision': 'approved', 'decision_remarks': 'Approved.'}
        self.assertEqual(self.client.post(url, body, format='json').status_code, status.HTTP_200_OK)
        duplicate = self.client.post(url, body, format='json')
        self.assertEqual(duplicate.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(AppraisalDecisionHistory.objects.filter(appraisal_id=appraisal['id']).count(), 2)
        self.assertEqual(SalaryHistory.objects.filter(source_appraisal_id=appraisal['id']).count(), 1)

    def test_rejection_is_final_and_audited(self):
        appraisal = self.create_appraisal()
        response = self.client.post(reverse('appraisal-decision', args=[appraisal['id']]), {
            'decision': 'rejected', 'decision_remarks': 'Rating did not meet the criteria.',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['decision'], 'rejected')
        self.assertEqual(response.data['decision_history'][-1]['remarks'], 'Rating did not meet the criteria.')
        self.assertFalse(SalaryHistory.objects.filter(source_appraisal_id=appraisal['id']).exists())

    def test_unauthorized_user_cannot_approve_or_list_appraisals(self):
        appraisal = self.create_appraisal()
        self.client.force_authenticate(self.employee_user)
        list_response = self.client.get(reverse('appraisal-list'))
        decision_response = self.client.post(reverse('appraisal-decision', args=[appraisal['id']]), {
            'decision': 'approved', 'decision_remarks': 'Unauthorized.',
        }, format='json')
        self.assertEqual(list_response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(decision_response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(Appraisal.objects.get(pk=appraisal['id']).decision, 'pending')

    def test_effective_salary_applies_to_future_payroll_only(self):
        prior_period = PayrollPeriod.objects.create(start_date='2026-02-01', end_date='2026-02-28')
        prior = PayrollRecord.objects.create(
            employee=self.employee, period=prior_period, basic_salary=Decimal('40000.00'),
            gross_salary=Decimal('40000.00'), net_salary=Decimal('40000.00'), status='approved',
            processed_by=self.hr, processed_at='2026-03-01T00:00:00Z',
            approved_by=self.other_hr, approved_at='2026-03-01T00:00:00Z',
        )
        future_period = PayrollPeriod.objects.create(start_date='2026-04-01', end_date='2026-04-30')
        draft_response = self.client.post(reverse('payroll-record-list'), {
            'employee': self.employee.pk, 'period': future_period.pk, 'basic_salary': '40000.00',
        }, format='json')
        self.assertEqual(draft_response.status_code, status.HTTP_201_CREATED, draft_response.data)
        appraisal = self.create_appraisal()
        approved = self.client.post(reverse('appraisal-decision', args=[appraisal['id']]), {
            'decision': 'approved', 'decision_remarks': 'Approved.',
        }, format='json')
        self.assertEqual(approved.status_code, status.HTTP_200_OK, approved.data)
        prior.refresh_from_db()
        self.assertEqual(prior.basic_salary, Decimal('40000.00'))
        processed = process_payroll(draft_response.data['id'], self.hr)
        self.assertEqual(processed.basic_salary, Decimal('44000.00'))

        before = PayrollPeriod.objects.create(start_date='2026-03-01', end_date='2026-03-31')
        after = PayrollPeriod.objects.create(start_date='2026-05-01', end_date='2026-05-31')
        before_response = self.client.post(reverse('payroll-record-list'), {
            'employee': self.employee.pk, 'period': before.pk, 'basic_salary': '40000.00',
        }, format='json')
        after_response = self.client.post(reverse('payroll-record-list'), {
            'employee': self.employee.pk, 'period': after.pk,
        }, format='json')
        self.assertEqual(before_response.status_code, status.HTTP_201_CREATED, before_response.data)
        self.assertEqual(before_response.data['basic_salary'], '40000.00')
        self.assertEqual(after_response.status_code, status.HTTP_201_CREATED, after_response.data)
        self.assertEqual(after_response.data['basic_salary'], '44000.00')

    def test_salary_as_of_date_uses_latest_effective_entry(self):
        record_data = self.create_appraisal()
        self.client.post(reverse('appraisal-decision', args=[record_data['id']]), {
            'decision': 'approved', 'decision_remarks': 'Approved.',
        }, format='json')
        self.assertEqual(current_salary_as_of(self.employee, '2026-03-31'), None)
        self.assertEqual(current_salary_as_of(self.employee, '2026-04-01'), Decimal('44000.00'))

    def test_database_rejects_duplicate_salary_effective_date(self):
        first = self.create_appraisal()
        self.client.post(reverse('appraisal-decision', args=[first['id']]), {'decision': 'approved', 'decision_remarks': 'First.'}, format='json')
        second = self.client.post(reverse('appraisal-list'), self.payload(
            appraisal_period='FY 2027-28', current_salary='44000.00',
        ), format='json')
        self.assertEqual(second.status_code, status.HTTP_201_CREATED)
        with self.assertRaises(IntegrityError), transaction.atomic():
            SalaryHistory.objects.create(
                employee=self.employee, base_salary=Decimal('45000.00'), effective_from='2026-04-01',
                source_appraisal_id=second.data['id'],
                created_by=self.hr,
            )

    def test_initial_salary_creation_and_appraisal_revision_preserve_history(self):
        response = self.client.post(reverse('salary-history-list'), {
            'employee': self.employee.pk, 'base_salary': '40000.00',
            'effective_from': '2026-01-01', 'remarks': 'Verified offer letter REF-1',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED, response.data)
        initial_id = response.data['id']
        self.assertEqual(response.data['entry_type'], 'initial')
        self.assertEqual(response.data['created_by'], self.hr.pk)
        self.assertEqual(response.data['employee_id'], self.employee.employee_id)
        self.assertIsNone(response.data['previous_salary'])
        self.assertEqual(current_salary_as_of(self.employee, '2026-03-31'), Decimal('40000.00'))
        appraisal = self.create_appraisal()
        decision = self.client.post(reverse('appraisal-decision', args=[appraisal['id']]), {
            'decision': 'approved', 'decision_remarks': 'Approved.',
        }, format='json')
        self.assertEqual(decision.status_code, status.HTTP_200_OK, decision.data)
        history = SalaryHistory.objects.filter(employee=self.employee).order_by('effective_from')
        self.assertEqual(history.count(), 2)
        self.assertEqual(history.first().pk, initial_id)
        self.assertEqual(history.last().source_appraisal_id, appraisal['id'])
        self.assertEqual(history.last().remarks, 'Approved.')

    def test_initial_salary_package_rolls_back_and_feeds_salary_history(self):
        from salary_components.models import SalaryComponent

        url = reverse('salary-history-list')
        values = {'employee': self.employee.pk, 'base_salary': '40000.00', 'effective_from': '2026-01-01'}
        allowance = {'component_type': 'allowance', 'name': 'Travel', 'amount': '1000.00'}
        deduction = {'component_type': 'deduction', 'name': 'Contribution', 'amount': '50000.00'}
        invalid = self.client.post(url, {
            **values, 'components': [allowance, deduction],
        }, format='json')
        self.assertEqual(invalid.status_code, 400, invalid.data)
        self.assertFalse(SalaryHistory.objects.filter(employee=self.employee).exists())
        self.assertFalse(SalaryComponent.objects.filter(employee=self.employee).exists())
        deduction['amount'] = '500.00'
        valid = self.client.post(url, {
            **values, 'components': [allowance, deduction],
        }, format='json')
        self.assertEqual(valid.status_code, 201, valid.data)
        self.assertEqual(SalaryComponent.objects.filter(employee=self.employee).count(), 2)
        self.assertEqual(current_salary_as_of(self.employee, '2026-01-01'), Decimal('40000.00'))

    def test_salary_assignment_revision_preserves_appraisal_and_component_history(self):
        from salary_components.models import SalaryComponent

        url = reverse('salary-history-list')
        base = {'employee': self.employee.pk, 'base_salary': '40000.00', 'effective_from': '2026-01-01'}
        allowance = {'component_type': 'allowance', 'name': 'Travel', 'amount': '1000.00'}
        original = self.client.post(url, {**base, 'components': [allowance]}, format='json')
        self.assertEqual(original.status_code, 201, original.data)
        appraisal = self.create_appraisal()
        approved = self.client.post(reverse('appraisal-decision', args=[appraisal['id']]), {
            'decision': 'approved', 'decision_remarks': 'Approved.',
        }, format='json')
        self.assertEqual(approved.status_code, 200, approved.data)
        revision = self.client.post(url, {
            **base, 'effective_from': '2026-05-01', 'base_salary': '46000.00',
            'is_assignment_revision': True, 'components': [{**allowance, 'amount': '1200.00'}],
        }, format='json')
        self.assertEqual(revision.status_code, 201, revision.data)
        self.assertEqual(revision.data['entry_type'], 'assignment_revision')
        self.assertEqual(revision.data['previous_salary'], '44000.00')
        self.assertEqual(current_salary_as_of(self.employee, '2026-04-30'), Decimal('44000.00'))
        self.assertEqual(current_salary_as_of(self.employee, '2026-05-01'), Decimal('46000.00'))
        rows = list(SalaryComponent.objects.filter(employee=self.employee).order_by('effective_start_date'))
        self.assertEqual(rows[0].effective_end_date.isoformat(), '2026-04-30')
        self.assertEqual(rows[1].amount, Decimal('1200.00'))

    def test_initial_salary_validation_duplicate_and_date_conflicts(self):
        url = reverse('salary-history-list')
        base = {'employee': self.employee.pk, 'base_salary': '40000.00', 'effective_from': '2026-01-01'}
        for values, field in [
            ({**base, 'base_salary': ''}, 'base_salary'),
            ({**base, 'base_salary': '-1.00'}, 'base_salary'),
            ({**base, 'effective_from': ''}, 'effective_from'),
        ]:
            response = self.client.post(url, values, format='json')
            self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
            self.assertIn(field, response.data)
        created = self.client.post(url, base, format='json')
        self.assertEqual(created.status_code, status.HTTP_201_CREATED, created.data)
        duplicate = self.client.post(url, base, format='json')
        self.assertEqual(duplicate.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('employee', duplicate.data)
        appraisal = self.create_appraisal(appraisal_date='2026-02-01', effective_date='2026-03-01')
        later = self.client.post(url, {**base, 'effective_from': '2026-04-01'}, format='json')
        self.assertEqual(later.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('employee', later.data)
        self.assertEqual(SalaryHistory.objects.filter(employee=self.employee).count(), 1)

    def test_initial_salary_drives_payroll_from_effective_date_without_touching_finalized_records(self):
        prior_period = PayrollPeriod.objects.create(start_date='2025-12-01', end_date='2025-12-31')
        finalized = PayrollRecord.objects.create(
            employee=self.employee, period=prior_period, basic_salary=Decimal('39000.00'),
            gross_salary=Decimal('39000.00'), net_salary=Decimal('39000.00'), status='paid',
            processed_by=self.hr, processed_at='2026-01-01T00:00:00Z',
            approved_by=self.hr, approved_at='2026-01-01T00:00:00Z',
            paid_by=self.hr, paid_at='2026-01-02T00:00:00Z',
        )
        created = self.client.post(reverse('salary-history-list'), {
            'employee': self.employee.pk, 'base_salary': '40000.00', 'effective_from': '2026-01-01',
        }, format='json')
        self.assertEqual(created.status_code, status.HTTP_201_CREATED, created.data)
        period = PayrollPeriod.objects.create(start_date='2026-01-01', end_date='2026-01-31')
        draft = self.client.post(reverse('payroll-record-list'), {
            'employee': self.employee.pk, 'period': period.pk,
        }, format='json')
        self.assertEqual(draft.status_code, status.HTTP_201_CREATED, draft.data)
        processed = process_payroll(draft.data['id'], self.hr)
        self.assertEqual(processed.basic_salary, Decimal('40000.00'))
        finalized.refresh_from_db()
        self.assertEqual(finalized.basic_salary, Decimal('39000.00'))

    def test_initial_salary_cannot_be_effective_after_an_existing_appraisal_revision(self):
        self.create_appraisal(appraisal_date='2026-01-01', effective_date='2026-03-01')
        response = self.client.post(reverse('salary-history-list'), {
            'employee': self.employee.pk, 'base_salary': '40000.00', 'effective_from': '2026-04-01',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('effective_from', response.data)
        self.assertFalse(SalaryHistory.objects.filter(employee=self.employee).exists())

    def test_employee_can_only_read_own_salary_history_and_cannot_create(self):
        self.client.post(reverse('salary-history-list'), {
            'employee': self.employee.pk, 'base_salary': '40000.00', 'effective_from': '2026-01-01',
        }, format='json')
        other_user = get_user_model().objects.create_user(username='salary-history-other')
        other = Employee.objects.create(
            user=other_user, employee_id='APR-002', first_name='Other', last_name='Person',
            email='other@example.com', department=self.employee.department,
            designation=self.employee.designation, hire_date='2022-01-01',
            date_of_birth='1991-01-01', address='Other Road',
        )
        self.client.force_authenticate(self.employee_user)
        response = self.client.get(reverse('salary-history-list'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data), 1)
        self.assertEqual(response.data[0]['employee'], self.employee.pk)
        denied = self.client.post(reverse('salary-history-list'), {
            'employee': other.pk, 'base_salary': '1.00', 'effective_from': '2026-01-01',
        }, format='json')
        self.assertEqual(denied.status_code, status.HTTP_403_FORBIDDEN)
