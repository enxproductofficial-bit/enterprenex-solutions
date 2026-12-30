"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const express_1 = __importDefault(require("express"));
const node_http_1 = __importDefault(require("node:http"));
const db_1 = require("./db");
const client_routes_1 = __importDefault(require("./routes/client.routes"));
const service_routes_1 = __importDefault(require("./routes/service.routes"));
const cms_routes_1 = __importDefault(require("./routes/cms.routes"));
const auth_routes_1 = __importDefault(require("./routes/auth.routes"));
const auth_1 = require("./middleware/auth");
const app = (0, express_1.default)();
app.use(express_1.default.json());
app.use('/api/v1/auth', auth_routes_1.default);
app.use('/api/v1/clients', client_routes_1.default);
app.use('/api/v1/services', service_routes_1.default);
app.use('/api/v1/cms', cms_routes_1.default);
app.get('/api/v1/protected-ping', auth_1.authenticateToken, (_req, res) => {
    res.json({ ok: true });
});
async function runTests() {
    let passed = 0;
    const runCase = async (name, fn) => {
        await fn();
        passed++;
        console.log(`  [PASS] ${name}`);
    };
    console.log('=== PHASE 4 PERSISTENCE & DB SESSION REVOCATION VERIFICATION SUITE ===');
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
    const salesUser = {
        id: 'u-sales',
        email: 'sales@enterprenexsolution.com',
        role: 'Sales Lead',
        name: 'Sales Lead User',
        employeeId: '202600000009',
        department: 'Sales',
        status: 'Active',
        password: 'hash-sales',
        mustChangePassword: false
    };
    const empUser = {
        id: 'u-emp',
        email: 'emp@enterprenexsolution.com',
        role: 'Developer',
        name: 'Dev Member',
        employeeId: '202600000011',
        department: 'Engineering',
        status: 'Active',
        password: 'hash-emp',
        mustChangePassword: false
    };
    const revokedDb = new Map();
    const clientsDb = [];
    const servicesDb = [];
    const cmsDb = new Map();
    db_1.prisma.user.findUnique = async ({ where }) => {
        const all = [directorUser, salesUser, empUser];
        return all.find(u => u.id === where?.id || u.email === where?.email) || null;
    };
    db_1.prisma.passwordResetToken.findFirst = async () => null;
    db_1.prisma.employee.findFirst = async () => ({
        status: 'Active',
        approvalStatus: 'Approved',
        department: 'Engineering'
    });
    db_1.prisma.auditLog.create = async () => ({ id: 'log-1' });
    db_1.prisma.revokedToken = {
        upsert: async ({ where, create }) => {
            const rec = { id: `rev-${revokedDb.size + 1}`, ...create };
            revokedDb.set(where.jti, rec);
            return rec;
        },
        findUnique: async ({ where }) => revokedDb.get(where.jti) || null
    };
    db_1.prisma.client = {
        findMany: async () => clientsDb,
        findUnique: async ({ where }) => clientsDb.find(c => c.id === where.id) || null,
        create: async ({ data }) => {
            const row = { id: `clt-${clientsDb.length + 1}`, createdAt: new Date(), updatedAt: new Date(), ...data };
            clientsDb.push(row);
            return row;
        },
        update: async ({ where, data }) => {
            const idx = clientsDb.findIndex(c => c.id === where.id);
            if (idx === -1)
                return null;
            clientsDb[idx] = { ...clientsDb[idx], ...data };
            return clientsDb[idx];
        },
        delete: async ({ where }) => {
            const idx = clientsDb.findIndex(c => c.id === where.id);
            return idx >= 0 ? clientsDb.splice(idx, 1)[0] : null;
        }
    };
    db_1.prisma.serviceCatalogue = {
        findMany: async () => servicesDb,
        findUnique: async ({ where }) => servicesDb.find(s => s.id === where.id) || null,
        create: async ({ data }) => {
            const row = { id: `svc-${servicesDb.length + 1}`, createdAt: new Date(), updatedAt: new Date(), ...data };
            servicesDb.push(row);
            return row;
        },
        update: async ({ where, data }) => {
            const idx = servicesDb.findIndex(s => s.id === where.id);
            if (idx === -1)
                return null;
            servicesDb[idx] = { ...servicesDb[idx], ...data };
            return servicesDb[idx];
        },
        delete: async ({ where }) => {
            const idx = servicesDb.findIndex(s => s.id === where.id);
            return idx >= 0 ? servicesDb.splice(idx, 1)[0] : null;
        }
    };
    db_1.prisma.cmsSetting = {
        findUnique: async ({ where }) => cmsDb.get(where.key) || null,
        upsert: async ({ where, update, create }) => {
            const existing = cmsDb.get(where.key);
            const next = existing ? { ...existing, ...update } : { id: 'cms-1', ...create };
            cmsDb.set(where.key, next);
            return next;
        }
    };
    const server = node_http_1.default.createServer(app);
    await new Promise(resolve => server.listen(0, resolve));
    const addr = server.address();
    const baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;
    const tokenDir = (0, auth_1.signAuthToken)(directorUser);
    const tokenSales = (0, auth_1.signAuthToken)(salesUser);
    const tokenEmp = (0, auth_1.signAuthToken)(empUser);
    try {
        await runCase('Unauthenticated (401) and Developer (403) cannot access Clients, Services, or CMS endpoints', async () => {
            strict_1.default.equal((await fetch(`${baseUrl}/clients`)).status, 401);
            strict_1.default.equal((await fetch(`${baseUrl}/clients`, { headers: { Authorization: `Bearer ${tokenEmp}` } })).status, 403);
            strict_1.default.equal((await fetch(`${baseUrl}/services`, { headers: { Authorization: `Bearer ${tokenEmp}` } })).status, 403);
            strict_1.default.equal((await fetch(`${baseUrl}/cms`, { headers: { Authorization: `Bearer ${tokenSales}` } })).status, 403);
        });
        await runCase('Clients & Services persist via CRUD endpoints with Sales Lead & Director RBAC', async () => {
            const rClt = await fetch(`${baseUrl}/clients`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenSales}` },
                body: JSON.stringify({ companyName: 'Nova Cloud Ltd', industry: 'SaaS', city: 'Pune' })
            });
            strict_1.default.equal(rClt.status, 201);
            const cData = await rClt.json();
            strict_1.default.equal(cData.client.companyName, 'Nova Cloud Ltd');
            // Sales Lead cannot delete client (Director/PM only)
            const rDelSales = await fetch(`${baseUrl}/clients/${cData.client.id}`, {
                method: 'DELETE',
                headers: { Authorization: `Bearer ${tokenSales}` }
            });
            strict_1.default.equal(rDelSales.status, 403);
            const rSvc = await fetch(`${baseUrl}/services`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenSales}` },
                body: JSON.stringify({ name: 'AI Engineering', pricingModel: 'Retainer', startingPrice: 250000 })
            });
            strict_1.default.equal(rSvc.status, 201);
            const sData = await rSvc.json();
            strict_1.default.equal(sData.service.name, 'AI Engineering');
        });
        await runCase('CMS configuration persists for Director Only', async () => {
            const rPut = await fetch(`${baseUrl}/cms`, {
                method: 'PUT',
                headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDir}` },
                body: JSON.stringify({ hero: { heading: 'Enterprise AI Systems' } })
            });
            strict_1.default.equal(rPut.status, 200);
            const rGet = await fetch(`${baseUrl}/cms`, {
                headers: { Authorization: `Bearer ${tokenDir}` }
            });
            strict_1.default.equal(rGet.status, 200);
            const gData = await rGet.json();
            strict_1.default.equal(gData.cms.hero.heading, 'Enterprise AI Systems');
        });
        await runCase('POST /auth/logout persists revoked jti in RevokedToken table & blocks token', async () => {
            const ephemeralToken = (0, auth_1.signAuthToken)(empUser);
            const rOk = await fetch(`${baseUrl}/protected-ping`, {
                headers: { Authorization: `Bearer ${ephemeralToken}` }
            });
            strict_1.default.equal(rOk.status, 200);
            const rOut = await fetch(`${baseUrl}/auth/logout`, {
                method: 'POST',
                headers: { Authorization: `Bearer ${ephemeralToken}` }
            });
            strict_1.default.equal(rOut.status, 200);
            strict_1.default.equal(revokedDb.size, 1);
            const rBlocked = await fetch(`${baseUrl}/protected-ping`, {
                headers: { Authorization: `Bearer ${ephemeralToken}` }
            });
            strict_1.default.equal(rBlocked.status, 403);
        });
        console.log(`\nALL ${passed}/4 PHASE 4 PERSISTENCE TESTS PASSED`);
    }
    finally {
        server.close();
    }
}
runTests().catch(err => {
    console.error('Phase 4 persistence test suite failed:', err);
    process.exit(1);
});
