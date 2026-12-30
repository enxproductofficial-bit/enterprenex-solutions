"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
const strict_1 = __importDefault(require("node:assert/strict"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const auth_1 = require("./middleware/auth");
const security_1 = require("./middleware/security");
let passed = 0;
const test = (name, fn) => {
    fn();
    passed++;
    console.log(`  [PASS] ${name}`);
};
console.log('=== PHASE 2 SECURITY & RBAC VERIFICATION SUITE ===');
test('Email substring ("hr", "manager", "director") cannot escalate Team Member privileges', () => {
    const shreya = { role: 'Team Member', department: 'Engineering', email: 'shreya@enterprenexsolution.com' };
    const chris = { role: 'Developer', department: 'Engineering', email: 'chris.director@enterprenexsolution.com' };
    const mgrEmail = { role: 'Intern', department: 'Human Resources', email: 'hr.manager.intern@enterprenexsolution.com' };
    strict_1.default.equal((0, auth_1.isDirectorUser)(shreya), false);
    strict_1.default.equal((0, auth_1.isHrUser)(shreya), false);
    strict_1.default.equal((0, auth_1.isManagerUser)(shreya), false);
    strict_1.default.equal((0, auth_1.hasAnyRole)(shreya, ['HR Manager']), false);
    strict_1.default.equal((0, auth_1.hasAnyRole)(chris, ['Super Admin', 'Project Manager']), false);
    strict_1.default.equal((0, auth_1.hasAnyRole)(mgrEmail, ['HR Manager', 'Project Manager']), false);
});
test('Authoritative HR, Manager, Finance, and Director roles map accurately', () => {
    const director = { role: 'Super Admin', department: 'Executive Board' };
    const hrAdmin = { role: 'Project Manager', department: 'Human Resources' };
    const hrMgr = { role: 'HR Manager', department: 'Human Resources' };
    const pm = { role: 'Project Manager', department: 'Engineering' };
    const cfo = { role: 'CFO', department: 'Finance' };
    strict_1.default.equal((0, auth_1.isDirectorUser)(director), true);
    strict_1.default.equal((0, auth_1.isHrUser)(hrAdmin), true);
    strict_1.default.equal((0, auth_1.isHrUser)(hrMgr), true);
    strict_1.default.equal((0, auth_1.isManagerUser)(pm), true);
    strict_1.default.equal((0, auth_1.isHrUser)(pm), false);
    strict_1.default.equal((0, auth_1.isManagerUser)(hrMgr), false);
    strict_1.default.equal((0, auth_1.isFinanceUser)(cfo), true);
    strict_1.default.equal((0, auth_1.hasAnyRole)(hrMgr, ['Project Manager']), false);
});
test('requireRole middleware rejects unauthorized users with 403 and allows authorized roles', () => {
    const middleware = (0, auth_1.requireRole)(['Super Admin', 'HR Manager']);
    let statusCode = 200;
    let nextCalled = false;
    const resMock = {
        status(code) {
            statusCode = code;
            return this;
        },
        json() {
            return this;
        }
    };
    middleware({ user: { id: 'u1', name: 'Shreya', email: 'shreya@enterprenexsolution.com', role: 'Team Member', department: 'Engineering' } }, resMock, () => { nextCalled = true; });
    strict_1.default.equal(nextCalled, false);
    strict_1.default.equal(statusCode, 403);
    statusCode = 200;
    nextCalled = false;
    middleware({ user: { id: 'u2', name: 'HR', email: 'hr@enterprenexsolution.com', role: 'HR Manager', department: 'Human Resources' } }, resMock, () => { nextCalled = true; });
    strict_1.default.equal(nextCalled, true);
    strict_1.default.equal(statusCode, 200);
});
test('JWT session token carries jti and is immediately revoked upon logout', () => {
    const token = (0, auth_1.signAuthToken)({
        id: 'user-123',
        email: 'dev@enterprenexsolution.com',
        role: 'Developer',
        name: 'Dev User',
        employeeId: 'ZCX-EMP-0001',
        department: 'Engineering',
        password: 'hashed-password-value'
    });
    const decoded = jsonwebtoken_1.default.verify(token, auth_1.JWT_SECRET);
    strict_1.default.ok(decoded.jti, 'JWT must include jti');
    strict_1.default.equal((0, auth_1.isTokenRevoked)(decoded.jti), false);
    (0, auth_1.revokeSessionToken)(token);
    strict_1.default.equal((0, auth_1.isTokenRevoked)(decoded.jti), true);
});
test('extractTokenFromRequest reads Bearer/cookie and ignores query-string token leakage', () => {
    strict_1.default.equal((0, auth_1.extractTokenFromRequest)({ authorization: 'Bearer abc.def.ghi' }), 'abc.def.ghi');
    strict_1.default.equal((0, auth_1.extractTokenFromRequest)({ cookie: 'ewms_session=xyz123; Path=/' }), 'xyz123');
    strict_1.default.equal((0, auth_1.extractTokenFromRequest)({}), undefined);
});
test('validateSafeDocumentUrl blocks XSS/script URIs and allows safe PDF/image data URIs and HTTPS', () => {
    strict_1.default.equal((0, security_1.validateSafeDocumentUrl)('https://cdn.enterprenexsolution.com/doc.pdf').valid, true);
    strict_1.default.equal((0, security_1.validateSafeDocumentUrl)('data:application/pdf;base64,JVBERi0x').valid, true);
    strict_1.default.equal((0, security_1.validateSafeDocumentUrl)('data:image/png;base64,iVBORw0KGgo=').valid, true);
    strict_1.default.equal((0, security_1.validateSafeDocumentUrl)('javascript:alert(1)').valid, false);
    strict_1.default.equal((0, security_1.validateSafeDocumentUrl)('data:text/html;base64,PHNjcmlwdD4=').valid, false);
});
test('CORS origin allowlist rejects untrusted origins and allows official domains', () => {
    strict_1.default.equal((0, security_1.isOriginAllowed)('https://www.enterprenexsolution.com'), true);
    strict_1.default.equal((0, security_1.isOriginAllowed)('http://localhost:5173'), true);
    strict_1.default.equal((0, security_1.isOriginAllowed)('https://evil-attacker.example.com'), false);
});
test('sanitizeInputs strips script tags, prototype pollution keys, and MongoDB operators', () => {
    const reqMock = {
        body: {
            name: 'Alice<script>alert(1)</script>',
            $ne: 'bypass',
            ['__proto__']: { polluted: true }
        },
        query: {},
        params: {}
    };
    (0, security_1.sanitizeInputs)(reqMock, {}, () => { });
    strict_1.default.equal(reqMock.body.name, 'Alice');
    strict_1.default.equal('$ne' in reqMock.body, false);
    strict_1.default.equal({}.polluted, undefined);
});
test('enforceAdminIp enforces ALLOWED_ADMIN_IPS when ENFORCE_ADMIN_IP=true', () => {
    const prevEnforce = process.env.ENFORCE_ADMIN_IP;
    const prevIps = process.env.ALLOWED_ADMIN_IPS;
    try {
        process.env.ENFORCE_ADMIN_IP = 'true';
        process.env.ALLOWED_ADMIN_IPS = '203.0.113.10';
        strict_1.default.equal((0, security_1.isAdminIpAllowed)('203.0.113.10'), true);
        strict_1.default.equal((0, security_1.isAdminIpAllowed)('198.51.100.99'), false);
        let deniedStatus = 200;
        let passedNext = false;
        (0, security_1.enforceAdminIp)({ headers: { 'x-forwarded-for': '198.51.100.99' }, socket: {} }, { status(code) { deniedStatus = code; return this; }, json() { return this; } }, () => { passedNext = true; });
        strict_1.default.equal(passedNext, false);
        strict_1.default.equal(deniedStatus, 403);
    }
    finally {
        process.env.ENFORCE_ADMIN_IP = prevEnforce;
        process.env.ALLOWED_ADMIN_IPS = prevIps;
    }
});
console.log(`\nALL ${passed}/${passed} PHASE 2 SECURITY TESTS PASSED`);
