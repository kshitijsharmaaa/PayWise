import secrets
from decimal import Decimal

from django.contrib.auth import get_user_model
from django.db import IntegrityError, transaction
from rest_framework import serializers

from .models import Department, Designation, Employee


class DepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = ['id', 'name', 'description', 'created_at']
        read_only_fields = ['id', 'created_at']


class DesignationSerializer(serializers.ModelSerializer):
    department = serializers.PrimaryKeyRelatedField(
        queryset=Department.objects.all(),
        required=False,
        allow_null=True,
    )

    class Meta:
        model = Designation
        fields = ['id', 'title', 'description', 'department', 'created_at']
        read_only_fields = ['id', 'created_at']


class EmployeeSerializer(serializers.ModelSerializer):
    employee_id = serializers.CharField(read_only=True)
    basic_salary = serializers.DecimalField(
        max_digits=14, decimal_places=2, min_value=Decimal('0.01'),
        required=False, write_only=True,
    )
    first_name = serializers.CharField(max_length=150, required=True, allow_blank=False)
    last_name = serializers.CharField(max_length=150, required=True, allow_blank=False)
    email = serializers.EmailField(max_length=254, required=True, allow_blank=False)
    address = serializers.CharField(
        required=True,
        allow_blank=False,
        trim_whitespace=True,
        error_messages={
            'blank': 'Please enter a valid address.',
            'required': 'Please enter a valid address.',
        },
    )
    current_address = serializers.CharField(required=False, allow_blank=True, trim_whitespace=True)
    reporting_manager = serializers.PrimaryKeyRelatedField(
        queryset=Employee.objects.all(), required=False, allow_null=True,
    )
    department = serializers.PrimaryKeyRelatedField(queryset=Department.objects.all(), required=True)
    designation = serializers.PrimaryKeyRelatedField(queryset=Designation.objects.all(), required=True)

    class Meta:
        model = Employee
        fields = [
            'id',
            'employee_id',
            'basic_salary',
            'first_name',
            'middle_name',
            'last_name',
            'email',
            'phone',
            'date_of_birth',
            'gender',
            'address',
            'current_address',
            'same_as_permanent_address',
            'marital_status',
            'family_relationship',
            'family_member_name',
            'family_contact_number',
            'emergency_contact_number',
            'emergency_contact_relationship',
            'department',
            'designation',
            'hire_date',
            'employment_type',
            'employment_status',
            'reporting_manager',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'employee_id', 'created_at', 'updated_at']

    def validate_email(self, value):
        email = value.strip().lower()
        employees = Employee.objects.filter(email__iexact=email)
        users = get_user_model()._default_manager.filter(email__iexact=email)
        if self.instance is not None:
            employees = employees.exclude(pk=self.instance.pk)
            users = users.exclude(pk=self.instance.user_id)
        if employees.exists() or users.filter(employee_profile__isnull=False).exists():
            raise serializers.ValidationError('This email address is already registered.')
        return email

    def validate(self, attrs):
        required_values = {
            'first_name': attrs.get('first_name', getattr(self.instance, 'first_name', '')),
            'last_name': attrs.get('last_name', getattr(self.instance, 'last_name', '')),
            'email': attrs.get('email', getattr(self.instance, 'email', '')),
            'address': attrs.get('address', getattr(self.instance, 'address', '')),
            'department': attrs.get('department', getattr(self.instance, 'department', None)),
            'designation': attrs.get('designation', getattr(self.instance, 'designation', None)),
            'hire_date': attrs.get('hire_date', getattr(self.instance, 'hire_date', None)),
        }
        missing = {
            field: 'This field is required.'
            for field, value in required_values.items()
            if value is None or (isinstance(value, str) and not value.strip())
        }
        if missing:
            raise serializers.ValidationError(missing)

        same_address = attrs.get(
            'same_as_permanent_address',
            getattr(self.instance, 'same_as_permanent_address', False),
        )
        permanent_address = attrs.get('address', getattr(self.instance, 'address', '')).strip()
        current_address = attrs.get('current_address', getattr(self.instance, 'current_address', '')).strip()
        if same_address:
            attrs['current_address'] = permanent_address
        elif not current_address:
            raise serializers.ValidationError({'current_address': 'Please enter a valid address.'})

        manager = attrs.get('reporting_manager', getattr(self.instance, 'reporting_manager', None))
        if self.instance and manager and manager.pk == self.instance.pk:
            raise serializers.ValidationError({'reporting_manager': 'An employee cannot report to themselves.'})

        department = attrs.get('department', getattr(self.instance, 'department', None))
        designation = attrs.get('designation', getattr(self.instance, 'designation', None))
        if department and designation and designation.department_id not in (None, department.pk):
            raise serializers.ValidationError({
                'designation': 'Please select a designation valid for the chosen department.'
            })

        relation = attrs.get('family_relationship', getattr(self.instance, 'family_relationship', ''))
        member_name = attrs.get('family_member_name', getattr(self.instance, 'family_member_name', ''))
        contact = attrs.get('family_contact_number', getattr(self.instance, 'family_contact_number', ''))
        if relation and not member_name:
            raise serializers.ValidationError({'family_member_name': 'Enter the family member name.'})
        if relation and not contact:
            raise serializers.ValidationError({'family_contact_number': 'Enter the family member contact number.'})
        if not relation and (member_name or contact):
            raise serializers.ValidationError({'family_relationship': 'Select the family relationship.'})

        emergency_relationship = attrs.get(
            'emergency_contact_relationship',
            getattr(self.instance, 'emergency_contact_relationship', ''),
        )
        emergency_number = attrs.get(
            'emergency_contact_number',
            getattr(self.instance, 'emergency_contact_number', ''),
        )
        if bool(emergency_relationship) != bool(emergency_number):
            raise serializers.ValidationError({
                'emergency_contact_relationship': 'Enter both the emergency contact relationship and number.'
            })
        return attrs

    @staticmethod
    def _create_linked_user(first_name, last_name, email):
        user_model = get_user_model()
        username_field = user_model.USERNAME_FIELD
        username_max_length = user_model._meta.get_field(username_field).max_length
        username = email
        if len(username) > username_max_length or user_model._default_manager.filter(
            **{f'{username_field}__iexact': username}
        ).exists():
            username = f'employee-{secrets.token_hex(16)}'
        return user_model._default_manager.create_user(
            **{
                username_field: username,
                'email': email,
                'first_name': first_name,
                'last_name': last_name,
                'password': secrets.token_urlsafe(48),
            }
        )

    def create(self, validated_data):
        first_name = validated_data['first_name']
        last_name = validated_data['last_name']
        email = validated_data['email']
        basic_salary = validated_data.pop('basic_salary', None)
        with transaction.atomic():
            user_model = get_user_model()
            user = user_model._default_manager.filter(email__iexact=email).first()
            if user is None:
                try:
                    with transaction.atomic():
                        user = self._create_linked_user(first_name, last_name, email)
                except IntegrityError:
                    user = user_model._default_manager.filter(email__iexact=email).first()
                    if user is None:
                        raise
            if user.is_staff or user.is_superuser:
                raise serializers.ValidationError({
                    'email': 'This email is assigned to an HR or administrator account.'
                })
            user.first_name = first_name
            user.last_name = last_name
            user.email = email
            user.save(update_fields=['first_name', 'last_name', 'email'])
            try:
                employee = Employee.objects.create(user=user, **validated_data)
                if basic_salary is not None:
                    from appraisals.services import create_initial_salary

                    create_initial_salary(
                        actor=self.context['request'].user,
                        employee_id=employee.pk,
                        base_salary=basic_salary,
                        effective_from=employee.hire_date,
                        remarks='Initial salary recorded during employee registration.',
                    )
                return employee
            except IntegrityError as error:
                if Employee.objects.filter(email__iexact=email).exists():
                    raise serializers.ValidationError({
                        'email': 'This email address is already registered.'
                    }) from error
                raise

    def update(self, instance, validated_data):
        with transaction.atomic():
            employee = super().update(instance, validated_data)
            user = employee.user
            user.first_name = employee.first_name
            user.last_name = employee.last_name
            user.email = employee.email or ''
            user.save(update_fields=['first_name', 'last_name', 'email'])
            return employee
