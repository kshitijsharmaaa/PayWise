import secrets

from django.contrib.auth import get_user_model, password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from rest_framework import serializers

from .models import Department, Designation, Employee


class DepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = ['id', 'name', 'description', 'parent', 'created_at']
        read_only_fields = ['id', 'created_at']

    def validate_parent(self, parent):
        if parent is None:
            return None
        if parent.parent_id:
            raise serializers.ValidationError('Select a top-level department.')
        if self.instance and (parent.pk == self.instance.pk or self.instance.subdepartments.exists()):
            raise serializers.ValidationError('This department cannot be moved under the selected parent.')
        return parent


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
    initial_password = serializers.CharField(write_only=True, required=False, trim_whitespace=False)
    confirm_initial_password = serializers.CharField(write_only=True, required=False, trim_whitespace=False)
    first_name = serializers.CharField(max_length=150, required=True, allow_blank=False)
    last_name = serializers.CharField(max_length=150, required=True, allow_blank=False)
    email = serializers.EmailField(max_length=254, required=True, allow_blank=False)
    address = serializers.CharField(required=True, allow_blank=False, trim_whitespace=True)
    department = serializers.PrimaryKeyRelatedField(queryset=Department.objects.all(), required=True)
    designation = serializers.PrimaryKeyRelatedField(queryset=Designation.objects.all(), required=True)

    class Meta:
        model = Employee
        fields = [
            'id',
            'employee_id',
            'initial_password',
            'confirm_initial_password',
            'first_name',
            'last_name',
            'email',
            'phone',
            'date_of_birth',
            'gender',
            'address',
            'marital_status',
            'family_relationship',
            'family_member_name',
            'family_contact_number',
            'department',
            'designation',
            'hire_date',
            'employment_status',
            'created_at',
            'updated_at',
        ]
        read_only_fields = ['id', 'employee_id', 'created_at', 'updated_at']

    def validate_email(self, value):
        email = value.strip()
        employees = Employee.objects.filter(email__iexact=email)
        users = get_user_model()._default_manager.filter(email__iexact=email)
        if self.instance is not None:
            employees = employees.exclude(pk=self.instance.pk)
            users = users.exclude(pk=self.instance.user_id)
        if employees.exists() or users.filter(employee_profile__isnull=False).exists():
            raise serializers.ValidationError('An employee with this email address already exists.')
        return email

    def validate(self, attrs):
        initial = attrs.get('initial_password')
        confirmation = attrs.get('confirm_initial_password')
        if initial is not None or confirmation is not None:
            if self.instance is not None:
                raise serializers.ValidationError({'initial_password': 'Set initial passwords when creating an account.'})
            if initial != confirmation:
                raise serializers.ValidationError({'confirm_initial_password': 'The passwords do not match.'})
            candidate = get_user_model()(
                email=attrs.get('email', ''),
                first_name=attrs.get('first_name', ''),
                last_name=attrs.get('last_name', ''),
            )
            try:
                password_validation.validate_password(initial, user=candidate)
            except DjangoValidationError as exc:
                raise serializers.ValidationError({'initial_password': exc.messages}) from exc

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

        department = attrs.get('department', getattr(self.instance, 'department', None))
        designation = attrs.get('designation', getattr(self.instance, 'designation', None))
        if department and designation and designation.department_id not in (None, department.pk):
            raise serializers.ValidationError({
                'designation': 'Select a designation assigned to the chosen department.'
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
        initial_password = validated_data.pop('initial_password', None)
        validated_data.pop('confirm_initial_password', None)
        first_name = validated_data['first_name']
        last_name = validated_data['last_name']
        email = validated_data['email']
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
            if initial_password is not None:
                user.set_password(initial_password)
                user.save(update_fields=['password'])
                validated_data['must_change_password'] = True
            try:
                return Employee.objects.create(user=user, **validated_data)
            except IntegrityError as error:
                if Employee.objects.filter(email__iexact=email).exists():
                    raise serializers.ValidationError({
                        'email': 'An employee with this email address already exists.'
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
