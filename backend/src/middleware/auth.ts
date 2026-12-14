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
    { expiresIn: '7d' }
  );
};

export const extractTokenFromRequest = (
  headers: Record<string, any>,
  queryToken?: unknown
): string | undefined => {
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

export const verifyActiveSessionToken = async (token: string): Promise<AuthenticatedUser> => {
  const verified = jwt.verify(token, JWT_SECRET) as any;

  if (!verified?.id) {
    throw new Error('Invalid token payload.');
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
    email: user.email,
    role: user.role,
    name: user.name,
    employeeId: user.employeeId || undefined,
    department: user.department || linkedEmp?.department || verified.department || undefined,
    mustChangePassword: Boolean(user.mustChangePassword)
  };
};

export const authenticateToken = async (req: AuthRequest, res: Response, next: NextFunction): Promise<void> => {
  const token = extractTokenFromRequest(req.headers as Record<string, any>, req.query?.token);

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
  const token = extractTokenFromRequest(req.headers as Record<string, any>, req.query?.token);

  if (token) {
    try {
      req.user = await verifyActiveSessionToken(token);
    } catch {
      // Invalidate bad or revoked token quietly for optional auth
    }
  }

  next();
};

export const requireRole = (allowedRoles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({ error: 'Authentication required.' });
      return;
    }

    const userRole = req.user.role || '';
    const userEmail = (req.user.email || '').toLowerCase();

    const isDirector =
      userRole === 'Super Admin' ||
      userRole === 'Director / CEO' ||
      userRole.includes('Director') ||
      userRole.includes('CMD') ||
      userEmail.includes('director');

    const isManager =
      isDirector ||
      userRole === 'Project Manager' ||
      userRole === 'Manager' ||
      userRole.includes('Manager') ||
      userEmail.includes('manager');

    const isHR =
      isDirector ||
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
      if (allowed === userRole) return true;
      if (allowed === 'Super Admin' && isDirector) return true;
      if (allowed === 'Project Manager' && isManager) return true;
      if (allowed === 'HR Manager' && isHR) return true;
      if ((allowed === 'Team Member' || allowed === 'Developer') && (userRole === 'Employee' || userRole === 'Developer' || userRole === 'Team Member')) return true;
      return false;
    });

    if (isAuthorized) {
      next();
    } else {
      res.status(403).json({
        error: `Access forbidden: Role '${userRole}' is not authorized for this enterprise action.`
      });
      return;
    }
  };
};
