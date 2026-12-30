export interface PayrollBreakdown {
  grossSalary: number;
  basicSalary: number;
  hra: number;
  allowances: number;
  pfEmployee: number;
  pfEmployer: number;
  taxDeduction: number;
  deductions: number;
  netSalary: number;
}

/**
 * Shared statutory Indian payroll breakdown used across batch calculation, UI preview, and verification tests.
 * Structure: 50% Basic, 20% HRA (40% of Basic), 30% Special Allowances; 12% Basic PF; PT Rs 200 or 5% TDS above Rs 50k.
 */
export function calculatePayrollBreakdown(grossMonthly: number, extraDeductions = 0): PayrollBreakdown {
  const grossSalary = Math.max(0, Math.round(Number(grossMonthly) || 0));
  const basicSalary = Math.round(grossSalary * 0.5);
  const hra = Math.round(basicSalary * 0.4);
  const allowances = Math.max(0, grossSalary - (basicSalary + hra));
  const pfEmployee = Math.round(basicSalary * 0.12);
  const pfEmployer = pfEmployee;
  const taxDeduction = grossSalary > 50000 ? Math.round(grossSalary * 0.05) : (grossSalary > 0 ? 200 : 0);
  const deductions = Math.max(0, Math.round(Number(extraDeductions) || 0));
  const netSalary = Math.max(0, Math.round(grossSalary - pfEmployee - taxDeduction - deductions));

  return {
    grossSalary,
    basicSalary,
    hra,
    allowances,
    pfEmployee,
    pfEmployer,
    taxDeduction,
    deductions,
    netSalary
  };
}
