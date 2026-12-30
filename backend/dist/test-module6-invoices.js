"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const express_1 = __importDefault(require("express"));
const node_http_1 = __importDefault(require("node:http"));
const db_1 = require("./db");
const invoice_routes_1 = __importDefault(require("./routes/invoice.routes"));
const auth_1 = require("./middleware/auth");
const invoiceCalc_1 = require("./utils/invoiceCalc");
const app = (0, express_1.default)();
app.use(express_1.default.json());
app.use('/api/v1/invoices', invoice_routes_1.default);
async function runTests() {
    let passed = 0;
    const runCase = async (name, fn) => {
        await fn();
        passed++;
        console.log(`  [PASS] ${name}`);
    };
    console.log('=== PHASE 3 MODULE 6: 18% GST INVOICES & PARTIAL PAYMENTS SUITE ===');
    await runCase('Server GST engine computes Intra CGST+SGST (9%+9%), Inter IGST (18%), and Zero-rated cleanly', () => {
        const intra = (0, invoiceCalc_1.calculateInvoiceGst)([{ description: 'Cloud AI Development', quantity: 2, rate: 50000, taxPercent: 18 }], 'intra');
        strict_1.default.equal(intra.subtotal, 100000);
        strict_1.default.equal(intra.cgstAmount, 9000);
        strict_1.default.equal(intra.sgstAmount, 9000);
        strict_1.default.equal(intra.igstAmount, 0);
        strict_1.default.equal(intra.taxAmount, 18000);
        strict_1.default.equal(intra.totalAmount, 118000);
        const inter = (0, invoiceCalc_1.calculateInvoiceGst)([{ description: 'Cloud AI Development', quantity: 1, rate: 100000, taxPercent: 18 }], 'inter');
        strict_1.default.equal(inter.cgstAmount, 0);
        strict_1.default.equal(inter.sgstAmount, 0);
        strict_1.default.equal(inter.igstAmount, 18000);
        strict_1.default.equal(inter.totalAmount, 118000);
        const zero = (0, invoiceCalc_1.calculateInvoiceGst)([{ description: 'US Export LUT', quantity: 1, rate: 100000 }], 'zero');
        strict_1.default.equal(zero.taxAmount, 0);
        strict_1.default.equal(zero.totalAmount, 100000);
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
    const devUser = {
        id: 'u-dev',
        email: 'dev@enterprenexsolution.com',
        role: 'Developer',
        name: 'Alice Dev',
        employeeId: '202600000011',
        department: 'Engineering',
        status: 'Active',
        password: 'hash-dev',
        mustChangePassword: false
    };
    const invoicesDb = [];
    db_1.prisma.user.findUnique = async ({ where }) => {
        const all = [directorUser, devUser];
        return all.find(u => u.id === where?.id || u.email === where?.email) || null;
    };
    db_1.prisma.passwordResetToken.findFirst = async () => null;
    db_1.prisma.employee.findFirst = async () => ({
        status: 'Active',
        approvalStatus: 'Approved',
        department: 'Executive Board'
    });
    db_1.prisma.auditLog.create = async () => ({ id: 'log-1' });
    db_1.prisma.invoice.findMany = async () => invoicesDb;
    db_1.prisma.invoice.findUnique = async ({ where }) => invoicesDb.find(i => (where?.id && i.id === where.id) || (where?.invoiceNo && i.invoiceNo === where.invoiceNo)) || null;
    db_1.prisma.invoice.create = async ({ data }) => {
        const row = { id: `inv-${invoicesDb.length + 1}`, createdAt: new Date(), updatedAt: new Date(), ...data };
        invoicesDb.push(row);
        return row;
    };
    db_1.prisma.invoice.update = async ({ where, data }) => {
        const idx = invoicesDb.findIndex(i => i.id === where.id);
        if (idx === -1)
            return null;
        invoicesDb[idx] = { ...invoicesDb[idx], ...data, updatedAt: new Date() };
        return invoicesDb[idx];
    };
    db_1.prisma.invoice.delete = async ({ where }) => {
        const idx = invoicesDb.findIndex(i => i.id === where.id);
        return idx >= 0 ? invoicesDb.splice(idx, 1)[0] : null;
    };
    const server = node_http_1.default.createServer(app);
    await new Promise(resolve => server.listen(0, resolve));
    const addr = server.address();
    const baseUrl = `http://127.0.0.1:${addr.port}/api/v1/invoices`;
    const tokenDir = (0, auth_1.signAuthToken)(directorUser);
    const tokenDev = (0, auth_1.signAuthToken)(devUser);
    try {
        await runCase('Unauthenticated (401) and non-finance employee (403) cannot access invoice endpoints', async () => {
            strict_1.default.equal((await fetch(baseUrl)).status, 401);
            strict_1.default.equal((await fetch(baseUrl, { headers: { Authorization: `Bearer ${tokenDev}` } })).status, 403);
            strict_1.default.equal((await fetch(baseUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDev}` },
                body: JSON.stringify({ clientName: 'Acme', subtotal: 1000 })
            })).status, 403);
        });
        let invIntraId = '';
        await runCase('Create Intra-state (CGST+SGST) and Inter-state (IGST) invoices + duplicate guard (409)', async () => {
            const rIntra = await fetch(baseUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDir}` },
                body: JSON.stringify({
                    invoiceNumber: 'INV-2026-001',
                    clientName: 'Apex Health',
                    gstType: 'intra',
                    dueDate: '2026-11-15',
                    items: [{ description: 'AI Diagnostics Module', quantity: 1, rate: 100000, taxPercent: 18 }]
                })
            });
            strict_1.default.equal(rIntra.status, 201);
            const dIntra = await rIntra.json();
            strict_1.default.equal(dIntra.invoice.cgstAmount, 9000);
            strict_1.default.equal(dIntra.invoice.sgstAmount, 9000);
            strict_1.default.equal(dIntra.invoice.igstAmount, 0);
            strict_1.default.equal(dIntra.invoice.totalAmount, 118000);
            invIntraId = dIntra.invoice.id;
            const rInter = await fetch(baseUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDir}` },
                body: JSON.stringify({
                    invoiceNumber: 'INV-2026-002',
                    clientName: 'Bengaluru Tech Corp',
                    gstType: 'inter',
                    dueDate: '2026-11-20',
                    items: [{ description: 'Cloud Migration', quantity: 1, rate: 50000, taxPercent: 18 }]
                })
            });
            strict_1.default.equal(rInter.status, 201);
            const dInter = await rInter.json();
            strict_1.default.equal(dInter.invoice.cgstAmount, 0);
            strict_1.default.equal(dInter.invoice.igstAmount, 9000);
            strict_1.default.equal(dInter.invoice.totalAmount, 59000);
            const rDup = await fetch(baseUrl, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDir}` },
                body: JSON.stringify({ invoiceNumber: 'INV-2026-001', clientName: 'Dup', subtotal: 5000 })
            });
            strict_1.default.equal(rDup.status, 409);
        });
        await runCase('Partial payments update Pending -> Partially Paid -> Paid and block overpayment/deletion', async () => {
            const rPart1 = await fetch(`${baseUrl}/${invIntraId}/payments`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDir}` },
                body: JSON.stringify({ amount: 50000, method: 'NEFT', reference: 'UTR-101' })
            });
            strict_1.default.equal(rPart1.status, 200);
            const p1 = await rPart1.json();
            strict_1.default.equal(p1.invoice.status, 'Partially Paid');
            strict_1.default.equal(p1.invoice.paidAmount, 50000);
            strict_1.default.equal(p1.invoice.balanceRemaining, 68000);
            // Overpayment > remaining 68,000 is rejected 400
            const rOverpay = await fetch(`${baseUrl}/${invIntraId}/payments`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDir}` },
                body: JSON.stringify({ amount: 70000, method: 'NEFT' })
            });
            strict_1.default.equal(rOverpay.status, 400);
            // Pay remaining 68,000 -> Paid
            const rPart2 = await fetch(`${baseUrl}/${invIntraId}/payments`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDir}` },
                body: JSON.stringify({ amount: 68000, method: 'RTGS', reference: 'UTR-102' })
            });
            strict_1.default.equal(rPart2.status, 200);
            const p2 = await rPart2.json();
            strict_1.default.equal(p2.invoice.status, 'Paid');
            strict_1.default.equal(p2.invoice.paidAmount, 118000);
            strict_1.default.equal(p2.invoice.payments.length, 2);
            // Paid invoice deletion is rejected 400
            const rDelPaid = await fetch(`${baseUrl}/${invIntraId}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${tokenDir}` }
            });
            strict_1.default.equal(rDelPaid.status, 400);
            // Unpaid inter-state invoice can be deleted cleanly
            const rDelUnpaid = await fetch(`${baseUrl}/${invoicesDb[1].id}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${tokenDir}` }
            });
            strict_1.default.equal(rDelUnpaid.status, 200);
        });
        console.log(`\nALL ${passed}/4 MODULE 6 INVOICES & 18% GST TESTS PASSED`);
    }
    finally {
        server.close();
    }
}
runTests().catch(err => {
    console.error('Module 6 test suite failed:', err);
    process.exit(1);
});
