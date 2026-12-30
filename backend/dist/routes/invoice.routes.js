"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const db_1 = require("../db");
const auth_1 = require("../middleware/auth");
const istTime_1 = require("../utils/istTime");
const invoiceCalc_1 = require("../utils/invoiceCalc");
const security_service_1 = require("../services/security.service");
const router = (0, express_1.Router)();
const FINANCE_ROLES = ['Super Admin', 'Director', 'Managing Director', 'CFO', 'Project Manager'];
function formatInvoiceRecord(inv) {
    let items = [];
    let payments = [];
    try {
        items = inv.itemsJson ? JSON.parse(inv.itemsJson) : [];
    }
    catch {
        items = [];
    }
    try {
        payments = inv.paymentsJson ? JSON.parse(inv.paymentsJson) : [];
    }
    catch {
        payments = [];
    }
    const totalAmount = typeof inv.totalAmount === 'number' && inv.totalAmount > 0 ? inv.totalAmount : Number(inv.amount || 0);
    const paidAmount = Number(inv.paidAmount || 0);
    const balanceRemaining = Math.max(0, Math.round((totalAmount - paidAmount) * 100) / 100);
    return {
        id: inv.id,
        invoiceNumber: inv.invoiceNo,
        invoiceNo: inv.invoiceNo,
        clientName: inv.client,
        client: inv.client,
        clientId: inv.clientId || '',
        projectId: inv.projectId || undefined,
        type: inv.type || 'Tax Invoice',
        gstType: inv.gstType || 'intra',
        issueDate: inv.issueDate || (inv.createdAt ? new Date(inv.createdAt).toISOString().split('T')[0] : (0, istTime_1.getIstDateString)()),
        dueDate: inv.dueDate,
        subtotal: Number(inv.subtotal || totalAmount),
        cgstAmount: Number(inv.cgstAmount || 0),
        sgstAmount: Number(inv.sgstAmount || 0),
        igstAmount: Number(inv.igstAmount || 0),
        taxAmount: Number(inv.taxAmount || 0),
        totalAmount,
        amount: totalAmount,
        paidAmount,
        balanceRemaining,
        status: inv.status,
        paymentDate: inv.paidDate || undefined,
        paymentMethod: inv.paymentMethod || undefined,
        paymentReference: inv.paymentReference || undefined,
        items,
        payments,
        createdAt: inv.createdAt
    };
}
// GET /api/v1/invoices (Finance Leadership only)
router.get('/', auth_1.authenticateToken, (0, auth_1.requireRole)(FINANCE_ROLES), async (req, res) => {
    try {
        const { status } = req.query;
        const where = {};
        if (status && status !== 'All')
            where.status = status;
        const invoices = await db_1.prisma.invoice.findMany({
            where,
            orderBy: { createdAt: 'desc' }
        });
        const formatted = invoices.map(formatInvoiceRecord);
        res.json({ invoices: formatted });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// POST /api/v1/invoices (Create Tax Invoice / Quotation with server-validated 18% GST)
router.post('/', auth_1.authenticateToken, (0, auth_1.requireRole)(FINANCE_ROLES), async (req, res) => {
    try {
        const data = req.body;
        const clientName = (data.clientName || data.client || '').trim();
        const invoiceNo = (data.invoiceNumber || data.invoiceNo || `INV-${Date.now()}`).trim();
        const dueDate = (data.dueDate || (0, istTime_1.getIstDateString)()).trim();
        if (!clientName) {
            res.status(400).json({ error: 'Client name is required for invoicing.' });
            return;
        }
        const existing = await db_1.prisma.invoice.findUnique({ where: { invoiceNo } });
        if (existing) {
            res.status(409).json({ error: `Invoice number ${invoiceNo} already exists.` });
            return;
        }
        const calc = (0, invoiceCalc_1.calculateInvoiceGst)(data.items, data.gstType, Number(data.subtotal || data.amount || 0));
        if (calc.totalAmount <= 0) {
            res.status(400).json({ error: 'Invoice total amount must be greater than zero.' });
            return;
        }
        const initialStatus = data.status === 'Draft' ? 'Draft' : 'Pending';
        const created = await db_1.prisma.invoice.create({
            data: {
                invoiceNo,
                client: clientName,
                clientId: data.clientId || null,
                projectId: data.projectId || null,
                type: data.type || 'Tax Invoice',
                gstType: calc.gstType,
                issueDate: data.issueDate || (0, istTime_1.getIstDateString)(),
                dueDate,
                subtotal: calc.subtotal,
                cgstAmount: calc.cgstAmount,
                sgstAmount: calc.sgstAmount,
                igstAmount: calc.igstAmount,
                taxAmount: calc.taxAmount,
                totalAmount: calc.totalAmount,
                amount: calc.totalAmount,
                paidAmount: 0,
                status: initialStatus,
                itemsJson: JSON.stringify(calc.items),
                paymentsJson: JSON.stringify([])
            }
        });
        await (0, security_service_1.logAuditSecurityEntry)({
            action: 'INVOICE_CREATED',
            category: 'Finance & GST Billing',
            details: `Created ${created.type} ${created.invoiceNo} for ${clientName} (${calc.gstType.toUpperCase()} GST ₹${calc.taxAmount}, Total ₹${calc.totalAmount}).`,
            actor: req.user?.name || 'Finance Lead'
        });
        res.status(201).json({
            message: `Invoice ${created.invoiceNo} generated successfully.`,
            invoice: formatInvoiceRecord(created)
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// PATCH /api/v1/invoices/:id (Update invoice details or recalculate GST items while unpaid)
router.patch('/:id', auth_1.authenticateToken, (0, auth_1.requireRole)(FINANCE_ROLES), async (req, res) => {
    try {
        const { id } = req.params;
        const updates = req.body;
        const existing = await db_1.prisma.invoice.findUnique({ where: { id } });
        if (!existing) {
            res.status(404).json({ error: 'Invoice not found.' });
            return;
        }
        let nextData = {
            dueDate: updates.dueDate ?? existing.dueDate,
            status: updates.status ?? existing.status,
            type: updates.type ?? existing.type
        };
        if (updates.items !== undefined || updates.gstType !== undefined) {
            if (Number(existing.paidAmount || 0) > 0) {
                res.status(400).json({ error: 'Cannot alter invoice line items or GST type after payments have been recorded.' });
                return;
            }
            const existingItems = existing.itemsJson ? JSON.parse(existing.itemsJson) : undefined;
            const calc = (0, invoiceCalc_1.calculateInvoiceGst)(updates.items !== undefined ? updates.items : existingItems, updates.gstType !== undefined ? updates.gstType : existing.gstType, existing.subtotal);
            nextData = {
                ...nextData,
                gstType: calc.gstType,
                subtotal: calc.subtotal,
                cgstAmount: calc.cgstAmount,
                sgstAmount: calc.sgstAmount,
                igstAmount: calc.igstAmount,
                taxAmount: calc.taxAmount,
                totalAmount: calc.totalAmount,
                amount: calc.totalAmount,
                itemsJson: JSON.stringify(calc.items)
            };
        }
        const updated = await db_1.prisma.invoice.update({ where: { id }, data: nextData });
        res.json({
            message: `Invoice ${updated.invoiceNo} updated.`,
            invoice: formatInvoiceRecord(updated)
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// POST /api/v1/invoices/:id/payments (Record partial or full invoice settlement)
router.post('/:id/payments', auth_1.authenticateToken, (0, auth_1.requireRole)(FINANCE_ROLES), async (req, res) => {
    try {
        const { id } = req.params;
        const { amount, method = 'NEFT / Bank Transfer', reference, date } = req.body;
        const existing = await db_1.prisma.invoice.findUnique({ where: { id } });
        if (!existing) {
            res.status(404).json({ error: 'Invoice not found.' });
            return;
        }
        const formatted = formatInvoiceRecord(existing);
        if (formatted.status === 'Paid' || formatted.balanceRemaining <= 0) {
            res.status(400).json({ error: `Invoice ${existing.invoiceNo} is already fully paid.` });
            return;
        }
        const payAmount = amount !== undefined ? Math.round(Number(amount) * 100) / 100 : formatted.balanceRemaining;
        if (isNaN(payAmount) || payAmount <= 0) {
            res.status(400).json({ error: 'Payment amount must be greater than zero.' });
            return;
        }
        if (payAmount > formatted.balanceRemaining + 0.01) {
            res.status(400).json({
                error: `Overpayment blocked: payment ₹${payAmount} exceeds remaining balance ₹${formatted.balanceRemaining}.`
            });
            return;
        }
        const payDate = (date || (0, istTime_1.getIstDateString)()).trim();
        const payRef = (reference || `PAY-${Date.now()}`).trim();
        const newEntry = {
            id: `pmt-${Date.now()}`,
            amount: payAmount,
            method: String(method),
            reference: payRef,
            date: payDate,
            recordedBy: req.user?.name || 'Finance Lead'
        };
        const nextPayments = [...formatted.payments, newEntry];
        const nextPaidAmount = Math.min(formatted.totalAmount, Math.round((formatted.paidAmount + payAmount) * 100) / 100);
        const isFullyPaid = nextPaidAmount >= formatted.totalAmount - 0.01;
        const nextStatus = isFullyPaid ? 'Paid' : 'Partially Paid';
        const updated = await db_1.prisma.invoice.update({
            where: { id },
            data: {
                paidAmount: nextPaidAmount,
                status: nextStatus,
                paidDate: isFullyPaid ? payDate : existing.paidDate,
                paymentMethod: String(method),
                paymentReference: payRef,
                paymentsJson: JSON.stringify(nextPayments)
            }
        });
        await (0, security_service_1.logAuditSecurityEntry)({
            action: isFullyPaid ? 'INVOICE_PAID_FULL' : 'INVOICE_PARTIAL_PAYMENT',
            category: 'Finance & GST Billing',
            details: `Recorded payment of ₹${payAmount} against ${existing.invoiceNo} (${method}, Ref: ${payRef}). Status: ${nextStatus}.`,
            actor: req.user?.name || 'Finance Lead'
        });
        res.json({
            message: isFullyPaid
                ? `Invoice ${existing.invoiceNo} marked as Fully Paid.`
                : `Partial payment of ₹${payAmount.toLocaleString('en-IN')} recorded. Balance due: ₹${Math.max(0, formatted.totalAmount - nextPaidAmount).toLocaleString('en-IN')}.`,
            invoice: formatInvoiceRecord(updated)
        });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// DELETE /api/v1/invoices/:id (Delete unpaid / draft invoice)
router.delete('/:id', auth_1.authenticateToken, (0, auth_1.requireRole)(FINANCE_ROLES), async (req, res) => {
    try {
        const { id } = req.params;
        const existing = await db_1.prisma.invoice.findUnique({ where: { id } });
        if (!existing) {
            res.status(404).json({ error: 'Invoice not found.' });
            return;
        }
        if (existing.status === 'Paid' || Number(existing.paidAmount || 0) > 0) {
            res.status(400).json({ error: 'Cannot delete an invoice that has recorded payments or Paid status.' });
            return;
        }
        await db_1.prisma.invoice.delete({ where: { id } });
        res.json({ message: `Invoice ${existing.invoiceNo} deleted.` });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.default = router;
