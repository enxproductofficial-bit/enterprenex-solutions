import { createContext, useContext } from 'react';
import type {
  AdminUser,
  Client,
  Project,
  ProjectStatus,
  ServiceCatalogueItem,
  Lead,
  LeadStatus,
  Invoice,
  ExpenseRecord,
  Employee,
  AttendanceRecord,
  LeaveRequest,
  Task,
  TaskColumn,
  SupportTicket,
  VaultDocument,
  CalendarMeeting,
  CommunityAnnouncement,
  ChatMessage,
  WebsiteCmsData,
  AuditLog,
  ApiKeyItem,
  UserSession,
  IpSecuritySettings,
  EmployeeKpiScorecard,
  ObjectiveKeyResult,
  OfferLetter,
  EwmsNotification
} from '../types';

export interface ToastNotification {
  id: string;
  title: string;
  message: string;
  type: 'success' | 'info' | 'warning' | 'error';
}

export interface AdminContextType {
  currentUser: AdminUser | null;
  users: AdminUser[];
  clients: Client[];
  projects: Project[];
  services: ServiceCatalogueItem[];
  leads: Lead[];
  invoices: Invoice[];
  expenses: ExpenseRecord[];
  employees: Employee[];
  attendance: AttendanceRecord[];
  leaves: LeaveRequest[];
  tasks: Task[];
  tickets: SupportTicket[];
  documents: VaultDocument[];
  meetings: CalendarMeeting[];
  announcements: CommunityAnnouncement[];
  chatMessages: ChatMessage[];
  cms: WebsiteCmsData;
  auditLogs: AuditLog[];
  apiKeys: ApiKeyItem[];
  sessions: UserSession[];
  toasts: ToastNotification[];
  ipSettings: IpSecuritySettings;
  detectedIp: string;
  kpis: EmployeeKpiScorecard[];
  okrs: ObjectiveKeyResult[];

  // Auth & Session
  login: (user: AdminUser) => void;
  logout: () => void;
  switchUser: (userId: string) => void;
  updateCurrentUser: (updates: Partial<AdminUser>) => void;

  // Toast
  showToast: (title: string, message: string, type?: 'success' | 'info' | 'warning' | 'error') => void;
  removeToast: (id: string) => void;

  // Client actions
  addClient: (client: Omit<Client, 'id' | 'createdAt' | 'documents' | 'paymentHistory'>) => void;
  updateClient: (id: string, updates: Partial<Client>) => void;
  deleteClient: (id: string) => void;

  // Project actions
  addProject: (project: Omit<Project, 'id' | 'documentsCount' | 'tasks'>) => void;
  updateProject: (id: string, updates: Partial<Project>) => void;
  updateProjectStatus: (id: string, status: ProjectStatus) => void;
  deleteProject: (id: string) => void;

  // Service actions
  addService: (service: Omit<ServiceCatalogueItem, 'id' | 'leadsCount'>) => void;
  updateService: (id: string, updates: Partial<ServiceCatalogueItem>) => void;
  toggleServiceActive: (id: string) => void;
  deleteService: (id: string) => void;

  // Lead actions
  addLead: (lead: Omit<Lead, 'id' | 'createdAt' | 'activities'>) => void;
  updateLead: (id: string, updates: Partial<Lead>) => void;
  updateLeadStatus: (id: string, status: LeadStatus) => void;
  addLeadActivity: (leadId: string, activity: { type: 'Call' | 'Meeting' | 'Email' | 'Note'; summary: string }) => void;
  deleteLead: (id: string) => void;

  // Finance actions
  addInvoice: (invoice: Omit<Invoice, 'id' | 'paidAmount'>) => void;
  updateInvoice: (id: string, updates: Partial<Invoice>) => void;
  recordInvoicePayment: (id: string, amount: number, method?: string, reference?: string) => void;
  markInvoicePaid: (id: string, method?: string) => void;
  sendPaymentReminder: (id: string) => void;
  addExpense: (expense: Omit<ExpenseRecord, 'id'>) => void;

  // Team actions
  addEmployee: (employee: Omit<Employee, 'id'>) => void;
  updateEmployee: (id: string, updates: Partial<Employee>) => void;
  updateMyContactInfo: (personalPhone: string, personalEmail: string) => Promise<void>;
  deleteEmployee: (id: string, purgeDocuments?: boolean) => void;
  completePasswordSetup: (employeeIdOrEmail: string, newPassword: string) => void;
  addLeaveRequest: (leave: Omit<LeaveRequest, 'id' | 'status'>) => void;
  updateLeaveStatus: (id: string, status: 'Approved' | 'Rejected') => void;
  deleteLeaveRequest: (id: string) => void;
  markAttendanceToday: (status: 'Present' | 'Late' | 'Half Day' | 'Absent') => void;
  updateAttendanceRecord: (recordId: string, updates: Partial<AttendanceRecord>) => void;

  // Task actions (EWMS Review Flow & Stopwatch)
  addTask: (task: Omit<Task, 'id' | 'createdAt' | 'comments' | 'loggedHours'>) => void;
  updateTask: (id: string, updates: Partial<Task>) => void;
  updateTaskStatus: (id: string, status: TaskColumn) => void;
  submitTaskForReview: (taskId: string, notes?: string) => void;
  reviewTask: (taskId: string, decision: 'Approved' | 'Revision Required', notes?: string) => void;
  toggleSubtask: (taskId: string, subtaskId: string) => void;
  addTaskComment: (taskId: string, text: string) => void;
  logTaskTime: (taskId: string, hours: number, skipApi?: boolean) => void;
  deleteTask: (id: string) => void;

  // EWMS Performance, Skills & OKR actions
  updateKpiMetric: (employeeId: string, metricId: string, actual: string, score: number) => void;
  updateOkrProgress: (okrId: string, krId: string, current: string, percent: number) => void;
  verifyEmployeeSkill: (employeeId: string, skillName: string, verifiedRating: number) => void;

  // Helpdesk actions
  addTicket: (ticket: Omit<SupportTicket, 'id' | 'createdAt' | 'messages'>) => void;
  updateTicketStatus: (id: string, status: SupportTicket['status']) => void;
  addTicketReply: (ticketId: string, text: string) => void;

  // Document actions
  uploadDocument: (doc: Omit<VaultDocument, 'id' | 'uploadDate' | 'uploadedBy'>) => void;
  updateDocument: (id: string, updates: Partial<VaultDocument>) => void;
  deleteDocument: (id: string) => void;

  // Calendar actions
  addMeeting: (meeting: Omit<CalendarMeeting, 'id'>) => void;
  deleteMeeting: (id: string) => void;

  // Community & Chat actions
  addAnnouncement: (announcement: Omit<CommunityAnnouncement, 'id' | 'postedAt' | 'likes'>) => void;
  likeAnnouncement: (id: string) => void;
  sendChatMessage: (msg: Omit<ChatMessage, 'id' | 'timestamp'>) => void;

  // CMS actions
  updateCms: (updates: Partial<WebsiteCmsData>) => void;
  updateEnquiryStatus: (id: string, status: 'New' | 'Contacted' | 'Archived') => void;

  // Security actions
  revokeApiKey: (id: string) => void;
  generateApiKey: (name: string, service: string) => void;
  revokeSession: (id: string) => void;
  resetAllData: () => void;

  // IP Restriction actions
  addAllowedIp: (ip: string, label: string) => void;
  removeAllowedIp: (id: string) => void;
  toggleEnforceIpRestriction: () => void;
  logAction?: (action: string, moduleName: string, details: string) => void;
  offerLetters: OfferLetter[];
  notifications: EwmsNotification[];

  // Offer Letter actions
  createOfferLetter: (data: any) => Promise<OfferLetter>;
  updateOfferLetter: (id: string, updates: Partial<OfferLetter>) => Promise<OfferLetter>;
  directorReviewOfferLetter: (id: string, decision: 'Approve' | 'Reject', remarks?: string) => Promise<OfferLetter>;
  sendOfferLetter: (id: string) => Promise<OfferLetter>;
  respondOfferLetter: (id: string, decision: 'Accept' | 'Decline', remarks?: string) => Promise<OfferLetter>;
  deleteOfferLetter: (id: string) => Promise<void>;
  downloadOfferLetterPdf: (id: string, offerNo?: string, offerData?: OfferLetter) => Promise<void>;
  refreshOfferLetters: () => Promise<void>;

  // Employee Onboarding Approval & Account Activation
  approveEmployeeOnboarding: (id: string, decision: 'Approved' | 'Rejected', remarks?: string) => Promise<void>;
  activateEmployeeAccount: (id: string, role?: string) => Promise<{ temporaryPassword?: string; email: string; message: string }>;

  // Task Lifecycle Enhancements
  submitTaskCompletion: (taskId: string, remarks: string, documents?: string[]) => Promise<void>;
  reviewTaskSubmission: (taskId: string, decision: 'Approved' | 'Rejected', remarks?: string) => Promise<void>;
  reassignTask: (taskId: string, assignedTo: string, dueDate?: string, priority?: string, notes?: string) => Promise<void>;

  // Notification actions
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  refreshNotifications: () => Promise<void>;
  unreadEmailsCount: number;
  isLoaded: boolean;
}

export const AdminContext = createContext<AdminContextType | undefined>(undefined);

export const isExcludedWorkforceRecord = (e: any) => {
  const email = (e?.email || '').toLowerCase();
  const id = e?.employeeId || '';
  return (
    email === 'director@enterprenexsolution.com' ||
    email === 'director@enterprenex.solutions' ||
    id === '202600000001' ||
    e?.id === 'emp-1'
  );
};

export const useAdmin = () => {
  const context = useContext(AdminContext);
  if (!context) {
    throw new Error('useAdmin must be used within an AdminProvider');
  }
  return context;
};
