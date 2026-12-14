"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.requireRole = exports.optionalAuth = exports.authenticateToken = exports.verifyActiveSessionToken = exports.extractTokenFromRequest = exports.signAuthToken = exports.computePasswordSignature = exports.JWT_SECRET = void 0;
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
        id: user.id,
        email: user.email,
        role: user.role,
        name: user.name,
        employeeId: user.employeeId ?? undefined,
        department: user.department ?? undefined,
        mustChangePassword,
        pwdSig: (0, exports.computePasswordSignature)(user.password)
    }, exports.JWT_SECRET, { expiresIn: '7d' });
};
exports.signAuthToken = signAuthToken;
const extractTokenFromRequest = (headers, queryToken) => {
    const authHeader = headers['authorization'];
    let token = typeof authHeader === 'string' && authHeader.startsWith('Bearer ')
        ? authHeader.slice(7).trim()
        : (typeof authHeader === 'string' ? authHeader.split(' ')[1] : undefined);
    if (!token && queryToken) {
        token = String(queryToken);
    }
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
    const token = (0, exports.extractTokenFromRequest)(req.headers, req.query?.token);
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
    const token = (0, exports.extractTokenFromRequest)(req.headers, req.query?.token);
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
const requireRole = (allowedRoles) => {
    return (req, res, next) => {
        if (!req.user) {
            res.status(401).json({ error: 'Authentication required.' });
            return;
        }
        const userRole = req.user.role || '';
        const userEmail = (req.user.email || '').toLowerCase();
        const isDirector = userRole === 'Super Admin' ||
            userRole === 'Director / CEO' ||
            userRole.includes('Director') ||
            userRole.includes('CMD') ||
            userEmail.includes('director');
        const isManager = isDirector ||
            userRole === 'Project Manager' ||
            userRole === 'Manager' ||
            userRole.includes('Manager') ||
            userEmail.includes('manager');
        const isHR = isDirector ||
            userRole === 'HR Manager' ||
            userRole === 'HR' ||
            userRole.includes('HR') ||
            req.user.department === 'Human Resources' ||
            userEmail.includes('hr');
        // Director has universal access across all modules
        if (isDirector) {
            next();
            return;
        }
        // Match role against allowed list with aliases
        const isAuthorized = !allowedRoles || allowedRoles.some(allowed => {
            if (allowed === userRole)
                return true;
            if (allowed === 'Super Admin' && isDirector)
                return true;
            if (allowed === 'Project Manager' && isManager)
                return true;
            if (allowed === 'HR Manager' && isHR)
                return true;
            if ((allowed === 'Team Member' || allowed === 'Developer') && (userRole === 'Employee' || userRole === 'Developer' || userRole === 'Team Member'))
                return true;
            return false;
        });
        if (isAuthorized) {
            next();
        }
        else {
            res.status(403).json({
                error: `Access forbidden: Role '${userRole}' is not authorized for this enterprise action.`
            });
            return;
        }
    };
};
exports.requireRole = requireRole;
