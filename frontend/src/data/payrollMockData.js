// Illustrative payroll inputs for the standalone frontend. Only listed employees have sample salary records.
// demoDeductionRate is a flat demonstration rate, not a tax or statutory calculation.
const payrollMockData = [
  { employeeId: 'PW-1001', baseSalary: 7500, allowances: 1200, demoDeductionRate: 0.12 },
  { employeeId: 'PW-1002', baseSalary: 6800, allowances: 850, demoDeductionRate: 0.11 },
  { employeeId: 'PW-1003', baseSalary: 8200, allowances: 1400, demoDeductionRate: 0.13 },
  { employeeId: 'PW-1004', baseSalary: 5200, allowances: 600, demoDeductionRate: 0.10 },
  { employeeId: 'PW-1005', baseSalary: 6000, allowances: 2100, demoDeductionRate: 0.12 },
];

export default payrollMockData;