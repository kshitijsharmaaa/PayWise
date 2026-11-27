from collections import Counter
from decimal import Decimal

from django.core.exceptions import ObjectDoesNotExist
from django.db.models import Count, Q, Sum
from django.utils import timezone
from django.utils.dateparse import parse_date
from rest_framework.decorators import api_view, permission_classes
from rest_framework.exceptions import PermissionDenied, ValidationError
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from appraisals.models import Appraisal, SalaryHistory
from attendance.models import Attendance
from employees.models import Department, Employee
from employees.permissions import is_hr_or_admin
from leaves.models import LeaveRequest
from payroll.models import PayrollPeriod, PayrollRecord
from salary_components.models import SalaryComponent


def _date_param(params, name):
    value = params.get(name)
    if not value:
        return None
    parsed = parse_date(value)
    if parsed is None:
        raise ValidationError({name: 'Enter a valid date in YYYY-MM-DD format.'})
    return parsed


def _date_range(queryset, field, start, end):
    if start:
        queryset = queryset.filter(**{f'{field}__gte': start})
    if end:
        queryset = queryset.filter(**{f'{field}__lte': end})
    return queryset


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def reports_overview(request):
    """Return authorization-scoped, aggregate-only analytics for the dashboard."""
    user = request.user
    staff = is_hr_or_admin(user)
    try:
        own_employee = user.employee_profile
    except ObjectDoesNotExist:
        own_employee = None
    if not staff and own_employee is None:
        raise PermissionDenied('An employee profile is required to view reports.')

    params = request.query_params
    start = _date_param(params, 'start_date')
    end = _date_param(params, 'end_date')
    if start and end and end < start:
        raise ValidationError({'end_date': 'End date cannot precede start date.'})

    employees = Employee.objects.select_related('department')
    if not staff:
        employees = employees.filter(pk=own_employee.pk)
        requested_employee = params.get('employee')
        if requested_employee and str(own_employee.pk) != requested_employee:
            raise PermissionDenied('Employees may view reports for their own profile only.')
    if params.get('department'):
        if not params['department'].isdigit():
            raise ValidationError({'department': 'Select a valid department.'})
        if not Department.objects.filter(pk=params['department']).exists():
            raise ValidationError({'department': 'Select a valid department.'})
        employees = employees.filter(department_id=params['department'])
    if staff and params.get('employee'):
        if not params['employee'].isdigit():
            raise ValidationError({'employee': 'Select a valid employee.'})
        if not Employee.objects.filter(pk=params['employee']).exists():
            raise ValidationError({'employee': 'Select a valid employee.'})
        employees = employees.filter(pk=params['employee'])
    employee_ids = employees.values('pk')
    active_employees = employees.filter(employment_status=Employee.EmploymentStatus.ACTIVE) if staff else employees

    attendance = Attendance.objects.filter(employee_id__in=employee_ids)
    attendance = _date_range(attendance, 'attendance_date', start, end)
    attendance_status = params.get('attendance_status')
    if attendance_status:
        if attendance_status not in Attendance.Status.values:
            raise ValidationError({'attendance_status': 'Select a valid attendance status.'})
        attendance = attendance.filter(status=attendance_status)
    attendance_counts = {row['status']: row['count'] for row in attendance.values('status').annotate(count=Count('id'))}

    leaves = LeaveRequest.objects.filter(employee_id__in=employee_ids)
    if start:
        leaves = leaves.filter(end_date__gte=start)
    if end:
        leaves = leaves.filter(start_date__lte=end)
    leave_status = params.get('leave_status')
    if leave_status:
        if leave_status not in LeaveRequest.Status.values:
            raise ValidationError({'leave_status': 'Select a valid leave status.'})
        leaves = leaves.filter(status=leave_status)
    leave_counts = {row['status']: row['count'] for row in leaves.values('status').annotate(count=Count('id'))}
    approved_leave_days = sum(
        (min(row.end_date, end or row.end_date) - max(row.start_date, start or row.start_date)).days + 1
        for row in leaves.filter(status=LeaveRequest.Status.APPROVED)
    )

    payroll = PayrollRecord.objects.filter(
        employee_id__in=employee_ids,
        status__in=[PayrollRecord.Status.APPROVED, PayrollRecord.Status.PAID],
    ).select_related('period', 'employee__department')
    if params.get('payroll_status'):
        payroll_status = params['payroll_status']
        if payroll_status not in [PayrollRecord.Status.APPROVED, PayrollRecord.Status.PAID]:
            raise ValidationError({'payroll_status': 'Only approved or paid payroll may be included in expenditure reports.'})
        payroll = payroll.filter(status=payroll_status)
    payroll_period_id = params.get('payroll_period')
    selected_period = None
    if payroll_period_id:
        if not payroll_period_id.isdigit():
            raise ValidationError({'payroll_period': 'Select a valid payroll period.'})
        try:
            selected_period = PayrollPeriod.objects.get(pk=payroll_period_id)
        except PayrollPeriod.DoesNotExist as exc:
            raise ValidationError({'payroll_period': 'Select a valid payroll period.'}) from exc
        payroll = payroll.filter(period=selected_period)
    if start:
        payroll = payroll.filter(period__end_date__gte=start)
    if end:
        payroll = payroll.filter(period__start_date__lte=end)
    payroll_summary = payroll.aggregate(
        record_count=Count('id'),
        gross=Sum('gross_salary'),
        deductions=Sum('total_deductions'),
        net=Sum('net_salary'),
    )
    payroll_summary = {
        **payroll_summary,
        'gross': payroll_summary['gross'] or Decimal('0.00'),
        'deductions': payroll_summary['deductions'] or Decimal('0.00'),
        'net': payroll_summary['net'] or Decimal('0.00'),
    }
    payroll_trend = list(payroll.values(
        'period_id', 'period__start_date', 'period__end_date',
    ).annotate(
        record_count=Count('id'), gross=Sum('gross_salary'),
        deductions=Sum('total_deductions'), net=Sum('net_salary'),
    ).order_by('period__start_date'))
    department_payroll = list(payroll.values('employee__department_id', 'employee__department__name').annotate(
        record_count=Count('id'), gross=Sum('gross_salary'), net=Sum('net_salary'),
    ).order_by('employee__department__name')) if staff else []

    department_distribution = list(active_employees.values('department_id', 'department__name').annotate(
        employee_count=Count('id', distinct=True),
    ).order_by('department__name')) if staff else []
    employee_count = active_employees.count()

    if staff:
        appraisal_rows = Appraisal.objects.filter(employee_id__in=employee_ids)
        appraisal_rows = _date_range(appraisal_rows, 'appraisal_date', start, end)
        appraisal_decision = params.get('appraisal_decision')
        if appraisal_decision:
            if appraisal_decision not in Appraisal.Decision.values:
                raise ValidationError({'appraisal_decision': 'Select a valid appraisal decision.'})
            appraisal_rows = appraisal_rows.filter(decision=appraisal_decision)
        appraisal_counts = {row['decision']: row['count'] for row in appraisal_rows.values('decision').annotate(count=Count('id'))}
    else:
        appraisal_counts = {}

    as_of = end or (selected_period.end_date if selected_period else None) or start or timezone.localdate()
    verified_salary_employee_ids = SalaryHistory.objects.filter(
        source_appraisal__isnull=True, is_assignment_revision=False,
        employee_id__in=employee_ids,
    ).values('employee_id')
    latest_salary_rows = SalaryHistory.objects.filter(
        employee_id__in=verified_salary_employee_ids,
        effective_from__lte=as_of,
    ).select_related('employee').order_by('employee_id', '-effective_from', '-id')
    latest_salaries = {}
    for salary_row in latest_salary_rows:
        latest_salaries.setdefault(salary_row.employee_id, salary_row.base_salary)
    salary_distribution = [
        {'salary': str(salary), 'employee_count': count}
        for salary, count in sorted(Counter(latest_salaries.values()).items())
    ] if staff else []

    components = SalaryComponent.objects.filter(
        employee_id__in=employee_ids,
        is_active=True,
        effective_start_date__lte=as_of,
    )
    components = components.filter(Q(effective_end_date__isnull=True) | Q(effective_end_date__gte=as_of))
    component_summary = list(components.values('component_type').annotate(
        component_count=Count('id'), total_amount=Sum('amount'),
    ).order_by('component_type'))

    return Response({
        'scope': 'organization' if staff else 'employee',
        'employee_count': employee_count,
        'department_distribution': department_distribution,
        'attendance': {
            'total_records': attendance.count(),
            'by_status': {status: attendance_counts.get(status, 0) for status in Attendance.Status.values},
        },
        'leave': {
            'total_requests': leaves.count(),
            'by_status': {status: leave_counts.get(status, 0) for status in LeaveRequest.Status.values},
            'approved_days': approved_leave_days,
        },
        'payroll': {
            'summary': payroll_summary,
            'trend': payroll_trend,
            'by_department': department_payroll,
        },
        'appraisals': {
            'total': sum(appraisal_counts.values()),
            'by_decision': {decision: appraisal_counts.get(decision, 0) for decision in Appraisal.Decision.values} if staff else {},
        },
        'salary_distribution': salary_distribution,
        'salary_components': component_summary,
    })
