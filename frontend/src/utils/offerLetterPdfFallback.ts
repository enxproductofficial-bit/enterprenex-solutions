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

function drawOfferHeader(
  ctx: CanvasRenderingContext2D,
  pageWidth: number,
  marginX: number,
  logo: HTMLImageElement | null
): number {
  let y = 62;
  if (logo) {
    const logoSize = 96;
    ctx.drawImage(logo, (pageWidth - logoSize) / 2, y, logoSize, logoSize);
    y += logoSize + 14;
  }

  ctx.fillStyle = '#0f172a';
  ctx.font = 'bold 28px Georgia, "Times New Roman", serif';
  ctx.textAlign = 'center';
  ctx.fillText('ENTERPRENEX SOLUTIONS PVT LTD', pageWidth / 2, y);
  y += 22;

  ctx.fillStyle = '#475569';
  ctx.font = 'italic 16px "Times New Roman", Times, serif';
  ctx.fillText('www.enterprenexsolution.com', pageWidth / 2, y);
  y += 16;

  ctx.fillStyle = '#c28b38';
  ctx.fillRect(marginX, y, pageWidth - marginX * 2, 4);
  ctx.textAlign = 'left';
  return y + 26;
}

function drawOfferFooter(
  ctx: CanvasRenderingContext2D,
  pageWidth: number,
  pageHeight: number,
  marginX: number,
  pageNumber: number
): void {
  const barY = pageHeight - 110;
  ctx.fillStyle = '#c28b38';
  ctx.fillRect(marginX, barY, pageWidth - marginX * 2, 3);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#475569';
  ctx.font = '14px "Times New Roman", Times, serif';
  ctx.fillText('enterprenexsolutionpvtltd@gmail.com  |  +91-9226860060', pageWidth / 2, barY + 24);
  ctx.fillText(
    'Plot No. 148, Shrinand Plaza, CIDCO Waluj Mahanagar 1, Chhatrapati Sambhajinagar, MH 431136',
    pageWidth / 2,
    barY + 44
  );

  ctx.fillStyle = '#94a3b8';
  ctx.font = '13px "Times New Roman", Times, serif';
  ctx.fillText(`Page ${pageNumber} of 2`, pageWidth / 2, barY + 68);
  ctx.textAlign = 'left';
}

function formatJoiningDate(raw?: string | null): string {
  if (!raw) {
    const today = new Date();
    return `${String(today.getDate()).padStart(2, '0')}${today.toLocaleString('en-US', { month: 'short' })}${today.getFullYear()}`;
  }
  if (/^\d{1,2}[A-Za-z]{3}\d{4}$/.test(raw.trim())) {
    return raw.trim();
  }
  const parsed = new Date(raw);
  if (!isNaN(parsed.getTime())) {
    return `${String(parsed.getDate()).padStart(2, '0')}${parsed.toLocaleString('en-US', { month: 'short' })}${parsed.getFullYear()}`;
  }
  return raw;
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
  ctx.font = '16px "Times New Roman", Times, serif';
  for (const item of bullets) {
    ctx.fillText('•', marginX + 8, y);
    const lines = wrapCanvasText(ctx, item, contentWidth - 28);
    for (const ln of lines) {
      ctx.fillText(ln, marginX + 26, y);
      y += 22;
    }
    y += 6;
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

/**
 * Packages JPEG canvas snapshots into a valid multi-page A4 PDF 1.4 Blob without external libraries.
 */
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

  // Object numbering:
  // 1: Catalog, 2: Pages
  // Per page i (0-based):
  //   pageObj = 3 + i*3
  //   imgObj  = 4 + i*3
  //   contObj = 5 + i*3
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

function resolveOfferFields(offer: OfferLetter) {
  const dateObj = new Date(offer.createdAt);
  const formattedDate = isNaN(dateObj.getTime())
    ? new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
    : `${dateObj.getDate()} ${dateObj.toLocaleString('en-US', { month: 'short' })} ${dateObj.getFullYear()}`;

  return {
    formattedDate,
    department: offer.department && offer.department !== 'Engineering' ? offer.department : 'IT',
    reportingTo: offer.reportingManager || 'Managing Director',
    placeOfJoining: offer.placeOfJoining || 'chh sambhajinagar,Maharashtra,india',
    workMode: offer.workMode || 'online',
    durationText: offer.probationPeriod || '3 (Three) Months from the Date of Joining',
    startDate: formatJoiningDate(offer.joiningDate),
    workingHours: offer.workingHours || '4 to 6 hours per day, as assigned by the Reporting Manager',
    workingDays: offer.workingDays || 'Monday - saturday',
    address: offer.candidateAddress || 'Burdwan, West Bengal',
    stipendText: 'This is an unpaid internship. No monetary compensation shall be provided for the duration of the internship.',
    empUpper: (offer.employeeName || 'Candidate').toUpperCase(),
    internId: offer.employeeId || offer.offerLetterNo
  };
}

export async function generateClientOfferLetterPdf(offer: OfferLetter): Promise<Blob> {
  const [logo, signature] = await Promise.all([
    loadImageSafe('/images/enterprenex-logo.png'),
    loadImageSafe('/images/rohit-signature.png')
  ]);

  const pageWidth = 1240;
  const pageHeight = 1754;
  const marginX = 96;
  const contentWidth = pageWidth - marginX * 2;

  const {
    formattedDate,
    department,
    reportingTo,
    placeOfJoining,
    workMode,
    durationText,
    startDate,
    workingHours,
    workingDays,
    address,
    stipendText,
    empUpper,
    internId
  } = resolveOfferFields(offer);

  // ── Render Page 1 ──
  const canvas1 = document.createElement('canvas');
  canvas1.width = pageWidth;
  canvas1.height = pageHeight;
  const ctx1 = canvas1.getContext('2d')!;
  ctx1.fillStyle = '#ffffff';
  ctx1.fillRect(0, 0, pageWidth, pageHeight);

  let y = drawOfferHeader(ctx1, pageWidth, marginX, logo);

  ctx1.fillStyle = '#0f172a';
  ctx1.font = 'bold 17px "Times New Roman", Times, serif';
  ctx1.textAlign = 'right';
  ctx1.fillText(`Date: ${formattedDate}`, pageWidth - marginX, y);
  ctx1.textAlign = 'left';
  y += 28;

  ctx1.fillText('To,', marginX, y);
  y += 22;
  ctx1.fillText(empUpper, marginX, y);
  y += 22;
  ctx1.fillStyle = '#334155';
  ctx1.font = '16px "Times New Roman", Times, serif';
  ctx1.fillText(address, marginX, y);
  y += 38;

  ctx1.fillStyle = '#0f172a';
  ctx1.font = 'bold 21px "Times New Roman", Times, serif';
  ctx1.textAlign = 'center';
  ctx1.fillText('OFFER LETTER FOR INTERNSHIP', pageWidth / 2, y);
  const titleW = ctx1.measureText('OFFER LETTER FOR INTERNSHIP').width;
  ctx1.fillRect((pageWidth - titleW) / 2, y + 4, titleW, 1.5);
  ctx1.textAlign = 'left';
  y += 38;

  ctx1.font = 'bold 17px "Times New Roman", Times, serif';
  ctx1.fillText(`Dear ${empUpper},`, marginX, y);
  y += 28;

  ctx1.fillStyle = '#1f2937';
  ctx1.font = '16.5px "Times New Roman", Times, serif';
  const intro = `We are pleased to offer you the position of ${offer.designation} at Enterprenex Solutions Pvt Ltd. We were impressed with your profile during the selection process and believe you will be a valuable addition to our team. Please find below the terms and conditions of your internship.`;
  for (const ln of wrapCanvasText(ctx1, intro, contentWidth)) {
    ctx1.fillText(ln, marginX, y);
    y += 24;
  }
  y += 16;

  ctx1.fillStyle = '#0f172a';
  ctx1.font = 'bold 18px "Times New Roman", Times, serif';
  ctx1.fillText('INTERNSHIP DETAILS', marginX, y);
  y += 6;
  ctx1.fillRect(marginX, y, contentWidth, 1.5);
  y += 26;

  const details: Array<[string, string]> = [
    ['Intern Name:', empUpper],
    ['Intern ID:', internId],
    ['Position / Role:', offer.designation],
    ['Department:', department],
    ['Reporting To:', reportingTo],
    ['Place of Joining:', placeOfJoining],
    ['Work Mode:', workMode],
    ['Duration:', durationText],
    ['Start Date:', startDate],
    ['Working Hours:', workingHours],
    ['Working Days:', workingDays],
    ['Stipend:', stipendText]
  ];

  const labelColW = 285;
  for (const [lbl, val] of details) {
    ctx1.fillStyle = '#0f172a';
    ctx1.font = 'bold 16.5px "Times New Roman", Times, serif';
    ctx1.fillText(lbl, marginX, y);

    ctx1.fillStyle = '#1f2937';
    ctx1.font = lbl === 'Intern Name:' ? 'bold 16.5px "Times New Roman", Times, serif' : '16.5px "Times New Roman", Times, serif';
    const valLines = wrapCanvasText(ctx1, val, contentWidth - labelColW);
    for (const ln of valLines) {
      ctx1.fillText(ln, marginX + labelColW, y);
      y += 24;
    }
    y += 4;
  }

  y += 16;
  ctx1.fillStyle = '#0f172a';
  ctx1.font = 'bold 18px "Times New Roman", Times, serif';
  ctx1.fillText('TERMS & GENERAL POLICIES', marginX, y);
  y += 6;
  ctx1.fillRect(marginX, y, contentWidth, 1.5);
  y += 26;

  drawBulletList(
    ctx1,
    [
      `This internship is for a fixed period of ${durationText} from the date of joining and may be extended or converted into a full-time offer at the sole discretion of the Company, based on performance.`,
      'The intern is expected to maintain regular attendance and complete assigned tasks within the given deadlines with due diligence and professionalism.',
      'The intern shall report to their designated Reporting Manager / Department Lead and follow the task and reporting structure communicated to them.',
      'All work, content, code, designs, strategies, documents, and materials created during the internship shall remain the exclusive property of Enterprenex Solutions Pvt Ltd.'
    ],
    y,
    marginX,
    contentWidth
  );

  drawOfferFooter(ctx1, pageWidth, pageHeight, marginX, 1);

  // ── Render Page 2 ──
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
      "The intern shall maintain strict confidentiality regarding the Company's business information, client data, social media credentials, internal tools, and processes, both during and after the internship period.",
      'The intern shall not engage in any activity that conflicts with the interests of the Company, including but not limited to sharing confidential information with third parties.',
      "The intern is expected to adhere to the Company's code of conduct, maintain professional behavior, and respect fellow team members at all times.",
      'This internship does not guarantee any full-time employment offer upon completion, unless communicated separately in writing by the Company.',
      "Either party (the Company or the Intern) may terminate this internship by providing 10 (ten) days' written notice to the other party.",
      'In case of unsatisfactory performance, misconduct, or breach of any terms mentioned herein, the Company reserves the right to terminate the internship without prior notice.'
    ],
    y2,
    marginX,
    contentWidth
  );

  y2 += 16;
  ctx2.fillStyle = '#0f172a';
  ctx2.font = 'bold 18px "Times New Roman", Times, serif';
  ctx2.fillText('ON SUCCESSFUL COMPLETION', marginX, y2);
  y2 += 6;
  ctx2.fillRect(marginX, y2, contentWidth, 1.5);
  y2 += 26;

  ctx2.fillStyle = '#1f2937';
  ctx2.font = '16.5px "Times New Roman", Times, serif';
  for (const ln of wrapCanvasText(
    ctx2,
    `Upon successful completion of the ${durationText ? 'internship' : 'probation'} period and satisfactory performance, the intern shall be provided with a Letter of Recommendation and an Experience/Completion Certificate from Enterprenex Solutions Pvt Ltd.`,
    contentWidth
  )) {
    ctx2.fillText(ln, marginX, y2);
    y2 += 24;
  }

  y2 += 18;
  ctx2.fillStyle = '#0f172a';
  ctx2.font = 'bold 18px "Times New Roman", Times, serif';
  ctx2.fillText('ACCEPTANCE', marginX, y2);
  const accW = ctx2.measureText('ACCEPTANCE').width;
  ctx2.fillRect(marginX, y2 + 4, accW, 1.5);
  y2 += 28;

  ctx2.fillStyle = '#1f2937';
  ctx2.font = '16.5px "Times New Roman", Times, serif';
  for (const ln of wrapCanvasText(
    ctx2,
    'Please sign and return a copy of this letter as a token of your acceptance of the above terms and conditions of the internship offer.',
    contentWidth
  )) {
    ctx2.fillText(ln, marginX, y2);
    y2 += 24;
  }
  y2 += 8;
  ctx2.fillText('We look forward to having you on board and wish you a great learning experience at Enterprenex Solutions Pvt Ltd.', marginX, y2);
  y2 += 42;

  ctx2.fillStyle = '#0f172a';
  ctx2.font = 'bold 17px "Times New Roman", Times, serif';
  ctx2.fillText('For Enterprenex Solutions Pvt Ltd,', marginX, y2);
  y2 += 14;

  if (signature) {
    const aspect = signature.naturalWidth && signature.naturalHeight ? signature.naturalWidth / signature.naturalHeight : 2.5;
    const sigH = 68;
    ctx2.drawImage(signature, marginX, y2, sigH * aspect, sigH);
    y2 += sigH + 14;
  } else {
    y2 += 44;
  }

  ctx2.fillStyle = '#0f172a';
  ctx2.font = 'bold 18px "Times New Roman", Times, serif';
  ctx2.fillText('Managing Director', marginX, y2);
  y2 += 22;
  ctx2.fillStyle = '#334155';
  ctx2.font = 'bold 16px "Times New Roman", Times, serif';
  ctx2.fillText('Operations Officer', marginX, y2);
  y2 += 20;
  ctx2.fillStyle = '#475569';
  ctx2.font = '15.5px "Times New Roman", Times, serif';
  ctx2.fillText('HR Team, Enterprenex Solutions Pvt Ltd', marginX, y2);
  y2 += 42;

  ctx2.fillStyle = '#0f172a';
  ctx2.font = 'bold 17px "Times New Roman", Times, serif';
  ctx2.fillText('Acceptance by Intern', marginX, y2);
  y2 += 34;

  ctx2.font = '16.5px "Times New Roman", Times, serif';
  ctx2.fillText('Signature: ______________________________', marginX, y2);
  y2 += 38;
  ctx2.fillText('Name: ___________________________________', marginX, y2);
  y2 += 38;
  ctx2.fillText('Date: ___________________________________', marginX, y2);

  drawOfferFooter(ctx2, pageWidth, pageHeight, marginX, 2);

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
  const headerHtml = `
    <div class="header">
      <img src="/images/enterprenex-logo.png" alt="Enterprenex Logo" class="logo" />
      <div class="co">ENTERPRENEX SOLUTIONS PVT LTD</div>
      <div class="web">www.enterprenexsolution.com</div>
      <div class="gold"></div>
    </div>`;
  const footerHtml = (pg: number) => `
    <div class="footer">
      <div class="gold-sm"></div>
      <div>enterprenexsolutionpvtltd@gmail.com &nbsp;|&nbsp; +91-9226860060</div>
      <div>Plot No. 148, Shrinand Plaza, CIDCO Waluj Mahanagar 1, Chhatrapati Sambhajinagar, MH 431136</div>
      <div class="pg">Page ${pg} of 2</div>
    </div>`;

  const html = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <title>Offer Letter - ${offer.offerLetterNo}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm 16mm; }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: 'Times New Roman', Times, serif; color: #1a1a1a; background: #fff; font-size: 9.5pt; line-height: 1.42; }
    .page { min-height: 266mm; display: flex; flex-direction: column; justify-content: space-between; page-break-after: always; }
    .page:last-child { page-break-after: auto; }
    .header { text-align: center; margin-bottom: 10px; }
    .logo { width: 64px; height: 64px; object-fit: contain; display: block; margin: 0 auto 5px; }
    .co { font-size: 14pt; font-weight: 800; letter-spacing: 0.7px; color: #0f172a; }
    .web { font-size: 8.5pt; font-style: italic; color: #475569; margin-bottom: 6px; }
    .gold { height: 2.5px; background: #c28b38; width: 100%; }
    .gold-sm { height: 2px; background: #c28b38; width: 100%; margin-bottom: 5px; }
    .date { text-align: right; font-weight: 700; margin: 8px 0 10px; }
    .to { margin-bottom: 12px; }
    .title { text-align: center; font-size: 11.5pt; font-weight: 800; text-decoration: underline; margin: 8px 0 12px; }
    .salute { font-weight: 700; margin-bottom: 8px; }
    p { text-align: justify; margin-bottom: 10px; }
    .sec { font-weight: 800; font-size: 10pt; border-bottom: 1px solid #0f172a; padding-bottom: 2px; margin: 10px 0 7px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 10px; font-size: 9pt; }
    td { padding: 2px 0; vertical-align: top; }
    td.lbl { font-weight: 700; width: 29%; color: #0f172a; }
    ul { padding-left: 18px; margin-bottom: 10px; }
    li { margin-bottom: 4px; text-align: justify; }
    .sig { margin: 14px 0 18px; }
    .sig img { height: 42px; object-fit: contain; margin: 4px 0; display: block; }
    .acc-line { line-height: 1.9; }
    .footer { text-align: center; font-size: 8pt; color: #475569; margin-top: 10px; }
    .pg { font-size: 7.5pt; color: #94a3b8; margin-top: 3px; }
  </style>
</head>
<body>
  <div class="page">
    <div>
      ${headerHtml}
      <div class="date">Date: ${f.formattedDate}</div>
      <div class="to"><strong>To,</strong><br/><strong>${f.empUpper}</strong><br/>${f.address}</div>
      <div class="title">OFFER LETTER FOR INTERNSHIP</div>
      <div class="salute">Dear ${f.empUpper},</div>
      <p>We are pleased to offer you the position of <strong>${offer.designation}</strong> at Enterprenex Solutions Pvt Ltd. We were impressed with your profile during the selection process and believe you will be a valuable addition to our team. Please find below the terms and conditions of your internship.</p>
      <div class="sec">INTERNSHIP DETAILS</div>
      <table>
        <tr><td class="lbl">Intern Name:</td><td><strong>${f.empUpper}</strong></td></tr>
        <tr><td class="lbl">Intern ID:</td><td>${f.internId}</td></tr>
        <tr><td class="lbl">Position / Role:</td><td>${offer.designation}</td></tr>
        <tr><td class="lbl">Department:</td><td>${f.department}</td></tr>
        <tr><td class="lbl">Reporting To:</td><td>${f.reportingTo}</td></tr>
        <tr><td class="lbl">Place of Joining:</td><td>${f.placeOfJoining}</td></tr>
        <tr><td class="lbl">Work Mode:</td><td>${f.workMode}</td></tr>
        <tr><td class="lbl">Duration:</td><td>${f.durationText}</td></tr>
        <tr><td class="lbl">Start Date:</td><td>${f.startDate}</td></tr>
        <tr><td class="lbl">Working Hours:</td><td>${f.workingHours}</td></tr>
        <tr><td class="lbl">Working Days:</td><td>${f.workingDays}</td></tr>
        <tr><td class="lbl">Stipend:</td><td>${f.stipendText}</td></tr>
      </table>
      <div class="sec">TERMS &amp; GENERAL POLICIES</div>
      <ul>
        <li>This internship is for a fixed period of ${f.durationText} from the date of joining and may be extended or converted into a full-time offer at the sole discretion of the Company, based on performance.</li>
        <li>The intern is expected to maintain regular attendance and complete assigned tasks within the given deadlines with due diligence and professionalism.</li>
        <li>The intern shall report to their designated Reporting Manager / Department Lead and follow the task and reporting structure communicated to them.</li>
        <li>All work, content, code, designs, strategies, documents, and materials created during the internship shall remain the exclusive property of Enterprenex Solutions Pvt Ltd.</li>
      </ul>
    </div>
    ${footerHtml(1)}
  </div>
  <div class="page">
    <div>
      ${headerHtml}
      <ul>
        <li>The intern shall maintain strict confidentiality regarding the Company's business information, client data, social media credentials, internal tools, and processes, both during and after the internship period.</li>
        <li>The intern shall not engage in any activity that conflicts with the interests of the Company, including but not limited to sharing confidential information with third parties.</li>
        <li>The intern is expected to adhere to the Company's code of conduct, maintain professional behavior, and respect fellow team members at all times.</li>
        <li>This internship does not guarantee any full-time employment offer upon completion, unless communicated separately in writing by the Company.</li>
        <li>Either party (the Company or the Intern) may terminate this internship by providing 10 (ten) days' written notice to the other party.</li>
        <li>In case of unsatisfactory performance, misconduct, or breach of any terms mentioned herein, the Company reserves the right to terminate the internship without prior notice.</li>
      </ul>
      <div class="sec">ON SUCCESSFUL COMPLETION</div>
      <p>Upon successful completion of the internship period and satisfactory performance, the intern shall be provided with a Letter of Recommendation and an Experience/Completion Certificate from Enterprenex Solutions Pvt Ltd.</p>
      <div class="sec" style="border-bottom:none; text-decoration:underline;">ACCEPTANCE</div>
      <p>Please sign and return a copy of this letter as a token of your acceptance of the above terms and conditions of the internship offer.</p>
      <p>We look forward to having you on board and wish you a great learning experience at Enterprenex Solutions Pvt Ltd.</p>
      <div class="sig">
        <strong>For Enterprenex Solutions Pvt Ltd,</strong>
        <img src="/images/rohit-signature.png" alt="Signature" />
        <strong>Managing Director</strong><br/>
        <span>Operations Officer</span><br/>
        <span style="color:#475569;">HR Team, Enterprenex Solutions Pvt Ltd</span>
      </div>
      <div style="font-weight:700; margin-bottom:4px;">Acceptance by Intern</div>
      <div class="acc-line">
        Signature: ______________________________<br/>
        Name: ______________________________<br/>
        Date: ______________________________
      </div>
    </div>
    ${footerHtml(2)}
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
