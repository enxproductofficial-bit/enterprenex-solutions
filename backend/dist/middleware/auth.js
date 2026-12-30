"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireRole = exports.hasAnyRole = exports.resolveCanonicalUserRole = exports.isFinanceUser = exports.isManagerUser = exports.isHrUser = exports.isDirectorUser = exports.optionalAuth = exports.authenticateToken = exports.verifyActiveSessionToken = exports.extractTokenFromRequest = exports.signAuthToken = exports.computePasswordSignature = exports.isTokenRevoked = exports.revokeSessionToken = exports.extractJtiFromToken = exports.SESSION_COOKIE_MAX_AGE_MS = exports.JWT_SECRET = void 0;
const crypto_1 = __importDefault(require("crypto"));
const jsonwebtoken_1 = __importDefault(require("jsonwebtoken"));
const dotenv_1 = __importDefault(require("dotenv"));
const db_1 = require("../db");
dotenv_1.default.config();
const resolveJwtSecret = () => {
    const configured = process.env.JWT_SECRET?.trim();
    if (configured) {
        return configured;
    }
    if (process.env.NODE_ENV === 'production') {
        throw new Error('[CRITICAL SECURITY ERROR] JWT_SECRET environment variable must be configured in production.');
    }
    console.warn('[SECURITY WARNING] JWT_SECRET is not set. Using an ephemeral random key for this development process.');
    return crypto_1.default.randomBytes(32).toString('hex');
};
exports.JWT_SECRET = resolveJwtSecret();
const JWT_EXPIRES_IN = (process.env.JWT_EXPIRES_IN?.trim() || '24h');
exports.SESSION_COOKIE_MAX_AGE_MS = (() => {
    const raw = process.env.JWT_EXPIRES_IN?.trim() || '24h';
    const match = raw.match(/^(\d+)([smhd])$/i);
    if (!match)
        return 24 * 60 * 60 * 1000;
    const val = Number(match[1]);
    const unit = match[2].toLowerCase();
    const mult = unit === 's' ? 1000 : unit === 'm' ? 60000 : unit === 'h' ? 3600000 : 86400000;
    return val * mult;
})();
const revokedTokenStore = new Map();
const pruneRevokedTokens = () => {
    const now = Date.now();
    for (const [jti, expMs] of revokedTokenStore.entries()) {
        if (expMs <= now) {
            revokedTokenStore.delete(jti);
        }
    }
};
const extractJtiFromToken = (token) => {
    if (!token)
        return undefined;
    try {
        const decoded = jsonwebtoken_1.default.decode(token);
        return decoded?.jti ? String(decoded.jti) : undefined;
    }
    catch {
        return undefined;
    }
};
exports.extractJtiFromToken = extractJtiFromToken;
/**
 * Revoke a JWT session token until its natural expiration timestamp.
 */
const revokeSessionToken = (token) => {
    if (!token)
        return;
    try {
        const decoded = jsonwebtoken_1.default.verify(token, exports.JWT_SECRET);
        if (decoded?.jti) {
            const jti = String(decoded.jti);
            const expMs = typeof decoded.exp === 'number' ? decoded.exp * 1000 : Date.now() + exports.SESSION_COOKIE_MAX_AGE_MS;
            revokedTokenStore.set(jti, expMs);
            pruneRevokedTokens();
            // Persist revocation in PostgreSQL so logouts survive server restarts
            const revokedModel = db_1.prisma?.revokedToken;
            if (revokedModel?.upsert) {
                revokedModel.upsert({
                    where: { jti },
                    update: { expiresAt: new Date(expMs) },
                    create: { jti, userId: decoded.id ? String(decoded.id) : null, expiresAt: new Date(expMs) }
                }).catch(() => { });
            }
            const userSessionModel = db_1.prisma?.userSession;
            if (userSessionModel?.updateMany) {
                userSessionModel.updateMany({
                    where: { jti, revokedAt: null },
                    data: { revokedAt: new Date() }
                }).catch(() => { });
            }
        }
    }
    catch {
        // Already expired or invalid tokens do not need active revocation tracking
    }
};
exports.revokeSessionToken = revokeSessionToken;
const isTokenRevoked = (jti) => {
    if (!jti)
        return false;
    const expMs = revokedTokenStore.get(jti);
    if (!expMs)
        return false;
    if (expMs <= Date.now()) {
        revokedTokenStore.delete(jti);
        return false;
    }
    return true;
};
exports.isTokenRevoked = isTokenRevoked;
const isTokenRevokedPersistent = async (jti) => {
    if (!jti)
        return false;
    if ((0, exports.isTokenRevoked)(jti))
        return true;
    try {
        const revokedModel = db_1.prisma?.revokedToken;
        if (!revokedModel?.findUnique)
            return false;
        const row = await revokedModel.findUnique({ where: { jti } });
        if (!row)
            return false;
        const expMs = row.expiresAt ? new Date(row.expiresAt).getTime() : Date.now() + exports.SESSION_COOKIE_MAX_AGE_MS;
        if (expMs <= Date.now())
            return false;
        revokedTokenStore.set(jti, expMs);
        return true;
    }
    catch {
        return false;
    }
};
const computePasswordSignature = (passwordHash) => {
    return crypto_1.default
        .createHmac('sha256', exports.JWT_SECRET)
        .update(passwordHash || '')
        .digest('hex')
        .slice(0, 16);
};
exports.computePasswordSignature = computePasswordSignature;
const signAuthToken = (user, mustChangePassword = false) => {
    return jsonwebtoken_1.default.sign({
        jti: crypto_1.default.randomUUID(),
        id: user.id,
        email: user.email,
        role: user.role,
        name: user.name,
        employeeId: user.employeeId ?? undefined,
        department: user.department ?? undefined,
        mustChangePassword,
        pwdSig: (0, exports.computePasswordSignature)(user.password)
    }, exports.JWT_SECRET, { expiresIn: JWT_EXPIRES_IN });
};
exports.signAuthToken = signAuthToken;
const extractTokenFromRequest = (headers) => {
    const authHeader = headers['authorization'];
    let token = typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : (typeof authHeader === 'string' ? authHeader.split(' ')[1] : undefined);
    if (!token && typeof headers.cookie === 'string') {
        const match = headers.cookie.match(/ewms_session=([^;]+)/);
        if (match) {
            token = decodeURIComponent(match[1]);
        }
    }
    if (token === 'undefined' || token === 'null' || token === '') {
        return undefined;
    }
    return token;
};
exports.extractTokenFromRequest = extractTokenFromRequest;
const verifyActiveSessionToken = async (token) => {
    const verified = jsonwebtoken_1.default.verify(token, exports.JWT_SECRET);
    if (!verified?.id) {
        throw new Error('Invalid token payload.');
    }
    if (verified.jti && (await isTokenRevokedPersistent(String(verified.jti)))) {
        throw new Error('Session invalidated: User has logged out. Please sign in again.');
    }
    if (verified.jti) {
        const userSessionModel = db_1.prisma?.userSession;
        if (userSessionModel?.findUnique) {
            const sessionRow = await userSessionModel.findUnique({
                where: { jti: String(verified.jti) },
                select: { revokedAt: true, lastActiveAt: true }
            }).catch(() => null);
            if (sessionRow?.revokedAt) {
                revokedTokenStore.set(String(verified.jti), Date.now() + exports.SESSION_COOKIE_MAX_AGE_MS);
                throw new Error('Session revoked: Signed out from security settings.');
            }
            if (sessionRow && Date.now() - new Date(sessionRow.lastActiveAt).getTime() > 60_000) {
                userSessionModel.update({
                    where: { jti: String(verified.jti) },
                    data: { lastActiveAt: new Date() }
                }).catch(() => { });
            }
        }
    }
    const user = await db_1.prisma.user.findUnique({
        where: { id: String(verified.id) },
        select: {
            id: true,
            email: true,
            role: true,
            name: true,
            employeeId: true,
            department: true,
            status: true,
            password: true,
            mustChangePassword: true
        }
    });
    if (!user || user.status !== 'Active') {
        throw new Error('Session revoked: Account is inactive or no longer exists.');
    }
    // Enforce credential invalidation on password reset / password change
    const expectedPwdSig = (0, exports.computePasswordSignature)(user.password);
    if (!verified.pwdSig || verified.pwdSig !== expectedPwdSig) {
        throw new Error('Session invalidated: Password was updated. Please sign in again.');
    }
    // Enforce invalidation if a password reset token was consumed after this JWT was issued
    if (typeof verified.iat === 'number') {
        const latestReset = await db_1.prisma.passwordResetToken.findFirst({
            where: {
                email: user.email,
                usedAt: { not: null }
            },
            orderBy: { usedAt: 'desc' },
            select: { usedAt: true }
        });
        if (latestReset?.usedAt && Math.floor(latestReset.usedAt.getTime() / 1000) > verified.iat) {
            throw new Error('Session invalidated due to password reset.');
        }
    }
    // Verify linked employee record is not Resigned, Terminated, Inactive, or Rejected
    const linkedEmp = await db_1.prisma.employee.findFirst({
        where: {
            OR: [
                ...(user.employeeId ? [{ employeeId: user.employeeId }] : []),
                { email: user.email }
            ]
        },
        select: {
            status: true,
            approvalStatus: true,
            department: true
        }
    });
    if (linkedEmp &&
        (linkedEmp.status === 'Resigned' ||
            linkedEmp.status === 'Terminated' ||
            linkedEmp.status === 'Inactive' ||
            linkedEmp.approvalStatus === 'Rejected')) {
        throw new Error('Portal access revoked: Employee account has been resigned, terminated, or deactivated.');
    }
    return {
        id: user.id,
        jti: verified.jti ? String(verified.jti) : undefined,
        email: user.email,
        role: user.role,
        name: user.name,
        employeeId: user.employeeId || undefined,
        department: user.department || linkedEmp?.department || verified.department || undefined,
        mustChangePassword: Boolean(user.mustChangePassword)
    };
};
exports.verifyActiveSessionToken = verifyActiveSessionToken;
const authenticateToken = async (req, res, next) => {
    const token = (0, exports.extractTokenFromRequest)(req.headers);
    // Strict Token Authentication: All protected endpoints require a valid token
    if (!token) {
        res.status(401).json({ error: 'Access denied. Missing bearer authorization token.' });
        return;
    }
    try {
        req.user = await (0, exports.verifyActiveSessionToken)(token);
        next();
    }
    catch (err) {
        res.status(403).json({ error: err?.message || 'Invalid or expired authentication session token.' });
        return;
    }
};
exports.authenticateToken = authenticateToken;
const optionalAuth = async (req, _res, next) => {
    const token = (0, exports.extractTokenFromRequest)(req.headers);
    if (token) {
        try {
            req.user = await (0, exports.verifyActiveSessionToken)(token);
        }
        catch {
            // Invalidate bad or revoked token quietly for optional auth
        }
    }
    next();
};
exports.optionalAuth = optionalAuth;
const normalizeRole = (role) => (role || '').trim().toLowerCase();
/**
 * True only for authoritative Executive Director / Super Admin roles (never email substrings).
 */
const isDirectorUser = (user) => {
    const r = normalizeRole(user?.role);
    return (r === 'super admin' ||
        r === 'director' ||
        r === 'director / ceo' ||
        r === 'managing director' ||
        r === 'ceo' ||
        r === 'cmd');
};
exports.isDirectorUser = isDirectorUser;
/**
 * True for Directors or explicit HR Officers/Managers (never email substrings).
 */
const isHrUser = (user) => {
    if ((0, exports.isDirectorUser)(user))
        return true;
    const r = normalizeRole(user?.role);
    const dept = normalizeRole(user?.department);
    return (r === 'hr manager' ||
        r === 'hr' ||
        r === 'human resources' ||
        (r === 'project manager' && dept === 'human resources'));
};
exports.isHrUser = isHrUser;
/**
 * True for Directors or Project Managers / Team Leads.
 */
const isManagerUser = (user) => {
    if ((0, exports.isDirectorUser)(user))
        return true;
    const r = normalizeRole(user?.role);
    return r === 'project manager' || r === 'manager' || r === 'team lead';
};
exports.isManagerUser = isManagerUser;
/**
 * True for Directors or Finance / CFO roles.
 */
const isFinanceUser = (user) => {
    if ((0, exports.isDirectorUser)(user))
        return true;
    const r = normalizeRole(user?.role);
    return r === 'cfo' || r === 'finance officer';
};
exports.isFinanceUser = isFinanceUser;
/**
 * Resolves a human-facing designation / governance tag into a canonical RBAC User.role.
 * Never promotes Interns (e.g. "HR Intern") or arbitrary HR-department staff to HR Manager,
 * and only permits Super Admin assignment when allowDirector is true.
 */
const resolveCanonicalUserRole = (rawRole, options) => {
    const r = (rawRole || '').trim();
    const lower = r.toLowerCase();
    const allowDirector = Boolean(options?.allowDirector);
    // 1. Authoritative parenthesized governance tag from onboarding UI takes precedence
    if (/\(\s*intern\s*\)/i.test(r))
        return 'Intern';
    if (/\(\s*director\s*\)/i.test(r))
        return allowDirector ? 'Super Admin' : 'Project Manager';
    if (/\(\s*(manager\s*\(\s*hr\s*\)|hr\s*manager|hr)\s*\)/i.test(r))
        return 'HR Manager';
    if (/\(\s*(project\s*manager|manager|team\s*lead)\s*\)/i.test(r))
        return 'Project Manager';
    if (/\(\s*employee\s*\)/i.test(r))
        return 'Team Member';
    // 2. Direct / job-title role resolution
    if (lower === 'intern' || /\bintern\b/.test(lower) || /\btrainee\b/.test(lower)) {
        return 'Intern';
    }
    if (lower === 'employee' || lower === 'team member') {
        return 'Team Member';
    }
    if (lower === 'super admin' ||
        lower === 'director' ||
        lower === 'director / ceo' ||
        lower === 'managing director' ||
        lower === 'ceo' ||
        lower === 'cmd') {
        return allowDirector ? 'Super Admin' : 'Project Manager';
    }
    if (lower === 'hr manager' ||
        lower === 'hr' ||
        lower === 'human resources' ||
        /\bhr\s*(manager|lead|head|admin|administrator)\b/i.test(lower)) {
        return 'HR Manager';
    }
    if (lower === 'cfo')
        return 'CFO';
    if (lower === 'finance officer')
        return 'Finance Officer';
    if (lower === 'sales lead')
        return 'Sales Lead';
    if (lower === 'project manager' ||
        lower === 'manager' ||
        lower === 'team lead' ||
        /\b(project|engineering|delivery)\s*manager\b/i.test(lower) ||
        /\bteam\s*lead\b/i.test(lower)) {
        return 'Project Manager';
    }
    if (lower.includes('developer') || lower.includes('engineer')) {
        return 'Developer';
    }
    if ((options?.employmentType || '').toLowerCase() === 'intern') {
        return 'Intern';
    }
    return 'Team Member';
};
exports.resolveCanonicalUserRole = resolveCanonicalUserRole;
const hasAnyRole = (user, allowedRoles) => {
    if (!user)
        return false;
    if ((0, exports.isDirectorUser)(user))
        return true;
    if (!allowedRoles || allowedRoles.length === 0)
        return true;
    const userRole = normalizeRole(user.role);
    return allowedRoles.some((allowed) => {
        const a = normalizeRole(allowed);
        if (a === userRole)
            return true;
        if (a === 'super admin')
            return (0, exports.isDirectorUser)(user);
        if (a === 'project manager')
            return (0, exports.isManagerUser)(user);
        if (a === 'hr manager')
            return (0, exports.isHrUser)(user);
        if (a === 'cfo' || a === 'finance officer')
            return (0, exports.isFinanceUser)(user);
        if (a === 'team member' || a === 'developer') {
            return userRole === 'employee' || userRole === 'developer' || userRole === 'team member' || userRole === 'intern';
        }
        return false;
    });
};
exports.hasAnyRole = hasAnyRole;
const requireRole = (allowedRoles) => {
    return (req, res, next) => {
        if (!req.user) {
            res.status(401).json({ error: 'Authentication required.' });
            return;
        }
        if ((0, exports.hasAnyRole)(req.user, allowedRoles)) {
            next();
        }
        else {
            res.status(403).json({
                error: `Access forbidden: Role '${req.user.role || 'Unknown'}' is not authorized for this enterprise action.`
            });
        }
    };
};
exports.requireRole = requireRole;
