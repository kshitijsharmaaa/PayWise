# Payroll calculation assumptions

- HR enters the basic salary for each employee and payroll period because the current Employee model has no salary field.
- An active allowance or deduction applies when its effective date range intersects any date in the payroll period. Its full configured amount is counted once; the amount is not prorated.
- Bonuses and extra deductions are separate `PayrollAdjustment` records with a required reason and the creating user recorded. Adjustments can be changed only while payroll is draft.
- No tax rates, statutory deductions, unpaid-leave rules, or other company policies are inferred or applied.
- Processing snapshots the current component and adjustment totals on the payroll record. Processing is allowed only once; processed records cannot be recalculated or edited. Approval and payment are separate recorded transitions.
