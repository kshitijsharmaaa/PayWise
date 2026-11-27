from datetime import timedelta

from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.core.exceptions import ValidationError
from django.core import mail
from django.test import SimpleTestCase, TestCase, override_settings
from django.urls import reverse
from django.utils import timezone
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode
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
                'id', 'username', 'first_name', 'last_name', 'email',
                'full_name', 'initial_password', 'confirm_initial_password',
                'employee_id', 'department', 'designation', 'phone',
                'hire_date', 'date_of_birth', 'address', 'employment_status',
                'created_at', 'updated_at',
            },
        )
        self.assertTrue(serializer.fields['employee_id'].read_only)
        self.assertTrue(serializer.fields['full_name'].write_only)
        self.assertTrue(serializer.fields['initial_password'].write_only)
        self.assertTrue(serializer.fields['confirm_initial_password'].write_only)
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

    def test_unauthenticated_users_cannot_create_employee_accounts(self):
        request = self.factory.post('/api/employees/', {}, format='json')
        response = EmployeeViewSet.as_view({'post': 'create'})(request)
        self.assertEqual(response.status_code, http_status.HTTP_401_UNAUTHORIZED)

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

    def test_current_account_requires_authentication(self):
        response = APIClient().get(reverse('current-account'))
        self.assertEqual(response.status_code, http_status.HTTP_401_UNAUTHORIZED)


class EmployeeRecordAccessTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        user_model = get_user_model()
        cls.employee_user = user_model.objects.create_user(username='employee-owner')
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
                'full_name': 'New Employee',
                'email': 'new.employee@example.test',
                'initial_password': 'Initial-Employee-Pass-384!x',
                'confirm_initial_password': 'Initial-Employee-Pass-384!x',
                'department': self.department.pk,
                'designation': self.designation.pk,
                'hire_date': '2024-02-01',
                'date_of_birth': '1995-02-01',
            },
            format='json',
        )
        self.assertEqual(create_response.status_code, http_status.HTTP_201_CREATED)
        employee_url = reverse('employee-detail', args=[create_response.data['id']])
        update_response = client.patch(employee_url, {'address': 'HR updated'}, format='json')
        delete_response = client.delete(employee_url)
        self.assertEqual(update_response.status_code, http_status.HTTP_200_OK)
        self.assertEqual(delete_response.status_code, http_status.HTTP_204_NO_CONTENT)

    def test_staff_can_create_employee_account_with_hashed_initial_password(self):
        client = APIClient()
        client.force_authenticate(self.staff_user)
        payload = {
            'full_name': 'Aarav Sharma',
            'email': 'aarav@example.test',
            'initial_password': 'Initial-Aarav-Pass-384!x',
            'confirm_initial_password': 'Initial-Aarav-Pass-384!x',
            'department': self.department.pk,
            'designation': self.designation.pk,
            'phone': '+91 98765 43210',
            'hire_date': '2026-10-01',
            'date_of_birth': '1995-02-01',
            'employment_status': 'active',
        }

        first_response = client.post(reverse('employee-list'), payload, format='json')
        second_response = client.post(
            reverse('employee-list'),
            {
                **payload,
                'full_name': 'Meera Rao',
                'email': 'meera@example.test',
                'initial_password': 'Initial-Meera-Pass-384!x',
                'confirm_initial_password': 'Initial-Meera-Pass-384!x',
            },
            format='json',
        )

        self.assertEqual(first_response.status_code, http_status.HTTP_201_CREATED)
        self.assertEqual(second_response.status_code, http_status.HTTP_201_CREATED)
        self.assertEqual(first_response.data['employee_id'], 'PW-1001')
        self.assertEqual(second_response.data['employee_id'], 'PW-1002')
        self.assertEqual(first_response.data['first_name'], 'Aarav')
        self.assertEqual(first_response.data['last_name'], 'Sharma')
        created = Employee.objects.get(employee_id='PW-1001')
        self.assertEqual(created.user.email, 'aarav@example.test')
        self.assertEqual(created.user.first_name, 'Aarav')
        self.assertEqual(created.user.last_name, 'Sharma')
        self.assertTrue(created.user.check_password('Initial-Aarav-Pass-384!x'))
        self.assertNotEqual(created.user.password, 'Initial-Aarav-Pass-384!x')
        self.assertTrue(created.must_change_password)
        self.assertIsNone(created.password_changed_at)
        self.assertNotIn('initial_password', first_response.data)
        self.assertNotIn('confirm_initial_password', first_response.data)
        self.assertNotIn('user', first_response.data)
        login_response = APIClient().post(
            reverse('token_obtain_pair'),
            {'username': created.user.username, 'password': 'Initial-Aarav-Pass-384!x'},
            format='json',
        )
        self.assertEqual(login_response.status_code, http_status.HTTP_200_OK)
        from rest_framework_simplejwt.tokens import AccessToken
        username_access = AccessToken(login_response.data['access'])
        self.assertTrue(username_access['must_change_password'])
        self.assertEqual(username_access['role'], 'employee')
        self.assertEqual(int(username_access['user_id']), created.user_id)
        refreshed = APIClient().post(
            reverse('token_refresh'),
            {'refresh': login_response.data['refresh']},
            format='json',
        )
        self.assertEqual(refreshed.status_code, http_status.HTTP_200_OK)
        self.assertEqual(AccessToken(refreshed.data['access'])['role'], 'employee')

        email_login_response = APIClient().post(
            reverse('token_obtain_pair'),
            {'username': created.user.email.upper(), 'password': 'Initial-Aarav-Pass-384!x'},
            format='json',
        )
        self.assertEqual(email_login_response.status_code, http_status.HTTP_200_OK)
        self.assertTrue(AccessToken(email_login_response.data['access'])['must_change_password'])
        wrong_password_response = APIClient().post(
            reverse('token_obtain_pair'),
            {'username': created.user.username, 'password': 'incorrect-password'},
            format='json',
        )
        self.assertEqual(wrong_password_response.status_code, http_status.HTTP_401_UNAUTHORIZED)

        employee_client = APIClient()
        employee_client.credentials(HTTP_AUTHORIZATION=f"Bearer {login_response.data['access']}")
        blocked_response = employee_client.get(reverse('department-list'))
        self.assertEqual(blocked_response.status_code, http_status.HTTP_403_FORBIDDEN)
        self.assertEqual(blocked_response.data['code'], 'password_change_required')
        changed_response = employee_client.post(
            reverse('employee-password-change'),
            {
                'current_password': 'Initial-Aarav-Pass-384!x',
                'new_password': 'Aarav-New-Password-928!x',
                'confirm_password': 'Aarav-New-Password-928!x',
            },
            format='json',
        )
        self.assertEqual(changed_response.status_code, http_status.HTTP_200_OK)
        created.refresh_from_db()
        self.assertFalse(created.must_change_password)
        self.assertIsNotNone(created.password_changed_at)
        employee_client.credentials(HTTP_AUTHORIZATION=f"Bearer {changed_response.data['access']}")
        self.assertEqual(employee_client.get(reverse('department-list')).status_code, http_status.HTTP_200_OK)

    def test_existing_administrator_can_still_obtain_jwt_tokens(self):
        self.staff_user.set_password('Existing-Admin-Pass-928!x')
        self.staff_user.save(update_fields=['password'])
        response = APIClient().post(
            reverse('token_obtain_pair'),
            {'username': self.staff_user.username, 'password': 'Existing-Admin-Pass-928!x'},
            format='json',
        )
        self.assertEqual(response.status_code, http_status.HTTP_200_OK)
        from rest_framework_simplejwt.tokens import AccessToken
        self.assertEqual(AccessToken(response.data['access'])['role'], 'hr')
        refreshed = APIClient().post(
            reverse('token_refresh'),
            {'refresh': response.data['refresh']},
            format='json',
        )
        self.assertEqual(refreshed.status_code, http_status.HTTP_200_OK)
        self.assertEqual(AccessToken(refreshed.data['access'])['role'], 'hr')

    def test_current_account_endpoint_returns_server_derived_role_and_own_profile(self):
        employee_client = APIClient()
        employee_client.force_authenticate(self.employee_user)
        employee_response = employee_client.get(reverse('current-account'))
        self.assertEqual(employee_response.status_code, http_status.HTTP_200_OK)
        self.assertEqual(employee_response.data['role'], 'employee')
        self.assertEqual(employee_response.data['employee']['employee_id'], 'EMP-101')
        self.assertNotIn('user_id', employee_response.data['employee'])

        staff_client = APIClient()
        staff_client.force_authenticate(self.staff_user)
        staff_response = staff_client.get(reverse('current-account'))
        self.assertEqual(staff_response.status_code, http_status.HTTP_200_OK)
        self.assertEqual(staff_response.data['role'], 'hr')

    def test_initial_password_whitespace_is_preserved_during_jwt_login(self):
        client = APIClient()
        client.force_authenticate(self.staff_user)
        initial_password = '  Padded-Initial-Password-493!x  '
        created_response = client.post(
            reverse('employee-list'),
            {
                'full_name': 'Whitespace Account',
                'email': 'whitespace@example.test',
                'initial_password': initial_password,
                'confirm_initial_password': initial_password,
                'department': self.department.pk,
                'designation': self.designation.pk,
                'hire_date': '2026-10-01',
                'date_of_birth': '1995-02-01',
            },
            format='json',
        )
        self.assertEqual(created_response.status_code, http_status.HTTP_201_CREATED)
        login_response = APIClient().post(
            reverse('token_obtain_pair'),
            {'username': 'whitespace@example.test', 'password': initial_password},
            format='json',
        )
        self.assertEqual(login_response.status_code, http_status.HTTP_200_OK)

    def test_employee_creation_rejects_existing_email_and_mismatched_password(self):
        existing_user = get_user_model().objects.create_user(
            username='prepared-employee',
            email='prepared@example.test',
        )
        client = APIClient()
        client.force_authenticate(self.staff_user)
        response = client.post(
            reverse('employee-list'),
            {
                'full_name': 'Prepared Employee',
                'email': 'PREPARED@example.test',
                'initial_password': 'Initial-Prepared-Pass-384!x',
                'confirm_initial_password': 'Initial-Prepared-Pass-384!x',
                'department': self.department.pk,
                'designation': self.designation.pk,
                'hire_date': '2026-10-01',
                'date_of_birth': '1995-02-01',
            },
            format='json',
        )

        self.assertEqual(response.status_code, http_status.HTTP_400_BAD_REQUEST)
        self.assertIn('email', response.data)
        self.assertFalse(Employee.objects.filter(user=existing_user).exists())

        response = client.post(
            reverse('employee-list'),
            {
                'full_name': 'Another Employee',
                'email': 'another@example.test',
                'initial_password': 'Initial-Prepared-Pass-384!x',
                'confirm_initial_password': 'different-password',
                'department': self.department.pk,
                'designation': self.designation.pk,
                'hire_date': '2026-10-01',
                'date_of_birth': '1995-02-01',
            },
            format='json',
        )
        self.assertEqual(response.status_code, http_status.HTTP_400_BAD_REQUEST)
        self.assertIn('confirm_initial_password', response.data)

    def test_password_change_checks_current_password_and_enforces_fifty_day_cooldown(self):
        self.employee_user.set_password('Employee-Current-Password-384!x')
        self.employee_user.save(update_fields=['password'])
        self.employee.refresh_from_db()
        self.employee.must_change_password = False
        self.employee.password_changed_at = timezone.now() - timedelta(days=49)
        self.employee.save(update_fields=['must_change_password', 'password_changed_at'])
        client = APIClient()
        client.force_authenticate(self.employee_user)
        url = reverse('employee-password-change')

        invalid_current = client.post(
            url,
            {
                'current_password': 'not-the-current-password',
                'new_password': 'Employee-New-Password-928!x',
                'confirm_password': 'Employee-New-Password-928!x',
            },
            format='json',
        )
        self.assertEqual(invalid_current.status_code, http_status.HTTP_400_BAD_REQUEST)
        self.assertIn('current_password', invalid_current.data)

        too_early = client.post(
            url,
            {
                'current_password': 'Employee-Current-Password-384!x',
                'new_password': 'Employee-New-Password-928!x',
                'confirm_password': 'Employee-New-Password-928!x',
            },
            format='json',
        )
        self.assertEqual(too_early.status_code, http_status.HTTP_400_BAD_REQUEST)
        self.assertIn('available_at', too_early.data)

        self.employee.password_changed_at = timezone.now() - timedelta(days=51)
        self.employee.save(update_fields=['password_changed_at'])
        allowed = client.post(
            url,
            {
                'current_password': 'Employee-Current-Password-384!x',
                'new_password': 'Employee-New-Password-928!x',
                'confirm_password': 'Employee-New-Password-928!x',
            },
            format='json',
        )
        self.assertEqual(allowed.status_code, http_status.HTTP_200_OK)
        self.employee.refresh_from_db()
        first_change_time = self.employee.password_changed_at
        self.assertGreaterEqual(first_change_time, timezone.now() - timedelta(seconds=5))

        restarted = client.post(
            url,
            {
                'current_password': 'Employee-New-Password-928!x',
                'new_password': 'Employee-Next-Password-174!x',
                'confirm_password': 'Employee-Next-Password-174!x',
            },
            format='json',
        )
        self.assertEqual(restarted.status_code, http_status.HTTP_400_BAD_REQUEST)
        self.assertIn('available_at', restarted.data)


@override_settings(
    EMAIL_BACKEND='django.core.mail.backends.locmem.EmailBackend',
    PASSWORD_RESET_FRONTEND_URL='https://paywise.example/reset-password',
)
class PasswordRecoveryApiTests(TestCase):
    def setUp(self):
        self.user = get_user_model().objects.create_user(
            username='password-recovery-user',
            email='recovery@example.test',
            password='Old-Password-493!x',
            first_name='Recovery',
            last_name='User',
        )
        department = Department.objects.create(name='Recovery department')
        designation = Designation.objects.create(title='Recovery associate')
        self.employee = Employee.objects.create(
            user=self.user,
            employee_id='PW-9091',
            department=department,
            designation=designation,
            hire_date='2024-01-01',
            date_of_birth='1990-01-01',
            must_change_password=False,
            password_changed_at=timezone.now() - timedelta(days=60),
        )

    def _reset_payload(self, token=None):
        return {
            'uid': urlsafe_base64_encode(force_bytes(self.user.pk)),
            'token': token or default_token_generator.make_token(self.user),
            'new_password': 'New-Password-493!x',
            'confirm_password': 'New-Password-493!x',
        }

    def test_password_reset_request_has_same_public_response_for_known_and_unknown_email(self):
        client = APIClient()
        url = reverse('password-reset-request')
        known = client.post(url, {'email': self.user.email}, format='json')
        unknown = client.post(url, {'email': 'nobody@example.test'}, format='json')
        self.assertEqual(known.status_code, http_status.HTTP_200_OK)
        self.assertEqual(unknown.status_code, http_status.HTTP_200_OK)
        self.assertEqual(known.data, unknown.data)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn('https://paywise.example/reset-password?uid=', mail.outbox[0].body)

    def test_valid_expiring_reset_token_changes_the_password(self):
        response = APIClient().post(
            reverse('password-reset-confirm'),
            self._reset_payload(),
            format='json',
        )
        self.assertEqual(response.status_code, http_status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.employee.refresh_from_db()
        self.assertTrue(self.user.check_password('New-Password-493!x'))
        self.assertFalse(self.employee.must_change_password)
        self.assertGreater(self.employee.password_changed_at, timezone.now() - timedelta(seconds=5))

    def test_invalid_or_expired_reset_token_is_rejected(self):
        response = APIClient().post(
            reverse('password-reset-confirm'),
            self._reset_payload(token='invalid-token'),
            format='json',
        )
        self.assertEqual(response.status_code, http_status.HTTP_400_BAD_REQUEST)
        self.assertIn('token', response.data)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('Old-Password-493!x'))

    def test_password_reset_respects_the_existing_fifty_day_interval(self):
        self.employee.password_changed_at = timezone.now() - timedelta(days=10)
        self.employee.save(update_fields=['password_changed_at'])
        response = APIClient().post(
            reverse('password-reset-confirm'),
            self._reset_payload(),
            format='json',
        )
        self.assertEqual(response.status_code, http_status.HTTP_400_BAD_REQUEST)
        self.assertIn('available_at', response.data)
