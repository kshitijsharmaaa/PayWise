from datetime import date, time

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import TestCase
from rest_framework import status
from rest_framework.test import APIClient
from django.urls import reverse

from employees.models import Department, Designation, Employee
from .models import Attendance


class AttendanceApiTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        user_model = get_user_model()
        cls.employee_user = user_model.objects.create_user(username='attendance-employee')
        cls.other_user = user_model.objects.create_user(username='attendance-other')
        cls.staff_user = user_model.objects.create_user(
            username='attendance-staff',
            is_staff=True,
        )
        department = Department.objects.create(name='Operations')
        designation = Designation.objects.create(title='Coordinator')
        cls.employee = Employee.objects.create(
            user=cls.employee_user,
            employee_id='ATT-001',
            department=department,
            designation=designation,
            hire_date=date(2024, 1, 1),
            date_of_birth=date(1990, 1, 1),
        )
        cls.other_employee = Employee.objects.create(
            user=cls.other_user,
            employee_id='ATT-002',
            department=department,
            designation=designation,
            hire_date=date(2024, 1, 1),
            date_of_birth=date(1992, 1, 1),
        )

    def test_duplicate_attendance_for_employee_and_date_is_rejected(self):
        Attendance.objects.create(
            employee=self.employee,
            attendance_date=date(2025, 2, 3),
        )
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Attendance.objects.create(
                    employee=self.employee,
                    attendance_date=date(2025, 2, 3),
                )

    def test_invalid_status_is_rejected_by_database_constraint(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Attendance.objects.create(
                    employee=self.employee,
                    attendance_date=date(2025, 2, 10),
                    status='unrecognized',
                )

    def test_check_out_must_be_later_than_check_in(self):
        attendance = Attendance(
            employee=self.employee,
            attendance_date=date(2025, 2, 4),
            check_in=time(17, 0),
            check_out=time(9, 0),
        )
        with self.assertRaises(ValidationError):
            attendance.full_clean()

    def test_attendance_api_requires_authentication(self):
        response = APIClient().get(reverse('attendance-list'))
        self.assertEqual(response.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_employee_sees_only_own_attendance(self):
        own = Attendance.objects.create(
            employee=self.employee,
            attendance_date=date(2025, 2, 5),
        )
        Attendance.objects.create(
            employee=self.other_employee,
            attendance_date=date(2025, 2, 5),
        )
        client = APIClient()
        client.force_authenticate(self.employee_user)
        response = client.get(reverse('attendance-list'))
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual([item['id'] for item in response.data], [own.pk])

    def test_employee_cannot_create_or_modify_attendance(self):
        record = Attendance.objects.create(
            employee=self.employee,
            attendance_date=date(2025, 2, 6),
        )
        client = APIClient()
        client.force_authenticate(self.employee_user)
        create_response = client.post(
            reverse('attendance-list'),
            {'employee': self.employee.pk, 'attendance_date': '2025-02-07'},
            format='json',
        )
        update_response = client.patch(
            reverse('attendance-detail', args=[record.pk]),
            {'status': Attendance.Status.ABSENT},
            format='json',
        )
        self.assertEqual(create_response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(update_response.status_code, status.HTTP_403_FORBIDDEN)

    def test_staff_can_create_attendance(self):
        client = APIClient()
        client.force_authenticate(self.staff_user)
        response = client.post(
            reverse('attendance-list'),
            {'employee': self.employee.pk, 'attendance_date': '2025-02-08'},
            format='json',
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertTrue(
            Attendance.objects.filter(
                employee=self.employee,
                attendance_date=date(2025, 2, 8),
            ).exists()
        )

    def test_employee_cannot_retrieve_another_employees_record(self):
        record = Attendance.objects.create(
            employee=self.other_employee,
            attendance_date=date(2025, 2, 9),
        )
        client = APIClient()
        client.force_authenticate(self.employee_user)
        response = client.get(reverse('attendance-detail', args=[record.pk]))
        self.assertEqual(response.status_code, status.HTTP_404_NOT_FOUND)

    def test_staff_can_filter_attendance_and_receive_employee_display_fields(self):
        matching = Attendance.objects.create(
            employee=self.employee,
            attendance_date=date(2025, 2, 12),
            status=Attendance.Status.LATE,
        )
        Attendance.objects.create(
            employee=self.other_employee,
            attendance_date=date(2025, 2, 13),
            status=Attendance.Status.PRESENT,
        )
        client = APIClient()
        client.force_authenticate(self.staff_user)
        response = client.get(reverse('attendance-list'), {
            'start_date': '2025-02-10',
            'end_date': '2025-02-12',
            'status': 'late',
            'department': self.employee.department_id,
            'search': self.employee.employee_id,
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual([row['id'] for row in response.data], [matching.pk])
        self.assertEqual(response.data[0]['employee_id'], self.employee.employee_id)
        self.assertEqual(response.data[0]['department'], self.employee.department.name)

    def test_employee_filters_remain_scoped_to_own_records(self):
        own = Attendance.objects.create(
            employee=self.employee,
            attendance_date=date(2025, 2, 14),
        )
        Attendance.objects.create(
            employee=self.other_employee,
            attendance_date=date(2025, 2, 14),
        )
        client = APIClient()
        client.force_authenticate(self.employee_user)
        response = client.get(reverse('attendance-list'), {'start_date': '2025-02-14'})
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual([row['id'] for row in response.data], [own.pk])

    def test_invalid_attendance_filters_return_field_errors(self):
        client = APIClient()
        client.force_authenticate(self.staff_user)
        bad_date = client.get(reverse('attendance-list'), {'start_date': 'yesterday'})
        bad_status = client.get(reverse('attendance-list'), {'status': 'on_leave'})
        reversed_range = client.get(reverse('attendance-list'), {
            'start_date': '2025-02-20', 'end_date': '2025-02-10',
        })
        self.assertEqual(bad_date.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('start_date', bad_date.data)
        self.assertEqual(bad_status.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('status', bad_status.data)
        self.assertEqual(reversed_range.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('end_date', reversed_range.data)
