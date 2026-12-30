import { Router, Response } from 'express';
import { prisma } from '../db';
import { authenticateToken, requireRole, AuthRequest } from '../middleware/auth';

const router = Router();

// GET /api/v1/audit-logs (Super Admin, Director & HR Manager only)
router.get('/', authenticateToken, requireRole(['Super Admin', 'Director', 'Managing Director', 'HR Manager']), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { category, actor, limit } = req.query as { category?: string; actor?: string; limit?: string };
    const where: any = {};
    if (category && category !== 'All') where.category = category;
    if (actor) where.actor = { contains: actor, mode: 'insensitive' };

    const take = Math.min(500, Math.max(10, parseInt(limit || '100', 10) || 100));

    const logs = await prisma.auditLog.findMany({
      where,
      orderBy: { timestamp: 'desc' },
      take
    });

    res.json({ logs });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
