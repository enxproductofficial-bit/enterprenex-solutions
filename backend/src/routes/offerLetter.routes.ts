import { Router, Response } from 'express';
import { prisma } from '../db';
import { authenticateToken, AuthRequest, isDirectorUser, isHrUser } from '../middleware/auth';
import {
  notifyOfferPendingApproval,
  notifyOfferReviewed,
  notifyOfferSent,
  notifyOfferResponse
} from '../services/notification.service';
import { generateOfferLetterPdf } from '../services/pdf.service';
import { sendOfferLetterEmail } from '../services/email.service';

const router = Router();

// Security / Audit logging helper
const logAuditSecurityEntry = async (entry: {
  action: string;
  category: string;
  details: string;
  actor: string;
}) => {
  try {
    console.log(`[EWMS Audit] [${entry.category}] ${entry.action} by ${entry.actor}: ${entry.details}`);
  } catch {
    // Audit logging fallback
  }
};

// Robust resolver to locate offer letters by UUID, sequential offerLetterNo, mock ID (off-101/102/103), or email
export const resolveOfferLetter = async (idOrRef: string) => {
  if (!idOrRef) return null;

  // 1. Direct match by id or offerLetterNo
  let offer = await prisma.offerLetter.findFirst({
    where: {
      OR: [
        { id: idOrRef },
        { offerLetterNo: idOrRef }
      ]
    }
  });

  if (offer) return offer;

  // 2. Map frontend mock IDs (off-101, off-102, off-103)
  const mockRefMap: Record<string, string> = {
    'off-101': 'ENX-OFF-2026-0001',
    'off-102': 'ENX-OFF-2026-0002',
    'off-103': 'ENX-OFF-2026-0003'
  };

  const mappedNo = mockRefMap[idOrRef];
  if (mappedNo) {
    offer = await prisma.offerLetter.findUnique({
      where: { offerLetterNo: mappedNo }
    });
    if (offer) return offer;
  }

  // 3. Fallback: match by employee name or email
  offer = await prisma.offerLetter.findFirst({
    where: {
      OR: [
        { employeeName: { contains: idOrRef } },
        { employeeEmail: { contains: idOrRef } }
      ]
    }
  });

  return offer;
};

// GET /api/v1/offer-letters (List all or filter by status / employeeId)
router.get('/', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user;
    const { status, employeeId, search } = req.query as Record<string, string>;

    const isDirector = isDirectorUser(user);
    const isHR = isHrUser(user);

    const whereClause: any = {};

    // Non-HR / regular employees can ONLY view their own offer letter
    if (!isHR && !isDirector) {
      whereClause.OR = [
        { employeeEmail: user?.email },
        { employeeId: user?.id }
      ];
    } else if (employeeId) {
      whereClause.employeeId = employeeId;
    }

    if (status && status !== 'All') {
      whereClause.status = status;
    }

    if (search) {
      whereClause.OR = [
        { offerLetterNo: { contains: search } },
        { employeeName: { contains: search } },
        { employeeEmail: { contains: search } },
        { department: { contains: search } }
      ];
    }

    const offerLetters = await prisma.offerLetter.findMany({
      where: whereClause,
      orderBy: { createdAt: 'desc' }
    });

    res.json({ offerLetters });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/v1/offer-letters/:id (Get single offer letter details with strict authorization)
router.get('/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const offerLetter = await resolveOfferLetter(id);

    if (!offerLetter) {
      res.status(404).json({ error: 'Offer letter not found.' });
      return;
    }

    const user = req.user;
    const isDirector = isDirectorUser(user);
    const isHR = isHrUser(user);

    const isOwner =
      (user?.email && offerLetter.employeeEmail?.toLowerCase() === user.email.toLowerCase()) ||
      (user?.employeeId && offerLetter.employeeId === user.employeeId) ||
      (user?.id && offerLetter.employeeId === user.id);

    if (!isHR && !isOwner) {
      res.status(403).json({ error: 'Access forbidden: You can only view your own confidential offer letter.' });
      return;
    }

    res.json({ offerLetter });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/v1/offer-letters/:id/pdf (Download official PDF with strict authorization)
router.get('/:id/pdf', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const offer = await resolveOfferLetter(id);

    if (!offer) {
      res.status(404).json({ error: 'Offer letter not found.' });
      return;
    }

    const user = req.user;
    const isDirector = isDirectorUser(user);
    const isHR = isHrUser(user);

    const isOwner =
      (user?.email && offer.employeeEmail?.toLowerCase() === user.email.toLowerCase()) ||
      (user?.employeeId && offer.employeeId === user.employeeId) ||
      (user?.id && offer.employeeId === user.id);

    if (!isHR && !isOwner) {
      res.status(403).json({ error: 'Access forbidden: You can only download your own confidential offer letter.' });
      return;
    }

    const pdfBuffer = await generateOfferLetterPdf(offer);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Enterprenex_Offer_Letter_${offer.offerLetterNo}.pdf"`);
    res.send(pdfBuffer);
  } catch (err: any) {
    console.error('[Puppeteer PDF Generation Error]', err);
    res.status(500).json({ error: 'Failed to generate PDF: ' + err.message });
  }
});

// POST /api/v1/offer-letters (HR creates an offer letter)
router.post('/', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user;
    const isDirector = isDirectorUser(user);
    const isHR = isHrUser(user);

    if (!isHR) {
      res.status(403).json({ error: 'Access forbidden: Only HR or Director can generate offer letters.' });
      return;
    }

    const {
      employeeId,
      employeeName,
      employeeEmail,
      department,
      designation,
      joiningDate,
      employmentType,
      salaryMonthly,
      ctcAnnual,
      probationPeriod,
      termsAndConditions,
      status, // 'Draft' | 'Pending Approval'
      candidateAddress,
      placeOfJoining,
      workMode,
      workingHours,
      workingDays,
      reportingManager,
      signatoryName,
      signatoryRole,
      signatoryDepartment
    } = req.body;

    if (!employeeName || !employeeEmail || !department || !designation || !joiningDate) {
      res.status(400).json({ error: 'Missing required offer letter fields.' });
      return;
    }

    // Generate unique sequential reference: ENX-OFF-2026-XXXX
    const count = await prisma.offerLetter.count();
    const offerLetterNo = `ENX-OFF-2026-${(count + 1).toString().padStart(4, '0')}`;

    const defaultTerms = `1. Working Hours & Modality: Regular work hours are 09:30 AM to 06:30 PM IST, Monday through Friday.\n2. Probation Period: ${probationPeriod || '3 Months'} performance benchmark and peer review period.\n3. Intellectual Property: All source code, product IP, blueprints, and materials created remain exclusive Enterprenex Solutions property.\n4. Confidentiality & Non-Disclosure: Strict corporate NDA applies to all client deliverables and architecture.\n5. Notice Period: 30 days written notice required following successful probation.`;

    const monthly = Number(salaryMonthly) || 50000;
    const annual = ctcAnnual ? Number(ctcAnnual) : monthly * 12;

    const offerLetter = await prisma.offerLetter.create({
      data: {
        offerLetterNo,
        employeeId: employeeId || null,
        employeeName,
        employeeEmail,
        department,
        designation,
        joiningDate,
        employmentType: employmentType || 'Full-time',
        salaryMonthly: monthly,
        ctcAnnual: annual,
        probationPeriod: probationPeriod || '3 Months',
        termsAndConditions: termsAndConditions || defaultTerms,
        status: status || 'Pending Approval',
        candidateAddress: candidateAddress || 'Burdwan, West Bengal',
        placeOfJoining: placeOfJoining || 'chh sambhajinagar,Maharashtra,india',
        workMode: workMode || 'online',
        workingHours: workingHours || '4 to 6 hours per day, as assigned by the Reporting Manager',
        workingDays: workingDays || 'Monday - saturday',
        reportingManager: reportingManager || 'Managing Director',
        signatoryName: signatoryName || (isDirector ? (user?.name || 'Managing Director') : (user?.name || 'Operations Officer')),
        signatoryRole: signatoryRole || (isDirector ? 'Managing Director' : 'Operations Officer'),
        signatoryDepartment: signatoryDepartment || (isDirector ? 'Board of Directors, Enterprenex Solutions Pvt Ltd' : 'HR Team, Enterprenex Solutions Pvt Ltd')
      }
    });

    if (offerLetter.status === 'Pending Approval') {
      await notifyOfferPendingApproval(offerLetter.offerLetterNo, offerLetter.employeeName, user?.name || 'HR Team');
    }

    await logAuditSecurityEntry({
      action: 'OFFER_LETTER_CREATED',
      category: 'Talent Acquisition & Governance',
      details: `Offer letter ${offerLetter.offerLetterNo} drafted for ${offerLetter.employeeName} (${offerLetter.department}) with CTC ${annual}`,
      actor: user?.name || 'HR Manager'
    });

    res.status(201).json({
      message: 'Offer letter drafted successfully.',
      offerLetter
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/v1/offer-letters/:id (Update offer letter details - HR/Director only)
router.put('/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!isHrUser(req.user)) {
      res.status(403).json({ error: 'Access forbidden: Only HR or Director can modify offer letters.' });
      return;
    }

    const { id } = req.params;
    const data = req.body;

    const existing = await resolveOfferLetter(id);
    if (!existing) {
      res.status(404).json({ error: 'Offer letter not found.' });
      return;
    }

    const user = req.user;
    const isOwner =
      (user?.email && existing.employeeEmail?.toLowerCase() === user.email.toLowerCase()) ||
      (user?.employeeId && existing.employeeId === user.employeeId) ||
      (user?.id && existing.employeeId === user.id);

    if (!isDirectorUser(user) && !isOwner) {
      res.status(403).json({ error: 'Access forbidden: Only the addressed candidate or Managing Director can respond to this offer letter.' });
      return;
    }

    const updated = await prisma.offerLetter.update({
      where: { id: existing.id },
      data: {
        designation: data.designation ?? existing.designation,
        department: data.department ?? existing.department,
        joiningDate: data.joiningDate ?? existing.joiningDate,
        employmentType: data.employmentType ?? existing.employmentType,
        salaryMonthly: data.salaryMonthly !== undefined ? Number(data.salaryMonthly) : existing.salaryMonthly,
        ctcAnnual: data.ctcAnnual !== undefined ? Number(data.ctcAnnual) : existing.ctcAnnual,
        probationPeriod: data.probationPeriod ?? existing.probationPeriod,
        termsAndConditions: data.termsAndConditions ?? existing.termsAndConditions,
        status: data.status ?? existing.status,
        candidateAddress: data.candidateAddress ?? existing.candidateAddress,
        placeOfJoining: data.placeOfJoining ?? existing.placeOfJoining,
        workMode: data.workMode ?? existing.workMode,
        workingHours: data.workingHours ?? existing.workingHours,
        workingDays: data.workingDays ?? existing.workingDays,
        reportingManager: data.reportingManager ?? existing.reportingManager,
        signatoryName: data.signatoryName ?? existing.signatoryName,
        signatoryRole: data.signatoryRole ?? existing.signatoryRole,
        signatoryDepartment: data.signatoryDepartment ?? existing.signatoryDepartment
      }
    });

    res.json({ message: 'Offer letter updated.', offerLetter: updated });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/v1/offer-letters/:id/director-review (Director Approves or Rejects with remarks)
router.put('/:id/director-review', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user;
    const isDirectorRole = isDirectorUser(user);

    if (!isDirectorRole) {
      res.status(403).json({ error: 'Access forbidden: Only the Managing Director / Super Admin can approve or reject offer letters.' });
      return;
    }

    const { id } = req.params;
    const { action, remarks } = req.body; // action: 'Approve' | 'Reject'

    if (!action || !['Approve', 'Reject'].includes(action)) {
      res.status(400).json({ error: 'Action must be Approve or Reject.' });
      return;
    }

    const existing = await resolveOfferLetter(id);
    if (!existing) {
      res.status(404).json({ error: 'Offer letter not found.' });
      return;
    }

    const newStatus = action === 'Approve' ? 'Approved' : 'Rejected';
    const updated = await prisma.offerLetter.update({
      where: { id: existing.id },
      data: {
        status: newStatus,
        directorRemarks: remarks || (action === 'Approve' ? 'Approved for dispatch.' : 'Revision requested.'),
        directorApprovedBy: user?.name || (isDirectorRole ? 'Managing Director' : 'Operations Officer'),
        directorApprovedAt: new Date(),
        signatoryName: action === 'Approve' ? (user?.name || 'Managing Director') : existing.signatoryName,
        signatoryRole: action === 'Approve' ? (isDirectorRole ? 'Managing Director' : 'Operations Officer') : existing.signatoryRole,
        signatoryDepartment: action === 'Approve' ? (isDirectorRole ? 'Board of Directors, Enterprenex Solutions Pvt Ltd' : 'HR Team, Enterprenex Solutions Pvt Ltd') : existing.signatoryDepartment
      }
    });

    await notifyOfferReviewed(existing.offerLetterNo, existing.employeeName, action === 'Approve', remarks);

    await logAuditSecurityEntry({
      action: `OFFER_LETTER_${action.toUpperCase()}D`,
      category: 'Executive Authorization',
      details: `Offer letter ${existing.offerLetterNo} for ${existing.employeeName} was ${newStatus} by Director with remarks: ${remarks || 'None'}`,
      actor: user?.name || 'Managing Director'
    });

    res.json({
      message: `Offer letter has been ${newStatus.toLowerCase()}.`,
      offerLetter: updated
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/v1/offer-letters/:id/send (HR sends approved offer letter via Nodemailer with PDF attachment)
router.post('/:id/send', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user;
    if (!isHrUser(user)) {
      res.status(403).json({ error: 'Access forbidden: Only HR or Director can dispatch offer letters.' });
      return;
    }
    const { id } = req.params;

    const existing = await resolveOfferLetter(id);
    if (!existing) {
      res.status(404).json({ error: 'Offer letter not found.' });
      return;
    }

    if (existing.status !== 'Approved') {
      res.status(400).json({ error: 'Only Director-approved offer letters can be dispatched to candidates.' });
      return;
    }

    const updated = await prisma.offerLetter.update({
      where: { id: existing.id },
      data: {
        status: 'Sent',
        sentAt: new Date()
      }
    });

    // Generate Puppeteer PDF & Send Email
    let emailDispatched = false;
    try {
      const pdfBuffer = await generateOfferLetterPdf(updated);
      emailDispatched = await sendOfferLetterEmail(updated, pdfBuffer);
    } catch (e) {
      console.warn('PDF or Email generation warning:', e);
    }

    await notifyOfferSent(existing.offerLetterNo, existing.employeeName, existing.employeeEmail);

    await logAuditSecurityEntry({
      action: 'OFFER_LETTER_SENT',
      category: 'Talent Acquisition & Governance',
      details: `Offer letter ${existing.offerLetterNo} dispatched to candidate ${existing.employeeName} (${existing.employeeEmail}). Email sent: ${emailDispatched}`,
      actor: user?.name || 'HR'
    });

    res.json({
      message: `Offer letter ${existing.offerLetterNo} successfully dispatched to ${existing.employeeName}.`,
      offerLetter: updated,
      emailSent: emailDispatched
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

// POST or PUT /api/v1/offer-letters/:id/respond (Candidate/Employee Accepts or Declines)
const handleOfferResponse = async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { action, remarks } = req.body; // action: 'Accept' | 'Decline'

    if (!action || !['Accept', 'Decline'].includes(action)) {
      res.status(400).json({ error: 'Action must be Accept or Decline.' });
      return;
    }

    const existing = await resolveOfferLetter(id);
    if (!existing) {
      res.status(404).json({ error: 'Offer letter not found.' });
      return;
    }

    const user = req.user;
    const isOwner =
      (user?.email && existing.employeeEmail?.toLowerCase() === user.email.toLowerCase()) ||
      (user?.employeeId && existing.employeeId === user.employeeId) ||
      (user?.id && existing.employeeId === user.id);

    if (!isDirectorUser(user) && !isOwner) {
      res.status(403).json({ error: 'Access forbidden: Only the addressed candidate or Managing Director can respond to this offer letter.' });
      return;
    }

    const newStatus = action === 'Accept' ? 'Accepted' : 'Declined';
    const updated = await prisma.offerLetter.update({
      where: { id: existing.id },
      data: {
        status: newStatus,
        respondedAt: new Date(),
        candidateResponseRemarks: remarks || null
      }
    });

    await notifyOfferResponse(existing.offerLetterNo, existing.employeeName, action === 'Accept', remarks);

    await logAuditSecurityEntry({
      action: `OFFER_LETTER_${newStatus.toUpperCase()}`,
      category: 'Candidate Onboarding Acceptance',
      details: `Offer letter ${existing.offerLetterNo} was ${newStatus} by ${existing.employeeName}. Remarks: ${remarks || 'None'}`,
      actor: existing.employeeName
    });

    res.json({
      message: `Offer letter has been ${newStatus.toLowerCase()}.`,
      offerLetter: updated
    });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
};

router.post('/:id/respond', authenticateToken, handleOfferResponse);
router.put('/:id/respond', authenticateToken, handleOfferResponse);

// DELETE /api/v1/offer-letters/:id (HR/Director deletes a draft or rejected offer letter)
router.delete('/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    if (!isHrUser(req.user)) {
      res.status(403).json({ error: 'Access forbidden: Only HR or Director can delete offer letters.' });
      return;
    }

    const { id } = req.params;
    const existing = await resolveOfferLetter(id);
    if (!existing) {
      res.status(404).json({ error: 'Offer letter not found.' });
      return;
    }

    const user = req.user;
    const isOwner =
      (user?.email && existing.employeeEmail?.toLowerCase() === user.email.toLowerCase()) ||
      (user?.employeeId && existing.employeeId === user.employeeId) ||
      (user?.id && existing.employeeId === user.id);

    if (!isDirectorUser(user) && !isOwner) {
      res.status(403).json({ error: 'Access forbidden: Only the addressed candidate or Managing Director can respond to this offer letter.' });
      return;
    }

    await prisma.offerLetter.delete({ where: { id: existing.id } });
    res.json({ message: 'Offer letter deleted.' });
  } catch (err: any) {
    res.status(500).json({ error: err.message });
  }
});

export default router;
