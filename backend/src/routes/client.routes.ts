import { Router, Response } from 'express';
import { prisma } from '../db';
import { authenticateToken, requireRole, AuthRequest } from '../middleware/auth';
import { logAuditSecurityEntry } from '../services/security.service';

const router = Router();
const CLIENT_READ_ROLES = ['Super Admin', 'Director', 'Managing Director', 'Project Manager', 'Sales Lead', 'CFO'];
const CLIENT_WRITE_ROLES = ['Super Admin', 'Director', 'Managing Director', 'Project Manager', 'Sales Lead'];

function formatClient(row: any) {
  let primaryContact = { name: '', email: '', phone: '', role: 'CTO' };
  let documents: any[] = [];
  let paymentHistory: any[] = [];
  try {
    if (row.primaryContactJson) primaryContact = JSON.parse(row.primaryContactJson);
  } catch {}
  try {
    if (row.documentsJson) documents = JSON.parse(row.documentsJson);
  } catch {}
  try {
    if (row.paymentHistoryJson) paymentHistory = JSON.parse(row.paymentHistoryJson);
  } catch {}
  return {
    id: row.id,
    companyName: row.companyName,
    industry: row.industry,
    website: row.website || '',
    gstin: row.gstin || '',
    status: row.status || 'Active',
    primaryContact,
    address: row.address || '',
    city: row.city || '',
    notes: row.notes || '',
    documents,
    paymentHistory,
    createdAt: row.createdAt ? new Date(row.createdAt).toISOString().split('T')[0] : ''
  };
}

// GET /api/v1/clients
router.get('/', authenticateToken, requireRole(CLIENT_READ_ROLES), async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const rows = await prisma.client.findMany({ orderBy: { createdAt: 'desc' } });
    res.json({ clients: rows.map(formatClient) });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/v1/clients
router.post('/', authenticateToken, requireRole(CLIENT_WRITE_ROLES), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { companyName, industry = 'Technology', website, gstin, status = 'Active', primaryContact, address, city, notes } = req.body;
    if (!companyName || !String(companyName).trim()) {
      res.status(400).json({ error: 'Company name is required.' });
      return;
    }

    const created = await prisma.client.create({
      data: {
        companyName: String(companyName).trim(),
        industry: String(industry),
        website: website || '',
        gstin: gstin || '',
        status: status || 'Active',
        primaryContactJson: JSON.stringify(primaryContact || { name: '', email: '', phone: '', role: 'CTO' }),
        address: address || '',
        city: city || '',
        notes: notes || '',
        documentsJson: JSON.stringify([]),
        paymentHistoryJson: JSON.stringify([])
      }
    });

    await logAuditSecurityEntry({
      action: 'CLIENT_CREATED',
      category: 'Client Directory',
      details: `Added client account ${created.companyName}`,
      actor: req.user?.name || 'Authorized Lead'
    });

    res.status(201).json({ message: `Client ${created.companyName} created.`, client: formatClient(created) });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PATCH /api/v1/clients/:id
router.patch('/:id', authenticateToken, requireRole(CLIENT_WRITE_ROLES), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const existing = await prisma.client.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }

    const b = req.body;
    const updated = await prisma.client.update({
      where: { id: req.params.id },
      data: {
        companyName: b.companyName ?? existing.companyName,
        industry: b.industry ?? existing.industry,
        website: b.website ?? existing.website,
        gstin: b.gstin ?? existing.gstin,
        status: b.status ?? existing.status,
        address: b.address ?? existing.address,
        city: b.city ?? existing.city,
        notes: b.notes ?? existing.notes,
        primaryContactJson: b.primaryContact ? JSON.stringify(b.primaryContact) : existing.primaryContactJson,
        documentsJson: b.documents ? JSON.stringify(b.documents) : existing.documentsJson,
        paymentHistoryJson: b.paymentHistory ? JSON.stringify(b.paymentHistory) : existing.paymentHistoryJson
      }
    });

    res.json({ message: `Client ${updated.companyName} updated.`, client: formatClient(updated) });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/v1/clients/:id
router.delete('/:id', authenticateToken, requireRole(['Super Admin', 'Director', 'Managing Director', 'Project Manager']), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const existing = await prisma.client.findUnique({ where: { id: req.params.id } });
    if (!existing) {
      res.status(404).json({ error: 'Client not found.' });
      return;
    }
    await prisma.client.delete({ where: { id: req.params.id } });
    res.json({ message: `Client ${existing.companyName} deleted.` });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
