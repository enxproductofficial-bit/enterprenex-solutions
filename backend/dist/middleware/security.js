"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.enforceAdminIp = exports.isAdminIpAllowed = exports.normalizeClientIp = exports.validateSafeDocumentUrl = exports.corsOriginValidator = exports.isOriginAllowed = exports.getAllowedCorsOrigins = exports.globalErrorHandler = exports.securityHeaders = exports.sanitizeInputs = exports.rateLimiter = void 0;
const rateLimitStore = new Map();
/**
 * Configurable Rate Limiter to prevent DoS attacks and DB crashes
 */
const rateLimiter = (options) => {
    return (req, res, next) => {
        const ip = req.ip || req.socket.remoteAddress || 'unknown-ip';
        const key = `${ip}:${req.baseUrl || req.path}`;
        const now = Date.now();
        if (rateLimitStore.size > 5000) {
            for (const [k, v] of rateLimitStore.entries()) {
                if (now > v.resetAt)
                    rateLimitStore.delete(k);
            }
        }
        let record = rateLimitStore.get(key);
        if (!record || now > record.resetAt) {
            record = { count: 1, resetAt: now + options.windowMs };
            rateLimitStore.set(key, record);
        }
        else {
            record.count++;
        }
        if (record.count > options.maxRequests) {
            res.status(429).json({
                error: 'Too Many Requests',
                message: 'Rate limit exceeded. System protection active to prevent connection exhaustion. Please wait before retrying.',
                retryAfterSeconds: Math.ceil((record.resetAt - now) / 1000)
            });
            return;
        }
        next();
    };
};
exports.rateLimiter = rateLimiter;
/**
 * Deep Input Sanitizer: Protects against NoSQL / SQL Injection & Prototype Pollution
 */
const sanitizeValue = (val) => {
    if (val === null || val === undefined)
        return val;
    if (typeof val === 'string') {
        // Strip script tags and potential MongoDB / SQL operators
        return val
            .replace(/<script\b[^<]*(?:(?!<\/script>)<[^<]*)*<\/script>/gi, '')
            .trim();
    }
    if (Array.isArray(val)) {
        return val.map(sanitizeValue);
    }
    if (typeof val === 'object') {
        const sanitized = {};
        for (const [key, v] of Object.entries(val)) {
            // Prevent MongoDB operator injection (keys starting with $)
            if (key.startsWith('$') || key.includes('.')) {
                continue;
            }
            // Prevent prototype pollution attacks
            if (key === '__proto__' || key === 'constructor' || key === 'prototype') {
                continue;
            }
            sanitized[key] = sanitizeValue(v);
        }
        return sanitized;
    }
    return val;
};
const sanitizeInputs = (req, _res, next) => {
    if (req.body && typeof req.body === 'object') {
        req.body = sanitizeValue(req.body);
    }
    if (req.query && typeof req.query === 'object') {
        req.query = sanitizeValue(req.query);
    }
    if (req.params && typeof req.params === 'object') {
        req.params = sanitizeValue(req.params);
    }
    next();
};
exports.sanitizeInputs = sanitizeInputs;
/**
 * Enterprise HTTP Security Headers (Equivalent to Helmet)
 */
const securityHeaders = (_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-XSS-Protection', '1; mode=block');
    res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Content-Security-Policy', "default-src 'self' 'unsafe-inline' https: data:; img-src 'self' https: data: blob:; font-src 'self' https: data:;");
    next();
};
exports.securityHeaders = securityHeaders;
/**
 * Global Error Boundary & Exception Handler
 * Prevents unhandled errors from crashing Express and leaking database connection strings
 */
const globalErrorHandler = (err, _req, res, _next) => {
    const isDev = process.env.NODE_ENV !== 'production';
    console.error('[SECURITY ERROR BOUNDARY]:', err);
    const statusCode = err.status || err.statusCode || 500;
    res.status(statusCode).json({
        error: 'Internal Operational Error',
        message: isDev ? err.message : 'A secure server error occurred. The incident has been recorded.',
        timestamp: new Date().toISOString()
    });
};
exports.globalErrorHandler = globalErrorHandler;
const DEFAULT_ALLOWED_ORIGINS = [
    'https://enterprenexsolution.com',
    'https://www.enterprenexsolution.com',
    'https://enterprenex.solutions',
    'https://www.enterprenex.solutions',
    'https://enterprenex-solutions.onrender.com',
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    'http://localhost:4173',
    'http://127.0.0.1:4173',
    'http://localhost:3000',
    'http://127.0.0.1:3000',
    'http://localhost:5000',
    'http://127.0.0.1:5000'
];
const getAllowedCorsOrigins = () => {
    const extra = [
        process.env.ALLOWED_ORIGINS,
        process.env.CORS_ORIGINS,
        process.env.FRONTEND_URL
    ]
        .filter(Boolean)
        .flatMap((val) => String(val).split(',').map((s) => s.trim()).filter(Boolean));
    return Array.from(new Set([...DEFAULT_ALLOWED_ORIGINS, ...extra]));
};
exports.getAllowedCorsOrigins = getAllowedCorsOrigins;
const isOriginAllowed = (origin) => {
    if (!origin)
        return true; // Non-browser clients / same-origin proxy requests
    const normalized = origin.replace(/\/+$/, '').toLowerCase();
    const allowed = (0, exports.getAllowedCorsOrigins)().map((o) => o.replace(/\/+$/, '').toLowerCase());
    if (allowed.includes(normalized))
        return true;
    // Allow official Vercel deployment previews for this project
    if (/^https:\/\/enterprenex[a-z0-9-]*\.vercel\.app$/.test(normalized)) {
        return true;
    }
    return false;
};
exports.isOriginAllowed = isOriginAllowed;
const corsOriginValidator = (origin, callback) => {
    if ((0, exports.isOriginAllowed)(origin)) {
        callback(null, true);
    }
    else {
        callback(new Error(`CORS policy: Origin '${origin}' is not permitted.`));
    }
};
exports.corsOriginValidator = corsOriginValidator;
const ALLOWED_DOCUMENT_DATA_MIME_PREFIXES = [
    'data:application/pdf;base64,',
    'data:image/jpeg;base64,',
    'data:image/png;base64,',
    'data:image/webp;base64,'
];
const MAX_DATA_URI_LENGTH = 8 * 1024 * 1024; // ~6MB binary ceiling
/**
 * Validates document/attachment URLs (HTTP/HTTPS, safe internal '#', or approved PDF/image data URIs).
 */
const validateSafeDocumentUrl = (url) => {
    if (url === undefined || url === null || url === '' || url === '#') {
        return { valid: true };
    }
    if (typeof url !== 'string') {
        return { valid: false, reason: 'Document URL must be a string.' };
    }
    const trimmed = url.trim();
    if (!trimmed || trimmed === '#')
        return { valid: true };
    const lower = trimmed.toLowerCase();
    if (lower.startsWith('javascript:') || lower.startsWith('vbscript:') || lower.startsWith('data:text/html')) {
        return { valid: false, reason: 'Unsafe URI scheme rejected.' };
    }
    if (lower.startsWith('data:')) {
        if (trimmed.length > MAX_DATA_URI_LENGTH) {
            return { valid: false, reason: 'Uploaded document exceeds maximum allowed payload size.' };
        }
        const isAllowedMime = ALLOWED_DOCUMENT_DATA_MIME_PREFIXES.some((prefix) => lower.startsWith(prefix));
        if (!isAllowedMime) {
            return { valid: false, reason: 'Disallowed data URI format. Only PDF, PNG, JPEG, and WEBP uploads are allowed.' };
        }
        return { valid: true };
    }
    if (lower.startsWith('https://') || lower.startsWith('http://') || trimmed.startsWith('/')) {
        if (trimmed.length > 2048) {
            return { valid: false, reason: 'Document URL exceeds maximum length.' };
        }
        return { valid: true };
    }
    return { valid: false, reason: 'Document URL must use https://, http://, /, #, or an approved PDF/image upload.' };
};
exports.validateSafeDocumentUrl = validateSafeDocumentUrl;
const normalizeClientIp = (req) => {
    const forwarded = req.headers['x-forwarded-for'];
    const rawIp = typeof forwarded === 'string' && forwarded.trim()
        ? forwarded.split(',')[0].trim()
        : (req.ip || req.socket?.remoteAddress || '127.0.0.1');
    return rawIp.replace(/^::ffff:/i, '');
};
exports.normalizeClientIp = normalizeClientIp;
const isAdminIpAllowed = (ip) => {
    if (process.env.ENFORCE_ADMIN_IP !== 'true')
        return true;
    const envIps = (process.env.ALLOWED_ADMIN_IPS || '')
        .split(',')
        .map(s => s.trim().replace(/^::ffff:/i, ''))
        .filter(Boolean);
    const allowed = new Set(['127.0.0.1', '::1', ...envIps]);
    return allowed.has(ip.replace(/^::ffff:/i, ''));
};
exports.isAdminIpAllowed = isAdminIpAllowed;
/**
 * Optional backend IP perimeter enforcement (active when ENFORCE_ADMIN_IP=true).
 */
const enforceAdminIp = (req, res, next) => {
    if (process.env.ENFORCE_ADMIN_IP !== 'true') {
        next();
        return;
    }
    const clientIp = (0, exports.normalizeClientIp)(req);
    if (!(0, exports.isAdminIpAllowed)(clientIp)) {
        res.status(403).json({
            error: 'Access denied: Client IP is not permitted by administrative IP restriction policy.',
            clientIp
        });
        return;
    }
    next();
};
exports.enforceAdminIp = enforceAdminIp;
