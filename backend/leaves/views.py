from rest_framework import status
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, PermissionDenied, ValidationError
from rest_framework.response import Response
from rest_framework.viewsets import ModelViewSet
from rest_framework.permissions import BasePermission, IsAdminUser
from django.db.models import Q
from django.db import transaction
from django.utils.dateparse import parse_date

from employees.models import Employee
from .models import CompanyHoliday, LeaveBalance, LeavePolicy, LeaveRequest
from .permissions import LeaveRequestPermission, is_staff_user
from .serializers import CompanyHolidaySerializer, LeaveBalanceSerializer, LeavePolicySerializer, LeaveRequestSerializer
from .services import LeaveReviewError, ensure_no_leave_overlap, review_leave_request


class LeaveRequestViewSet(ModelViewSet):
    serializer_class = LeaveRequestSerializer
    permission_classes = [LeaveRequestPermission]

    def get_queryset(self):
        queryset = LeaveRequest.objects.select_related(
            'employee',
            'employee__user',
            'employee__department',
            'employee__designation',
            'reviewer',
        )
        if not is_staff_user(self.request.user):
            queryset = queryset.filter(
                Q(employee__user_id=self.request.user.pk)
                | Q(employee__reporting_manager__user=self.request.user)
            )
        params = self.request.query_params
        search = params.get('search', '').strip()
        if search:
            queryset = queryset.filter(
                Q(employee__employee_id__icontains=search)
                | Q(employee__user__first_name__icontains=search)
                | Q(employee__user__last_name__icontains=search)
            )
        for param, field in [('status', 'status'), ('leave_type', 'leave_type')]:
            value = params.get(param)
            if value:
                queryset = queryset.filter(**{field: value})
        start = params.get('start_date')
        end = params.get('end_date')
        if start:
            parsed_start = parse_date(start)
            if parsed_start is None:
                raise ValidationError({'start_date': 'Enter a valid date in YYYY-MM-DD format.'})
            queryset = queryset.filter(end_date__gte=parsed_start)
        if end:
            parsed_end = parse_date(end)
            if parsed_end is None:
                raise ValidationError({'end_date': 'Enter a valid date in YYYY-MM-DD format.'})
            queryset = queryset.filter(start_date__lte=parsed_end)
        if start and end and parsed_end < parsed_start:
            raise ValidationError({'end_date': 'End filter date cannot precede start filter date.'})
        return queryset


    def perform_create(self, serializer):
        try:
            employee = self.request.user.employee_profile
        except Employee.DoesNotExist as exc:
            raise PermissionDenied('An employee profile is required to submit leave.') from exc
        with transaction.atomic():
            Employee.objects.select_for_update().get(pk=employee.pk)
            try:
                ensure_no_leave_overlap(employee, serializer.validated_data['start_date'], serializer.validated_data['end_date'])
            except ValueError as exc:
                raise ValidationError({'end_date': str(exc)}) from exc
            serializer.save(employee=employee)

    def perform_update(self, serializer):
        employee = serializer.instance.employee
        start_date = serializer.validated_data.get('start_date', serializer.instance.start_date)
        end_date = serializer.validated_data.get('end_date', serializer.instance.end_date)
        with transaction.atomic():
            Employee.objects.select_for_update().get(pk=employee.pk)
            try:
                ensure_no_leave_overlap(employee, start_date, end_date, exclude_id=serializer.instance.pk)
            except ValueError as exc:
                raise ValidationError({'end_date': str(exc)}) from exc
            serializer.save()

    def _review(self, request, decision):
        leave_request = self.get_object()
        remarks = request.data.get('remarks', '')
        if not isinstance(remarks, str):
            raise ValidationError({'remarks': 'Remarks must be text.'})
        if len(remarks) > 2000:
            raise ValidationError({'remarks': 'Remarks cannot exceed 2000 characters.'})
        try:
            leave_request = review_leave_request(
                leave_request.pk,
                request.user,
                decision,
                remarks,
            )
        except LeaveRequest.DoesNotExist as exc:
            raise NotFound() from exc
        except LeaveReviewError as exc:
            raise ValidationError(str(exc)) from exc
        return Response(self.get_serializer(leave_request).data, status=status.HTTP_200_OK)

    @action(detail=True, methods=['post'])
    def approve(self, request, *args, **kwargs):
        return self._review(request, LeaveRequest.Status.APPROVED)

    @action(detail=True, methods=['post'])
    def reject(self, request, *args, **kwargs):
        return self._review(request, LeaveRequest.Status.REJECTED)


class LeavePolicyViewSet(ModelViewSet):
    queryset = LeavePolicy.objects.all()
    serializer_class = LeavePolicySerializer
    permission_classes = [IsAdminUser]
    http_method_names = ['get', 'post', 'put', 'patch', 'head', 'options']


class CompanyHolidayViewSet(ModelViewSet):
    queryset = CompanyHoliday.objects.all()
    serializer_class = CompanyHolidaySerializer
    permission_classes = [IsAdminUser]
    http_method_names = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options']


class LeaveBalancePermission(BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and (
            request.method in {'GET', 'HEAD', 'OPTIONS'} or is_staff_user(request.user)
        ))


class LeaveBalanceViewSet(ModelViewSet):
    serializer_class = LeaveBalanceSerializer
    permission_classes = [LeaveBalancePermission]
    http_method_names = ['get', 'post', 'put', 'patch', 'head', 'options']

    def get_queryset(self):
        queryset = LeaveBalance.objects.select_related('employee')
        if not is_staff_user(self.request.user):
            queryset = queryset.filter(
                Q(employee__user=self.request.user)
                | Q(employee__reporting_manager__user=self.request.user)
            )
        year = self.request.query_params.get('year')
        if year:
            try:
                year = int(year)
            except ValueError as exc:
                raise ValidationError({'year': 'Enter a calendar year.'}) from exc
            queryset = queryset.filter(year=year)
        return queryset

    def perform_create(self, serializer):
        if not is_staff_user(self.request.user):
            raise PermissionDenied('Only HR staff may assign leave balances.')
        serializer.save()

    def perform_update(self, serializer):
        if not is_staff_user(self.request.user):
            raise PermissionDenied('Only HR staff may update leave balances.')
        serializer.save()
