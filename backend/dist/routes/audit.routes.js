"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const db_1 = require("../db");
const auth_1 = require("../middleware/auth");
const router = (0, express_1.Router)();
// GET /api/v1/audit-logs (Super Admin, Director & HR Manager only)
router.get('/', auth_1.authenticateToken, (0, auth_1.requireRole)(['Super Admin', 'Director', 'Managing Director', 'HR Manager']), async (req, res) => {
    try {
        const { category, actor, limit } = req.query;
        const where = {};
        if (category && category !== 'All')
            where.category = category;
        if (actor)
            where.actor = { contains: actor, mode: 'insensitive' };
        const take = Math.min(500, Math.max(10, parseInt(limit || '100', 10) || 100));
        const logs = await db_1.prisma.auditLog.findMany({
            where,
            orderBy: { timestamp: 'desc' },
            take
        });
        res.json({ logs });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.default = router;
