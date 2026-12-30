"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.generateRelievingLetterPdf = exports.generatePayslipPdf = exports.generateOfferLetterPdf = void 0;
const puppeteer_1 = __importDefault(require("puppeteer"));
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
// Helper: load circular Enterprenex logo as base64
function getLogoBase64() {
    try {
        const possiblePaths = [
            path_1.default.resolve(__dirname, '../../../frontend/public/images/logo.png'),
            path_1.default.resolve(__dirname, '../../../../frontend/public/images/logo.png'),
            path_1.default.resolve(process.cwd(), 'frontend/public/images/logo.png'),
            path_1.default.resolve(process.cwd(), '../frontend/public/images/logo.png'),
            path_1.default.resolve(__dirname, '../../../frontend/public/images/enterprenex-logo.png'),
            path_1.default.resolve(__dirname, '../../../../frontend/public/images/enterprenex-logo.png'),
            path_1.default.resolve(process.cwd(), 'frontend/public/images/enterprenex-logo.png'),
            path_1.default.resolve(process.cwd(), '../frontend/public/images/enterprenex-logo.png')
        ];
        for (const p of possiblePaths) {
            if (fs_1.default.existsSync(p)) {
                return fs_1.default.readFileSync(p).toString('base64');
            }
        }
    }
    catch (err) {
        console.warn('Could not read logo image file:', err);
    }
    return '';
}
function getSignatureBase64() {
    try {
        const possiblePaths = [
            path_1.default.resolve(__dirname, '../../../frontend/public/images/rohit-signature.png'),
            path_1.default.resolve(__dirname, '../../../../frontend/public/images/rohit-signature.png'),
            path_1.default.resolve(process.cwd(), 'frontend/public/images/rohit-signature.png'),
            path_1.default.resolve(process.cwd(), '../frontend/public/images/rohit-signature.png')
        ];
        for (const p of possiblePaths) {
            if (fs_1.default.existsSync(p)) {
                return fs_1.default.readFileSync(p).toString('base64');
            }
        }
    }
    catch (err) {
        console.warn('Could not read signature image file:', err);
    }
    return '';
}
/**
 * Resolves an available Chrome/Chromium executable before falling back to Puppeteer's managed binary.
 */
async function launchPdfBrowser() {
    const candidates = [
        process.env.PUPPETEER_EXECUTABLE_PATH,
        process.env.CHROME_BIN,
        process.env.CHROME_PATH,
        '/usr/bin/google-chrome',
        '/usr/bin/chromium',
        '/usr/bin/chromium-browser',
        'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
        'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe'
    ].filter((p) => Boolean(p && p.trim()));
    const executablePath = candidates.find((p) => fs_1.default.existsSync(p));
    return puppeteer_1.default.launch({
        headless: true,
        ...(executablePath ? { executablePath } : {}),
        args: [
            '--no-sandbox',
            '--disable-setuid-sandbox',
            '--disable-dev-shm-usage',
            '--disable-gpu',
            '--no-first-run',
            '--disable-extensions'
        ]
    });
}
function escapePdfText(input) {
    return String(input || '')
        .replace(/[^\x20-\x7E]/g, ' ')
        .replace(/\\/g, '\\\\')
        .replace(/\(/g, '\\(')
        .replace(/\)/g, '\\)');
}
function wrapTextLines(text, maxChars) {
    const words = String(text || '').trim().split(/\s+/);
    const lines = [];
    let current = '';
    for (const w of words) {
        if (!current) {
            current = w;
        }
        else if (current.length + 1 + w.length <= maxChars) {
            current += ' ' + w;
        }
        else {
            lines.push(current);
            current = w;
        }
    }
    if (current)
        lines.push(current);
    return lines.length > 0 ? lines : [''];
}
function renderSinglePagePdf(specs, footerText) {
    const cmds = [];
    let y = 790;
    const leftMargin = 52;
    const pageWidth = 595;
    for (const spec of specs) {
        const size = spec.size ?? 10.5;
        const font = spec.bold ? '/F2' : '/F1';
        const color = spec.colorRgb ?? '0.10 0.12 0.16';
        if (spec.text) {
            const approxWidth = spec.text.length * size * 0.48;
            let x = leftMargin;
            if (spec.align === 'center')
                x = Math.max(leftMargin, (pageWidth - approxWidth) / 2);
            else if (spec.align === 'right')
                x = Math.max(leftMargin, pageWidth - leftMargin - approxWidth);
            cmds.push(`BT ${font} ${size} Tf ${color} rg 1 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)} Tm (${escapePdfText(spec.text)}) Tj ET`);
        }
        y -= spec.gapAfter ?? 14;
    }
    cmds.push('0.14 0.41 0.75 RG 1.5 w 52 68 m 543 68 l S');
    cmds.push('BT /F1 8 Tf 0.28 0.33 0.41 rg 1 0 0 1 135 55 Tm (enterprenexsolutionpvtltd@gmail.com | +91-9226860060) Tj ET');
    cmds.push('BT /F1 8 Tf 0.28 0.33 0.41 rg 1 0 0 1 85 43 Tm (Plot No. 148, Shrinand Plaza, CIDCO Waluj Mahanagar 1, Chhatrapati Sambhajinagar, MH 431136) Tj ET');
    cmds.push(`BT /F1 8 Tf 0.45 0.50 0.58 rg 1 0 0 1 52 28 Tm (${escapePdfText(footerText)}) Tj ET`);
    const stream = cmds.join('\n');
    const objects = [
        '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
        '2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj',
        '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >> endobj',
        '4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
        '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj',
        `6 0 obj << /Length ${Buffer.byteLength(stream, 'utf8')} >> stream\n${stream}\nendstream endobj`
    ];
    let pdf = '%PDF-1.4\n';
    const offsets = [0];
    for (const obj of objects) {
        offsets.push(Buffer.byteLength(pdf, 'utf8'));
        pdf += obj + '\n';
    }
    const xrefPos = Buffer.byteLength(pdf, 'utf8');
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
        pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
    return Buffer.from(pdf, 'utf8');
}
function resolveBackendOfferFields(offer) {
    const empType = (offer.employmentType || '').toLowerCase();
    const desig = (offer.designation || '').toLowerCase();
    const isInternship = !empType || empType.includes('intern') || desig.includes('intern');
    const dObj = new Date(offer.createdAt);
    const safeDate = isNaN(dObj.getTime()) ? new Date() : dObj;
    const formattedDate = `${String(safeDate.getDate()).padStart(2, '0')}-${String(safeDate.getMonth() + 1).padStart(2, '0')}-${safeDate.getFullYear()}`;
    const rawDept = offer.department && offer.department !== 'Engineering' ? offer.department : 'IT';
    const department = rawDept.toLowerCase().includes('department') ? rawDept : `${rawDept} Department`;
    const rawAddr = offer.candidateAddress || 'Chhatrapati Sambhajinagar, Maharashtra, India';
    const addrParts = rawAddr.split(',').map((s) => s.trim()).filter(Boolean);
    const addressLines = addrParts.length >= 3
        ? [`${addrParts[0]},`, `${addrParts.slice(1).join(', ')}.`.replace(/\.\.$/, '.')]
        : [rawAddr];
    const formatStart = (raw) => {
        if (!raw) {
            const t = new Date();
            return `${String(t.getDate()).padStart(2, '0')}-${t.toLocaleString('en-US', { month: 'short' })}-${t.getFullYear()}`;
        }
        const trimmed = raw.trim();
        if (/^\d{1,2}-[A-Za-z]{3}-\d{4}$/.test(trimmed))
            return trimmed;
        if (/^\d{1,2}[A-Za-z]{3}\d{4}$/.test(trimmed))
            return trimmed.replace(/^(\d{1,2})([A-Za-z]{3})(\d{4})$/, '$1-$2-$3');
        const parsed = new Date(trimmed);
        if (!isNaN(parsed.getTime())) {
            return `${String(parsed.getDate()).padStart(2, '0')}-${parsed.toLocaleString('en-US', { month: 'short' })}-${parsed.getFullYear()}`;
        }
        return trimmed;
    };
    const stipendText = offer.salaryMonthly && offer.salaryMonthly > 0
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
        formattedDate,
        candidateName: offer.employeeName || 'Candidate',
        addressLines,
        candidateEmail: offer.employeeEmail || '',
        candidatePhone: offer.candidatePhone || '',
        department,
        durationText,
        durationClause,
        reportingTo: offer.reportingManager || 'Managing Director',
        placeOfJoining: offer.placeOfJoining || 'Waluj, Chh. Sambhajinagar',
        workMode: offer.workMode || 'Online mode',
        workingHours: offer.workingHours || '4 to 6 hours per day, as assigned by the Reporting Manager',
        workingDays: offer.workingDays || 'Mon-Sat',
        startDate: formatStart(offer.joiningDate),
        stipendText,
        internId: offer.employeeId || offer.offerLetterNo,
        signatoryName: offer.signatoryName || 'Managing Director',
        signatoryRole: offer.signatoryRole ? `${offer.signatoryRole.replace(/,+$/, '')},` : 'HR Manager,',
        signatoryCompany: 'Enterprenex Solutions Pvt Ltd'
    };
}
function getBackendCompanySealSvg(sizePx = 86) {
    return `<svg width="${sizePx}" height="${sizePx}" viewBox="0 0 140 140" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <path id="enxSealTopPdf" d="M 22,70 A 48,48 0 1,1 118,70" />
      <path id="enxSealBotPdf" d="M 16,70 A 54,54 0 0,0 124,70" />
    </defs>
    <circle cx="70" cy="70" r="64" fill="none" stroke="#1e3a6d" stroke-width="2.2" />
    <circle cx="70" cy="70" r="60" fill="none" stroke="#1e3a6d" stroke-width="0.9" />
    <circle cx="70" cy="70" r="35" fill="none" stroke="#1e3a6d" stroke-width="1.3" />
    <text fill="#1e3a6d" font-size="6.4" font-weight="700" font-family="Arial, sans-serif" letter-spacing="0.3">
      <textPath href="#enxSealTopPdf" startOffset="50%" text-anchor="middle">ENTERPRENEX SOLUTIONS PVT LTD</textPath>
    </text>
    <text fill="#1e3a6d" font-size="6.6" font-weight="700" font-family="Arial, sans-serif" letter-spacing="0.6">
      <textPath href="#enxSealBotPdf" startOffset="50%" text-anchor="middle">CHH. SAMBHAJINAGAR</textPath>
    </text>
    <text x="70" y="67" text-anchor="middle" fill="#1e3a6d" font-size="10.5" font-weight="700" font-family="Arial, sans-serif">Authorised</text>
    <text x="70" y="80" text-anchor="middle" fill="#1e3a6d" font-size="10.5" font-weight="700" font-family="Arial, sans-serif">Signatory</text>
  </svg>`;
}
/**
 * Pure-Node fallback PDF 1.4 builder used when Chromium/Puppeteer is unavailable in constrained cloud containers.
 */
function buildFallbackOfferLetterPdf(offer) {
    const f = resolveBackendOfferFields(offer);
    const roleWord = f.isInternship ? 'internship' : 'employment';
    const personWord = f.isInternship ? 'intern' : 'employee';
    const headerLines = [
        { text: 'ENTERPRENEX SOLUTIONS PVT LTD', size: 16, bold: true, align: 'center', colorRgb: '0.11 0.21 0.36', gapAfter: 16 },
        { text: 'www.enterprenexsolution.com', size: 9, align: 'center', colorRgb: '0.28 0.33 0.41', gapAfter: 18 }
    ];
    const page1Lines = [
        ...headerLines,
        { text: `Ref No.: ${f.refNo}                                                        Date: ${f.formattedDate}`, size: 10, bold: true, colorRgb: '0.11 0.21 0.36', gapAfter: 18 },
        { text: f.isInternship ? 'OFFER LETTER FOR INTERNSHIP' : 'OFFER LETTER FOR EMPLOYMENT', size: 12, bold: true, align: 'center', colorRgb: '0.11 0.21 0.36', gapAfter: 18 },
        { text: 'To,', size: 10, bold: true, gapAfter: 13 },
        { text: `${f.candidateName},`, size: 10, bold: true, gapAfter: 13 },
        ...f.addressLines.map((ln) => ({ text: ln, size: 10, bold: true, gapAfter: 13 })),
        ...(f.candidateEmail ? [{ text: f.candidateEmail, size: 10, bold: true, colorRgb: '0.11 0.31 0.85', gapAfter: 13 }] : []),
        ...(f.candidatePhone ? [{ text: f.candidatePhone, size: 10, bold: true, gapAfter: 16 }] : []),
        { text: `Dear ${f.candidateName},`, size: 10.5, bold: true, colorRgb: '0.11 0.21 0.36', gapAfter: 14 },
        ...wrapTextLines(`We are pleased to offer you the position of ${offer.designation} at Enterprenex Solutions Pvt Ltd. We were impressed with your profile during the selection process and believe you will be a valuable addition to our team. Please find below the terms and conditions of your ${roleWord}.`, 92).map((l) => ({ text: l, size: 9.5, gapAfter: 13 })),
        { text: '', gapAfter: 6 },
        { text: f.isInternship ? 'INTERNSHIP DETAILS' : 'EMPLOYMENT DETAILS', size: 11, bold: true, colorRgb: '0.11 0.21 0.36', gapAfter: 15 },
        { text: `${f.isInternship ? 'Intern Name:' : 'Candidate Name:'} ${f.candidateName}`, size: 9.5, gapAfter: 13 },
        { text: `${f.isInternship ? 'Intern id:' : 'Employee ID:'} ${f.internId}`, size: 9.5, gapAfter: 13 },
        { text: `Position / Role: ${offer.designation}`, size: 9.5, gapAfter: 13 },
        { text: `Department: ${f.department}`, size: 9.5, gapAfter: 13 },
        { text: `Reporting To: ${f.reportingTo}`, size: 9.5, gapAfter: 13 },
        { text: `Place of Joining: ${f.placeOfJoining}`, size: 9.5, gapAfter: 13 },
        { text: `Work Mode: ${f.workMode}`, size: 9.5, gapAfter: 13 },
        { text: `${f.isInternship ? 'Duration:' : 'Probation Period:'} ${f.durationText}`, size: 9.5, gapAfter: 13 },
        { text: `Start Date: ${f.startDate}`, size: 9.5, gapAfter: 13 },
        { text: `Working Hours: ${f.workingHours}`, size: 9.5, gapAfter: 13 },
        { text: `Working Days: ${f.workingDays}`, size: 9.5, gapAfter: 13 },
        ...wrapTextLines(`${f.isInternship ? 'Stipend:' : 'Compensation:'} ${f.stipendText}`, 92).map((l) => ({ text: l, size: 9.5, gapAfter: 13 })),
        { text: '', gapAfter: 6 },
        { text: 'TERMS & GENERAL POLICIES', size: 11, bold: true, colorRgb: '0.11 0.21 0.36', gapAfter: 14 },
        ...wrapTextLines(`* This ${roleWord} is for a fixed period of ${f.durationClause} and may be extended or converted into a full-time offer at the sole discretion of the Company, based on performance.`, 92).map((l) => ({ text: l, size: 9, gapAfter: 12 })),
        ...wrapTextLines(`* The ${personWord} is expected to maintain regular attendance and complete assigned tasks within the given deadlines with due diligence and professionalism.`, 92).map((l) => ({ text: l, size: 9, gapAfter: 12 })),
        ...wrapTextLines(`* The ${personWord} shall report to their designated Reporting Manager / Department Lead and follow the task and reporting structure communicated to them.`, 92).map((l) => ({ text: l, size: 9, gapAfter: 12 })),
        ...wrapTextLines(`* All work, content, code, designs, strategies, documents, and materials created during the ${roleWord} shall remain the exclusive property of Enterprenex Solutions Pvt Ltd.`, 92).map((l) => ({ text: l, size: 9, gapAfter: 12 }))
    ];
    const page2Lines = [
        ...headerLines,
        ...wrapTextLines(`* The ${personWord} shall maintain strict confidentiality regarding the Company business information, client data, social media credentials, internal tools, and processes during and after the ${roleWord} period.`, 92).map((l) => ({ text: l, size: 9.5, gapAfter: 13 })),
        ...wrapTextLines(`* The ${personWord} shall not engage in any activity that conflicts with the interests of the Company or share confidential information with third parties.`, 92).map((l) => ({ text: l, size: 9.5, gapAfter: 13 })),
        ...wrapTextLines(`* The ${personWord} is expected to adhere to the Company code of conduct, maintain professional behavior, and respect fellow team members at all times.`, 92).map((l) => ({ text: l, size: 9.5, gapAfter: 13 })),
        ...wrapTextLines(`* This ${roleWord} does not guarantee any full-time employment offer upon completion, unless communicated separately in writing by the Company.`, 92).map((l) => ({ text: l, size: 9.5, gapAfter: 13 })),
        ...wrapTextLines(`* Either party (the Company or the ${f.isInternship ? 'Intern' : 'Employee'}) may terminate this ${roleWord} by providing 10 (ten) days written notice to the other party.`, 92).map((l) => ({ text: l, size: 9.5, gapAfter: 13 })),
        ...wrapTextLines(`* In case of unsatisfactory performance, misconduct, or breach of any terms mentioned herein, the Company reserves the right to terminate the ${roleWord} without prior notice.`, 92).map((l) => ({ text: l, size: 9.5, gapAfter: 13 })),
        { text: '', gapAfter: 8 },
        { text: 'ON SUCCESSFUL COMPLETION', size: 11, bold: true, colorRgb: '0.11 0.21 0.36', gapAfter: 14 },
        ...wrapTextLines(`Upon successful completion of the ${f.isInternship ? 'internship' : 'probation'} period and satisfactory performance, the ${personWord} shall be provided with a Letter of Recommendation and an Experience/Completion Certificate from Enterprenex Solutions Pvt Ltd.`, 92).map((l) => ({ text: l, size: 9.5, gapAfter: 13 })),
        { text: '', gapAfter: 8 },
        { text: 'ACCEPTANCE', size: 11, bold: true, colorRgb: '0.11 0.21 0.36', gapAfter: 14 },
        ...wrapTextLines(`Please sign and return a copy of this letter as a token of your acceptance of the above terms and conditions of the ${roleWord} offer.`, 92).map((l) => ({ text: l, size: 9.5, gapAfter: 16 })),
        { text: 'For Enterprenex Solutions Pvt Ltd,', size: 10, bold: true, colorRgb: '0.11 0.21 0.36', gapAfter: 24 },
        { text: f.signatoryName, size: 10.5, bold: true, colorRgb: '0.11 0.21 0.36', gapAfter: 13 },
        { text: f.signatoryRole, size: 9.5, gapAfter: 13 },
        { text: f.signatoryCompany, size: 9.5, gapAfter: 24 },
        { text: f.isInternship ? 'Acceptance by Intern' : 'Acceptance by Candidate', size: 10, bold: true, colorRgb: '0.11 0.21 0.36', gapAfter: 16 },
        { text: 'Signature: _________________________', size: 9.5, gapAfter: 16 },
        { text: 'Name:      _________________________', size: 9.5, gapAfter: 16 },
        { text: 'Date:      _________________________', size: 9.5, gapAfter: 16 }
    ];
    const renderPageStream = (specs, pageNum) => {
        const cmds = [];
        let y = 790;
        const leftMargin = 52;
        const pageWidth = 595;
        for (const spec of specs) {
            const size = spec.size ?? 10;
            const font = spec.bold ? '/F2' : '/F1';
            const color = spec.colorRgb ?? '0.10 0.12 0.16';
            if (spec.text) {
                const approxWidth = spec.text.length * size * 0.48;
                let x = leftMargin;
                if (spec.align === 'center')
                    x = Math.max(leftMargin, (pageWidth - approxWidth) / 2);
                else if (spec.align === 'right')
                    x = Math.max(leftMargin, pageWidth - leftMargin - approxWidth);
                cmds.push(`BT ${font} ${size} Tf ${color} rg 1 0 0 1 ${x.toFixed(1)} ${y.toFixed(1)} Tm (${escapePdfText(spec.text)}) Tj ET`);
            }
            y -= spec.gapAfter ?? 14;
        }
        // Gold footer bar and corporate footer
        cmds.push('0.76 0.55 0.22 RG 1.5 w 52 68 m 543 68 l S');
        cmds.push('BT /F1 8 Tf 0.28 0.33 0.41 rg 1 0 0 1 135 55 Tm (enterprenexsolutionpvtltd@gmail.com | +91-9226860060) Tj ET');
        cmds.push('BT /F1 8 Tf 0.28 0.33 0.41 rg 1 0 0 1 85 43 Tm (Plot No. 148, Shrinand Plaza, CIDCO Waluj Mahanagar 1, Chhatrapati Sambhajinagar, MH 431136) Tj ET');
        cmds.push(`BT /F1 8 Tf 0.45 0.50 0.58 rg 1 0 0 1 272 28 Tm (Page ${pageNum} of 2) Tj ET`);
        return cmds.join('\n');
    };
    const stream1 = renderPageStream(page1Lines, 1);
    const stream2 = renderPageStream(page2Lines, 2);
    const objects = [
        '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
        '2 0 obj << /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >> endobj',
        '3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 7 0 R >> endobj',
        '4 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> /Contents 8 0 R >> endobj',
        '5 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj',
        '6 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >> endobj',
        `7 0 obj << /Length ${Buffer.byteLength(stream1, 'utf8')} >> stream\n${stream1}\nendstream endobj`,
        `8 0 obj << /Length ${Buffer.byteLength(stream2, 'utf8')} >> stream\n${stream2}\nendstream endobj`
    ];
    let pdf = '%PDF-1.4\n';
    const offsets = [0];
    for (const obj of objects) {
        offsets.push(Buffer.byteLength(pdf, 'utf8'));
        pdf += obj + '\n';
    }
    const xrefPos = Buffer.byteLength(pdf, 'utf8');
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    for (let i = 1; i <= objects.length; i++) {
        pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
    }
    pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
    return Buffer.from(pdf, 'utf8');
}
const generateOfferLetterPdf = async (offer) => {
    let browser = null;
    try {
        browser = await launchPdfBrowser();
    }
    catch (launchErr) {
        console.warn('[PDF] Puppeteer browser unavailable, using pure-Node fallback PDF:', launchErr?.message || launchErr);
        return buildFallbackOfferLetterPdf(offer);
    }
    try {
        const page = await browser.newPage();
        const logoBase64 = getLogoBase64();
        const sigBase64 = getSignatureBase64();
        const f = resolveBackendOfferFields(offer);
        const roleWord = f.isInternship ? 'internship' : 'employment';
        const personWord = f.isInternship ? 'intern' : 'employee';
        const htmlContent = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Offer Letter - ${f.refNo}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 10mm 16mm;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }

    body {
      font-family: 'Calibri', 'Carlito', Arial, sans-serif;
      color: #111111;
      background: #ffffff;
      font-size: 11pt;
      line-height: 1.42;
      -webkit-font-smoothing: antialiased;
    }

    .page {
      width: 100%;
      height: 274mm;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
      overflow: hidden;
      page-break-after: always;
      break-after: page;
    }

    .page:last-child {
      page-break-after: auto;
      break-after: auto;
    }

    /* ── HEADER ── */
    .header {
      text-align: center;
      margin-bottom: 6px;
    }

    .logo-img {
      width: 58px;
      height: 58px;
      margin: 0 auto 4px auto;
      display: block;
      object-fit: contain;
    }

    .company-title {
      font-size: 15pt;
      font-weight: 700;
      letter-spacing: 0.4px;
      color: #1b365d;
      margin-bottom: 2px;
    }

    .company-web {
      font-size: 8.5pt;
      color: #475569;
      margin-bottom: 6px;
    }

    .gold-bar {
      height: 2px;
      background: #b45309;
      width: 100%;
      margin-bottom: 8px;
    }

    /* ── FOOTER ── */
    .footer {
      margin-top: 8px;
      text-align: center;
    }

    .footer-bar {
      height: 1.8px;
      background: #b45309;
      width: 100%;
      margin-bottom: 5px;
    }

    .footer-contact {
      font-size: 8.5pt;
      color: #475569;
      line-height: 1.35;
    }

    /* ── PAGE 1 CONTENT ── */
    .ref-row {
      display: flex;
      justify-content: space-between;
      font-weight: 700;
      font-size: 10.5pt;
      color: #1b365d;
      margin-bottom: 10px;
    }

    .offer-title {
      text-align: center;
      font-size: 13.5pt;
      font-weight: 700;
      letter-spacing: 0.4px;
      color: #1b365d;
      text-decoration: underline;
      margin-bottom: 12px;
    }

    .to-block {
      font-size: 10.5pt;
      font-weight: 700;
      line-height: 1.38;
      margin-bottom: 12px;
      color: #0f172a;
    }

    .to-email {
      color: #1d4ed8;
      text-decoration: underline;
    }

    .salutation {
      font-weight: 700;
      font-size: 11pt;
      color: #0f172a;
      margin-bottom: 8px;
    }

    .salutation .dear {
      color: #1b365d;
    }

    .intro-p {
      font-size: 10.5pt;
      line-height: 1.42;
      color: #1f2937;
      text-align: justify;
      margin-bottom: 12px;
    }

    .section-heading {
      font-size: 12pt;
      font-weight: 700;
      letter-spacing: 0.3px;
      color: #1b365d;
      margin-bottom: 2px;
    }

    .section-line {
      height: 1.5px;
      background: #1b365d;
      width: 100%;
      margin-bottom: 8px;
    }

    .details-list {
      margin-bottom: 10px;
      font-size: 10.2pt;
      line-height: 1.48;
      color: #1f2937;
    }

    .detail-row {
      margin-bottom: 3px;
    }

    .detail-row strong {
      color: #0f172a;
    }

    .policy-list {
      padding-left: 20px;
      margin: 0;
      font-size: 10pt;
      line-height: 1.42;
      color: #1f2937;
    }

    .policy-list li {
      margin-bottom: 4.5px;
      text-align: justify;
    }

    .acceptance-p {
      font-size: 10.2pt;
      line-height: 1.42;
      color: #1f2937;
      margin-bottom: 8px;
    }

    .signatory-block {
      margin-top: 10px;
      margin-bottom: 12px;
      font-size: 10.2pt;
      line-height: 1.38;
    }

    .signatory-firm {
      font-weight: 700;
      color: #1b365d;
      margin-bottom: 6px;
    }

    .sig-row {
      display: flex;
      align-items: center;
      gap: 80px;
      margin: 6px 0;
      min-height: 86px;
    }

    .signatory-name {
      font-size: 10.5pt;
      font-weight: 700;
      color: #1b365d;
    }

    .signatory-role,
    .signatory-dept {
      font-size: 10.2pt;
      color: #1f2937;
    }

    .acc-divider {
      height: 1.5px;
      background: #1b365d;
      width: 100%;
      margin: 12px 0 12px 0;
    }

    .acceptance-form {
      font-size: 10.2pt;
      line-height: 2;
      color: #0f172a;
    }
  </style>
</head>
<body>

  <!-- ═══════════════════════════════════════════════════════════════ -->
  <!-- PAGE 1 -->
  <!-- ═══════════════════════════════════════════════════════════════ -->
  <div class="page">
    <div>
      <div class="header">
        ${logoBase64 ? `<img src="data:image/png;base64,${logoBase64}" class="logo-img" alt="Enterprenex Solutions" />` : ''}
        <div class="company-title">ENTERPRENEX SOLUTIONS PVT LTD</div>
        <div class="company-web">www.enterprenexsolution.com</div>
        <div class="gold-bar"></div>
      </div>

      <div class="ref-row">
        <span>Ref No.: ${f.refNo}</span>
        <span>Date: ${f.formattedDate}</span>
      </div>

      <div class="offer-title">
        ${f.isInternship ? 'OFFER LETTER FOR INTERNSHIP' : 'OFFER LETTER FOR EMPLOYMENT'}
      </div>

      <div class="to-block">
        To,<br>
        ${f.candidateName},<br>
        ${f.addressLines.map((ln) => `${ln}<br>`).join('')}
        ${f.candidateEmail ? `<span class="to-email">${f.candidateEmail}</span><br>` : ''}
        ${f.candidatePhone ? `${f.candidatePhone}` : ''}
      </div>

      <div class="salutation"><span class="dear">Dear</span> ${f.candidateName},</div>

      <p class="intro-p">
        We are pleased to offer you the position of ${offer.designation} at Enterprenex Solutions Pvt Ltd. We were impressed with your profile during the selection process and believe you will be a valuable addition to our team. Please find below the terms and conditions of your ${roleWord}.
      </p>

      <div class="section-heading">${f.isInternship ? 'INTERNSHIP DETAILS' : 'EMPLOYMENT DETAILS'}</div>
      <div class="section-line"></div>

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

      <div class="section-heading" style="margin-top: 8px;">TERMS & GENERAL POLICIES</div>
      <div class="section-line"></div>

      <ul class="policy-list">
        <li>This ${roleWord} is for a fixed period of ${f.durationClause} and may be extended or converted into a full-time offer at the sole discretion of the Company, based on performance.</li>
        <li>The ${personWord} is expected to maintain regular attendance and complete assigned tasks within the given deadlines with due diligence and professionalism.</li>
        <li>The ${personWord} shall report to their designated Reporting Manager / Department Lead and follow the task and reporting structure communicated to them.</li>
        <li>All work, content, code, designs, strategies, documents, and materials created during the ${roleWord} shall remain the exclusive property of Enterprenex Solutions Pvt Ltd.</li>
      </ul>
    </div>

    <div class="footer">
      <div class="footer-bar"></div>
      <div class="footer-contact">
        enterprenexsolutionpvtltd@gmail.com &nbsp;|&nbsp; +91-9226860060<br>
        Plot No. 148, Shrinand Plaza, CIDCO Waluj Mahanagar 1, Chhatrapati Sambhajinagar, MH 431136
      </div>
    </div>
  </div>

  <!-- ═══════════════════════════════════════════════════════════════ -->
  <!-- PAGE 2 -->
  <!-- ═══════════════════════════════════════════════════════════════ -->
  <div class="page">
    <div>
      <div class="header">
        ${logoBase64 ? `<img src="data:image/png;base64,${logoBase64}" class="logo-img" alt="Enterprenex Solutions" />` : ''}
        <div class="company-title">ENTERPRENEX SOLUTIONS PVT LTD</div>
        <div class="company-web">www.enterprenexsolution.com</div>
        <div class="gold-bar"></div>
      </div>

      <ul class="policy-list" style="margin-top: 6px;">
        <li>The ${personWord} shall maintain strict confidentiality regarding the Company's business information, client data, social media credentials, internal tools, and processes, both during and after the ${roleWord} period.</li>
        <li>The ${personWord} shall not engage in any activity that conflicts with the interests of the Company, including but not limited to sharing confidential information with third parties.</li>
        <li>The ${personWord} is expected to adhere to the Company's code of conduct, maintain professional behavior, and respect fellow team members at all times.</li>
        <li>This ${roleWord} does not guarantee any full-time employment offer upon completion, unless communicated separately in writing by the Company.</li>
        <li>Either party (the Company or the ${f.isInternship ? 'Intern' : 'Employee'}) may terminate this ${roleWord} by providing 10 (ten) days' written notice to the other party.</li>
        <li>In case of unsatisfactory performance, misconduct, or breach of any terms mentioned herein, the Company reserves the right to terminate the ${roleWord} without prior notice.</li>
      </ul>

      <div class="section-heading" style="margin-top: 12px;">ON SUCCESSFUL COMPLETION</div>
      <div class="section-line"></div>
      <p class="intro-p" style="margin-bottom: 10px;">
        Upon successful completion of the ${f.isInternship ? 'internship' : 'probation'} period and satisfactory performance, the ${personWord} shall be provided with a Letter of Recommendation and an Experience/Completion Certificate from Enterprenex Solutions Pvt Ltd.
      </p>

      <div class="section-heading">ACCEPTANCE</div>
      <div class="section-line"></div>
      <p class="acceptance-p">
        Please sign and return a copy of this letter as a token of your acceptance of the above terms and conditions of the ${roleWord} offer.
      </p>
      <p class="acceptance-p" style="margin-bottom: 14px;">
        We look forward to having you on board and wish you a great learning experience at Enterprenex Solutions Pvt Ltd.
      </p>

      <div class="signatory-block">
        <div class="signatory-firm">For Enterprenex Solutions Pvt Ltd,</div>
        <div class="sig-row">
          ${sigBase64 ? `<img src="data:image/png;base64,${sigBase64}" style="height: 48px; object-fit: contain;" alt="Signature" />` : '<span></span>'}
          ${getBackendCompanySealSvg(86)}
        </div>
        <div class="signatory-name">${f.signatoryName}</div>
        <div class="signatory-role">${f.signatoryRole}</div>
        <div class="signatory-dept">${f.signatoryCompany}</div>
      </div>

      <div class="acc-divider"></div>

      <div class="section-heading" style="font-size: 11pt; margin-bottom: 8px;">
        ${f.isInternship ? 'Acceptance by Intern' : 'Acceptance by Candidate'}
      </div>
      <div class="acceptance-form">
        Signature: _________________________<br>
        Name: &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;_________________________<br>
        Date: &nbsp;&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;_________________________
      </div>
    </div>

    <div class="footer">
      <div class="footer-bar"></div>
      <div class="footer-contact">
        enterprenexsolutionpvtltd@gmail.com &nbsp;|&nbsp; +91-9226860060<br>
        Plot No. 148, Shrinand Plaza, CIDCO Waluj Mahanagar 1, Chhatrapati Sambhajinagar, MH 431136
      </div>
    </div>
  </div>

</body>
</html>
    `;
        await page.setContent(htmlContent, { waitUntil: 'domcontentloaded' });
        const pdfBuffer = await page.pdf({
            format: 'A4',
            printBackground: true,
            margin: {
                top: '10mm',
                right: '16mm',
                bottom: '10mm',
                left: '16mm'
            }
        });
        return Buffer.from(pdfBuffer);
    }
    catch (renderErr) {
        console.warn('[PDF] Puppeteer page render failed, falling back to pure-Node PDF:', renderErr?.message || renderErr);
        return buildFallbackOfferLetterPdf(offer);
    }
    finally {
        await browser.close().catch(() => { });
    }
};
exports.generateOfferLetterPdf = generateOfferLetterPdf;
const generatePayslipPdf = async (item) => {
    const buildFallbackPayslipPdf = (rec) => {
        const grossEarnings = rec.basicSalary + rec.hra + rec.allowances;
        const totalDeductions = rec.deductions + rec.pfEmployee + rec.taxDeduction;
        const specs = [
            { text: 'ENTERPRENEX SOLUTIONS PVT LTD', size: 16, bold: true, align: 'center', colorRgb: '0.06 0.09 0.16', gapAfter: 16 },
            { text: 'CIN: U62011MR2026OPC484011 | PAN: AAKCE2055N | TAN: MUME19424G', size: 9, align: 'center', colorRgb: '0.28 0.33 0.41', gapAfter: 20 },
            { text: `OFFICIAL SALARY PAYSLIP - ${rec.month.toUpperCase()} ${rec.year}`, size: 13, bold: true, align: 'center', gapAfter: 20 },
            { text: `Pay Slip No: ${rec.payrollNo}    |    Status: ${rec.status}`, size: 10.5, bold: true, gapAfter: 16 },
            { text: `Employee Name: ${rec.employeeName} (${rec.employeeId})`, size: 10.5, gapAfter: 14 },
            { text: `Department: ${rec.department}    |    Designation: ${rec.designation}`, size: 10.5, gapAfter: 20 },
            { text: 'EARNINGS (INR)', size: 12, bold: true, gapAfter: 14 },
            { text: `Basic Salary: Rs. ${rec.basicSalary.toLocaleString('en-IN')}`, size: 10.5, gapAfter: 13 },
            { text: `House Rent Allowance (HRA): Rs. ${rec.hra.toLocaleString('en-IN')}`, size: 10.5, gapAfter: 13 },
            { text: `Special & Travel Allowances: Rs. ${rec.allowances.toLocaleString('en-IN')}`, size: 10.5, gapAfter: 13 },
            { text: `Gross Earnings: Rs. ${grossEarnings.toLocaleString('en-IN')}`, size: 11, bold: true, gapAfter: 20 },
            { text: 'DEDUCTIONS (INR)', size: 12, bold: true, gapAfter: 14 },
            { text: `Provident Fund (PF): Rs. ${rec.pfEmployee.toLocaleString('en-IN')}`, size: 10.5, gapAfter: 13 },
            { text: `Professional Tax / TDS: Rs. ${rec.taxDeduction.toLocaleString('en-IN')}`, size: 10.5, gapAfter: 13 },
            { text: `Other Deductions: Rs. ${rec.deductions.toLocaleString('en-IN')}`, size: 10.5, gapAfter: 13 },
            { text: `Total Deductions: Rs. ${totalDeductions.toLocaleString('en-IN')}`, size: 11, bold: true, gapAfter: 22 },
            { text: `TAKE HOME NET SALARY: Rs. ${rec.netSalary.toLocaleString('en-IN')}`, size: 14, bold: true, colorRgb: '0.14 0.41 0.75', gapAfter: 16 },
            { text: `Payment Reference: ${rec.paymentReference || 'Corporate Direct Bank Transfer'}`, size: 9.5, gapAfter: 16 }
        ];
        return renderSinglePagePdf(specs, `Official Salary Voucher Ref: ${rec.payrollNo}`);
    };
    let browser = null;
    try {
        browser = await launchPdfBrowser();
    }
    catch (launchErr) {
        console.warn('[PDF] Puppeteer unavailable for payslip, using pure-Node fallback:', launchErr?.message || launchErr);
        return buildFallbackPayslipPdf(item);
    }
    try {
        const page = await browser.newPage();
        const grossEarnings = item.basicSalary + item.hra + item.allowances;
        const totalDeductions = item.deductions + item.pfEmployee + item.taxDeduction;
        const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Payslip - ${item.payrollNo}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Carlito:wght@400;700&display=swap');
    body { font-family: 'Calibri', 'Carlito', Arial, sans-serif; padding: 28px; color: #111111; background: #ffffff; font-size: 11pt; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #2468C0; padding-bottom: 15px; margin-bottom: 20px; }
    .logo-text { font-size: 16pt; font-weight: 700; color: #111111; }
    .title { font-size: 15pt; font-weight: 700; text-align: right; color: #2468C0; }
    .meta-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px 14px; background: #f8fafc; border: 1px solid #cbd5e1; padding: 14px; border-radius: 8px; margin-bottom: 20px; font-size: 10.5pt; }
    .tables-wrap { display: grid; grid-template-columns: 1fr 1fr; gap: 20px; margin-bottom: 24px; }
    table { width: 100%; border-collapse: collapse; font-size: 10.5pt; font-variant-numeric: tabular-nums; }
    th { background: #111111; color: #ffffff; padding: 8px 10px; text-align: left; font-size: 10.5pt; }
    td { padding: 8px 10px; border-bottom: 1px solid #e2e8f0; }
    .amount { text-align: right; font-weight: 700; }
    .net-card { background: #2468C0; color: #ffffff; border-radius: 8px; padding: 15px 20px; display: flex; justify-content: space-between; align-items: center; font-size: 11pt; margin-bottom: 26px; }
    .net-amount { font-size: 16pt; font-weight: 700; font-variant-numeric: tabular-nums; }
    .footer { text-align: center; font-size: 9pt; color: #475569; border-top: 1px solid #cbd5e1; padding-top: 12px; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="logo-text">ENTERPRENEX SOLUTIONS PVT LTD</div>
      <div style="font-size: 9pt; color: #475569;">CIN: U62011MR2026OPC484011 &bull; PAN: AAKCE2055N &bull; TAN: MUME19424G</div>
    </div>
    <div>
      <div class="title">SALARY PAYSLIP</div>
      <div style="font-size: 10pt; color: #475569; text-align: right;">${item.month} ${item.year}</div>
    </div>
  </div>

  <div class="meta-grid">
    <div><strong>Employee Name:</strong> ${item.employeeName}</div>
    <div><strong>Employee ID:</strong> ${item.employeeId}</div>
    <div><strong>Department:</strong> ${item.department}</div>
    <div><strong>Designation:</strong> ${item.designation}</div>
    <div><strong>Pay Slip Reference:</strong> ${item.payrollNo}</div>
    <div><strong>Payment Status:</strong> <span style="color: #059669; font-weight: 700;">${item.status}</span></div>
  </div>

  <div class="tables-wrap">
    <div>
      <table>
        <thead><tr><th>EARNINGS</th><th class="amount">AMOUNT (&#8377;)</th></tr></thead>
        <tbody>
          <tr><td>Basic Salary</td><td class="amount">&#8377;${item.basicSalary.toLocaleString('en-IN')}</td></tr>
          <tr><td>House Rent Allowance (HRA)</td><td class="amount">&#8377;${item.hra.toLocaleString('en-IN')}</td></tr>
          <tr><td>Special &amp; Travel Allowances</td><td class="amount">&#8377;${item.allowances.toLocaleString('en-IN')}</td></tr>
          <tr style="background:#f2f2f2; font-weight: 700;"><td>Gross Earnings</td><td class="amount">&#8377;${grossEarnings.toLocaleString('en-IN')}</td></tr>
        </tbody>
      </table>
    </div>

    <div>
      <table>
        <thead><tr><th>DEDUCTIONS</th><th class="amount">AMOUNT (&#8377;)</th></tr></thead>
        <tbody>
          <tr><td>Provident Fund (PF)</td><td class="amount">&#8377;${item.pfEmployee.toLocaleString('en-IN')}</td></tr>
          <tr><td>Professional Tax / TDS</td><td class="amount">&#8377;${item.taxDeduction.toLocaleString('en-IN')}</td></tr>
          <tr><td>Other Deductions</td><td class="amount">&#8377;${item.deductions.toLocaleString('en-IN')}</td></tr>
          <tr style="background:#f2f2f2; font-weight: 700;"><td>Total Deductions</td><td class="amount">&#8377;${totalDeductions.toLocaleString('en-IN')}</td></tr>
        </tbody>
      </table>
    </div>
  </div>

  <div class="net-card">
    <div>
      <div style="text-transform: uppercase; letter-spacing: 0.04em; font-size: 9.5pt; font-weight: 700;">Take Home Net Salary</div>
      <div style="font-size: 9pt; opacity: 0.95;">Credited via ${item.paymentReference || 'Corporate Direct Bank Transfer'}</div>
    </div>
    <div class="net-amount">&#8377;${item.netSalary.toLocaleString('en-IN')}</div>
  </div>

  <div class="footer">
    This is an electronically generated salary voucher issued by Enterprenex Solutions Pvt Ltd and requires no physical seal. Ref: ${item.payrollNo}.
  </div>
</body>
</html>
    `;
        await page.setContent(html, { waitUntil: 'domcontentloaded' });
        const pdfBuffer = await page.pdf({ format: 'A4', printBackground: true });
        return Buffer.from(pdfBuffer);
    }
    catch (renderErr) {
        console.warn('[PDF] Payslip Puppeteer render failed, using pure-Node fallback:', renderErr?.message || renderErr);
        return buildFallbackPayslipPdf(item);
    }
    finally {
        if (browser)
            await browser.close().catch(() => { });
    }
};
exports.generatePayslipPdf = generatePayslipPdf;
const generateRelievingLetterPdf = async (item) => {
    const buildFallbackRelievingPdf = (rec) => {
        const specs = [
            { text: 'ENTERPRENEX SOLUTIONS PVT LTD', size: 16, bold: true, align: 'center', colorRgb: '0.06 0.09 0.16', gapAfter: 16 },
            { text: 'CIN: U62011MR2026OPC484011 | PAN: AAKCE2055N | TAN: MUME19424G', size: 9, align: 'center', colorRgb: '0.28 0.33 0.41', gapAfter: 20 },
            { text: 'RELIEVING & EXPERIENCE CERTIFICATE', size: 14, bold: true, align: 'center', gapAfter: 14 },
            { text: 'TO WHOMSOEVER IT MAY CONCERN', size: 12, bold: true, align: 'center', gapAfter: 22 },
            ...wrapTextLines(`This is to certify that ${rec.employeeName} (Employee ID: ${rec.employeeId}) was employed with Enterprenex Solutions Pvt Ltd in the ${rec.department} department holding the designation of ${rec.designation}.`, 88).map((l) => ({ text: l, size: 11, gapAfter: 15 })),
            ...wrapTextLines(`Consequent to the resignation tendered on ${rec.resignationDate}, ${rec.employeeName} has been formally relieved from services and responsibilities effective close of business on ${rec.actualLastWorkingDay}.`, 88).map((l) => ({ text: l, size: 11, gapAfter: 15 })),
            ...wrapTextLines(`All company assets, access credentials, and handover documentation have been duly cleared across Engineering, Finance, and Human Resources.`, 88).map((l) => ({ text: l, size: 11, gapAfter: 26 })),
            { text: 'For Enterprenex Solutions Pvt Ltd,', size: 11, bold: true, gapAfter: 18 },
            { text: 'Executive Director & Authorized Signatory', size: 11, bold: true, gapAfter: 14 },
            { text: 'Head of Human Capital, Enterprenex Solutions Pvt Ltd', size: 10, gapAfter: 14 }
        ];
        return renderSinglePagePdf(specs, `Official Record Ref: ENX-REL-${rec.employeeId}`);
    };
    let browser = null;
    try {
        browser = await launchPdfBrowser();
    }
    catch (launchErr) {
        console.warn('[PDF] Puppeteer unavailable for relieving letter, using pure-Node fallback:', launchErr?.message || launchErr);
        return buildFallbackRelievingPdf(item);
    }
    try {
        const page = await browser.newPage();
        const html = `
<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8">
  <title>Relieving &amp; Experience Certificate - ${item.employeeName}</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Carlito:wght@400;700&display=swap');
    body { font-family: 'Calibri', 'Carlito', Arial, sans-serif; padding: 40px; color: #111111; line-height: 1.65; font-size: 11pt; }
    .header { border-bottom: 2px solid #2468C0; padding-bottom: 14px; margin-bottom: 28px; display: flex; justify-content: space-between; }
    .logo-text { font-size: 16pt; font-weight: 700; color: #2468C0; }
    .doc-title { text-align: center; font-size: 14pt; font-weight: 700; margin-bottom: 24px; text-decoration: underline; }
    p { margin-bottom: 16px; }
    .signature { margin-top: 52px; }
    .footer { margin-top: 44px; border-top: 1px solid #cbd5e1; padding-top: 10px; font-size: 9pt; color: #475569; text-align: center; }
  </style>
</head>
<body>
  <div class="header">
    <div>
      <div class="logo-text">ENTERPRENEX SOLUTIONS PVT LTD</div>
      <div style="font-size: 9pt; color: #475569;">CIN: U62011MR2026OPC484011 &bull; PAN: AAKCE2055N &bull; TAN: MUME19424G</div>
    </div>
    <div style="text-align: right; font-size: 9.5pt; color: #475569;">
      Date: ${new Date().toLocaleDateString('en-IN', { year: 'numeric', month: 'long', day: 'numeric' })}
    </div>
  </div>

  <div class="doc-title">TO WHOMSOEVER IT MAY CONCERN</div>

  <p>This is to certify that <strong>${item.employeeName}</strong> (Employee ID: <strong>${item.employeeId}</strong>) was employed with Enterprenex Solutions Pvt Ltd in the <strong>${item.department}</strong> department, holding the designation of <strong>${item.designation}</strong>.</p>

  <p>Consequent to the resignation tendered on <strong>${item.resignationDate}</strong>, ${item.employeeName} has been formally relieved from services and responsibilities with effect from the close of business hours on <strong>${item.actualLastWorkingDay}</strong>.</p>

  <p>During the period of tenure with Enterprenex Solutions, ${item.employeeName} has fulfilled all responsibilities with utmost diligence, technical skill, and professional conduct. All company assets, access credentials, and handover documentations have been duly cleared across Engineering, Finance, and Human Resources.</p>

  <p>We take this opportunity to thank ${item.employeeName} for the valuable contributions made towards the organization and wish continued success and excellence in all future professional endeavors.</p>

  <div class="signature">
    <div style="font-weight: 700; color: #111111;">For Enterprenex Solutions Pvt Ltd,</div>
    <div style="margin: 26px 0 6px 0; font-size: 12pt; font-weight: 700; color: #2468C0;">Executive Director</div>
    <div style="font-weight: 700;">Authorized Signatory &amp; Head of Human Capital</div>
    <div style="font-size: 9pt; color: #475569;">Corporate Office &bull; Enterprenex Solutions Pvt Ltd</div>
  </div>

  <div class="footer">
    Official Record &bull; Verification Ref: ENX-REL-${item.employeeId}-${Date.now().toString().slice(-4)} &bull; Valid without physical stamp.
  </div>
</body>
</html>
    `;
        await page.setContent(html, { waitUntil: 'domcontentloaded' });
        const pdfBuffer = await page.pdf({ format: 'A4', printBackground: true });
        return Buffer.from(pdfBuffer);
    }
    catch (renderErr) {
        console.warn('[PDF] Relieving letter Puppeteer render failed, using pure-Node fallback:', renderErr?.message || renderErr);
        return buildFallbackRelievingPdf(item);
    }
    finally {
        if (browser)
            await browser.close().catch(() => { });
    }
};
exports.generateRelievingLetterPdf = generateRelievingLetterPdf;
