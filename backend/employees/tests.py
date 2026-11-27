from datetime import timedelta

from django.contrib.auth import get_user_model
from django.core.exceptions import ValidationError
from django.db import IntegrityError, transaction
from django.test import SimpleTestCase, TestCase
from django.urls import reverse
from django.utils import timezone
from rest_framework import status as http_status
from rest_framework.test import APIClient
from rest_framework.test import APIRequestFactory

from .models import Department, Designation, Employee, validate_date_of_birth
from .serializers import DepartmentSerializer, DesignationSerializer, EmployeeSerializer
from .views import DepartmentViewSet, DesignationViewSet, EmployeeViewSet


class EmployeeModelDefinitionTests(SimpleTestCase):
    def test_employee_id_is_unique(self):
        self.assertTrue(Employee._meta.get_field('employee_id').unique)

    def test_employee_has_one_user_profile(self):
        self.assertTrue(Employee._meta.get_field('user').one_to_one)

    def test_employment_status_choices_are_defined(self):
        self.assertEqual(
            {value for value, _label in Employee.EmploymentStatus.choices},
            {'active', 'inactive', 'terminated'},
        )

    def test_date_of_birth_cannot_be_in_the_future(self):
        future_date = timezone.localdate() + timedelta(days=1)
        with self.assertRaises(ValidationError):
            validate_date_of_birth(future_date)

    def test_department_and_designation_names_are_unique(self):
        self.assertTrue(Department._meta.get_field('name').unique)
        self.assertTrue(Designation._meta.get_field('title').unique)


class EmployeeSerializerDefinitionTests(SimpleTestCase):
    def test_employee_serializer_exposes_expected_fields(self):
        serializer = EmployeeSerializer()
        self.assertEqual(
            set(serializer.fields),
            {
                'id', 'employee_id', 'first_name', 'last_name', 'email', 'department', 'designation', 'phone',
                'hire_date', 'date_of_birth', 'gender', 'address', 'marital_status',
                'family_relationship', 'family_member_name', 'family_contact_number', 'employment_status',
                'created_at', 'updated_at', 'initial_password', 'confirm_initial_password',
            },
        )
        self.assertTrue(serializer.fields['created_at'].read_only)
        self.assertTrue(serializer.fields['updated_at'].read_only)

    def test_department_and_designation_serializers_have_read_only_timestamps(self):
        self.assertTrue(DepartmentSerializer().fields['created_at'].read_only)
        self.assertTrue(DesignationSerializer().fields['created_at'].read_only)


class EmployeeApiPermissionTests(SimpleTestCase):
    def setUp(self):
        self.factory = APIRequestFactory()

    def test_management_endpoints_require_authentication(self):
        cases = [
            (EmployeeViewSet, '/api/employees/'),
            (DepartmentViewSet, '/api/departments/'),
            (DesignationViewSet, '/api/designations/'),
        ]
        for viewset, path in cases:
            with self.subTest(path=path):
                request = self.factory.get(path)
                response = viewset.as_view({'get': 'list'})(request)
                self.assertEqual(response.status_code, 401)

    def test_department_and_designation_writes_require_authentication(self):
        cases = [
            (DepartmentViewSet, '/api/departments/'),
            (DesignationViewSet, '/api/designations/'),
        ]
        for viewset, path in cases:
            with self.subTest(path=path):
                request = self.factory.post(path, {}, format='json')
                response = viewset.as_view({'post': 'create'})(request)
                self.assertEqual(response.status_code, 401)


class EmployeeRecordAccessTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        user_model = get_user_model()
        cls.employee_user = user_model.objects.create_user(username='employee-owner', email='owner@example.com')
        cls.other_user = user_model.objects.create_user(username='employee-other')
        cls.staff_user = user_model.objects.create_user(
            username='employee-hr',
            is_staff=True,
        )
        cls.new_user = user_model.objects.create_user(username='employee-new')
        department = Department.objects.create(name='Finance')
        designation = Designation.objects.create(title='Associate')
        cls.employee = Employee.objects.create(
            user=cls.employee_user,
            employee_id='EMP-101',
            email='owner@example.com',
            first_name='Employee',
            last_name='Owner',
            department=department,
            designation=designation,
            phone='+1 555 123 4567',
            hire_date='2024-01-01',
            date_of_birth='1990-01-01',
            address='Owner address',
        )
        cls.other_employee = Employee.objects.create(
            user=cls.other_user,
            employee_id='EMP-102',
            department=department,
            designation=designation,
            phone='+1 555 123 4568',
            hire_date='2024-01-01',
            date_of_birth='1992-01-01',
            address='Other employee address',
        )
        cls.department = department
        cls.designation = designation

    def test_hr_initial_password_requires_change_and_revokes_old_tokens(self):
        client = APIClient()
        client.force_authenticate(self.staff_user)
        initial_password = '  Setup-credential-47!  '
        created = client.post(reverse('employee-list'), {
            'first_name': 'New', 'last_name': 'Worker', 'email': 'worker@example.test',
            'department': self.department.pk, 'designation': self.employee.designation_id,
            'hire_date': '2025-01-01', 'date_of_birth': '1990-01-01', 'address': 'Test address',
            'initial_password': initial_password, 'confirm_initial_password': initial_password,
        }, format='json')
        self.assertEqual(created.status_code, 201, created.data)
        self.assertNotIn('initial_password', created.data)

        client.force_authenticate(None)
        login = client.post(reverse('token_obtain_pair'), {
            'username': 'WORKER@example.test', 'password': initial_password,
        }, format='json')
        self.assertEqual(login.status_code, 200, login.data)
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {login.data['access']}")
        me_url = reverse('employee-me')
        denied = client.get(me_url)
        self.assertEqual(denied.status_code, 403)
        self.assertEqual(denied.data['code'], 'password_change_required')

        new_password = 'Replaced-passphrase-459!'
        changed = client.post(reverse('password_change'), {
            'current_password': initial_password,
            'new_password': new_password,
            'confirm_password': new_password,
        }, format='json')
        self.assertEqual(changed.status_code, 200, changed.data)
        self.assertEqual(client.get(me_url).status_code, 401)
        expired = client.post(reverse('token_refresh'), {'refresh': login.data['refresh']}, format='json')
        self.assertEqual(expired.status_code, 401)
        client.credentials(HTTP_AUTHORIZATION=f"Bearer {changed.data['access']}")
        self.assertEqual(client.get(me_url).status_code, 200)
        self.assertEqual(client.get(reverse('employee-list')).status_code, 403)

    def test_employee_cannot_list_employee_records(self):
        client = APIClient()
        client.force_authenticate(self.employee_user)
        response = client.get(reverse('employee-list'))
        self.assertEqual(response.status_code, http_status.HTTP_403_FORBIDDEN)

    def test_authenticated_employees_can_read_departments_and_designations(self):
        client = APIClient()
        client.force_authenticate(self.employee_user)
        department_response = client.get(reverse('department-list'))
        designation_response = client.get(reverse('designation-list'))
        department_detail = client.get(
            reverse('department-detail', args=[self.department.pk])
        )
        designation_detail = client.get(
            reverse('designation-detail', args=[self.designation.pk])
        )
        self.assertEqual(department_response.status_code, http_status.HTTP_200_OK)
        self.assertEqual(designation_response.status_code, http_status.HTTP_200_OK)
        self.assertEqual(department_detail.status_code, http_status.HTTP_200_OK)
        self.assertEqual(designation_detail.status_code, http_status.HTTP_200_OK)

    def test_employees_cannot_write_departments_or_designations(self):
        client = APIClient()
        client.force_authenticate(self.employee_user)
        department_url = reverse('department-detail', args=[self.department.pk])
        designation_url = reverse('designation-detail', args=[self.designation.pk])
        responses = [
            client.post(reverse('department-list'), {'name': 'Operations'}, format='json'),
            client.patch(department_url, {'name': 'Changed Finance'}, format='json'),
            client.delete(department_url),
            client.post(reverse('designation-list'), {'title': 'Manager'}, format='json'),
            client.patch(designation_url, {'title': 'Changed Associate'}, format='json'),
            client.delete(designation_url),
        ]
        self.assertTrue(all(
            response.status_code == http_status.HTTP_403_FORBIDDEN
            for response in responses
        ))
        self.department.refresh_from_db()
        self.designation.refresh_from_db()
        self.assertEqual(self.department.name, 'Finance')
        self.assertEqual(self.designation.title, 'Associate')

    def test_staff_can_manage_departments_and_designations(self):
        client = APIClient()
        client.force_authenticate(self.staff_user)
        department_create = client.post(
            reverse('department-list'), {'name': 'Operations'}, format='json'
        )
        designation_create = client.post(
            reverse('designation-list'), {'title': 'Manager'}, format='json'
        )
        self.assertEqual(department_create.status_code, http_status.HTTP_201_CREATED)
        self.assertEqual(designation_create.status_code, http_status.HTTP_201_CREATED)
        department_url = reverse('department-detail', args=[department_create.data['id']])
        designation_url = reverse('designation-detail', args=[designation_create.data['id']])
        self.assertEqual(
            client.patch(department_url, {'description': 'Updated'}, format='json').status_code,
            http_status.HTTP_200_OK,
        )
        self.assertEqual(
            client.patch(designation_url, {'description': 'Updated'}, format='json').status_code,
            http_status.HTTP_200_OK,
        )
        self.assertEqual(client.delete(department_url).status_code, http_status.HTTP_204_NO_CONTENT)
        self.assertEqual(client.delete(designation_url).status_code, http_status.HTTP_204_NO_CONTENT)

    def test_employee_can_retrieve_only_own_profile(self):
        client = APIClient()
        client.force_authenticate(self.employee_user)
        own_response = client.get(reverse('employee-detail', args=[self.employee.pk]))
        other_response = client.get(reverse('employee-detail', args=[self.other_employee.pk]))
        self.assertEqual(own_response.status_code, http_status.HTTP_200_OK)
        self.assertEqual(own_response.data['address'], 'Owner address')
        self.assertEqual(other_response.status_code, http_status.HTTP_404_NOT_FOUND)
        self.assertNotIn('Other employee address', str(other_response.data))

    def test_employee_me_endpoint_returns_only_own_profile(self):
        client = APIClient()
        client.force_authenticate(self.employee_user)
        response = client.get(reverse('employee-me'))
        self.assertEqual(response.status_code, http_status.HTTP_200_OK)
        self.assertFalse(response.data['can_manage'])
        self.assertEqual(response.data['profile']['id'], self.employee.pk)
        self.assertEqual(response.data['user']['username'], self.employee_user.username)
        self.assertNotIn('Other employee address', str(response.data))

    def test_employee_cannot_modify_or_delete_another_profile(self):
        client = APIClient()
        client.force_authenticate(self.employee_user)
        detail_url = reverse('employee-detail', args=[self.other_employee.pk])
        update_response = client.patch(
            detail_url,
            {'address': 'Compromised address'},
            format='json',
        )
        delete_response = client.delete(detail_url)
        self.other_employee.refresh_from_db()
        self.assertEqual(update_response.status_code, http_status.HTTP_403_FORBIDDEN)
        self.assertEqual(delete_response.status_code, http_status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.other_employee.address, 'Other employee address')

    def test_employee_cannot_modify_or_delete_own_profile(self):
        client = APIClient()
        client.force_authenticate(self.employee_user)
        detail_url = reverse('employee-detail', args=[self.employee.pk])
        update_response = client.patch(detail_url, {'address': 'Changed'}, format='json')
        delete_response = client.delete(detail_url)
        self.assertEqual(update_response.status_code, http_status.HTTP_403_FORBIDDEN)
        self.assertEqual(delete_response.status_code, http_status.HTTP_403_FORBIDDEN)

    def test_staff_retains_employee_create_update_and_delete(self):
        client = APIClient()
        client.force_authenticate(self.staff_user)
        create_response = client.post(
            reverse('employee-list'),
            {
                'first_name': 'New',
                'last_name': 'Employee',
                'email': 'new.employee@example.com',
                'phone': '+1 555 123 4569',
                'address': 'New employee address',
                'department': self.department.pk,
                'designation': self.designation.pk,
                'hire_date': '2024-02-01',
                'date_of_birth': '1995-02-01',
            },
            format='json',
        )
        self.assertEqual(create_response.status_code, http_status.HTTP_201_CREATED)
        self.assertTrue(create_response.data['employee_id'].startswith('PW-'))
        employee_url = reverse('employee-detail', args=[create_response.data['id']])
        update_response = client.patch(employee_url, {'address': 'HR updated'}, format='json')
        delete_response = client.delete(employee_url)
        self.assertEqual(update_response.status_code, http_status.HTTP_200_OK)
        self.assertEqual(delete_response.status_code, http_status.HTTP_204_NO_CONTENT)

    def employee_payload(self, **overrides):
        return {
            'first_name': 'Alex', 'last_name': 'Morgan', 'email': 'alex.morgan@example.com',
            'phone': '+1 555 123 4567', 'address': '123 Example Street',
            'department': self.department.pk, 'designation': self.designation.pk,
            'hire_date': '2024-02-01', 'date_of_birth': '1995-02-01', **overrides,
        }

    def test_employee_creation_validates_required_fields_and_email(self):
        client = APIClient()
        client.force_authenticate(self.staff_user)
        url = reverse('employee-list')
        missing_address = client.post(url, self.employee_payload(address=' '), format='json')
        invalid_email = client.post(url, self.employee_payload(email='invalid'), format='json')
        missing_department = client.post(url, self.employee_payload(department=None), format='json')
        missing_designation = client.post(url, self.employee_payload(designation=None), format='json')
        self.assertEqual(missing_address.status_code, http_status.HTTP_400_BAD_REQUEST)
        self.assertIn('address', missing_address.data)
        self.assertIn('email', invalid_email.data)
        self.assertIn('department', missing_department.data)
        self.assertIn('designation', missing_designation.data)

    def test_employee_email_is_unique_case_insensitively(self):
        client = APIClient()
        client.force_authenticate(self.staff_user)
        response = client.post(reverse('employee-list'), self.employee_payload(
            email='OWNER@EXAMPLE.COM'
        ), format='json')
        self.assertEqual(response.status_code, http_status.HTTP_400_BAD_REQUEST)
        self.assertIn('email', response.data)

    def test_employee_designation_must_match_department(self):
        other_department = Department.objects.create(name='Legal')
        scoped_designation = Designation.objects.create(title='Counsel', department=other_department)
        client = APIClient()
        client.force_authenticate(self.staff_user)
        response = client.post(reverse('employee-list'), self.employee_payload(designation=scoped_designation.pk), format='json')
        self.assertEqual(response.status_code, http_status.HTTP_400_BAD_REQUEST)
        self.assertIn('designation', response.data)

    def test_duplicate_employee_id_is_rejected_by_database(self):
        with self.assertRaises(IntegrityError):
            with transaction.atomic():
                Employee.objects.create(
                    user=self.new_user,
                    employee_id=self.employee.employee_id,
                    department=self.department,
                    designation=self.designation,
                    hire_date='2024-02-01',
                    date_of_birth='1995-02-01',
                    address='Duplicate ID record',
                )

    def test_employee_id_is_generated_and_client_cannot_override_it(self):
        client = APIClient()
        client.force_authenticate(self.staff_user)
        response = client.post(reverse('employee-list'), self.employee_payload(employee_id='EMP-101'), format='json')
        self.assertEqual(response.status_code, http_status.HTTP_201_CREATED)
        self.assertNotEqual(response.data['employee_id'], self.employee.employee_id)
        self.assertTrue(response.data['employee_id'].startswith('PW-'))

    def test_staff_can_edit_employee_details_and_linked_user(self):
        client = APIClient()
        client.force_authenticate(self.staff_user)
        response = client.patch(reverse('employee-detail', args=[self.employee.pk]), {
            'first_name': 'Updated', 'address': 'New address',
        }, format='json')
        self.assertEqual(response.status_code, http_status.HTTP_200_OK)
        self.employee.refresh_from_db()
        self.employee_user.refresh_from_db()
        self.assertEqual(self.employee.address, 'New address')
        self.assertEqual(self.employee_user.first_name, 'Updated')
