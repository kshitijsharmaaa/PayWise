from collections import Counter
import csv
from io import BytesIO, StringIO
from zipfile import ZIP_DEFLATED, ZipFile
from xml.etree.ElementTree import Element, SubElement, tostring
from decimal import Decimal

from django.core.exceptions import ObjectDoesNotExist
from django.db.models import Count, Q, Sum
from django.utils import timezone
from django.http import HttpResponse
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
from leaves.services import count_working_leave_days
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


def _xlsx_from_csv_text(content):
    rows = list(csv.reader(StringIO(content.lstrip('\ufeff'))))
    ns = 'http://schemas.openxmlformats.org/spreadsheetml/2006/main'
    rel_ns = 'http://schemas.openxmlformats.org/officeDocument/2006/relationships'
    worksheet = Element(f'{{{ns}}}worksheet')
    sheet_data = SubElement(worksheet, f'{{{ns}}}sheetData')
    for row_index, values in enumerate(rows, start=1):
        row = SubElement(sheet_data, f'{{{ns}}}row', {'r': str(row_index)})
        for column_index, value in enumerate(values):
            column = ''
            number = column_index + 1
            while number:
                number, remainder = divmod(number - 1, 26)
                column = chr(65 + remainder) + column
            cell = SubElement(row, f'{{{ns}}}c', {'r': f'{column}{row_index}', 't': 'inlineStr'})
            inline = SubElement(cell, f'{{{ns}}}is')
            SubElement(inline, f'{{{ns}}}t').text = value
    workbook = Element(f'{{{ns}}}workbook')
    sheets = SubElement(workbook, f'{{{ns}}}sheets')
    SubElement(sheets, f'{{{ns}}}sheet', {'name': 'PayWise Export', 'sheetId': '1', f'{{{rel_ns}}}id': 'rId1'})
    archive = BytesIO()
    with ZipFile(archive, 'w', ZIP_DEFLATED) as book:
        book.writestr('[Content_Types].xml', '<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>')
        book.writestr('_rels/.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>')
        book.writestr('xl/workbook.xml', tostring(workbook, encoding='utf-8', xml_declaration=True))
        book.writestr('xl/_rels/workbook.xml.rels', '<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/></Relationships>')
        book.writestr('xl/worksheets/sheet1.xml', tostring(worksheet, encoding='utf-8', xml_declaration=True))
    return archive.getvalue()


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
    from types import SimpleNamespace
    approved_leave_days = sum(
        count_working_leave_days(SimpleNamespace(
            start_date=max(row.start_date, start or row.start_date),
            end_date=min(row.end_date, end or row.end_date),
            day_part=row.day_part,
        ))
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
        source_appraisal__isnull=True,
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


@api_view(['GET'])
@permission_classes([IsAuthenticated])
def reports_export(request):
    user = request.user
    staff = is_hr_or_admin(user)
    try:
        own_employee = user.employee_profile
    except ObjectDoesNotExist:
        own_employee = None
    if not staff and own_employee is None:
        raise PermissionDenied('An employee profile is required to export reports.')
    kind = request.query_params.get('type', '')
    allowed = {'payroll', 'leaves', 'appraisals', 'salary_history', 'departments'}
    if kind not in allowed:
        raise ValidationError({'type': f'Choose one of: {", ".join(sorted(allowed))}.'})
    if kind in {'appraisals', 'departments'} and not staff:
        raise PermissionDenied('This report is available to HR staff and administrators.')
    export_format = request.query_params.get('format', 'xlsx' if request.path.endswith('.xlsx') else 'csv')
    if export_format not in {'csv', 'xlsx'}:
        raise ValidationError({'format': 'Choose csv or xlsx.'})
    response = HttpResponse(content_type='text/csv; charset=utf-8')
    response['Content-Disposition'] = f'attachment; filename="paywise-{kind}-{timezone.localdate().isoformat()}.csv"'
    response.write('\ufeff')
    writer = csv.writer(response)
    if kind == 'payroll':
        rows = PayrollRecord.objects.select_related('employee', 'period').filter(
            status__in=[PayrollRecord.Status.APPROVED, PayrollRecord.Status.PAID],
        )
        if not staff:
            rows = rows.filter(employee=own_employee)
        writer.writerow(['Employee ID', 'Employee', 'Period start', 'Period end', 'Basic salary', 'Allowances', 'Bonus', 'Gross', 'Unpaid leave deduction', 'Attendance deduction', 'Configured statutory deductions', 'Total deductions', 'Net', 'Status'])
        for row in rows.order_by('period__start_date', 'employee__employee_id'):
            writer.writerow([row.employee.employee_id, f'{row.employee.first_name} {row.employee.last_name}'.strip(), row.period.start_date, row.period.end_date, row.basic_salary, row.total_allowances, row.total_bonuses, row.gross_salary, row.unpaid_leave_deduction, row.attendance_deduction, row.statutory_deductions, row.total_deductions, row.net_salary, row.status])
    elif kind == 'leaves':
        rows = LeaveRequest.objects.select_related('employee', 'employee__user', 'reviewer')
        if not staff:
            rows = rows.filter(employee=own_employee)
        writer.writerow(['Employee ID', 'Employee', 'Type', 'Start date', 'End date', 'Day part', 'Status', 'Reason', 'Reviewer', 'Review remarks'])
        for row in rows.order_by('start_date', 'employee__employee_id'):
            writer.writerow([row.employee.employee_id, f'{row.employee.first_name} {row.employee.last_name}'.strip(), row.leave_type, row.start_date, row.end_date, row.day_part, row.status, row.reason, row.reviewer.get_username() if row.reviewer_id else '', row.review_remarks])
    elif kind == 'appraisals':
        rows = Appraisal.objects.select_related('employee', 'employee__user', 'decided_by')
        writer.writerow(['Employee ID', 'Employee', 'Period', 'Current salary', 'Expected hike %', 'Expected revised salary', 'Approved hike %', 'Approved revised salary', 'Rating', 'Decision', 'Hold reason code', 'Effective date', 'Approver', 'Remarks'])
        for row in rows.order_by('appraisal_date', 'employee__employee_id'):
            writer.writerow([row.employee.employee_id, f'{row.employee.first_name} {row.employee.last_name}'.strip(), row.appraisal_period, row.current_salary, row.hike_percentage, row.revised_salary, row.approved_hike_percentage or '', row.approved_revised_salary or '', row.performance_rating, row.decision, row.hold_reason_code, row.effective_date, row.decided_by.get_username() if row.decided_by_id else '', row.decision_remarks])
    elif kind == 'salary_history':
        rows = SalaryHistory.objects.select_related('employee', 'employee__user')
        if not staff:
            rows = rows.filter(employee=own_employee)
        writer.writerow(['Employee ID', 'Employee', 'Effective from', 'Base salary', 'Source', 'Remarks'])
        for row in rows.order_by('employee__employee_id', 'effective_from'):
            writer.writerow([row.employee.employee_id, f'{row.employee.first_name} {row.employee.last_name}'.strip(), row.effective_from, row.base_salary, 'Appraisal' if row.source_appraisal_id else 'Initial', row.remarks])
    else:
        rows = Employee.objects.filter(employment_status=Employee.EmploymentStatus.ACTIVE).values('department__name').annotate(employee_count=Count('id')).order_by('department__name')
        writer.writerow(['Department', 'Active employees'])
        for row in rows:
            writer.writerow([row['department__name'] or 'Unassigned', row['employee_count']])
    if export_format == 'xlsx':
        xlsx = _xlsx_from_csv_text(response.content.decode('utf-8-sig'))
        workbook_response = HttpResponse(xlsx, content_type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
        workbook_response['Content-Disposition'] = f'attachment; filename="paywise-{kind}-{timezone.localdate().isoformat()}.xlsx"'
        return workbook_response
    return response
