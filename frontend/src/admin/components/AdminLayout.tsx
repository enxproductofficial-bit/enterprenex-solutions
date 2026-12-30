import React, { useState, useEffect, useRef } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAdmin } from '../context/useAdmin';
import { useLanguage } from '../i18n/useLanguage';
import { SUPPORTED_LANGUAGES } from '../i18n/types';
import {
  LayoutDashboard,
  Users,
  Briefcase,
  Target,
  CreditCard,
  UserCheck,
  CheckSquare,
  LifeBuoy,
  FileText,
  Calendar,
  Globe,
  BarChart3,
  ShieldCheck,
  Search,
  Plus,
  Bell,
  Menu,
  ChevronDown,
  LogOut,
  Sun,
  Moon,
  Languages,
  CheckCircle2,
  Settings,
  X,
  Phone,
  Mail,
  MessageSquare,
  Shield,
  ArrowLeftRight,
  FileCheck,
  RefreshCw,
  Check,
  ExternalLink,
  Clock
} from 'lucide-react';
import { QuickCreateModal } from './QuickCreateModal';
import { ToastContainer } from './ToastContainer';
import { AiChatbotWidget } from './AiChatbotWidget';

interface AdminLayoutProps {
  children: React.ReactNode;
}

export const AdminLayout: React.FC<AdminLayoutProps> = ({ children }) => {
  const {
    currentUser,
    logout,
    tickets,
    invoices,
    leads,
    projects,
    clients,
    tasks,
    updateMyContactInfo,
    employees,
    offerLetters,
    notifications,
    leaves,
    unreadEmailsCount,
    markNotificationRead,
    markAllNotificationsRead,
    refreshNotifications,
    showToast
  } = useAdmin();
  const { language, setLanguage, t } = useLanguage();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  // Resizable Sidebar State (↔ / <->)
  const [sidebarWidth, setSidebarWidth] = useState<number>(() => {
    const saved = localStorage.getItem('ewms_sidebar_width');
    if (saved) {
      const parsed = parseInt(saved, 10);
      if (!isNaN(parsed) && parsed >= 220 && parsed <= 480) return parsed;
    }
    return 300; // Optimal default to ensure all institutional nav titles display fully without clipping
  });
  const [isSidebarDragging, setIsSidebarDragging] = useState(false);
  const sidebarDragStartXRef = React.useRef<number>(0);
  const sidebarDragStartWidthRef = React.useRef<number>(0);

  // Load Kalam + Figtree fonts exclusively while mounted inside the EWMS staff portal (.ewms-app)
  useEffect(() => {
    const linkId = 'ewms-phase5-fonts';
    if (!document.getElementById(linkId)) {
      const link = document.createElement('link');
      link.id = linkId;
      link.rel = 'stylesheet';
      link.href = 'https://fonts.googleapis.com/css2?family=Figtree:wght@400;500;600;700;800&family=Kalam:wght@400;700&display=swap';
      document.head.appendChild(link);
    }
  }, []);

  // Drag Resize Listener for Sidebar
  useEffect(() => {
    if (!isSidebarDragging) return;

    const handleMouseMove = (e: MouseEvent) => {
      const delta = e.clientX - sidebarDragStartXRef.current;
      const newWidth = Math.min(Math.max(sidebarDragStartWidthRef.current + delta, 230), 480);
      setSidebarWidth(newWidth);
    };

    const handleMouseUp = () => {
      setIsSidebarDragging(false);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    const handleTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 1) {
        const delta = e.touches[0].clientX - sidebarDragStartXRef.current;
        const newWidth = Math.min(Math.max(sidebarDragStartWidthRef.current + delta, 230), 480);
        setSidebarWidth(newWidth);
      }
    };

    const handleTouchEnd = () => {
      setIsSidebarDragging(false);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };

    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('touchmove', handleTouchMove);
    window.addEventListener('touchend', handleTouchEnd);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleTouchEnd);
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
    };
  }, [isSidebarDragging]);

  // Persist sidebar width to localStorage
  useEffect(() => {
    localStorage.setItem('ewms_sidebar_width', sidebarWidth.toString());
  }, [sidebarWidth]);

  const handleSidebarMouseDown = (e: React.MouseEvent) => {
    e.preventDefault();
    setIsSidebarDragging(true);
    sidebarDragStartXRef.current = e.clientX;
    sidebarDragStartWidthRef.current = sidebarWidth;
  };

  const handleSidebarTouchStart = (e: React.TouchEvent) => {
    if (e.touches.length === 1) {
      setIsSidebarDragging(true);
      sidebarDragStartXRef.current = e.touches[0].clientX;
      sidebarDragStartWidthRef.current = sidebarWidth;
    }
  };

  const toggleSidebarWidthPreset = () => {
    setSidebarWidth(prev => (prev < 340 ? 370 : 280));
  };
  const [showQuickCreate, setShowQuickCreate] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [showNotifMenu, setShowNotifMenu] = useState(false);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showProfileModal, setShowProfileModal] = useState(false);
  const [myPersonalPhone, setMyPersonalPhone] = useState('');
  const [myPersonalEmail, setMyPersonalEmail] = useState('');
  const [isSavingProfile, setIsSavingProfile] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSearchResults, setShowSearchResults] = useState(false);
  const notifDropdownRef = useRef<HTMLDivElement>(null);
  const [notifFilter, setNotifFilter] = useState<string>('All');

  // Click outside listener for notifications dropdown
  useEffect(() => {
    const handleOutsideClick = (e: MouseEvent) => {
      if (notifDropdownRef.current && !notifDropdownRef.current.contains(e.target as Node)) {
        setShowNotifMenu(false);
      }
    };
    if (showNotifMenu) {
      document.addEventListener('mousedown', handleOutsideClick);
    }
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, [showNotifMenu]);

  // Live Portal Theme (Default to clean Light minimalism, with instant toggle)
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    return (localStorage.getItem('ewms_portal_theme') as 'light' | 'dark') || 'light';
  });

  const toggleTheme = () => {
    const nextTheme = theme === 'light' ? 'dark' : 'light';
    setTheme(nextTheme);
    localStorage.setItem('ewms_portal_theme', nextTheme);
  };

  const navigate = useNavigate();
  const location = useLocation();

  // Close navigation drawer on route change or Escape key
  useEffect(() => {
    setMobileOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  // Safe array references to prevent any undefined crashes
  const safeTickets = tickets || [];
  const safeInvoices = invoices || [];
  const safeLeads = leads || [];
  const safeProjects = projects || [];
  const safeClients = clients || [];
  const safeTasks = tasks || [];

  // Calculate live badge counters
  const openTicketsCount = safeTickets.filter(t => t && (t.status === 'Open' || t.status === 'In Progress')).length;
  const pendingInvoicesCount = safeInvoices.filter(i => i && i.status === 'Pending').length;
  const newLeadsCount = safeLeads.filter(l => l && l.status === 'New Lead').length;
  const activeProjectsCount = safeProjects.filter(p => p && p.status !== 'Delivered').length;
  const candidateOfferPendingCount = (offerLetters || []).filter(o => o && (o.employeeEmail === currentUser?.email || o.employeeId === currentUser?.employeeId) && o.status === 'Sent').length;
  const pendingLeavesCount = (leaves || []).filter(l => l && l.status === 'Pending').length;
  const pendingOnboardingsCount = (employees || []).filter(e => e && (e.status as string) === 'Pending Approval').length;
  const pendingHrActionsCount = pendingLeavesCount + pendingOnboardingsCount;
  const assignedTasksCount = safeTasks.filter(t => t && t.status !== 'Completed' && t.status !== 'Cancelled' && (t.assignedTo === currentUser?.name || t.assignedTo === currentUser?.employeeId)).length;
  const actionableTasksCount = safeTasks.filter(t => t && (t.status === 'In Review' || (t.dueDate && new Date(t.dueDate) < new Date() && t.status !== 'Completed' && t.status !== 'Cancelled'))).length;

  // Determine current user role strictly via canonical RBAC roles (never email substrings)
  const userRole = (currentUser?.role || 'Team Member').trim();

  const isDirector =
    userRole === 'Super Admin' ||
    userRole === 'Director' ||
    userRole === 'Director / CEO' ||
    userRole === 'Managing Director' ||
    userRole === 'CEO' ||
    userRole === 'CMD';

  const isFinance =
    !isDirector &&
    (userRole === 'CFO' || userRole === 'Finance Officer');

  const isManagerOrHr =
    !isDirector && (
      userRole === 'Project Manager' ||
      userRole === 'Manager' ||
      userRole === 'Team Lead' ||
      userRole === 'HR Manager' ||
      userRole === 'HR' ||
      userRole === 'Human Resources' ||
      userRole === 'Sales Lead' ||
      isFinance
    );

  const canAccessFinance = isDirector || isFinance || userRole === 'HR Manager' || userRole === 'Project Manager';
  const isEmployee = !isDirector && !isManagerOrHr;

  const currentEmpRecord = employees?.find(e => 
    (currentUser?.id && e.id === currentUser.id) || 
    (currentUser?.email && e.email === currentUser.email) || 
    (currentUser?.employeeId && e.employeeId === currentUser.employeeId)
  );

  const openMyProfileModal = () => {
    const phone = currentEmpRecord?.personalPhone || (currentUser as any)?.personalPhone || '';
    const email = currentEmpRecord?.personalEmail || (currentUser as any)?.personalEmail || '';
    setMyPersonalPhone(phone);
    setMyPersonalEmail(email);
    setShowUserMenu(false);
    setShowProfileModal(true);
  };

  const handleSaveMyProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingProfile(true);
    try {
      await updateMyContactInfo(myPersonalPhone.trim(), myPersonalEmail.trim());
      showToast('Profile Updated', 'Your personal contact details have been securely saved in the database.', 'success');
      setShowProfileModal(false);
    } catch (err: any) {
      showToast('Error', err?.message || 'Failed to update personal contact info.', 'error');
    } finally {
      setIsSavingProfile(false);
    }
  };

  const getMyWhatsAppTestLink = () => {
    let clean = (myPersonalPhone || '').replace(/\D/g, '');
    if (clean.length === 10) clean = '91' + clean;
    return `https://wa.me/${clean}?text=${encodeURIComponent('Hi, this is a test message from Enterprenex Solutions Portal.')}`;
  };

  // Navigation Items strictly filtered according to EWMS Institutional Permissions Matrix
  const getNavItems = () => {
    // 1. Employee / Engineering Workforce Portal
    if (isEmployee) {
      return [
        { section: t('sec.humanCapital', 'Individual Workspace') },
        { to: '/admin/my-hub', label: '⚡ My Self Service Hub', icon: LayoutDashboard, exact: true },
        { to: '/admin/offer-letters', label: 'My Offer Letter & Contract', icon: FileCheck, badge: candidateOfferPendingCount > 0 ? '1 Action' : undefined },
        { to: '/admin/emails', label: 'Overall Emails & Communications', icon: Mail, badge: (unreadEmailsCount && unreadEmailsCount > 0) ? `${unreadEmailsCount}` : undefined },
        { to: '/admin/tasks', label: t('nav.tasks', 'My Assigned Tasks'), icon: CheckSquare, badge: assignedTasksCount > 0 ? `${assignedTasksCount}` : undefined },
        { to: '/admin/team', label: t('nav.team', 'Colleagues Directory & Attendance'), icon: UserCheck },
        { to: '/admin/calendar', label: t('nav.calendar', 'Scheduled Meetings & Calendar'), icon: Calendar },
        { to: '/admin/support', label: t('nav.helpdesk', 'Support Requests & Tickets'), icon: LifeBuoy, badge: openTicketsCount > 0 ? `${openTicketsCount} Open` : undefined },
        { to: '/admin/documents', label: t('nav.documents', 'Shared Documents & Vault'), icon: FileText }
      ];
    }

    // 2. Manager / Operations & HR Portal
    if (isManagerOrHr) {
      return [
        { section: t('sec.operations', 'Enterprise Operations') },
        { to: '/admin', label: t('nav.dashboard', 'Executive Operations Dashboard'), icon: LayoutDashboard, exact: true },
        { to: '/admin/clients', label: t('nav.clients', 'Client Accounts Directory'), icon: Users, badge: safeClients.length },
        { to: '/admin/projects', label: t('nav.projects', 'Project Portfolio & Milestones'), icon: Briefcase, badge: activeProjectsCount },
        { to: '/admin/tasks', label: t('nav.tasks', 'Sprint Backlog & Kanban'), icon: CheckSquare, badge: actionableTasksCount > 0 ? `${actionableTasksCount} Active` : undefined },
        { to: '/admin/emails', label: 'Overall Emails & Communications', icon: Mail, badge: (unreadEmailsCount && unreadEmailsCount > 0) ? `${unreadEmailsCount}` : undefined },

        { section: t('sec.commercial', 'Commercial Governance') },
        ...(canAccessFinance ? [{ to: '/admin/finance', label: 'Finance, GST & Payroll', icon: CreditCard, badge: pendingInvoicesCount > 0 ? `${pendingInvoicesCount} Due` : undefined }] : []),
        { to: '/admin/crm', label: t('nav.crm', 'Enterprise CRM & Sales Pipeline'), icon: Target, badge: newLeadsCount > 0 ? `${newLeadsCount} New` : undefined },

        { section: t('sec.humanCapital', 'Human Capital & Delivery') },
        { to: '/admin/team', label: t('nav.team', 'Workforce Roster & Attendance'), icon: UserCheck, badge: pendingHrActionsCount > 0 ? `${pendingHrActionsCount} Due` : undefined },
        { to: '/admin/offer-letters', label: 'Offer Letters & Contracts', icon: FileText, badge: (offerLetters || []).filter(o => o.status === 'Pending Approval').length > 0 ? `${(offerLetters || []).filter(o => o.status === 'Pending Approval').length} Due` : undefined },
        { to: '/admin/support', label: t('nav.helpdesk', 'Service Desk & SLA Governance'), icon: LifeBuoy, badge: openTicketsCount > 0 ? `${openTicketsCount} Open` : undefined },
        { to: '/admin/documents', label: t('nav.documents', 'Compliance Vault & Records'), icon: FileText },
        { to: '/admin/calendar', label: t('nav.calendar', 'Corporate Calendar & Sessions'), icon: Calendar },

        { section: t('sec.governance', 'Governance & Intelligence') },
        { to: '/admin/analytics', label: t('nav.analytics', 'Operational Telemetry & Reports'), icon: BarChart3 }
      ];
    }

    // 3. Director (Super Admin & CMD) - Complete 7-Sector Executive Control Matrix
    return [
      { section: 'Director Control Center' },
      { to: '/admin', label: 'Executive Dashboard', icon: LayoutDashboard, exact: true },
      { to: '/admin/analytics', label: 'Business Intelligence & Telemetry', icon: BarChart3 },

      { section: 'Enterprise Operations' },
      { to: '/admin/clients', label: 'Client Accounts Directory', icon: Users, badge: safeClients.length },
      { to: '/admin/projects', label: 'Project Portfolio & Milestones', icon: Briefcase, badge: activeProjectsCount },
      { to: '/admin/tasks', label: 'Sprint Backlog & Kanban', icon: CheckSquare, badge: actionableTasksCount > 0 ? `${actionableTasksCount} Active` : undefined },
      { to: '/admin/emails', label: 'Overall Emails & Communications', icon: Mail, badge: (unreadEmailsCount && unreadEmailsCount > 0) ? `${unreadEmailsCount}` : undefined },

      { section: 'Finance & Commerce' },
      { to: '/admin/finance', label: 'Finance Dashboard & P&L', icon: CreditCard, badge: pendingInvoicesCount > 0 ? `${pendingInvoicesCount} Due` : undefined },
      { to: '/admin/crm', label: 'Enterprise CRM & Sales Pipeline', icon: Target, badge: newLeadsCount > 0 ? `${newLeadsCount} New` : undefined },

      { section: 'People & Organization' },
      { to: '/admin/team', label: 'Personnel Directory & Payroll', icon: UserCheck, badge: pendingHrActionsCount > 0 ? `${pendingHrActionsCount} Due` : undefined },
      { to: '/admin/offer-letters', label: 'Offer Letters & Approvals', icon: FileText, badge: (offerLetters || []).filter(o => o.status === 'Pending Approval').length > 0 ? `${(offerLetters || []).filter(o => o.status === 'Pending Approval').length} Due` : undefined },

      { section: 'Communication & Meetings' },
      { to: '/admin/calendar', label: 'Corporate Calendar & Sessions', icon: Calendar },
      { to: '/admin/support', label: 'Service Desk & Escalations', icon: LifeBuoy, badge: openTicketsCount > 0 ? `${openTicketsCount} Open` : undefined },

      { section: 'Governance & Security' },
      { to: '/admin/documents', label: 'Compliance Vault & Records', icon: FileText },
      { to: '/admin/cms', label: 'Digital Publishing & Web CMS', icon: Globe },
      { to: '/admin/security', label: 'Information Security & RBAC', icon: ShieldCheck }
    ];
  };

  const NAV_ITEMS = getNavItems();

  // Search matches with null safety
  const matchingProjects = searchQuery ? safeProjects.filter(p => p && (p.title?.toLowerCase().includes(searchQuery.toLowerCase()) || p.clientName?.toLowerCase().includes(searchQuery.toLowerCase()))) : [];
  const matchingClients = searchQuery ? safeClients.filter(c => c && (c.companyName?.toLowerCase().includes(searchQuery.toLowerCase()) || c.primaryContact?.name?.toLowerCase().includes(searchQuery.toLowerCase()))) : [];
  const matchingTasks = searchQuery ? safeTasks.filter(t => t && t.title?.toLowerCase().includes(searchQuery.toLowerCase())) : [];
  const matchingLeads = searchQuery ? safeLeads.filter(l => l && (l.company?.toLowerCase().includes(searchQuery.toLowerCase()) || l.name?.toLowerCase().includes(searchQuery.toLowerCase()))) : [];

  const safeNotifications = Array.isArray(notifications) ? notifications : [];
  const unreadNotifCount = safeNotifications.filter(n => n && !n.read).length;

  const hasSearchResults = matchingProjects.length > 0 || matchingClients.length > 0 || matchingTasks.length > 0 || matchingLeads.length > 0;

  return (
    <div className={`ewms-app adm-app theme-${theme}`}>
      {/* Toast Notifications */}
      <ToastContainer />

      {/* Quick Create Universal Modal */}
      <QuickCreateModal isOpen={showQuickCreate} onClose={() => setShowQuickCreate(false)} />

      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          className="adm-mobile-backdrop"
          onClick={() => setMobileOpen(false)}
          aria-label="Close Mobile Navigation"
        />
      )}

      {/* ── SIDEBAR ── */}
      <aside
        className={`adm-sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}
        style={{
          width: collapsed ? 'var(--adm-sidebar-collapsed)' : `${sidebarWidth}px`,
          transition: isSidebarDragging ? 'none' : 'width 0.25s cubic-bezier(0.16, 1, 0.3, 1), transform 0.25s ease'
        }}
      >
        {/* Sidebar Brand Header */}
        <div className="adm-sidebar-header">
          <NavLink to={isEmployee ? '/admin/my-hub' : '/admin'} className="adm-brand-link" onClick={() => setMobileOpen(false)}>
            <div className="adm-brand-logo" style={{ background: 'transparent', boxShadow: 'none', padding: 0, width: '40px', height: '40px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <img src="/images/logo.png" alt="Enterprenex Logo" style={{ width: '40px', height: '40px', objectFit: 'contain' }} />
            </div>
            {!collapsed && (
              <div className="adm-brand-text">
                <span className="adm-brand-title">ENTERPRENEX</span>
                <span className="adm-brand-sub">Enterprise Suite</span>
              </div>
            )}
          </NavLink>
          <button
            type="button"
            onClick={() => setMobileOpen(false)}
            aria-label="Close Navigation Drawer"
            title="Close Menu"
            style={{
              background: 'transparent',
              border: '1px solid #E5E7EB',
              borderRadius: '8px',
              width: '32px',
              height: '32px',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
              color: '#374151'
            }}
          >
            <X size={16} />
          </button>
        </div>

        {/* Navigation Items */}
        <div className="adm-nav-scroll">
          {NAV_ITEMS.map((item, idx) => {
            if (item.section) {
              if (collapsed) return null;
              return (
                <div key={idx} className="adm-nav-section">
                  {item.section}
                </div>
              );
            }

            const Icon = item.icon!;
            const isItemExact = item.to === '/admin' || Boolean(item.exact);

            return (
              <NavLink
                key={item.to}
                to={item.to!}
                end={isItemExact}
                onClick={() => setMobileOpen(false)}
                className={({ isActive }) => `adm-nav-link ${isActive ? 'active' : ''}`}
                title={collapsed ? item.label : undefined}
              >
                <div className="adm-nav-icon">
                  <Icon size={18} />
                </div>
                {!collapsed && (
                  <>
                    <span style={{ flex: 1 }}>{item.label}</span>
                    {item.badge && <span className="adm-nav-badge">{item.badge}</span>}
                  </>
                )}
              </NavLink>
            );
          })}
        </div>

        {/* Sidebar Footer User Info */}
        {!collapsed && currentUser && (() => {
          const sidebarDisplayName = (currentUser.name || '').toLowerCase().includes('rohit') ? 'Managing Director' : currentUser.name;
          const sidebarDisplayRole = currentUser.role || 'Super Admin';
          return (
            <div className="adm-sidebar-footer">
              <img src={currentUser.avatar} alt={sidebarDisplayName} className="adm-avatar" />
              <div style={{ flex: 1, overflow: 'hidden' }}>
                <div style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--adm-text)', whiteSpace: 'nowrap', textOverflow: 'ellipsis', overflow: 'hidden' }}>
                  {sidebarDisplayName}
                </div>
                <div style={{ fontSize: '0.7rem', color: 'var(--adm-primary)' }}>
                  {sidebarDisplayRole}
                </div>
              </div>
              <button
                onClick={() => { logout(); navigate('/login'); }}
                title="Logout"
                style={{ background: 'transparent', border: 'none', color: 'var(--adm-text-dim)', cursor: 'pointer' }}
              >
                <LogOut size={16} />
              </button>
            </div>
          );
        })()}

        {/* ── DRAGGABLE SIDEBAR DIVIDER (↔ or ⇹) ── */}
        {!collapsed && (
          <div
            className={`adm-sidebar-resizer ${isSidebarDragging ? 'active' : ''}`}
            onMouseDown={handleSidebarMouseDown}
            onTouchStart={handleSidebarTouchStart}
            onDoubleClick={() => setSidebarWidth(300)}
            title="Click and drag left or right (↔) to decrease or increase sidebar width. Double-click to reset (300px)."
          >
            <button
              type="button"
              className="adm-sidebar-resize-btn"
              onClick={(e) => {
                e.stopPropagation();
                toggleSidebarWidthPreset();
              }}
              title={`Click to ${sidebarWidth < 340 ? 'expand (increase)' : 'contract (decrease)'} sidebar width (↔)`}
              aria-label="Increase or Decrease Sidebar Width"
            >
              <ArrowLeftRight size={12} />
            </button>
          </div>
        )}
      </aside>

      {/* ── MAIN CONTENT WRAPPER ── */}
      <div className={`adm-main-wrapper ${collapsed ? 'sidebar-collapsed' : ''}`}>

        {/* Topbar (#000000) */}
        <header className="adm-topbar ewms-topbar">
          <div className="adm-topbar-left">
            <button
              type="button"
              className="adm-toggle-btn"
              onClick={() => {
                setCollapsed(false);
                setMobileOpen(prev => !prev);
              }}
              aria-expanded={mobileOpen}
              title="Open Navigation Menu"
              aria-label="Toggle Navigation"
            >
              <Menu size={18} />
            </button>

            <NavLink to={isEmployee ? '/admin/my-hub' : '/admin'} className="adm-brand-link" style={{ marginRight: '0.5rem' }}>
              <img src="/images/logo.png" alt="Enterprenex Logo" style={{ width: '34px', height: '34px', objectFit: 'contain' }} />
              <div className="adm-brand-text">
                <span className="adm-brand-title" style={{ color: '#FFFFFF', fontWeight: 700, fontSize: '0.95rem' }}>ENTERPRENEX</span>
                <span style={{ color: '#93C5FD', fontSize: '0.68rem', fontWeight: 600, letterSpacing: '0.06em' }}>EWMS PORTAL</span>
              </div>
            </NavLink>

            {/* <-> Sidebar Preset Width Toggle on Mobile/Compact */}
            <button
              type="button"
              className="adm-toggle-btn adm-resize-width-toggle"
              onClick={toggleSidebarWidthPreset}
              title={`Click to ${sidebarWidth < 340 ? 'increase (expand)' : 'decrease (contract)'} sidebar width`}
              aria-label="Increase or Decrease Sidebar Width"
              style={{ display: 'none' }}
            >
              <ArrowLeftRight size={16} />
            </button>

            {/* Global Search Bar */}
            <div className="adm-search-box">
              <Search size={15} className="adm-search-icon" />
              <input
                type="text"
                className="adm-search-input"
                placeholder="Search institutional records, clients, projects, or workstreams..."
                value={searchQuery}
                onChange={e => { setSearchQuery(e.target.value); setShowSearchResults(true); }}
                onFocus={() => setShowSearchResults(true)}
              />

              {/* Search Results Dropdown */}
              {showSearchResults && searchQuery.trim() && (
                <div
                  style={{
                    position: 'absolute',
                    top: 'calc(100% + 8px)',
                    left: 0,
                    right: 0,
                    background: 'var(--adm-surface)',
                    border: '1px solid var(--adm-border-light)',
                    borderRadius: 'var(--adm-radius)',
                    boxShadow: 'var(--adm-shadow-lg)',
                    maxHeight: '380px',
                    overflowY: 'auto',
                    zIndex: 1000,
                    padding: '0.75rem'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '4px 8px', fontSize: '0.72rem', color: 'var(--adm-text-dim)', textTransform: 'uppercase' }}>
                    <span>Search Results for "{searchQuery}"</span>
                    <button onClick={() => setShowSearchResults(false)} style={{ background: 'none', border: 'none', color: 'var(--adm-text-dim)', cursor: 'pointer' }}>Close</button>
                  </div>

                  {!hasSearchResults && (
                    <div style={{ padding: '1rem', textAlign: 'center', color: 'var(--adm-text-muted)', fontSize: '0.85rem' }}>
                      No matching records found.
                    </div>
                  )}

                  {matchingProjects.length > 0 && (
                    <div style={{ marginBottom: '0.75rem' }}>
                      <div style={{ fontSize: '0.7rem', color: 'var(--adm-primary)', fontWeight: 700, padding: '4px 8px' }}>PROJECTS ({matchingProjects.length})</div>
                      {matchingProjects.map(p => (
                        <div
                          key={p.id}
                          onClick={() => { navigate('/admin/projects'); setShowSearchResults(false); }}
                          style={{ padding: '6px 8px', borderRadius: '4px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                          className="adm-table-row-hover"
                        >
                          <span style={{ fontSize: '0.82rem', color: '#fff', fontWeight: 600 }}>{p.title}</span>
                          <span className="adm-badge adm-badge-primary">{p.status}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {matchingClients.length > 0 && (
                    <div style={{ marginBottom: '0.75rem' }}>
                      <div style={{ fontSize: '0.7rem', color: 'var(--adm-success)', fontWeight: 700, padding: '4px 8px' }}>CLIENTS ({matchingClients.length})</div>
                      {matchingClients.map(c => (
                        <div
                          key={c.id}
                          onClick={() => { navigate('/admin/clients'); setShowSearchResults(false); }}
                          style={{ padding: '6px 8px', borderRadius: '4px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                          className="adm-table-row-hover"
                        >
                          <span style={{ fontSize: '0.82rem', color: '#fff', fontWeight: 600 }}>{c.companyName}</span>
                          <span style={{ fontSize: '0.75rem', color: 'var(--adm-text-muted)' }}>{c.city}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {matchingTasks.length > 0 && (
                    <div style={{ marginBottom: '0.75rem' }}>
                      <div style={{ fontSize: '0.7rem', color: 'var(--adm-info)', fontWeight: 700, padding: '4px 8px' }}>TASKS ({matchingTasks.length})</div>
                      {matchingTasks.map(t => (
                        <div
                          key={t.id}
                          onClick={() => { navigate('/admin/tasks'); setShowSearchResults(false); }}
                          style={{ padding: '6px 8px', borderRadius: '4px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                          className="adm-table-row-hover"
                        >
                          <span style={{ fontSize: '0.82rem', color: '#fff' }}>{t.title}</span>
                          <span className="adm-badge adm-badge-neutral">{t.status}</span>
                        </div>
                      ))}
                    </div>
                  )}

                  {matchingLeads.length > 0 && (
                    <div style={{ marginBottom: '0.75rem' }}>
                      <div style={{ fontSize: '0.7rem', color: 'var(--adm-warning)', fontWeight: 700, padding: '4px 8px' }}>LEADS ({matchingLeads.length})</div>
                      {matchingLeads.map(l => (
                        <div
                          key={l.id}
                          onClick={() => { navigate('/admin/crm'); setShowSearchResults(false); }}
                          style={{ padding: '6px 8px', borderRadius: '4px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                          className="adm-table-row-hover"
                        >
                          <span style={{ fontSize: '0.82rem', color: '#fff' }}>{l.company}</span>
                          <span className="adm-badge adm-badge-primary">{l.status}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          <div className="adm-topbar-right">
            {/* System Settings & Language Preferences Trigger */}
            <button
              className="adm-topbar-btn"
              onClick={() => setShowSettingsModal(true)}
              title="Portal Settings & Language Preferences"
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <Settings size={17} />
            </button>


            {/* Live Minimalist Theme Toggle (Light / Dark) */}
            <button
              className="adm-topbar-btn"
              onClick={toggleTheme}
              title={theme === 'light' ? 'Switch to Dark Mode' : 'Switch to Clean Light Minimalism'}
              style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              {theme === 'light' ? <Moon size={16} /> : <Sun size={16} color="#f59e0b" />}
            </button>

            {/* Quick Action Button - Scoped by RBAC (No direct CRUD for employees) */}
            {!isEmployee ? (
              <button type="button" className="adm-btn adm-btn-primary adm-btn-sm" onClick={(e) => { e.preventDefault(); e.stopPropagation(); setShowQuickCreate(true); }}>
                <Plus size={15} />
                <span>{t('btn.add', 'Create New')}</span>
              </button>
            ) : (
              <button
                className="adm-btn adm-btn-secondary adm-btn-sm"
                onClick={() => navigate('/admin/support')}
                title="Submit an internal support ticket, query, or infrastructure request"
              >
                <LifeBuoy size={14} color="var(--adm-primary)" />
                <span>Raise Request</span>
              </button>
            )}

            {/* Centralized Global Notifications Bell */}
            <div style={{ position: 'relative' }} ref={notifDropdownRef}>
              <button
                className="adm-topbar-btn"
                onClick={() => setShowNotifMenu(!showNotifMenu)}
                title={`Enterprise Notifications (${unreadNotifCount} unread)`}
                aria-label="Notifications"
                style={{ position: 'relative' }}
              >
                <Bell size={18} />
                {unreadNotifCount > 0 && (
                  <span className="adm-notif-count-badge">
                    {unreadNotifCount > 99 ? '99+' : unreadNotifCount}
                  </span>
                )}
              </button>

              {/* Centralized Global Notification Panel */}
              {showNotifMenu && (
                <div className="adm-notif-dropdown">
                  {/* Header */}
                  <div className="adm-notif-header">
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Bell size={16} color="var(--adm-primary)" />
                      <span style={{ fontSize: '0.9rem', fontWeight: 700, color: 'var(--adm-text)' }}>
                        Enterprise Notifications
                      </span>
                      {unreadNotifCount > 0 ? (
                        <span className="adm-badge adm-badge-danger" style={{ fontSize: '0.68rem', padding: '1px 6px' }}>
                          {unreadNotifCount} Unread
                        </span>
                      ) : (
                        <span className="adm-badge adm-badge-neutral" style={{ fontSize: '0.68rem', padding: '1px 6px' }}>
                          All Caught Up
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <button
                        type="button"
                        onClick={() => refreshNotifications()}
                        style={{
                          background: 'none',
                          border: 'none',
                          color: 'var(--adm-text-muted)',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          padding: '3px'
                        }}
                        title="Refresh notifications"
                      >
                        <RefreshCw size={13} />
                      </button>

                      {unreadNotifCount > 0 && (
                        <button
                          type="button"
                          onClick={() => markAllNotificationsRead()}
                          style={{
                            background: 'none',
                            border: 'none',
                            color: 'var(--adm-primary)',
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            cursor: 'pointer',
                            padding: '2px 6px'
                          }}
                        >
                          Mark All Read
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Module Filter Tabs */}
                  {safeNotifications.length > 0 && (
                    <div className="adm-notif-filter-bar">
                      {['All', ...Array.from(new Set(safeNotifications.map(n => n.module || 'System Alerts')))].map(modName => {
                        const countInMod = modName === 'All'
                          ? safeNotifications.filter(n => !n.read).length
                          : safeNotifications.filter(n => !n.read && (n.module || 'System Alerts') === modName).length;
                        return (
                          <button
                            key={modName}
                            type="button"
                            className={`adm-notif-filter-btn ${notifFilter === modName ? 'active' : ''}`}
                            onClick={() => setNotifFilter(modName)}
                          >
                            {modName}
                            {countInMod > 0 && (
                              <span style={{ marginLeft: '4px', opacity: 0.85 }}>({countInMod})</span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* Notification List */}
                  <div className="adm-notif-list">
                    {safeNotifications.length === 0 ? (
                      <div style={{ padding: '2.5rem 1.5rem', textAlign: 'center', color: 'var(--adm-text-muted)', fontSize: '0.82rem' }}>
                        <CheckCircle2 size={32} color="#10b981" style={{ margin: '0 auto 8px auto', display: 'block', opacity: 0.8 }} />
                        <div style={{ fontWeight: 600, color: 'var(--adm-text)' }}>All Caught Up</div>
                        <div style={{ fontSize: '0.74rem', marginTop: '4px' }}>No active alerts or workflow pending items.</div>
                      </div>
                    ) : (
                      (notifFilter === 'All'
                        ? safeNotifications
                        : safeNotifications.filter(n => (n.module || 'System Alerts') === notifFilter)
                      ).map(n => {
                        const modName = n.module || 'System Alerts';
                        const modColors: Record<string, { bg: string; color: string }> = {
                          'Offer Letters': { bg: 'rgba(16, 185, 129, 0.12)', color: '#059669' },
                          'Tasks': { bg: 'rgba(59, 130, 246, 0.12)', color: '#2563eb' },
                          'Support Desk': { bg: 'rgba(245, 158, 11, 0.12)', color: '#d97706' },
                          'Finance': { bg: 'rgba(139, 92, 246, 0.12)', color: '#7c3aed' },
                          'Enterprise CRM': { bg: 'rgba(236, 72, 153, 0.12)', color: '#db2777' },
                          'Personnel & HR': { bg: 'rgba(6, 182, 212, 0.12)', color: '#0891b2' },
                          'Communications': { bg: 'rgba(99, 102, 241, 0.12)', color: '#4f46e5' },
                          'Compliance Vault': { bg: 'rgba(20, 184, 166, 0.12)', color: '#0d9488' },
                          'Corporate Calendar': { bg: 'rgba(249, 115, 22, 0.12)', color: '#ea580c' },
                          'System Alerts': { bg: 'rgba(100, 116, 139, 0.12)', color: '#475569' }
                        };
                        const mStyle = modColors[modName] || modColors['System Alerts'];

                        // Calculate relative time
                        let timeLabel = 'Recently';
                        if (n.createdAt) {
                          try {
                            const diffMins = Math.floor((Date.now() - new Date(n.createdAt).getTime()) / 60000);
                            if (diffMins < 1) timeLabel = 'Just now';
                            else if (diffMins < 60) timeLabel = `${diffMins}m ago`;
                            else if (diffMins < 1440) timeLabel = `${Math.floor(diffMins / 60)}h ago`;
                            else timeLabel = new Date(n.createdAt).toLocaleDateString([], { month: 'short', day: 'numeric' });
                          } catch {
                            timeLabel = 'Recently';
                          }
                        }

                        return (
                          <div
                            key={n.id}
                            className={`adm-notif-item ${n.read ? 'read' : 'unread'}`}
                            onClick={() => {
                              markNotificationRead(n.id);
                              if (n.actionUrl) navigate(n.actionUrl);
                              setShowNotifMenu(false);
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                                <span
                                  className="adm-module-badge"
                                  style={{ background: mStyle.bg, color: mStyle.color }}
                                >
                                  {modName}
                                </span>
                                {!n.read && (
                                  <span style={{ fontSize: '0.64rem', fontWeight: 800, color: '#e11d48', background: 'rgba(225, 29, 72, 0.1)', padding: '1px 5px', borderRadius: '4px' }}>
                                    ACTION
                                  </span>
                                )}
                              </div>

                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{ fontSize: '0.67rem', color: 'var(--adm-text-dim)' }}>
                                  {timeLabel}
                                </span>
                                {!n.read && (
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      markNotificationRead(n.id);
                                    }}
                                    title="Mark as read"
                                    style={{
                                      background: 'none',
                                      border: 'none',
                                      color: 'var(--adm-text-muted)',
                                      cursor: 'pointer',
                                      padding: '2px',
                                      display: 'flex',
                                      alignItems: 'center'
                                    }}
                                  >
                                    <Check size={12} />
                                  </button>
                                )}
                              </div>
                            </div>

                            <div style={{ fontSize: '0.82rem', fontWeight: n.read ? 600 : 700, color: 'var(--adm-text)', lineHeight: '1.3' }}>
                              {n.title}
                            </div>

                            <div style={{ fontSize: '0.74rem', color: 'var(--adm-text-muted)', marginTop: '3px', lineHeight: '1.4' }}>
                              {n.message}
                            </div>

                            <div style={{ fontSize: '0.67rem', color: 'var(--adm-primary)', marginTop: '5px', fontWeight: 600, display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <span>Open in {modName}</span>
                              <ExternalLink size={10} />
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile & Role Switcher (Dynamic Multi-User Profile Card) */}
            <div style={{ position: 'relative' }}>
              {(() => {
                const activeUser = currentUser || {
                  name: 'Managing Director',
                  email: 'director@enterprenexsolution.com',
                  role: 'Super Admin',
                  department: 'Executive Board',
                  avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
                  employeeId: '202600000001'
                };

                const cleanUserName = (() => {
                  if (!activeUser.name) return 'Authorized Executive';
                  if (activeUser.name.toLowerCase().includes('rohit')) {
                    return 'Managing Director';
                  }
                  return activeUser.name.replace(/\s*\(Managing Director\)/i, '').trim();
                })();

                const cleanRoleTitle = (() => {
                  if (activeUser.role === 'Super Admin') return 'Executive Board';
                  return activeUser.role;
                })();

                const getRoleTheme = (roleStr: string = '') => {
                  const r = roleStr.toLowerCase();
                  if (r.includes('admin') || r.includes('director') || r.includes('ceo')) {
                    return { bg: 'rgba(99, 102, 241, 0.12)', text: '#818cf8', border: 'rgba(99, 102, 241, 0.3)' };
                  }
                  if (r.includes('manager') || r.includes('lead')) {
                    return { bg: 'rgba(16, 185, 129, 0.12)', text: '#34d399', border: 'rgba(16, 185, 129, 0.3)' };
                  }
                  if (r.includes('intern')) {
                    return { bg: 'rgba(245, 158, 11, 0.12)', text: '#fbbf24', border: 'rgba(245, 158, 11, 0.3)' };
                  }
                  return { bg: 'rgba(56, 189, 248, 0.12)', text: '#38bdf8', border: 'rgba(56, 189, 248, 0.3)' };
                };

                const roleTheme = getRoleTheme(activeUser.role);

                return (
                  <>
                    <div
                      className="adm-user-profile-btn"
                      onClick={() => setShowUserMenu(!showUserMenu)}
                      style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '9px', padding: '4px 8px', borderRadius: '8px', transition: 'background 0.2s' }}
                    >
                      <div style={{ position: 'relative', display: 'inline-flex' }}>
                        <img
                          src={activeUser.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}
                          alt={cleanUserName}
                          className="adm-avatar"
                          style={{ width: '34px', height: '34px', borderRadius: '50%', objectFit: 'cover', border: `1.5px solid ${roleTheme.text}` }}
                        />
                        <span
                          style={{
                            position: 'absolute',
                            bottom: -1,
                            right: -1,
                            width: '9px',
                            height: '9px',
                            borderRadius: '50%',
                            background: '#10b981',
                            border: '2px solid var(--adm-surface)'
                          }}
                        />
                      </div>
                      <div className="adm-user-info" style={{ display: 'flex', flexDirection: 'column', textAlign: 'left' }}>
                        <span className="adm-user-name" style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--adm-text)', maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {cleanUserName}
                        </span>
                        <span className="adm-user-role" style={{ fontSize: '0.68rem', color: 'var(--adm-text-dim)', maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {cleanRoleTitle}
                        </span>
                      </div>
                      <ChevronDown size={14} color="var(--adm-text-dim)" style={{ transform: showUserMenu ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
                    </div>

                    {/* Modern Executive User Card Dropdown with Live KPI & Shift Telemetry */}
                    {showUserMenu && (
                      <div
                        style={{
                          position: 'absolute',
                          top: 'calc(100% + 10px)',
                          right: 0,
                          width: '320px',
                          background: 'var(--adm-surface)',
                          border: '1px solid var(--adm-border-light)',
                          borderRadius: '14px',
                          boxShadow: '0 18px 42px rgba(0, 0, 0, 0.28), 0 0 1px rgba(255, 255, 255, 0.08)',
                          backdropFilter: 'blur(12px)',
                          zIndex: 1000,
                          padding: '1.15rem',
                          animation: 'fadeIn 0.18s ease-out'
                        }}
                      >
                        {/* Profile Card Header */}
                        <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem', marginBottom: '0.9rem', paddingBottom: '0.85rem', borderBottom: '1px solid var(--adm-border)' }}>
                          <div style={{ position: 'relative' }}>
                            <img
                              src={activeUser.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}
                              alt={cleanUserName}
                              style={{ width: '46px', height: '46px', borderRadius: '50%', objectFit: 'cover', border: `2px solid ${roleTheme.text}` }}
                            />
                            <span
                              style={{
                                position: 'absolute',
                                bottom: 0,
                                right: 0,
                                width: '11px',
                                height: '11px',
                                borderRadius: '50%',
                                background: '#10b981',
                                border: '2px solid var(--adm-surface)'
                              }}
                              title="Active Online Session"
                            />
                          </div>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <div style={{ fontSize: '0.92rem', fontWeight: 700, color: 'var(--adm-text)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {cleanUserName}
                            </div>
                            <span
                              style={{
                                display: 'inline-block',
                                fontSize: '0.68rem',
                                fontWeight: 600,
                                padding: '2px 8px',
                                borderRadius: '20px',
                                background: roleTheme.bg,
                                color: roleTheme.text,
                                border: `1px solid ${roleTheme.border}`,
                                marginTop: '3px'
                              }}
                            >
                              {cleanRoleTitle}
                            </span>
                          </div>
                        </div>

                        {/* DAILY SHIFT & KPI TELEMETRY WIDGET */}
                        <div
                          style={{
                            background: 'rgba(16, 112, 200, 0.04)',
                            border: '1px solid rgba(16, 112, 200, 0.2)',
                            borderRadius: '10px',
                            padding: '0.75rem 0.85rem',
                            marginBottom: '0.85rem'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '8px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.68rem', fontWeight: 700, color: 'var(--adm-primary)' }}>
                              <Clock size={12} />
                              <span>DAILY SHIFT & TELEMETRY</span>
                            </div>
                            <span style={{ fontSize: '0.65rem', fontWeight: 700, color: '#10b981', display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#10b981', display: 'inline-block' }} />
                              Active Shift
                            </span>
                          </div>

                          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px', marginBottom: '8px' }}>
                            <div style={{ background: 'var(--adm-surface)', padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--adm-border)' }}>
                              <div style={{ fontSize: '0.62rem', color: 'var(--adm-text-dim)', textTransform: 'uppercase' }}>Login Time</div>
                              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--adm-text)' }}>09:15 AM</div>
                            </div>
                            <div style={{ background: 'var(--adm-surface)', padding: '6px 8px', borderRadius: '6px', border: '1px solid var(--adm-border)' }}>
                              <div style={{ fontSize: '0.62rem', color: 'var(--adm-text-dim)', textTransform: 'uppercase' }}>Target Logout</div>
                              <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--adm-text)' }}>06:15 PM</div>
                            </div>
                          </div>

                          <div>
                            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.66rem', marginBottom: '3px' }}>
                              <span style={{ color: 'var(--adm-text-dim)' }}>KPI Shift Compliance</span>
                              <span style={{ fontWeight: 700, color: '#10b981' }}>98.5% (Optimal)</span>
                            </div>
                            <div style={{ width: '100%', height: '4px', background: 'var(--adm-border)', borderRadius: '2px', overflow: 'hidden' }}>
                              <div style={{ width: '98.5%', height: '100%', background: 'linear-gradient(90deg, #1070C8, #10b981)' }} />
                            </div>
                          </div>
                        </div>

                        {/* User Metadata Information */}
                        <div
                          style={{
                            background: 'var(--adm-bg)',
                            borderRadius: '10px',
                            padding: '0.75rem 0.85rem',
                            fontSize: '0.75rem',
                            marginBottom: '0.85rem',
                            border: '1px solid var(--adm-border)'
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--adm-text-dim)', fontSize: '0.68rem', fontWeight: 600, marginBottom: '2px' }}>
                            <Mail size={12} color="var(--adm-primary)" />
                            <span>OFFICIAL EMAIL</span>
                          </div>
                          <div style={{ color: 'var(--adm-text)', fontWeight: 600, wordBreak: 'break-all', marginBottom: '8px' }}>
                            {activeUser.email}
                          </div>

                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: '6px', borderTop: '1px dashed var(--adm-border)' }}>
                            <div>
                              <div style={{ color: 'var(--adm-text-dim)', fontSize: '0.65rem', fontWeight: 600 }}>DEPARTMENT</div>
                              <div style={{ color: 'var(--adm-text-muted)', fontWeight: 600 }}>{activeUser.department || 'Operations'}</div>
                            </div>
                            {activeUser.employeeId && (
                              <div style={{ textAlign: 'right' }}>
                                <div style={{ color: 'var(--adm-text-dim)', fontSize: '0.65rem', fontWeight: 600 }}>EMPLOYEE ID</div>
                                <div style={{ color: 'var(--adm-primary)', fontWeight: 700, fontFamily: 'monospace' }}>{activeUser.employeeId}</div>
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Navigation Actions */}
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '0.85rem' }}>
                          <button
                            onClick={openMyProfileModal}
                            style={{
                              width: '100%',
                              padding: '8px 10px',
                              background: 'var(--adm-surface-hover)',
                              border: '1px solid var(--adm-border)',
                              borderRadius: '8px',
                              color: 'var(--adm-text)',
                              fontSize: '0.78rem',
                              fontWeight: 600,
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              cursor: 'pointer',
                              transition: 'all 0.2s'
                            }}
                          >
                            <UserCheck size={14} color="var(--adm-primary)" />
                            <span>My Profile & Contact Details</span>
                          </button>

                          <button
                            onClick={() => { setShowUserMenu(false); setShowSettingsModal(true); }}
                            style={{
                              width: '100%',
                              padding: '8px 10px',
                              background: 'var(--adm-surface-hover)',
                              border: '1px solid var(--adm-border)',
                              borderRadius: '8px',
                              color: 'var(--adm-text)',
                              fontSize: '0.78rem',
                              fontWeight: 600,
                              display: 'flex',
                              alignItems: 'center',
                              gap: '8px',
                              cursor: 'pointer',
                              transition: 'all 0.2s'
                            }}
                          >
                            <Settings size={14} color="var(--adm-text-dim)" />
                            <span>Portal Settings & Preferences</span>
                          </button>
                        </div>

                        {/* Sign Out Button */}
                        <div style={{ borderTop: '1px solid var(--adm-border)', paddingTop: '0.65rem' }}>
                          <button
                            onClick={() => { logout(); navigate('/login'); }}
                            style={{
                              width: '100%',
                              padding: '7px 10px',
                              background: 'rgba(239, 68, 68, 0.08)',
                              border: '1px solid rgba(239, 68, 68, 0.22)',
                              borderRadius: '8px',
                              color: '#ef4444',
                              fontSize: '0.78rem',
                              fontWeight: 600,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              gap: '6px',
                              cursor: 'pointer',
                              transition: 'background 0.2s'
                            }}
                          >
                            <LogOut size={14} />
                            <span>Sign Out of Workspace</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </>
                );
              })()}
            </div>

          </div>
        </header>

        {/* Horizontal Role-Filtered Menu Row (#111111, white text) */}
        <nav className="ewms-menu-row" aria-label="EWMS Role Navigation">
          {NAV_ITEMS.filter(item => Boolean(item.to)).map(item => {
            const Icon = item.icon!;
            const isItemExact = item.to === '/admin' || Boolean(item.exact);
            return (
              <NavLink
                key={item.to}
                to={item.to!}
                end={isItemExact}
                className={({ isActive }) => `ewms-menu-link ${isActive ? 'active' : ''}`}
              >
                <Icon size={15} />
                <span>{item.label}</span>
                {item.badge !== undefined && item.badge !== null && String(item.badge) !== '' && (
                  <span className="ewms-menu-badge">{item.badge}</span>
                )}
              </NavLink>
            );
          })}
        </nav>

        {/* Viewport Content */}
        <main className="adm-content">
          {children}
        </main>

        {/* Floating Conversational AI Copilot */}
        <AiChatbotWidget />

        {/* Portal Settings & Language Preferences Modal */}
        {showSettingsModal && (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(0,0,0,0.55)',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 2000,
              padding: '1rem'
            }}
            onClick={() => setShowSettingsModal(false)}
          >
            <div
              style={{
                width: '100%',
                maxWidth: '520px',
                background: 'var(--adm-surface)',
                borderRadius: '16px',
                border: '1px solid var(--adm-border)',
                boxShadow: '0 20px 48px rgba(0,0,0,0.25)',
                overflow: 'hidden'
              }}
              onClick={e => e.stopPropagation()}
            >
              {/* Modal Header */}
              <div
                style={{
                  padding: '1rem 1.25rem',
                  borderBottom: '1px solid var(--adm-border)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <div
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '8px',
                      background: 'rgba(5, 150, 105, 0.12)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center'
                    }}
                  >
                    <Settings size={18} color="var(--adm-primary)" />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: 'var(--adm-text)' }}>
                      Portal Settings & Preferences
                    </h3>
                    <p style={{ margin: 0, fontSize: '0.74rem', color: 'var(--adm-text-dim)' }}>
                      Configure regional language, interface appearance and RBAC security
                    </p>
                  </div>
                </div>
                <button
                  onClick={() => setShowSettingsModal(false)}
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: 'var(--adm-text-dim)',
                    cursor: 'pointer',
                    padding: '4px'
                  }}
                >
                  <X size={18} />
                </button>
              </div>

              {/* Modal Body */}
              <div style={{ padding: '1.25rem', maxHeight: '70vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '1.25rem' }}>
                {/* 1. Language Selection (10 Types) */}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.65rem' }}>
                    <label style={{ fontSize: '0.82rem', fontWeight: 700, color: 'var(--adm-text)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Languages size={15} color="var(--adm-primary)" />
                      System Language / भाषा निवडा ({SUPPORTED_LANGUAGES.length})
                    </label>
                    <span style={{ fontSize: '0.7rem', color: 'var(--adm-text-dim)', fontWeight: 700 }}>
                      Active: {language.toUpperCase()}
                    </span>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem' }}>
                    {SUPPORTED_LANGUAGES.map(lang => {
                      const isActive = language === lang.code;
                      return (
                        <button
                          key={lang.code}
                          type="button"
                          onClick={() => {
                            setLanguage(lang.code);
                            showToast('Language Updated', `Switched language to ${lang.nativeLabel}.`, 'success');
                          }}
                          style={{
                            padding: '8px 12px',
                            borderRadius: '8px',
                            border: isActive ? '2px solid var(--adm-primary)' : '1px solid var(--adm-border)',
                            background: isActive ? 'var(--adm-primary-soft)' : 'var(--adm-bg)',
                            color: isActive ? 'var(--adm-primary)' : 'var(--adm-text)',
                            fontWeight: isActive ? 700 : 500,
                            fontSize: '0.8rem',
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            textAlign: 'left',
                            transition: 'all 0.15s ease'
                          }}
                        >
                          <span>{lang.nativeLabel}</span>
                          {isActive && <CheckCircle2 size={14} color="var(--adm-primary)" />}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 2. Theme & Display */}
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 700, color: 'var(--adm-text)', marginBottom: '0.65rem' }}>
                    Theme Appearance
                  </label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '0.5rem' }}>
                    <button
                      type="button"
                      onClick={() => { if (theme !== 'light') toggleTheme(); }}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '8px',
                        border: theme === 'light' ? '2px solid var(--adm-primary)' : '1px solid var(--adm-border)',
                        background: theme === 'light' ? 'var(--adm-primary-soft)' : 'var(--adm-bg)',
                        color: theme === 'light' ? 'var(--adm-primary)' : 'var(--adm-text)',
                        fontWeight: 600,
                        fontSize: '0.82rem',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px'
                      }}
                    >
                      <Sun size={16} color="#f59e0b" />
                      <span>Light Clean Minimalism</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { if (theme !== 'dark') toggleTheme(); }}
                      style={{
                        padding: '10px 12px',
                        borderRadius: '8px',
                        border: theme === 'dark' ? '2px solid var(--adm-primary)' : '1px solid var(--adm-border)',
                        background: theme === 'dark' ? 'var(--adm-primary-soft)' : 'var(--adm-bg)',
                        color: theme === 'dark' ? 'var(--adm-primary)' : 'var(--adm-text)',
                        fontWeight: 600,
                        fontSize: '0.82rem',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '8px'
                      }}
                    >
                      <Moon size={16} />
                      <span>Dark Enterprise Mode</span>
                    </button>
                  </div>
                </div>

                {/* 3. Session & RBAC info */}
                <div style={{ padding: '0.85rem', background: 'var(--adm-bg)', borderRadius: '10px', border: '1px solid var(--adm-border)', fontSize: '0.78rem' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span style={{ color: 'var(--adm-text-dim)' }}>Session Role:</span>
                    <strong style={{ color: 'var(--adm-primary)' }}>{currentUser?.role || 'Super Admin'}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                    <span style={{ color: 'var(--adm-text-dim)' }}>Timezone:</span>
                    <strong style={{ color: 'var(--adm-text)' }}>IST (UTC+05:30)</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ color: 'var(--adm-text-dim)' }}>Access Protocol:</span>
                    <strong style={{ color: '#059669' }}>Zero-Trust Statutory RBAC</strong>
                  </div>
                </div>
              </div>

              {/* Modal Footer */}
              <div style={{ padding: '0.75rem 1.25rem', background: 'var(--adm-bg)', borderTop: '1px solid var(--adm-border)', display: 'flex', justifyContent: 'flex-end' }}>
                <button
                  type="button"
                  onClick={() => setShowSettingsModal(false)}
                  className="adm-btn adm-btn-primary adm-btn-sm"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}

        {/* My Profile & Personal Contact Modal (Zero-Trust RBAC & Private Data Collection) */}
        {showProfileModal && (
          <div className="adm-modal-overlay" onClick={() => setShowProfileModal(false)}>
            <div
              className="adm-modal"
              onClick={e => e.stopPropagation()}
              style={{
                maxWidth: '560px',
                width: '92%',
                background: 'var(--adm-surface)',
                borderRadius: '16px',
                border: '1px solid var(--adm-border)',
                boxShadow: '0 20px 50px rgba(0,0,0,0.3)',
                overflow: 'hidden'
              }}
            >
              {/* Header */}
              <div
                className="adm-modal-header"
                style={{
                  padding: '1.25rem 1.5rem',
                  borderBottom: '1px solid var(--adm-border)',
                  background: 'var(--adm-surface)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  margin: 0
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <img
                    src={currentUser?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150'}
                    alt={currentUser?.name || 'User'}
                    style={{ width: '46px', height: '46px', borderRadius: '50%', objectFit: 'cover', border: '2px solid var(--adm-primary)' }}
                  />
                  <div>
                    <h3 style={{ fontSize: '1.1rem', fontWeight: 800, color: 'var(--adm-text)', margin: 0 }}>
                      My Profile & Personal Contact
                    </h3>
                    <div style={{ fontSize: '0.74rem', color: 'var(--adm-text-dim)', marginTop: '2px' }}>
                      {currentUser?.name} &bull; {currentEmpRecord?.employeeId || currentUser?.employeeId || 'EPX Staff'} &bull; {currentUser?.role}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  className="adm-modal-close"
                  onClick={() => setShowProfileModal(false)}
                >
                  <X size={18} />
                </button>
              </div>

              {/* Form Body */}
              <form onSubmit={handleSaveMyProfile}>
                <div style={{ padding: '1.25rem 1.5rem', display: 'flex', flexDirection: 'column', gap: '1rem', background: 'var(--adm-surface)' }}>
                  {/* Corporate Overview */}
                  <div style={{ padding: '0.85rem 1rem', background: 'var(--adm-bg)', borderRadius: '12px', border: '1px solid var(--adm-border)', fontSize: '0.78rem' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <span style={{ color: 'var(--adm-text-dim)' }}>Corporate Email:</span>
                      <strong style={{ color: 'var(--adm-text)' }}>{currentUser?.email}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '4px' }}>
                      <span style={{ color: 'var(--adm-text-dim)' }}>Department:</span>
                      <strong style={{ color: 'var(--adm-primary)' }}>{currentUser?.department || currentEmpRecord?.department || 'Operations'}</strong>
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: 'var(--adm-text-dim)' }}>Employee ID:</span>
                      <strong style={{ fontFamily: 'monospace', color: 'var(--adm-text)' }}>{currentEmpRecord?.employeeId || currentUser?.employeeId || 'EPX-EMP-001'}</strong>
                    </div>
                  </div>

                  {/* Private Personal Contact Section */}
                  <div
                    style={{
                      background: 'var(--adm-bg)',
                      border: '1px solid var(--adm-border)',
                      borderRadius: '12px',
                      padding: '1rem'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '0.75rem' }}>
                      <span style={{ fontSize: '0.82rem', fontWeight: 700, color: '#0284c7', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Shield size={14} /> Personal Contact Details
                      </span>
                      <span className="adm-badge adm-badge-success" style={{ fontSize: '0.62rem' }}>
                        Private & Secure
                      </span>
                    </div>

                    <p style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted)', margin: '0 0 0.85rem 0', lineHeight: 1.45 }}>
                      🔒 <strong>Strict Confidentiality:</strong> Your personal phone number and personal email address are strictly private to you, HR, and the Managing Director. Other employees cannot see or access these details.
                    </p>

                    {/* Personal Phone Field */}
                    <div className="adm-form-group" style={{ marginBottom: '0.85rem' }}>
                      <label className="adm-form-label" style={{ fontSize: '0.78rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>Personal Phone Number (WhatsApp)</span>
                        {myPersonalPhone.trim() && (
                          <a
                            href={getMyWhatsAppTestLink()}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{
                              color: '#22c55e',
                              fontSize: '0.7rem',
                              fontWeight: 600,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              textDecoration: 'none'
                            }}
                            title="Click to open WhatsApp chat directly"
                          >
                            <MessageSquare size={11} />
                            <span>Open WhatsApp</span>
                          </a>
                        )}
                      </label>
                      <div style={{ position: 'relative' }}>
                        <input
                          className="adm-input"
                          value={myPersonalPhone}
                          onChange={e => setMyPersonalPhone(e.target.value)}
                          placeholder="+91-9876543210"
                          style={{ paddingLeft: '2.5rem', background: 'var(--adm-surface)' }}
                        />
                        <Phone size={14} color="#0284c7" style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)' }} />
                      </div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--adm-text-dim)', marginTop: '3px' }}>
                        Clicking the phone number or WhatsApp icon anywhere in the portal directly opens WhatsApp chat.
                      </div>
                    </div>

                    {/* Personal Email Field */}
                    <div className="adm-form-group" style={{ marginBottom: 0 }}>
                      <label className="adm-form-label" style={{ fontSize: '0.78rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span>Personal Email Address</span>
                        {myPersonalEmail.trim() && (
                          <a
                            href={`mailto:${myPersonalEmail.trim()}?subject=${encodeURIComponent('Enterprenex Solutions - Personal Communication')}`}
                            style={{
                              color: '#f59e0b',
                              fontSize: '0.7rem',
                              fontWeight: 600,
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              textDecoration: 'none'
                            }}
                            title="Click to open email application directly"
                          >
                            <Mail size={11} />
                            <span>Open Email App</span>
                          </a>
                        )}
                      </label>
                      <div style={{ position: 'relative' }}>
                        <input
                          className="adm-input"
                          type="email"
                          value={myPersonalEmail}
                          onChange={e => setMyPersonalEmail(e.target.value)}
                          placeholder="e.g. employee.personal@gmail.com"
                          style={{ paddingLeft: '2.5rem', background: 'var(--adm-surface)' }}
                        />
                        <Mail size={14} color="#f59e0b" style={{ position: 'absolute', left: '0.85rem', top: '50%', transform: 'translateY(-50%)' }} />
                      </div>
                      <div style={{ fontSize: '0.68rem', color: 'var(--adm-text-dim)', marginTop: '3px' }}>
                        Clicking the email address directly triggers your system's email application.
                      </div>
                    </div>
                  </div>
                </div>

                {/* Footer */}
                <div style={{ padding: '1rem 1.5rem', background: 'var(--adm-bg)', borderTop: '1px solid var(--adm-border)', display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                  <button
                    type="button"
                    onClick={() => setShowProfileModal(false)}
                    className="adm-btn adm-btn-secondary adm-btn-sm"
                    disabled={isSavingProfile}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="adm-btn adm-btn-primary adm-btn-sm"
                    disabled={isSavingProfile}
                  >
                    {isSavingProfile ? 'Saving...' : 'Save & Update Profile'}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}

      </div>
    </div>
  );
};
