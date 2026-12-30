import { Request, Response, NextFunction } from 'express';
import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import dotenv from 'dotenv';
import { prisma } from '../db';

dotenv.config();

const resolveJwtSecret = (): string => {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured) {
    return configured;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('[CRITICAL SECURITY ERROR] JWT_SECRET environment variable must be configured in production.');
  }
  console.warn('[SECURITY WARNING] JWT_SECRET is not set. Using an ephemeral random key for this development process.');
  return crypto.randomBytes(32).toString('hex');
};

export const JWT_SECRET = resolveJwtSecret();

export interface AuthenticatedUser {
  id: string;
  jti?: string;
  email: string;
  role: string;
  name: string;
  employeeId?: string;
  department?: string;
  mustChangePassword?: boolean;
}

export interface AuthRequest extends Request {
  user?: AuthenticatedUser;
}

const JWT_EXPIRES_IN = (process.env.JWT_EXPIRES_IN?.trim() || '24h') as jwt.SignOptions['expiresIn'];
export const SESSION_COOKIE_MAX_AGE_MS = (() => {
  const raw = process.env.JWT_EXPIRES_IN?.trim() || '24h';
  const match = raw.match(/^(\d+)([smhd])$/i);
  if (!match) return 24 * 60 * 60 * 1000;
  const val = Number(match[1]);
  const unit = match[2].toLowerCase();
  const mult = unit === 's' ? 1000 : unit === 'm' ? 60000 : unit === 'h' ? 3600000 : 86400000;
  return val * mult;
})();

const revokedTokenStore = new Map<string, number>();

const pruneRevokedTokens = (): void => {
  const now = Date.now();
  for (const [jti, expMs] of revokedTokenStore.entries()) {
    if (expMs <= now) {
      revokedTokenStore.delete(jti);
    }
  }
};

export const extractJtiFromToken = (token?: string): string | undefined => {
  if (!token) return undefined;
  try {
    const decoded = jwt.decode(token) as any;
    return decoded?.jti ? String(decoded.jti) : undefined;
  } catch {
    return undefined;
  }
};

/**
 * Revoke a JWT session token until its natural expiration timestamp.
 */
export const revokeSessionToken = (token?: string): void => {
  if (!token) return;
  try {
    const decoded = jwt.verify(token, JWT_SECRET) as any;
    if (decoded?.jti) {
      const jti = String(decoded.jti);
      const expMs = typeof decoded.exp === 'number' ? decoded.exp * 1000 : Date.now() + SESSION_COOKIE_MAX_AGE_MS;
      revokedTokenStore.set(jti, expMs);
      pruneRevokedTokens();
      // Persist revocation in PostgreSQL so logouts survive server restarts
      const revokedModel = (prisma as any)?.revokedToken;
      if (revokedModel?.upsert) {
        revokedModel.upsert({
          where: { jti },
          update: { expiresAt: new Date(expMs) },
          create: { jti, userId: decoded.id ? String(decoded.id) : null, expiresAt: new Date(expMs) }
        }).catch(() => {});
      }
      const userSessionModel = (prisma as any)?.userSession;
      if (userSessionModel?.updateMany) {
        userSessionModel.updateMany({
          where: { jti, revokedAt: null },
          data: { revokedAt: new Date() }
        }).catch(() => {});
      }
    }
  } catch {
    // Already expired or invalid tokens do not need active revocation tracking
  }
};

export const isTokenRevoked = (jti?: string): boolean => {
  if (!jti) return false;
  const expMs = revokedTokenStore.get(jti);
  if (!expMs) return false;
  if (expMs <= Date.now()) {
    revokedTokenStore.delete(jti);
    return false;
  }
  return true;
};

const isTokenRevokedPersistent = async (jti?: string): Promise<boolean> => {
  if (!jti) return false;
  if (isTokenRevoked(jti)) return true;
  try {
    const revokedModel = (prisma as any)?.revokedToken;
    if (!revokedModel?.findUnique) return false;
    const row = await revokedModel.findUnique({ where: { jti } });
    if (!row) return false;
    const expMs = row.expiresAt ? new Date(row.expiresAt).getTime() : Date.now() + SESSION_COOKIE_MAX_AGE_MS;
    if (expMs <= Date.now()) return false;
    revokedTokenStore.set(jti, expMs);
    return true;
  } catch {
    return false;
  }
};

export const computePasswordSignature = (passwordHash: string): string => {
  return crypto
    .createHmac('sha256', JWT_SECRET)
    .update(passwordHash || '')
    .digest('hex')
    .slice(0, 16);
};

export const signAuthToken = (
  user: {
    id: string;
    email: string;
    role: string;
    name: string;
    employeeId?: string | null;
    department?: string | null;
    password: string;
  },
  mustChangePassword = false
): string => {
  return jwt.sign(
    {
      jti: crypto.randomUUID(),
      id: user.id,
      email: user.email,
      role: user.role,
      name: user.name,
      employeeId: user.employeeId ?? undefined,
      department: user.department ?? undefined,
      mustChangePassword,
      pwdSig: computePasswordSignature(user.password)
    },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN }
  );
};

export const extractTokenFromRequest = (
  headers: Record<string, any>
): string | undefined => {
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

export const verifyActiveSessionToken = async (token: string): Promise<AuthenticatedUser> => {
  const verified = jwt.verify(token, JWT_SECRET) as any;

  if (!verified?.id) {
    throw new Error('Invalid token payload.');
  }

  if (verified.jti && (await isTokenRevokedPersistent(String(verified.jti)))) {
    throw new Error('Session invalidated: User has logged out. Please sign in again.');
  }

  if (verified.jti) {
    const userSessionModel = (prisma as any)?.userSession;
    if (userSessionModel?.findUnique) {
      const sessionRow = await userSessionModel.findUnique({
        where: { jti: String(verified.jti) },
        select: { revokedAt: true, lastActiveAt: true }
      }).catch(() => null);
      if (sessionRow?.revokedAt) {
        revokedTokenStore.set(String(verified.jti), Date.now() + SESSION_COOKIE_MAX_AGE_MS);
        throw new Error('Session revoked: Signed out from security settings.');
      }
      if (sessionRow && Date.now() - new Date(sessionRow.lastActiveAt).getTime() > 60_000) {
        userSessionModel.update({
          where: { jti: String(verified.jti) },
          data: { lastActiveAt: new Date() }
        }).catch(() => {});
      }
    }
  }

  const user = await prisma.user.findUnique({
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
  const expectedPwdSig = computePasswordSignature(user.password);
  if (!verified.pwdSig || verified.pwdSig !== expectedPwdSig) {
    throw new Error('Session invalidated: Password was updated. Please sign in again.');
  }

  // Enforce invalidation if a password reset token was consumed after this JWT was issued
  if (typeof verified.iat === 'number') {
    const latestReset = await prisma.passwordResetToken.findFirst({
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
  const linkedEmp = await prisma.employee.findFirst({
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

  if (
    linkedEmp &&
    (linkedEmp.status === 'Resigned' ||
      linkedEmp.status === 'Terminated' ||
      linkedEmp.status === 'Inactive' ||
      linkedEmp.approvalStatus === 'Rejected')
  ) {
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

export const authenticateToken = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  const token = extractTokenFromRequest(req.headers as Record<string, any>);

  // Strict Token Authentication: All protected endpoints require a valid token
  if (!token) {
    res.status(401).json({ error: 'Access denied. Missing bearer authorization token.' });
    return;
  }

  try {
    req.user = await verifyActiveSessionToken(token);
    next();
  } catch (err: any) {
    res.status(403).json({ error: err?.message || 'Invalid or expired authentication session token.' });
    return;
  }
};

export const optionalAuth = async (req: AuthRequest, _res: Response, next: NextFunction): Promise<void> => {
  const token = extractTokenFromRequest(req.headers as Record<string, any>);

  if (token) {
    try {
      req.user = await verifyActiveSessionToken(token);
    } catch {
      // Invalidate bad or revoked token quietly for optional auth
    }
  }

  next();
};

type RoleSubject = { role?: string | null; department?: string | null } | null | undefined;

const normalizeRole = (role?: string | null): string => (role || '').trim().toLowerCase();

/**
 * True only for authoritative Executive Director / Super Admin roles (never email substrings).
 */
export const isDirectorUser = (user: RoleSubject): boolean => {
  const r = normalizeRole(user?.role);
  return (
    r === 'super admin' ||
    r === 'director' ||
    r === 'director / ceo' ||
    r === 'managing director' ||
    r === 'ceo' ||
    r === 'cmd'
  );
};

/**
 * True for Directors or explicit HR Officers/Managers (never email substrings).
 */
export const isHrUser = (user: RoleSubject): boolean => {
  if (isDirectorUser(user)) return true;
  const r = normalizeRole(user?.role);
  const dept = normalizeRole(user?.department);
  return (
    r === 'hr manager' ||
    r === 'hr' ||
    r === 'human resources' ||
    (r === 'project manager' && dept === 'human resources')
  );
};

/**
 * True for Directors or Project Managers / Team Leads.
 */
export const isManagerUser = (user: RoleSubject): boolean => {
  if (isDirectorUser(user)) return true;
  const r = normalizeRole(user?.role);
  return r === 'project manager' || r === 'manager' || r === 'team lead';
};

/**
 * True for Directors or Finance / CFO roles.
 */
export const isFinanceUser = (user: RoleSubject): boolean => {
  if (isDirectorUser(user)) return true;
  const r = normalizeRole(user?.role);
  return r === 'cfo' || r === 'finance officer';
};

/**
 * Resolves a human-facing designation / governance tag into a canonical RBAC User.role.
 * Never promotes Interns (e.g. "HR Intern") or arbitrary HR-department staff to HR Manager,
 * and only permits Super Admin assignment when allowDirector is true.
 */
export const resolveCanonicalUserRole = (
  rawRole?: string | null,
  options?: { employmentType?: string | null; department?: string | null; allowDirector?: boolean }
): string => {
  const r = (rawRole || '').trim();
  const lower = r.toLowerCase();
  const allowDirector = Boolean(options?.allowDirector);

  // 1. Authoritative parenthesized governance tag from onboarding UI takes precedence
  if (/\(\s*intern\s*\)/i.test(r)) return 'Intern';
  if (/\(\s*director\s*\)/i.test(r)) return allowDirector ? 'Super Admin' : 'Project Manager';
  if (/\(\s*(manager\s*\(\s*hr\s*\)|hr\s*manager|hr)\s*\)/i.test(r)) return 'HR Manager';
  if (/\(\s*(project\s*manager|manager|team\s*lead)\s*\)/i.test(r)) return 'Project Manager';
  if (/\(\s*employee\s*\)/i.test(r)) return 'Team Member';

  // 2. Direct / job-title role resolution
  if (lower === 'intern' || /\bintern\b/.test(lower) || /\btrainee\b/.test(lower)) {
    return 'Intern';
  }
  if (lower === 'employee' || lower === 'team member') {
    return 'Team Member';
  }
  if (
    lower === 'super admin' ||
    lower === 'director' ||
    lower === 'director / ceo' ||
    lower === 'managing director' ||
    lower === 'ceo' ||
    lower === 'cmd'
  ) {
    return allowDirector ? 'Super Admin' : 'Project Manager';
  }
  if (
    lower === 'hr manager' ||
    lower === 'hr' ||
    lower === 'human resources' ||
    /\bhr\s*(manager|lead|head|admin|administrator)\b/i.test(lower)
  ) {
    return 'HR Manager';
  }
  if (lower === 'cfo') return 'CFO';
  if (lower === 'finance officer') return 'Finance Officer';
  if (lower === 'sales lead') return 'Sales Lead';
  if (
    lower === 'project manager' ||
    lower === 'manager' ||
    lower === 'team lead' ||
    /\b(project|engineering|delivery)\s*manager\b/i.test(lower) ||
    /\bteam\s*lead\b/i.test(lower)
  ) {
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

export const hasAnyRole = (user: RoleSubject, allowedRoles?: string[]): boolean => {
  if (!user) return false;
  if (isDirectorUser(user)) return true;
  if (!allowedRoles || allowedRoles.length === 0) return true;

  const userRole = normalizeRole(user.role);
  return allowedRoles.some((allowed) => {
    const a = normalizeRole(allowed);
    if (a === userRole) return true;
    if (a === 'super admin') return isDirectorUser(user);
    if (a === 'project manager') return isManagerUser(user);
    if (a === 'hr manager') return isHrUser(user);
    if (a === 'cfo' || a === 'finance officer') return isFinanceUser(user);
    if (a === 'team member' || a === 'developer') {
      return userRole === 'employee' || userRole === 'developer' || userRole === 'team member' || userRole === 'intern';
    }
    return false;
  });
};

export const requireRole = (allowedRoles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    if (hasAnyRole(req.user, allowedRoles)) {
      next();
    } else {
      res.status(403).json({
        error: `Access forbidden: Role '${req.user.role || 'Unknown'}' is not authorized for this enterprise action.`
      });
    }
  };
};
