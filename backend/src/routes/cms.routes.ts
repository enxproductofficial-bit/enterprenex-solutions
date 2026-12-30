import { Router, Response } from 'express';
import { prisma } from '../db';
import { authenticateToken, requireRole, AuthRequest } from '../middleware/auth';
import { logAuditSecurityEntry } from '../services/security.service';

const router = Router();
const CMS_ADMIN_ROLES = ['Super Admin', 'Director', 'Managing Director'];

// GET /api/v1/cms (Director Only - CMS configuration state)
router.get('/', authenticateToken, requireRole(CMS_ADMIN_ROLES), async (_req: AuthRequest, res: Response): Promise<void> => {
  try {
    const row = await prisma.cmsSetting.findUnique({ where: { key: 'website_cms' } });
    const cms = row?.payloadJson ? JSON.parse(row.payloadJson) : null;
    res.json({ cms });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/v1/cms (Director Only - Persist CMS configuration)
router.put('/', authenticateToken, requireRole(CMS_ADMIN_ROLES), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const payload = req.body?.cms ?? req.body;
    if (!payload || typeof payload !== 'object') {
      res.status(400).json({ error: 'Valid CMS payload object is required.' });
      return;
    }

    const existing = await prisma.cmsSetting.findUnique({ where: { key: 'website_cms' } });
    const currentObj = existing?.payloadJson ? JSON.parse(existing.payloadJson) : {};
    const merged = { ...currentObj, ...payload };

    const saved = await prisma.cmsSetting.upsert({
      where: { key: 'website_cms' },
      update: {
        payloadJson: JSON.stringify(merged),
        updatedBy: req.user?.name || 'Director'
      },
      create: {
        key: 'website_cms',
        payloadJson: JSON.stringify(merged),
        updatedBy: req.user?.name || 'Director'
      }
    });

    await logAuditSecurityEntry({
      action: 'CMS_CONTENT_UPDATED',
      category: 'Digital Publishing & Web CMS',
      details: `Updated CMS configuration`,
      actor: req.user?.name || 'Director'
    });

    res.json({ message: 'CMS configuration persisted.', cms: JSON.parse(saved.payloadJson) });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
