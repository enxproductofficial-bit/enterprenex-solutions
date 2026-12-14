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

const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const isValidEmail = (email: unknown): email is string =>
  typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim()) && email.trim().length <= 160;

export default async function handler(req: any, res: any) {
  const origin = req.headers?.origin as string | undefined;
  if (origin && isOriginAllowed(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
  }
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') {
    if (origin && !isOriginAllowed(origin)) {
      return res.status(403).json({ error: 'Origin not allowed' });
    }
    return res.status(200).end();
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (origin && !isOriginAllowed(origin)) {
    return res.status(403).json({ error: 'CORS policy: Origin not allowed' });
  }

  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    return res.status(503).json({ error: 'Email service is not configured on the server' });
  }

  let body: any = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return res.status(400).json({ error: 'Invalid JSON payload' });
    }
  }

  if (!body || typeof body !== 'object') {
    return res.status(400).json({ error: 'Request payload is required' });
  }

  try {
    const type = body.type;

    if (type === 'contact_inquiry') {
      const fullName = String(body.fullName || '').trim().slice(0, 120);
      const email = String(body.email || '').trim().slice(0, 160);
      const phone = String(body.phone || '').trim().slice(0, 40);
      const company = String(body.company || 'Individual').trim().slice(0, 120);
      const address = String(body.address || '').trim().slice(0, 200);
      const city = String(body.city || '').trim().slice(0, 80);
      const state = String(body.state || '').trim().slice(0, 80);
      const country = String(body.country || '').trim().slice(0, 80);
      const service = String(body.service || 'Not Specified').trim().slice(0, 120);
      const budget = String(body.budget || 'Not Specified').trim().slice(0, 80);
      const message = String(body.description || body.message || '').trim().slice(0, 4000);

      if (!fullName || !isValidEmail(email) || !message) {
        return res.status(400).json({ error: 'Valid fullName, email, and project description are required.' });
      }

      const adminPayload = {
        from: 'Enterprenex Portal <onboarding@resend.dev>',
        to: ['contact@enterprenexsolution.com'],
        reply_to: email,
        subject: `New Project Inquiry: ${fullName} - ${company} (${city}, ${state})`,
        html: `
          <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 640px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
            <h2 style="margin-top: 0; color: #0f172a;">New Project Inquiry</h2>
            <p><strong>Name:</strong> ${escapeHtml(fullName)}</p>
            <p><strong>Email:</strong> ${escapeHtml(email)}</p>
            <p><strong>Phone:</strong> ${escapeHtml(phone || 'N/A')}</p>
            <p><strong>Company:</strong> ${escapeHtml(company)}</p>
            <p><strong>Address:</strong> ${escapeHtml(address || 'N/A')}</p>
            <p><strong>Location:</strong> ${escapeHtml(city)}, ${escapeHtml(state)}, ${escapeHtml(country)}</p>
            <p><strong>Service:</strong> ${escapeHtml(service)}</p>
            <p><strong>Budget:</strong> ${escapeHtml(budget)}</p>
            <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 16px 0;" />
            <p><strong>Project Details:</strong></p>
            <p style="white-space: pre-wrap;">${escapeHtml(message)}</p>
          </div>
        `
      };

      const adminRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify(adminPayload),
      });

      const adminData = await adminRes.json().catch(() => ({}));
      if (!adminRes.ok) {
        return res.status(adminRes.status).json(adminData);
      }

      // Best-effort single-recipient confirmation email built strictly server-side
      const clientPayload = {
        from: 'Enterprenex Solutions <onboarding@resend.dev>',
        to: [email],
        subject: `Thank you for your inquiry, ${fullName.split(' ')[0]} – Enterprenex Solutions`,
        html: `
          <div style="font-family: Arial, sans-serif; color: #1e293b; max-width: 600px; margin: 0 auto; padding: 24px; border: 1px solid #e2e8f0; border-radius: 12px;">
            <h2 style="margin-top: 0; color: #0f172a;">Dear ${escapeHtml(fullName)},</h2>
            <p>Thank you for contacting Enterprenex Solutions. We have received your inquiry regarding <strong>${escapeHtml(service)}</strong> (Budget: ${escapeHtml(budget)}) and will reply within 24 business hours.</p>
            <p style="color: #64748b; font-size: 13px;">Enterprenex Solutions Pvt Ltd</p>
          </div>
        `
      };

      await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify(clientPayload),
      }).catch(() => {});

      return res.status(200).json({ success: true, id: adminData?.id });
    }

    if (type === 'otp_verification') {
      const email = String(body.email || '').trim().slice(0, 160);
      const fullName = String(body.fullName || 'Colleague').trim().slice(0, 120);
      const roleTitle = String(body.roleTitle || 'Workspace Member').trim().slice(0, 80);
      const code = String(body.code || '').trim();

      if (!isValidEmail(email) || !/^\d{6}$/.test(code)) {
        return res.status(400).json({ error: 'Valid email and 6-digit verification code are required.' });
      }

      const otpPayload = {
        from: 'Enterprenex Solutions <onboarding@resend.dev>',
        to: [email],
        subject: `Your Enterprenex Verification Code: ${code}`,
        html: `
          <div style="font-family: Arial, sans-serif; padding: 28px; max-width: 540px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 12px;">
            <h2 style="color: #0f172a; margin-top: 0;">Enterprenex Solutions</h2>
            <p>Hello <strong>${escapeHtml(fullName)}</strong>,</p>
            <p>Use this 6-digit verification code for your <strong>${escapeHtml(roleTitle)}</strong> registration:</p>
            <div style="background: #ecfdf5; border: 2px dashed #059669; padding: 16px; border-radius: 10px; text-align: center; margin: 20px 0;">
              <span style="font-size: 32px; font-weight: 800; letter-spacing: 6px; color: #047857; font-family: monospace;">${escapeHtml(code)}</span>
            </div>
            <p style="color: #64748b; font-size: 13px;">This code expires in 10 minutes.</p>
          </div>
        `
      };

      const otpRes = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${apiKey}`,
        },
        body: JSON.stringify(otpPayload),
      });

      const otpData = await otpRes.json().catch(() => ({}));
      return res.status(otpRes.status).json(otpData);
    }

    return res.status(400).json({
      error: 'Invalid dispatch type. Arbitrary email relay payloads are not permitted.'
    });
  } catch (error: any) {
    return res.status(500).json({ error: error?.message || 'Internal server error' });
  }
}
