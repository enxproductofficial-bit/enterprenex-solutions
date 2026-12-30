import assert from 'node:assert/strict';
import express from 'express';
import http from 'node:http';
import { prisma } from './db';
import employeeRoutes from './routes/employee.routes';
import { resolveCanonicalUserRole, signAuthToken } from './middleware/auth';

const app = express();
app.use(express.json());
app.use('/api/v1/employees', employeeRoutes);

type UserStub = {
  id: string;
  email: string;
  role: string;
  name: string;
  employeeId?: string | null;
  department?: string | null;
  status: string;
  password: string;
  mustChangePassword: boolean;
};

async function runTests() {
  let passed = 0;
  const runCase = async (name: string, fn: () => Promise<void> | void) => {
    await fn();
    passed++;
    console.log(`  [PASS] ${name}`);
  };

  console.log('=== PHASE 3 MODULE 1: EMPLOYEES & ROLES VERIFICATION SUITE ===');

  await runCase('Canonical role mapping prevents HR Intern / non-Director escalation', () => {
    assert.equal(resolveCanonicalUserRole('Managing Director', { allowDirector: true }), 'Super Admin');
    assert.equal(resolveCanonicalUserRole('Managing Director', { allowDirector: false }), 'Project Manager');
    assert.equal(resolveCanonicalUserRole('HR Lead (Manager (HR))', { department: 'Human Resources' }), 'HR Manager');
    assert.equal(resolveCanonicalUserRole('HR Intern (Intern)', { department: 'Human Resources', employmentType: 'Intern' }), 'Intern');
    assert.equal(resolveCanonicalUserRole('Employee', { department: 'Human Resources' }), 'Team Member');
    assert.equal(resolveCanonicalUserRole('Senior Software Engineer (Employee)'), 'Team Member');
    assert.equal(resolveCanonicalUserRole('Full Stack Developer'), 'Developer');
    assert.equal(resolveCanonicalUserRole('Principal Engineer (Project Manager)'), 'Project Manager');
    assert.equal(resolveCanonicalUserRole('Team Lead'), 'Project Manager');
  });

  // In-memory stub records for route RBAC, duplicate, KYC masking, and User sync tests
  const directorUser: UserStub = {
    id: 'usr-dir',
    email: 'director@enterprenexsolution.com',
    role: 'Super Admin',
    name: 'Managing Director',
    employeeId: '202600000001',
    department: 'Executive Board',
    status: 'Active',
    password: 'hashed-director-pass',
    mustChangePassword: false
  };

  const hrUser: UserStub = {
    id: 'usr-hr',
    email: 'hr@enterprenexsolution.com',
    role: 'HR Manager',
    name: 'HR Admin',
    employeeId: 'ZCX-MGR-0001',
    department: 'Human Resources',
    status: 'Active',
    password: 'hashed-hr-pass',
    mustChangePassword: false
  };

  const staffUser: UserStub = {
    id: 'usr-dev',
    email: 'shreya@enterprenexsolution.com',
    role: 'Team Member',
    name: 'Shreya Dev',
    employeeId: 'ZCX-EMP-0002',
    department: 'Engineering',
    status: 'Active',
    password: 'hashed-staff-pass',
    mustChangePassword: false
  };

  const directorEmp = {
    id: 'emp-dir',
    employeeId: '202600000001',
    email: 'director@enterprenexsolution.com',
    name: 'Managing Director',
    role: 'Super Admin',
    department: 'Executive Board',
    status: 'Active',
    approvalStatus: 'Approved',
    salaryMonthly: 200000,
    ctcAnnual: 2400000,
    panNumber: 'ABCDE1234F',
    panDocUrl: 'https://cdn.example.com/pan-dir.pdf',
    aadhaarNumber: '123456789012',
    aadhaarDocUrl: 'https://cdn.example.com/aadhaar-dir.pdf',
    personalEmail: 'dir.personal@example.com',
    personalPhone: '+91-9999999999',
    employmentType: 'Full-time',
    skillsMatrixJson: '[]',
    educationJson: '[]',
    documentsJson: '[]'
  };

  const targetEmp = {
    id: 'emp-target',
    employeeId: 'ZCX-EMP-0099',
    email: 'target@enterprenexsolution.com',
    name: 'Target Engineer',
    role: 'Developer',
    department: 'Engineering',
    status: 'Active',
    approvalStatus: 'Approved',
    salaryMonthly: 80000,
    ctcAnnual: 960000,
    panNumber: 'PRRPS8209K',
    panDocUrl: 'https://cdn.example.com/pan-target.pdf',
    aadhaarNumber: '987654322345',
    aadhaarDocUrl: 'https://cdn.example.com/aadhaar-target.pdf',
    personalEmail: 'target.personal@example.com',
    personalPhone: '+91-9888888888',
    employmentType: 'Full-time',
    skillsMatrixJson: '[]',
    educationJson: '[]',
    documentsJson: '[]'
  };

  const userSyncUpdates: any[] = [];
  let forceDuplicateCreate = false;

  // Stub Prisma methods used by verifyActiveSessionToken & employee.routes
  (prisma.user as any).findUnique = async ({ where }: any) => {
    const users = [directorUser, hrUser, staffUser];
    if (where.id) return users.find(u => u.id === where.id) || null;
    if (where.email) return users.find(u => u.email === where.email) || null;
    return null;
  };
  (prisma.user as any).updateMany = async (args: any) => {
    userSyncUpdates.push(args);
    return { count: 1 };
  };
  (prisma.passwordResetToken as any).findFirst = async () => null;
  (prisma.employee as any).findFirst = async ({ where }: any) => {
    const all = [directorEmp, targetEmp];
    const conds = where?.OR || [where];
    for (const c of conds) {
      const hit = all.find(
        e =>
          (c.id && e.id === c.id) ||
          (c.employeeId && e.employeeId === c.employeeId) ||
          (c.email && e.email === c.email)
      );
      if (hit) return hit;
    }
    if (forceDuplicateCreate) return targetEmp;
    return null;
  };
  (prisma.employee as any).findMany = async () => [directorEmp, targetEmp];
  (prisma.employee as any).update = async ({ where, data }: any) => ({
    ...targetEmp,
    ...data,
    id: where.id
  });
  (prisma.auditLog as any).create = async () => ({ id: 'log-1' });

  const server = http.createServer(app);
  await new Promise<void>(resolve => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address() as any;
  const baseUrl = `http://127.0.0.1:${addr.port}/api/v1/employees`;

  const dirToken = signAuthToken(directorUser);
  const hrToken = signAuthToken(hrUser);
  const staffToken = signAuthToken(staffUser);

  try {
    await runCase('Unauthenticated requests return 401', async () => {
      const r1 = await fetch(baseUrl);
      assert.equal(r1.status, 401);
      const r2 = await fetch(baseUrl, { method: 'POST', body: '{}' });
      assert.equal(r2.status, 401);
    });

    await runCase('Employee/Intern role is rejected (403) from admin employee endpoints & modifying others', async () => {
      const createRes = await fetch(baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${staffToken}` },
        body: JSON.stringify({ name: 'Hacker', email: 'hack@enterprenexsolution.com' })
      });
      assert.equal(createRes.status, 403);

      const approveRes = await fetch(`${baseUrl}/emp-target/approval`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${staffToken}` },
        body: JSON.stringify({ action: 'Approve' })
      });
      assert.equal(approveRes.status, 403);

      const activateRes = await fetch(`${baseUrl}/emp-target/activate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${staffToken}` },
        body: JSON.stringify({})
      });
      assert.equal(activateRes.status, 403);

      const updateOtherRes = await fetch(`${baseUrl}/emp-target`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${staffToken}` },
        body: JSON.stringify({ phone: '+91-0000000000' })
      });
      assert.equal(updateOtherRes.status, 403);

      const delRes = await fetch(`${baseUrl}/emp-target`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${staffToken}` }
      });
      assert.equal(delRes.status, 403);
    });

    await runCase('HR cannot approve onboarding, modify Director, or delete Director (403)', async () => {
      const hrApprove = await fetch(`${baseUrl}/emp-target/approval`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hrToken}` },
        body: JSON.stringify({ action: 'Approve' })
      });
      assert.equal(hrApprove.status, 403);

      const hrEditDir = await fetch(`${baseUrl}/emp-dir`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hrToken}` },
        body: JSON.stringify({ status: 'Inactive' })
      });
      assert.equal(hrEditDir.status, 403);

      const hrDelDir = await fetch(`${baseUrl}/emp-dir`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${hrToken}` }
      });
      assert.equal(hrDelDir.status, 403);
    });

    await runCase('Duplicate email on POST /employees returns 409 Conflict instead of overwriting', async () => {
      forceDuplicateCreate = true;
      const dupRes = await fetch(baseUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${hrToken}` },
        body: JSON.stringify({ name: 'Target Dup', email: 'target@enterprenexsolution.com', employeeId: 'ZCX-EMP-0099' })
      });
      assert.equal(dupRes.status, 409);
      forceDuplicateCreate = false;
    });

    await runCase('GET /employees/:id masks KYC & omits salary/personal contacts based on role', async () => {
      const peerRes = await fetch(`${baseUrl}/emp-target`, {
        headers: { Authorization: `Bearer ${staffToken}` }
      });
      assert.equal(peerRes.status, 200);
      const peerJson: any = await peerRes.json();
      assert.equal(peerJson.employee.salaryMonthly, undefined);
      assert.equal(peerJson.employee.panNumber, undefined);
      assert.equal(peerJson.employee.aadhaarNumber, undefined);
      assert.equal(peerJson.employee.personalPhone, undefined);

      const hrRes = await fetch(`${baseUrl}/emp-target`, {
        headers: { Authorization: `Bearer ${hrToken}` }
      });
      assert.equal(hrRes.status, 200);
      const hrJson: any = await hrRes.json();
      assert.equal(hrJson.employee.panNumber, 'XXXXXX209K');
      assert.equal(hrJson.employee.aadhaarNumber, 'XXXX-XXXX-2345');
      assert.equal(hrJson.employee.panDocUrl, undefined);

      const dirRes = await fetch(`${baseUrl}/emp-target`, {
        headers: { Authorization: `Bearer ${dirToken}` }
      });
      assert.equal(dirRes.status, 200);
      const dirJson: any = await dirRes.json();
      assert.equal(dirJson.employee.panNumber, 'PRRPS8209K');
      assert.equal(dirJson.employee.panDocUrl, 'https://cdn.example.com/pan-target.pdf');
    });

    await runCase('PUT /employees/:id by Director syncs updated canonical role & status to User table', async () => {
      userSyncUpdates.length = 0;
      const res = await fetch(`${baseUrl}/emp-target`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${dirToken}` },
        body: JSON.stringify({ role: 'Engineering Manager (Project Manager)', department: 'Platform', status: 'Active' })
      });
      assert.equal(res.status, 200);
      assert.equal(userSyncUpdates.length, 1);
      assert.equal(userSyncUpdates[0].data.role, 'Project Manager');
      assert.equal(userSyncUpdates[0].data.department, 'Platform');
    });
  } finally {
    await new Promise<void>(resolve => server.close(() => resolve()));
  }

  console.log(`\nALL ${passed}/${passed} MODULE 1 EMPLOYEES & ROLES TESTS PASSED`);
}

runTests().catch((err) => {
  console.error('Module 1 test failed:', err);
  process.exit(1);
});
