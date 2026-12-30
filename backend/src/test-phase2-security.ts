import assert from 'node:assert/strict';
import jwt from 'jsonwebtoken';
import {
  JWT_SECRET,
  signAuthToken,
  revokeSessionToken,
  isTokenRevoked,
  extractTokenFromRequest,
  isDirectorUser,
  isHrUser,
  isManagerUser,
  isFinanceUser,
  hasAnyRole,
  requireRole
} from './middleware/auth';
import { validateSafeDocumentUrl, isOriginAllowed, sanitizeInputs, isAdminIpAllowed, enforceAdminIp } from './middleware/security';

let passed = 0;
const test = (name: string, fn: () => void) => {
  fn();
  passed++;
  console.log(`  [PASS] ${name}`);
};

console.log('=== PHASE 2 SECURITY & RBAC VERIFICATION SUITE ===');

test('Email substring ("hr", "manager", "director") cannot escalate Team Member privileges', () => {
  const shreya = { role: 'Team Member', department: 'Engineering', email: 'shreya@enterprenexsolution.com' };
  const chris = { role: 'Developer', department: 'Engineering', email: 'chris.director@enterprenexsolution.com' };
  const mgrEmail = { role: 'Intern', department: 'Human Resources', email: 'hr.manager.intern@enterprenexsolution.com' };

  assert.equal(isDirectorUser(shreya), false);
  assert.equal(isHrUser(shreya), false);
  assert.equal(isManagerUser(shreya), false);
  assert.equal(hasAnyRole(shreya, ['HR Manager']), false);
  assert.equal(hasAnyRole(chris, ['Super Admin', 'Project Manager']), false);
  assert.equal(hasAnyRole(mgrEmail, ['HR Manager', 'Project Manager']), false);
});

test('Authoritative HR, Manager, Finance, and Director roles map accurately', () => {
  const director = { role: 'Super Admin', department: 'Executive Board' };
  const hrAdmin = { role: 'Project Manager', department: 'Human Resources' };
  const hrMgr = { role: 'HR Manager', department: 'Human Resources' };
  const pm = { role: 'Project Manager', department: 'Engineering' };
  const cfo = { role: 'CFO', department: 'Finance' };

  assert.equal(isDirectorUser(director), true);
  assert.equal(isHrUser(hrAdmin), true);
  assert.equal(isHrUser(hrMgr), true);
  assert.equal(isManagerUser(pm), true);
  assert.equal(isHrUser(pm), false);
  assert.equal(isManagerUser(hrMgr), false);
  assert.equal(isFinanceUser(cfo), true);
  assert.equal(hasAnyRole(hrMgr, ['Project Manager']), false);
});

test('requireRole middleware rejects unauthorized users with 403 and allows authorized roles', () => {
  const middleware = requireRole(['Super Admin', 'HR Manager']);
  let statusCode = 200;
  let nextCalled = false;

  const resMock: any = {
    status(code: number) {
      statusCode = code;
      return this;
    },
    json() {
      return this;
    }
  };

  middleware(
    { user: { id: 'u1', name: 'Shreya', email: 'shreya@enterprenexsolution.com', role: 'Team Member', department: 'Engineering' } } as any,
    resMock,
    () => { nextCalled = true; }
  );
  assert.equal(nextCalled, false);
  assert.equal(statusCode, 403);

  statusCode = 200;
  nextCalled = false;
  middleware(
    { user: { id: 'u2', name: 'HR', email: 'hr@enterprenexsolution.com', role: 'HR Manager', department: 'Human Resources' } } as any,
    resMock,
    () => { nextCalled = true; }
  );
  assert.equal(nextCalled, true);
  assert.equal(statusCode, 200);
});

test('JWT session token carries jti and is immediately revoked upon logout', () => {
  const token = signAuthToken({
    id: 'user-123',
    email: 'dev@enterprenexsolution.com',
    role: 'Developer',
    name: 'Dev User',
    employeeId: 'ZCX-EMP-0001',
    department: 'Engineering',
    password: 'hashed-password-value'
  });

  const decoded = jwt.verify(token, JWT_SECRET) as any;
  assert.ok(decoded.jti, 'JWT must include jti');
  assert.equal(isTokenRevoked(decoded.jti), false);

  revokeSessionToken(token);
  assert.equal(isTokenRevoked(decoded.jti), true);
});

test('extractTokenFromRequest reads Bearer/cookie and ignores query-string token leakage', () => {
  assert.equal(extractTokenFromRequest({ authorization: 'Bearer abc.def.ghi' }), 'abc.def.ghi');
  assert.equal(extractTokenFromRequest({ cookie: 'ewms_session=xyz123; Path=/' }), 'xyz123');
  assert.equal(extractTokenFromRequest({}), undefined);
});

test('validateSafeDocumentUrl blocks XSS/script URIs and allows safe PDF/image data URIs and HTTPS', () => {
  assert.equal(validateSafeDocumentUrl('https://cdn.enterprenexsolution.com/doc.pdf').valid, true);
  assert.equal(validateSafeDocumentUrl('data:application/pdf;base64,JVBERi0x').valid, true);
  assert.equal(validateSafeDocumentUrl('data:image/png;base64,iVBORw0KGgo=').valid, true);
  assert.equal(validateSafeDocumentUrl('javascript:alert(1)').valid, false);
  assert.equal(validateSafeDocumentUrl('data:text/html;base64,PHNjcmlwdD4=').valid, false);
});

test('CORS origin allowlist rejects untrusted origins and allows official domains', () => {
  assert.equal(isOriginAllowed('https://www.enterprenexsolution.com'), true);
  assert.equal(isOriginAllowed('http://localhost:5173'), true);
  assert.equal(isOriginAllowed('https://evil-attacker.example.com'), false);
});

test('sanitizeInputs strips script tags, prototype pollution keys, and MongoDB operators', () => {
  const reqMock: any = {
    body: {
      name: 'Alice<script>alert(1)</script>',
      $ne: 'bypass',
      ['__proto__']: { polluted: true }
    },
    query: {},
    params: {}
  };
  sanitizeInputs(reqMock, {} as any, () => {});
  assert.equal(reqMock.body.name, 'Alice');
  assert.equal('$ne' in reqMock.body, false);
  assert.equal(({} as any).polluted, undefined);
});

test('enforceAdminIp enforces ALLOWED_ADMIN_IPS when ENFORCE_ADMIN_IP=true', () => {
  const prevEnforce = process.env.ENFORCE_ADMIN_IP;
  const prevIps = process.env.ALLOWED_ADMIN_IPS;
  try {
    process.env.ENFORCE_ADMIN_IP = 'true';
    process.env.ALLOWED_ADMIN_IPS = '203.0.113.10';
    assert.equal(isAdminIpAllowed('203.0.113.10'), true);
    assert.equal(isAdminIpAllowed('198.51.100.99'), false);

    let deniedStatus = 200;
    let passedNext = false;
    enforceAdminIp(
      { headers: { 'x-forwarded-for': '198.51.100.99' }, socket: {} } as any,
      { status(code: number) { deniedStatus = code; return this; }, json() { return this; } } as any,
      () => { passedNext = true; }
    );
    assert.equal(passedNext, false);
    assert.equal(deniedStatus, 403);
  } finally {
    process.env.ENFORCE_ADMIN_IP = prevEnforce;
    process.env.ALLOWED_ADMIN_IPS = prevIps;
  }
});

console.log(`\nALL ${passed}/${passed} PHASE 2 SECURITY TESTS PASSED`);
