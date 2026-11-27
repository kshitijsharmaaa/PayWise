import re
from uuid import uuid4

from django.contrib.auth import get_user_model, password_validation
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError, transaction
from rest_framework import serializers

from .models import Department, Designation, Employee


class LinkedUserEmailField(serializers.EmailField):
    def get_attribute(self, instance):
        return instance.user.email


class DepartmentSerializer(serializers.ModelSerializer):
    class Meta:
        model = Department
        fields = ['id', 'name', 'description', 'created_at']
        read_only_fields = ['id', 'created_at']


class DesignationSerializer(serializers.ModelSerializer):
    class Meta:
        model = Designation
        fields = ['id', 'title', 'description', 'created_at']
        read_only_fields = ['id', 'created_at']


class EmployeeSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(write_only=True, required=False, trim_whitespace=True)
    email = LinkedUserEmailField(required=False)
    username = serializers.CharField(source='user.username', read_only=True)
    first_name = serializers.CharField(source='user.first_name', read_only=True)
    last_name = serializers.CharField(source='user.last_name', read_only=True)
    initial_password = serializers.CharField(write_only=True, required=False, trim_whitespace=False)
    confirm_initial_password = serializers.CharField(write_only=True, required=False, trim_whitespace=False)

    class Meta:
        model = Employee
        fields = [
            'id', 'username', 'first_name', 'last_name', 'email', 'full_name',
            'initial_password', 'confirm_initial_password', 'employee_id',
            'department', 'designation', 'phone', 'hire_date', 'date_of_birth',
            'address', 'employment_status', 'created_at', 'updated_at',
        ]
        read_only_fields = ['id', 'employee_id', 'created_at', 'updated_at']

    def validate(self, attrs):
        if self.instance is not None:
            if 'initial_password' in attrs or 'confirm_initial_password' in attrs:
                raise serializers.ValidationError({
                    'initial_password': 'Passwords can only be set when creating an employee account.',
                })
            email = attrs.get('email')
            if email:
                users = get_user_model().objects.filter(email__iexact=email)
                if users.exclude(pk=self.instance.user_id).exists():
                    raise serializers.ValidationError({'email': 'An account with this email already exists.'})
            return attrs

        full_name = attrs.get('full_name', '').strip()
        email = attrs.get('email', '').strip()
        initial_password = attrs.get('initial_password')
        confirmation = attrs.get('confirm_initial_password')
        errors = {}
        if not full_name:
            errors['full_name'] = 'Enter the employee’s full name.'
        if not email:
            errors['email'] = 'Enter an email address.'
        elif get_user_model().objects.filter(email__iexact=email).exists():
            errors['email'] = 'An account with this email already exists.'
        if not initial_password:
            errors['initial_password'] = 'Enter an initial password.'
        if initial_password != confirmation:
            errors['confirm_initial_password'] = 'The passwords do not match.'
        if errors:
            raise serializers.ValidationError(errors)

        first_name, last_name = self._split_name(full_name)
        candidate = get_user_model()(email=email, first_name=first_name, last_name=last_name)
        try:
            password_validation.validate_password(initial_password, user=candidate)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({'initial_password': exc.messages}) from exc
        return attrs

    @staticmethod
    def _split_name(full_name):
        parts = full_name.strip().split(maxsplit=1)
        return (parts[0], parts[1] if len(parts) > 1 else '')

    @staticmethod
    def _lock_employee_creation_namespace():
        # API-created profiles serialize ID allocation using a stable row lock.
        anchor = Department.objects.select_for_update().order_by('pk').first()
        if anchor is None:
            raise serializers.ValidationError({'department': 'Create a department before adding an employee.'})

    @staticmethod
    def _new_user(email, full_name, password):
        user_model = get_user_model()
        first_name, last_name = EmployeeSerializer._split_name(full_name)
        local_part = email.split('@', maxsplit=1)[0]
        base = re.sub(r'[^A-Za-z0-9_.+-]', '', local_part).strip('._+-') or 'employee'
        for _attempt in range(5):
            username = f'{base[:135]}-{uuid4().hex[:8]}'
            if user_model.objects.filter(username=username).exists():
                continue
            try:
                with transaction.atomic():
                    return user_model.objects.create_user(
                        username=username,
                        email=email,
                        first_name=first_name,
                        last_name=last_name,
                        password=password,
                    )
            except IntegrityError:
                continue
        raise serializers.ValidationError({'email': 'Could not provision a unique username. Please retry.'})

    @staticmethod
    def _next_employee_id():
        largest = 1000
        for existing_id in Employee.objects.values_list('employee_id', flat=True):
            match = re.fullmatch(r'PW-(\d+)', existing_id, flags=re.IGNORECASE)
            if match:
                largest = max(largest, int(match.group(1)))
        return f'PW-{largest + 1}'

    @transaction.atomic
    def create(self, validated_data):
        self._lock_employee_creation_namespace()
        full_name = validated_data.pop('full_name').strip()
        email = validated_data.pop('email').strip()
        password = validated_data.pop('initial_password')
        validated_data.pop('confirm_initial_password')
        if get_user_model().objects.filter(email__iexact=email).exists():
            raise serializers.ValidationError({'email': 'An account with this email already exists.'})
        user = self._new_user(email, full_name, password)

        for _attempt in range(5):
            employee_id = self._next_employee_id()
            try:
                with transaction.atomic():
                    return Employee.objects.create(
                        user=user,
                        employee_id=employee_id,
                        must_change_password=True,
                        password_changed_at=None,
                        **validated_data,
                    )
            except IntegrityError:
                if Employee.objects.filter(employee_id=employee_id).exists():
                    continue
                raise
        raise serializers.ValidationError({'employee_id': 'Could not allocate a unique employee ID. Please retry.'})

    def update(self, instance, validated_data):
        full_name = validated_data.pop('full_name', None)
        email = validated_data.pop('email', None)
        if full_name is not None:
            instance.user.first_name, instance.user.last_name = self._split_name(full_name)
        if email is not None:
            instance.user.email = email
        if full_name is not None or email is not None:
            instance.user.save(update_fields=['first_name', 'last_name', 'email'])
        return super().update(instance, validated_data)

    def to_representation(self, instance):
        data = super().to_representation(instance)
        data['email'] = instance.user.email
        return data
