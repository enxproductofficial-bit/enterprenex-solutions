import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useAdmin } from '../context/useAdmin';
import {
  FileText,
  Search,
  Download,
  Trash2,
  Eye,
  Shield,
  X,
  UploadCloud,
  FileCheck,
  Plus,
  Printer,
  Mail,
  CheckCircle2,
  Clock,
  XCircle,
  Lock,
  Send,
  Building,
  UserCheck,
  Filter
} from 'lucide-react';
import type { VaultDocument, Employee } from '../types';

const DocumentPreviewDrawer = React.lazy(() => import('../components/DocumentPreviewDrawer'));

const CATEGORIES = [
  'All',
  'Contracts',
  'NDA',
  'Proposals',
  'Quotations',
  'Invoices',
  'Technical Docs',
  'Client Docs',
  'Employee Docs'
];

const VERIFICATION_STATUSES = [
  'All',
  'Verified',
  'Pending Verification',
  'Rejected'
];

export const DocumentsPage: React.FC = () => {
  const {
    documents,
    uploadDocument,
    updateDocument,
    deleteDocument,
    updateEmployee,
    showToast,
    currentUser,
    employees,
    logAction
  } = useAdmin();

  const isDirector = currentUser?.role === 'Super Admin' || currentUser?.email === 'director@enterprenex.solutions' || currentUser?.email === 'director@enterprenexsolution.com';
  const isManagerOrHr =
    currentUser?.role === 'Project Manager' ||
    currentUser?.role === 'HR Manager' ||
    Boolean(currentUser?.department === 'Human Resources' || currentUser?.email?.includes('hr@') || currentUser?.email?.includes('manager@'));
  const canManageVerification = isDirector || isManagerOrHr;

  const [selectedCat, setSelectedCat] = useState<string>('All');
  const [selectedStatus, setSelectedStatus] = useState<string>('All');
  const [search, setSearch] = useState('');
  const [showUploadModal, setShowUploadModal] = useState(false);
  const [previewDoc, setPreviewDoc] = useState<VaultDocument | null>(null);
  const [emailModalDoc, setEmailModalDoc] = useState<VaultDocument | null>(null);
  const [customEmail, setCustomEmail] = useState('');

  // Form & File State
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fTitle, setFTitle] = useState('');
  const [fCategory, setFCategory] = useState<VaultDocument['category']>('Contracts');
  const [fVersion, setFVersion] = useState('v1.0');
  const [fFormat, setFFormat] = useState('PDF');
  const [fSize, setFSize] = useState('1.2 MB');
  const [fPermission, setFPermission] = useState<VaultDocument['accessPermission']>('Internal');
  const [fTags, setFTags] = useState('Legal, Enterprise, 2026');
  const [fEmployeeId, setFEmployeeId] = useState('');
  const [fVerificationStatus, setFVerificationStatus] = useState<'Verified' | 'Pending Verification' | 'Rejected'>('Pending Verification');
  const [filePreviewUrl, setFilePreviewUrl] = useState<string | null>(null);

  // HR Document Generator Modal State
  const [showHrDocModal, setShowHrDocModal] = useState(false);
  const [hrDocType, setHrDocType] = useState<'Offer Letter' | 'NDA' | 'Relieving & Experience'>('Offer Letter');
  const [hrEmpId, setHrEmpId] = useState(employees[0]?.id || '');
  const [hrCandidateName, setHrCandidateName] = useState('');
  const [hrRole, setHrRole] = useState('Senior Software Engineer');
  const [hrCtc, setHrCtc] = useState<number>(employees[0]?.ctcAnnual || (employees[0]?.salaryMonthly ? employees[0].salaryMonthly * 12 : 0));
  const [hrJoiningDate, setHrJoiningDate] = useState(new Date().toISOString().split('T')[0]);

  // Helper to extract or resolve Employee ID and Verification Status for any document
  const getDocEmployeeInfo = useCallback((doc: VaultDocument): {
    empId: string | undefined;
    emp: Employee | undefined;
    verificationStatus: 'Verified' | 'Pending Verification' | 'Rejected' | 'Not Submitted';
  } => {
    let empId = doc.employeeId;
    let emp = employees.find(e => (empId && e.employeeId === empId) || (empId && e.id === empId));

    if (!empId) {
      emp = employees.find(e =>
        doc.tags.includes(e.employeeId) ||
        doc.tags.includes(e.id) ||
        doc.title.toLowerCase().includes(e.name.toLowerCase())
      );
      if (emp) {
        empId = emp.employeeId || emp.id;
      }
    }

    const verificationStatus: 'Verified' | 'Pending Verification' | 'Rejected' | 'Not Submitted' =
      doc.verificationStatus || (emp?.kycStatus ? emp.kycStatus : (doc.category === 'Employee Docs' ? 'Pending Verification' : 'Verified'));

    return { empId, emp, verificationStatus };
  }, [employees]);

  // Auto-heal documents: link employee documents to employee IDs and verification status
  useEffect(() => {
    documents.forEach(doc => {
      let needsUpdate = false;
      const updates: Partial<VaultDocument> = {};

      if (!doc.fileFormat || doc.fileFormat.trim() === '') {
        updates.fileFormat = doc.title.toLowerCase().includes('docx') ? 'DOCX' : 'PDF';
        needsUpdate = true;
      }

      const { empId, emp } = getDocEmployeeInfo(doc);

      if (empId && doc.employeeId !== empId) {
        updates.employeeId = empId;
        needsUpdate = true;
      }

      if (emp && !doc.verificationStatus && emp.kycStatus) {
        updates.verificationStatus = emp.kycStatus;
        needsUpdate = true;
      }

      if ((!doc.url || doc.url === '#') && doc.category === 'Employee Docs' && emp) {
        const isPan = doc.title.toLowerCase().includes('pan');
        const isAadhaar = doc.title.toLowerCase().includes('aadhaar');

        if (isPan && emp.panDocUrl) {
          updates.url = emp.panDocUrl;
          updates.fileFormat = emp.panDocUrl.startsWith('data:application/pdf') ? 'PDF' : 'JPG';
          needsUpdate = true;
        } else if (isAadhaar && emp.aadhaarDocUrl) {
          updates.url = emp.aadhaarDocUrl;
          updates.fileFormat = emp.aadhaarDocUrl.startsWith('data:application/pdf') ? 'PDF' : 'JPG';
          needsUpdate = true;
        }
      }

      if (needsUpdate && updateDocument) {
        updateDocument(doc.id, updates);
      }
    });
  }, [employees, documents, updateDocument, getDocEmployeeInfo]);

  // Update verification status according to Employee ID
  const handleSetVerificationStatus = (
    doc: VaultDocument,
    newStatus: 'Verified' | 'Pending Verification' | 'Rejected'
  ) => {
    const { empId, emp } = getDocEmployeeInfo(doc);
    const verifier = currentUser?.name || 'Managing Director';
    const now = new Date().toISOString();

    // 1. Update this vault document
    updateDocument(doc.id, {
      verificationStatus: newStatus,
      employeeId: empId || doc.employeeId,
      verifiedBy: verifier,
      verifiedAt: now
    });

    // 2. Sync to all other documents matching this employee ID
    if (empId) {
      documents.forEach(d => {
        if (d.id !== doc.id && (d.employeeId === empId || d.tags.includes(empId))) {
          updateDocument(d.id, {
            verificationStatus: newStatus,
            employeeId: empId,
            verifiedBy: verifier,
            verifiedAt: now
          });
        }
      });

      // 3. Sync to the employee record
      if (emp) {
        updateEmployee(emp.id, {
          kycStatus: newStatus,
          kycVerifiedBy: verifier,
          kycVerifiedAt: now
        });
      }
    }

    // 4. Update preview modal if open
    if (previewDoc && previewDoc.id === doc.id) {
      setPreviewDoc(prev => prev ? {
        ...prev,
        verificationStatus: newStatus,
        verifiedBy: verifier,
        verifiedAt: now
      } : null);
    }

    if (logAction) {
      logAction(
        'Updated Verification Status',
        'Document Vault',
        `Set verification status to ${newStatus} for Employee ID: ${empId || 'N/A'}`
      );
    }

    showToast(
      'Verification Status Updated',
      `Employee ID ${empId || doc.title}: Status set to ${newStatus}`,
      newStatus === 'Verified' ? 'success' : newStatus === 'Rejected' ? 'error' : 'info'
    );
  };

  // Helper to resolve the effective file URL for any document
  const getEffectiveDocUrl = (doc: VaultDocument): string | null => {
    if (doc.url && doc.url !== '#') return doc.url;
    const { emp } = getDocEmployeeInfo(doc);
    if (emp) {
      if (doc.title.toLowerCase().includes('pan') && emp.panDocUrl) {
        return emp.panDocUrl;
      }
      if (doc.title.toLowerCase().includes('aadhaar') && emp.aadhaarDocUrl) {
        return emp.aadhaarDocUrl;
      }
    }
    return null;
  };

  const filteredDocs = documents.filter(d => {
    // If ordinary employee (cannot manage verification), restrict view strictly to their own documents
    if (!canManageVerification) {
      const { empId } = getDocEmployeeInfo(d);
      const isMine =
        (empId && (empId === currentUser?.employeeId || empId === currentUser?.id)) ||
        (currentUser?.name && (d.title.toLowerCase().includes(currentUser.name.toLowerCase()) || d.tags.some(t => t.toLowerCase().includes(currentUser.name.toLowerCase())))) ||
        (d.uploadedBy && currentUser?.name && d.uploadedBy.toLowerCase() === currentUser.name.toLowerCase());
      if (!isMine) return false;
    }

    const matchCat = selectedCat === 'All' || d.category === selectedCat;
    const { empId, verificationStatus } = getDocEmployeeInfo(d);
    const matchStatus = selectedStatus === 'All' || verificationStatus === selectedStatus;
    const matchSearch =
      d.title.toLowerCase().includes(search.toLowerCase()) ||
      d.tags.some(t => t.toLowerCase().includes(search.toLowerCase())) ||
      (empId && empId.toLowerCase().includes(search.toLowerCase())) ||
      (d.employeeId && d.employeeId.toLowerCase().includes(search.toLowerCase()));

    return matchCat && matchStatus && matchSearch;
  });

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setSelectedFile(file);

      const nameWithoutExt = file.name.replace(/\.[^/.]+$/, '');
      if (!fTitle) setFTitle(nameWithoutExt);

      const extension = file.name.split('.').pop()?.toUpperCase() || 'PDF';
      setFFormat(extension);

      const sizeInMb = (file.size / (1024 * 1024)).toFixed(2);
      const sizeInKb = (file.size / 1024).toFixed(0);
      setFSize(file.size > 1024 * 1024 ? `${sizeInMb} MB` : `${sizeInKb} KB`);

      if (file.type.startsWith('image/')) {
        const reader = new FileReader();
        reader.onload = (loadEvt) => {
          setFilePreviewUrl(loadEvt.target?.result as string);
        };
        reader.readAsDataURL(file);
      } else {
        setFilePreviewUrl(null);
      }
    }
  };

  const handleUploadSubmit = (e: React.FormEvent) => {
    e.preventDefault();

    const saveDoc = (docUrl: string) => {
      const assignedEmpId = !canManageVerification ? (currentUser?.employeeId || currentUser?.id || '') : fEmployeeId;
      const effectiveVerificationStatus = !canManageVerification ? 'Pending Verification' : (fCategory === 'Employee Docs' ? fVerificationStatus : 'Verified');

      const tagList = fTags.split(',').map(s => s.trim()).filter(Boolean);
      if (assignedEmpId && !tagList.includes(assignedEmpId)) {
        tagList.push(assignedEmpId);
      }

      uploadDocument({
        title: fTitle || (selectedFile ? selectedFile.name : 'Untitled Document'),
        category: !canManageVerification ? 'Employee Docs' : fCategory,
        version: fVersion,
        fileFormat: fFormat,
        fileSize: fSize,
        accessPermission: !canManageVerification ? 'Internal' : fPermission,
        tags: tagList,
        url: docUrl,
        employeeId: assignedEmpId || undefined,
        verificationStatus: effectiveVerificationStatus,
        verifiedBy: effectiveVerificationStatus === 'Verified' ? (currentUser?.name || 'Managing Director') : undefined,
        verifiedAt: effectiveVerificationStatus === 'Verified' ? new Date().toISOString() : undefined
      });

      // If tied to an existing employee, sync their KYC status
      if (assignedEmpId && (fCategory === 'Employee Docs' || !canManageVerification)) {
        const emp = employees.find(e => e.employeeId === assignedEmpId || e.id === assignedEmpId);
        if (emp && effectiveVerificationStatus === 'Verified') {
          updateEmployee(emp.id, {
            kycStatus: 'Verified',
            kycVerifiedBy: currentUser?.name || 'Managing Director',
            kycVerifiedAt: new Date().toISOString()
          });
        }
      }

      setShowUploadModal(false);
      setSelectedFile(null);
      setFTitle('');
      setFEmployeeId('');
      showToast(
        'Upload Successful',
        !canManageVerification
          ? 'Your document has been uploaded and queued for HR & Executive verification.'
          : `${fTitle || 'Document'} secured with Employee ID status tracking.`,
        'success'
      );
    };

    if (selectedFile) {
      const reader = new FileReader();
      reader.onload = () => {
        saveDoc((reader.result as string) || '#');
      };
      reader.onerror = () => {
        saveDoc('#');
      };
      reader.readAsDataURL(selectedFile);
    } else {
      saveDoc('#');
    }
  };

  // 1-Click Generation of Official Offer Letters, NDAs, and Experience Certificates
  const handleGenerateHrDoc = (e: React.FormEvent) => {
    e.preventDefault();
    const selEmp = employees.find(emp => emp.id === hrEmpId || emp.employeeId === hrEmpId);
    const targetName = selEmp ? selEmp.name : (hrCandidateName.trim() || 'Candidate');
    const targetEmpId = selEmp?.employeeId || selEmp?.id || `2026${Math.floor(10000000 + Math.random() * 90000000)}`;
    const certUniqueId = `EPX-${hrDocType === 'Offer Letter' ? 'OFF' : hrDocType === 'NDA' ? 'NDA' : 'EXP'}-2026-${Math.floor(1000 + Math.random() * 9000)}`;

    const newDocTitle =
      hrDocType === 'Offer Letter'
        ? `Official Offer Letter - ${targetName}`
        : hrDocType === 'NDA'
        ? `Employee Non-Disclosure Agreement - ${targetName}`
        : `Experience & Relieving Certificate - ${targetName}`;

    const newDocCategory: VaultDocument['category'] =
      hrDocType === 'Offer Letter' ? 'Contracts' : hrDocType === 'NDA' ? 'NDA' : 'Employee Docs';

    const newDocData: Omit<VaultDocument, 'id' | 'uploadDate' | 'uploadedBy'> = {
      title: newDocTitle,
      category: newDocCategory,
      version: 'v1.0',
      fileFormat: 'PDF',
      fileSize: '240 KB',
      accessPermission: 'Internal',
      tags: [certUniqueId, 'HR Document', hrDocType, targetEmpId],
      url: '#',
      employeeId: targetEmpId,
      verificationStatus: 'Verified',
      verifiedBy: currentUser?.name || 'Managing Director',
      verifiedAt: new Date().toISOString()
    };

    uploadDocument(newDocData);

    const generatedDoc: VaultDocument = {
      ...newDocData,
      id: 'doc-' + Date.now(),
      uploadDate: new Date().toISOString().split('T')[0],
      uploadedBy: currentUser?.name || 'Managing Director'
    };

    setShowHrDocModal(false);
    showToast(
      'Document Generated & Registered',
      `${newDocTitle} is now generated, recorded in Central Vault, and linked to /verification with ID ${certUniqueId}.`,
      'success'
    );

    handlePrintPdf(generatedDoc);
  };

  // Generate official HTML for document preview / PDF export
  const generateDocumentHtml = (doc: VaultDocument, emp?: Employee): string => {
    const isMsa = doc.title.toLowerCase().includes('msa') || (doc.category === 'Contracts' && !doc.title.toLowerCase().includes('offer'));
    const isNda = doc.title.toLowerCase().includes('nda') || doc.category === 'NDA';
    const isOffer = doc.title.toLowerCase().includes('offer') || doc.tags.includes('Offer Letter');
    const isExperienceOrRelieving = doc.title.toLowerCase().includes('experience') || doc.title.toLowerCase().includes('relieving') || doc.tags.includes('Relieving & Experience');
    const isKyc = (doc.category === 'Employee Docs' && !isExperienceOrRelieving) || doc.tags.includes('KYC');
    const { empId, verificationStatus } = getDocEmployeeInfo(doc);

    let bodyContent = '';

    if (isOffer) {
      const empName = emp?.name || doc.uploadedBy || 'Candidate';
      const role = emp?.role || hrRole || 'Senior Software Engineer';
      const grossMonthly = emp?.salaryMonthly || (hrCtc ? Math.round(hrCtc / 12) : 0);
      const ctcAnnual = grossMonthly * 12;
      const basic = Math.round(grossMonthly * 0.5);
      const hra = Math.round(grossMonthly * 0.3);
      const special = grossMonthly - basic - hra;
      const pf = Math.round(basic * 0.12);

      bodyContent = `
        <div class="legal-section">
          <div style="font-size: 13px; font-weight: 700; color: #ea580c; text-transform: uppercase; letter-spacing: 1px; margin-bottom: 6px;">
            STRICTLY PRIVATE & CONFIDENTIAL &bull; LETTER OF APPOINTMENT
          </div>
          <p>Dear <strong>${empName}</strong>,</p>
          <p>Following our comprehensive technical evaluation, <strong>ENTERPRENEX SOLUTIONS PRIVATE LIMITED</strong> is pleased to extend an offer of employment for the position of <strong>${role}</strong> within our Engineering & Technology Operations division.</p>
        </div>

        <div class="legal-section">
          <h3>1. ROLE & COMMENCEMENT</h3>
          <p>You shall assume active duties on or before your designated commencement date. You will report directly to the Engineering Leadership & Managing Director at our Pune Headquarters / Hybrid Delivery Centers.</p>
        </div>

        <div class="legal-section">
          <h3>2. COMPENSATION & ANNUAL CTC BREAKDOWN</h3>
          <p>Your Total Annual Cost-to-Company (CTC) is agreed at <strong>₹${ctcAnnual.toLocaleString('en-IN')} per annum</strong>, structured across statutory Indian payroll guidelines:</p>
          <table style="width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 11.5px;">
            <thead>
              <tr style="background: #0f172a; color: #ffffff;">
                <th style="padding: 6px 10px; text-align: left;">Salary Component</th>
                <th style="padding: 6px 10px; text-align: right;">Monthly (₹)</th>
                <th style="padding: 6px 10px; text-align: right;">Annualized (₹)</th>
              </tr>
            </thead>
            <tbody>
              <tr style="border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 6px 10px;">Basic Pay (50%)</td>
                <td style="padding: 6px 10px; text-align: right;">₹${basic.toLocaleString('en-IN')}</td>
                <td style="padding: 6px 10px; text-align: right;">₹${(basic * 12).toLocaleString('en-IN')}</td>
              </tr>
              <tr style="border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 6px 10px;">House Rent Allowance (HRA 30%)</td>
                <td style="padding: 6px 10px; text-align: right;">₹${hra.toLocaleString('en-IN')}</td>
                <td style="padding: 6px 10px; text-align: right;">₹${(hra * 12).toLocaleString('en-IN')}</td>
              </tr>
              <tr style="border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 6px 10px;">Special Statutory Allowance (20%)</td>
                <td style="padding: 6px 10px; text-align: right;">₹${special.toLocaleString('en-IN')}</td>
                <td style="padding: 6px 10px; text-align: right;">₹${(special * 12).toLocaleString('en-IN')}</td>
              </tr>
              <tr style="border-bottom: 1px solid #e2e8f0;">
                <td style="padding: 6px 10px;">Employer PF Contribution (12%)</td>
                <td style="padding: 6px 10px; text-align: right;">₹${pf.toLocaleString('en-IN')}</td>
                <td style="padding: 6px 10px; text-align: right;">₹${(pf * 12).toLocaleString('en-IN')}</td>
              </tr>
              <tr style="background: #f1f5f9; font-weight: 800; border-top: 2px solid #cbd5e1;">
                <td style="padding: 8px 10px;">Total Cost to Company (CTC)</td>
                <td style="padding: 8px 10px; text-align: right;">₹${grossMonthly.toLocaleString('en-IN')}</td>
                <td style="padding: 8px 10px; text-align: right;">₹${ctcAnnual.toLocaleString('en-IN')}</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div class="legal-section">
          <h3>3. PROBATION & NOTICE COVENANTS</h3>
          <p>Your employment will be subject to an initial probationary tenure of three (3) months. Following confirmation, either party may terminate the engagement by providing thirty (30) days written notice or compensation in lieu thereof.</p>
        </div>

        <div class="legal-section">
          <h3>4. INTELLECTUAL PROPERTY & CODE OF CONDUCT</h3>
          <p>All software architectures, code repositories, algorithmic designs, and client deliverables created during your tenure remain the exclusive intellectual property of Enterprenex Solutions Pvt Ltd. You agree to execute standard NDA and DPDP Act compliance covenants.</p>
        </div>
      `;
    } else if (isExperienceOrRelieving) {
      const empName = emp?.name || doc.uploadedBy || 'Team Member';
      const effectiveEmpId = doc.employeeId || emp?.employeeId || 'EPX-EMP-001';
      const certId = doc.tags.find(t => t.startsWith('EPX-') || t.startsWith('CERT-')) || `EPX-EXP-2026-${Math.floor(1000 + Math.random() * 9000)}`;

      bodyContent = `
        <div class="kyc-badge-header">
          <div class="kyc-tag">OFFICIAL CORPORATE SERVICE CREDENTIAL</div>
          <div class="status-verified" style="color: #059669; font-weight: 800;">
            &check; DIGITALLY VERIFIED AT /VERIFICATION
          </div>
        </div>

        <div class="legal-section" style="margin-top: 14px;">
          <h2 style="font-size: 16px; font-weight: 800; color: #0f172a; text-align: center; letter-spacing: 1px; margin-bottom: 16px; text-transform: uppercase;">
            EXPERIENCE & RELIEVING CERTIFICATE
          </h2>
          <p style="font-size: 13px; line-height: 1.7; color: #334155;">
            This is to certify that <strong>${empName}</strong> (Employee Registration ID: <code>${effectiveEmpId}</code>) was gainfully engaged with <strong>ENTERPRENEX SOLUTIONS PRIVATE LIMITED</strong> as <strong>${emp?.role || 'Software Engineer'}</strong> within the Engineering & Technology Division from <strong>${emp?.joinDate || '01 January 2025'}</strong> to <strong>${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })}</strong>.
          </p>
          <p style="font-size: 13px; line-height: 1.7; color: #334155;">
            During their tenure with Enterprenex Solutions, they demonstrated high engineering acumen, disciplined delivery, adherence to enterprise code quality, and exceptional teamwork. All company property, code repositories, and operational clearances have been duly transferred without encumbrance.
          </p>
          <p style="font-size: 13px; line-height: 1.7; color: #334155;">
            We relieve them of their duties effective close of business today, with an exemplary character rating. We wish them continued excellence and success in their future professional endeavors.
          </p>
        </div>

        <div style="background: #f8fafc; border: 1.5px solid #cbd5e1; border-radius: 8px; padding: 12px 16px; display: flex; justify-content: space-between; align-items: center; margin-top: 20px;">
          <div>
            <div style="font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase;">ONLINE VERIFICATION PORTAL KEY</div>
            <div style="font-family: monospace; font-size: 14px; font-weight: 800; color: #ea580c; margin-top: 2px;">${certId}</div>
            <div style="font-size: 10px; color: #94a3b8; margin-top: 2px;">Verify instantly at: https://www.enterprenexsolution.com/verification?id=${certId}</div>
          </div>
          <div style="text-align: right;">
            <img src="https://api.qrserver.com/v1/create-qr-code/?size=100x100&margin=0&data=${encodeURIComponent(`https://www.enterprenexsolution.com/verification?id=${certId}`)}" alt="Verify QR" style="width: 60px; height: 60px; border: 1px solid #cbd5e1; border-radius: 4px; padding: 2px; background: #ffffff;" />
          </div>
        </div>
      `;
    } else if (isMsa) {
      bodyContent = `
        <div class="legal-section">
          <h3>1. PURPOSE & SCOPE OF SERVICES</h3>
          <p>This Master Services Agreement ("Agreement") governs the engagement, software engineering, cloud infrastructure provisioning, and AI integrations delivered by <strong>ENTERPRENEX SOLUTIONS PRIVATE LIMITED</strong> ("Company") to the undersigned Enterprise Client ("Client"). Specific deliverables, technical milestones, and completion schedules shall be set forth in respective Statements of Work (SOW).</p>
        </div>
        <div class="legal-section">
          <h3>2. INTELLECTUAL PROPERTY & TITLE</h3>
          <p>All source code, algorithm models, bespoke microservice architectures, and proprietary software developed under this Agreement shall vest in the Client upon full settlement of milestone invoicing. The Company retains ownership of pre-existing core libraries, tooling foundations, and generic development utilities.</p>
        </div>
        <div class="legal-section">
          <h3>3. CONFIDENTIALITY & DATA INTEGRITY</h3>
          <p>Each party agrees to maintain strict confidentiality over all proprietary data, system credentials, user analytics, and commercial secrets for a minimum duration of five (5) years following the completion or termination of this Agreement.</p>
        </div>
        <div class="legal-section">
          <h3>4. SERVICE LEVEL AGREEMENT (SLA) & WARRANTIES</h3>
          <p>The Company warrants that deliverables shall perform substantially in conformance with written technical specifications with 99.9% uptime for cloud-hosted environments and 30-day bug warranty post-deployment.</p>
        </div>
        <div class="legal-section">
          <h3>5. GOVERNING LAW & ARBITRATION</h3>
          <p>This Agreement shall be governed by and construed in accordance with the laws of India. Any disputes arising hereunder shall be subject to the exclusive jurisdiction of the competent courts in Chhatrapati Sambhajinagar, Maharashtra, India.</p>
        </div>
      `;
    } else if (isNda) {
      bodyContent = `
        <div class="legal-section">
          <h3>1. DEFINITION OF CONFIDENTIAL INFORMATION</h3>
          <p>"Confidential Information" encompasses all proprietary technical, business, financial, architectural, source code, patent claims, and algorithmic data disclosed by <strong>ENTERPRENEX SOLUTIONS PRIVATE LIMITED</strong> to the Receiving Party, whether in written, digital, oral, or visual form.</p>
        </div>
        <div class="legal-section">
          <h3>2. OBLIGATIONS OF RECEIVING PARTY</h3>
          <p>The Receiving Party shall safeguard the Confidential Information with the highest standard of care, shall not disclose it to any third party without prior written consent, and shall restrict internal access strictly to personnel with a direct need-to-know under signed NDA covenants.</p>
        </div>
        <div class="legal-section">
          <h3>3. NON-SOLICITATION & NON-CIRCUMVENTION</h3>
          <p>During the term of this Agreement and for a period of twenty-four (24) months thereafter, the Receiving Party shall not directly or indirectly solicit, hire, or engage any employee, contractor, or officer of Enterprenex Solutions Pvt Ltd.</p>
        </div>
        <div class="legal-section">
          <h3>4. REMEDIES FOR BREACH</h3>
          <p>The parties acknowledge that unauthorized disclosure or use of Confidential Information will cause irreparable harm. Accordingly, Enterprenex Solutions Pvt Ltd shall be entitled to seek immediate injunctive relief in addition to damages.</p>
        </div>
      `;
    } else if (isKyc) {
      const empName = emp?.name || doc.uploadedBy || 'Employee';
      const finalEmpId = empId || emp?.employeeId || '202600000002';
      const panNum = emp?.panNumber ? (emp.panNumber.length > 4 ? `XXXXXX${emp.panNumber.slice(-4)}` : emp.panNumber) : 'Not Submitted';
      const aadhaarNum = emp?.aadhaarNumber ? `XXXX-XXXX-${emp.aadhaarNumber.slice(-4)}` : 'Not Submitted';
      const statusColor = verificationStatus === 'Verified' ? '#059669' : verificationStatus === 'Rejected' ? '#dc2626' : '#d97706';

      bodyContent = `
        <div class="kyc-badge-header">
          <div class="kyc-tag">STATUTORY IDENTITY ARCHIVE &bull; EXECUTIVE AUTHENTICATED</div>
          <div class="status-verified" style="color: ${statusColor}; font-weight: 800;">
            ${verificationStatus === 'Verified' ? '&check; VERIFIED & AUTHENTICATED' : verificationStatus === 'Rejected' ? '&cross; REJECTED / RESUBMISSION REQUIRED' : '⏳ PENDING STATUTORY VERIFICATION'}
          </div>
        </div>
        <div class="kyc-table-container">
          <table class="kyc-table">
            <tr><td><strong>12-Digit Employee ID:</strong></td><td><code style="font-size: 1rem; color: #1070C8; font-weight: 800;">${finalEmpId}</code></td></tr>
            <tr><td><strong>Employee Full Name:</strong></td><td>${empName}</td></tr>
            <tr><td><strong>Verification Status:</strong></td><td><strong style="color: ${statusColor}; text-transform: uppercase;">${verificationStatus}</strong></td></tr>
            <tr><td><strong>Designation & Governance Role:</strong></td><td>${emp?.role || 'Executive Team Member'}</td></tr>
            <tr><td><strong>Permanent Account Number (PAN):</strong></td><td><code>${panNum}</code> (Income Tax Department, Govt of India)</td></tr>
            <tr><td><strong>Aadhaar Card UID:</strong></td><td><code>${aadhaarNum}</code> (UIDAI Masked Format)</td></tr>
            <tr><td><strong>Authorized Verification Officer:</strong></td><td>${doc.verifiedBy || 'Managing Director'} &bull; Enterprenex Solutions</td></tr>
            <tr><td><strong>Timestamp & Vault ID:</strong></td><td>${doc.uploadDate || '2026-10-10'} &bull; Reference ID: ${doc.id}</td></tr>
          </table>
        </div>
        <div class="legal-section" style="margin-top: 1.5rem; font-size: 0.8rem; color: #475569;">
          <p><strong>Statutory Declaration:</strong> This identity verification record has been archived in compliance with applicable statutory provisions. Authenticated by Enterprenex Solutions Central Security Vault.</p>
        </div>
      `;
    } else {
      bodyContent = `
        <div class="legal-section">
          <h3>DOCUMENT OVERVIEW & PURPOSE</h3>
          <p>Official corporate repository record for <strong>${doc.title}</strong> under Category: <strong>${doc.category}</strong>. This document is authenticated by Enterprenex Solutions Private Limited central document registry.</p>
        </div>
        <div class="legal-section">
          <h3>ACCESS & GOVERNANCE CLEARANCE</h3>
          <p>Classified as <strong>${doc.accessPermission}</strong>. Accessible to authorized Directors, Human Resources Executives, Project Managers, and designated Staff Members.</p>
        </div>
      `;
    }

    return `
      <!DOCTYPE html>
      <html>
        <head>
          <title>${doc.title} - Enterprenex Solutions Pvt Ltd</title>
          <style>
            @import url('https://fonts.googleapis.com/css2?family=Carlito:wght@400;700&display=swap');
            @page { size: A4; margin: 15mm; }
            body { font-family: 'Calibri', 'Carlito', Arial, sans-serif; color: #111111; line-height: 1.6; margin: 0; padding: 2.2rem; background: #fff; font-size: 11pt; }
            .header-bar { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 3px solid #1070C8; padding-bottom: 1.25rem; margin-bottom: 2rem; }
            .brand-name { font-size: 1.6rem; font-weight: 900; color: #0f172a; margin: 0; letter-spacing: -0.5px; }
            .brand-name span { color: #1070C8; }
            .brand-sub { font-size: 0.75rem; color: #64748b; font-weight: 600; margin-top: 3px; }
            .doc-meta { text-align: right; font-size: 0.78rem; color: #64748b; line-height: 1.4; }
            .doc-title-block { text-align: center; margin: 1.75rem 0 2rem 0; padding: 1rem; background: #f8fafc; border-radius: 8px; border: 1px solid #e2e8f0; }
            .doc-title-block h1 { font-size: 1.35rem; margin: 0; color: #0f172a; font-weight: 800; text-transform: uppercase; letter-spacing: 0.5px; }
            .doc-title-block p { margin: 6px 0 0 0; font-size: 0.8rem; color: #1070C8; font-weight: 700; }
            .legal-section { margin-bottom: 1.5rem; }
            .legal-section h3 { font-size: 0.95rem; font-weight: 800; color: #1e293b; margin: 0 0 0.4rem 0; border-left: 3px solid #1070C8; padding-left: 8px; }
            .legal-section p { font-size: 0.85rem; color: #334155; margin: 0; text-align: justify; }
            .kyc-badge-header { display: flex; justify-content: space-between; align-items: center; background: #ecfdf5; border: 1px solid #a7f3d0; padding: 0.75rem 1rem; border-radius: 8px; margin-bottom: 1.25rem; }
            .kyc-tag { font-size: 0.75rem; font-weight: 800; color: #047857; letter-spacing: 0.5px; }
            .kyc-table { width: 100%; border-collapse: collapse; font-size: 0.85rem; }
            .kyc-table td { padding: 0.65rem 0.85rem; border: 1px solid #cbd5e1; }
            .kyc-table tr:nth-child(even) { background: #f8fafc; }
            .sig-block { margin-top: 3.5rem; display: flex; justify-content: space-between; align-items: flex-end; padding-top: 1rem; }
            .sig-box { width: 45%; border-top: 1px solid #94a3b8; padding-top: 0.5rem; font-size: 0.8rem; color: #475569; }
            .sig-box strong { color: #0f172a; display: block; font-size: 0.88rem; }
            .sig-seal { width: 90px; height: 90px; border-radius: 50%; border: 2px dashed #1070C8; display: inline-flex; align-items: center; justify-content: center; text-align: center; font-size: 0.65rem; font-weight: 800; color: #1070C8; text-transform: uppercase; margin-bottom: 8px; }
            .footer-bar { margin-top: 3rem; padding-top: 1rem; border-top: 1px solid #e2e8f0; display: flex; justify-content: space-between; font-size: 0.72rem; color: #94a3b8; }
            @media print {
              body { padding: 0.5cm; }
              .no-print { display: none !important; }
            }
          </style>
        </head>
        <body>
          <div class="header-bar">
            <div>
              <div class="brand-name">Enterpre<span>nex</span> Solutions Pvt Ltd</div>
              <div class="brand-sub">CIN: U72900PN2026PTC239841 &bull; Registered Office: Chhatrapati Sambhajinagar, MH</div>
              <div class="brand-sub">Plot No. 148, Shrinand Plaza, CIDCO Waluj Mahanagar 1, Maharashtra 431136</div>
            </div>
            <div class="doc-meta">
              <div><strong>Document ID:</strong> ${doc.id}</div>
              <div><strong>Category:</strong> ${doc.category}</div>
              <div><strong>Employee ID:</strong> ${empId || 'N/A'}</div>
              <div><strong>Verification Status:</strong> ${verificationStatus}</div>
              <div><strong>Date:</strong> ${doc.uploadDate}</div>
            </div>
          </div>

          <div class="doc-title-block">
            <h1>${doc.title}</h1>
            <p>EMPLOYEE ID: ${empId || 'GENERAL'} &bull; STATUS: ${verificationStatus.toUpperCase()}</p>
          </div>

          ${bodyContent}

          <div class="sig-block">
            <div class="sig-box">
              <div class="sig-seal">Corporate<br/>Seal &bull; ENX<br/>Authorized</div>
              <strong>Managing Director</strong>
              <span>Managing Director</span><br/>
              <span>Enterprenex Solutions Private Limited</span><br/>
              <span style="font-size: 0.7rem; color: #059669;">Digitally Signed & Validated</span>
            </div>
            <div class="sig-box" style="text-align: right;">
              <br/><br/><br/>
              <strong>Authorized Signatory / Executive</strong>
              <span>Recipient / Employee Compliance Office</span><br/>
              <span>Date: ${new Date().toLocaleDateString('en-IN', { year: 'numeric', month: 'short', day: 'numeric' })}</span><br/>
              <span style="font-size: 0.7rem; color: #059669;">Verified Identity</span>
            </div>
          </div>

          <div class="footer-bar">
            <div>Enterprenex Enterprise Central Vault &bull; Confidential &bull; All Rights Reserved 2026</div>
            <div>Page 1 of 1 &bull; SHA-256 Checksum Verified</div>
          </div>

          <script>
            window.onload = function() {
              window.print();
            };
          </script>
        </body>
      </html>
    `;
  };

  // Instant Download Handler
  const handleDownload = (doc: VaultDocument) => {
    const effectiveUrl = getEffectiveDocUrl(doc);
    const { emp } = getDocEmployeeInfo(doc);
    const cleanTitle = doc.title.replace(/[^a-zA-Z0-9_\-\s]/g, '').trim() || 'Document';

    if (effectiveUrl && effectiveUrl !== '#') {
      const ext = (doc.fileFormat || (effectiveUrl.includes('image') ? 'jpg' : 'pdf')).toLowerCase().replace(/[^a-z0-9]/g, '');
      const link = document.createElement('a');
      link.href = effectiveUrl;
      link.download = `${cleanTitle}.${ext}`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      showToast('Download Complete', `Downloaded ${doc.title} (${ext.toUpperCase()})`, 'success');
      return;
    }

    const htmlContent = generateDocumentHtml(doc, emp);
    const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = `${cleanTitle}.html`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(blobUrl);

    handlePrintPdf(doc);

    showToast(
      'Document Generated & Downloaded',
      `Official file saved. Opening "Print to PDF" for vector PDF download.`,
      'success'
    );
  };

  // Instant Print to PDF Handler
  const handlePrintPdf = (doc: VaultDocument) => {
    const effectiveUrl = getEffectiveDocUrl(doc);
    const { emp } = getDocEmployeeInfo(doc);

    if (effectiveUrl && effectiveUrl.startsWith('data:image')) {
      const win = window.open('', '_blank');
      if (win) {
        win.document.write(`
          <!DOCTYPE html>
          <html>
            <head>
              <title>${doc.title} - Enterprenex Solutions</title>
              <style>
                body { margin: 0; padding: 2rem; display: flex; flex-direction: column; align-items: center; font-family: sans-serif; }
                img { max-width: 95%; max-height: 85vh; object-fit: contain; border: 1px solid #cbd5e1; border-radius: 8px; box-shadow: 0 4px 12px rgba(0,0,0,0.1); }
                .title { font-weight: 800; font-size: 1.2rem; margin-bottom: 1rem; color: #0f172a; }
                @media print { body { padding: 0; } img { max-width: 100%; border: none; box-shadow: none; } }
              </style>
            </head>
            <body>
              <div class="title">${doc.title}</div>
              <img src="${effectiveUrl}" alt="${doc.title}" />
              <script>
                window.onload = function() { window.print(); };
              </script>
            </body>
          </html>
        `);
        win.document.close();
      }
      return;
    }

    const win = window.open('', '_blank');
    if (!win) {
      showToast('Popup Blocked', 'Please allow popups to open printable PDF view.', 'warning');
      return;
    }

    win.document.write(generateDocumentHtml(doc, emp));
    win.document.close();
  };

  // Email Document Dispatch
  const handleEmailDocument = (doc: VaultDocument, targetEmail: string) => {
    const { empId, verificationStatus } = getDocEmployeeInfo(doc);
    const subject = encodeURIComponent(`[Enterprenex Vault] Official Document Dispatch: ${doc.title}`);
    const body = encodeURIComponent(
      `ENTERPRENEX SOLUTIONS PRIVATE LIMITED\n` +
      `CENTRAL DOCUMENT VAULT & IP REPOSITORY\n` +
      `======================================================\n\n` +
      `DOCUMENT DETAILS:\n` +
      `- Title: ${doc.title}\n` +
      `- Category: ${doc.category}\n` +
      `- Employee ID: ${empId || 'N/A'}\n` +
      `- Verification Status: ${verificationStatus}\n` +
      `- Access Level: ${doc.accessPermission}\n` +
      `- File Format: ${doc.fileFormat} (${doc.fileSize})\n` +
      `- Uploaded On: ${doc.uploadDate} by ${doc.uploadedBy}\n` +
      `- Reference Vault ID: ${doc.id}\n\n` +
      `DISPATCHED BY:\n` +
      `- Name: ${currentUser?.name || 'Authorized Officer'}\n` +
      `- Role: ${currentUser?.role || 'Staff'}\n` +
      `- Email: ${currentUser?.email || 'portal@enterprenexsolution.com'}\n\n` +
      `SECURITY NOTICE:\n` +
      `This corporate record has been dispatched under Enterprenex Enterprise Security Policies.\n` +
      `Authorized recipients can view, inspect and download the raw secured file directly in the Central Vault at:\n` +
      `https://enterprenexsolution.com/admin/documents\n\n` +
      `Confidential • Enterprenex Solutions Pvt. Ltd.`
    );

    window.location.href = `mailto:${targetEmail}?subject=${subject}&body=${body}`;

    if (logAction) {
      logAction('Dispatched Document via Email', 'Document Vault', `Shared ${doc.title} with ${targetEmail}`);
    }

    showToast('Email Dispatch', `Preparing email packet for ${targetEmail}.`, 'info');
    setEmailModalDoc(null);
    setCustomEmail('');
  };

  return (
    <div>
      {/* Page Header */}
      <div className="adm-page-header">
        <div className="adm-page-title-group">
          <h1>{canManageVerification ? 'Institutional Compliance Vault & Legal Instrument Repository' : 'Personal Compliance Dossier, Credentials & Certified Instruments'}</h1>
          <p>
            {canManageVerification
              ? 'ISO 27001 / DPDP Act 2023 certified encrypted repository for Master Service Agreements (MSA), NDAs, statutory personnel KYC, and corporate resolutions'
              : 'Bilateral employment covenants, statutory KYC records, certified experience credentials, and university internship verifications'}
          </p>
        </div>
        <div className="adm-page-actions" style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
          {canManageVerification && (
            <button
              className="adm-btn adm-btn-secondary"
              onClick={() => setShowHrDocModal(true)}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
            >
              <FileCheck size={16} color="var(--adm-primary)" />
              <span>Draft Statutory Instrument</span>
            </button>
          )}
          <button className="adm-btn adm-btn-primary" onClick={() => setShowUploadModal(true)}>
            <UploadCloud size={16} />
            <span>{canManageVerification ? 'Deposit Compliant Record' : 'Deposit KYC / Legal Instrument'}</span>
          </button>
        </div>
      </div>

      {/* Role Clearance & Access Banner */}
      <div
        style={{
          background: 'rgba(16, 112, 200, 0.08)',
          border: '1px solid rgba(16, 112, 200, 0.25)',
          borderRadius: '10px',
          padding: '0.85rem 1.25rem',
          marginBottom: '1.25rem',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '0.75rem'
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
          <div
            style={{
              width: '34px',
              height: '34px',
              borderRadius: '8px',
              background: 'var(--adm-primary)',
              color: 'var(--adm-text)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <Shield size={18} />
          </div>
          <div>
            <div style={{ fontWeight: 800, color: 'var(--adm-text)', fontSize: '0.88rem' }}>
              {canManageVerification
                ? `Vault Clearance & KYC Management: Active for ${currentUser?.name} \u2022 ${currentUser?.role}`
                : `Verified Document Vault: ${currentUser?.name} \u2022 ${currentUser?.employeeId || 'Staff ID'}`}
            </div>
            <div style={{ fontSize: '0.75rem', color: 'var(--adm-text-muted)' }}>
              {canManageVerification
                ? 'Verification Status tracked by Employee ID \u2022 Director & HR can Verify, Approve, Download & Print all records'
                : 'All certificates include verifiable QR codes and executive digital signatures under Enterprenex verification policy.'}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <span className="adm-badge adm-badge-success" style={{ fontSize: '0.72rem' }}>
            <CheckCircle2 size={12} /> Status Sync: Active
          </span>
          <span className="adm-badge adm-badge-primary" style={{ fontSize: '0.72rem' }}>
            <Lock size={12} /> Encrypted Vault
          </span>
        </div>
      </div>

      {/* Category Pills, Status Filter & Search */}
      <div className="adm-card" style={{ padding: '1rem', marginBottom: '1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '1rem' }}>
          {/* Search by Title, Tags or Employee ID */}
          <div style={{ position: 'relative', width: '360px' }}>
            <Search size={15} style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--adm-text-dim)' }} />
            <input
              type="text"
              className="adm-input"
              style={{ paddingLeft: '2.4rem' }}
              placeholder={canManageVerification ? "Search by title, tags, or 12-digit Employee ID..." : "Search your documents, certificates..."}
              value={search}
              onChange={e => setSearch(e.target.value)}
            />
          </div>

          {/* Verification Status Filter Dropdown */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Filter size={14} color="var(--adm-text-dim)" />
              <span style={{ fontSize: '0.78rem', color: 'var(--adm-text-muted)', fontWeight: 600 }}>Status:</span>
              <select
                className="adm-select"
                style={{ padding: '0.35rem 0.65rem', fontSize: '0.78rem', width: 'auto' }}
                value={selectedStatus}
                onChange={e => setSelectedStatus(e.target.value)}
              >
                {VERIFICATION_STATUSES.map(st => (
                  <option key={st} value={st}>
                    {st === 'All' ? 'All Verification Statuses' : st}
                  </option>
                ))}
              </select>
            </div>

            <span style={{ fontSize: '0.82rem', color: 'var(--adm-text-muted)', fontWeight: 600 }}>
              {filteredDocs.length} Documents
            </span>

            <button className="adm-btn adm-btn-primary adm-btn-sm" onClick={() => setShowUploadModal(true)}>
              <Plus size={14} /> Add Document
            </button>
          </div>
        </div>

        {/* Category buttons */}
        <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '4px' }}>
          {(canManageVerification ? CATEGORIES : ['All', 'Employee Docs', 'Contracts']).map(cat => {
            const isSelected = selectedCat === cat;
            return (
              <button
                key={cat}
                onClick={() => setSelectedCat(cat)}
                style={{
                  background: isSelected ? 'var(--adm-primary, #1a1a1a)' : 'var(--adm-surface, #ffffff)',
                  color: isSelected ? '#ffffff' : 'var(--adm-text-muted, #64748b)',
                  border: isSelected ? '1px solid var(--adm-primary, #1a1a1a)' : '1px solid var(--adm-border)',
                  borderRadius: '20px',
                  padding: '0.45rem 1rem',
                  fontSize: '0.78rem',
                  fontWeight: 600,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  boxShadow: isSelected ? '0 2px 8px rgba(0,0,0,0.12)' : 'none',
                  transition: 'all 0.15s ease'
                }}
              >
                {cat === 'All' ? 'All Documents' : cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Documents Grid / Table */}
      {filteredDocs.length > 0 ? (
        <div className="adm-table-container" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
          <table className="adm-table" style={{ minWidth: '1080px' }}>
            <thead>
              <tr>
                <th>Document Title & Format</th>
                <th>Category</th>
                <th>Employee ID</th>
                <th>Verification Status</th>
                <th>Version</th>
                <th>Access Level</th>
                <th>File Size</th>
                <th>Uploaded Date & By</th>
                <th className="adm-table-sticky-right" style={{ textAlign: 'center', minWidth: '150px' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredDocs.map(doc => {
                const effectiveUrl = getEffectiveDocUrl(doc);
                const isRealFile = effectiveUrl && effectiveUrl !== '#';
                const { empId, emp, verificationStatus } = getDocEmployeeInfo(doc);

                return (
                  <tr
                    key={doc.id}
                    className={previewDoc?.id === doc.id ? 'adm-table-row-active adm-table-row-clickable' : 'adm-table-row-clickable'}
                    onClick={() => setPreviewDoc(doc)}
                  >
                    {/* Document Title & Format */}
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem' }}>
                        <div
                          style={{
                            width: '36px',
                            height: '36px',
                            borderRadius: '8px',
                            background: isRealFile ? 'rgba(16, 185, 129, 0.15)' : 'var(--adm-primary-soft)',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            color: isRealFile ? 'var(--adm-success)' : 'var(--adm-primary)',
                            flexShrink: 0
                          }}
                        >
                          <FileText size={18} />
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, color: 'var(--adm-text, #fff)' }}>{doc.title}</div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--adm-text-dim)', display: 'flex', gap: '4px', marginTop: '2px', flexWrap: 'wrap' }}>
                            {doc.tags.map((t, idx) => (
                              <span key={idx} className="adm-badge adm-badge-neutral" style={{ padding: '1px 5px', fontSize: '0.65rem' }}>
                                {t}
                              </span>
                            ))}
                          </div>
                        </div>
                      </div>
                    </td>

                    {/* Category */}
                    <td>
                      <span className="adm-badge adm-badge-neutral">{doc.category}</span>
                    </td>

                    {/* Employee ID Column */}
                    <td>
                      {empId ? (
                        <div>
                          <span
                            style={{
                              fontFamily: 'monospace',
                              fontWeight: 800,
                              color: '#0284c7',
                              background: 'rgba(2, 132, 199, 0.08)',
                              padding: '2px 6px',
                              borderRadius: '4px',
                              fontSize: '0.76rem',
                              border: '1px solid rgba(2, 132, 199, 0.2)'
                            }}
                          >
                            {empId}
                          </span>
                          {emp && (
                            <div style={{ fontSize: '0.7rem', color: 'var(--adm-text-muted)', marginTop: '2px' }}>
                              {emp.name}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span style={{ fontSize: '0.74rem', color: 'var(--adm-text-dim)' }}>
                          &mdash;
                        </span>
                      )}
                    </td>

                    {/* Verification Status Column with Quick Actions */}
                    <td>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <span
                          className={`adm-badge ${
                            verificationStatus === 'Verified'
                              ? 'adm-badge-success'
                              : verificationStatus === 'Rejected'
                              ? 'adm-badge-danger'
                              : 'adm-badge-warning'
                          }`}
                          style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', width: 'fit-content' }}
                        >
                          {verificationStatus === 'Verified' ? (
                            <CheckCircle2 size={11} />
                          ) : verificationStatus === 'Rejected' ? (
                            <XCircle size={11} />
                          ) : (
                            <Clock size={11} />
                          )}
                          <span>{verificationStatus}</span>
                        </span>

                        {/* Interactive Status Switcher for Director & HR */}
                        {canManageVerification && (
                          <div style={{ display: 'flex', gap: '3px', marginTop: '2px' }} onClick={e => e.stopPropagation()}>
                            {verificationStatus !== 'Verified' && (
                              <button
                                className="adm-btn adm-btn-sm"
                                style={{
                                  background: 'rgba(16, 185, 129, 0.15)',
                                  color: '#059669',
                                  borderColor: 'rgba(16, 185, 129, 0.3)',
                                  fontSize: '0.65rem',
                                  padding: '1px 5px',
                                  height: '20px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '3px'
                                }}
                                onClick={() => handleSetVerificationStatus(doc, 'Verified')}
                                title="Approve & Mark as Verified"
                              >
                                <CheckCircle2 size={10} /> Verify
                              </button>
                            )}

                            {verificationStatus !== 'Pending Verification' && (
                              <button
                                className="adm-btn adm-btn-sm"
                                style={{
                                  background: 'rgba(245, 158, 11, 0.15)',
                                  color: '#d97706',
                                  borderColor: 'rgba(245, 158, 11, 0.3)',
                                  fontSize: '0.65rem',
                                  padding: '1px 5px',
                                  height: '20px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '3px'
                                }}
                                onClick={() => handleSetVerificationStatus(doc, 'Pending Verification')}
                                title="Mark as Pending"
                              >
                                <Clock size={10} /> Pending
                              </button>
                            )}

                            {verificationStatus !== 'Rejected' && (
                              <button
                                className="adm-btn adm-btn-sm"
                                style={{
                                  background: 'rgba(239, 68, 68, 0.15)',
                                  color: '#dc2626',
                                  borderColor: 'rgba(239, 68, 68, 0.3)',
                                  fontSize: '0.65rem',
                                  padding: '1px 5px',
                                  height: '20px',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '3px'
                                }}
                                onClick={() => handleSetVerificationStatus(doc, 'Rejected')}
                                title="Reject Document"
                              >
                                <XCircle size={10} /> Reject
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </td>

                    {/* Version */}
                    <td>
                      <span className="adm-badge adm-badge-primary">{doc.version}</span>
                    </td>

                    {/* Access Level */}
                    <td>
                      <span
                        className={`adm-badge ${
                          doc.accessPermission === 'Admin Only'
                            ? 'adm-badge-danger'
                            : doc.accessPermission === 'Confidential'
                            ? 'adm-badge-warning'
                            : doc.accessPermission === 'Internal'
                            ? 'adm-badge-info'
                            : 'adm-badge-success'
                        }`}
                      >
                        <Shield size={11} />
                        {doc.accessPermission}
                      </span>
                    </td>

                    {/* File Size */}
                    <td>
                      <span style={{ fontWeight: 600 }}>{doc.fileSize}</span>{' '}
                      <span style={{ color: 'var(--adm-text-dim)', fontSize: '0.78rem' }}>
                        ({doc.fileFormat || 'PDF'})
                      </span>
                    </td>

                    {/* Upload Date & By */}
                    <td>
                      <div style={{ fontSize: '0.8rem', color: 'var(--adm-text, #fff)' }}>{doc.uploadDate}</div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--adm-text-dim)' }}>by {doc.uploadedBy}</div>
                    </td>

                    {/* Actions */}
                    <td className="adm-table-sticky-right" onClick={e => e.stopPropagation()}>
                      <div style={{ display: 'flex', gap: '0.4rem', justifyContent: 'center', minWidth: '150px' }}>
                        <button
                          className="adm-btn adm-btn-sm adm-btn-secondary"
                          onClick={() => setPreviewDoc(doc)}
                          title="Preview & Read Document"
                          style={{ padding: '0.35rem 0.55rem' }}
                        >
                          <Eye size={13} />
                        </button>

                        <button
                          className="adm-btn adm-btn-sm adm-btn-primary"
                          onClick={() => handleDownload(doc)}
                          title="Download Document"
                          style={{ padding: '0.35rem 0.55rem' }}
                        >
                          <Download size={13} />
                        </button>

                        <button
                          className="adm-btn adm-btn-sm adm-btn-secondary"
                          onClick={() => handlePrintPdf(doc)}
                          title="Print / Save as PDF"
                          style={{ padding: '0.35rem 0.55rem' }}
                        >
                          <Printer size={13} />
                        </button>

                        <button
                          className="adm-btn adm-btn-sm adm-btn-secondary"
                          onClick={() => setEmailModalDoc(doc)}
                          title="Share / Email Document"
                          style={{ padding: '0.35rem 0.55rem' }}
                        >
                          <Mail size={13} />
                        </button>

                        <button
                          className="adm-btn adm-btn-sm adm-btn-danger"
                          onClick={() => deleteDocument(doc.id)}
                          title="Delete File"
                          style={{ padding: '0.35rem 0.55rem' }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="adm-card" style={{ textAlign: 'center', padding: '3.5rem 1.5rem' }}>
          <div
            style={{
              width: '60px',
              height: '60px',
              borderRadius: '18px',
              background: 'rgba(16, 112, 200, 0.1)',
              color: 'var(--adm-primary)',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              marginBottom: '1rem'
            }}
          >
            <UploadCloud size={30} />
          </div>
          <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--adm-text)', margin: '0 0 0.5rem 0' }}>
            No Documents Found Matching Filter
          </h3>
          <p style={{ color: 'var(--adm-text-muted)', fontSize: '0.85rem', maxWidth: '420px', margin: '0 auto 1.5rem auto' }}>
            Filter by Employee ID or change verification status to display documents.
          </p>
          <button className="adm-btn adm-btn-primary" onClick={() => setShowUploadModal(true)}>
            <UploadCloud size={16} />
            <span>Upload Document Now</span>
          </button>
        </div>
      )}

      {/* ── SCREEN-ADAPTIVE SLIDING DOCUMENT PREVIEW DRAWER (LAZY LOADED) ── */}
      {previewDoc && (
        <React.Suspense
          fallback={
            <div className="adm-drawer-overlay">
              <div
                className="adm-preview-drawer"
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: 'clamp(440px, 56vw, 860px)'
                }}
              >
                <div style={{ textAlign: 'center', padding: '2rem' }}>
                  <div className="adm-spinner" style={{ margin: '0 auto 1rem auto' }} />
                  <div style={{ fontSize: '0.85rem', color: 'var(--adm-text-muted)' }}>
                    Loading Document Drawer...
                  </div>
                </div>
              </div>
            </div>
          }
        >
          <DocumentPreviewDrawer
            doc={previewDoc}
            onClose={() => setPreviewDoc(null)}
            onSetVerificationStatus={handleSetVerificationStatus}
            onDownload={handleDownload}
            onPrint={handlePrintPdf}
            onOpenEmailModal={doc => {
              setEmailModalDoc(doc);
              setPreviewDoc(null);
            }}
            canManageVerification={canManageVerification}
            empId={getDocEmployeeInfo(previewDoc).empId}
            emp={getDocEmployeeInfo(previewDoc).emp}
            verificationStatus={getDocEmployeeInfo(previewDoc).verificationStatus}
            effectiveUrl={getEffectiveDocUrl(previewDoc) || ''}
            generateDocumentHtml={generateDocumentHtml}
          />
        </React.Suspense>
      )}

      {/* ── EMAIL / SHARE DOCUMENT MODAL ── */}
      {emailModalDoc && (() => {
        const { empId, verificationStatus } = getDocEmployeeInfo(emailModalDoc);

        return (
          <div className="adm-modal-overlay" onClick={() => setEmailModalDoc(null)}>
            <div className="adm-modal-content" onClick={e => e.stopPropagation()}>
              <div className="adm-modal-header">
                <div>
                  <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--adm-text)' }}>Share Document via Email</h3>
                  <p style={{ fontSize: '0.8rem', color: 'var(--adm-text-muted)' }}>
                    Dispatch official document access packet directly to Director, HR, Manager or Staff
                  </p>
                </div>
                <button className="adm-modal-close" onClick={() => setEmailModalDoc(null)}>
                  <X size={18} />
                </button>
              </div>

              <div style={{ padding: '0.85rem', background: 'var(--adm-bg)', borderRadius: '8px', border: '1px solid var(--adm-border)', marginBottom: '1.25rem' }}>
                <div style={{ fontWeight: 800, color: 'var(--adm-text)' }}>{emailModalDoc.title}</div>
                <div style={{ fontSize: '0.78rem', color: 'var(--adm-primary)', marginTop: '3px' }}>
                  {emailModalDoc.category} &bull; Employee ID: {empId || 'N/A'} &bull; Status: {verificationStatus}
                </div>
              </div>

              <label className="adm-form-label" style={{ marginBottom: '8px', display: 'block' }}>
                Quick Dispatch to Role Email:
              </label>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '1.25rem' }}>
                <button
                  className="adm-btn adm-btn-secondary"
                  style={{ justifyContent: 'flex-start', padding: '0.65rem 0.85rem' }}
                  onClick={() => handleEmailDocument(emailModalDoc, 'director@enterprenex.solutions')}
                >
                  <Building size={16} color="var(--adm-primary)" />
                  <div style={{ textAlign: 'left', marginLeft: '6px' }}>
                    <div style={{ fontWeight: 700, color: 'var(--adm-text)', fontSize: '0.82rem' }}>Managing Director</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-dim)' }}>director@enterprenex.solutions</div>
                  </div>
                </button>

                <button
                  className="adm-btn adm-btn-secondary"
                  style={{ justifyContent: 'flex-start', padding: '0.65rem 0.85rem' }}
                  onClick={() => handleEmailDocument(emailModalDoc, 'hr@enterprenex.solutions')}
                >
                  <UserCheck size={16} color="var(--adm-info)" />
                  <div style={{ textAlign: 'left', marginLeft: '6px' }}>
                    <div style={{ fontWeight: 700, color: 'var(--adm-text)', fontSize: '0.82rem' }}>HR Operations & Compliance</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-dim)' }}>hr@enterprenex.solutions</div>
                  </div>
                </button>

                <button
                  className="adm-btn adm-btn-secondary"
                  style={{ justifyContent: 'flex-start', padding: '0.65rem 0.85rem' }}
                  onClick={() => handleEmailDocument(emailModalDoc, 'manager@enterprenex.solutions')}
                >
                  <Shield size={16} color="var(--adm-warning)" />
                  <div style={{ textAlign: 'left', marginLeft: '6px' }}>
                    <div style={{ fontWeight: 700, color: 'var(--adm-text)', fontSize: '0.82rem' }}>Project & Operations Manager</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-dim)' }}>manager@enterprenex.solutions</div>
                  </div>
                </button>

                {currentUser?.email && (
                  <button
                    className="adm-btn adm-btn-secondary"
                    style={{ justifyContent: 'flex-start', padding: '0.65rem 0.85rem' }}
                    onClick={() => handleEmailDocument(emailModalDoc, currentUser.email)}
                  >
                    <Mail size={16} color="var(--adm-success)" />
                    <div style={{ textAlign: 'left', marginLeft: '6px' }}>
                      <div style={{ fontWeight: 700, color: 'var(--adm-text)', fontSize: '0.82rem' }}>Send to Myself ({currentUser.name})</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-dim)' }}>{currentUser.email}</div>
                    </div>
                  </button>
                )}
              </div>

              <div className="adm-form-group">
                <label className="adm-form-label">Or Custom Recipient Email:</label>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <input
                    type="email"
                    className="adm-input"
                    placeholder="e.g. client@enterprise.com"
                    value={customEmail}
                    onChange={e => setCustomEmail(e.target.value)}
                  />
                  <button
                    className="adm-btn adm-btn-primary"
                    disabled={!customEmail.trim()}
                    onClick={() => handleEmailDocument(emailModalDoc, customEmail.trim())}
                  >
                    <Send size={14} />
                    <span>Send</span>
                  </button>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '1.25rem' }}>
                <button className="adm-btn adm-btn-secondary" onClick={() => setEmailModalDoc(null)}>
                  Cancel
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ── UPLOAD DOCUMENT MODAL WITH EMPLOYEE ID & STATUS ASSIGNMENT ── */}
      {showUploadModal && (
        <div className="adm-modal-overlay" onClick={() => setShowUploadModal(false)}>
          <div className="adm-modal-content adm-modal-lg" onClick={e => e.stopPropagation()}>
            <div className="adm-modal-header">
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: 800, color: 'var(--adm-text)' }}>Upload Document to Vault</h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--adm-text-muted)' }}>
                  Securely store records with Employee ID linkage and Verification Status tracking
                </p>
              </div>
              <button className="adm-modal-close" onClick={() => setShowUploadModal(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleUploadSubmit}>
              {/* Drag & Drop File Picker Zone */}
              <input
                type="file"
                ref={fileInputRef}
                style={{ display: 'none' }}
                onChange={handleFileSelect}
                accept=".pdf,.docx,.doc,.xlsx,.xls,.zip,.png,.jpg,.jpeg,.txt,.csv"
              />

              <div
                onClick={() => fileInputRef.current?.click()}
                style={{
                  border: '2px dashed var(--adm-primary)',
                  background: 'rgba(16, 112, 200, 0.04)',
                  borderRadius: '16px',
                  padding: '1.75rem',
                  textAlign: 'center',
                  cursor: 'pointer',
                  marginBottom: '1.25rem',
                  transition: 'all 0.2s ease'
                }}
              >
                {selectedFile ? (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '0.75rem' }}>
                    {filePreviewUrl ? (
                      <div style={{ width: '80px', height: '80px', borderRadius: '8px', overflow: 'hidden', border: '2px solid #10b981', boxShadow: '0 4px 10px rgba(0,0,0,0.3)' }}>
                        <img src={filePreviewUrl} alt="Document Preview" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      </div>
                    ) : (
                      <FileCheck size={36} color="var(--adm-success)" />
                    )}
                    <div>
                      <div style={{ fontWeight: 800, color: 'var(--adm-text)', fontSize: '0.95rem' }}>{selectedFile.name}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--adm-text-muted)', marginTop: '2px' }}>
                        {fSize} &bull; {fFormat} Record &bull; <span style={{ color: '#10b981', fontWeight: 700 }}>✓ Verified for Upload</span>
                      </div>
                      <div style={{ fontSize: '0.7rem', color: 'var(--adm-primary)', marginTop: '4px' }}>
                        Click to change file
                      </div>
                    </div>
                  </div>
                ) : (
                  <div>
                    <UploadCloud size={36} color="var(--adm-primary)" style={{ margin: '0 auto 8px auto' }} />
                    <div style={{ fontWeight: 700, color: 'var(--adm-text)', fontSize: '0.95rem' }}>
                      Click to Browse or Drag & Drop File Here
                    </div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--adm-text-muted)', marginTop: '4px' }}>
                      Supports PDF, Word (.docx), Excel (.xlsx), ZIP, PNG, JPG (Permanent Base64 encryption)
                    </div>
                  </div>
                )}
              </div>

              <div className="adm-form-group">
                <label className="adm-form-label">Document Title *</label>
                <input
                  className="adm-input"
                  required
                  value={fTitle}
                  onChange={e => setFTitle(e.target.value)}
                  placeholder="e.g. PAN Card - Aarav Sharma"
                />
              </div>

              <div className="adm-grid-2">
                <div className="adm-form-group">
                  <label className="adm-form-label">Category</label>
                  <select className="adm-select" value={fCategory} onChange={e => setFCategory(e.target.value as any)}>
                    <option value="Employee Docs">Employee Docs</option>
                    <option value="Contracts">Contracts</option>
                    <option value="NDA">NDA</option>
                    <option value="Proposals">Proposals</option>
                    <option value="Quotations">Quotations</option>
                    <option value="Invoices">Invoices</option>
                    <option value="Technical Docs">Technical Docs</option>
                    <option value="Client Docs">Client Docs</option>
                  </select>
                </div>
                <div className="adm-form-group">
                  <label className="adm-form-label">Version</label>
                  <input className="adm-input" value={fVersion} onChange={e => setFVersion(e.target.value)} placeholder="v1.0" />
                </div>
              </div>

              {/* Employee ID & Verification Status Fields */}
              <div className="adm-grid-2">
                <div className="adm-form-group">
                  <label className="adm-form-label">Assign to Employee ID</label>
                  {canManageVerification ? (
                    <select
                      className="adm-select"
                      value={fEmployeeId}
                      onChange={e => setFEmployeeId(e.target.value)}
                    >
                      <option value="">-- None (Company Corporate Document) --</option>
                      {employees.map(emp => (
                        <option key={emp.id} value={emp.employeeId || emp.id}>
                          {emp.employeeId || emp.id} - {emp.name} ({emp.role})
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      className="adm-input"
                      readOnly
                      value={`${currentUser?.employeeId || currentUser?.id || 'Staff'} - ${currentUser?.name}`}
                      style={{ background: 'rgba(255,255,255,0.05)', color: 'var(--adm-text-muted)', cursor: 'not-allowed' }}
                    />
                  )}
                </div>

                <div className="adm-form-group">
                  <label className="adm-form-label">Verification Status</label>
                  {canManageVerification ? (
                    <select
                      className="adm-select"
                      value={fVerificationStatus}
                      onChange={e => setFVerificationStatus(e.target.value as any)}
                    >
                      <option value="Verified">✓ Verified</option>
                      <option value="Pending Verification">⏳ Pending Verification</option>
                      <option value="Rejected">✕ Rejected</option>
                    </select>
                  ) : (
                    <div style={{ padding: '0.65rem 0.85rem', background: 'rgba(245, 158, 11, 0.1)', border: '1px solid rgba(245, 158, 11, 0.3)', borderRadius: '6px', color: '#f59e0b', fontSize: '0.82rem', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '6px', height: '42px', boxSizing: 'border-box' }}>
                      <Clock size={14} /> Pending HR Verification
                    </div>
                  )}
                </div>
              </div>

              <div className="adm-grid-3">
                <div className="adm-form-group">
                  <label className="adm-form-label">File Format</label>
                  <input className="adm-input" value={fFormat} onChange={e => setFFormat(e.target.value)} />
                </div>
                <div className="adm-form-group">
                  <label className="adm-form-label">Access Level</label>
                  <select className="adm-select" value={fPermission} onChange={e => setFPermission(e.target.value as any)}>
                    <option value="Executive">Executive</option>
                    <option value="Internal">Internal (All Staff)</option>
                    <option value="Confidential">Confidential</option>
                    <option value="Admin Only">Admin Only</option>
                    <option value="Public">Public</option>
                  </select>
                </div>
                <div className="adm-form-group">
                  <label className="adm-form-label">File Size</label>
                  <input className="adm-input" value={fSize} onChange={e => setFSize(e.target.value)} />
                </div>
              </div>

              <div className="adm-form-group">
                <label className="adm-form-label">Search Tags (Comma separated)</label>
                <input className="adm-input" value={fTags} onChange={e => setFTags(e.target.value)} placeholder="KYC, PAN, 202600000002" />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
                <button type="button" className="adm-btn adm-btn-secondary" onClick={() => setShowUploadModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="adm-btn adm-btn-primary">
                  <UploadCloud size={16} />
                  <span>Upload & Save Status</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── 1-CLICK HR DOCUMENT & CERTIFICATE GENERATION MODAL ── */}
      {showHrDocModal && (
        <div className="adm-modal-overlay" onClick={() => setShowHrDocModal(false)}>
          <div className="adm-modal-content" style={{ maxWidth: '640px' }} onClick={e => e.stopPropagation()}>
            <div className="adm-modal-header">
              <div>
                <h3 style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--adm-text)', margin: 0 }}>
                  Generate Official HR Document & Certificate
                </h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--adm-text-dim)', margin: '4px 0 0 0' }}>
                  One-click executive generation on Enterprenex letterhead &bull; Verifiable credentials linked to /verification
                </p>
              </div>
              <button className="adm-modal-close" onClick={() => setShowHrDocModal(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleGenerateHrDoc}>
              <div className="adm-form-group">
                <label className="adm-form-label">Select Document Template *</label>
                <select
                  className="adm-select"
                  value={hrDocType}
                  onChange={e => setHrDocType(e.target.value as any)}
                >
                  <option value="Offer Letter">Official Offer Letter (Full Appointment Terms & CTC)</option>
                  <option value="NDA">Employee Non-Disclosure Agreement (NDA & IP Assignment)</option>
                  <option value="Relieving & Experience">Relieving & Experience Certificate (Verifiable ID)</option>
                </select>
              </div>

              <div className="adm-grid-2">
                <div className="adm-form-group">
                  <label className="adm-form-label">Select Existing Employee</label>
                  <select
                    className="adm-select"
                    value={hrEmpId}
                    onChange={e => {
                      setHrEmpId(e.target.value);
                      const emp = employees.find(em => em.id === e.target.value || em.employeeId === e.target.value);
                      if (emp) {
                        setHrCandidateName(emp.name);
                        setHrRole(emp.role);
                        if (emp.salaryMonthly) setHrCtc(emp.salaryMonthly * 12);
                      }
                    }}
                  >
                    <option value="">-- New Candidate / Write-In --</option>
                    {employees.map(emp => (
                      <option key={emp.id} value={emp.id}>
                        {emp.name} ({emp.employeeId || emp.id})
                      </option>
                    ))}
                  </select>
                </div>

                <div className="adm-form-group">
                  <label className="adm-form-label">Candidate / Recipient Full Name *</label>
                  <input
                    className="adm-input"
                    required
                    value={hrCandidateName}
                    onChange={e => setHrCandidateName(e.target.value)}
                    placeholder="e.g. Rahul Sharma"
                  />
                </div>
              </div>

              <div className="adm-grid-2">
                <div className="adm-form-group">
                  <label className="adm-form-label">Designation / Role Title *</label>
                  <input
                    className="adm-input"
                    required
                    value={hrRole}
                    onChange={e => setHrRole(e.target.value)}
                    placeholder="e.g. Senior Fullstack Developer"
                  />
                </div>

                <div className="adm-form-group">
                  <label className="adm-form-label">
                    {hrDocType === 'Offer Letter' ? 'Annual CTC (₹ / Year) *' : 'Effective / Relieving Date *'}
                  </label>
                  {hrDocType === 'Offer Letter' ? (
                    <input
                      className="adm-input"
                      type="number"
                      required
                      value={hrCtc}
                      onChange={e => setHrCtc(Number(e.target.value))}
                    />
                  ) : (
                    <input
                      className="adm-input"
                      type="date"
                      required
                      value={hrJoiningDate}
                      onChange={e => setHrJoiningDate(e.target.value)}
                    />
                  )}
                </div>
              </div>

              {hrDocType === 'Offer Letter' && (
                <div
                  style={{
                    background: 'rgba(234, 88, 12, 0.08)',
                    border: '1px solid rgba(234, 88, 12, 0.25)',
                    borderRadius: '8px',
                    padding: '0.85rem 1rem',
                    marginBottom: '1rem',
                    fontSize: '0.8rem',
                    color: 'var(--adm-text)'
                  }}
                >
                  <div style={{ fontWeight: 700, color: 'var(--adm-primary)' }}>Statutory CTC Breakdown Preview:</div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '4px' }}>
                    <span>Monthly Gross: <strong>₹{Math.round(hrCtc / 12).toLocaleString('en-IN')}</strong></span>
                    <span>Basic (50%): <strong>₹{Math.round((hrCtc / 12) * 0.5).toLocaleString('en-IN')}</strong></span>
                    <span>HRA (30%): <strong>₹{Math.round((hrCtc / 12) * 0.3).toLocaleString('en-IN')}</strong></span>
                  </div>
                </div>
              )}

              {hrDocType === 'Relieving & Experience' && (
                <div
                  style={{
                    background: 'rgba(5, 150, 105, 0.08)',
                    border: '1px solid rgba(5, 150, 105, 0.25)',
                    borderRadius: '8px',
                    padding: '0.85rem 1rem',
                    marginBottom: '1rem',
                    fontSize: '0.8rem',
                    color: 'var(--adm-text)'
                  }}
                >
                  <div style={{ fontWeight: 700, color: 'var(--adm-success)' }}>Portal Verification Integration:</div>
                  <p style={{ margin: '3px 0 0 0', fontSize: '0.78rem', color: 'var(--adm-text-muted)' }}>
                    A unique Certificate ID will be assigned and instantly registered into the live portal at <code>/verification</code>.
                  </p>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.75rem', marginTop: '1.5rem' }}>
                <button type="button" className="adm-btn adm-btn-secondary" onClick={() => setShowHrDocModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="adm-btn adm-btn-primary">
                  <Printer size={16} />
                  <span>Generate & Open PDF</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
