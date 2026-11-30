from datetime import date
from django.db.models import Q

from django.db import IntegrityError
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, ValidationError
from rest_framework.response import Response
from rest_framework.viewsets import ModelViewSet
from rest_framework.mixins import CreateModelMixin, ListModelMixin, RetrieveModelMixin
from rest_framework.viewsets import GenericViewSet

from employees.models import Employee
from employees.permissions import is_hr_or_admin
from .models import Appraisal, SalaryHistory
from .permissions import AppraisalPermission
from .serializers import AppraisalDecisionSerializer, AppraisalSerializer, SalaryHistorySerializer
from .services import can_manage_appraisal, current_salary_as_of, decide_appraisal


class AppraisalViewSet(ModelViewSet):
    serializer_class = AppraisalSerializer
    permission_classes = [AppraisalPermission]
    http_method_names = ['get', 'post', 'put', 'patch', 'head', 'options']

    def get_queryset(self):
        queryset = Appraisal.objects.select_related(
            'employee', 'employee__department', 'employee__designation',
            'created_by', 'decided_by',
        ).prefetch_related('decision_history__actor')
        if not is_hr_or_admin(self.request.user):
            queryset = queryset.filter(employee__reporting_manager__user=self.request.user)
        search = self.request.query_params.get('search', '').strip()
        period = self.request.query_params.get('period', '').strip()
        decision = self.request.query_params.get('decision', '').strip()
        if search:
            queryset = queryset.filter(
                Q(employee__employee_id__icontains=search)
                | Q(employee__first_name__icontains=search)
                | Q(employee__last_name__icontains=search)
                | Q(employee__email__icontains=search)
            )
        if period:
            queryset = queryset.filter(appraisal_period__iexact=period)
        if decision:
            queryset = queryset.filter(decision=decision)
        return queryset.distinct()

    def get_object(self):
        obj = super().get_object()
        if not can_manage_appraisal(self.request.user, obj.employee):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('You may only manage appraisals for your direct reports.')
        return obj

    def perform_create(self, serializer):
        try:
            serializer.instance = serializer.save()
        except Employee.DoesNotExist as exc:
            raise NotFound('Employee was not found.') from exc
        except ValueError as exc:
            raise ValidationError({'current_salary': str(exc)}) from exc
        except PermissionError as exc:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied(str(exc)) from exc
        except IntegrityError as exc:
            raise ValidationError({'appraisal_period': 'An appraisal already exists for this employee and period.'}) from exc

    def perform_update(self, serializer):
        if serializer.instance.decision != Appraisal.Decision.PENDING:
            raise ValidationError('Only pending appraisals may be edited.')
        serializer.save()

    @action(detail=False, methods=['get'], url_path='current-salary')
    def current_salary(self, request):
        employee_id = request.query_params.get('employee')
        as_of = request.query_params.get('as_of')
        if not employee_id or not as_of:
            raise ValidationError({'detail': 'Employee and as_of date are required.'})
        try:
            as_of = date.fromisoformat(as_of)
            employee = Employee.objects.get(pk=employee_id)
        except (ValueError, Employee.DoesNotExist) as exc:
            raise NotFound('Employee or date was not found.') from exc
        if not can_manage_appraisal(request.user, employee):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('You may only view salary information for your direct reports.')
        return Response({'employee': employee.pk, 'as_of': as_of, 'current_salary': current_salary_as_of(employee, as_of)})

    @action(detail=True, methods=['post'])
    def decision(self, request, *args, **kwargs):
        serializer = AppraisalDecisionSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        decision = serializer.validated_data['decision']
        approved_hike_percentage = serializer.validated_data.get('approved_hike_percentage')
        hold_reason_code = serializer.validated_data.get('hold_reason_code', '')
        hold_reason = serializer.validated_data.get('hold_reason', '')
        remarks = serializer.validated_data.get('decision_remarks', '')
        if decision == Appraisal.Decision.ON_HOLD and not hold_reason_code:
            raise ValidationError({'hold_reason_code': 'Choose a hold reason when placing an appraisal on hold.'})
        if decision == Appraisal.Decision.APPROVED and approved_hike_percentage is None:
            raise ValidationError({'approved_hike_percentage': 'Approved hike percentage is required.'})
        if decision in {Appraisal.Decision.APPROVED, Appraisal.Decision.REJECTED} and not remarks.strip():
            raise ValidationError({'decision_remarks': 'Decision remarks are required when approving or rejecting an appraisal.'})
        try:
            appraisal = decide_appraisal(
                appraisal_id=self.get_object().pk,
                actor=request.user,
                decision=decision,
                hold_reason_code=hold_reason_code,
                hold_reason=hold_reason,
                approved_hike_percentage=approved_hike_percentage,
                remarks=remarks,
            )
        except Appraisal.DoesNotExist as exc:
            raise NotFound() from exc
        except ValueError as exc:
            raise ValidationError({'decision': str(exc)}) from exc
        except PermissionError as exc:
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied(str(exc)) from exc
        except IntegrityError as exc:
            raise ValidationError({'effective_date': 'A salary change is already scheduled for this employee and effective date.'}) from exc
        return Response(self.get_serializer(appraisal).data)


class SalaryHistoryViewSet(ListModelMixin, RetrieveModelMixin, CreateModelMixin, GenericViewSet):
    serializer_class = SalaryHistorySerializer
    http_method_names = ['get', 'post', 'head', 'options']

    def get_queryset(self):
        queryset = SalaryHistory.objects.select_related(
            'employee', 'employee__department', 'source_appraisal', 'created_by',
        )
        if not is_hr_or_admin(self.request.user):
            scope = Q(employee__reporting_manager__user=self.request.user)
            try:
                scope |= Q(employee=self.request.user.employee_profile)
            except Employee.DoesNotExist:
                pass
            queryset = queryset.filter(scope)
        search = self.request.query_params.get('search', '').strip()
        employee_id = self.request.query_params.get('employee', '').strip()
        if search:
            queryset = queryset.filter(
                Q(employee__employee_id__icontains=search)
                | Q(employee__first_name__icontains=search)
                | Q(employee__last_name__icontains=search)
            )
        if employee_id:
            queryset = queryset.filter(employee_id=employee_id)
        return queryset

    def get_permissions(self):
        from rest_framework.permissions import IsAuthenticated
        return [IsAuthenticated()]

    def create(self, request, *args, **kwargs):
        if not is_hr_or_admin(request.user):
            from rest_framework.exceptions import PermissionDenied
            raise PermissionDenied('Only HR staff or administrators may record initial salaries.')
        try:
            return super().create(request, *args, **kwargs)
        except Employee.DoesNotExist as exc:
            raise NotFound('Employee was not found.') from exc
        except ValueError as exc:
            message = str(exc)
            field = 'employee' if 'already been recorded' in message else 'effective_from' if 'effective' in message else 'base_salary'
            raise ValidationError({field: message}) from exc
        except IntegrityError as exc:
            raise ValidationError({'effective_from': 'An initial salary or conflicting salary entry already exists.'}) from exc
