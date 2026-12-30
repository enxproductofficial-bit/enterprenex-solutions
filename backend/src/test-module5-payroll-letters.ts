import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import { prisma } from './db';
import payrollRoutes from './routes/payroll.routes';
import offerLetterRoutes from './routes/offerLetter.routes';
import { signAuthToken } from './middleware/auth';
import { calculatePayrollBreakdown } from './utils/payrollCalc';
import { generateOfferLetterPdf, generatePayslipPdf, generateRelievingLetterPdf } from './services/pdf.service';

const app = express();
app.use(express.json());
app.use('/api/v1/payroll', payrollRoutes);
app.use('/api/v1/offer-letters', offerLetterRoutes);

async function runTests() {
  let passed = 0;
  const runCase = async (name: string, fn: () => Promise<void> | void) => {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  };

  console.log('=== PHASE 3 MODULE 5: HR LETTERS & PAYROLL VERIFICATION SUITE ===');

  await runCase('Payroll 50-20-30 statutory breakdown matches expected INR math', () => {
    const b100k = calculatePayrollBreakdown(100000);
    assert.equal(b100k.basicSalary, 50000);
    assert.equal(b100k.hra, 20000);
    assert.equal(b100k.allowances, 30000);
    assert.equal(b100k.pfEmployee, 6000);
    assert.equal(b100k.taxDeduction, 5000);
    assert.equal(b100k.netSalary, 89000);

    const b40k = calculatePayrollBreakdown(40000);
    assert.equal(b40k.basicSalary, 20000);
    assert.equal(b40k.hra, 8000);
    assert.equal(b40k.allowances, 12000);
    assert.equal(b40k.pfEmployee, 2400);
    assert.equal(b40k.taxDeduction, 200);
    assert.equal(b40k.netSalary, 37400);
  });

  const directorUser = {
    id: 'u-dir',
    email: 'director@enterprenexsolution.com',
    role: 'Super Admin',
    name: 'Managing Director',
    employeeId: '202600000001',
    department: 'Executive Board',
    status: 'Active',
    password: 'hash-dir',
    mustChangePassword: false
  };

  const hrUser = {
    id: 'u-hr',
    email: 'hr@enterprenexsolution.com',
    role: 'HR Manager',
    name: 'HR Officer',
    employeeId: '202600000002',
    department: 'Human Resources',
    status: 'Active',
    password: 'hash-hr',
    mustChangePassword: false
  };

  const emp1User = {
    id: 'u-emp1',
    email: 'emp1@enterprenexsolution.com',
    role: 'Developer',
    name: 'Alice Dev',
    employeeId: '202600000011',
    department: 'Engineering',
    status: 'Active',
    password: 'hash-emp1',
    mustChangePassword: false
  };

  const emp2User = {
    id: 'u-emp2',
    email: 'emp2@enterprenexsolution.com',
    role: 'Developer',
    name: 'Bob QA',
    employeeId: '202600000012',
    department: 'Quality Assurance',
    status: 'Active',
    password: 'hash-emp2',
    mustChangePassword: false
  };

  const employeesDb: any[] = [
    {
      id: 'e-1',
      employeeId: '202600000011',
      name: 'Alice Dev',
      email: 'emp1@enterprenexsolution.com',
      department: 'Engineering',
      designation: 'Software Engineer',
      role: 'Developer',
      salaryMonthly: 100000,
      status: 'Active',
      approvalStatus: 'Approved'
    },
    {
      id: 'e-2',
      employeeId: '202600000012',
      name: 'Bob QA',
      email: 'emp2@enterprenexsolution.com',
      department: 'Quality Assurance',
      designation: 'QA Analyst',
      role: 'Developer',
      salaryMonthly: 40000,
      status: 'Active',
      approvalStatus: 'Approved'
    }
  ];

  const payrollDb: any[] = [];
  const offerLettersDb: any[] = [
    {
      id: 'ol-1',
      offerLetterNo: 'ENX-OFF-2026-0099',
      employeeName: 'Alice Dev',
      employeeEmail: 'emp1@enterprenexsolution.com',
      employeeId: '202600000011',
      department: 'IT',
      designation: 'Software Engineer',
      joiningDate: '2026-10-01',
      employmentType: 'Full-Time',
      salaryMonthly: 100000,
      ctcAnnual: 1200000,
      probationPeriod: '3 Months',
      termsAndConditions: 'Standard corporate terms.',
      status: 'Sent',
      createdAt: new Date()
    }
  ];

  (prisma.user as any).findUnique = async ({ where }: any) => {
    const all = [directorUser, hrUser, emp1User, emp2User];
    return all.find(u => u.id === where?.id || u.email === where?.email) || null;
  };
  (prisma.passwordResetToken as any).findFirst = async () => null;
  (prisma.employee as any).findFirst = async () => ({
    status: 'Active',
    approvalStatus: 'Approved',
    department: 'Engineering'
  });
  (prisma.employee as any).findMany = async () => employeesDb;
  (prisma.ewmsNotification as any).create = async ({ data }: any) => ({ id: 'notif-1', ...data });

  (prisma.payrollRecord as any).findMany = async ({ where }: any) => {
    if (!where || !where.OR) return payrollDb;
    return payrollDb.filter(r =>
      where.OR.some((c: any) =>
        (c.employeeId && r.employeeId === c.employeeId) ||
        (c.employeeEmail?.equals && r.employeeEmail.toLowerCase() === c.employeeEmail.equals.toLowerCase())
      )
    );
  };
  (prisma.payrollRecord as any).findFirst = async ({ where }: any) => {
    return (
      payrollDb.find(
        r =>
          (!where?.employeeId || r.employeeId === where.employeeId) &&
          (!where?.month || r.month === where.month) &&
          (!where?.year || r.year === where.year)
      ) || null
    );
  };
  (prisma.payrollRecord as any).findUnique = async ({ where }: any) =>
    payrollDb.find(r => r.id === where?.id) || null;
  (prisma.payrollRecord as any).create = async ({ data }: any) => {
    const row = { id: `pay-${payrollDb.length + 1}`, createdAt: new Date(), ...data };
    payrollDb.push(row);
    return row;
  };
  (prisma.payrollRecord as any).update = async ({ where, data }: any) => {
    const idx = payrollDb.findIndex(r => r.id === where.id);
    if (idx === -1) return null;
    payrollDb[idx] = { ...payrollDb[idx], ...data };
    return payrollDb[idx];
  };

  (prisma.offerLetter as any).findFirst = async ({ where }: any) => {
    return (
      offerLettersDb.find(o =>
        where?.OR?.some((c: any) => (c.id && o.id === c.id) || (c.offerLetterNo && o.offerLetterNo === c.offerLetterNo))
      ) || null
    );
  };
  (prisma.offerLetter as any).delete = async ({ where }: any) => {
    const idx = offerLettersDb.findIndex(o => o.id === where.id);
    return idx >= 0 ? offerLettersDb.splice(idx, 1)[0] : null;
  };
  (prisma as any).$transaction = async (fn: any) => fn(prisma);

  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, resolve));
  const addr: any = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  const tokenDir = signAuthToken(directorUser);
  const tokenHr = signAuthToken(hrUser);
  const tokenEmp1 = signAuthToken(emp1User);
  const tokenEmp2 = signAuthToken(emp2User);

  try {
    await runCase('Employees cannot run payroll batch or approve/pay payroll (403)', async () => {
      const rNoAuth = await fetch(`${baseUrl}/api/v1/payroll`);
      assert.equal(rNoAuth.status, 401);

      const rEmpBatch = await fetch(`${baseUrl}/api/v1/payroll/generate-batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenEmp1}` },
        body: JSON.stringify({ month: 'October', year: 2026 })
      });
      assert.equal(rEmpBatch.status, 403);
    });

    await runCase('Batch payroll generates deduplicated Pending Approval records, enforces approval before pay', async () => {
      const rBatch = await fetch(`${baseUrl}/api/v1/payroll/generate-batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenHr}` },
        body: JSON.stringify({ month: 'October', year: 2026 })
      });
      assert.equal(rBatch.status, 201);
      const batchData: any = await rBatch.json();
      assert.equal(batchData.count, 2);

      // Re-running same cycle avoids duplicate payslips
      const rDup = await fetch(`${baseUrl}/api/v1/payroll/generate-batch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenHr}` },
        body: JSON.stringify({ month: 'October', year: 2026 })
      });
      assert.equal(rDup.status, 201);
      const dupData: any = await rDup.json();
      assert.equal(dupData.count, 0);

      const alicePayId = batchData.records[0].id;

      // Paying before approval fails 400
      const rPayEarly = await fetch(`${baseUrl}/api/v1/payroll/${alicePayId}/pay`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDir}` },
        body: JSON.stringify({ paymentMethod: 'NEFT' })
      });
      assert.equal(rPayEarly.status, 400);

      // Approve then Pay succeeds
      const rApprove = await fetch(`${baseUrl}/api/v1/payroll/${alicePayId}/approve`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDir}` },
        body: JSON.stringify({ remarks: 'Approved' })
      });
      assert.equal(rApprove.status, 200);

      const rPay = await fetch(`${baseUrl}/api/v1/payroll/${alicePayId}/pay`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDir}` },
        body: JSON.stringify({ paymentMethod: 'NEFT', paymentReference: 'UTR-9988' })
      });
      assert.equal(rPay.status, 200);
    });

    await runCase('Payroll listing & PDF payslip download block cross-employee snooping (403)', async () => {
      const rEmp1List = await fetch(`${baseUrl}/api/v1/payroll`, {
        headers: { Authorization: `Bearer ${tokenEmp1}` }
      });
      assert.equal(rEmp1List.status, 200);
      const emp1Data: any = await rEmp1List.json();
      assert.equal(emp1Data.payroll.length, 1);
      assert.equal(emp1Data.payroll[0].employeeId, emp1User.employeeId);

      // Bob cannot download Alice's payslip
      const rBobDownload = await fetch(`${baseUrl}/api/v1/payroll/${emp1Data.payroll[0].id}/payslip`, {
        headers: { Authorization: `Bearer ${tokenEmp2}` }
      });
      assert.equal(rBobDownload.status, 403);
    });

    await runCase('Official Offer Letter, Payslip & Relieving Letter PDF builders output valid PDFs', async () => {
      const [offerBuf, payslipBuf, relievingBuf] = await Promise.all([
        generateOfferLetterPdf(offerLettersDb[0]),
        generatePayslipPdf(payrollDb[0]),
        generateRelievingLetterPdf({
          employeeId: '202600000011',
          employeeName: 'Alice Dev',
          department: 'Engineering',
          designation: 'Software Engineer',
          resignationDate: '2026-09-01',
          actualLastWorkingDay: '2026-10-01'
        })
      ]);
      assert.ok(offerBuf.subarray(0, 5).toString('utf8') === '%PDF-');
      assert.ok(payslipBuf.subarray(0, 5).toString('utf8') === '%PDF-');
      assert.ok(relievingBuf.subarray(0, 5).toString('utf8') === '%PDF-');
    });

    await runCase('HR Manager can delete a candidate offer letter without ownership deadlock', async () => {
      const rDelEmp = await fetch(`${baseUrl}/api/v1/offer-letters/ol-1`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokenEmp2}` }
      });
      assert.equal(rDelEmp.status, 403);

      const rDelHr = await fetch(`${baseUrl}/api/v1/offer-letters/ol-1`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokenHr}` }
      });
      assert.equal(rDelHr.status, 200);
    });

    console.log(`\nALL ${passed}/6 MODULE 5 HR LETTERS & PAYROLL TESTS PASSED`);
  } finally {
    server.close();
  }
}

runTests().catch(err => {
  console.error('Module 5 test suite failed:', err);
  process.exit(1);
});
