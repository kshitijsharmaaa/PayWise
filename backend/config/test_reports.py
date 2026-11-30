from datetime import date
from decimal import Decimal
from io import BytesIO
from zipfile import ZipFile

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from appraisals.models import Appraisal, SalaryHistory
from attendance.models import Attendance
from employees.models import Department, Designation, Employee
from leaves.models import LeaveRequest
from payroll.models import PayrollPeriod, PayrollRecord
from salary_components.models import SalaryComponent


class ReportsOverviewApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        user_model = get_user_model()
        cls.hr = user_model.objects.create_user(username='report-hr', is_staff=True)
        cls.employee_user = user_model.objects.create_user(username='report-employee')
        cls.other_user = user_model.objects.create_user(username='report-other')
        cls.no_profile_user = user_model.objects.create_user(username='report-no-profile')
        cls.department = Department.objects.create(name='Reports Engineering')
        cls.other_department = Department.objects.create(name='Reports Finance')
        cls.designation = Designation.objects.create(title='Reports Analyst', department=cls.department)
        cls.employee = Employee.objects.create(
            user=cls.employee_user, employee_id='RPT-001', department=cls.department,
            designation=cls.designation, hire_date=date(2023, 1, 1),
            date_of_birth=date(1990, 1, 1), address='Report Road',
        )
        cls.other_employee = Employee.objects.create(
            user=cls.other_user, employee_id='RPT-002', department=cls.other_department,
            designation=cls.designation, hire_date=date(2023, 1, 1),
            date_of_birth=date(1991, 1, 1), address='Other Road',
        )

    def setUp(self):
        self.client = APIClient()
        self.url = reverse('reports-overview')

    def make_period(self, start='2026-01-01', end='2026-01-31'):
        return PayrollPeriod.objects.create(start_date=start, end_date=end)

    def make_payroll(self, employee, period, status_value, basic, allowances, deductions):
        gross = Decimal(basic) + Decimal(allowances)
        status_fields = {}
        if status_value in {PayrollRecord.Status.PROCESSED, PayrollRecord.Status.APPROVED, PayrollRecord.Status.PAID}:
            status_fields.update(processed_by=self.hr, processed_at=timezone.now())
        if status_value in {PayrollRecord.Status.APPROVED, PayrollRecord.Status.PAID}:
            status_fields.update(approved_by=self.hr, approved_at=timezone.now())
        if status_value == PayrollRecord.Status.PAID:
            status_fields.update(paid_by=self.hr, paid_at=timezone.now())
        return PayrollRecord.objects.create(
            employee=employee, period=period, basic_salary=Decimal(basic),
            total_allowances=Decimal(allowances), total_bonuses=Decimal('0.00'),
            gross_salary=gross, total_deductions=Decimal(deductions),
            net_salary=gross - Decimal(deductions), status=status_value, **status_fields,
        )

    def test_unauthenticated_and_unprofiled_users_are_denied(self):
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_401_UNAUTHORIZED)
        self.client.force_authenticate(self.no_profile_user)
        self.assertEqual(self.client.get(self.url).status_code, status.HTTP_403_FORBIDDEN)

    def test_csv_export_returns_real_scoped_payroll_rows(self):
        period = self.make_period()
        self.make_payroll(self.employee, period, PayrollRecord.Status.PAID, '40000.00', '0.00', '100.00')
        self.make_payroll(self.other_employee, period, PayrollRecord.Status.PAID, '70000.00', '0.00', '200.00')
        export_url = reverse('reports-export')
        self.client.force_authenticate(self.employee_user)
        response = self.client.get(export_url, {'type': 'payroll'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        body = response.content.decode('utf-8-sig')
        self.assertIn('RPT-001', body)
        self.assertNotIn('RPT-002', body)
        self.assertIn('Unpaid leave deduction', body)

    def test_excel_export_is_a_valid_openxml_workbook(self):
        period = self.make_period()
        self.make_payroll(self.employee, period, PayrollRecord.Status.PAID, '40000.00', '0.00', '100.00')
        self.client.force_authenticate(self.hr)
        response = self.client.get(reverse('reports-export-xlsx'), {'type': 'payroll'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response['Content-Type'], 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        with ZipFile(BytesIO(response.content)) as workbook:
            self.assertIn('xl/worksheets/sheet1.xml', workbook.namelist())
            self.assertIsNone(workbook.testzip())

    def test_empty_datasets_return_zero_values(self):
        self.client.force_authenticate(self.hr)
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['employee_count'], 2)
        self.assertEqual(len(response.data['department_distribution']), 2)
        self.assertEqual(response.data['payroll']['summary']['gross'], Decimal('0.00'))
        self.assertEqual(response.data['leave']['by_status']['approved'], 0)
        self.assertEqual(response.data['appraisals']['total'], 0)

    def test_date_and_department_filters_apply_to_report_querysets(self):
        Attendance.objects.create(employee=self.employee, attendance_date='2026-01-10', status='present')
        Attendance.objects.create(employee=self.employee, attendance_date='2026-02-10', status='late')
        LeaveRequest.objects.create(
            employee=self.employee, leave_type='annual', start_date='2026-01-09', end_date='2026-01-12',
            reason='Approved time off', status='approved', reviewer=self.hr, reviewed_at=timezone.now(),
        )
        LeaveRequest.objects.create(
            employee=self.other_employee, leave_type='sick', start_date='2026-01-10', end_date='2026-01-10',
            reason='Other employee leave',
        )
        self.client.force_authenticate(self.hr)
        response = self.client.get(self.url, {
            'start_date': '2026-01-10', 'end_date': '2026-01-10',
            'department': self.department.pk,
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['employee_count'], 1)
        self.assertEqual(response.data['attendance']['total_records'], 1)
        self.assertEqual(response.data['leave']['total_requests'], 1)
        self.assertEqual(response.data['leave']['approved_days'], 0.0)

    def test_payroll_summary_uses_only_final_backend_values_and_respects_period_department(self):
        first_period = self.make_period()
        second_period = self.make_period('2026-02-01', '2026-02-28')
        self.make_payroll(self.employee, first_period, PayrollRecord.Status.APPROVED, '40000.00', '5000.00', '2500.00')
        self.make_payroll(self.other_employee, first_period, PayrollRecord.Status.PAID, '30000.00', '2000.00', '1000.00')
        self.make_payroll(self.employee, second_period, PayrollRecord.Status.DRAFT, '50000.00', '0.00', '0.00')
        self.client.force_authenticate(self.hr)
        response = self.client.get(self.url, {
            'payroll_period': first_period.pk,
            'department': self.department.pk,
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        summary = response.data['payroll']['summary']
        self.assertEqual(summary['record_count'], 1)
        self.assertEqual(summary['gross'], Decimal('45000.00'))
        self.assertEqual(summary['deductions'], Decimal('2500.00'))
        self.assertEqual(summary['net'], Decimal('42500.00'))
        self.assertEqual(len(response.data['payroll']['trend']), 1)

    def test_leave_and_appraisal_aggregations_exclude_unreviewed_salary_data_from_payroll(self):
        period = self.make_period()
        self.make_payroll(self.employee, period, PayrollRecord.Status.APPROVED, '40000.00', '0.00', '0.00')
        LeaveRequest.objects.create(
            employee=self.employee, leave_type='annual', start_date='2026-01-05', end_date='2026-01-06',
            reason='Pending leave', status='pending',
        )
        LeaveRequest.objects.create(
            employee=self.employee, leave_type='sick', start_date='2026-01-10', end_date='2026-01-10',
            reason='Rejected leave', status='rejected', reviewer=self.hr, reviewed_at=timezone.now(),
        )
        appraisal = Appraisal.objects.create(
            employee=self.employee, appraisal_period='FY26', current_salary=Decimal('40000.00'),
            performance_rating=Decimal('4.00'), hike_percentage=Decimal('10.00'),
            hike_amount=Decimal('4000.00'), revised_salary=Decimal('44000.00'),
            approved_hike_percentage=Decimal('10.00'), approved_revised_salary=Decimal('44000.00'),
            decision=Appraisal.Decision.APPROVED, appraisal_date='2026-01-01', effective_date='2026-02-01',
            created_by=self.hr, decided_by=self.hr, decided_at=timezone.now(),
        )
        SalaryHistory.objects.create(
            employee=self.employee, base_salary=Decimal('40000.00'), effective_from='2026-01-01',
            source_appraisal=None, created_by=self.hr, remarks='Verified initial salary',
        )
        SalaryHistory.objects.create(
            employee=self.employee, base_salary=Decimal('44000.00'), effective_from='2026-02-01',
            source_appraisal=appraisal,
            created_by=self.hr,
        )
        SalaryComponent.objects.create(
            employee=self.employee, component_type='allowance', name='Travel', amount=Decimal('1200.00'),
            effective_start_date='2026-01-01',
        )
        self.client.force_authenticate(self.hr)
        response = self.client.get(self.url, {'end_date': '2026-01-31'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['leave']['by_status']['pending'], 1)
        self.assertEqual(response.data['leave']['by_status']['rejected'], 1)
        self.assertEqual(response.data['leave']['approved_days'], 0)
        self.assertEqual(response.data['appraisals']['by_decision']['approved'], 1)
        self.assertEqual(response.data['salary_distribution'], [
            {'salary': '40000.00', 'employee_count': 1},
        ])
        self.assertEqual(response.data['salary_components'][0]['total_amount'], Decimal('1200.00'))
        after_effective_date = self.client.get(self.url, {'end_date': '2026-02-28'})
        self.assertEqual(after_effective_date.data['salary_distribution'], [
            {'salary': '44000.00', 'employee_count': 1},
        ])

    def test_salary_distribution_uses_verified_latest_history_once_per_employee(self):
        self.client.force_authenticate(self.hr)
        self.client.post(reverse('salary-history-list'), {
            'employee': self.employee.pk, 'base_salary': '40000.00', 'effective_from': '2025-01-01',
        }, format='json')
        first = Appraisal.objects.create(
            employee=self.employee, appraisal_period='FY25', current_salary=Decimal('40000.00'),
            performance_rating=Decimal('4.00'), hike_percentage=Decimal('10.00'),
            hike_amount=Decimal('4000.00'), revised_salary=Decimal('44000.00'),
            approved_hike_percentage=Decimal('10.00'), approved_revised_salary=Decimal('44000.00'),
            decision=Appraisal.Decision.APPROVED, appraisal_date='2025-12-01', effective_date='2026-01-01',
            created_by=self.hr, decided_by=self.hr, decided_at=timezone.now(),
        )
        SalaryHistory.objects.create(
            employee=self.employee, base_salary=Decimal('44000.00'), effective_from='2026-01-01',
            source_appraisal=first, created_by=self.hr,
        )
        response = self.client.get(self.url, {'end_date': '2026-02-01'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['salary_distribution'], [{'salary': '44000.00', 'employee_count': 1}])

    def test_employee_only_receives_own_data_and_cannot_select_another_employee(self):
        period = self.make_period()
        self.make_payroll(self.employee, period, PayrollRecord.Status.PAID, '40000.00', '0.00', '0.00')
        self.make_payroll(self.other_employee, period, PayrollRecord.Status.PAID, '70000.00', '0.00', '0.00')
        self.client.force_authenticate(self.employee_user)
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['scope'], 'employee')
        self.assertEqual(response.data['employee_count'], 1)
        self.assertEqual(response.data['department_distribution'], [])
        self.assertEqual(response.data['payroll']['summary']['net'], Decimal('40000.00'))
        denied = self.client.get(self.url, {'employee': self.other_employee.pk})
        self.assertEqual(denied.status_code, status.HTTP_403_FORBIDDEN)

    def test_invalid_date_and_draft_expenditure_filters_are_rejected(self):
        self.client.force_authenticate(self.hr)
        invalid_date = self.client.get(self.url, {'start_date': 'not-a-date'})
        draft_payroll = self.client.get(self.url, {'payroll_status': 'draft'})
        self.assertEqual(invalid_date.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(draft_payroll.status_code, status.HTTP_400_BAD_REQUEST)
