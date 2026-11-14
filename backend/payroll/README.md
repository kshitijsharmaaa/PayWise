# Payroll calculation assumptions

- HR enters the basic salary for each employee and payroll period because the current Employee model has no salary field.
- An active allowance or deduction applies when its effective date range intersects any date in the payroll period. Its full configured amount is counted once; the amount is not prorated.
- Bonuses and extra deductions are separate `PayrollAdjustment` records with a required reason and the creating user recorded. Adjustments can be changed only while payroll is draft.
- No tax rates, statutory deductions, unpaid-leave rules, or other company policies are inferred or applied.
- Processing snapshots the current component and adjustment totals on the payroll record. Processing is allowed only once; processed records cannot be recalculated or edited. Approval and payment are separate recorded transitions.
- Approved appraisals create an effective-dated base salary history entry. Payroll periods use the latest approved entry effective on the period start date; draft records are refreshed from that rate when processed. Already processed, approved, or paid payroll records are never rewritten.
- Before an approved appraisal establishes salary history, HR continues to enter a verified basic salary on each payroll record. The appraisal form can use the latest finalized payroll record as a baseline, or HR can enter a verified starting salary when none exists.
