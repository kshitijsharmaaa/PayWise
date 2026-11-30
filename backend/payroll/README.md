# Payroll calculation assumptions

- Basic salary is selected from effective-dated salary history when available. Until salary history exists, HR supplies a verified basic salary on the draft payroll record.
- Active salary components effective within the payroll period contribute their configured amounts once; they are not prorated.
- Bonuses and other one-off adjustments are explicit `PayrollAdjustment` rows with a reason and creating user. They can be changed only while payroll is draft.
- Approved unpaid leave is counted using the effective weekday calendar, company holidays, and half-day markers. The effective policy chooses a working-day or calendar-day divisor, and the deduction is snapshotted on the payroll record.
- Optional `PayrollDeductionRule` rows define fixed or percentage calculations, salary basis, effective dates, caps, salary thresholds, and eligible employment types. Tax and statutory rules are not inferred; configure jurisdiction-appropriate rules before expecting them.
- Gross salary is basic salary plus allowances and bonuses. Net salary is gross salary less salary-component deductions, configured rules, unpaid leave, and one-off deductions.
- Processing records the component totals, unpaid leave amount, statutory rule totals, and per-rule snapshots. Processing is allowed only once; processed records cannot be recalculated or edited.
- Approval and paid status are separate recorded transitions. The user who processes a payroll record cannot approve the same record. Marking a record paid is an internal status only and does not initiate a bank transfer.
- Approved appraisals create effective-dated base salary history. Payroll uses the latest approved salary effective on the period start date; finalized payroll snapshots are never rewritten.

Finalized records support individual PDF payslips and HR/admin bulk ZIP downloads. CSV report exports are available through `/api/reports/export.csv`.
