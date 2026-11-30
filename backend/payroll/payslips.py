"""Small dependency-free PDF payslip renderer for finalized payroll records."""

from decimal import Decimal


def _pdf_text(value):
    text = str(value or '').encode('latin-1', 'replace').decode('latin-1')
    return text.replace('\\', r'\\').replace('(', r'\(').replace(')', r'\)')


def render_payslip_pdf(record):
    employee = record.employee
    period = record.period
    lines = [
        'PAYWISE  |  PAYSLIP',
        f'Employee: {employee.employee_id}  {employee.first_name} {employee.last_name}',
        f'Department: {getattr(employee.department, "name", "- ")}  Designation: {getattr(employee.designation, "title", "-")}',
        f'Pay period: {period.start_date} to {period.end_date}  Status: {record.status.upper()}',
        '', 'EARNINGS',
        f'Basic Salary  INR {record.basic_salary:,.2f}',
        f'Allowances  INR {record.total_allowances:,.2f}',
        f'Bonus  INR {record.total_bonuses:,.2f}',
        f'Gross Earnings  INR {record.gross_salary:,.2f}',
        '', 'DEDUCTIONS',
        f'Unpaid Leave  INR {record.unpaid_leave_deduction:,.2f}',
        f'Attendance Absence  INR {record.attendance_deduction:,.2f}',
        *[f'{snapshot.rule_name}  INR {snapshot.amount:,.2f}' for snapshot in record.deduction_snapshots.all()],
        f'Other Deductions  INR {Decimal(record.total_deductions) - Decimal(record.unpaid_leave_deduction) - Decimal(record.attendance_deduction) - Decimal(record.statutory_deductions):,.2f}',
        f'Total Deductions  INR {record.total_deductions:,.2f}',
        '', f'NET SALARY  INR {record.net_salary:,.2f}',
    ]
    content = ['BT', '/F1 11 Tf', '50 790 Td']
    for index, line in enumerate(lines):
        if index:
            content.append('0 -30 Td' if line in {'EARNINGS', 'DEDUCTIONS'} else '0 -22 Td')
        content.append(f'({_pdf_text(line)}) Tj')
    content.append('ET')
    stream = '\n'.join(content).encode('latin-1')
    objects = [
        b'<< /Type /Catalog /Pages 2 0 R >>',
        b'<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
        b'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>',
        b'<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
        b'<< /Length ' + str(len(stream)).encode() + b' >>\nstream\n' + stream + b'\nendstream',
    ]
    pdf = bytearray(b'%PDF-1.4\n')
    offsets = [0]
    for number, obj in enumerate(objects, 1):
        offsets.append(len(pdf))
        pdf.extend(f'{number} 0 obj\n'.encode() + obj + b'\nendobj\n')
    xref = len(pdf)
    pdf.extend(f'xref\n0 {len(offsets)}\n0000000000 65535 f \n'.encode())
    for offset in offsets[1:]:
        pdf.extend(f'{offset:010d} 00000 n \n'.encode())
    pdf.extend(f'trailer\n<< /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF'.encode())
    return bytes(pdf)
