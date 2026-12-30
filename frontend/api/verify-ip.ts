declare const process: any;

const ALLOWED_ORIGINS = new Set([
  'https://enterprenexsolution.com',
  'https://www.enterprenexsolution.com',
  'https://enterprenex.solutions',
  'https://www.enterprenex.solutions',
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:4173',
  'http://localhost:3000'
]);

const isOriginAllowed = (origin?: string): boolean => {
  if (!origin) return false;
  const normalized = origin.replace(/\/+$/, '').toLowerCase();
  return ALLOWED_ORIGINS.has(normalized) || /^https:\/\/enterprenex[a-z0-9-]*\.vercel\.app$/.test(normalized);
};

export default async function handler(req: any, res: any) {
  const origin = req.headers?.origin as string | undefined;
  if (origin && isOriginAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    if (origin && !isOriginAllowed(origin)) {
      return res.status(403).json({ error: 'Origin not allowed' });
    }
    return res.status(200).end();
  }

  if (origin && !isOriginAllowed(origin)) {
    return res.status(403).json({ error: 'CORS policy: Origin not allowed' });
  }

  // Extract client IP address from serverless headers
  const forwardedFor = req.headers['x-forwarded-for'];
  const realIp = req.headers['x-real-ip'];
  const clientIp = (forwardedFor ? forwardedFor.split(',')[0].trim() : null) || realIp || req.socket?.remoteAddress || '127.0.0.1';

  const envAllowedIps = (process.env.ALLOWED_ADMIN_IPS || '')
    .split(',')
    .map((ip: string) => ip.trim())
    .filter(Boolean);

  // If ALLOWED_ADMIN_IPS is empty, only permit localhost development clients
  const allowedList = envAllowedIps.length > 0 ? envAllowedIps : ['127.0.0.1', '::1'];
  const isAllowed = allowedList.includes(clientIp);

  return res.status(isAllowed ? 200 : 403).json({
    allowed: isAllowed,
    clientIp,
    enforced: true,
    timestamp: new Date().toISOString()
  });
}
