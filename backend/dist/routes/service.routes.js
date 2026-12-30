"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const db_1 = require("../db");
const auth_1 = require("../middleware/auth");
const router = (0, express_1.Router)();
const SERVICE_ROLES = ['Super Admin', 'Director', 'Managing Director', 'Project Manager', 'Sales Lead'];
function formatService(row) {
    let techStack = [];
    let features = [];
    try {
        if (row.techJson)
            techStack = JSON.parse(row.techJson);
    }
    catch { }
    try {
        if (row.featuresJson)
            features = JSON.parse(row.featuresJson);
    }
    catch { }
    return {
        id: row.id,
        name: row.name,
        category: row.category,
        shortDesc: row.shortDesc || '',
        fullDesc: row.fullDesc || '',
        pricingModel: row.pricingModel || 'Fixed',
        startingPrice: Number(row.startingPrice || 0),
        typicalTimeline: row.typicalTimeline || '4 - 8 Weeks',
        techStack,
        features,
        active: row.active !== false,
        leadsCount: Number(row.leadsCount || 0)
    };
}
// GET /api/v1/services
router.get('/', auth_1.authenticateToken, (0, auth_1.requireRole)(SERVICE_ROLES), async (_req, res) => {
    try {
        const rows = await db_1.prisma.serviceCatalogue.findMany({ orderBy: { createdAt: 'desc' } });
        res.json({ services: rows.map(formatService) });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// POST /api/v1/services
router.post('/', auth_1.authenticateToken, (0, auth_1.requireRole)(SERVICE_ROLES), async (req, res) => {
    try {
        const { name, category = 'Engineering', shortDesc, fullDesc, pricingModel = 'Fixed', startingPrice = 0, typicalTimeline = '4 - 8 Weeks', techStack = [], features = [], active = true } = req.body;
        if (!name || !String(name).trim()) {
            res.status(400).json({ error: 'Service name is required.' });
            return;
        }
        const created = await db_1.prisma.serviceCatalogue.create({
            data: {
                name: String(name).trim(),
                category: String(category),
                shortDesc: shortDesc || '',
                fullDesc: fullDesc || '',
                pricingModel: String(pricingModel),
                startingPrice: Number(startingPrice) || 0,
                typicalTimeline: String(typicalTimeline),
                techJson: JSON.stringify(Array.isArray(techStack) ? techStack : []),
                featuresJson: JSON.stringify(Array.isArray(features) ? features : []),
                active: Boolean(active),
                leadsCount: 0
            }
        });
        res.status(201).json({ message: `Service ${created.name} added to catalogue.`, service: formatService(created) });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// PATCH /api/v1/services/:id
router.patch('/:id', auth_1.authenticateToken, (0, auth_1.requireRole)(SERVICE_ROLES), async (req, res) => {
    try {
        const existing = await db_1.prisma.serviceCatalogue.findUnique({ where: { id: req.params.id } });
        if (!existing) {
            res.status(404).json({ error: 'Service not found.' });
            return;
        }
        const b = req.body;
        const updated = await db_1.prisma.serviceCatalogue.update({
            where: { id: req.params.id },
            data: {
                name: b.name ?? existing.name,
                category: b.category ?? existing.category,
                shortDesc: b.shortDesc ?? existing.shortDesc,
                fullDesc: b.fullDesc ?? existing.fullDesc,
                pricingModel: b.pricingModel ?? existing.pricingModel,
                startingPrice: b.startingPrice !== undefined ? Number(b.startingPrice) : existing.startingPrice,
                typicalTimeline: b.typicalTimeline ?? existing.typicalTimeline,
                techJson: b.techStack ? JSON.stringify(b.techStack) : existing.techJson,
                featuresJson: b.features ? JSON.stringify(b.features) : existing.featuresJson,
                active: typeof b.active === 'boolean' ? b.active : existing.active
            }
        });
        res.json({ message: `Service ${updated.name} updated.`, service: formatService(updated) });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
// DELETE /api/v1/services/:id
router.delete('/:id', auth_1.authenticateToken, (0, auth_1.requireRole)(['Super Admin', 'Director', 'Managing Director', 'Project Manager']), async (req, res) => {
    try {
        const existing = await db_1.prisma.serviceCatalogue.findUnique({ where: { id: req.params.id } });
        if (!existing) {
            res.status(404).json({ error: 'Service not found.' });
            return;
        }
        await db_1.prisma.serviceCatalogue.delete({ where: { id: req.params.id } });
        res.json({ message: `Service ${existing.name} removed.` });
    }
    catch (error) {
        res.status(500).json({ error: error.message });
    }
});
exports.default = router;
