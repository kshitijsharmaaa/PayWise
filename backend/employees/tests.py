from datetime import timedelta

from django.core.exceptions import ValidationError
from django.test import SimpleTestCase
from django.utils import timezone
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
                'id', 'user', 'employee_id', 'department', 'designation', 'phone',
                'hire_date', 'date_of_birth', 'address', 'employment_status',
                'created_at', 'updated_at',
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
