import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import { prisma } from './db';
import invoiceRoutes from './routes/invoice.routes';
import { signAuthToken } from './middleware/auth';
import { calculateInvoiceGst } from './utils/invoiceCalc';

const app = express();
app.use(express.json());
app.use('/api/v1/invoices', invoiceRoutes);

async function runTests() {
  let passed = 0;
  const runCase = async (name: string, fn: () => Promise<void> | void) => {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  };

  console.log('=== PHASE 3 MODULE 6: 18% GST INVOICES & PARTIAL PAYMENTS SUITE ===');

  await runCase('Server GST engine computes Intra CGST+SGST (9%+9%), Inter IGST (18%), and Zero-rated cleanly', () => {
    const intra = calculateInvoiceGst(
      [{ description: 'Cloud AI Development', quantity: 2, rate: 50000, taxPercent: 18 }],
      'intra'
    );
    assert.equal(intra.subtotal, 100000);
    assert.equal(intra.cgstAmount, 9000);
    assert.equal(intra.sgstAmount, 9000);
    assert.equal(intra.igstAmount, 0);
    assert.equal(intra.taxAmount, 18000);
    assert.equal(intra.totalAmount, 118000);

    const inter = calculateInvoiceGst(
      [{ description: 'Cloud AI Development', quantity: 1, rate: 100000, taxPercent: 18 }],
      'inter'
    );
    assert.equal(inter.cgstAmount, 0);
    assert.equal(inter.sgstAmount, 0);
    assert.equal(inter.igstAmount, 18000);
    assert.equal(inter.totalAmount, 118000);

    const zero = calculateInvoiceGst(
      [{ description: 'US Export LUT', quantity: 1, rate: 100000 }],
      'zero'
    );
    assert.equal(zero.taxAmount, 0);
    assert.equal(zero.totalAmount, 100000);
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

  const invoicesDb: any[] = [];

  (prisma.user as any).findUnique = async ({ where }: any) => {
    const all = [directorUser, devUser];
    return all.find(u => u.id === where?.id || u.email === where?.email) || null;
  };
  (prisma.passwordResetToken as any).findFirst = async () => null;
  (prisma.employee as any).findFirst = async () => ({
    status: 'Active',
    approvalStatus: 'Approved',
    department: 'Executive Board'
  });
  (prisma.auditLog as any).create = async () => ({ id: 'log-1' });

  (prisma.invoice as any).findMany = async () => invoicesDb;
  (prisma.invoice as any).findUnique = async ({ where }: any) =>
    invoicesDb.find(i => (where?.id && i.id === where.id) || (where?.invoiceNo && i.invoiceNo === where.invoiceNo)) || null;
  (prisma.invoice as any).create = async ({ data }: any) => {
    const row = { id: `inv-${invoicesDb.length + 1}`, createdAt: new Date(), updatedAt: new Date(), ...data };
    invoicesDb.push(row);
    return row;
  };
  (prisma.invoice as any).update = async ({ where, data }: any) => {
    const idx = invoicesDb.findIndex(i => i.id === where.id);
    if (idx === -1) return null;
    invoicesDb[idx] = { ...invoicesDb[idx], ...data, updatedAt: new Date() };
    return invoicesDb[idx];
  };
  (prisma.invoice as any).delete = async ({ where }: any) => {
    const idx = invoicesDb.findIndex(i => i.id === where.id);
    return idx >= 0 ? invoicesDb.splice(idx, 1)[0] : null;
  };

  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, resolve));
  const addr: any = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1/invoices`;

  const tokenDir = signAuthToken(directorUser);
  const tokenDev = signAuthToken(devUser);

  try {
    await runCase('Unauthenticated (401) and non-finance employee (403) cannot access invoice endpoints', async () => {
      assert.equal((await fetch(baseUrl)).status, 401);
      assert.equal(
        (await fetch(baseUrl, { headers: { Authorization: `Bearer ${tokenDev}` } })).status,
        403
      );
      assert.equal(
        (await fetch(baseUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDev}` },
          body: JSON.stringify({ clientName: 'Acme', subtotal: 1000 })
        })).status,
        403
      );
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
      assert.equal(rIntra.status, 201);
      const dIntra: any = await rIntra.json();
      assert.equal(dIntra.invoice.cgstAmount, 9000);
      assert.equal(dIntra.invoice.sgstAmount, 9000);
      assert.equal(dIntra.invoice.igstAmount, 0);
      assert.equal(dIntra.invoice.totalAmount, 118000);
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
      assert.equal(rInter.status, 201);
      const dInter: any = await rInter.json();
      assert.equal(dInter.invoice.cgstAmount, 0);
      assert.equal(dInter.invoice.igstAmount, 9000);
      assert.equal(dInter.invoice.totalAmount, 59000);

      const rDup = await fetch(baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDir}` },
        body: JSON.stringify({ invoiceNumber: 'INV-2026-001', clientName: 'Dup', subtotal: 5000 })
      });
      assert.equal(rDup.status, 409);
    });

    await runCase('Partial payments update Pending -> Partially Paid -> Paid and block overpayment/deletion', async () => {
      const rPart1 = await fetch(`${baseUrl}/${invIntraId}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDir}` },
        body: JSON.stringify({ amount: 50000, method: 'NEFT', reference: 'UTR-101' })
      });
      assert.equal(rPart1.status, 200);
      const p1: any = await rPart1.json();
      assert.equal(p1.invoice.status, 'Partially Paid');
      assert.equal(p1.invoice.paidAmount, 50000);
      assert.equal(p1.invoice.balanceRemaining, 68000);

      // Overpayment > remaining 68,000 is rejected 400
      const rOverpay = await fetch(`${baseUrl}/${invIntraId}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDir}` },
        body: JSON.stringify({ amount: 70000, method: 'NEFT' })
      });
      assert.equal(rOverpay.status, 400);

      // Pay remaining 68,000 -> Paid
      const rPart2 = await fetch(`${baseUrl}/${invIntraId}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDir}` },
        body: JSON.stringify({ amount: 68000, method: 'RTGS', reference: 'UTR-102' })
      });
      assert.equal(rPart2.status, 200);
      const p2: any = await rPart2.json();
      assert.equal(p2.invoice.status, 'Paid');
      assert.equal(p2.invoice.paidAmount, 118000);
      assert.equal(p2.invoice.payments.length, 2);

      // Paid invoice deletion is rejected 400
      const rDelPaid = await fetch(`${baseUrl}/${invIntraId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokenDir}` }
      });
      assert.equal(rDelPaid.status, 400);

      // Unpaid inter-state invoice can be deleted cleanly
      const rDelUnpaid = await fetch(`${baseUrl}/${invoicesDb[1].id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokenDir}` }
      });
      assert.equal(rDelUnpaid.status, 200);
    });

    console.log(`\nALL ${passed}/4 MODULE 6 INVOICES & 18% GST TESTS PASSED`);
  } finally {
    server.close();
  }
}

runTests().catch(err => {
  console.error('Module 6 test suite failed:', err);
  process.exit(1);
});
