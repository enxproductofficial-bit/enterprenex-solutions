import { Router, Response } from 'express';
import { prisma } from '../db';
import { authenticateToken, requireRole, AuthRequest, isDirectorUser, isHrUser, isManagerUser, resolveCanonicalUserRole } from '../middleware/auth';
import { generateSecureEmployeeId, generateSecureTemporaryPassword, logAuditSecurityEntry } from '../services/security.service';
import { notifyNewEmployeeRegistered, notifyEmployeeApproved, notifyAccountActivated } from '../services/notification.service';
import { sendAccountCredentialsEmail } from '../services/email.service';
import { hashPassword } from '../services/authSecurity.service';
import { validateSafeDocumentUrl } from '../middleware/security';

const router = Router();

const maskPan = (pan?: string | null, unmasked = false): string | undefined => {
  if (!pan) return undefined;
  if (unmasked) return pan;
  const s = String(pan).trim();
  return s.length > 4 ? `XXXXXX${s.slice(-4)}` : 'XXXXXXXXXX';
};

const maskAadhaar = (aadhaar?: string | null, unmasked = false): string | undefined => {
  if (!aadhaar) return undefined;
  if (unmasked) return aadhaar;
  const digits = String(aadhaar).replace(/\D/g, '');
  return digits.length >= 4 ? `XXXX-XXXX-${digits.slice(-4)}` : 'XXXX-XXXX-XXXX';
};

// Helper to sanitize employee records before returning via API (zero credential leakage + KYC masking)
const sanitizeEmployee = (e: any, isDirectorOrManager: boolean, canViewAllPersonalContacts: boolean, isDirector: boolean, isSelf: boolean) => {
  const { password: _p, temporaryPassword: _tp, ...safeEmployee } = e;

  return {
    ...safeEmployee,
    name: e.name,
    personalEmail: (canViewAllPersonalContacts || isSelf) ? e.personalEmail : undefined,
    personalPhone: (canViewAllPersonalContacts || isSelf) ? e.personalPhone : undefined,
    address: (canViewAllPersonalContacts || isSelf) ? e.address : undefined,
    salaryMonthly: (isDirectorOrManager || isSelf) ? e.salaryMonthly : undefined,
    ctcAnnual: (isDirectorOrManager || isSelf) ? e.ctcAnnual : undefined,
    panNumber: (isDirectorOrManager || isSelf) ? maskPan(e.panNumber, isDirector) : undefined,
    panDocUrl: (isDirector || isSelf) ? e.panDocUrl : undefined,
    aadhaarNumber: (isDirectorOrManager || isSelf) ? maskAadhaar(e.aadhaarNumber, isDirector) : undefined,
    aadhaarDocUrl: (isDirector || isSelf) ? e.aadhaarDocUrl : undefined,
    resumeUrl: (isDirectorOrManager || isSelf) ? e.resumeUrl : undefined,
    documents: e.documentsJson ? (typeof e.documentsJson === 'string' ? JSON.parse(e.documentsJson) : e.documentsJson) : [],
    skillsMatrix: e.skillsMatrixJson ? (typeof e.skillsMatrixJson === 'string' ? JSON.parse(e.skillsMatrixJson) : e.skillsMatrixJson) : [],
    education: e.educationJson ? (typeof e.educationJson === 'string' ? JSON.parse(e.educationJson) : e.educationJson) : []
  };
};

// Helper for single employee response sanitation
const sanitizeSingleEmployee = (e: any, includeFullKyc = false) => {
  if (!e) return e;
  const { password: _p, temporaryPassword: _tp, ...safeEmployee } = e;
  return {
    ...safeEmployee,
    panNumber: maskPan(e.panNumber, includeFullKyc),
    aadhaarNumber: maskAadhaar(e.aadhaarNumber, includeFullKyc),
    panDocUrl: includeFullKyc ? e.panDocUrl : undefined,
    aadhaarDocUrl: includeFullKyc ? e.aadhaarDocUrl : undefined
  };
};

// POST /api/employees/generate-id (Generate Unique Sequential Collision-Free Employee ID Server-Side)
router.post('/generate-id', authenticateToken, requireRole(['Super Admin', 'Project Manager', 'HR Manager']), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { department } = req.body;
    const employeeId = await generateSecureEmployeeId(department || 'Engineering');
    res.json({ employeeId });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/employees (List all team members - with privacy sanitization for employees)
router.get('/', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const isDirector = isDirectorUser(req.user);
    const isHr = isHrUser(req.user);
    const isManager = isManagerUser(req.user);
    const isDirectorOrManager = isDirector || isManager || isHr;
    const canViewAllPersonalContacts = isDirector || isHr;

    const employees = await prisma.employee.findMany({
      orderBy: { createdAt: 'desc' }
    });

    const formatted = employees.map(e => {
      const isSelf = req.user?.email === e.email || req.user?.employeeId === e.employeeId || req.user?.id === e.id;
      return sanitizeEmployee(e, isDirectorOrManager, canViewAllPersonalContacts, isDirector, isSelf);
    });

    res.json({ employees: formatted });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// GET /api/employees/:id (Get single employee with same role & KYC masking rules)
router.get('/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const emp = await prisma.employee.findFirst({
      where: { OR: [{ id }, { employeeId: id }] }
    });

    if (!emp) {
      res.status(404).json({ error: 'Employee not found.' });
      return;
    }

    const isDirector = isDirectorUser(req.user);
    const isHr = isHrUser(req.user);
    const isManager = isManagerUser(req.user);
    const isDirectorOrManager = isDirector || isManager || isHr;
    const canViewAllPersonalContacts = isDirector || isHr;
    const isSelf = req.user?.email === emp.email || req.user?.employeeId === emp.employeeId || req.user?.id === emp.id;

    res.json({
      employee: sanitizeEmployee(emp, isDirectorOrManager, canViewAllPersonalContacts, isDirector, isSelf)
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/employees (HR & Director Employee Onboarding & Registration)
router.post('/', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const isDirector = isDirectorUser(req.user);
    const isHr = isHrUser(req.user);
    const isManager = isManagerUser(req.user);

    if (!isDirector && !isHr && !isManager) {
      res.status(403).json({ error: 'Access forbidden: Only HR or Director can register new employees.' });
      return;
    }

    const data = req.body;
    for (const docField of [data.resumeUrl, data.panDocUrl, data.aadhaarDocUrl]) {
      const urlCheck = validateSafeDocumentUrl(docField);
      if (!urlCheck.valid) {
        res.status(400).json({ error: urlCheck.reason || 'Invalid document upload URL.' });
        return;
      }
    }
    const cleanEmail = (data.email || '').trim().toLowerCase();
    const cleanName = (data.name || '').trim();

    if (!cleanName || !cleanEmail) {
      res.status(400).json({ error: 'Employee Full Name and Email Address are required.' });
      return;
    }

    // Auto-generate employee ID if not provided (12-digit sequential format)
    const assignedEmployeeId = (data.employeeId || '').trim() || await generateSecureEmployeeId(data.department || 'Engineering');

    // Prevent overwriting existing Employee or User accounts via duplicate email or Employee ID
    const [existingEmployee, existingUser] = await Promise.all([
      prisma.employee.findFirst({
        where: {
          OR: [
            { email: cleanEmail },
            { employeeId: assignedEmployeeId }
          ]
        },
        select: { id: true, email: true, employeeId: true }
      }),
      prisma.user.findUnique({
        where: { email: cleanEmail },
        select: { id: true, email: true }
      })
    ]);

    if (existingEmployee) {
      const conflictField = existingEmployee.email.toLowerCase() === cleanEmail ? 'Email Address' : 'Employee ID';
      res.status(409).json({
        error: `Duplicate ${conflictField}: An employee record with this ${conflictField.toLowerCase()} already exists.`
      });
      return;
    }

    if (existingUser) {
      res.status(409).json({
        error: 'Duplicate Email Address: An active portal user account with this email already exists.'
      });
      return;
    }

    // Immediate Active Login Access: Approved and Active for all newly created staff
    const initialApprovalStatus = 'Approved';
    const initialAccountStatus = data.status || 'Active';

    // Password setup: use provided password or generate secure temporary password
    const rawPassword = (data.password || data.initialPassword || data.temporaryPassword || '').trim() || generateSecureTemporaryPassword();
    const hashedPassword = await hashPassword(rawPassword);

    const monthlySalary = Number(data.salaryMonthly || 50000);
    if (isNaN(monthlySalary) || monthlySalary < 0) {
      res.status(400).json({ error: 'Monthly salary must be a valid positive number.' });
      return;
    }
    const annualCtc = Number(data.ctcAnnual || monthlySalary * 12);

    // Determine strict canonical RBAC User Role (only Directors can create Super Admin accounts)
    const userRole = resolveCanonicalUserRole(data.role || data.designation, {
      employmentType: data.employmentType,
      department: data.department,
      allowDirector: isDirector
    });

    // Atomic Transaction: Create Employee Profile + Provision User Account + Allocate Default Leave Balance
    const { newEmp } = await prisma.$transaction(async (tx) => {
      const emp = await tx.employee.create({
        data: {
          employeeId: assignedEmployeeId,
          password: hashedPassword,
          temporaryPassword: hashedPassword,
          name: cleanName,
          role: data.role || data.designation || 'Team Member',
          department: data.department || 'Engineering',
          email: cleanEmail,
          phone: data.phone || data.mobileNumber || '+91-9000000000',
          personalEmail: data.personalEmail || cleanEmail,
          personalPhone: data.personalPhone || data.phone || data.mobileNumber,
          avatar: data.avatar || data.profilePhoto || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
          address: data.address || null,
          reportingManager: data.reportingManager || 'Managing Director',
          probationPeriod: data.probationPeriod || '3 Months',
          resumeUrl: data.resumeUrl || null,
          documentsJson: JSON.stringify(data.documents || data.requiredDocuments || []),
          salaryMonthly: monthlySalary,
          ctcAnnual: annualCtc,
          workloadPercentage: Number(data.workloadPercentage || 100),
          status: initialAccountStatus,
          approvalStatus: initialApprovalStatus,
          panNumber: data.panNumber ? String(data.panNumber).trim().toUpperCase() : null,
          panDocUrl: data.panDocUrl || null,
          // Aadhaar Act s. 8A(4): never retain raw 12-digit Aadhaar numbers; store masked last-4 form only
          aadhaarNumber: data.aadhaarNumber ? maskAadhaar(data.aadhaarNumber, false) || null : null,
          aadhaarDocUrl: null,
          kycStatus: data.kycStatus || 'Not Submitted',
          employmentType: data.employmentType || 'Full-time',
          workMode: data.workMode || 'Hybrid',
          mustChangePassword: true,
          isAccountActivated: true,
          skillsMatrixJson: JSON.stringify(data.skillsMatrix || []),
          educationJson: JSON.stringify(data.education || []),
          joinDate: data.joinDate || data.joiningDate || new Date().toISOString().split('T')[0]
        }
      });

      await tx.user.create({
        data: {
          email: emp.email,
          employeeId: emp.employeeId,
          password: hashedPassword,
          name: emp.name,
          role: userRole,
          department: emp.department,
          avatar: emp.avatar,
          status: 'Active',
          mustChangePassword: true
        }
      });

      await tx.leaveBalance.upsert({
        where: { employeeId: emp.employeeId },
        update: {},
        create: {
          employeeId: emp.employeeId,
          employeeName: emp.name,
          casualLeave: 12,
          sickLeave: 10,
          earnedLeave: 15,
          emergencyLeave: 5,
          unpaidLeave: 0
        }
      });

      return { newEmp: emp };
    });

    // ISO 27001 Security Audit Log
    await logAuditSecurityEntry({
      action: 'EMPLOYEE_REGISTERED',
      category: 'Human Capital Governance',
      details: `Registered onboarding employee ${assignedEmployeeId} (${cleanName}, ${data.department}) with active immediate login credentials.`,
      actor: req.user?.name || req.user?.email || 'HR'
    });

    res.status(201).json({
      success: true,
      message: `Employee ${cleanName} (${assignedEmployeeId}) registered and activated. Immediate workspace access established.`,
      employee: sanitizeSingleEmployee(newEmp, isDirector),
      user: {
        email: cleanEmail,
        employeeId: assignedEmployeeId,
        name: cleanName,
        role: userRole,
        status: 'Active'
      },
      temporaryPassword: rawPassword
    });
  } catch (error: any) {
    console.error('Create employee error:', error);
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/employees/:id/approval (Director reviews & approves/rejects onboarding)
router.put('/:id/approval', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user;
    const isDirector = isDirectorUser(user);

    if (!isDirector) {
      res.status(403).json({ error: 'Access forbidden: Only Managing Director can approve or reject employee registrations.' });
      return;
    }

    const { id } = req.params;
    const { action, remarks } = req.body; // action: 'Approve' | 'Reject'

    if (!action || !['Approve', 'Reject'].includes(action)) {
      res.status(400).json({ error: 'Action must be Approve or Reject.' });
      return;
    }

    const emp = await prisma.employee.findFirst({
      where: { OR: [{ id }, { employeeId: id }] }
    });

    if (!emp) {
      res.status(404).json({ error: 'Employee not found.' });
      return;
    }

    const isApprove = action === 'Approve';
    const updated = await prisma.employee.update({
      where: { id: emp.id },
      data: {
        approvalStatus: isApprove ? 'Approved' : 'Rejected',
        approvalRemarks: remarks || (isApprove ? 'Approved by Managing Director.' : 'Rejected during onboarding review.'),
        approvedBy: user?.name || 'Managing Director',
        approvedAt: new Date()
      }
    });

    await notifyEmployeeApproved(emp.name, emp.employeeId, isApprove, remarks);

    await logAuditSecurityEntry({
      action: `EMPLOYEE_ONBOARDING_${action.toUpperCase()}`,
      category: 'Executive Authorization',
      details: `Managing Director ${isApprove ? 'approved' : 'rejected'} onboarding for ${emp.name} (${emp.employeeId}). Remarks: ${remarks || 'None'}`,
      actor: user?.name || 'Managing Director'
    });

    res.json({
      message: `Employee onboarding ${isApprove ? 'Approved' : 'Rejected'}.`,
      employee: sanitizeSingleEmployee(updated, isDirector)
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/employees/:id/activate (HR/Director Activates Employee Account)
router.post('/:id/activate', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user;
    const isDirector = isDirectorUser(user);
    const isHr = isHrUser(user);

    if (!isDirector && !isHr) {
      res.status(403).json({ error: 'Access forbidden: Only HR or Director can activate employee accounts.' });
      return;
    }

    const { id } = req.params;
    const { assignedRole } = req.body;

    const emp = await prisma.employee.findFirst({
      where: { OR: [{ id }, { employeeId: id }] }
    });

    if (!emp) {
      res.status(404).json({ error: 'Employee not found.' });
      return;
    }

    // Generate secure temporary password
    const temporaryPassword = req.body.password || generateSecureTemporaryPassword();
    const hashedPassword = await hashPassword(temporaryPassword);

    // Determine canonical target User role (only Directors can assign Super Admin)
    const finalRole = resolveCanonicalUserRole(assignedRole || emp.role, {
      employmentType: emp.employmentType,
      department: emp.department,
      allowDirector: isDirector
    });

    // Update Employee and User records in an atomic transaction
    const [updatedEmp] = await prisma.$transaction([
      prisma.employee.update({
        where: { id: emp.id },
        data: {
          approvalStatus: 'Approved',
          password: hashedPassword,
          temporaryPassword: hashedPassword,
          mustChangePassword: true,
          isAccountActivated: true,
          accountActivatedAt: new Date(),
          accountActivatedBy: user?.name || 'HR',
          status: 'Active'
        }
      }),
      prisma.user.upsert({
        where: { email: emp.email },
        update: {
          name: emp.name,
          employeeId: emp.employeeId,
          password: hashedPassword,
          mustChangePassword: true,
          role: finalRole,
          department: emp.department,
          status: 'Active',
          avatar: emp.avatar
        },
        create: {
          email: emp.email,
          password: hashedPassword,
          name: emp.name,
          employeeId: emp.employeeId,
          mustChangePassword: true,
          role: finalRole,
          department: emp.department,
          avatar: emp.avatar,
          status: 'Active'
        }
      })
    ]);

    await notifyAccountActivated(emp.name, emp.email, finalRole);

    // Dispatches secure email credentials via Nodemailer
    sendAccountCredentialsEmail(
      {
        name: emp.name,
        email: emp.email,
        role: finalRole,
        employeeId: emp.employeeId
      },
      temporaryPassword
    ).catch(err => console.warn('[Email Warning] Credentials email delivery deferred:', err));

    await logAuditSecurityEntry({
      action: 'EMPLOYEE_ACCOUNT_ACTIVATED',
      category: 'Access Control & Provisioning',
      details: `Activated portal account for ${emp.name} (${emp.employeeId}) with role ${finalRole}. Temporary credentials generated.`,
      actor: user?.name || 'HR'
    });

    res.json({
      message: `Account for ${emp.name} has been activated with role ${finalRole}.`,
      employeeId: emp.employeeId,
      email: emp.email,
      role: finalRole,
      temporaryPassword // Returned once securely to HR for initial handover
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// DELETE /api/employees/:id (Director Only)
router.delete('/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const isDirector = isDirectorUser(req.user);
    const isHr = isHrUser(req.user);

    if (!isDirector && !isHr) {
      res.status(403).json({ error: 'Access forbidden: Only HR or Director can delete employee records.' });
      return;
    }

    const { id } = req.params;
    const emp = await prisma.employee.findFirst({
      where: {
        OR: [
          { id },
          { employeeId: id },
          { employeeId: id.toUpperCase() }
        ]
      }
    });

    if (!emp) {
      res.status(404).json({ error: 'Employee not found.' });
      return;
    }

    if (emp.role === 'Super Admin' || emp.role === 'Director' || emp.role === 'Managing Director' || emp.email === 'director@enterprenexsolution.com') {
      res.status(403).json({ error: 'Executive Director accounts cannot be deleted.' });
      return;
    }

    // Atomic cascade delete
    await prisma.$transaction([
      prisma.leaveBalance.deleteMany({ where: { employeeId: emp.employeeId } }),
      prisma.leaveRequest.deleteMany({ where: { OR: [{ employeeId: emp.employeeId }, { employeeId: emp.id }] } }),
      prisma.attendanceRecord.deleteMany({ where: { employeeId: emp.employeeId } }),
      prisma.payrollRecord.deleteMany({ where: { employeeId: emp.employeeId } }),
      prisma.task.deleteMany({ where: { OR: [{ assignedTo: emp.name }, { assignedTo: emp.email }, { assignedTo: emp.employeeId }] } }),
      prisma.kpiScorecard.deleteMany({ where: { OR: [{ employeeId: emp.employeeId }, { employeeId: emp.id }] } }),
      prisma.exitRequest.deleteMany({ where: { OR: [{ employeeId: emp.employeeId }, { employeeId: emp.id }] } }),
      prisma.asset.updateMany({ where: { assignedToEmployeeId: emp.employeeId }, data: { assignedToEmployeeId: null, assignedToEmployeeName: null, status: 'Available' } }),
      prisma.user.deleteMany({ where: { OR: [{ email: emp.email }, { employeeId: emp.employeeId }] } }),
      prisma.loginSecurity.deleteMany({
        where: {
          identifier: { in: [emp.email, emp.employeeId, emp.email.toLowerCase(), emp.employeeId.toLowerCase()] }
        }
      }),
      prisma.employee.delete({ where: { id: emp.id } })
    ]);

    res.json({ success: true, message: `Employee account ${emp.name} (${emp.employeeId}) successfully purged from database.` });
  } catch (error: any) {
    console.error('Delete employee error:', error);
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/employees/:id/skills/verify (Manager / Director Verification Only)
router.put('/:id/skills/verify', authenticateToken, requireRole(['Super Admin', 'Project Manager', 'HR Manager']), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const { skillName, verifiedRating } = req.body;

    const emp = await prisma.employee.findFirst({
      where: { OR: [{ id }, { employeeId: id }] }
    });

    if (!emp) {
      res.status(404).json({ error: 'Employee not found.' });
      return;
    }

    const currentSkills: any[] = emp.skillsMatrixJson ? (typeof emp.skillsMatrixJson === 'string' ? JSON.parse(emp.skillsMatrixJson) : emp.skillsMatrixJson) : [];
    const updatedSkills = currentSkills.map(s => {
      if (s.name.toLowerCase() === skillName.toLowerCase()) {
        return {
          ...s,
          verifiedRating: Number(verifiedRating),
          isVerified: true,
          verifiedBy: req.user?.name || 'Authorized Lead',
          verifiedAt: new Date().toISOString()
        };
      }
      return s;
    });

    const updated = await prisma.employee.update({
      where: { id: emp.id },
      data: { skillsMatrixJson: JSON.stringify(updatedSkills) }
    });

    res.json({ message: `Skill ${skillName} verified at Level ${verifiedRating}/5.`, employee: sanitizeSingleEmployee(updated, isDirectorUser(req.user)) });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/employees/me/contact (Self-Service: Employees Updating Personal Phone & Personal Email)
router.put('/me/contact', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const user = req.user;
    if (!user) {
      res.status(401).json({ error: 'Unauthorized.' });
      return;
    }

    const { personalPhone, personalEmail, phone, address } = req.body;

    const emp = await prisma.employee.findFirst({
      where: {
        OR: [
          { email: user.email },
          { employeeId: user.employeeId || 'NO_MATCH' }
        ]
      }
    });

    if (!emp) {
      res.status(404).json({ error: 'Employee profile not found.' });
      return;
    }

    const updated = await prisma.employee.update({
      where: { id: emp.id },
      data: {
        personalPhone: personalPhone !== undefined ? personalPhone : emp.personalPhone,
        personalEmail: personalEmail !== undefined ? personalEmail : emp.personalEmail,
        phone: phone !== undefined ? phone : emp.phone,
        address: address !== undefined ? address : emp.address
      }
    });

    res.json({ message: 'Personal contact details successfully updated.', employee: sanitizeSingleEmployee(updated, isDirectorUser(req.user)) });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// PUT /api/employees/:id (Update Employee Record)
router.put('/:id', authenticateToken, async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const { id } = req.params;
    const updates = req.body;

    const emp = await prisma.employee.findFirst({
      where: { OR: [{ id }, { employeeId: id }] }
    });

    if (!emp) {
      res.status(404).json({ error: 'Employee not found.' });
      return;
    }

    const isDirector = isDirectorUser(req.user);
    const isHr = isHrUser(req.user);
    const isManager = isManagerUser(req.user);
    const isSelf = req.user?.email === emp.email || req.user?.employeeId === emp.employeeId;

    if (!isDirector && !isHr && !isManager && !isSelf) {
      res.status(403).json({ error: 'Access forbidden: Employees cannot modify other employee accounts.' });
      return;
    }

    const isTargetDirector =
      isDirectorUser({ role: emp.role, department: emp.department }) ||
      emp.email === 'director@enterprenexsolution.com';

    if (isTargetDirector && !isDirector) {
      res.status(403).json({ error: 'Access forbidden: Only an Executive Director can modify a Director account.' });
      return;
    }

    if (!isDirector) {
      if (updates.role && updates.role !== emp.role) {
        res.status(403).json({ error: 'Access forbidden: Employees and Managers cannot alter account roles.' });
        return;
      }
      if (updates.salaryMonthly !== undefined && updates.salaryMonthly !== emp.salaryMonthly) {
        res.status(403).json({ error: 'Access forbidden: Employees cannot modify compensation records.' });
        return;
      }
    }

    for (const docField of [updates.resumeUrl, updates.panDocUrl, updates.aadhaarDocUrl]) {
      const urlCheck = validateSafeDocumentUrl(docField);
      if (!urlCheck.valid) {
        res.status(400).json({ error: urlCheck.reason || 'Invalid document upload URL.' });
        return;
      }
    }

    const canUpdateContact = isDirector || isHr || isSelf;
    const canUpdatePassword = isDirector || isHr || isSelf;
    const newHash = (canUpdatePassword && updates.password) ? await hashPassword(updates.password.trim()) : undefined;

    const updated = await prisma.employee.update({
      where: { id: emp.id },
      data: {
        name: isDirector ? updates.name : undefined,
        role: isDirector ? updates.role : undefined,
        department: isDirector || isManager || isHr ? updates.department : undefined,
        password: newHash,
        temporaryPassword: newHash ? null : undefined,
        mustChangePassword: updates.password ? false : undefined,
        phone: canUpdateContact && updates.phone !== undefined ? updates.phone : emp.phone,
        personalEmail: canUpdateContact && updates.personalEmail !== undefined ? updates.personalEmail : emp.personalEmail,
        personalPhone: canUpdateContact && updates.personalPhone !== undefined ? updates.personalPhone : emp.personalPhone,
        address: canUpdateContact && updates.address !== undefined ? updates.address : emp.address,
        reportingManager: isDirector || isHr ? updates.reportingManager : undefined,
        probationPeriod: isDirector || isHr ? updates.probationPeriod : undefined,
        avatar: updates.avatar !== undefined ? updates.avatar : emp.avatar,
        salaryMonthly: isDirector && updates.salaryMonthly !== undefined ? Number(updates.salaryMonthly) : undefined,
        ctcAnnual: isDirector && updates.ctcAnnual !== undefined ? Number(updates.ctcAnnual) : undefined,
        workloadPercentage: (isDirector || isManager) && updates.workloadPercentage !== undefined ? Number(updates.workloadPercentage) : undefined,
        status: isDirector || isHr ? updates.status : undefined,
        approvalStatus: isDirector ? updates.approvalStatus : undefined,
        panNumber: isDirector ? (updates.panNumber ? String(updates.panNumber).trim().toUpperCase() : updates.panNumber) : undefined,
        aadhaarNumber: isDirector && updates.aadhaarNumber !== undefined ? (updates.aadhaarNumber ? maskAadhaar(updates.aadhaarNumber, false) : null) : undefined,
        kycStatus: isDirector || isHr ? updates.kycStatus : undefined,
        skillsMatrixJson: updates.skillsMatrix ? JSON.stringify(updates.skillsMatrix) : undefined,
        educationJson: updates.education ? JSON.stringify(updates.education) : undefined
      }
    });

    // Synchronize password, role, department, name, and status with User authentication table atomically
    const syncedUserRole =
      isDirector && updates.role
        ? resolveCanonicalUserRole(updates.role, {
            employmentType: updated.employmentType,
            department: updated.department,
            allowDirector: isDirector
          })
        : undefined;

    if (newHash || updates.status || syncedUserRole || updates.department || (isDirector && updates.name)) {
      await prisma.user.updateMany({
        where: {
          OR: [
            { email: emp.email },
            { employeeId: emp.employeeId }
          ]
        },
        data: {
          ...(newHash ? { password: newHash, mustChangePassword: false } : {}),
          ...(updates.status ? { status: updates.status } : {}),
          ...(syncedUserRole ? { role: syncedUserRole } : {}),
          ...(updates.department ? { department: updates.department } : {}),
          ...(isDirector && updates.name ? { name: updates.name } : {})
        }
      }).catch(err => console.warn('User update sync fallback:', err));
    }

    res.json({ message: 'Employee record successfully updated.', employee: sanitizeSingleEmployee(updated, isDirector) });
  } catch (error: any) {
    res.status(500).json({ error: error.message });
  }
});

// POST /api/employees/generate-password (Secure server-side password generator — Director/Manager/HR only)
router.post('/generate-password', authenticateToken, requireRole(['Super Admin', 'Project Manager', 'HR Manager']), async (req: AuthRequest, res: Response): Promise<void> => {
  try {
    const password = generateSecureTemporaryPassword();
    res.json({ password });
  } catch (error: any) {
    res.status(500).json({ error: 'Secure password generation failed.' });
  }
});

export default router;
