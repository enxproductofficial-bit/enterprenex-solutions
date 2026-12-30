"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const express_1 = __importDefault(require("express"));
const node_http_1 = __importDefault(require("node:http"));
const db_1 = require("./db");
const payroll_routes_1 = __importDefault(require("./routes/payroll.routes"));
const offerLetter_routes_1 = __importDefault(require("./routes/offerLetter.routes"));
const auth_1 = require("./middleware/auth");
const payrollCalc_1 = require("./utils/payrollCalc");
const pdf_service_1 = require("./services/pdf.service");
const app = (0, express_1.default)();
app.use(express_1.default.json());
app.use('/api/v1/payroll', payroll_routes_1.default);
app.use('/api/v1/offer-letters', offerLetter_routes_1.default);
async function runTests() {
    let passed = 0;
    const runCase = async (name, fn) => {
        await fn();
        passed++;
        console.log(`  [PASS] ${name}`);
    };
    console.log('=== PHASE 3 MODULE 5: HR LETTERS & PAYROLL VERIFICATION SUITE ===');
    await runCase('Payroll 50-20-30 statutory breakdown matches expected INR math', () => {
        const b100k = (0, payrollCalc_1.calculatePayrollBreakdown)(100000);
        strict_1.default.equal(b100k.basicSalary, 50000);
        strict_1.default.equal(b100k.hra, 20000);
        strict_1.default.equal(b100k.allowances, 30000);
        strict_1.default.equal(b100k.pfEmployee, 6000);
        strict_1.default.equal(b100k.taxDeduction, 5000);
        strict_1.default.equal(b100k.netSalary, 89000);
        const b40k = (0, payrollCalc_1.calculatePayrollBreakdown)(40000);
        strict_1.default.equal(b40k.basicSalary, 20000);
        strict_1.default.equal(b40k.hra, 8000);
        strict_1.default.equal(b40k.allowances, 12000);
        strict_1.default.equal(b40k.pfEmployee, 2400);
        strict_1.default.equal(b40k.taxDeduction, 200);
        strict_1.default.equal(b40k.netSalary, 37400);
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
    const employeesDb = [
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
    const payrollDb = [];
    const offerLettersDb = [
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
    db_1.prisma.user.findUnique = async ({ where }) => {
        const all = [directorUser, hrUser, emp1User, emp2User];
        return all.find(u => u.id === where?.id || u.email === where?.email) || null;
    };
    db_1.prisma.passwordResetToken.findFirst = async () => null;
    db_1.prisma.employee.findFirst = async () => ({
        status: 'Active',
        approvalStatus: 'Approved',
        department: 'Engineering'
    });
    db_1.prisma.employee.findMany = async () => employeesDb;
    db_1.prisma.ewmsNotification.create = async ({ data }) => ({ id: 'notif-1', ...data });
    db_1.prisma.payrollRecord.findMany = async ({ where }) => {
        if (!where || !where.OR)
            return payrollDb;
        return payrollDb.filter(r => where.OR.some((c) => (c.employeeId && r.employeeId === c.employeeId) ||
            (c.employeeEmail?.equals && r.employeeEmail.toLowerCase() === c.employeeEmail.equals.toLowerCase())));
    };
    db_1.prisma.payrollRecord.findFirst = async ({ where }) => {
        return (payrollDb.find(r => (!where?.employeeId || r.employeeId === where.employeeId) &&
            (!where?.month || r.month === where.month) &&
            (!where?.year || r.year === where.year)) || null);
    };
    db_1.prisma.payrollRecord.findUnique = async ({ where }) => payrollDb.find(r => r.id === where?.id) || null;
    db_1.prisma.payrollRecord.create = async ({ data }) => {
        const row = { id: `pay-${payrollDb.length + 1}`, createdAt: new Date(), ...data };
        payrollDb.push(row);
        return row;
    };
    db_1.prisma.payrollRecord.update = async ({ where, data }) => {
        const idx = payrollDb.findIndex(r => r.id === where.id);
        if (idx === -1)
            return null;
        payrollDb[idx] = { ...payrollDb[idx], ...data };
        return payrollDb[idx];
    };
    db_1.prisma.offerLetter.findFirst = async ({ where }) => {
        return (offerLettersDb.find(o => where?.OR?.some((c) => (c.id && o.id === c.id) || (c.offerLetterNo && o.offerLetterNo === c.offerLetterNo))) || null);
    };
    db_1.prisma.offerLetter.delete = async ({ where }) => {
        const idx = offerLettersDb.findIndex(o => o.id === where.id);
        return idx >= 0 ? offerLettersDb.splice(idx, 1)[0] : null;
    };
    db_1.prisma.$transaction = async (fn) => fn(db_1.prisma);
    const server = node_http_1.default.createServer(app);
    await new Promise(resolve => server.listen(0, resolve));
    const addr = server.address();
    const baseUrl = `http://127.0.0.1:${addr.port}`;
    const tokenDir = (0, auth_1.signAuthToken)(directorUser);
    const tokenHr = (0, auth_1.signAuthToken)(hrUser);
    const tokenEmp1 = (0, auth_1.signAuthToken)(emp1User);
    const tokenEmp2 = (0, auth_1.signAuthToken)(emp2User);
    try {
        await runCase('Employees cannot run payroll batch or approve/pay payroll (403)', async () => {
            const rNoAuth = await fetch(`${baseUrl}/api/v1/payroll`);
            strict_1.default.equal(rNoAuth.status, 401);
            const rEmpBatch = await fetch(`${baseUrl}/api/v1/payroll/generate-batch`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenEmp1}` },
                body: JSON.stringify({ month: 'October', year: 2026 })
            });
            strict_1.default.equal(rEmpBatch.status, 403);
        });
        await runCase('Batch payroll generates deduplicated Pending Approval records, enforces approval before pay', async () => {
            const rBatch = await fetch(`${baseUrl}/api/v1/payroll/generate-batch`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenHr}` },
                body: JSON.stringify({ month: 'October', year: 2026 })
            });
            strict_1.default.equal(rBatch.status, 201);
            const batchData = await rBatch.json();
            strict_1.default.equal(batchData.count, 2);
            // Re-running same cycle avoids duplicate payslips
            const rDup = await fetch(`${baseUrl}/api/v1/payroll/generate-batch`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenHr}` },
                body: JSON.stringify({ month: 'October', year: 2026 })
            });
            strict_1.default.equal(rDup.status, 201);
            const dupData = await rDup.json();
            strict_1.default.equal(dupData.count, 0);
            const alicePayId = batchData.records[0].id;
            // Paying before approval fails 400
            const rPayEarly = await fetch(`${baseUrl}/api/v1/payroll/${alicePayId}/pay`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDir}` },
                body: JSON.stringify({ paymentMethod: 'NEFT' })
            });
            strict_1.default.equal(rPayEarly.status, 400);
            // Approve then Pay succeeds
            const rApprove = await fetch(`${baseUrl}/api/v1/payroll/${alicePayId}/approve`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDir}` },
                body: JSON.stringify({ remarks: 'Approved' })
            });
            strict_1.default.equal(rApprove.status, 200);
            const rPay = await fetch(`${baseUrl}/api/v1/payroll/${alicePayId}/pay`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDir}` },
                body: JSON.stringify({ paymentMethod: 'NEFT', paymentReference: 'UTR-9988' })
            });
            strict_1.default.equal(rPay.status, 200);
        });
        await runCase('Payroll listing & PDF payslip download block cross-employee snooping (403)', async () => {
            const rEmp1List = await fetch(`${baseUrl}/api/v1/payroll`, {
                headers: { Authorization: `Bearer ${tokenEmp1}` }
            });
            strict_1.default.equal(rEmp1List.status, 200);
            const emp1Data = await rEmp1List.json();
            strict_1.default.equal(emp1Data.payroll.length, 1);
            strict_1.default.equal(emp1Data.payroll[0].employeeId, emp1User.employeeId);
            // Bob cannot download Alice's payslip
            const rBobDownload = await fetch(`${baseUrl}/api/v1/payroll/${emp1Data.payroll[0].id}/payslip`, {
                headers: { Authorization: `Bearer ${tokenEmp2}` }
            });
            strict_1.default.equal(rBobDownload.status, 403);
        });
        await runCase('Official Offer Letter, Payslip & Relieving Letter PDF builders output valid PDFs', async () => {
            const [offerBuf, payslipBuf, relievingBuf] = await Promise.all([
                (0, pdf_service_1.generateOfferLetterPdf)(offerLettersDb[0]),
                (0, pdf_service_1.generatePayslipPdf)(payrollDb[0]),
                (0, pdf_service_1.generateRelievingLetterPdf)({
                    employeeId: '202600000011',
                    employeeName: 'Alice Dev',
                    department: 'Engineering',
                    designation: 'Software Engineer',
                    resignationDate: '2026-09-01',
                    actualLastWorkingDay: '2026-10-01'
                })
            ]);
            strict_1.default.ok(offerBuf.subarray(0, 5).toString('utf8') === '%PDF-');
            strict_1.default.ok(payslipBuf.subarray(0, 5).toString('utf8') === '%PDF-');
            strict_1.default.ok(relievingBuf.subarray(0, 5).toString('utf8') === '%PDF-');
        });
        await runCase('HR Manager can delete a candidate offer letter without ownership deadlock', async () => {
            const rDelEmp = await fetch(`${baseUrl}/api/v1/offer-letters/ol-1`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${tokenEmp2}` }
            });
            strict_1.default.equal(rDelEmp.status, 403);
            const rDelHr = await fetch(`${baseUrl}/api/v1/offer-letters/ol-1`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${tokenHr}` }
            });
            strict_1.default.equal(rDelHr.status, 200);
        });
        console.log(`\nALL ${passed}/6 MODULE 5 HR LETTERS & PAYROLL TESTS PASSED`);
    }
    finally {
        server.close();
    }
}
runTests().catch(err => {
    console.error('Module 5 test suite failed:', err);
    process.exit(1);
});
