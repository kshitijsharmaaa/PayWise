from decimal import Decimal

from django.contrib.auth import get_user_model
from django.test import TestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient

from employees.models import Department, Designation, Employee
from leaves.models import LeaveBalance
from payroll.models import PayrollRecord


class PayWiseEndToEndWorkflowTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        user_model = get_user_model()
        cls.hr = user_model.objects.create_user(username='e2e-hr', is_staff=True)
        cls.approver = user_model.objects.create_user(username='e2e-approver', is_staff=True)
        cls.manager_user = user_model.objects.create_user(username='e2e-manager', first_name='Manager')
        cls.employee_user = user_model.objects.create_user(username='e2e-employee', first_name='Taylor', last_name='Employee')
        department = Department.objects.create(name='End to End')
        designation = Designation.objects.create(title='Engineer', department=department)
        cls.manager = Employee.objects.create(
            user=cls.manager_user, employee_id='E2E-MGR', first_name='Manager', last_name='One',
            email='manager.e2e@example.com', department=department, designation=designation,
            hire_date='2020-01-01', date_of_birth='1988-01-01', address='Manager Street',
        )
        cls.employee = Employee.objects.create(
            user=cls.employee_user, employee_id='E2E-001', first_name='Taylor', last_name='Employee',
            email='employee.e2e@example.com', department=department, designation=designation,
            hire_date='2024-01-01', date_of_birth='1995-01-01', address='Employee Street',
            reporting_manager=cls.manager,
        )
        LeaveBalance.objects.create(employee=cls.employee, year=2026, leave_type='annual', allocated_days=20)

    def setUp(self):
        self.hr_client = APIClient(); self.hr_client.force_authenticate(self.hr)
        self.manager_client = APIClient(); self.manager_client.force_authenticate(self.manager_user)
        self.employee_client = APIClient(); self.employee_client.force_authenticate(self.employee_user)

    def test_leave_payroll_appraisal_and_updated_salary_payslip_flow(self):
        salary = self.hr_client.post(reverse('salary-history-list'), {
            'employee': self.employee.pk, 'base_salary': '40000.00', 'effective_from': '2026-01-01',
        }, format='json')
        self.assertEqual(salary.status_code, status.HTTP_201_CREATED, salary.data)

        leave = self.employee_client.post(reverse('leave-request-list'), {
            'leave_type': 'unpaid', 'start_date': '2026-02-02', 'end_date': '2026-02-03',
            'day_part': 'full', 'reason': 'Approved unpaid leave',
        }, format='json')
        self.assertEqual(leave.status_code, status.HTTP_201_CREATED, leave.data)
        decision = self.manager_client.post(reverse('leave-request-approve', args=[leave.data['id']]), {}, format='json')
        self.assertEqual(decision.status_code, status.HTTP_200_OK, decision.data)

        february = self.hr_client.post(reverse('payroll-period-list'), {
            'start_date': '2026-02-01', 'end_date': '2026-02-28',
        }, format='json')
        feb_record = self.hr_client.post(reverse('payroll-record-list'), {
            'employee': self.employee.pk, 'period': february.data['id'],
        }, format='json')
        self.assertEqual(feb_record.status_code, status.HTTP_201_CREATED, feb_record.data)
        processed = self.hr_client.post(reverse('payroll-record-process', args=[feb_record.data['id']]))
        self.assertEqual(processed.status_code, status.HTTP_200_OK, processed.data)
        self.assertEqual(processed.data['unpaid_leave_deduction'], '4000.00')
        approver_client = APIClient(); approver_client.force_authenticate(self.approver)
        approved_payroll = approver_client.post(reverse('payroll-record-approve', args=[feb_record.data['id']]))
        self.assertEqual(approved_payroll.status_code, status.HTTP_200_OK, approved_payroll.data)
        payslip = self.employee_client.get(reverse('payroll-record-payslip', args=[feb_record.data['id']]))
        self.assertEqual(payslip.status_code, status.HTTP_200_OK)
        self.assertTrue(payslip.content.startswith(b'%PDF-1.4'))

        appraisal = self.manager_client.post(reverse('appraisal-list'), {
            'employee': self.employee.pk, 'appraisal_period': 'FY 2026-27', 'current_salary': '40000.00',
            'performance_rating': '4.50', 'hike_percentage': '15.00', 'appraisal_date': '2026-03-01',
            'effective_date': '2026-04-01', 'appraisal_remarks': 'Strong delivery.',
        }, format='json')
        self.assertEqual(appraisal.status_code, status.HTTP_201_CREATED, appraisal.data)
        approved_appraisal = self.manager_client.post(reverse('appraisal-decision', args=[appraisal.data['id']]), {
            'decision': 'approved', 'approved_hike_percentage': '10.00', 'decision_remarks': 'Approved at 10%.',
        }, format='json')
        self.assertEqual(approved_appraisal.status_code, status.HTTP_200_OK, approved_appraisal.data)
        self.assertEqual(approved_appraisal.data['expected_revised_salary'], '46000.00')
        self.assertEqual(approved_appraisal.data['approved_revised_salary'], '44000.00')

        april = self.hr_client.post(reverse('payroll-period-list'), {
            'start_date': '2026-04-01', 'end_date': '2026-04-30',
        }, format='json')
        april_record = self.hr_client.post(reverse('payroll-record-list'), {
            'employee': self.employee.pk, 'period': april.data['id'],
        }, format='json')
        self.assertEqual(april_record.status_code, status.HTTP_201_CREATED, april_record.data)
        self.assertEqual(april_record.data['basic_salary'], '44000.00')
        self.assertEqual(PayrollRecord.objects.get(pk=april_record.data['id']).basic_salary, Decimal('44000.00'))
