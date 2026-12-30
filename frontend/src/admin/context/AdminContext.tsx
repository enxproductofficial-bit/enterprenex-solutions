import { io } from 'socket.io-client';
import React, { useState, useEffect } from 'react';
import { AdminContext, isExcludedWorkforceRecord } from './useAdmin';
import type { ToastNotification } from './useAdmin';
import { generateClientOfferLetterPdf, printOfferLetterClean, triggerBlobDownload } from '../../utils/offerLetterPdfFallback';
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
  IpWhitelistEntry,
  EmployeeKpiScorecard,
  ObjectiveKeyResult,
  OfferLetter,
  EwmsNotification
} from '../types';
import {
  INITIAL_ADMIN_USERS,
  INITIAL_CLIENTS,
  INITIAL_PROJECTS,
  INITIAL_SERVICES,
  INITIAL_LEADS,
  INITIAL_INVOICES,
  INITIAL_EXPENSES,
  INITIAL_EMPLOYEES,
  INITIAL_ATTENDANCE,
  INITIAL_LEAVES,
  INITIAL_TASKS,
  INITIAL_TICKETS,
  INITIAL_DOCUMENTS,
  INITIAL_MEETINGS,
  INITIAL_ANNOUNCEMENTS,
  INITIAL_CHAT_MESSAGES,
  INITIAL_CMS,
  INITIAL_AUDIT_LOGS,
  INITIAL_API_KEYS,
  INITIAL_SESSIONS,
  INITIAL_KPIS,
  INITIAL_OKRS,
  INITIAL_OFFER_LETTERS,
  INITIAL_NOTIFICATIONS
} from '../data/initialData';
import { api, getBackendBaseUrl } from '../api/client';
import { getIstDateString, getIstTimeString, getIstHourMinute } from '../utils/istTime';

const getValidAuthToken = (): string | null => {
  const token = localStorage.getItem('ewms_auth_token') || localStorage.getItem('ewms_token');
  if (!token || token === 'undefined' || token === 'null' || token.trim() === '') {
    return null;
  }
  return token;
};

const INITIAL_IP_SETTINGS: IpSecuritySettings = {
  enforceIpRestriction: false,
  allowedIps: [
    { id: 'ip-local-1', ip: '127.0.0.1', label: 'Local Development IPv4', addedBy: 'System', addedAt: '2026-01-01' },
    { id: 'ip-local-2', ip: '::1', label: 'Localhost IPv6', addedBy: 'System', addedAt: '2026-01-01' }
  ]
};

const STORAGE_KEY = 'enterprenex_ewms_fresh_v11';

export const AdminProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [isLoaded, setIsLoaded] = useState(false);
  const [currentUser, setCurrentUser] = useState<AdminUser | null>(null);
  const [users] = useState<AdminUser[]>(INITIAL_ADMIN_USERS);
  const [clients, setClients] = useState<Client[]>(INITIAL_CLIENTS);
  const [projects, setProjects] = useState<Project[]>(INITIAL_PROJECTS);
  const [services, setServices] = useState<ServiceCatalogueItem[]>(INITIAL_SERVICES);
  const [leads, setLeads] = useState<Lead[]>(INITIAL_LEADS);
  const [invoices, setInvoices] = useState<Invoice[]>(INITIAL_INVOICES);
  const [expenses, setExpenses] = useState<ExpenseRecord[]>(INITIAL_EXPENSES);
  const [employees, setEmployees] = useState<Employee[]>(INITIAL_EMPLOYEES);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>(INITIAL_ATTENDANCE);
  const [leaves, setLeaves] = useState<LeaveRequest[]>(INITIAL_LEAVES);
  const [tasks, setTasks] = useState<Task[]>(INITIAL_TASKS);
  const [tickets, setTickets] = useState<SupportTicket[]>(INITIAL_TICKETS);
  const [documents, setDocuments] = useState<VaultDocument[]>(INITIAL_DOCUMENTS);
  const [meetings, setMeetings] = useState<CalendarMeeting[]>(INITIAL_MEETINGS);
  const [announcements, setAnnouncements] = useState<CommunityAnnouncement[]>(INITIAL_ANNOUNCEMENTS);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>(INITIAL_CHAT_MESSAGES);
  const [cms, setCms] = useState<WebsiteCmsData>(INITIAL_CMS);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>(INITIAL_AUDIT_LOGS);
  const [apiKeys, setApiKeys] = useState<ApiKeyItem[]>(INITIAL_API_KEYS);
  const [sessions, setSessions] = useState<UserSession[]>(INITIAL_SESSIONS);
  const [ipSettings, setIpSettings] = useState<IpSecuritySettings>(INITIAL_IP_SETTINGS);
  const [detectedIp, setDetectedIp] = useState<string>('');
  const [toasts, setToasts] = useState<ToastNotification[]>([]);
  const [kpis, setKpis] = useState<EmployeeKpiScorecard[]>(INITIAL_KPIS);
  const [okrs, setOkrs] = useState<ObjectiveKeyResult[]>(INITIAL_OKRS);
  const [offerLetters, setOfferLetters] = useState<OfferLetter[]>(INITIAL_OFFER_LETTERS);
  const [notifications, setNotifications] = useState<EwmsNotification[]>(INITIAL_NOTIFICATIONS);
  const [unreadEmailsCount, setUnreadEmailsCount] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('ewms_enterprise_emails_v3');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed.filter((e: any) => e.isUnread).length;
      }
    } catch {}
    return 0;
  });

  useEffect(() => {
    const handleEmailsUpdated = (e: any) => {
      if (e.detail && typeof e.detail.unreadCount === 'number') {
        setUnreadEmailsCount(e.detail.unreadCount);
      }
    };
    window.addEventListener('ewms_emails_updated', handleEmailsUpdated);
    return () => window.removeEventListener('ewms_emails_updated', handleEmailsUpdated);
  }, []);

  const currentUserId = currentUser?.id;

  // Periodic live notification polling (every 25 seconds) when authenticated
  useEffect(() => {
    if (!currentUserId || !getValidAuthToken()) return;
    const timer = setInterval(() => {
      refreshNotifications();
    }, 25000);
    return () => clearInterval(timer);
  }, [currentUserId]);



  // ── Real-Time Socket.IO Notification Stream ──
  useEffect(() => {
    const token = getValidAuthToken();
    if (!currentUser || !token) return;

    let socket: any = null;
    try {
      socket = io(getBackendBaseUrl() || undefined, {
        transports: ['websocket', 'polling'],
        withCredentials: true,
        auth: { token }
      });

      socket.on('ewms_notification', (notif: EwmsNotification) => {
        setNotifications(prev => [notif, ...prev.filter(n => n.id !== notif.id)]);
        showToast(notif.title, notif.message, 'info');
      });
    } catch (e) {
      console.warn('Socket.IO connection deferred:', e);
    }

    return () => {
      if (socket) socket.disconnect();
    };
  }, [currentUser]);

  // Detect client public IP on mount
  useEffect(() => {
    fetch('https://api.ipify.org?format=json')
      .then(res => res.json())
      .then(data => {
        if (data && data.ip) {
          setDetectedIp(data.ip);
        }
      })
      .catch(() => {
        setDetectedIp('');
      });
  }, []);

  const sanitizeEmployeeRecord = (emp: any, idx?: number): Employee => {
    const item = { ...emp };
    if (!item.employeeId && idx !== undefined) {
      item.employeeId = `2026${(idx + 1).toString().padStart(8, '0')}`;
    }
    if (!item.approvalStatus) {
      item.approvalStatus = 'Approved';
    }
    if (!item.kycStatus) {
      item.kycStatus = 'Verified';
    }
    return item;
  };

  // Sync live EWMS data from backend API server (Port 5000) only when authenticated
  useEffect(() => {
    const syncFromBackend = async () => {
      if (!isLoaded || !currentUserId || !getValidAuthToken()) return;
      try {
        const isOnline = await api.checkBackendHealth();
        if (!isOnline) return;

        const [tRes, eRes, aRes, kRes, oRes, lRes, offRes, notifRes, pRes, annRes, tktRes, meetRes, expRes, leadRes, docRes, invRes, auditRes, cltRes, svcRes, cmsRes] = await Promise.allSettled([
          api.getTasks(),
          api.getEmployees(),
          api.getAttendance(),
          api.getKpis(),
          api.getOkrs(),
          api.getLeaves(),
          api.getOfferLetters(),
          api.getNotifications(),
          api.getProjects(),
          api.getAnnouncements(),
          api.getTickets(),
          api.getMeetings(),
          api.getExpenses(),
          api.getLeads(),
          api.getDocuments(),
          api.getInvoices(),
          api.getAuditLogs(),
          api.getClients(),
          api.getServices(),
          api.getCms()
        ]);

        if (tRes.status === 'fulfilled' && Array.isArray(tRes.value?.tasks)) {
          setTasks(tRes.value.tasks);
        }
        if (eRes.status === 'fulfilled') {
          const rawEmps = Array.isArray(eRes.value?.employees) ? eRes.value.employees : [];
          const validEmployees = rawEmps.filter((e: any) => !isExcludedWorkforceRecord(e));
          setEmployees(validEmployees.map((e: any, idx: number) => sanitizeEmployeeRecord(e, idx)));
        }
        if (aRes.status === 'fulfilled' && Array.isArray(aRes.value?.attendance)) {
          setAttendance(aRes.value.attendance);
        }
        if (kRes.status === 'fulfilled' && Array.isArray(kRes.value?.kpis)) {
          setKpis(kRes.value.kpis);
        }
        if (oRes.status === 'fulfilled' && Array.isArray(oRes.value?.okrs)) {
          setOkrs(oRes.value.okrs);
        }
        if (lRes.status === 'fulfilled' && Array.isArray(lRes.value?.leaves)) {
          setLeaves(lRes.value.leaves);
        }
        if (offRes.status === 'fulfilled' && Array.isArray(offRes.value?.offerLetters)) {
          setOfferLetters(offRes.value.offerLetters);
        }
        if (notifRes.status === 'fulfilled' && Array.isArray(notifRes.value?.notifications)) {
          setNotifications(notifRes.value.notifications);
        }
        if (pRes.status === 'fulfilled' && Array.isArray(pRes.value?.projects)) {
          const mappedProjects: Project[] = pRes.value.projects.map((p: any) => ({
            id: p.id,
            title: p.title,
            clientName: p.client || p.clientName || 'Internal Client',
            clientId: p.clientId || 'cli-1',
            status: (p.status as ProjectStatus) || 'Planning',
            progress: typeof p.completionRate === 'number' ? p.completionRate : (p.progress || 0),
            budget: typeof p.budget === 'number' ? p.budget : 0,
            expenses: typeof p.expenses === 'number' ? p.expenses : 0,
            startDate: p.startDate || new Date().toISOString().split('T')[0],
            targetEndDate: p.deadline || p.targetEndDate || '2026-12-31',
            assignedTeam: Array.isArray(p.teamMembers) ? p.teamMembers : (p.assignedTeam || ['Managing Director']),
            techStack: p.techStack || ['React', 'TypeScript', 'Node.js', 'PostgreSQL'],
            serviceCategory: p.serviceCategory || 'Enterprise Software',
            description: p.description || '',
            milestones: Array.isArray(p.milestones) ? p.milestones : [],
            tasks: Array.isArray(p.tasks) ? p.tasks : [],
            documentsCount: p.documentsCount || 0,
            priority: p.priority || 'High'
          }));
          setProjects(mappedProjects);
        }
        if (annRes.status === 'fulfilled' && Array.isArray(annRes.value?.announcements) && annRes.value.announcements.length > 0) {
          const mappedAnnouncements: CommunityAnnouncement[] = annRes.value.announcements.map((a: any) => ({
            id: a.id,
            title: a.title,
            content: a.content,
            authorName: a.author || 'Managing Director',
            authorRole: a.authorRole || 'Managing Director',
            authorAvatar: a.authorAvatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
            isDirectorPost: a.authorRole?.includes('Director') || true,
            priority: (a.priority as any) || 'Urgent',
            postedAt: a.publishedAt ? new Date(a.publishedAt).toLocaleDateString('en-US', { hour: '2-digit', minute: '2-digit' }) : 'Today',
            likes: Array.isArray(a.readBy) ? a.readBy.length : 0,
            likedBy: Array.isArray(a.readBy) ? a.readBy : [],
            tags: a.tags || ['Enterprise Update', 'Official Announcement'],
            meetingLink: a.meetingLink
          }));
          setAnnouncements(mappedAnnouncements);
        }
        if (tktRes.status === 'fulfilled' && Array.isArray(tktRes.value?.tickets) && tktRes.value.tickets.length > 0) {
          const mappedTickets: SupportTicket[] = tktRes.value.tickets.map((t: any) => ({
            id: t.id,
            ticketNumber: t.ticketNumber || `TKT-${t.id.slice(0, 6)}`,
            subject: t.title || t.subject,
            clientName: t.requestedBy || t.clientName || 'Staff Member',
            clientEmail: t.requestedByEmail || t.clientEmail,
            priority: (t.priority as any) || 'Medium',
            status: (t.status as any) || 'Open',
            assignedTo: t.assignedTo || 'Unassigned',
            category: (t.category as any) || 'General Query',
            slaHoursRemaining: t.slaHoursRemaining || 24,
            createdAt: t.createdAt ? new Date(t.createdAt).toLocaleString() : 'Just now',
            messages: Array.isArray(t.messages) ? t.messages : (t.description ? [{
              id: 'msg-' + t.id,
              sender: t.requestedBy || 'Staff Member',
              isClient: true,
              text: t.description,
              timestamp: t.createdAt ? new Date(t.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '09:00 AM'
            }] : [])
          }));
          setTickets(mappedTickets);
        }
        if (meetRes.status === 'fulfilled' && Array.isArray(meetRes.value?.meetings) && meetRes.value.meetings.length > 0) {
          const mappedMeetings: CalendarMeeting[] = meetRes.value.meetings.map((m: any) => {
            const meetingDate = m.meetingTime ? m.meetingTime.split('T')[0] : new Date().toISOString().split('T')[0];
            const meetingTimeStr = m.meetingTime ? new Date(m.meetingTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '10:00 AM';
            return {
              id: m.id,
              title: m.title,
              type: m.type || 'Internal Sync',
              date: m.date || meetingDate,
              time: m.time || meetingTimeStr,
              attendees: Array.isArray(m.attendees) ? m.attendees : ['Engineering Squad'],
              location: m.meetUrl ? 'Google Meet' : (m.location || 'Online'),
              meetUrl: m.meetUrl || 'https://meet.google.com/enx-edwm-all',
              description: m.agenda || m.description || 'Sprint sync'
            };
          });
          setMeetings(mappedMeetings);
        }
        if (expRes.status === 'fulfilled' && Array.isArray(expRes.value?.expenses)) {
          const mappedExpenses: ExpenseRecord[] = expRes.value.expenses.map((e: any) => ({
            id: e.id,
            category: (e.category as any) || 'Office & Admin',
            description: e.description || e.title || 'Operational Expense',
            amount: Number(e.amount || 0),
            date: e.date || new Date().toISOString().split('T')[0],
            vendor: e.vendor || e.employeeName || 'Vendor',
            receiptUrl: e.receiptUrl,
            paidBy: e.employeeName || 'Corporate Account'
          }));
          setExpenses(mappedExpenses);
        }
        if (leadRes.status === 'fulfilled' && Array.isArray(leadRes.value?.leads)) {
          const mappedLeads: Lead[] = leadRes.value.leads.map((l: any) => ({
            id: l.id,
            name: l.name,
            company: l.company,
            email: l.email || '',
            phone: l.phone || '',
            source: (l.source as any) || 'Website Form',
            status: (l.status as LeadStatus) || 'New Lead',
            estimatedValue: Number(l.estimatedValue || 0),
            serviceInterested: l.serviceInterested || 'Enterprise Software',
            assignedSalesperson: l.assignedSalesperson || 'Managing Director',
            probability: typeof l.probability === 'number' ? l.probability : 20,
            nextFollowUpDate: l.nextFollowUpDate || '',
            notes: l.notes || '',
            activities: Array.isArray(l.activities) ? l.activities : [],
            createdAt: l.createdAt ? new Date(l.createdAt).toISOString().split('T')[0] : new Date().toISOString().split('T')[0]
          }));
          setLeads(mappedLeads);
        }
        if (docRes.status === 'fulfilled' && Array.isArray(docRes.value?.documents)) {
          const mappedDocs: VaultDocument[] = docRes.value.documents.map((d: any) => ({
            id: d.id,
            title: d.title,
            category: (d.category as any) || 'Technical Docs',
            version: d.version || 'v1.0',
            fileFormat: d.fileFormat || 'PDF',
            fileSize: d.fileSize || '1.0 MB',
            uploadedBy: d.uploadedBy || 'Admin',
            uploadDate: d.uploadDate || (d.createdAt ? new Date(d.createdAt).toISOString().split('T')[0] : '2026-01-01'),
            accessPermission: (d.accessPermission as any) || 'Internal',
            tags: Array.isArray(d.tags) ? d.tags : [],
            url: d.url || '#',
            employeeId: d.employeeId,
            verificationStatus: (d.verificationStatus as any) || 'Verified',
            verifiedBy: d.verifiedBy,
            verifiedAt: d.verifiedAt
          }));
          setDocuments(mappedDocs);
        }
        if (invRes.status === 'fulfilled' && Array.isArray(invRes.value?.invoices)) {
          setInvoices(invRes.value.invoices);
        }
        if (auditRes.status === 'fulfilled' && Array.isArray(auditRes.value?.logs)) {
          const mappedLogs: AuditLog[] = auditRes.value.logs.map((l: any) => ({
            id: l.id,
            userId: l.userId || currentUserId || 'system',
            userName: l.actor || 'System',
            userRole: l.userRole || 'Super Admin',
            action: l.action,
            module: l.category || 'Security',
            details: l.details,
            ipAddress: l.ipAddress || '127.0.0.1',
            timestamp: l.timestamp ? new Date(l.timestamp).toLocaleString() : 'Just now'
          }));
          setAuditLogs(mappedLogs);
        }
        if (cltRes.status === 'fulfilled' && Array.isArray(cltRes.value?.clients) && cltRes.value.clients.length > 0) {
          setClients(cltRes.value.clients);
        }
        if (svcRes.status === 'fulfilled' && Array.isArray(svcRes.value?.services) && svcRes.value.services.length > 0) {
          setServices(svcRes.value.services);
        }
        if (cmsRes.status === 'fulfilled' && cmsRes.value?.cms) {
          setCms(prev => ({ ...prev, ...cmsRes.value.cms }));
        }
      } catch (err) {
        console.warn('Backend live sync fallback to local cache:', err);
      }
    };

    syncFromBackend();
  }, [isLoaded, currentUserId]);

  useEffect(() => {
    try {
      // Clear all legacy stores to ensure clean production slate (preserving authentication & active preferences)
      try {
        const preservedKeys = [
          STORAGE_KEY,
          'ewms_token',
          'ewms_auth_token',
          'ewms_portal_theme',
          'ewms_sidebar_width',
          'ewms_enterprise_emails_v3',
          'ewms_active_timer_task_id',
          'ewms_active_timer_seconds',
          'ewms_active_timer_running',
          'ewms_active_session_id',
          'ewms_read_notif_ids'
        ];
        Object.keys(localStorage).forEach(k => {
          if (
            (k.startsWith('enterprenex_') || k.startsWith('ewms_')) &&
            !preservedKeys.includes(k)
          ) {
            localStorage.removeItem(k);
          }
        });
      } catch {}

      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        setClients(parsed.clients || []);
        setProjects(parsed.projects || []);
        if (parsed.services && parsed.services.length > 0) setServices(parsed.services);
        setLeads(parsed.leads || []);
        setInvoices(parsed.invoices || []);
        setExpenses(parsed.expenses || []);
        if (parsed.employees && Array.isArray(parsed.employees)) {
          const validEmployees = parsed.employees.filter((e: any) => !isExcludedWorkforceRecord(e));
          const sanitized = validEmployees.map((emp: any, idx: number) => sanitizeEmployeeRecord(emp, idx));
          setEmployees(sanitized);
        } else {
          setEmployees([]);
        }
        setAttendance(parsed.attendance || []);
        setLeaves(parsed.leaves || []);
        setTasks(parsed.tasks || []);
        setTickets(parsed.tickets || []);
        setDocuments(parsed.documents || []);
        setMeetings(Array.isArray(parsed.meetings) ? parsed.meetings : []);
        setAnnouncements(Array.isArray(parsed.announcements) ? parsed.announcements : []);
        setChatMessages(Array.isArray(parsed.chatMessages) ? parsed.chatMessages : []);
        if (parsed.cms) setCms(parsed.cms);
        if (parsed.auditLogs) setAuditLogs(parsed.auditLogs);
        if (parsed.apiKeys) setApiKeys(parsed.apiKeys);
        if (parsed.currentUser) {
          const cur = parsed.currentUser;
          if (!cur.employeeId) {
            const matched = INITIAL_EMPLOYEES.find(
              e => e.email?.toLowerCase() === cur.email?.toLowerCase() || e.name?.toLowerCase() === cur.name?.toLowerCase()
            );
            if (matched?.employeeId) {
              cur.employeeId = matched.employeeId;
            }
          }
          setCurrentUser(cur);
        }
        if (parsed.ipSettings) {
          setIpSettings(parsed.ipSettings);
        }
        if (parsed.offerLetters && Array.isArray(parsed.offerLetters) && parsed.offerLetters.length > 0) {
          setOfferLetters(parsed.offerLetters);
        }
      }
    } catch (e) {
      console.warn('Could not parse saved admin state:', e);
    }
    setIsLoaded(true);
  }, []);

  useEffect(() => {
    if (!isLoaded) return;
    try {
      localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({
          currentUser,
          clients,
          projects,
          services,
          leads,
          invoices,
          expenses,
          employees,
          attendance,
          leaves,
          tasks,
          tickets,
          documents,
          meetings,
          cms,
          auditLogs,
          apiKeys,
          ipSettings,
          offerLetters
        })
      );
    } catch (e) {
      console.warn('Could not save admin state:', e);
    }
  }, [
    isLoaded,
    currentUser,
    clients,
    projects,
    services,
    leads,
    invoices,
    expenses,
    employees,
    attendance,
    leaves,
    tasks,
    tickets,
    documents,
    meetings,
    cms,
    auditLogs,
    apiKeys,
    ipSettings,
    offerLetters
  ]);

  const showToast = (title: string, message: string, type: 'success' | 'info' | 'warning' | 'error' = 'success') => {
    const id = 'toast-' + Math.random().toString(36).substr(2, 9);
    setToasts(prev => [...prev, { id, title, message, type }]);
    setTimeout(() => {
      removeToast(id);
    }, 4000);
  };

  const removeToast = (id: string) => {
    setToasts(prev => prev.filter(t => t.id !== id));
  };

  const logAction = (action: string, moduleName: string, details: string) => {
    const newLog: AuditLog = {
      id: 'log-' + Date.now(),
      userId: currentUser?.id || 'usr-1',
      userName: currentUser?.name || 'Admin',
      userRole: currentUser?.role || 'Super Admin',
      action,
      module: moduleName,
      ipAddress: detectedIp || 'Unknown',
      timestamp: 'Just now',
      details
    };
    setAuditLogs(prev => [newLog, ...prev]);
  };

  const login = (user: AdminUser) => {
    setCurrentUser(user);
    try {
      const currentSaved = localStorage.getItem(STORAGE_KEY);
      const parsed = currentSaved ? JSON.parse(currentSaved) : {};
      parsed.currentUser = user;
      localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
    } catch {}
    logAction('User Logged In', 'Authentication', `${user.name} (${user.email}) logged in successfully.`);
    showToast('Welcome back', `Logged in as ${user.name}`, 'success');
  };

  const logout = () => {
    const token = localStorage.getItem('ewms_auth_token') || localStorage.getItem('ewms_token');
    fetch('/api/v1/auth/logout', {
      method: 'POST',
      credentials: 'include',
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    }).catch(() => {});

    if (currentUser) {
      logAction('User Logged Out', 'Authentication', `${currentUser.name} signed out.`);
    }
    setCurrentUser(null);
    try {
      const currentSaved = localStorage.getItem(STORAGE_KEY);
      if (currentSaved) {
        const parsed = JSON.parse(currentSaved);
        delete parsed.currentUser;
        localStorage.setItem(STORAGE_KEY, JSON.stringify(parsed));
      }
      localStorage.removeItem('ewms_token');
      localStorage.removeItem('ewms_auth_token');
    } catch {}
    showToast('Logged Out', 'You have been safely signed out.', 'info');
  };

  const switchUser = (_userId: string) => {
    showToast('Authentication Required', 'Direct client-side role switching is disabled. Please sign out and authenticate as the target account.', 'warning');
  };

  const updateCurrentUser = (updates: Partial<AdminUser>) => {
    setCurrentUser(prev => (prev ? { ...prev, ...updates } : null));
    showToast('Profile Updated', 'Profile photo & settings updated.', 'success');
  };

  const addClient = (clientData: Omit<Client, 'id' | 'createdAt' | 'documents' | 'paymentHistory'>) => {
    const tempId = 'clt-' + Date.now();
    const newClient: Client = {
      ...clientData,
      id: tempId,
      documents: [],
      paymentHistory: [],
      createdAt: new Date().toISOString().split('T')[0]
    };
    setClients(prev => [newClient, ...prev]);
    api.createClient(clientData)
      .then((res) => {
        if (res?.client?.id) {
          setClients(prev => prev.map(c => (c.id === tempId ? res.client : c)));
        }
      })
      .catch(() => {});
    logAction('Created Client', 'Client Management', `Added ${newClient.companyName}`);
    showToast('Client Created', `${newClient.companyName} was added to the directory.`, 'success');
  };

  const updateClient = (id: string, updates: Partial<Client>) => {
    setClients(prev => prev.map(c => c.id === id ? { ...c, ...updates } : c));
    api.updateClient(id, updates).catch(() => {});
    logAction('Updated Client', 'Client Management', `Updated client record for ID: ${id}`);
    showToast('Client Updated', 'Client details saved successfully.', 'success');
  };

  const deleteClient = (id: string) => {
    const client = clients.find(c => c.id === id);
    setClients(prev => prev.filter(c => c.id !== id));
    api.deleteClient(id).catch(() => {});
    logAction('Deleted Client', 'Client Management', `Removed client ${client?.companyName || id}`);
    showToast('Client Removed', 'Client has been deleted.', 'warning');
  };

  const addProject = (projectData: Omit<Project, 'id' | 'documentsCount' | 'tasks'>) => {
    const tempId = 'prj-' + Date.now();
    const newProject: Project = {
      ...projectData,
      id: tempId,
      documentsCount: 0,
      tasks: []
    };
    setProjects(prev => [newProject, ...prev]);
    logAction('Created Project', 'Project Management', `Created project ${newProject.title} for ${newProject.clientName}`);
    showToast('Project Created', `${newProject.title} is now tracked in pipeline.`, 'success');

    // Live backend database persistence
    api.createProject({
      title: newProject.title,
      description: newProject.description,
      client: newProject.clientName,
      status: newProject.status,
      budget: newProject.budget,
      startDate: newProject.startDate,
      deadline: newProject.targetEndDate,
      teamMembers: newProject.assignedTeam,
      milestones: newProject.milestones || []
    }).then(res => {
      if (res?.project?.id) {
        setProjects(prev => prev.map(p => p.id === tempId ? { ...p, id: res.project.id } : p));
      }
    }).catch(err => {
      console.warn('Backend createProject deferred/offline:', err);
    });
  };

  const updateProject = (id: string, updates: Partial<Project>) => {
    setProjects(prev => prev.map(p => p.id === id ? { ...p, ...updates } : p));
    logAction('Updated Project', 'Project Management', `Modified project details for ID: ${id}`);
    showToast('Project Updated', 'Project updated successfully.', 'success');

    // Live backend database persistence
    api.updateProject(id, {
      title: updates.title,
      description: updates.description,
      client: updates.clientName,
      status: updates.status,
      budget: updates.budget,
      deadline: updates.targetEndDate,
      completionRate: updates.progress
    }).catch(err => {
      console.warn('Backend updateProject deferred/offline:', err);
    });
  };

  const updateProjectStatus = (id: string, status: ProjectStatus) => {
    const prj = projects.find(p => p.id === id);
    setProjects(prev => prev.map(p => p.id === id ? { ...p, status } : p));
    logAction('Project Status Changed', 'Project Management', `Moved ${prj?.title || id} to ${status}`);
    showToast('Status Updated', `Project status changed to ${status}.`, 'info');

    // Live backend database persistence
    api.updateProject(id, { status }).catch(err => {
      console.warn('Backend updateProjectStatus deferred/offline:', err);
    });
  };

  const deleteProject = (id: string) => {
    const prj = projects.find(p => p.id === id);
    setProjects(prev => prev.filter(p => p.id !== id));
    logAction('Deleted Project', 'Project Management', `Removed project ${prj?.title || id}`);
    showToast('Project Deleted', 'Project has been removed.', 'warning');

    // Live backend database persistence
    api.deleteProject(id).catch(err => {
      console.warn('Backend deleteProject deferred/offline:', err);
    });
  };

  const addService = (serviceData: Omit<ServiceCatalogueItem, 'id' | 'leadsCount'>) => {
    const tempId = 'svc-' + Date.now();
    const newService: ServiceCatalogueItem = {
      ...serviceData,
      id: tempId,
      leadsCount: 0
    };
    setServices(prev => [...prev, newService]);
    api.createService(serviceData)
      .then((res) => {
        if (res?.service?.id) {
          setServices(prev => prev.map(s => (s.id === tempId ? res.service : s)));
        }
      })
      .catch(() => {});
    logAction('Added Service', 'Services Management', `Added ${newService.name} to catalogue`);
    showToast('Service Added', `${newService.name} added to service offerings.`, 'success');
  };

  const updateService = (id: string, updates: Partial<ServiceCatalogueItem>) => {
    setServices(prev => prev.map(s => s.id === id ? { ...s, ...updates } : s));
    api.updateService(id, updates).catch(() => {});
    logAction('Updated Service', 'Services Management', `Updated service parameters for ID: ${id}`);
    showToast('Service Updated', 'Service catalogue updated.', 'success');
  };

  const toggleServiceActive = (id: string) => {
    const svc = services.find(s => s.id === id);
    if (!svc) return;
    const newState = !svc.active;
    setServices(prev => prev.map(s => s.id === id ? { ...s, active: newState } : s));
    api.updateService(id, { active: newState }).catch(() => {});
    logAction('Toggled Service Status', 'Services Management', `${svc.name} is now ${newState ? 'Active' : 'Inactive'}`);
    showToast('Service Status', `${svc.name} is now ${newState ? 'Active' : 'Inactive'}.`, 'info');
  };

  const deleteService = (id: string) => {
    setServices(prev => prev.filter(s => s.id !== id));
    api.deleteService(id).catch(() => {});
    showToast('Service Removed', 'Service removed from catalogue.', 'warning');
  };

  const addLead = (leadData: Omit<Lead, 'id' | 'createdAt' | 'activities'>) => {
    const tempId = 'lead-' + Date.now();
    const newLead: Lead = {
      ...leadData,
      id: tempId,
      activities: [],
      createdAt: new Date().toISOString().split('T')[0]
    };
    setLeads(prev => [newLead, ...prev]);
    logAction('Created Lead', 'Lead & CRM', `Added lead ${newLead.name} (${newLead.company})`);
    showToast('Lead Added', `Lead for ${newLead.company} created.`, 'success');

    // Live backend database persistence
    api.createLead({
      name: newLead.name,
      company: newLead.company,
      email: newLead.email,
      phone: newLead.phone,
      source: newLead.source,
      status: newLead.status,
      estimatedValue: newLead.estimatedValue,
      serviceInterested: newLead.serviceInterested,
      assignedSalesperson: newLead.assignedSalesperson,
      probability: newLead.probability,
      nextFollowUpDate: newLead.nextFollowUpDate,
      notes: newLead.notes
    }).then(res => {
      if (res?.lead?.id) {
        setLeads(prev => prev.map(l => l.id === tempId ? { ...l, id: res.lead.id } : l));
      }
    }).catch(err => {
      console.warn('Backend createLead deferred/offline:', err);
    });
  };

  const updateLead = (id: string, updates: Partial<Lead>) => {
    setLeads(prev => prev.map(l => l.id === id ? { ...l, ...updates } : l));
    showToast('Lead Updated', 'Lead details saved.', 'success');

    // Live backend database persistence
    api.updateLead(id, updates).catch(err => {
      console.warn('Backend updateLead deferred/offline:', err);
    });
  };

  const updateLeadStatus = (id: string, status: LeadStatus) => {
    const lead = leads.find(l => l.id === id);
    setLeads(prev => prev.map(l => l.id === id ? { ...l, status } : l));
    logAction('Lead Stage Moved', 'Lead & CRM', `Moved ${lead?.company || id} to ${status}`);
    showToast('Pipeline Updated', `${lead?.company} moved to ${status}.`, 'info');

    // Live backend database persistence
    api.updateLead(id, { status }).catch(err => {
      console.warn('Backend updateLeadStatus deferred/offline:', err);
    });
  };

  const addLeadActivity = (leadId: string, activity: { type: 'Call' | 'Meeting' | 'Email' | 'Note'; summary: string }) => {
    const newAct = {
      id: 'act-' + Date.now(),
      ...activity,
      date: new Date().toISOString().split('T')[0],
      author: currentUser?.name || 'Sales Rep'
    };
    setLeads(prev => prev.map(l => l.id === leadId ? { ...l, activities: [newAct, ...l.activities] } : l));
    showToast('Activity Logged', `${activity.type} recorded.`, 'success');

    // Live backend database persistence
    api.logLeadActivity(leadId, activity).catch(err => {
      console.warn('Backend logLeadActivity deferred/offline:', err);
    });
  };

  const deleteLead = (id: string) => {
    setLeads(prev => prev.filter(l => l.id !== id));
    showToast('Lead Deleted', 'Lead removed from CRM.', 'warning');

    // Live backend database persistence
    api.deleteLead(id).catch(err => {
      console.warn('Backend deleteLead deferred/offline:', err);
    });
  };

  const addInvoice = (invData: Omit<Invoice, 'id' | 'paidAmount'>) => {
    const tempId = 'inv-' + Date.now();
    const newInv: Invoice = {
      ...invData,
      id: tempId,
      paidAmount: invData.status === 'Paid' ? invData.totalAmount : 0
    };
    setInvoices(prev => [newInv, ...prev]);
    api.createInvoice(invData)
      .then((res) => {
        if (res?.invoice) {
          setInvoices(prev => prev.map(inv => (inv.id === tempId ? res.invoice : inv)));
        }
        logAction('Generated Invoice', 'Finance & Billing', `Created invoice ${newInv.invoiceNumber} for ₹${newInv.totalAmount.toLocaleString('en-IN')}`);
        showToast('Invoice Created', `${newInv.invoiceNumber} generated for ${newInv.clientName}.`, 'success');
      })
      .catch((err: any) => {
        setInvoices(prev => prev.filter(inv => inv.id !== tempId));
        showToast('Invoice Creation Failed', err?.message || 'Unable to save invoice.', 'error');
      });
  };

  const updateInvoice = (id: string, updates: Partial<Invoice>) => {
    setInvoices(prev => prev.map(inv => inv.id === id ? { ...inv, ...updates } : inv));
    api.updateInvoice(id, updates).catch(() => {});
    showToast('Invoice Updated', 'Invoice saved.', 'success');
  };

  const recordInvoicePayment = (id: string, amount: number, method = 'Direct Bank Transfer', reference?: string) => {
    const inv = invoices.find(i => i.id === id);
    if (!inv) return;
    const prevSnapshot = inv;
    const nextPaid = Math.min(inv.totalAmount, Math.round(((inv.paidAmount || 0) + Number(amount)) * 100) / 100);
    const isFullyPaid = nextPaid >= inv.totalAmount - 0.01;
    const ref = reference || `CMS-UTR-${Date.now().toString().slice(-6)}`;

    setInvoices(prev => prev.map(i => i.id === id ? {
      ...i,
      paidAmount: nextPaid,
      status: isFullyPaid ? 'Paid' : 'Partially Paid',
      paymentDate: isFullyPaid ? new Date().toISOString().split('T')[0] : i.paymentDate,
      paymentMethod: method,
      paymentReference: ref
    } : i));

    api.recordInvoicePayment(id, amount, method, ref)
      .then((res) => {
        if (res?.invoice) {
          setInvoices(prev => prev.map(i => (i.id === id ? res.invoice : i)));
        }
        logAction(isFullyPaid ? 'Invoice Paid' : 'Partial Payment', 'Finance & Billing', `Recorded ₹${Number(amount).toLocaleString('en-IN')} on ${inv.invoiceNumber}`);
        showToast(isFullyPaid ? 'Settlement Completed' : 'Partial Payment Recorded', res?.message || `Updated ${inv.invoiceNumber}.`, 'success');
      })
      .catch((err: any) => {
        setInvoices(prev => prev.map(i => (i.id === id ? prevSnapshot : i)));
        showToast('Payment Rejected', err?.message || 'Unable to record payment.', 'error');
      });
  };

  const markInvoicePaid = (id: string, method = 'Direct Bank Transfer') => {
    const inv = invoices.find(i => i.id === id);
    if (!inv) return;
    const remaining = Math.max(0, Math.round((inv.totalAmount - (inv.paidAmount || 0)) * 100) / 100);
    if (remaining > 0) {
      recordInvoicePayment(id, remaining, method);
    }
  };

  const sendPaymentReminder = (id: string) => {
    const inv = invoices.find(i => i.id === id);
    showToast('Reminder Sent', `Automated payment reminder sent to ${inv?.clientName}.`, 'info');
  };

  const addExpense = (expData: Omit<ExpenseRecord, 'id'>) => {
    const tempId = 'exp-' + Date.now();
    const newExp: ExpenseRecord = {
      ...expData,
      id: tempId
    };
    setExpenses(prev => [newExp, ...prev]);
    logAction('Recorded Expense', 'Finance & Billing', `Added ₹${newExp.amount.toLocaleString('en-IN')} for ${newExp.description}`);
    showToast('Expense Logged', `Recorded ₹${newExp.amount.toLocaleString('en-IN')}.`, 'success');

    // Live backend database persistence
    api.submitExpense({
      title: newExp.description,
      category: newExp.category,
      amount: newExp.amount,
      date: newExp.date,
      description: newExp.description,
      receiptUrl: newExp.receiptUrl
    }).then(res => {
      if (res?.expense?.id) {
        setExpenses(prev => prev.map(e => e.id === tempId ? { ...e, id: res.expense.id } : e));
      }
    }).catch(err => {
      console.warn('Backend submitExpense deferred/offline:', err);
    });
  };

  const addEmployee = (empData: Omit<Employee, 'id'>) => {
    const tempId = 'emp-' + Date.now();
    const optimisticEmp: Employee = {
      ...empData,
      id: tempId,
      mustChangePassword: empData.mustChangePassword !== undefined ? empData.mustChangePassword : true
    };
    setEmployees(prev => [...prev, optimisticEmp]);

    api.createEmployee(empData)
      .then((res) => {
        if (res?.employee) {
          setEmployees(prev =>
            prev.map(e => (e.id === tempId ? { ...optimisticEmp, ...res.employee } : e))
          );
        }
        logAction('Added Employee', 'Team Management', `Added ${empData.name} to ${empData.department}`);
        showToast('Team Member Added', res?.message || `${empData.name} added to the organization roster.`, 'success');
      })
      .catch((err: any) => {
        setEmployees(prev => prev.filter(e => e.id !== tempId));
        showToast('Employee Creation Failed', err?.message || 'Unable to register employee.', 'error');
      });
  };

  const updateEmployee = (id: string, updates: Partial<Employee>) => {
    let previousSnapshot: Employee | undefined;
    setEmployees(prev =>
      prev.map(e => {
        if (e.id === id || e.employeeId === id) {
          previousSnapshot = e;
          const updated = { ...e, ...updates };
          if (currentUser && (currentUser.id === e.id || currentUser.email === e.email || currentUser.employeeId === e.employeeId)) {
            setCurrentUser(prevUser => (prevUser ? { ...prevUser, avatar: updated.avatar || prevUser.avatar } : null));
          }
          return updated;
        }
        return e;
      })
    );

    api.updateEmployee(id, updates)
      .then((res) => {
        if (res?.employee) {
          setEmployees(prev =>
            prev.map(e => (e.id === id || e.employeeId === id ? { ...e, ...res.employee } : e))
          );
        }
        showToast('Employee Updated', res?.message || 'Employee record updated.', 'success');
      })
      .catch((err: any) => {
        if (previousSnapshot) {
          setEmployees(prev => prev.map(e => (e.id === id || e.employeeId === id ? previousSnapshot! : e)));
        }
        showToast('Update Rejected', err?.message || 'Unable to update employee record.', 'error');
      });
  };

  const updateMyContactInfo = async (personalPhone: string, personalEmail: string) => {
    try {
      await api.updateMyContact({ personalPhone, personalEmail });
    } catch (err) {
      console.warn('Backend contact update fallback:', err);
    }
    setEmployees(prev =>
      prev.map(e => {
        if (currentUser && (e.id === currentUser.id || e.email === currentUser.email || e.employeeId === currentUser.employeeId)) {
          return { ...e, personalPhone, personalEmail };
        }
        return e;
      })
    );
    showToast('Contact Updated', 'Your personal contact details have been saved securely.', 'success');
  };

  const completePasswordSetup = (employeeIdOrEmail: string, newPassword: string) => {
    const clean = employeeIdOrEmail.trim().toLowerCase();
    setEmployees(prev =>
      prev.map(e => {
        if (
          (e.employeeId && e.employeeId.toLowerCase() === clean) ||
          e.id.toLowerCase() === clean ||
          (e.email && e.email.toLowerCase() === clean)
        ) {
          return {
            ...e,
            password: newPassword,
            mustChangePassword: false,
            temporaryPassword: undefined,
            status: 'Active'
          };
        }
        return e;
      })
    );

    if (currentUser) {
      setCurrentUser(prevUser => (prevUser ? { ...prevUser, mustChangePassword: false } : null));
    }
    logAction('Password Setup Completed', 'Authentication', `Permanent password configured for ${employeeIdOrEmail}. Temporary password invalidated.`);
    showToast('Password Configured', 'Your permanent password has been set. Workspace unlocked.', 'success');
  };

  const deleteEmployee = async (id: string, purgeDocuments = false) => {
    const emp = employees.find(e => e.id === id || e.employeeId === id);
    if (!emp) return;

    if (emp.email === 'director@enterprenex.solutions' || emp.email === 'director@enterprenexsolution.com' || emp.role.includes('Director') || emp.id === 'emp-1') {
      showToast('Protected Account', 'The Managing Director account cannot be deleted.', 'error');
      return;
    }

    setEmployees(prev => prev.filter(e => e.id !== id && e.employeeId !== id));

    if (purgeDocuments) {
      setDocuments(prev => prev.filter(d =>
        d.employeeId !== emp.employeeId &&
        !d.tags.includes(emp.employeeId) &&
        !d.tags.includes(emp.id)
      ));
    }

    // Call backend API to permanently purge from database
    try {
      await api.deleteEmployee(emp.id || emp.employeeId);
    } catch (err: any) {
      console.warn('Backend delete employee fallback:', err);
    }

    logAction('Deleted Employee', 'Team Management', `Permanently removed employee ${emp.name} (${emp.employeeId || emp.id})`);
    showToast('Employee Deleted', `${emp.name} (${emp.employeeId || emp.id}) permanently removed from company roster.`, 'warning');
  };

  const punchInFlightRef = React.useRef(false);

  const addLeaveRequest = (leaveData: Omit<LeaveRequest, 'id' | 'status'>) => {
    const tempId = 'lv-' + Date.now();
    const newLeave: LeaveRequest = {
      ...leaveData,
      id: tempId,
      status: 'Pending'
    };
    setLeaves(prev => [newLeave, ...prev]);

    api.applyLeave(leaveData)
      .then((res) => {
        if (res?.leave) {
          setLeaves(prev => prev.map(l => (l.id === tempId ? { ...newLeave, ...res.leave } : l)));
        }
        logAction('Leave Requested', 'Team Management', `${newLeave.employeeName} applied for ${newLeave.type} (${newLeave.startDate} to ${newLeave.endDate})`);
        showToast('Leave Submitted', res?.message || `Leave request for ${newLeave.employeeName} has been submitted.`, 'success');
      })
      .catch((err: any) => {
        setLeaves(prev => prev.filter(l => l.id !== tempId));
        showToast('Leave Submission Failed', err?.message || 'Unable to submit leave request.', 'error');
      });
  };

  const updateLeaveStatus = (id: string, status: 'Approved' | 'Rejected') => {
    const targetLeave = leaves.find(l => l.id === id);
    const previousStatus = targetLeave?.status;
    setLeaves(prev => prev.map(l => l.id === id ? { ...l, status } : l));

    api.reviewLeave(id, status)
      .then((res) => {
        if (res?.leave) {
          setLeaves(prev => prev.map(l => (l.id === id ? { ...l, ...res.leave } : l)));
        }
        logAction('Leave Request Processed', 'Team Management', `Leave ID ${id} set to ${status}`);
        showToast('Leave Request', res?.message || `Leave request has been ${status}.`, 'info');

        if (status === 'Approved' && targetLeave) {
          const emp = employees.find(e => e.name === targetLeave.employeeName || (targetLeave.employeeId && e.id === targetLeave.employeeId));
          setAttendance(prev => {
            const todayStr = getIstDateString();
            const isToday = targetLeave.startDate <= todayStr && todayStr <= targetLeave.endDate;
            if (isToday) {
              const existing = prev.find(a => a.date === todayStr && a.employeeName === targetLeave.employeeName);
              if (existing) {
                return prev.map(a => a.id === existing.id ? { ...a, status: 'On Leave', absenceReason: `Approved ${targetLeave.type}` } : a);
              }
              return [
                {
                  id: `att-leave-${Date.now()}`,
                  employeeId: targetLeave.employeeId || emp?.id || emp?.employeeId || 'emp-id',
                  employeeName: targetLeave.employeeName,
                  date: todayStr,
                  checkIn: '-',
                  checkOut: '-',
                  workingHours: 0,
                  status: 'On Leave',
                  absenceReason: `Approved ${targetLeave.type}`
                },
                ...prev
              ];
            }
            return prev;
          });
        }
      })
      .catch((err: any) => {
        if (previousStatus) {
          setLeaves(prev => prev.map(l => (l.id === id ? { ...l, status: previousStatus } : l)));
        }
        showToast('Leave Review Failed', err?.message || 'Unable to process leave decision.', 'error');
      });
  };

  const deleteLeaveRequest = (id: string) => {
    setLeaves(prev => prev.filter(l => l.id !== id));
    showToast('Leave Record Removed', 'Leave entry has been removed.', 'info');
  };

  const markAttendanceToday = (status: 'Present' | 'Late' | 'Half Day' | 'Absent' = 'Present') => {
    if (!currentUser || punchInFlightRef.current) return;
    punchInFlightRef.current = true;

    const now = new Date();
    const timeStr = getIstTimeString(now);
    const dateStr = getIstDateString(now);
    const { hour: istHour, minute: istMin } = getIstHourMinute(now);

    const existingIndex = attendance.findIndex(
      a => a.date === dateStr && (
        a.employeeId === (currentUser.employeeId || currentUser.id) ||
        a.employeeId === currentUser.id ||
        (currentUser.name && a.employeeName.toLowerCase() === currentUser.name.toLowerCase())
      )
    );

    if (existingIndex >= 0) {
      const existing = attendance[existingIndex];
      if (!existing.checkOut || existing.checkOut === '-') {
        let isHalfDay = false;
        if (existing.checkIn) {
          try {
            const inParts = existing.checkIn.match(/(\d+):(\d+)\s*(AM|PM)?/i);
            if (inParts) {
              let h = parseInt(inParts[1], 10);
              const m = parseInt(inParts[2], 10);
              const mer = inParts[3];
              if (mer) {
                if (mer.toUpperCase() === 'PM' && h < 12) h += 12;
                if (mer.toUpperCase() === 'AM' && h === 12) h = 0;
              }
              const diffHours = (istHour * 60 + istMin - (h * 60 + m)) / 60;
              if (diffHours >= 0 && diffHours < 4) {
                isHalfDay = true;
              }
            }
          } catch {
            // fallback
          }
        }

        const finalStatus = isHalfDay ? 'Half Day' : existing.status;
        const updated = [...attendance];
        updated[existingIndex] = {
          ...existing,
          checkOut: timeStr,
          status: finalStatus
        };
        setAttendance(updated);

        api.punchAttendance(finalStatus)
          .then((res) => {
            if (res?.record) {
              setAttendance(prev => prev.map(a => (a.id === existing.id ? { ...a, ...res.record } : a)));
            }
            showToast(
              'Punch Out Recorded',
              res?.message || `Checked out at ${timeStr} IST.`,
              isHalfDay ? 'warning' : 'success'
            );
          })
          .catch((err: any) => {
            setAttendance(prev => prev.map(a => (a.id === existing.id ? existing : a)));
            showToast('Punch Out Rejected', err?.message || 'Unable to record check-out.', 'error');
          })
          .finally(() => {
            punchInFlightRef.current = false;
          });
        return;
      }

      punchInFlightRef.current = false;
      showToast('Attendance Complete', `You have already checked in at ${existing.checkIn} and checked out at ${existing.checkOut} today.`, 'info');
      return;
    }

    // Auto calculate late mark if past 09:30 AM IST
    let initialStatus = status;
    const isLate = istHour > 9 || (istHour === 9 && istMin > 30);
    if (initialStatus === 'Present' && isLate) {
      initialStatus = 'Late';
    }

    const tempId = 'att-' + Date.now();
    const newAtt: AttendanceRecord = {
      id: tempId,
      employeeId: currentUser.employeeId || currentUser.id,
      employeeName: currentUser.name,
      date: dateStr,
      checkIn: timeStr,
      checkOut: '-',
      status: initialStatus
    };
    setAttendance(prev => [newAtt, ...prev]);

    api.punchAttendance(initialStatus)
      .then((res) => {
        if (res?.record) {
          setAttendance(prev => prev.map(a => (a.id === tempId ? { ...newAtt, ...res.record } : a)));
        }
        showToast(
          'Attendance Checked In',
          res?.message || `Marked as ${initialStatus} at ${timeStr} IST${initialStatus === 'Late' ? ' (Late Punch > 09:30 AM IST)' : ''}.`,
          initialStatus === 'Late' ? 'warning' : 'success'
        );
      })
      .catch((err: any) => {
        setAttendance(prev => prev.filter(a => a.id !== tempId));
        showToast('Check-In Rejected', err?.message || 'Duplicate or invalid attendance punch.', 'error');
      })
      .finally(() => {
        punchInFlightRef.current = false;
      });
  };

  const updateAttendanceRecord = (recordId: string, updates: Partial<AttendanceRecord>) => {
    setAttendance(prev => prev.map(a => a.id === recordId ? { ...a, ...updates } : a));
    logAction('Attendance Record Updated', 'Workforce Ops', `Updated attendance record ID ${recordId}`);
    showToast('Attendance Updated', 'Absence incident notes and audit details saved.', 'success');
  };

  const addTask = (taskData: Omit<Task, 'id' | 'createdAt' | 'comments' | 'loggedHours'>) => {
    const generatedId = 'TSK-2026-' + Math.floor(100 + Math.random() * 900);
    const tempId = 'task-' + Date.now();
    const newTask: Task = {
      ...taskData,
      id: tempId,
      taskId: taskData.taskId || generatedId,
      comments: [],
      loggedHours: 0,
      createdAt: getIstDateString()
    };
    setTasks(prev => [newTask, ...prev]);

    api.createTask(taskData)
      .then((res) => {
        if (res?.task) {
          setTasks(prev => prev.map(t => (t.id === tempId ? { ...newTask, ...res.task } : t)));
        }
        logAction('Created Task', 'Task Management', `Created task: ${newTask.taskId} - ${newTask.title}`);
        showToast('Task Created', `Added "${newTask.title}" (${newTask.taskId}) to ${newTask.status}.`, 'success');
      })
      .catch((err: any) => {
        setTasks(prev => prev.filter(t => t.id !== tempId));
        showToast('Task Creation Failed', err?.message || 'Unable to create task.', 'error');
      });
  };

  const updateTask = (id: string, updates: Partial<Task>) => {
    let previousTask: Task | undefined;
    setTasks(prev => prev.map(t => {
      if (t.id === id) {
        previousTask = t;
        return { ...t, ...updates };
      }
      return t;
    }));

    api.updateTask(id, updates)
      .then((res) => {
        if (res?.task) {
          setTasks(prev => prev.map(t => (t.id === id ? { ...t, ...res.task } : t)));
        }
        showToast('Task Updated', 'Task saved.', 'success');
      })
      .catch((err: any) => {
        if (previousTask) {
          setTasks(prev => prev.map(t => (t.id === id ? previousTask! : t)));
        }
        showToast('Task Update Failed', err?.message || 'Unable to save task updates.', 'error');
      });
  };

  const updateTaskStatus = (id: string, status: TaskColumn) => {
    let previousTask: Task | undefined;
    setTasks(prev => prev.map(t => {
      if (t.id === id) {
        previousTask = t;
        return { ...t, status };
      }
      return t;
    }));

    api.updateTask(id, { status })
      .then((res) => {
        if (res?.task) {
          setTasks(prev => prev.map(t => (t.id === id ? { ...t, ...res.task } : t)));
        }
        showToast('Task Moved', `Task shifted to ${status}.`, 'info');
      })
      .catch((err: any) => {
        if (previousTask) {
          setTasks(prev => prev.map(t => (t.id === id ? previousTask! : t)));
        }
        showToast('Status Change Rejected', err?.message || 'Unable to update task status.', 'error');
      });
  };

  const toggleSubtask = (taskId: string, subtaskId: string) => {
    setTasks(prev => prev.map(t => {
      if (t.id !== taskId) return t;
      const nextSubtasks = t.subtasks.map(st => st.id === subtaskId ? { ...st, completed: !st.completed } : st);
      api.updateTask(taskId, { subtasks: nextSubtasks }).catch(() => {});
      return {
        ...t,
        subtasks: nextSubtasks
      };
    }));
  };

  const addTaskComment = (taskId: string, text: string) => {
    const tempId = 'cm-' + Date.now();
    const newComment = {
      id: tempId,
      author: currentUser?.name || 'Admin',
      authorAvatar: currentUser?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
      text,
      createdAt: 'Just now'
    };
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, comments: [...t.comments, newComment] } : t));
    api.addTaskComment(taskId, text)
      .then(() => showToast('Comment Added', 'Your comment was posted.', 'success'))
      .catch((err: any) => {
        setTasks(prev => prev.map(t => t.id === taskId ? { ...t, comments: t.comments.filter(c => c.id !== tempId) } : t));
        showToast('Comment Failed', err?.message || 'Unable to post comment.', 'error');
      });
  };

  const logTaskTime = (taskId: string, hours: number, skipApi = false) => {
    setTasks(prev => prev.map(t => t.id === taskId ? { ...t, loggedHours: Math.round((t.loggedHours + hours) * 100) / 100 } : t));
    if (!skipApi) {
      api.logTaskTime(taskId, hours).catch(() => {});
      showToast('Time Logged', `Logged +${hours} hours on task.`, 'success');
    }
  };

  const submitTaskForReview = (taskId: string, notes?: string) => {
    const targetTask = tasks.find(t => t.id === taskId);
    const prevStatus = targetTask?.status;
    setTasks(prev => prev.map(t => {
      if (t.id !== taskId) return t;
      return {
        ...t,
        status: 'In Review',
        reviewNotes: notes || t.reviewNotes
      };
    }));

    api.reviewTask(taskId, 'submit', notes)
      .then(() => {
        logAction('Submitted Task for Review', 'Task Workflow', `Task ID ${taskId} submitted for Lead review.`);
        showToast('Submitted for Review', 'Task submitted to Team Lead/Director for review approval.', 'info');
        refreshNotifications();
      })
      .catch((err: any) => {
        if (prevStatus) {
          setTasks(prev => prev.map(t => (t.id === taskId ? { ...t, status: prevStatus } : t)));
        }
        showToast('Submission Rejected', err?.message || 'Unable to submit task for review.', 'error');
      });
  };

  const reviewTask = (taskId: string, decision: 'Approved' | 'Revision Required', notes?: string) => {
    const targetTask = tasks.find(t => t.id === taskId);
    const prevStatus = targetTask?.status;
    const nextStatus: TaskColumn = decision === 'Approved' ? 'Completed' : 'Revision Required';
    setTasks(prev => prev.map(t => {
      if (t.id !== taskId) return t;
      return {
        ...t,
        status: nextStatus,
        reviewNotes: notes || t.reviewNotes
      };
    }));

    api.reviewTask(taskId, decision === 'Approved' ? 'approve' : 'rework', notes)
      .then(() => {
        logAction('Task Reviewed', 'Task Workflow', `Task ID ${taskId} was marked as ${nextStatus}.`);
        showToast(
          decision === 'Approved' ? 'Task Approved' : 'Revision Requested',
          decision === 'Approved' ? 'Task marked as Completed & Verified.' : 'Task returned with revision notes.',
          decision === 'Approved' ? 'success' : 'warning'
        );
        refreshNotifications();
      })
      .catch((err: any) => {
        if (prevStatus) {
          setTasks(prev => prev.map(t => (t.id === taskId ? { ...t, status: prevStatus } : t)));
        }
        showToast('Review Rejected', err?.message || 'Unable to review task.', 'error');
      });
  };

  const deleteTask = (id: string) => {
    const prevTasks = tasks;
    setTasks(prev => prev.filter(t => t.id !== id));
    api.deleteTask(id)
      .then(() => showToast('Task Deleted', 'Task removed.', 'warning'))
      .catch((err: any) => {
        setTasks(prevTasks);
        showToast('Delete Rejected', err?.message || 'Unable to delete task.', 'error');
      });
  };

  // EWMS KPI, OKR & Skills Handlers
  const updateKpiMetric = (employeeId: string, metricId: string, actual: string, score: number) => {
    setKpis(prev => prev.map(kpi => {
      if (kpi.employeeId !== employeeId) return kpi;
      const updatedMetrics = kpi.metrics.map(m => m.id === metricId ? { ...m, actual, score } : m);
      const newFinal = Math.round(updatedMetrics.reduce((sum, m) => sum + (m.score * (m.weight / 100)), 0) * 10) / 10;
      return {
        ...kpi,
        metrics: updatedMetrics,
        finalKpiScore: newFinal,
        updatedAt: new Date().toISOString().split('T')[0]
      };
    }));
    showToast('KPI Updated', 'Performance metric recalculation saved.', 'success');
  };

  const updateOkrProgress = (okrId: string, krId: string, current: string, percent: number) => {
    setOkrs(prev => prev.map(okr => {
      if (okr.id !== okrId) return okr;
      const updatedKrs = okr.keyResults.map(kr => kr.id === krId ? { ...kr, current, progressPercent: percent } : kr);
      const overall = Math.round(updatedKrs.reduce((sum, kr) => sum + kr.progressPercent, 0) / updatedKrs.length);
      return {
        ...okr,
        keyResults: updatedKrs,
        progressPercent: overall
      };
    }));
    showToast('OKR Updated', 'Key Result milestone progress logged.', 'success');
  };

  const verifyEmployeeSkill = (employeeId: string, skillName: string, verifiedRating: number) => {
    setEmployees(prev => prev.map(emp => {
      if (emp.employeeId !== employeeId && emp.id !== employeeId) return emp;
      const updatedMatrix = (emp.skillsMatrix || []).map(sk => {
        if (sk.name.toLowerCase() === skillName.toLowerCase()) {
          return {
            ...sk,
            verifiedRating,
            isVerified: true,
            verifiedBy: currentUser?.name || 'Managing Director'
          };
        }
        return sk;
      });
      return {
        ...emp,
        skillsMatrix: updatedMatrix
      };
    }));
    showToast('Skill Verified', `${skillName} verified at ${verifiedRating}/5 score by Management.`, 'success');
  };

  const addTicket = (tktData: Omit<SupportTicket, 'id' | 'createdAt' | 'messages'>) => {
    const tempId = 'tkt-' + Date.now();
    const newTicket: SupportTicket = {
      ...tktData,
      id: tempId,
      createdAt: new Date().toLocaleString(),
      messages: []
    };
    setTickets(prev => [newTicket, ...prev]);
    logAction('Created Ticket', 'Support & Helpdesk', `Opened ticket ${newTicket.ticketNumber}: ${newTicket.subject}`);
    showToast('Ticket Opened', `Support ticket ${newTicket.ticketNumber} created.`, 'success');

    // Live backend database persistence
    api.createTicket({
      title: newTicket.subject,
      description: newTicket.subject,
      category: newTicket.category,
      priority: newTicket.priority
    }).then(res => {
      if (res?.ticket?.id) {
        setTickets(prev => prev.map(t => t.id === tempId ? { ...t, id: res.ticket.id, ticketNumber: res.ticket.ticketNumber || t.ticketNumber } : t));
      }
    }).catch(err => {
      console.warn('Backend createTicket deferred/offline:', err);
    });
  };

  const updateTicketStatus = (id: string, status: SupportTicket['status']) => {
    setTickets(prev => prev.map(t => t.id === id ? { ...t, status } : t));
    showToast('Ticket Updated', `Ticket marked as ${status}.`, 'info');

    // Live backend database persistence
    api.updateTicket(id, { status }).catch(err => {
      console.warn('Backend updateTicket deferred/offline:', err);
    });
  };

  const addTicketReply = (ticketId: string, text: string) => {
    const newMsg = {
      id: 'msg-' + Date.now(),
      sender: `${currentUser?.name || 'Enterprenex Support'} (Staff)`,
      isClient: false,
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    };
    setTickets(prev => prev.map(t => t.id === ticketId ? { ...t, messages: [...t.messages, newMsg] } : t));
    showToast('Reply Sent', 'Client response dispatched.', 'success');

    // Live backend database persistence
    api.updateTicket(ticketId, { responseNotes: text }).catch(err => {
      console.warn('Backend addTicketReply deferred/offline:', err);
    });
  };

  const uploadDocument = (docData: Omit<VaultDocument, 'id' | 'uploadDate' | 'uploadedBy'>) => {
    const tempId = 'vdoc-' + Date.now();
    const newDoc: VaultDocument = {
      ...docData,
      id: tempId,
      uploadDate: new Date().toISOString().split('T')[0],
      uploadedBy: currentUser?.name || 'Admin'
    };
    setDocuments(prev => [newDoc, ...prev]);
    logAction('Uploaded Document', 'Document Vault', `Uploaded ${newDoc.title} (${newDoc.category})`);
    showToast('Document Uploaded', `${newDoc.title} secured in central vault.`, 'success');

    // Live backend database persistence
    api.uploadVaultDocument({
      title: newDoc.title,
      category: newDoc.category,
      version: newDoc.version,
      fileFormat: newDoc.fileFormat,
      fileSize: newDoc.fileSize,
      accessPermission: newDoc.accessPermission,
      tags: newDoc.tags,
      url: newDoc.url,
      employeeId: newDoc.employeeId,
      verificationStatus: newDoc.verificationStatus
    }).then(res => {
      if (res?.document?.id) {
        setDocuments(prev => prev.map(d => d.id === tempId ? { ...d, id: res.document.id } : d));
      }
    }).catch(err => {
      console.warn('Backend uploadVaultDocument deferred/offline:', err);
    });
  };

  const updateDocument = (id: string, updates: Partial<VaultDocument>) => {
    setDocuments(prev => prev.map(d => d.id === id ? { ...d, ...updates } : d));

    // Live backend database persistence
    api.updateVaultDocument(id, updates).catch(err => {
      console.warn('Backend updateVaultDocument deferred/offline:', err);
    });
  };

  const deleteDocument = (id: string) => {
    setDocuments(prev => prev.filter(d => d.id !== id));
    showToast('Document Deleted', 'File deleted from vault.', 'warning');

    // Live backend database persistence
    api.deleteVaultDocument(id).catch(err => {
      console.warn('Backend deleteVaultDocument deferred/offline:', err);
    });
  };

  const addMeeting = (meetData: Omit<CalendarMeeting, 'id'>) => {
    const tempId = 'meet-' + Date.now();
    const newMeeting: CalendarMeeting = {
      ...meetData,
      id: tempId
    };
    setMeetings(prev => [...prev, newMeeting]);
    showToast('Event Scheduled', `"${newMeeting.title}" added to calendar.`, 'success');

    // Live backend database persistence
    const isoMeetingTime = newMeeting.date ? new Date(`${newMeeting.date}T10:00:00`).toISOString() : new Date().toISOString();
    api.createMeeting({
      title: newMeeting.title,
      agenda: newMeeting.description,
      meetUrl: newMeeting.meetUrl || 'https://meet.google.com/enx-edwm-all',
      meetingTime: isoMeetingTime,
      attendees: newMeeting.attendees || []
    }).then(res => {
      if (res?.meeting?.id) {
        setMeetings(prev => prev.map(m => m.id === tempId ? { ...m, id: res.meeting.id } : m));
      }
    }).catch(err => {
      console.warn('Backend createMeeting deferred/offline:', err);
    });
  };

  const deleteMeeting = (id: string) => {
    setMeetings(prev => prev.filter(m => m.id !== id));
    showToast('Event Cancelled', 'Event removed from calendar.', 'info');
  };

  const addAnnouncement = (annData: Omit<CommunityAnnouncement, 'id' | 'postedAt' | 'likes'>) => {
    const tempId = 'ann-' + Date.now();
    const newAnn: CommunityAnnouncement = {
      ...annData,
      id: tempId,
      postedAt: 'Just now',
      likes: 0,
      likedBy: []
    };
    setAnnouncements(prev => [newAnn, ...prev]);
    showToast('Announcement Posted', `"${newAnn.title}" published to community board.`, 'success');

    // Live backend database persistence
    api.createAnnouncement({
      title: newAnn.title,
      content: newAnn.content,
      targetAudience: 'All Employees'
    }).then(res => {
      if (res?.announcement?.id) {
        setAnnouncements(prev => prev.map(a => a.id === tempId ? { ...a, id: res.announcement.id } : a));
      }
    }).catch(err => {
      console.warn('Backend createAnnouncement deferred/offline:', err);
    });
  };

  const likeAnnouncement = (id: string) => {
    const currentUserId = currentUser?.employeeId || currentUser?.id || 'guest';
    setAnnouncements(prev => prev.map(ann => {
      if (ann.id !== id) return ann;
      const alreadyLiked = ann.likedBy?.includes(currentUserId);
      const newLikedBy = alreadyLiked
        ? (ann.likedBy || []).filter(u => u !== currentUserId)
        : [...(ann.likedBy || []), currentUserId];
      return {
        ...ann,
        likes: alreadyLiked ? Math.max(0, ann.likes - 1) : ann.likes + 1,
        likedBy: newLikedBy
      };
    }));
  };

  const sendChatMessage = (msgData: Omit<ChatMessage, 'id' | 'timestamp'>) => {
    const now = new Date();
    const timeStr = now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const newMsg: ChatMessage = {
      ...msgData,
      id: 'msg-' + Date.now(),
      timestamp: timeStr
    };
    setChatMessages(prev => [...prev, newMsg]);
  };

  const updateCms = (updates: Partial<WebsiteCmsData>) => {
    setCms(prev => {
      const next = { ...prev, ...updates };
      api.saveCms(next).catch(() => {});
      return next;
    });
    logAction('Updated Website Content', 'CMS & Website', 'Published updates to public website content');
    showToast('CMS Published', 'Website content updated live.', 'success');
  };

  const updateEnquiryStatus = (id: string, status: 'New' | 'Contacted' | 'Archived') => {
    setCms(prev => {
      const next = {
        ...prev,
        contactEnquiries: prev.contactEnquiries.map(e => e.id === id ? { ...e, status } : e)
      };
      api.saveCms(next).catch(() => {});
      return next;
    });
    showToast('Enquiry Updated', `Status changed to ${status}.`, 'info');
  };

  const revokeApiKey = (id: string) => {
    setApiKeys(prev => prev.map(k => k.id === id ? { ...k, status: 'Revoked' } : k));
    logAction('Revoked API Key', 'Admin & Security', `Revoked key with ID: ${id}`);
    showToast('API Key Revoked', 'API token access has been revoked.', 'warning');
  };

  const generateApiKey = (name: string, service: string) => {
    const newKey: ApiKeyItem = {
      id: 'key-' + Date.now(),
      name,
      service,
      keyMasked: 'sk-live-' + Math.random().toString(36).substr(2, 6) + '********************',
      createdAt: new Date().toISOString().split('T')[0],
      lastUsed: 'Never',
      status: 'Active'
    };
    setApiKeys(prev => [newKey, ...prev]);
    logAction('Created API Key', 'Admin & Security', `Generated new API key for ${name}`);
    showToast('API Key Generated', `New key for ${service} generated.`, 'success');
  };

  const revokeSession = (id: string) => {
    setSessions(prev => prev.filter(s => s.id !== id));
    logAction('Terminated Session', 'Admin & Security', `Remotely terminated session ID: ${id}`);
    showToast('Session Terminated', 'Remote session logged out.', 'info');
  };

  // IP Restriction Operations
  const addAllowedIp = (ip: string, label: string) => {
    const newEntry: IpWhitelistEntry = {
      id: 'ip-' + Date.now(),
      ip: ip.trim(),
      label: label.trim() || 'Authorized IP',
      addedBy: currentUser?.name || 'Admin',
      addedAt: new Date().toISOString().split('T')[0]
    };
    setIpSettings(prev => ({
      ...prev,
      allowedIps: [newEntry, ...prev.allowedIps]
    }));
    logAction('Added Whitelist IP', 'Security Firewall', `Whitelisted IP ${ip} (${label})`);
    showToast('IP Whitelisted', `Added ${ip} to authorized IP list.`, 'success');
  };

  const removeAllowedIp = (id: string) => {
    const target = ipSettings.allowedIps.find(entry => entry.id === id);
    setIpSettings(prev => ({
      ...prev,
      allowedIps: prev.allowedIps.filter(entry => entry.id !== id)
    }));
    logAction('Removed Whitelist IP', 'Security Firewall', `Removed IP ${target?.ip || id}`);
    showToast('IP Removed', 'IP removed from whitelist.', 'warning');
  };

  const toggleEnforceIpRestriction = () => {
    const newState = !ipSettings.enforceIpRestriction;
    setIpSettings(prev => ({
      ...prev,
      enforceIpRestriction: newState
    }));
    logAction('Toggled IP Firewall', 'Security Firewall', `IP Restriction Enforcement set to ${newState ? 'ACTIVE' : 'DISABLED'}`);
    showToast('Firewall Policy Updated', `IP Restriction is now ${newState ? 'ENFORCED (Strict Mode)' : 'DISABLED (Open Mode)'}.`, 'info');
  };


  // ── Offer Letter Operations ──
  const refreshOfferLetters = async () => {
    try {
      const res = await api.getOfferLetters();
      if (res && res.offerLetters) {
        setOfferLetters(res.offerLetters);
      }
    } catch (e) {
      console.warn('Failed to refresh offer letters:', e);
    }
  };

  const createOfferLetter = async (data: any): Promise<OfferLetter> => {
    const currentYear = new Date().getFullYear();
    const highestNum = offerLetters.reduce((max, o) => {
      const match = o.offerLetterNo?.match(/ENX-OFF-\d{4}-(\d+)/);
      if (match) {
        const num = parseInt(match[1], 10);
        return num > max ? num : max;
      }
      return max;
    }, 0);
    const seqStr = String(highestNum + 1).padStart(4, '0');
    const generatedOfferNo = `ENX-OFF-${currentYear}-${seqStr}`;

    const localCreated: OfferLetter = {
      id: `off-${Date.now()}`,
      offerLetterNo: generatedOfferNo,
      employeeId: data.employeeId,
      employeeName: data.employeeName || 'Candidate',
      employeeEmail: data.employeeEmail || '',
      department: data.department || 'Engineering',
      designation: data.designation || 'Staff',
      joiningDate: data.joiningDate || new Date().toISOString().split('T')[0],
      employmentType: data.employmentType || 'Full-time',
      salaryMonthly: Number(data.salaryMonthly) || 0,
      ctcAnnual: Number(data.ctcAnnual) || 0,
      probationPeriod: data.probationPeriod || '3 Months',
      termsAndConditions: data.termsAndConditions || '',
      status: data.status || 'Draft',
      candidateAddress: data.candidateAddress || 'Burdwan, West Bengal',
      placeOfJoining: data.placeOfJoining || 'chh sambhajinagar,Maharashtra,india',
      workMode: data.workMode || 'online',
      workingHours: data.workingHours || '4 to 6 hours per day, as assigned by the Reporting Manager',
      workingDays: data.workingDays || 'Monday - saturday',
      reportingManager: data.reportingManager || 'Managing Director',
      signatoryName: data.signatoryName || 'Managing Director',
      signatoryRole: data.signatoryRole || 'Managing Director',
      signatoryDepartment: data.signatoryDepartment || 'Board of Directors',
      createdAt: new Date().toISOString()
    };

    setOfferLetters(prev => [localCreated, ...prev]);
    showToast(
      data.status === 'Pending Approval' ? 'Submitted for Director Approval' : 'Offer Letter Drafted',
      `Offer Letter ${localCreated.offerLetterNo} created for ${localCreated.employeeName}.`,
      'success'
    );
    if (logAction) {
      logAction('Offer Letter Created', 'Offer Letters', `Created offer letter ${localCreated.offerLetterNo} for ${localCreated.employeeName}`);
    }
    refreshNotifications();

    try {
      const res = await api.createOfferLetter(data);
      if (res && res.offerLetter) {
        const backendCreated = res.offerLetter;
        setOfferLetters(prev => prev.map(o => o.id === localCreated.id ? backendCreated : o));
        return backendCreated;
      }
    } catch (err: any) {
      console.warn('[OfferLetter] Backend creation deferred (static host fallback):', err);
    }

    return localCreated;
  };

  const updateOfferLetter = async (id: string, updates: Partial<OfferLetter>): Promise<OfferLetter> => {
    let updatedOffer: OfferLetter | undefined;
    setOfferLetters(prev => prev.map(o => {
      if (o.id === id || o.offerLetterNo === id) {
        updatedOffer = { ...o, ...updates };
        return updatedOffer;
      }
      return o;
    }));
    showToast('Offer Letter Saved', `Offer letter updates saved.`, 'success');

    try {
      const res = await api.updateOfferLetter(id, updates);
      if (res && res.offerLetter) {
        setOfferLetters(prev => prev.map(o => (o.id === id || o.offerLetterNo === id) ? res.offerLetter : o));
        return res.offerLetter;
      }
    } catch (err: any) {
      console.warn('[OfferLetter] Backend update deferred (static host fallback):', err);
    }

    return updatedOffer || ({ id, ...updates } as any);
  };

  const directorReviewOfferLetter = async (id: string, decision: 'Approve' | 'Reject', remarks?: string): Promise<OfferLetter> => {
    const newStatus = decision === 'Approve' ? 'Approved' : 'Rejected';
    const targetOffer = offerLetters.find(o => o.id === id || o.offerLetterNo === id);
    const updatedOffer: OfferLetter = {
      ...(targetOffer || {
        id,
        offerLetterNo: id,
        employeeId: '',
        employeeName: 'Candidate',
        employeeEmail: 'candidate@enterprenex.solutions',
        department: 'Engineering',
        designation: 'Staff',
        joiningDate: new Date().toISOString().slice(0, 10),
        employmentType: 'Full-time',
        salaryMonthly: 0,
        ctcAnnual: 0,
        probationPeriod: '3 Months',
        termsAndConditions: '',
        createdAt: new Date().toISOString()
      }),
      status: newStatus,
      directorRemarks: remarks || undefined,
      directorApprovedBy: 'Managing Director',
      directorApprovedAt: new Date().toISOString()
    };

    setOfferLetters(prev => prev.map(o => (o.id === id || o.offerLetterNo === id) ? updatedOffer : o));
    showToast(
      decision === 'Approve' ? 'Offer Letter Approved' : 'Offer Letter Rejected',
      `Offer letter ${targetOffer?.offerLetterNo || id} has been ${decision === 'Approve' ? 'approved for distribution' : 'returned with remarks'}.`,
      decision === 'Approve' ? 'success' : 'warning'
    );
    logAction(
      decision === 'Approve' ? 'Approved Offer Letter' : 'Rejected Offer Letter',
      'Offer Letters',
      `Director ${decision === 'Approve' ? 'approved' : 'rejected'} offer letter ${targetOffer?.offerLetterNo || id} with remarks: "${remarks || 'N/A'}"`
    );
    refreshNotifications();

    try {
      const res = await api.directorReviewOfferLetter(id, decision, remarks);
      if (res && res.offerLetter) {
        setOfferLetters(prev => prev.map(o => (o.id === id || o.id === res.offerLetter.id || o.offerLetterNo === res.offerLetter.offerLetterNo) ? res.offerLetter : o));
      }
    } catch (err: any) {
      console.warn('[OfferLetter] Director review backend sync deferred:', err);
    }

    return updatedOffer;
  };

  const sendOfferLetter = async (id: string): Promise<OfferLetter> => {
    const targetOffer = offerLetters.find(o => o.id === id || o.offerLetterNo === id);
    const updatedOffer: OfferLetter = {
      ...(targetOffer || {
        id,
        offerLetterNo: id,
        employeeId: '',
        employeeName: 'Candidate',
        employeeEmail: 'candidate@enterprenex.solutions',
        department: 'Engineering',
        designation: 'Staff',
        joiningDate: new Date().toISOString().slice(0, 10),
        employmentType: 'Full-time',
        salaryMonthly: 0,
        ctcAnnual: 0,
        probationPeriod: '3 Months',
        termsAndConditions: '',
        createdAt: new Date().toISOString()
      }),
      status: 'Sent',
      sentAt: new Date().toISOString()
    };

    setOfferLetters(prev => prev.map(o => (o.id === id || o.offerLetterNo === id) ? updatedOffer : o));
    showToast('Offer Letter Dispatched', `Official offer sent to ${targetOffer?.employeeEmail || 'candidate'}.`, 'success');
    logAction('Sent Offer Letter', 'Offer Letters', `Sent offer letter ${targetOffer?.offerLetterNo || id} to ${targetOffer?.employeeEmail || 'candidate'}`);
    refreshNotifications();

    try {
      const res = await api.sendOfferLetter(id);
      if (res && res.offerLetter) {
        setOfferLetters(prev => prev.map(o => (o.id === id || o.id === res.offerLetter.id || o.offerLetterNo === res.offerLetter.offerLetterNo) ? res.offerLetter : o));
      }
    } catch (err: any) {
      console.warn('[OfferLetter] Send offer backend sync deferred:', err);
    }

    return updatedOffer;
  };

  const respondOfferLetter = async (id: string, decision: 'Accept' | 'Decline', remarks?: string): Promise<OfferLetter> => {
    const newStatus = decision === 'Accept' ? 'Accepted' : 'Declined';
    const targetOffer = offerLetters.find(o => o.id === id || o.offerLetterNo === id);
    const updatedOffer: OfferLetter = {
      ...(targetOffer || {
        id,
        offerLetterNo: id,
        employeeId: '',
        employeeName: 'Candidate',
        employeeEmail: 'candidate@enterprenex.solutions',
        department: 'Engineering',
        designation: 'Staff',
        joiningDate: new Date().toISOString().slice(0, 10),
        employmentType: 'Full-time',
        salaryMonthly: 0,
        ctcAnnual: 0,
        probationPeriod: '3 Months',
        termsAndConditions: '',
        createdAt: new Date().toISOString()
      }),
      status: newStatus,
      respondedAt: new Date().toISOString(),
      candidateResponseRemarks: remarks || undefined
    };

    setOfferLetters(prev => prev.map(o => (o.id === id || o.offerLetterNo === id) ? updatedOffer : o));
    showToast(
      decision === 'Accept' ? 'Offer Accepted!' : 'Offer Declined',
      `Offer letter ${targetOffer?.offerLetterNo || id} status updated to ${newStatus}.`,
      decision === 'Accept' ? 'success' : 'info'
    );
    refreshNotifications();

    try {
      const res = await api.respondOfferLetter(id, decision, remarks);
      if (res && res.offerLetter) {
        setOfferLetters(prev => prev.map(o => (o.id === id || o.id === res.offerLetter.id || o.offerLetterNo === res.offerLetter.offerLetterNo) ? res.offerLetter : o));
      }
    } catch (err: any) {
      console.warn('[OfferLetter] Respond offer backend sync deferred:', err);
    }

    return updatedOffer;
  };


  const downloadOfferLetterPdf = async (id: string, offerNo?: string, offerData?: OfferLetter) => {
    const resolvedOffer =
      offerData ||
      offerLetters.find(o => o.id === id || o.offerLetterNo === id || (offerNo && o.offerLetterNo === offerNo));
    const safeOfferNo = offerNo || resolvedOffer?.offerLetterNo || 'Offer_Letter';

    try {
      showToast('Generating PDF', 'Preparing official Offer Letter PDF...', 'info');
      await api.downloadOfferLetterPdf(id, safeOfferNo);
      showToast('PDF Downloaded', `Enterprenex_Offer_Letter_${safeOfferNo}.pdf downloaded.`, 'success');
      return;
    } catch (err: any) {
      console.warn('[PDF Download] Server PDF unavailable, generating client-side PDF fallback:', err);
    }

    if (resolvedOffer) {
      try {
        const blob = await generateClientOfferLetterPdf(resolvedOffer);
        triggerBlobDownload(blob, `Enterprenex_Offer_Letter_${safeOfferNo}.pdf`);
        showToast('PDF Downloaded', `Enterprenex_Offer_Letter_${safeOfferNo}.pdf downloaded.`, 'success');
        return;
      } catch (clientErr: any) {
        console.error('[PDF Download] Client PDF generation failed:', clientErr);
      }
    }

    if (resolvedOffer) {
      printOfferLetterClean(resolvedOffer);
    } else {
      window.print();
    }
    showToast('Print / Save PDF', 'Browser print dialog launched. Choose "Save as PDF" to download.', 'info');
  };

  const deleteOfferLetter = async (id: string): Promise<void> => {
    setOfferLetters(prev => prev.filter(o => o.id !== id && o.offerLetterNo !== id));
    showToast('Deleted', 'Offer letter removed successfully.', 'info');

    try {
      await api.deleteOfferLetter(id);
    } catch (err: any) {
      console.warn('[OfferLetter] Backend delete deferred (static host fallback):', err);
    }
  };

  // ── Employee Onboarding & Account Activation ──
  const approveEmployeeOnboarding = async (id: string, decision: 'Approved' | 'Rejected', remarks?: string) => {
    setEmployees(prev => prev.map(e => e.id === id ? {
      ...e,
      approvalStatus: decision,
      approvalRemarks: remarks || undefined,
      approvedBy: 'Managing Director',
      approvedAt: new Date().toISOString()
    } : e));
    showToast(
      decision === 'Approved' ? 'Onboarding Approved' : 'Onboarding Rejected',
      `Employee onboarding decision recorded.`,
      decision === 'Approved' ? 'success' : 'warning'
    );
    if (logAction) {
      logAction('Employee Onboarding Review', 'HR & Team', `Director marked employee as ${decision}`);
    }
    refreshNotifications();

    try {
      const actionParam = decision === 'Approved' ? 'Approve' : 'Reject';
      const res = await api.approveEmployeeOnboarding(id, actionParam, remarks);
      if (res && res.employee) {
        const updated = res.employee;
        setEmployees(prev => prev.map(e => e.id === id ? { ...e, approvalStatus: updated.approvalStatus, approvalRemarks: updated.approvalRemarks, approvedBy: updated.approvedBy, approvedAt: updated.approvedAt } : e));
      }
    } catch (err: any) {
      console.warn('[Onboarding] Backend onboarding review deferred:', err);
    }
  };

  const activateEmployeeAccount = async (id: string, role?: string): Promise<{ temporaryPassword?: string; email: string; message: string }> => {
    try {
      const res = await api.activateEmployeeAccount(id, role);
      setEmployees(prev => prev.map(e => e.id === id ? { ...e, isAccountActivated: true, status: 'Active' } : e));
      showToast('Account Activated', `User credentials created for ${res.email}.`, 'success');
      logAction('Account Activated', 'User Auth', `HR activated credentials for employee ${id} (${res.email}) with role ${res.role}`);
      refreshNotifications();
      return { temporaryPassword: res.temporaryPassword, email: res.email, message: res.message };
    } catch (err: any) {
      showToast('Activation Failed', err.message || 'Could not activate account', 'error');
      throw err;
    }
  };

  // ── Task Management Workflow Enhancements ──
  const submitTaskCompletion = async (taskId: string, remarks: string, documents?: string[]) => {
    try {
      const res = await api.submitTaskCompletion(taskId, remarks, documents);
      const updated = res.task;
      setTasks(prev => prev.map(t => (t.id === taskId || t.taskId === taskId) ? {
        ...t,
        status: 'In Review',
        completionRemarks: updated.completionRemarks,
        supportingDocumentsJson: updated.supportingDocumentsJson,
        submittedAt: updated.submittedAt
      } : t));
      showToast('Task Submitted', 'Your task completion report has been submitted for review.', 'success');
      logAction('Task Completed', 'Task Management', `Task ${taskId} submitted for Director/HR review.`);
      refreshNotifications();
    } catch (err: any) {
      showToast('Error', err.message || 'Failed to submit task completion', 'error');
      throw err;
    }
  };

  const reviewTaskSubmission = async (taskId: string, decision: 'Approved' | 'Rejected', remarks?: string) => {
    try {
      const res = await api.reviewTaskSubmission(taskId, decision === 'Approved' ? 'Approve' : 'Reject', remarks);
      const updated = res.task;
      setTasks(prev => prev.map(t => (t.id === taskId || t.taskId === taskId) ? {
        ...t,
        status: updated.status,
        reviewNotes: updated.reviewNotes,
        reviewedBy: updated.reviewedBy,
        reviewedAt: updated.reviewedAt
      } : t));
      showToast(
        decision === 'Approved' ? 'Task Approved' : 'Task Revision Requested',
        `Task marked as ${updated.status}.`,
        decision === 'Approved' ? 'success' : 'warning'
      );
      logAction('Task Review Completed', 'Task Management', `Task ${taskId} review decision: ${decision}`);
      refreshNotifications();
    } catch (err: any) {
      showToast('Error', err.message || 'Failed to process task review', 'error');
      throw err;
    }
  };

  const reassignTask = async (taskId: string, assignedTo: string, dueDate?: string, priority?: string, notes?: string) => {
    try {
      const res = await api.reassignTask(taskId, { assignedTo, dueDate, priority, notes });
      const updated = res.task;
      setTasks(prev => prev.map(t => (t.id === taskId || t.taskId === taskId) ? {
        ...t,
        assignedTo: updated.assignedTo,
        dueDate: updated.dueDate || t.dueDate,
        priority: updated.priority || t.priority
      } : t));
      showToast('Task Reassigned', `Task has been reassigned to ${assignedTo}.`, 'info');
      refreshNotifications();
    } catch (err: any) {
      showToast('Error', err.message || 'Failed to reassign task', 'error');
      throw err;
    }
  };

  // ── Notification Operations ──
  const refreshNotifications = async () => {
    if (!getValidAuthToken()) return;
    try {
      const res = await api.getNotifications();
      if (res && Array.isArray(res.notifications)) {
        let readIds: string[] = [];
        try {
          readIds = JSON.parse(localStorage.getItem('ewms_read_notif_ids') || '[]');
        } catch {}

        const synchronized = res.notifications.map((n: any) => ({
          ...n,
          read: n.read || readIds.includes(n.id)
        }));
        setNotifications(synchronized);
      }
    } catch (e) {
      console.warn('Failed to refresh notifications:', e);
    }
  };

  const markNotificationRead = async (id: string) => {
    setNotifications(prev => prev.map(n => n.id === id ? { ...n, read: true } : n));
    try {
      const readIds = JSON.parse(localStorage.getItem('ewms_read_notif_ids') || '[]');
      if (!readIds.includes(id)) {
        readIds.push(id);
        localStorage.setItem('ewms_read_notif_ids', JSON.stringify(readIds));
      }
    } catch {}
    try {
      await api.markNotificationRead(id);
    } catch (e) {
      console.warn('Backend mark notification read deferred:', e);
    }
  };

  const markAllNotificationsRead = async () => {
    setNotifications(prev => {
      const allIds = prev.map(n => n.id);
      try {
        localStorage.setItem('ewms_read_notif_ids', JSON.stringify(allIds));
      } catch {}
      return prev.map(n => ({ ...n, read: true }));
    });
    try {
      await api.markAllNotificationsRead();
      showToast('Notifications Cleared', 'All alerts marked as read.', 'info');
    } catch (e) {
      console.warn('Backend mark all notifications read deferred:', e);
    }
  };

  const resetAllData = () => {
    localStorage.removeItem(STORAGE_KEY);
    setClients(INITIAL_CLIENTS);
    setProjects(INITIAL_PROJECTS);
    setServices(INITIAL_SERVICES);
    setLeads(INITIAL_LEADS);
    setInvoices(INITIAL_INVOICES);
    setExpenses(INITIAL_EXPENSES);
    setEmployees(INITIAL_EMPLOYEES);
    setAttendance(INITIAL_ATTENDANCE);
    setLeaves(INITIAL_LEAVES);
    setTasks(INITIAL_TASKS);
    setTickets(INITIAL_TICKETS);
    setDocuments(INITIAL_DOCUMENTS);
    setMeetings(INITIAL_MEETINGS);
    setCms(INITIAL_CMS);
    setAuditLogs(INITIAL_AUDIT_LOGS);
    setApiKeys(INITIAL_API_KEYS);
    setSessions(INITIAL_SESSIONS);
    setIpSettings(INITIAL_IP_SETTINGS);
    setCurrentUser(null);
    showToast('System Reset', 'All enterprise store data reset to clean state.', 'warning');
  };

  return (
    <AdminContext.Provider
      value={{
        isLoaded,
        currentUser,
        users,
        clients,
        projects,
        services,
        leads,
        invoices,
        expenses,
        employees,
        attendance,
        leaves,
        tasks,
        tickets,
        documents,
        meetings,
        cms,
        auditLogs,
        apiKeys,
        sessions,
        toasts,
        ipSettings,
        detectedIp,
        login,
        logout,
        switchUser,
        updateCurrentUser,
        showToast,
        removeToast,
        addClient,
        updateClient,
        deleteClient,
        addProject,
        updateProject,
        updateProjectStatus,
        deleteProject,
        addService,
        updateService,
        toggleServiceActive,
        deleteService,
        addLead,
        updateLead,
        updateLeadStatus,
        addLeadActivity,
        deleteLead,
        addInvoice,
        updateInvoice,
        recordInvoicePayment,
        markInvoicePaid,
        sendPaymentReminder,
        addExpense,
        addEmployee,
        updateEmployee,
        updateMyContactInfo,
        deleteEmployee,
        completePasswordSetup,
        addLeaveRequest,
        updateLeaveStatus,
        deleteLeaveRequest,
        markAttendanceToday,
        addTask,
        updateTask,
        updateTaskStatus,
        toggleSubtask,
        addTaskComment,
        logTaskTime,
        deleteTask,
        addTicket,
        updateTicketStatus,
        addTicketReply,
        uploadDocument,
        updateDocument,
        deleteDocument,
        addMeeting,
        deleteMeeting,
        announcements,
        addAnnouncement,
        likeAnnouncement,
        chatMessages,
        sendChatMessage,
        updateCms,
        updateEnquiryStatus,
        revokeApiKey,
        generateApiKey,
        revokeSession,
        resetAllData,
        addAllowedIp,
        removeAllowedIp,
        toggleEnforceIpRestriction,
        logAction,
        kpis,
        okrs,
        submitTaskForReview,
        reviewTask,
        updateKpiMetric,
        updateOkrProgress,
        verifyEmployeeSkill,
        updateAttendanceRecord,
        offerLetters,
        notifications,
        createOfferLetter,
        updateOfferLetter,
        directorReviewOfferLetter,
        sendOfferLetter,
        respondOfferLetter,
        deleteOfferLetter,
        downloadOfferLetterPdf,
        refreshOfferLetters,
        approveEmployeeOnboarding,
        activateEmployeeAccount,
        submitTaskCompletion,
        reviewTaskSubmission,
        reassignTask,
        markNotificationRead,
        markAllNotificationsRead,
        refreshNotifications,
        unreadEmailsCount,
      }}
    >
      {children}
    </AdminContext.Provider>
  );
};
