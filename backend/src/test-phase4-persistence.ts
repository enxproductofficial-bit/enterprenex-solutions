import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import { prisma } from './db';
import clientRoutes from './routes/client.routes';
import serviceRoutes from './routes/service.routes';
import cmsRoutes from './routes/cms.routes';
import authRoutes from './routes/auth.routes';
import { signAuthToken, authenticateToken } from './middleware/auth';

const app = express();
app.use(express.json());
app.use('/api/v1/auth', authRoutes);
app.use('/api/v1/clients', clientRoutes);
app.use('/api/v1/services', serviceRoutes);
app.use('/api/v1/cms', cmsRoutes);
app.get('/api/v1/protected-ping', authenticateToken, (_req, res) => {
  res.json({ ok: true });
});

async function runTests() {
  let passed = 0;
  const runCase = async (name: string, fn: () => Promise<void> | void) => {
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

  const revokedDb = new Map<string, any>();
  const clientsDb: any[] = [];
  const servicesDb: any[] = [];
  const cmsDb = new Map<string, any>();

  (prisma.user as any).findUnique = async ({ where }: any) => {
    const all = [directorUser, salesUser, empUser];
    return all.find(u => u.id === where?.id || u.email === where?.email) || null;
  };
  (prisma.passwordResetToken as any).findFirst = async () => null;
  (prisma.employee as any).findFirst = async () => ({
    status: 'Active',
    approvalStatus: 'Approved',
    department: 'Engineering'
  });
  (prisma.auditLog as any).create = async () => ({ id: 'log-1' });

  (prisma as any).revokedToken = {
    upsert: async ({ where, create }: any) => {
      const rec = { id: `rev-${revokedDb.size + 1}`, ...create };
      revokedDb.set(where.jti, rec);
      return rec;
    },
    findUnique: async ({ where }: any) => revokedDb.get(where.jti) || null
  };

  (prisma as any).client = {
    findMany: async () => clientsDb,
    findUnique: async ({ where }: any) => clientsDb.find(c => c.id === where.id) || null,
    create: async ({ data }: any) => {
      const row = { id: `clt-${clientsDb.length + 1}`, createdAt: new Date(), updatedAt: new Date(), ...data };
      clientsDb.push(row);
      return row;
    },
    update: async ({ where, data }: any) => {
      const idx = clientsDb.findIndex(c => c.id === where.id);
      if (idx === -1) return null;
      clientsDb[idx] = { ...clientsDb[idx], ...data };
      return clientsDb[idx];
    },
    delete: async ({ where }: any) => {
      const idx = clientsDb.findIndex(c => c.id === where.id);
      return idx >= 0 ? clientsDb.splice(idx, 1)[0] : null;
    }
  };

  (prisma as any).serviceCatalogue = {
    findMany: async () => servicesDb,
    findUnique: async ({ where }: any) => servicesDb.find(s => s.id === where.id) || null,
    create: async ({ data }: any) => {
      const row = { id: `svc-${servicesDb.length + 1}`, createdAt: new Date(), updatedAt: new Date(), ...data };
      servicesDb.push(row);
      return row;
    },
    update: async ({ where, data }: any) => {
      const idx = servicesDb.findIndex(s => s.id === where.id);
      if (idx === -1) return null;
      servicesDb[idx] = { ...servicesDb[idx], ...data };
      return servicesDb[idx];
    },
    delete: async ({ where }: any) => {
      const idx = servicesDb.findIndex(s => s.id === where.id);
      return idx >= 0 ? servicesDb.splice(idx, 1)[0] : null;
    }
  };

  (prisma as any).cmsSetting = {
    findUnique: async ({ where }: any) => cmsDb.get(where.key) || null,
    upsert: async ({ where, update, create }: any) => {
      const existing = cmsDb.get(where.key);
      const next = existing ? { ...existing, ...update } : { id: 'cms-1', ...create };
      cmsDb.set(where.key, next);
      return next;
    }
  };

  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, resolve));
  const addr: any = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1`;

  const tokenDir = signAuthToken(directorUser);
  const tokenSales = signAuthToken(salesUser);
  const tokenEmp = signAuthToken(empUser);

  try {
    await runCase('Unauthenticated (401) and Developer (403) cannot access Clients, Services, or CMS endpoints', async () => {
      assert.equal((await fetch(`${baseUrl}/clients`)).status, 401);
      assert.equal((await fetch(`${baseUrl}/clients`, { headers: { Authorization: `Bearer ${tokenEmp}` } })).status, 403);
      assert.equal((await fetch(`${baseUrl}/services`, { headers: { Authorization: `Bearer ${tokenEmp}` } })).status, 403);
      assert.equal((await fetch(`${baseUrl}/cms`, { headers: { Authorization: `Bearer ${tokenSales}` } })).status, 403);
    });

    await runCase('Clients & Services persist via CRUD endpoints with Sales Lead & Director RBAC', async () => {
      const rClt = await fetch(`${baseUrl}/clients`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenSales}` },
        body: JSON.stringify({ companyName: 'Nova Cloud Ltd', industry: 'SaaS', city: 'Pune' })
      });
      assert.equal(rClt.status, 201);
      const cData: any = await rClt.json();
      assert.equal(cData.client.companyName, 'Nova Cloud Ltd');

      // Sales Lead cannot delete client (Director/PM only)
      const rDelSales = await fetch(`${baseUrl}/clients/${cData.client.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${tokenSales}` }
      });
      assert.equal(rDelSales.status, 403);

      const rSvc = await fetch(`${baseUrl}/services`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenSales}` },
        body: JSON.stringify({ name: 'AI Engineering', pricingModel: 'Retainer', startingPrice: 250000 })
      });
      assert.equal(rSvc.status, 201);
      const sData: any = await rSvc.json();
      assert.equal(sData.service.name, 'AI Engineering');
    });

    await runCase('CMS configuration persists for Director Only', async () => {
      const rPut = await fetch(`${baseUrl}/cms`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenDir}` },
        body: JSON.stringify({ hero: { heading: 'Enterprise AI Systems' } })
      });
      assert.equal(rPut.status, 200);

      const rGet = await fetch(`${baseUrl}/cms`, {
        headers: { Authorization: `Bearer ${tokenDir}` }
      });
      assert.equal(rGet.status, 200);
      const gData: any = await rGet.json();
      assert.equal(gData.cms.hero.heading, 'Enterprise AI Systems');
    });

    await runCase('POST /auth/logout persists revoked jti in RevokedToken table & blocks token', async () => {
      const ephemeralToken = signAuthToken(empUser);
      const rOk = await fetch(`${baseUrl}/protected-ping`, {
        headers: { Authorization: `Bearer ${ephemeralToken}` }
      });
      assert.equal(rOk.status, 200);

      const rOut = await fetch(`${baseUrl}/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${ephemeralToken}` }
      });
      assert.equal(rOut.status, 200);
      assert.equal(revokedDb.size, 1);

      const rBlocked = await fetch(`${baseUrl}/protected-ping`, {
        headers: { Authorization: `Bearer ${ephemeralToken}` }
      });
      assert.equal(rBlocked.status, 403);
    });

    console.log(`\nALL ${passed}/4 PHASE 4 PERSISTENCE TESTS PASSED`);
  } finally {
    server.close();
  }
}

runTests().catch(err => {
  console.error('Phase 4 persistence test suite failed:', err);
  process.exit(1);
});
