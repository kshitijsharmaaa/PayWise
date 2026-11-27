from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import IntegrityError
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.viewsets import ModelViewSet

from employees.models import Employee
from employees.permissions import is_hr_or_admin
from .models import SalaryAssignment, SalaryComponent
from .permissions import SalaryAssignmentPermission, SalaryComponentPermission
from .serializers import SalaryAssignmentSerializer, SalaryComponentSerializer
from .services import (
    SalaryComponentWriteConflict,
    create_salary_component,
    deactivate_salary_component,
    update_salary_component,
)
from .services_assignments import create_salary_assignment


class SalaryAssignmentViewSet(ModelViewSet):
    serializer_class = SalaryAssignmentSerializer
    permission_classes = [SalaryAssignmentPermission]
    http_method_names = ['get', 'post', 'head', 'options']

    def get_queryset(self):
        queryset = SalaryAssignment.objects.select_related('employee', 'employee__user')
        if is_hr_or_admin(self.request.user):
            return queryset
        return queryset.filter(employee__user_id=self.request.user.pk)

    def perform_create(self, serializer):
        if not is_hr_or_admin(self.request.user):
            raise PermissionDenied('Only HR staff can assign or revise salaries.')
        data = dict(serializer.validated_data)
        components = data.pop('components', [])
        employee = data.pop('employee')
        try:
            serializer.instance = create_salary_assignment(
                employee_id=employee.pk,
                components=components,
                **data,
            )
        except DjangoValidationError as exc:
            raise ValidationError(exc.message_dict if hasattr(exc, 'message_dict') else exc.messages) from exc
        except SalaryComponentWriteConflict as exc:
            raise ValidationError(str(exc)) from exc
        except Employee.DoesNotExist as exc:
            raise NotFound('Employee not found.') from exc
        except IntegrityError as exc:
            raise ValidationError('The salary assignment conflicts with an existing effective period.') from exc


class SalaryComponentViewSet(ModelViewSet):
    serializer_class = SalaryComponentSerializer
    permission_classes = [SalaryComponentPermission]
    http_method_names = ['get', 'post', 'put', 'patch', 'head', 'options']

    def get_queryset(self):
        queryset = SalaryComponent.objects.select_related('employee', 'employee__user')
        if is_hr_or_admin(self.request.user):
            return queryset
        return queryset.filter(employee__user_id=self.request.user.pk)

    def perform_create(self, serializer):
        if not is_hr_or_admin(self.request.user):
            raise PermissionDenied('Only HR staff can create salary components.')
        try:
            serializer.instance = create_salary_component(serializer.validated_data)
        except DjangoValidationError as exc:
            raise ValidationError(exc.message_dict if hasattr(exc, 'message_dict') else exc.messages) from exc
        except SalaryComponentWriteConflict as exc:
            raise ValidationError(str(exc)) from exc
        except Employee.DoesNotExist as exc:
            raise NotFound('Employee not found.') from exc

    def perform_update(self, serializer):
        if not is_hr_or_admin(self.request.user):
            raise PermissionDenied('Only HR staff can update salary components.')
        try:
            serializer.instance = update_salary_component(
                serializer.instance.pk,
                serializer.validated_data,
            )
        except DjangoValidationError as exc:
            raise ValidationError(exc.message_dict if hasattr(exc, 'message_dict') else exc.messages) from exc
        except SalaryComponentWriteConflict as exc:
            raise ValidationError(str(exc)) from exc
        except SalaryComponent.DoesNotExist as exc:
            raise NotFound() from exc
        except Employee.DoesNotExist as exc:
            raise NotFound('Employee not found.') from exc

    @action(detail=True, methods=['post'])
    def deactivate(self, request, *args, **kwargs):
        if not is_hr_or_admin(request.user):
            raise PermissionDenied('Only HR staff can deactivate salary components.')
        component = self.get_object()
        try:
            component = deactivate_salary_component(component.pk)
        except DjangoValidationError as exc:
            raise ValidationError(exc.message_dict if hasattr(exc, 'message_dict') else exc.messages) from exc
        except SalaryComponentWriteConflict as exc:
            raise ValidationError(str(exc)) from exc
        except SalaryComponent.DoesNotExist as exc:
            raise NotFound() from exc
        except Employee.DoesNotExist as exc:
            raise NotFound('Employee not found.') from exc
        return Response(self.get_serializer(component).data)
