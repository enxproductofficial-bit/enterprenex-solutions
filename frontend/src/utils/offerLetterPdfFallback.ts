import type { OfferLetter } from '../admin/types';

function loadImageSafe(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = String(text || '').trim().split(/\s+/);
  const lines: string[] = [];
  let line = '';
  for (const word of words) {
    const testLine = line ? `${line} ${word}` : word;
    if (ctx.measureText(testLine).width <= maxWidth) {
      line = testLine;
    } else {
      if (line) lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines;
}

export function formatOfferDateDDMMYYYY(raw?: string | Date | null): string {
  const parsed = raw ? new Date(raw) : new Date();
  const dObj = isNaN(parsed.getTime()) ? new Date() : parsed;
  const dd = String(dObj.getDate()).padStart(2, '0');
  const mm = String(dObj.getMonth() + 1).padStart(2, '0');
  const yyyy = dObj.getFullYear();
  return `${dd}-${mm}-${yyyy}`;
}

export function formatJoiningDateDashed(raw?: string | null): string {
  if (!raw) {
    const today = new Date();
    return `${String(today.getDate()).padStart(2, '0')}-${today.toLocaleString('en-US', { month: 'short' })}-${today.getFullYear()}`;
  }
  const trimmed = raw.trim();
  if (/^\d{1,2}-[A-Za-z]{3}-\d{4}$/.test(trimmed)) {
    return trimmed;
  }
  if (/^\d{1,2}[A-Za-z]{3}\d{4}$/.test(trimmed)) {
    return trimmed.replace(/^(\d{1,2})([A-Za-z]{3})(\d{4})$/, '$1-$2-$3');
  }
  const parsed = new Date(trimmed);
  if (!isNaN(parsed.getTime())) {
    return `${String(parsed.getDate()).padStart(2, '0')}-${parsed.toLocaleString('en-US', { month: 'short' })}-${parsed.getFullYear()}`;
  }
  return trimmed;
}

export interface ResolvedOfferFields {
  isInternship: boolean;
  refNo: string;
  formattedDate: string;
  candidateName: string;
  addressLines: string[];
  candidateEmail: string;
  candidatePhone: string;
  department: string;
  reportingTo: string;
  placeOfJoining: string;
  workMode: string;
  durationText: string;
  durationClause: string;
  startDate: string;
  workingHours: string;
  workingDays: string;
  stipendText: string;
  internId: string;
  signatoryName: string;
  signatoryRole: string;
  signatoryCompany: string;
}

export function resolveOfferFields(offer: OfferLetter): ResolvedOfferFields {
  const empType = (offer.employmentType || '').toLowerCase();
  const desig = (offer.designation || '').toLowerCase();
  const isInternship = !empType || empType.includes('intern') || desig.includes('intern');

  const rawDept = offer.department && offer.department !== 'Engineering' ? offer.department : 'IT';
  const department = rawDept.toLowerCase().includes('department') ? rawDept : `${rawDept} Department`;

  const rawAddr = offer.candidateAddress || 'Chhatrapati Sambhajinagar, Maharashtra, India';
  const addressParts = rawAddr
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const addressLines =
    addressParts.length >= 3
      ? [`${addressParts[0]},`, `${addressParts.slice(1).join(', ')}.`.replace(/\.\.$/, '.')]
      : [rawAddr];

  const stipendText =
    offer.salaryMonthly && offer.salaryMonthly > 0
      ? `Rs. ${Number(offer.salaryMonthly).toLocaleString('en-IN')} / month`
      : isInternship
        ? 'This is an unpaid internship. No monetary compensation shall be provided for the duration of the internship.'
        : 'As per approved compensation annexure.';

  const durationText = offer.probationPeriod || '3 (Three) Months from the Date of Joining';
  const durLower = durationText.trim().toLowerCase();
  const durationClause = durLower.includes('from the date of joining')
    ? durLower
    : `${durLower} from the date of joining`;

  return {
    isInternship,
    refNo: offer.offerLetterNo || 'ES/TL/2026/001',
    formattedDate: formatOfferDateDDMMYYYY(offer.createdAt),
    candidateName: offer.employeeName || 'Candidate',
    addressLines,
    candidateEmail: offer.employeeEmail || '',
    candidatePhone: offer.candidatePhone || '',
    department,
    reportingTo: offer.reportingManager || 'Managing Director',
    placeOfJoining: offer.placeOfJoining || 'Waluj, Chh. Sambhajinagar',
    workMode: offer.workMode || 'Online mode',
    durationText,
    durationClause,
    startDate: formatJoiningDateDashed(offer.joiningDate),
    workingHours: offer.workingHours || '4 to 6 hours per day, as assigned by the Reporting Manager',
    workingDays: offer.workingDays || 'Mon-Sat',
    stipendText,
    internId: offer.employeeId || offer.offerLetterNo,
    signatoryName: offer.signatoryName || 'Managing Director',
    signatoryRole: offer.signatoryRole ? `${offer.signatoryRole.replace(/,+$/, '')},` : 'HR Manager,',
    signatoryCompany: 'Enterprenex Solutions Pvt Ltd'
  };
}

export function getCompanySealSvg(sizePx = 88): string {
  return `<svg width="${sizePx}" height="${sizePx}" viewBox="0 0 140 140" xmlns="http://www.w3.org/2000/svg" aria-label="Authorised Signatory Seal">
    <defs>
      <path id="enxSealTop" d="M 22,70 A 48,48 0 1,1 118,70" />
      <path id="enxSealBot" d="M 16,70 A 54,54 0 0,0 124,70" />
    </defs>
    <circle cx="70" cy="70" r="64" fill="none" stroke="#1e3a6d" stroke-width="2.2" />
    <circle cx="70" cy="70" r="60" fill="none" stroke="#1e3a6d" stroke-width="0.9" />
    <circle cx="70" cy="70" r="35" fill="none" stroke="#1e3a6d" stroke-width="1.3" />
    <text fill="#1e3a6d" font-size="6.4" font-weight="700" font-family="Arial, sans-serif" letter-spacing="0.3">
      <textPath href="#enxSealTop" startOffset="50%" text-anchor="middle">ENTERPRENEX SOLUTIONS PVT LTD</textPath>
    </text>
    <text fill="#1e3a6d" font-size="6.6" font-weight="700" font-family="Arial, sans-serif" letter-spacing="0.6">
      <textPath href="#enxSealBot" startOffset="50%" text-anchor="middle">CHH. SAMBHAJINAGAR</textPath>
    </text>
    <text x="70" y="67" text-anchor="middle" fill="#1e3a6d" font-size="10.5" font-weight="700" font-family="Arial, sans-serif">Authorised</text>
    <text x="70" y="80" text-anchor="middle" fill="#1e3a6d" font-size="10.5" font-weight="700" font-family="Arial, sans-serif">Signatory</text>
  </svg>`;
}

function drawCompanySealOnCanvas(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.save();
  ctx.strokeStyle = '#1e3a6d';
  ctx.fillStyle = '#1e3a6d';
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(cx, cy, r - 5, 0, Math.PI * 2);
  ctx.stroke();

  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.56, 0, Math.PI * 2);
  ctx.stroke();

  const drawArcText = (str: string, radius: number, startAngle: number, stepSign: number) => {
    ctx.font = 'bold 11px Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const totalAngle = (str.length - 1) * 0.145;
    let angle = startAngle - (stepSign * totalAngle) / 2;
    for (let i = 0; i < str.length; i++) {
      ctx.save();
      ctx.translate(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
      ctx.rotate(angle + (stepSign > 0 ? Math.PI / 2 : -Math.PI / 2));
      ctx.fillText(str[i], 0, 0);
      ctx.restore();
      angle += stepSign * 0.145;
    }
  };

  drawArcText('ENTERPRENEX SOLUTIONS PVT LTD', r - 16, -Math.PI / 2, 1);
  drawArcText('CHH. SAMBHAJINAGAR', r - 16, Math.PI / 2, -1);

  ctx.font = 'bold 14px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('Authorised', cx, cy - 8);
  ctx.fillText('Signatory', cx, cy + 10);
  ctx.restore();
}

function drawOfferHeader(
  ctx: CanvasRenderingContext2D,
  pageWidth: number,
  marginX: number,
  logo: HTMLImageElement | null
): number {
  let y = 52;
  if (logo) {
    const logoSize = 90;
    ctx.drawImage(logo, (pageWidth - logoSize) / 2, y, logoSize, logoSize);
    y += logoSize + 14;
  }

  ctx.fillStyle = '#1b365d';
  ctx.font = 'bold 28px Calibri, Carlito, Georgia, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('ENTERPRENEX SOLUTIONS PVT LTD', pageWidth / 2, y);
  y += 22;

  ctx.fillStyle = '#475569';
  ctx.font = 'italic 16px Calibri, Carlito, Arial, sans-serif';
  ctx.fillText('www.enterprenexsolution.com', pageWidth / 2, y);
  y += 16;

  ctx.fillStyle = '#b45309';
  ctx.fillRect(marginX, y, pageWidth - marginX * 2, 3.5);
  ctx.textAlign = 'left';
  return y + 28;
}

function drawOfferFooter(
  ctx: CanvasRenderingContext2D,
  pageWidth: number,
  pageHeight: number,
  marginX: number
): void {
  const barY = pageHeight - 96;
  ctx.fillStyle = '#b45309';
  ctx.fillRect(marginX, barY, pageWidth - marginX * 2, 3);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#334155';
  ctx.font = '14px Calibri, Carlito, Arial, sans-serif';
  ctx.fillText('enterprenexsolutionpvtltd@gmail.com  |  +91-9226860060', pageWidth / 2, barY + 24);
  ctx.fillText(
    'Plot No. 148, Shrinand Plaza, CIDCO Waluj Mahanagar 1, Chhatrapati Sambhajinagar, MH 431136',
    pageWidth / 2,
    barY + 46
  );
  ctx.textAlign = 'left';
}

function drawBulletList(
  ctx: CanvasRenderingContext2D,
  bullets: string[],
  startY: number,
  marginX: number,
  contentWidth: number
): number {
  let y = startY;
  ctx.fillStyle = '#1f2937';
  ctx.font = '16.5px Calibri, Carlito, Arial, sans-serif';
  for (const item of bullets) {
    ctx.fillText('•', marginX + 12, y);
    const lines = wrapCanvasText(ctx, item, contentWidth - 36);
    for (const ln of lines) {
      ctx.fillText(ln, marginX + 32, y);
      y += 23;
    }
    y += 7;
  }
  return y;
}

function dataUrlToBytes(dataUrl: string): Uint8Array {
  const base64 = dataUrl.split(',')[1] || '';
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function buildPdfFromJpegPages(pages: Array<{ bytes: Uint8Array; width: number; height: number }>): Blob {
  const encoder = new TextEncoder();
  const chunks: Uint8Array[] = [];
  let offset = 0;
  const offsets: number[] = [0];

  const pushStr = (str: string) => {
    const bytes = encoder.encode(str);
    chunks.push(bytes);
    offset += bytes.length;
  };
  const pushBytes = (bytes: Uint8Array) => {
    chunks.push(bytes);
    offset += bytes.length;
  };

  pushStr('%PDF-1.4\n');
  const pageRefs = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');

  offsets[1] = offset;
  pushStr('1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj\n');

  offsets[2] = offset;
  pushStr(`2 0 obj << /Type /Pages /Kids [${pageRefs}] /Count ${pages.length} >> endobj\n`);

  pages.forEach((pg, i) => {
    const pageId = 3 + i * 3;
    const imgId = 4 + i * 3;
    const contId = 5 + i * 3;
    const contentStream = `q\n595.28 0 0 841.89 0 0 cm\n/Im${i} Do\nQ\n`;

    offsets[pageId] = offset;
    pushStr(
      `${pageId} 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595.28 841.89] /Resources << /XObject << /Im${i} ${imgId} 0 R >> >> /Contents ${contId} 0 R >> endobj\n`
    );

    offsets[imgId] = offset;
    pushStr(
      `${imgId} 0 obj << /Type /XObject /Subtype /Image /Width ${pg.width} /Height ${pg.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${pg.bytes.length} >> stream\n`
    );
    pushBytes(pg.bytes);
    pushStr('\nendstream endobj\n');

    offsets[contId] = offset;
    pushStr(
      `${contId} 0 obj << /Length ${encoder.encode(contentStream).length} >> stream\n${contentStream}endstream endobj\n`
    );
  });

  const xrefOffset = offset;
  const totalObjs = 2 + pages.length * 3;
  pushStr(`xref\n0 ${totalObjs + 1}\n`);
  pushStr('0000000000 65535 f \n');
  for (let i = 1; i <= totalObjs; i++) {
    pushStr(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushStr(`trailer << /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`);

  const blobParts: BlobPart[] = chunks.map((c) => {
    const copy = new Uint8Array(c.byteLength);
    copy.set(c);
    return copy.buffer;
  });
  return new Blob(blobParts, { type: 'application/pdf' });
}

export async function generateClientOfferLetterPdf(offer: OfferLetter): Promise<Blob> {
  const [logo, signature] = await Promise.all([
    loadImageSafe('/images/logo.png'),
    loadImageSafe('/images/rohit-signature.png')
  ]);

  const pageWidth = 1240;
  const pageHeight = 1754;
  const marginX = 96;
  const contentWidth = pageWidth - marginX * 2;
  const f = resolveOfferFields(offer);
  const roleWord = f.isInternship ? 'internship' : 'employment';
  const personWord = f.isInternship ? 'intern' : 'employee';

  // ── Page 1 ──
  const canvas1 = document.createElement('canvas');
  canvas1.width = pageWidth;
  canvas1.height = pageHeight;
  const ctx1 = canvas1.getContext('2d')!;
  ctx1.fillStyle = '#ffffff';
  ctx1.fillRect(0, 0, pageWidth, pageHeight);

  let y = drawOfferHeader(ctx1, pageWidth, marginX, logo);

  ctx1.fillStyle = '#1b365d';
  ctx1.font = 'bold 18px Calibri, Carlito, Arial, sans-serif';
  ctx1.fillText(`Ref No.: ${f.refNo}`, marginX, y);
  ctx1.textAlign = 'right';
  ctx1.fillText(`Date: ${f.formattedDate}`, pageWidth - marginX, y);
  ctx1.textAlign = 'left';
  y += 42;

  const headingTitle = f.isInternship ? 'OFFER LETTER FOR INTERNSHIP' : 'OFFER LETTER FOR EMPLOYMENT';
  ctx1.fillStyle = '#1b365d';
  ctx1.font = 'bold 21px Calibri, Carlito, Arial, sans-serif';
  ctx1.textAlign = 'center';
  ctx1.fillText(headingTitle, pageWidth / 2, y);
  const titleW = ctx1.measureText(headingTitle).width;
  ctx1.fillRect((pageWidth - titleW) / 2, y + 4, titleW, 1.8);
  ctx1.textAlign = 'left';
  y += 42;

  ctx1.fillStyle = '#0f172a';
  ctx1.font = 'bold 17.5px Calibri, Carlito, Arial, sans-serif';
  ctx1.fillText('To,', marginX, y);
  y += 24;
  ctx1.fillText(`${f.candidateName},`, marginX, y);
  y += 24;
  for (const addrLn of f.addressLines) {
    ctx1.fillText(addrLn, marginX, y);
    y += 23;
  }
  if (f.candidateEmail) {
    ctx1.fillStyle = '#1d4ed8';
    ctx1.font = 'bold 17px Calibri, Carlito, Arial, sans-serif';
    ctx1.fillText(f.candidateEmail, marginX, y);
    const emW = ctx1.measureText(f.candidateEmail).width;
    ctx1.fillRect(marginX, y + 3, emW, 1.2);
    y += 23;
  }
  if (f.candidatePhone) {
    ctx1.fillStyle = '#0f172a';
    ctx1.font = 'bold 17px Calibri, Carlito, Arial, sans-serif';
    ctx1.fillText(f.candidatePhone, marginX, y);
    y += 24;
  }
  y += 14;

  ctx1.fillStyle = '#1b365d';
  ctx1.font = 'bold 18px Calibri, Carlito, Arial, sans-serif';
  const dearPrefix = 'Dear ';
  ctx1.fillText(dearPrefix, marginX, y);
  const dearW = ctx1.measureText(dearPrefix).width;
  ctx1.fillStyle = '#0f172a';
  ctx1.fillText(`${f.candidateName},`, marginX + dearW, y);
  y += 28;

  ctx1.fillStyle = '#1f2937';
  ctx1.font = '17px Calibri, Carlito, Arial, sans-serif';
  const intro = `We are pleased to offer you the position of ${offer.designation} at Enterprenex Solutions Pvt Ltd. We were impressed with your profile during the selection process and believe you will be a valuable addition to our team. Please find below the terms and conditions of your ${roleWord}.`;
  for (const ln of wrapCanvasText(ctx1, intro, contentWidth)) {
    ctx1.fillText(ln, marginX, y);
    y += 24;
  }
  y += 20;

  ctx1.fillStyle = '#1b365d';
  ctx1.font = 'bold 19px Calibri, Carlito, Arial, sans-serif';
  ctx1.fillText(f.isInternship ? 'INTERNSHIP DETAILS' : 'EMPLOYMENT DETAILS', marginX, y);
  y += 8;
  ctx1.fillRect(marginX, y, contentWidth, 2);
  y += 28;

  const details: Array<[string, string]> = [
    [f.isInternship ? 'Intern Name:' : 'Candidate Name:', f.candidateName],
    [f.isInternship ? 'Intern id:' : 'Employee ID:', f.internId],
    ['Position / Role:', offer.designation],
    ['Department:', f.department],
    ['Reporting To:', f.reportingTo],
    ['Place of Joining:', f.placeOfJoining],
    ['Work Mode:', f.workMode],
    [f.isInternship ? 'Duration:' : 'Probation Period:', f.durationText],
    ['Start Date:', f.startDate],
    ['Working Hours:', f.workingHours],
    ['Working Days:', f.workingDays],
    [f.isInternship ? 'Stipend:' : 'Compensation:', f.stipendText]
  ];

  for (const [lbl, val] of details) {
    ctx1.fillStyle = '#0f172a';
    ctx1.font = 'bold 17px Calibri, Carlito, Arial, sans-serif';
    ctx1.fillText(lbl, marginX, y);
    const lblW = ctx1.measureText(lbl + ' ').width;

    ctx1.fillStyle = '#1f2937';
    ctx1.font = lbl.startsWith('Intern Name') || lbl.startsWith('Candidate Name')
      ? 'bold 17px Calibri, Carlito, Arial, sans-serif'
      : '17px Calibri, Carlito, Arial, sans-serif';

    const firstMaxW = contentWidth - lblW;
    const words = String(val || '').trim().split(/\s+/);
    let firstLine = '';
    const restWords: string[] = [];
    let overflowed = false;
    for (const w of words) {
      const candidate = firstLine ? `${firstLine} ${w}` : w;
      if (!overflowed && ctx1.measureText(candidate).width <= firstMaxW) {
        firstLine = candidate;
      } else {
        overflowed = true;
        restWords.push(w);
      }
    }
    ctx1.fillText(firstLine, marginX + lblW, y);
    y += 28;
    if (restWords.length > 0) {
      for (const extraLn of wrapCanvasText(ctx1, restWords.join(' '), contentWidth)) {
        ctx1.fillText(extraLn, marginX, y);
        y += 24;
      }
    }
  }

  y += 14;
  ctx1.fillStyle = '#1b365d';
  ctx1.font = 'bold 19px Calibri, Carlito, Arial, sans-serif';
  ctx1.fillText('TERMS & GENERAL POLICIES', marginX, y);
  y += 8;
  ctx1.fillRect(marginX, y, contentWidth, 2);
  y += 28;

  drawBulletList(
    ctx1,
    [
      `This ${roleWord} is for a fixed period of ${f.durationClause} and may be extended or converted into a full-time offer at the sole discretion of the Company, based on performance.`,
      `The ${personWord} is expected to maintain regular attendance and complete assigned tasks within the given deadlines with due diligence and professionalism.`,
      `The ${personWord} shall report to their designated Reporting Manager / Department Lead and follow the task and reporting structure communicated to them.`,
      `All work, content, code, designs, strategies, documents, and materials created during the ${roleWord} shall remain the exclusive property of Enterprenex Solutions Pvt Ltd.`
    ],
    y,
    marginX,
    contentWidth
  );

  drawOfferFooter(ctx1, pageWidth, pageHeight, marginX);

  // ── Page 2 ──
  const canvas2 = document.createElement('canvas');
  canvas2.width = pageWidth;
  canvas2.height = pageHeight;
  const ctx2 = canvas2.getContext('2d')!;
  ctx2.fillStyle = '#ffffff';
  ctx2.fillRect(0, 0, pageWidth, pageHeight);

  let y2 = drawOfferHeader(ctx2, pageWidth, marginX, logo);

  y2 = drawBulletList(
    ctx2,
    [
      `The ${personWord} shall maintain strict confidentiality regarding the Company's business information, client data, social media credentials, internal tools, and processes, both during and after the ${roleWord} period.`,
      `The ${personWord} shall not engage in any activity that conflicts with the interests of the Company, including but not limited to sharing confidential information with third parties.`,
      `The ${personWord} is expected to adhere to the Company's code of conduct, maintain professional behavior, and respect fellow team members at all times.`,
      `This ${roleWord} does not guarantee any full-time employment offer upon completion, unless communicated separately in writing by the Company.`,
      `Either party (the Company or the ${f.isInternship ? 'Intern' : 'Employee'}) may terminate this ${roleWord} by providing 10 (ten) days' written notice to the other party.`,
      `In case of unsatisfactory performance, misconduct, or breach of any terms mentioned herein, the Company reserves the right to terminate the ${roleWord} without prior notice.`
    ],
    y2,
    marginX,
    contentWidth
  );

  y2 += 14;
  ctx2.fillStyle = '#1b365d';
  ctx2.font = 'bold 19px Calibri, Carlito, Arial, sans-serif';
  ctx2.fillText('ON SUCCESSFUL COMPLETION', marginX, y2);
  y2 += 8;
  ctx2.fillRect(marginX, y2, contentWidth, 2);
  y2 += 26;

  ctx2.fillStyle = '#1f2937';
  ctx2.font = '17px Calibri, Carlito, Arial, sans-serif';
  for (const ln of wrapCanvasText(
    ctx2,
    `Upon successful completion of the ${f.isInternship ? 'internship' : 'probation'} period and satisfactory performance, the ${personWord} shall be provided with a Letter of Recommendation and an Experience/Completion Certificate from Enterprenex Solutions Pvt Ltd.`,
    contentWidth
  )) {
    ctx2.fillText(ln, marginX, y2);
    y2 += 24;
  }

  y2 += 18;
  ctx2.fillStyle = '#1b365d';
  ctx2.font = 'bold 19px Calibri, Carlito, Arial, sans-serif';
  ctx2.fillText('ACCEPTANCE', marginX, y2);
  y2 += 8;
  ctx2.fillRect(marginX, y2, contentWidth, 2);
  y2 += 28;

  ctx2.fillStyle = '#1f2937';
  ctx2.font = '17px Calibri, Carlito, Arial, sans-serif';
  for (const ln of wrapCanvasText(
    ctx2,
    `Please sign and return a copy of this letter as a token of your acceptance of the above terms and conditions of the ${roleWord} offer.`,
    contentWidth
  )) {
    ctx2.fillText(ln, marginX, y2);
    y2 += 24;
  }
  y2 += 10;
  ctx2.fillText('We look forward to having you on board and wish you a great learning experience at Enterprenex Solutions Pvt Ltd.', marginX, y2);
  y2 += 38;

  ctx2.fillStyle = '#1b365d';
  ctx2.font = 'bold 18px Calibri, Carlito, Arial, sans-serif';
  ctx2.fillText('For Enterprenex Solutions Pvt Ltd,', marginX, y2);
  y2 += 24;

  const sigRowY = y2;
  if (signature) {
    const aspect = signature.naturalWidth && signature.naturalHeight ? signature.naturalWidth / signature.naturalHeight : 2.5;
    const sigH = 66;
    ctx2.drawImage(signature, marginX, sigRowY + 12, sigH * aspect, sigH);
  }
  drawCompanySealOnCanvas(ctx2, marginX + 425, sigRowY + 52, 56);
  y2 = sigRowY + 132;

  ctx2.fillStyle = '#1b365d';
  ctx2.font = 'bold 18px Calibri, Carlito, Arial, sans-serif';
  ctx2.fillText(f.signatoryName, marginX, y2);
  y2 += 24;
  ctx2.fillStyle = '#1f2937';
  ctx2.font = '17px Calibri, Carlito, Arial, sans-serif';
  ctx2.fillText(f.signatoryRole, marginX, y2);
  y2 += 23;
  ctx2.fillText(f.signatoryCompany, marginX, y2);
  y2 += 36;

  ctx2.fillStyle = '#1b365d';
  ctx2.fillRect(marginX, y2, contentWidth, 1.5);
  y2 += 34;

  ctx2.font = 'bold 18px Calibri, Carlito, Arial, sans-serif';
  ctx2.fillText(f.isInternship ? 'Acceptance by Intern' : 'Acceptance by Candidate', marginX, y2);
  y2 += 36;

  ctx2.fillStyle = '#0f172a';
  ctx2.font = '17px Calibri, Carlito, Arial, sans-serif';
  ctx2.fillText('Signature:  ______________________________', marginX, y2);
  y2 += 38;
  ctx2.fillText('Name:       ______________________________', marginX, y2);
  y2 += 38;
  ctx2.fillText('Date:       ______________________________', marginX, y2);

  drawOfferFooter(ctx2, pageWidth, pageHeight, marginX);

  const page1Bytes = dataUrlToBytes(canvas1.toDataURL('image/jpeg', 0.92));
  const page2Bytes = dataUrlToBytes(canvas2.toDataURL('image/jpeg', 0.92));

  return buildPdfFromJpegPages([
    { bytes: page1Bytes, width: pageWidth, height: pageHeight },
    { bytes: page2Bytes, width: pageWidth, height: pageHeight }
  ]);
}

export function triggerBlobDownload(blob: Blob, filename: string): void {
  const downloadUrl = window.URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = downloadUrl;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => {
    window.URL.revokeObjectURL(downloadUrl);
  }, 5000);
}

/**
 * Prints the 2-page offer letter inside an isolated hidden iframe so SPA modal/layout CSS never produces blank pages.
 */
export function printOfferLetterClean(offer: OfferLetter): void {
  const f = resolveOfferFields(offer);
  const roleWord = f.isInternship ? 'internship' : 'employment';
  const personWord = f.isInternship ? 'intern' : 'employee';

  const headerHtml = `
    <div class="header">
      <img src="/images/logo.png" alt="Enterprenex Logo" class="logo" />
      <div class="co">ENTERPRENEX SOLUTIONS PVT LTD</div>
      <div class="web">www.enterprenexsolution.com</div>
      <div class="gold"></div>
    </div>`;
  const footerHtml = `
    <div class="footer">
      <div class="gold-sm"></div>
      <div>enterprenexsolutionpvtltd@gmail.com &nbsp;|&nbsp; +91-9226860060</div>
      <div>Plot No. 148, Shrinand Plaza, CIDCO Waluj Mahanagar 1, Chhatrapati Sambhajinagar, MH 431136</div>
    </div>`;

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Offer Letter - ${f.refNo}</title>
  <style>
    @page { size: A4 portrait; margin: 10mm 16mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Calibri', 'Carlito', Arial, sans-serif; color: #1a1a1a; background: #fff; font-size: 10pt; line-height: 1.42; }
    .page { height: 274mm; display: flex; flex-direction: column; justify-content: space-between; page-break-after: always; overflow: hidden; }
    .page:last-child { page-break-after: auto; }
    .header { text-align: center; margin-bottom: 8px; }
    .logo { width: 58px; height: 58px; object-fit: contain; display: block; margin: 0 auto 4px; }
    .co { font-size: 14pt; font-weight: 700; letter-spacing: 0.4px; color: #1b365d; }
    .web { font-size: 8.5pt; color: #475569; margin-bottom: 6px; }
    .gold { height: 2px; background: #b45309; width: 100%; }
    .gold-sm { height: 1.8px; background: #b45309; width: 100%; margin-bottom: 5px; }
    .ref-row { display: flex; justify-content: space-between; font-weight: 700; color: #1b365d; margin: 6px 0 10px; font-size: 10pt; }
    .title { text-align: center; font-size: 12.5pt; font-weight: 700; text-decoration: underline; color: #1b365d; margin: 4px 0 12px; }
    .to { margin-bottom: 12px; font-weight: 700; color: #0f172a; line-height: 1.4; }
    .to-email { color: #1d4ed8; text-decoration: underline; }
    .salute { font-weight: 700; margin-bottom: 8px; }
    .salute span.dear { color: #1b365d; }
    p { text-align: justify; margin-bottom: 10px; }
    .sec { font-weight: 700; font-size: 11pt; color: #1b365d; border-bottom: 1.5px solid #1b365d; padding-bottom: 2px; margin: 10px 0 8px; }
    .details-list { margin-bottom: 10px; }
    .detail-row { margin-bottom: 4px; font-size: 9.8pt; }
    .detail-row strong { color: #0f172a; }
    ul { padding-left: 20px; margin-bottom: 8px; }
    li { margin-bottom: 5px; text-align: justify; font-size: 9.6pt; }
    .sig-area { margin: 12px 0 16px; }
    .sig-row { display: flex; align-items: center; gap: 80px; margin: 8px 0; min-height: 82px; }
    .sig-row img { height: 48px; object-fit: contain; display: block; }
    .acc-divider { border-top: 1.5px solid #1b365d; margin: 12px 0 14px; }
    .acc-title { font-weight: 700; color: #1b365d; margin-bottom: 10px; font-size: 10.5pt; }
    .acc-line { line-height: 2; font-size: 10pt; }
    .footer { text-align: center; font-size: 8.2pt; color: #475569; margin-top: 8px; }
  </style>
</head>
<body>
  <div class="page">
    <div>
      ${headerHtml}
      <div class="ref-row">
        <span>Ref No.: ${f.refNo}</span>
        <span>Date: ${f.formattedDate}</span>
      </div>
      <div class="title">${f.isInternship ? 'OFFER LETTER FOR INTERNSHIP' : 'OFFER LETTER FOR EMPLOYMENT'}</div>
      <div class="to">
        To,<br/>
        ${f.candidateName},<br/>
        ${f.addressLines.map((ln) => `${ln}<br/>`).join('')}
        ${f.candidateEmail ? `<span class="to-email">${f.candidateEmail}</span><br/>` : ''}
        ${f.candidatePhone ? `${f.candidatePhone}` : ''}
      </div>
      <div class="salute"><span class="dear">Dear</span> ${f.candidateName},</div>
      <p>We are pleased to offer you the position of ${offer.designation} at Enterprenex Solutions Pvt Ltd. We were impressed with your profile during the selection process and believe you will be a valuable addition to our team. Please find below the terms and conditions of your ${roleWord}.</p>
      <div class="sec">${f.isInternship ? 'INTERNSHIP DETAILS' : 'EMPLOYMENT DETAILS'}</div>
      <div class="details-list">
        <div class="detail-row"><strong>${f.isInternship ? 'Intern Name:' : 'Candidate Name:'}</strong> <strong>${f.candidateName}</strong></div>
        <div class="detail-row"><strong>${f.isInternship ? 'Intern id:' : 'Employee ID:'}</strong> ${f.internId}</div>
        <div class="detail-row"><strong>Position / Role:</strong> ${offer.designation}</div>
        <div class="detail-row"><strong>Department:</strong> ${f.department}</div>
        <div class="detail-row"><strong>Reporting To:</strong> ${f.reportingTo}</div>
        <div class="detail-row"><strong>Place of Joining:</strong> ${f.placeOfJoining}</div>
        <div class="detail-row"><strong>Work Mode:</strong> ${f.workMode}</div>
        <div class="detail-row"><strong>${f.isInternship ? 'Duration:' : 'Probation Period:'}</strong> ${f.durationText}</div>
        <div class="detail-row"><strong>Start Date:</strong> ${f.startDate}</div>
        <div class="detail-row"><strong>Working Hours:</strong> ${f.workingHours}</div>
        <div class="detail-row"><strong>Working Days:</strong> ${f.workingDays}</div>
        <div class="detail-row"><strong>${f.isInternship ? 'Stipend:' : 'Compensation:'}</strong> ${f.stipendText}</div>
      </div>
      <div class="sec">TERMS &amp; GENERAL POLICIES</div>
      <ul>
        <li>This ${roleWord} is for a fixed period of ${f.durationClause} and may be extended or converted into a full-time offer at the sole discretion of the Company, based on performance.</li>
        <li>The ${personWord} is expected to maintain regular attendance and complete assigned tasks within the given deadlines with due diligence and professionalism.</li>
        <li>The ${personWord} shall report to their designated Reporting Manager / Department Lead and follow the task and reporting structure communicated to them.</li>
        <li>All work, content, code, designs, strategies, documents, and materials created during the ${roleWord} shall remain the exclusive property of Enterprenex Solutions Pvt Ltd.</li>
      </ul>
    </div>
    ${footerHtml}
  </div>
  <div class="page">
    <div>
      ${headerHtml}
      <ul style="margin-top: 8px;">
        <li>The ${personWord} shall maintain strict confidentiality regarding the Company's business information, client data, social media credentials, internal tools, and processes, both during and after the ${roleWord} period.</li>
        <li>The ${personWord} shall not engage in any activity that conflicts with the interests of the Company, including but not limited to sharing confidential information with third parties.</li>
        <li>The ${personWord} is expected to adhere to the Company's code of conduct, maintain professional behavior, and respect fellow team members at all times.</li>
        <li>This ${roleWord} does not guarantee any full-time employment offer upon completion, unless communicated separately in writing by the Company.</li>
        <li>Either party (the Company or the ${f.isInternship ? 'Intern' : 'Employee'}) may terminate this ${roleWord} by providing 10 (ten) days' written notice to the other party.</li>
        <li>In case of unsatisfactory performance, misconduct, or breach of any terms mentioned herein, the Company reserves the right to terminate the ${roleWord} without prior notice.</li>
      </ul>
      <div class="sec">ON SUCCESSFUL COMPLETION</div>
      <p>Upon successful completion of the ${f.isInternship ? 'internship' : 'probation'} period and satisfactory performance, the ${personWord} shall be provided with a Letter of Recommendation and an Experience/Completion Certificate from Enterprenex Solutions Pvt Ltd.</p>
      <div class="sec">ACCEPTANCE</div>
      <p>Please sign and return a copy of this letter as a token of your acceptance of the above terms and conditions of the ${roleWord} offer.</p>
      <p>We look forward to having you on board and wish you a great learning experience at Enterprenex Solutions Pvt Ltd.</p>
      <div class="sig-area">
        <strong style="color:#1b365d;">For Enterprenex Solutions Pvt Ltd,</strong>
        <div class="sig-row">
          <img src="/images/rohit-signature.png" alt="Signature" />
          ${getCompanySealSvg(88)}
        </div>
        <strong style="color:#1b365d;">${f.signatoryName}</strong><br/>
        <span>${f.signatoryRole}</span><br/>
        <span>${f.signatoryCompany}</span>
      </div>
      <div class="acc-divider"></div>
      <div class="acc-title">${f.isInternship ? 'Acceptance by Intern' : 'Acceptance by Candidate'}</div>
      <div class="acc-line">
        Signature: _________________________<br/>
        Name: &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;_________________________<br/>
        Date: &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;_________________________
      </div>
    </div>
    ${footerHtml}
  </div>
</body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('aria-hidden', 'true');
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc) {
    iframe.remove();
    window.print();
    return;
  }

  doc.open();
  doc.write(html);
  doc.close();

  const triggerPrint = () => {
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      setTimeout(() => iframe.remove(), 3000);
    }
  };

  if (doc.readyState === 'complete') {
    setTimeout(triggerPrint, 300);
  } else {
    iframe.onload = () => setTimeout(triggerPrint, 300);
  }
}
