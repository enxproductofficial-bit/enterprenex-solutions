"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const db_1 = require("../db");
const auth_1 = require("../middleware/auth");
const security_service_1 = require("../services/security.service");
const router = (0, express_1.Router)();
const CMS_ADMIN_ROLES = ['Super Admin', 'Director', 'Managing Director'];
// GET /api/v1/cms (Director Only - CMS configuration state)
router.get('/', auth_1.authenticateToken, (0, auth_1.requireRole)(CMS_ADMIN_ROLES), async (_req, res) => {
    try {
        const row = await db_1.prisma.cmsSetting.findUnique({ where: { key: 'website_cms' } });
        const cms = row?.payloadJson ? JSON.parse(row.payloadJson) : null;
        res.json({ cms });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// PUT /api/v1/cms (Director Only - Persist CMS configuration)
router.put('/', auth_1.authenticateToken, (0, auth_1.requireRole)(CMS_ADMIN_ROLES), async (req, res) => {
    try {
        const payload = req.body?.cms ?? req.body;
        if (!payload || typeof payload !== 'object') {
            res.status(400).json({ error: 'Valid CMS payload object is required.' });
            return;
        }
        const existing = await db_1.prisma.cmsSetting.findUnique({ where: { key: 'website_cms' } });
        const currentObj = existing?.payloadJson ? JSON.parse(existing.payloadJson) : {};
        const merged = { ...currentObj, ...payload };
        const saved = await db_1.prisma.cmsSetting.upsert({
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
        await (0, security_service_1.logAuditSecurityEntry)({
            action: 'CMS_CONTENT_UPDATED',
            category: 'Digital Publishing & Web CMS',
            details: `Updated CMS configuration`,
            actor: req.user?.name || 'Director'
        });
        res.json({ message: 'CMS configuration persisted.', cms: JSON.parse(saved.payloadJson) });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.default = router;
