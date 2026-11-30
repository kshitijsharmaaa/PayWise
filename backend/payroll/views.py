from decimal import Decimal
from io import BytesIO
from zipfile import ZIP_DEFLATED, ZipFile

from django.db import IntegrityError
from django.http import HttpResponse
from rest_framework import status
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.viewsets import ModelViewSet

from employees.permissions import is_hr_or_admin
from .models import PayrollAdjustment, PayrollDeductionRule, PayrollPeriod, PayrollRecord
from .permissions import (
    PayrollAdjustmentPermission,
    PayrollPeriodPermission,
    PayrollRecordPermission,
)
from .serializers import (
    PayrollAdjustmentSerializer,
    PayrollDeductionRuleSerializer,
    PayrollPeriodSerializer,
    PayrollRecordSerializer,
)
from .services import (
    PayrollAuthorizationError,
    PayrollWorkflowError,
    approve_payroll,
    create_payroll_adjustment,
    delete_payroll_adjustment,
    mark_payroll_paid,
    process_payroll,
    update_payroll_adjustment,
)
from .payslips import render_payslip_pdf


class PayrollPeriodViewSet(ModelViewSet):
    queryset = PayrollPeriod.objects.all()
    serializer_class = PayrollPeriodSerializer
    permission_classes = [PayrollPeriodPermission]

    @action(detail=True, methods=['get'], url_path='payslips.zip')
    def payslips_zip(self, request, *args, **kwargs):
        if not is_hr_or_admin(request.user):
            raise PermissionDenied('Only authorized payroll staff may download bulk payslips.')
        period = self.get_object()
        records = PayrollRecord.objects.select_related('employee__department', 'employee__designation', 'period').filter(
            period=period, status__in=[PayrollRecord.Status.APPROVED, PayrollRecord.Status.PAID],
        ).order_by('employee__employee_id')
        archive = BytesIO()
        with ZipFile(archive, 'w', ZIP_DEFLATED) as bundle:
            for record in records:
                bundle.writestr(f'{record.employee.employee_id}-{period.start_date}.pdf', render_payslip_pdf(record))
        response = HttpResponse(archive.getvalue(), content_type='application/zip')
        response['Content-Disposition'] = f'attachment; filename="paywise-payslips-{period.start_date}.zip"'
        return response


class PayrollDeductionRuleViewSet(ModelViewSet):
    queryset = PayrollDeductionRule.objects.all()
    serializer_class = PayrollDeductionRuleSerializer
    permission_classes = [PayrollPeriodPermission]
    http_method_names = ['get', 'post', 'put', 'patch', 'head', 'options']


class PayrollRecordViewSet(ModelViewSet):
    serializer_class = PayrollRecordSerializer
    permission_classes = [PayrollRecordPermission]

    def get_queryset(self):
        queryset = PayrollRecord.objects.select_related(
            'employee', 'employee__user', 'period', 'processed_by', 'approved_by', 'paid_by'
        )
        if is_hr_or_admin(self.request.user):
            return queryset
        return queryset.filter(
            employee__user_id=self.request.user.pk,
            status__in=[PayrollRecord.Status.APPROVED, PayrollRecord.Status.PAID],
        )

    def perform_create(self, serializer):
        if not is_hr_or_admin(self.request.user):
            raise PermissionDenied('Only HR staff can create payroll records.')
        basic = serializer.validated_data['basic_salary']
        try:
            serializer.save(
                total_allowances=Decimal('0.00'),
                total_bonuses=Decimal('0.00'),
                gross_salary=basic,
                total_deductions=Decimal('0.00'),
                net_salary=basic,
            )
        except IntegrityError as exc:
            raise ValidationError('A payroll record already exists for this employee and period.') from exc

    def perform_update(self, serializer):
        record = self.get_object()
        if not is_hr_or_admin(self.request.user):
            raise PermissionDenied('Only HR staff can update payroll records.')
        if record.status != PayrollRecord.Status.DRAFT:
            raise ValidationError('Only draft payroll records can be edited.')
        basic = serializer.validated_data.get('basic_salary', record.basic_salary)
        gross = basic + record.total_allowances + record.total_bonuses
        net = gross - record.total_deductions
        if net < 0:
            raise ValidationError({'basic_salary': 'Basic salary cannot be lower than current deductions.'})
        serializer.save(gross_salary=gross, net_salary=net)

    def perform_destroy(self, instance):
        if instance.status != PayrollRecord.Status.DRAFT:
            raise ValidationError('Only draft payroll records can be deleted.')
        instance.delete()

    def _run_transition(self, request, operation):
        if not is_hr_or_admin(request.user):
            raise PermissionDenied('Only HR staff can change payroll status.')
        try:
            record = operation(self.get_object().pk, request.user)
        except PayrollAuthorizationError as exc:
            raise PermissionDenied(str(exc)) from exc
        except PayrollWorkflowError as exc:
            raise ValidationError(str(exc)) from exc
        except PayrollRecord.DoesNotExist as exc:
            raise NotFound() from exc
        return Response(self.get_serializer(record).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['get'])
    def payslip(self, request, *args, **kwargs):
        record = self.get_object()
        if record.status not in {PayrollRecord.Status.APPROVED, PayrollRecord.Status.PAID}:
            raise ValidationError('Payslips are available after payroll approval.')
        response = HttpResponse(render_payslip_pdf(record), content_type='application/pdf')
        response['Content-Disposition'] = f'attachment; filename="{record.employee.employee_id}-{record.period.start_date}-payslip.pdf"'
        return response

    @action(detail=True, methods=['post'])
    def process(self, request, *args, **kwargs):
        return self._run_transition(request, process_payroll)

    @action(detail=True, methods=['post'])
    def approve(self, request, *args, **kwargs):
        return self._run_transition(request, approve_payroll)

    @action(detail=True, methods=['post'], url_path='mark-paid')
    def mark_paid(self, request, *args, **kwargs):
        return self._run_transition(request, mark_payroll_paid)


class PayrollAdjustmentViewSet(ModelViewSet):
    serializer_class = PayrollAdjustmentSerializer
    permission_classes = [PayrollAdjustmentPermission]
    queryset = PayrollAdjustment.objects.select_related('payroll_record', 'created_by')

    def perform_create(self, serializer):
        data = serializer.validated_data
        try:
            adjustment = create_payroll_adjustment(
                actor=self.request.user,
                payroll_record_id=data['payroll_record'].pk,
                adjustment_type=data['adjustment_type'],
                amount=data['amount'],
                reason=data['reason'],
            )
        except PayrollAuthorizationError as exc:
            raise PermissionDenied(str(exc)) from exc
        except PayrollWorkflowError as exc:
            raise ValidationError(str(exc)) from exc
        except PayrollRecord.DoesNotExist as exc:
            raise NotFound() from exc
        serializer.instance = adjustment

    def perform_update(self, serializer):
        try:
            serializer.instance = update_payroll_adjustment(
                actor=self.request.user,
                adjustment_id=serializer.instance.pk,
                changes=serializer.validated_data,
            )
        except PayrollAuthorizationError as exc:
            raise PermissionDenied(str(exc)) from exc
        except PayrollWorkflowError as exc:
            raise ValidationError(str(exc)) from exc
        except PayrollAdjustment.DoesNotExist as exc:
            raise NotFound() from exc
        except PayrollRecord.DoesNotExist as exc:
            raise NotFound() from exc

    def perform_destroy(self, instance):
        try:
            delete_payroll_adjustment(actor=self.request.user, adjustment_id=instance.pk)
        except PayrollAuthorizationError as exc:
            raise PermissionDenied(str(exc)) from exc
        except PayrollWorkflowError as exc:
            raise ValidationError(str(exc)) from exc
        except PayrollAdjustment.DoesNotExist as exc:
            raise NotFound() from exc
        except PayrollRecord.DoesNotExist as exc:
            raise NotFound() from exc
