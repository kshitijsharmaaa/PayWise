from datetime import date

from django.contrib.admin.sites import site
from django.contrib.auth import get_user_model
from django.contrib.auth.models import Permission
from django.contrib.contenttypes.models import ContentType
from django.core.exceptions import ValidationError
from django.test import RequestFactory, TestCase
from django.urls import reverse
from django.utils import timezone
from django.contrib.messages.storage.cookie import CookieStorage
from rest_framework import status
from rest_framework.test import APIClient

from employees.models import Department, Designation, Employee
from .models import CompanyHoliday, LeaveBalance, LeavePolicy, LeaveRequest
from .services import LeaveReviewError, count_working_leave_days, review_leave_request


class LeaveRequestApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        user_model = get_user_model()
        cls.employee_user = user_model.objects.create_user(username='leave-employee')
        cls.other_user = user_model.objects.create_user(username='leave-other')
        cls.staff_user = user_model.objects.create_user(username='leave-staff', is_staff=True)
        department = Department.objects.create(name='People')
        designation = Designation.objects.create(title='Analyst')
        cls.employee = Employee.objects.create(
            user=cls.employee_user,
            employee_id='LEV-001',
            department=department,
            designation=designation,
            hire_date=date(2024, 1, 1),
            date_of_birth=date(1990, 1, 1),
        )
        cls.other_employee = Employee.objects.create(
            user=cls.other_user,
            employee_id='LEV-002',
            department=department,
            designation=designation,
            hire_date=date(2024, 1, 1),
            date_of_birth=date(1992, 1, 1),
        )
        cls.staff_employee = Employee.objects.create(
            user=cls.staff_user,
            employee_id='LEV-003',
            department=department,
            designation=designation,
            hire_date=date(2024, 1, 1),
            date_of_birth=date(1988, 1, 1),
        )
        for employee in [cls.employee, cls.other_employee, cls.staff_employee]:
            for year in [2025, 2026]:
                for leave_type in ['annual', 'sick', 'personal']:
                    LeaveBalance.objects.create(employee=employee, year=year, leave_type=leave_type, allocated_days=30)

    def make_request(self, employee=None, **overrides):
        values = {
            'employee': employee or self.employee,
            'leave_type': LeaveRequest.LeaveType.ANNUAL,
            'start_date': date(2025, 3, 10),
            'end_date': date(2025, 3, 12),
            'reason': 'Personal leave request',
        }
        values.update(overrides)
        return LeaveRequest.objects.create(**values)

    def test_invalid_leave_date_range_fails_model_validation(self):
        leave_request = LeaveRequest(
            employee=self.employee,
            leave_type=LeaveRequest.LeaveType.ANNUAL,
            start_date=date(2025, 3, 12),
            end_date=date(2025, 3, 10),
            reason='Personal leave request',
        )
        with self.assertRaises(ValidationError):
            leave_request.full_clean()

    def test_working_day_count_respects_configured_weekends_holidays_and_half_days(self):
        LeavePolicy.objects.create(effective_from='2025-01-01', working_weekdays=[0, 1, 2, 3, 4], unpaid_leave_divisor='working_days')
        CompanyHoliday.objects.create(date='2025-03-11', name='Company holiday')
        full = self.make_request(start_date='2025-03-10', end_date='2025-03-16')
        half = self.make_request(start_date='2025-03-10', end_date='2025-03-10', day_part=LeaveRequest.DayPart.AM)
        self.assertEqual(count_working_leave_days(full), 4.0)
        self.assertEqual(count_working_leave_days(half), 0.5)

    def test_paid_leave_approval_is_limited_by_allocated_balance(self):
        request = self.make_request(start_date='2025-03-10', end_date='2025-03-11')
        LeaveBalance.objects.filter(employee=self.employee, year=2025, leave_type='annual').update(allocated_days=1)
        client = APIClient(); client.force_authenticate(self.staff_user)
        response = client.post(reverse('leave-request-approve', args=[request.pk]))
        self.assertEqual(response.status_code, 400)
        self.assertIn('Insufficient annual leave balance', str(response.data))
        self.assertEqual(LeaveRequest.objects.get(pk=request.pk).status, LeaveRequest.Status.PENDING)

    def test_leave_api_requires_authentication(self):
        response = APIClient().get(reverse('leave-request-list'))
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_employee_sees_only_own_leave_requests(self):
        own = self.make_request()
        self.make_request(employee=self.other_employee)
        client = APIClient()
        client.force_authenticate(self.employee_user)
        response = client.get(reverse('leave-request-list'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual([item['id'] for item in response.data], [own.pk])

    def test_staff_can_view_requests_for_all_employees(self):
        own = self.make_request()
        other = self.make_request(employee=self.other_employee, start_date=date(2025, 4, 1), end_date=date(2025, 4, 1))
        client = APIClient()
        client.force_authenticate(self.staff_user)
        response = client.get(reverse('leave-request-list'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual({item['id'] for item in response.data}, {own.pk, other.pk})

    def test_employee_create_is_pending_and_review_fields_are_protected(self):
        client = APIClient()
        client.force_authenticate(self.employee_user)
        response = client.post(
            reverse('leave-request-list'),
            {
                'leave_type': LeaveRequest.LeaveType.ANNUAL,
                'start_date': '2025-04-01',
                'end_date': '2025-04-03',
                'reason': 'Planned annual leave',
                'status': LeaveRequest.Status.APPROVED,
                'reviewer': self.staff_user.pk,
                'reviewed_at': '2025-03-01T10:00:00Z',
                'employee': self.other_employee.pk,
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        created = LeaveRequest.objects.get(pk=response.data['id'])
        self.assertEqual(created.employee, self.employee)
        self.assertEqual(created.status, LeaveRequest.Status.PENDING)
        self.assertIsNone(created.reviewer)
        self.assertIsNone(created.reviewed_at)

    def test_serializer_rejects_end_date_before_start_date(self):
        client = APIClient()
        client.force_authenticate(self.employee_user)
        response = client.post(
            reverse('leave-request-list'),
            {
                'leave_type': LeaveRequest.LeaveType.ANNUAL,
                'start_date': '2025-04-04',
                'end_date': '2025-04-03',
                'reason': 'Planned annual leave',
            },
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_application_requires_leave_type_dates_and_reason(self):
        client = APIClient()
        client.force_authenticate(self.employee_user)
        response = client.post(reverse('leave-request-list'), {}, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        for field in ('leave_type', 'start_date', 'end_date', 'reason'):
            self.assertIn(field, response.data)

    def test_application_rejects_blank_reason(self):
        client = APIClient()
        client.force_authenticate(self.employee_user)
        response = client.post(reverse('leave-request-list'), {
            'leave_type': LeaveRequest.LeaveType.PERSONAL,
            'start_date': '2025-04-01',
            'end_date': '2025-04-01',
            'reason': '   ',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('reason', response.data)

    def test_overlapping_pending_or_approved_leave_is_rejected(self):
        self.make_request(start_date=date(2025, 3, 10), end_date=date(2025, 3, 12))
        client = APIClient()
        client.force_authenticate(self.employee_user)
        response = client.post(reverse('leave-request-list'), {
            'leave_type': LeaveRequest.LeaveType.SICK,
            'start_date': '2025-03-12',
            'end_date': '2025-03-13',
            'reason': 'Medical appointment',
        }, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('end_date', response.data)

    def test_employee_can_edit_and_delete_only_own_pending_request(self):
        pending = self.make_request()
        approved = LeaveRequest.objects.create(
            employee=self.employee,
            leave_type=LeaveRequest.LeaveType.ANNUAL,
            start_date=date(2025, 4, 10),
            end_date=date(2025, 4, 11),
            reason='Previously approved leave',
            status=LeaveRequest.Status.APPROVED,
            reviewer=self.staff_user,
            reviewed_at=timezone.now(),
        )
        client = APIClient()
        client.force_authenticate(self.employee_user)
        edit_response = client.patch(
            reverse('leave-request-detail', args=[pending.pk]),
            {'reason': 'Updated personal leave reason'},
            format='json',
        )
        approved_edit = client.patch(
            reverse('leave-request-detail', args=[approved.pk]),
            {'reason': 'Changed after approval'},
            format='json',
        )
        approved_delete = client.delete(reverse('leave-request-detail', args=[approved.pk]))
        pending_delete = client.delete(reverse('leave-request-detail', args=[pending.pk]))
        self.assertEqual(edit_response.status_code, status.HTTP_200_OK)
        self.assertEqual(approved_edit.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(approved_delete.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(pending_delete.status_code, status.HTTP_204_NO_CONTENT)

    def test_employee_cannot_access_another_employees_request(self):
        other_request = self.make_request(employee=self.other_employee)
        client = APIClient()
        client.force_authenticate(self.employee_user)
        response = client.get(reverse('leave-request-detail', args=[other_request.pk]))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_non_staff_cannot_approve_or_reject(self):
        leave_request = self.make_request(employee=self.other_employee)
        client = APIClient()
        client.force_authenticate(self.employee_user)
        approve_response = client.post(
            reverse('leave-request-approve', args=[leave_request.pk]),
        )
        reject_response = client.post(
            reverse('leave-request-reject', args=[leave_request.pk]),
        )
        self.assertEqual(approve_response.status_code, status.HTTP_404_NOT_FOUND)
        self.assertEqual(reject_response.status_code, status.HTTP_404_NOT_FOUND)

    def test_staff_can_review_and_review_metadata_is_saved(self):
        leave_request = self.make_request()
        client = APIClient()
        client.force_authenticate(self.staff_user)
        response = client.post(
            reverse('leave-request-approve', args=[leave_request.pk]),
            {'remarks': 'Approved by HR'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        leave_request.refresh_from_db()
        self.assertEqual(leave_request.status, LeaveRequest.Status.APPROVED)
        self.assertEqual(leave_request.reviewer, self.staff_user)
        self.assertIsNotNone(leave_request.reviewed_at)
        self.assertEqual(leave_request.review_remarks, 'Approved by HR')

    def test_staff_can_reject_pending_request(self):
        leave_request = self.make_request()
        client = APIClient()
        client.force_authenticate(self.staff_user)
        response = client.post(
            reverse('leave-request-reject', args=[leave_request.pk]),
            {'remarks': 'Please coordinate team coverage before reapplying.'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        leave_request.refresh_from_db()
        self.assertEqual(leave_request.status, LeaveRequest.Status.REJECTED)
        self.assertEqual(leave_request.reviewer, self.staff_user)
        self.assertIsNotNone(leave_request.reviewed_at)
        self.assertEqual(leave_request.review_remarks, 'Please coordinate team coverage before reapplying.')

    def test_staff_must_provide_a_rejection_reason(self):
        leave_request = self.make_request()
        client = APIClient()
        client.force_authenticate(self.staff_user)
        response = client.post(
            reverse('leave-request-reject', args=[leave_request.pk]),
            {'remarks': '   '},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('A rejection reason is required.', str(response.data))
        leave_request.refresh_from_db()
        self.assertEqual(leave_request.status, 'pending')

    def test_staff_cannot_review_own_leave_request(self):
        leave_request = self.make_request(employee=self.staff_employee)
        client = APIClient()
        client.force_authenticate(self.staff_user)
        response = client.post(
            reverse('leave-request-approve', args=[leave_request.pk]),
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    def test_review_actions_reject_repeated_reviews(self):
        leave_request = self.make_request()
        client = APIClient()
        client.force_authenticate(self.staff_user)
        first = client.post(reverse('leave-request-approve', args=[leave_request.pk]))
        repeated_approve = client.post(reverse('leave-request-approve', args=[leave_request.pk]))
        repeated_reject = client.post(reverse('leave-request-reject', args=[leave_request.pk]))
        self.assertEqual(first.status_code, status.HTTP_200_OK)
        self.assertEqual(repeated_approve.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(repeated_reject.status_code, status.HTTP_400_BAD_REQUEST)

    def test_staff_cannot_delete_a_completed_request(self):
        leave_request = LeaveRequest.objects.create(
            employee=self.employee,
            leave_type=LeaveRequest.LeaveType.ANNUAL,
            start_date=date(2025, 4, 10),
            end_date=date(2025, 4, 11),
            reason='Previously approved leave',
            status=LeaveRequest.Status.APPROVED,
            reviewer=self.staff_user,
            reviewed_at=timezone.now(),
        )
        client = APIClient()
        client.force_authenticate(self.staff_user)
        response = client.delete(reverse('leave-request-detail', args=[leave_request.pk]))
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertTrue(LeaveRequest.objects.filter(pk=leave_request.pk).exists())

    def test_staff_cannot_edit_a_completed_request(self):
        leave_request = LeaveRequest.objects.create(
            employee=self.employee,
            leave_type=LeaveRequest.LeaveType.ANNUAL,
            start_date=date(2025, 4, 10),
            end_date=date(2025, 4, 11),
            reason='Previously approved leave',
            status=LeaveRequest.Status.APPROVED,
            reviewer=self.staff_user,
            reviewed_at=timezone.now(),
        )
        client = APIClient()
        client.force_authenticate(self.staff_user)
        response = client.patch(
            reverse('leave-request-detail', args=[leave_request.pk]),
            {'reason': 'Changed after review'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        leave_request.refresh_from_db()
        self.assertEqual(leave_request.reason, 'Previously approved leave')


class LeaveRequestAdminSecurityTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        user_model = get_user_model()
        cls.staff_user = user_model.objects.create_user(
            username='leave-admin-staff',
            is_staff=True,
        )
        cls.employee_user = user_model.objects.create_user(username='leave-admin-employee')
        department = Department.objects.create(name='Admin People')
        designation = Designation.objects.create(title='Admin Analyst')
        cls.employee = Employee.objects.create(
            user=cls.employee_user,
            employee_id='ADM-001',
            department=department,
            designation=designation,
            hire_date=date(2024, 1, 1),
            date_of_birth=date(1990, 1, 1),
        )
        cls.own_employee = Employee.objects.create(
            user=cls.staff_user,
            employee_id='ADM-002',
            department=department,
            designation=designation,
            hire_date=date(2024, 1, 1),
            date_of_birth=date(1988, 1, 1),
        )
        LeaveBalance.objects.create(employee=cls.employee, year=2025, leave_type='annual', allocated_days=20)
        content_type = ContentType.objects.get_for_model(LeaveRequest)
        cls.staff_user.user_permissions.add(
            *Permission.objects.filter(content_type=content_type),
        )

    def setUp(self):
        self.model_admin = site._registry[LeaveRequest]
        self.factory = RequestFactory()

    def make_admin_request(self):
        request = self.factory.post('/admin/leaves/leaverequest/')
        request.user = self.staff_user
        request._messages = CookieStorage(request)
        return request

    def make_leave(self, employee=None, status_value=LeaveRequest.Status.PENDING):
        reviewer = None
        reviewed_at = None
        if status_value != LeaveRequest.Status.PENDING:
            reviewer = self.staff_user
            reviewed_at = timezone.now()
        return LeaveRequest.objects.create(
            employee=employee or self.employee,
            leave_type=LeaveRequest.LeaveType.ANNUAL,
            start_date=date(2025, 5, 1),
            end_date=date(2025, 5, 2),
            reason='Admin workflow test request',
            status=status_value,
            reviewer=reviewer,
            reviewed_at=reviewed_at,
        )

    def test_review_fields_are_read_only_in_admin_form(self):
        leave_request = self.make_leave()
        request = self.make_admin_request()
        form = self.model_admin.get_form(request, leave_request)
        for field in ('status', 'reviewer', 'reviewed_at', 'submitted_at'):
            self.assertNotIn(field, form.base_fields)

    def test_completed_request_is_read_only_in_admin_form(self):
        leave_request = self.make_leave(status_value=LeaveRequest.Status.APPROVED)
        request = self.make_admin_request()
        readonly_fields = self.model_admin.get_readonly_fields(request, leave_request)
        self.assertEqual(set(readonly_fields), {field.name for field in LeaveRequest._meta.fields})

    def test_staff_admin_can_approve_another_employees_pending_request(self):
        leave_request = self.make_leave()
        request = self.make_admin_request()
        self.model_admin.approve_pending_requests(
            request,
            LeaveRequest.objects.filter(pk=leave_request.pk),
        )
        leave_request.refresh_from_db()
        self.assertEqual(leave_request.status, LeaveRequest.Status.APPROVED)
        self.assertEqual(leave_request.reviewer, self.staff_user)
        self.assertIsNotNone(leave_request.reviewed_at)

    def test_admin_cannot_reverse_a_completed_decision(self):
        leave_request = self.make_leave(status_value=LeaveRequest.Status.APPROVED)
        request = self.make_admin_request()
        self.model_admin.reject_pending_requests(
            request,
            LeaveRequest.objects.filter(pk=leave_request.pk),
        )
        leave_request.refresh_from_db()
        self.assertEqual(leave_request.status, LeaveRequest.Status.APPROVED)

    def test_admin_cannot_review_its_own_employee_request(self):
        leave_request = self.make_leave(employee=self.own_employee)
        request = self.make_admin_request()
        self.model_admin.approve_pending_requests(
            request,
            LeaveRequest.objects.filter(pk=leave_request.pk),
        )
        leave_request.refresh_from_db()
        self.assertEqual(leave_request.status, LeaveRequest.Status.PENDING)
        self.assertIsNone(leave_request.reviewer)

    def test_leave_requests_cannot_be_deleted_in_admin(self):
        request = self.make_admin_request()
        self.assertFalse(self.model_admin.has_delete_permission(request))
        self.assertNotIn('delete_selected', self.model_admin.get_actions(request))

    def test_review_service_requires_staff(self):
        leave_request = self.make_leave()
        with self.assertRaises(LeaveReviewError):
            review_leave_request(
                leave_request.pk,
                self.employee_user,
                LeaveRequest.Status.APPROVED,
            )
