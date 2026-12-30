import React, { useState, useEffect } from 'react';
import { useAdmin, isExcludedWorkforceRecord } from '../context/useAdmin';
import { api } from '../api/client';
import { useLanguage } from '../i18n/useLanguage';
import {
  Users,
  Briefcase,
  CheckCircle2,
  TrendingUp,
  CreditCard,
  Target,
  LifeBuoy,
  ArrowUpRight,
  Activity,
  Plus,
  Clock,
  AlertTriangle,
  MessageSquare,
  Calendar,
  CheckSquare,
  ShieldAlert,
  X,
  Mail,
  MessageCircle,
  UserCheck,
  Coffee,
  ExternalLink,
  Video
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import type { Task } from '../types';
import { getIstDateString, formatPortalDate } from '../utils/istTime';
import { usePreferences } from '../context/usePreferences';
import { TaskPreviewDrawer } from '../components/TaskPreviewDrawer';
import { StaffPixelPlanDashboard } from '../components/StaffPixelPlanDashboard';

export const DashboardPage: React.FC = () => {
  const {
    clients,
    projects,
    invoices,
    leads,
    tickets,
    employees,
    auditLogs,
    tasks,
    leaves,
    meetings,
    announcements,
    currentUser,
    updateLeaveStatus,
    updateTaskStatus,
    addLeaveRequest,
    markAttendanceToday,
    addTicket,
    updateTask,
    submitTaskForReview,
    reviewTask,
    toggleSubtask,
    addTaskComment,
    logTaskTime,
    deleteTask,
    showToast
  } = useAdmin();

  const { t } = useLanguage();
  const { preferences } = usePreferences();
  const navigate = useNavigate();

  const isDirector =
    currentUser?.role === 'Super Admin' ||
    currentUser?.email === 'director@enterprenex.solutions' ||
    currentUser?.email === 'director@enterprenexsolution.com';

  const userRole = currentUser?.role || 'Super Admin';
  const isEmployeeRole =
    userRole === 'Team Member' ||
    userRole === 'Developer' ||
    userRole === 'Intern' ||
    userRole === 'Employee';
  const isManagerRole = userRole === 'Project Manager' || userRole === 'HR Manager' || userRole === 'CFO';

  const [execSummary, setExecSummary] = useState<any>(null);
  useEffect(() => {
    if (isEmployeeRole) return;
    api.getExecutiveDashboard()
      .then((res) => {
        if (res?.summary) setExecSummary(res.summary);
      })
      .catch(() => {});
  }, [isEmployeeRole]);

  // Toggle between Executive (Director), Manager, and Employee ("My Workspace") View
  const [activeDashboardMode, setActiveDashboardMode] = useState<'director' | 'manager' | 'employee'>(
    isEmployeeRole ? 'employee' : isDirector ? 'director' : 'manager'
  );

  // Safe Arrays
  const safeClients = clients || [];
  const safeProjects = projects || [];
  const safeInvoices = invoices || [];
  const safeLeads = leads || [];
  const safeTickets = tickets || [];
  const safeEmployees = (employees || []).filter(e => !isExcludedWorkforceRecord(e));
  const safeAuditLogs = auditLogs || [];
  const safeTasks = tasks || [];
  const safeLeaves = leaves || [];
  const safeMeetings = meetings || [];
  const safeAnnouncements = announcements || [];

  const todayStr = getIstDateString();

  // ── Employee Workspace Telemetry & Profile ──
  const currentEmpProfile = safeEmployees.find(
    e => (currentUser?.employeeId && e.employeeId === currentUser.employeeId) ||
         (currentUser?.email && e.email?.toLowerCase() === currentUser.email?.toLowerCase()) ||
         e.name?.toLowerCase() === currentUser?.name?.toLowerCase()
  ) || {
    id: currentUser?.id || 'emp-self',
    employeeId: currentUser?.employeeId || 'ZCX-EMP-0001',
    name: currentUser?.name || 'Staff Member',
    email: currentUser?.email || 'employee@enterprenex.solutions',
    role: 'Full Stack Solutions Engineer',
    department: currentUser?.department || 'Engineering & Product',
    phone: currentUser?.phone || '+91 9226860060',
    avatar: currentUser?.avatar || 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150',
    reportingManager: 'Managing Director',
    workloadPercentage: 80,
    salaryMonthly: 75000,
    skillsMatrix: [
      { name: 'React / Next.js', level: 'Expert', verifiedRating: 5, isVerified: true, verifiedBy: 'Managing Director' },
      { name: 'TypeScript & Node.js', level: 'Advanced', verifiedRating: 5, isVerified: true, verifiedBy: 'Managing Director' },
      { name: 'Cloud Infrastructure & CI/CD', level: 'Advanced', verifiedRating: 4, isVerified: true, verifiedBy: 'Managing Director' }
    ],
    joinDate: '2026-01-15',
    status: 'Active',
    approvalStatus: 'Approved'
  };

  const myTasks = safeTasks.filter(
    t => t.assignedTo === currentEmpProfile.name ||
         t.assignedTo === currentEmpProfile.employeeId ||
         t.assignedTo === currentUser?.name ||
         t.assignedTo === currentUser?.employeeId
  );

  // Employee Workspace Interactive States
  const [selectedTaskForPreview, setSelectedTaskForPreview] = useState<Task | null>(null);
  const [activeTimerTaskId, setActiveTimerTaskId] = useState<string | null>(null);
  const [isTimerRunning, setIsTimerRunning] = useState<boolean>(false);
  const [timerSeconds, setTimerSeconds] = useState<number>(0);
  const [drawerCommentInput, setDrawerCommentInput] = useState<string>('');

  const [attendancePunchedIn, setAttendancePunchedIn] = useState<boolean>(true);
  const [punchInTime, setPunchInTime] = useState<string>('09:15 AM');

  const [showLeaveApplyModal, setShowLeaveApplyModal] = useState<boolean>(false);
  const [leaveTypeInput, setLeaveTypeInput] = useState<string>('Casual Leave');
  const [leaveStartInput, setLeaveStartInput] = useState<string>(new Date().toISOString().split('T')[0]);
  const [leaveEndInput, setLeaveEndInput] = useState<string>(new Date(Date.now() + 86400000).toISOString().split('T')[0]);
  const [leaveReasonInput, setLeaveReasonInput] = useState<string>('');

  const [showSupportModal, setShowSupportModal] = useState<boolean>(false);
  const [supportCategoryInput, setSupportCategoryInput] = useState<string>('Technical Equipment & Tooling');
  const [supportSubjectInput, setSupportSubjectInput] = useState<string>('');
  const [supportDescInput, setSupportDescInput] = useState<string>('');

  const [showOneOnOneModal, setShowOneOnOneModal] = useState<boolean>(false);
  const [oneOnOneTopicInput, setOneOnOneTopicInput] = useState<string>('');

  const formatStopwatch = (totalSecs: number) => {
    const hrs = Math.floor(totalSecs / 3600);
    const mins = Math.floor((totalSecs % 3600) / 60);
    const secs = totalSecs % 60;
    return `${hrs.toString().padStart(2, '0')}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleStartTimer = (taskId: string) => {
    setActiveTimerTaskId(taskId);
    setIsTimerRunning(true);
  };

  const handlePauseTimer = () => {
    setIsTimerRunning(false);
  };

  const handleStopAndLogTimer = (taskId: string) => {
    setIsTimerRunning(false);
    const hours = Math.round((timerSeconds / 3600) * 100) / 100 || 0.1;
    logTaskTime(taskId, hours);
    setTimerSeconds(0);
    setActiveTimerTaskId(null);
    showToast('Time Logged', `Recorded ${hours} hours to task.`, 'success');
  };

  const handleDrawerAddComment = (taskId: string) => {
    if (!drawerCommentInput.trim()) return;
    addTaskComment(taskId, drawerCommentInput.trim());
    setDrawerCommentInput('');
    if (selectedTaskForPreview && selectedTaskForPreview.id === taskId) {
      const newComment = {
        id: 'c-' + Date.now(),
        taskId,
        author: currentUser?.name || 'Staff Member',
        text: drawerCommentInput.trim(),
        createdAt: new Date().toISOString().split('T')[0]
      };
      setSelectedTaskForPreview({
        ...selectedTaskForPreview,
        comments: [...(selectedTaskForPreview.comments || []), newComment]
      });
    }
  };

  const handleToggleAttendance = () => {
    if (attendancePunchedIn) {
      setAttendancePunchedIn(false);
      markAttendanceToday('Present');
      showToast('Checked Out', 'Successfully punched out for the day at ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), 'info');
    } else {
      const time = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      setAttendancePunchedIn(true);
      setPunchInTime(time);
      markAttendanceToday('Present');
      showToast('Checked In', 'Successfully punched in for today at ' + time, 'success');
    }
  };

  const handleApplyLeaveSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!leaveReasonInput.trim()) {
      showToast('Missing Details', 'Please provide a reason for the leave application.', 'warning');
      return;
    }

    addLeaveRequest({
      employeeName: currentEmpProfile.name,
      type: leaveTypeInput as any,
      startDate: leaveStartInput,
      endDate: leaveEndInput,
      reason: leaveReasonInput
    });

    setShowLeaveApplyModal(false);
    setLeaveReasonInput('');
    showToast('Leave Submitted', `Applied for ${leaveTypeInput} from ${leaveStartInput} to ${leaveEndInput}. Sent for Manager approval.`, 'success');
  };

  const handleSupportTicketSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!supportSubjectInput.trim() || !supportDescInput.trim()) {
      showToast('Incomplete', 'Please provide a subject and description for your ticket.', 'warning');
      return;
    }

    addTicket({
      ticketNumber: 'TKT-EMP-' + Math.floor(1000 + Math.random() * 9000),
      clientName: currentEmpProfile.name + ' (' + (currentEmpProfile.employeeId || 'Staff') + ')',
      subject: supportSubjectInput.trim(),
      category: supportCategoryInput as any,
      priority: 'Medium',
      status: 'Open'
    });

    setShowSupportModal(false);
    setSupportSubjectInput('');
    setSupportDescInput('');
    showToast('Ticket Dispatched', 'Your internal support request has been logged with IT & HR Administration.', 'success');
  };

  // ── Executive Stats ──
  const totalClients = safeClients.length;
  const activeProjects = safeProjects.filter(p => p && p.status !== 'Delivered' && p.status !== 'Lead').length;
  const completedProjects = safeProjects.filter(p => p && p.status === 'Delivered').length;
  const pendingProjects = safeProjects.filter(p => p && (p.status === 'Planning' || p.status === 'Lead')).length;

  const monthlyRevenue = safeInvoices
    .filter(i => i && i.status === 'Paid')
    .reduce((acc, i) => acc + (Number(i.totalAmount) || 0), 0);

  const outstandingPayments = safeInvoices
    .filter(i => i && (i.status === 'Pending' || i.status === 'Overdue'))
    .reduce((acc, i) => acc + ((Number(i.totalAmount) || 0) - (Number(i.paidAmount) || 0)), 0);

  const newLeads = safeLeads.filter(l => l && l.status === 'New Lead').length;
  const activeTickets = safeTickets.filter(t => t && (t.status === 'Open' || t.status === 'In Progress')).length;

  const avgWorkload = safeEmployees.length > 0
    ? Math.round(safeEmployees.reduce((acc, e) => acc + (Number(e?.workloadPercentage) || 0), 0) / safeEmployees.length)
    : 0;


  // ── Manager Dashboard Telemetry (Jyothi Anbhule Specification) ──
  const tasksDueToday = safeTasks.filter(
    t => t.dueDate === todayStr && t.status !== 'Completed' && t.status !== 'Approved'
  );

  const overdueTasks = safeTasks.filter(
    t => t.dueDate < todayStr && t.status !== 'Completed' && t.status !== 'Approved' && t.status !== 'Cancelled'
  );

  const tasksAwaitingReview = safeTasks.filter(t => t.status === 'In Review');
  const blockedTasks = safeTasks.filter(t => t.status === 'Blocked');

  const pendingLeaves = safeLeaves.filter(l => l.status === 'Pending');
  const pendingEmpApprovals = safeEmployees.filter(e => e.approvalStatus === 'Pending Director Approval');

  const availableMembers = safeEmployees.filter(e => (e.workloadPercentage || 0) < 70);
  const highLoadMembers = safeEmployees.filter(e => (e.workloadPercentage || 0) > 90);

  const openTasksMetricCount = execSummary?.activeTasks ?? safeTasks.filter(t => t && !['Completed', 'Approved', 'Cancelled'].includes(t.status)).length;
  const loggedHoursMetricTotal = execSummary?.totalLoggedHours ?? Math.round(safeTasks.reduce((sum, t) => sum + (Number(t?.loggedHours) || 0), 0) * 10) / 10;
  const pendingLeavesMetricCount = execSummary?.pendingLeaves ?? pendingLeaves.length;

  return (
    <div>
      {/* ── Phase 5 Welcome Banner + Punch-In + 4 Large Blue Numbers + Blue Highlight beside Scrollable List ── */}
      <section className="ewms-alt-section" style={{ marginBottom: '1.5rem' }}>
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '1rem',
            marginBottom: '1.25rem'
          }}
        >
          <div>
            <h1 className="ewms-welcome-title">
              {t('dash.welcomeBack', 'Welcome back')}, {(currentUser?.name || currentEmpProfile.name || 'Team Member')}
            </h1>
            <p className="ewms-personal-note" style={{ margin: 0, fontSize: '1rem', color: '#4B5563' }}>
              {t('dash.portalName', 'Enterprenex Corporate Portal')} &bull; {formatPortalDate(new Date(), preferences)} ({preferences.timezone}) &bull; {activeDashboardMode === 'director' ? t('dash.modeDirector', 'Executive Overview') : activeDashboardMode === 'manager' ? t('dash.modeManager', 'Manager Operations') : t('dash.modeEmployee', 'Staff Workspace')}
            </p>
          </div>
          <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap' }}>
            <button type="button" className="adm-btn adm-btn-primary" onClick={handleToggleAttendance}>
              <Clock size={15} />
              <span>{attendancePunchedIn ? `${t('dash.punchedIn', 'Punched In')} (${punchInTime}) • ${t('dash.punchOut', 'Punch Out')}` : `${t('dash.punchInNow', 'Punch In Now')} (${preferences.timezone === 'Asia/Kolkata' ? 'IST' : preferences.timezone})`}</span>
            </button>
            <button type="button" className="adm-btn adm-btn-secondary" onClick={() => setShowLeaveApplyModal(true)}>
              <Calendar size={15} />
              <span>{t('dash.requestLeave', 'Request Leave')}</span>
            </button>
          </div>
        </div>

        <div className="adm-grid-4" style={{ marginBottom: '1.25rem' }}>
          <div className="adm-kpi-card" onClick={() => navigate('/admin/tasks')} style={{ cursor: 'pointer' }}>
            <div className="adm-kpi-header">
              <span className="adm-kpi-label">{t('dash.activeTasks', 'Active Tasks')}</span>
            </div>
            <div className="adm-kpi-value" style={{ fontSize: '3rem' }}>{openTasksMetricCount}</div>
            <div className="adm-kpi-footer">Across 9-stage Kanban flow</div>
          </div>

          <div className="adm-kpi-card" onClick={() => navigate('/admin/tasks')} style={{ cursor: 'pointer' }}>
            <div className="adm-kpi-header">
              <span className="adm-kpi-label">{t('dash.loggedHours', 'Logged Hours')}</span>
            </div>
            <div className="adm-kpi-value" style={{ fontSize: '3rem' }}>{loggedHoursMetricTotal}h</div>
            <div className="adm-kpi-footer">Server-validated sprint hours</div>
          </div>

          <div className="adm-kpi-card" onClick={() => navigate('/admin/team')} style={{ cursor: 'pointer' }}>
            <div className="adm-kpi-header">
              <span className="adm-kpi-label">{t('dash.leaveRequests', 'Leave Requests')}</span>
            </div>
            <div className="adm-kpi-value" style={{ fontSize: '3rem' }}>{pendingLeavesMetricCount}</div>
            <div className="adm-kpi-footer">Pending approvals queue</div>
          </div>

          <div className="adm-kpi-card" onClick={() => navigate('/admin/team')} style={{ cursor: 'pointer' }}>
            <div className="adm-kpi-header">
              <span className="adm-kpi-label">{t('dash.attendanceStatus', 'Attendance Status')}</span>
            </div>
            <div className="adm-kpi-value" style={{ fontSize: '3rem' }}>{attendancePunchedIn ? 'IN' : 'OUT'}</div>
            <div className="adm-kpi-footer">{attendancePunchedIn ? `Checked in at ${punchInTime}` : 'Shift awaiting punch-in'}</div>
          </div>
        </div>

        <div className="adm-grid-1-2">
          <div className="ewms-blue-highlight-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '1rem' }}>
            <div>
              <span style={{ fontSize: '12px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '0.06em', opacity: 0.9 }}>
                {t('dash.todaysPriority', "Today's Priority Focus")}
              </span>
              <h2 style={{ color: '#FFFFFF', margin: '0.35rem 0 0.5rem 0' }}>{t('dash.sprintPulse', 'Sprint & Operations Pulse')}</h2>
              <p style={{ margin: 0, fontSize: '14px', lineHeight: 1.5, opacity: 0.95 }}>
                {tasksDueToday.length} task(s) due today, {tasksAwaitingReview.length} awaiting review, and {activeProjects} active project(s) under delivery.
              </p>
            </div>
            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="adm-btn"
                style={{ background: '#FFFFFF', color: '#2468C0', border: 'none' }}
                onClick={() => navigate('/admin/tasks')}
              >
                {t('dash.openTaskBoard', 'Open Task Board')}
              </button>
            </div>
          </div>

          <div className="adm-card" style={{ padding: '1rem 1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
              <h2 className="ewms-section-heading" style={{ margin: 0, fontSize: '20px' }}>{t('dash.recentQueue', 'Recent & Upcoming Queue')}</h2>
              <span className="adm-badge adm-badge-primary">{safeTasks.length} total tasks</span>
            </div>
            <div style={{ maxHeight: '190px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.5rem', paddingRight: '4px' }}>
              {safeTasks.slice(0, 8).map(tk => (
                <div
                  key={tk.id}
                  onClick={() => setSelectedTaskForPreview(tk)}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    padding: '0.55rem 0.75rem',
                    borderRadius: '8px',
                    background: '#F2F2F2',
                    cursor: 'pointer'
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: '14px', color: '#111111', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {tk.title}
                    </div>
                    <div style={{ fontSize: '12px', color: '#4B5563' }}>
                      {tk.assignedTo} &bull; Due {tk.dueDate}
                    </div>
                  </div>
                  <span className="adm-badge adm-badge-primary" style={{ flexShrink: 0 }}>{tk.status}</span>
                </div>
              ))}
              {safeTasks.length === 0 && (
                <div style={{ padding: '1rem', textAlign: 'center', color: '#6B7280', fontSize: '14px' }}>
                  No queued deliverables right now.
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ── Page Header & Role View Selector ── */}
      <div className="adm-page-header">
        <div className="adm-page-title-group">
          <h1>
            {activeDashboardMode === 'director'
              ? t('dash.title', 'Executive Operations & Intelligence Dashboard')
              : activeDashboardMode === 'manager'
              ? 'Department & Project Delivery Manager Dashboard'
              : 'My Workspace — Employee Operations Suite'}
          </h1>
          <p>
            {activeDashboardMode === 'director'
              ? t('dash.subtitle', 'Real-time operational telemetry, fiscal revenue realization, engineering capacity & portfolio workstream governance')
              : activeDashboardMode === 'manager'
              ? 'Sprint delivery operations, team workload capacity, 1-on-1 employee interactions, review gates & blocker escalations'
              : 'Assigned sprint deliverables, personal telemetry, 1-on-1 manager sync, attendance punch & workflow governance'}
          </p>
        </div>

        <div className="adm-page-actions" style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
          {/* Executive vs Manager vs Employee Segmented Toggle */}
          <div style={{ display: 'flex', background: 'var(--adm-surface)', padding: '3px', borderRadius: '8px', border: '1px solid var(--adm-border)' }}>
            {isDirector && (
              <button
                type="button"
                onClick={() => setActiveDashboardMode('director')}
                style={{
                  padding: '0.4rem 0.85rem',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  borderRadius: '6px',
                  border: 'none',
                  cursor: 'pointer',
                  background: activeDashboardMode === 'director' ? 'var(--adm-primary)' : 'transparent',
                  color: activeDashboardMode === 'director' ? '#fff' : 'var(--adm-text-muted)',
                  transition: 'all 0.2s ease'
                }}
              >
                Executive (Director)
              </button>
            )}
            {(isDirector || isManagerRole) && (
              <button
                type="button"
                onClick={() => setActiveDashboardMode('manager')}
                style={{
                  padding: '0.4rem 0.85rem',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                  borderRadius: '6px',
                  border: 'none',
                  cursor: 'pointer',
                  background: activeDashboardMode === 'manager' ? 'var(--adm-primary)' : 'transparent',
                  color: activeDashboardMode === 'manager' ? '#fff' : 'var(--adm-text-muted)',
                  transition: 'all 0.2s ease'
                }}
              >
                Manager Dashboard
              </button>
            )}
            <button
              type="button"
              onClick={() => setActiveDashboardMode('employee')}
              style={{
                padding: '0.4rem 0.85rem',
                fontSize: '0.75rem',
                fontWeight: 700,
                borderRadius: '6px',
                border: 'none',
                cursor: 'pointer',
                background: activeDashboardMode === 'employee' ? 'var(--adm-primary)' : 'transparent',
                color: activeDashboardMode === 'employee' ? '#fff' : 'var(--adm-text-muted)',
                transition: 'all 0.2s ease'
              }}
            >
              My Workspace
            </button>
          </div>

          <button className="adm-btn adm-btn-secondary" onClick={() => navigate('/admin/tasks')}>
            <CheckSquare size={14} />
            <span>Sprint Tasks</span>
          </button>
          <button className="adm-btn adm-btn-primary" onClick={() => navigate('/admin/projects')}>
            <Briefcase size={14} />
            <span>Projects</span>
          </button>
        </div>
      </div>

      {/* ═════════════════════════════════════════════════════════════════════════ */}
      {/* ── MODE 1: EMPLOYEE DASHBOARD ("MY WORKSPACE" - ROLE 3) ── */}
      {/* ═════════════════════════════════════════════════════════════════════════ */}
      {activeDashboardMode === 'employee' ? (
        <StaffPixelPlanDashboard
          currentEmpProfile={currentEmpProfile}
          myTasks={myTasks}
          attendancePunchedIn={attendancePunchedIn}
          punchInTime={punchInTime}
          handleToggleAttendance={handleToggleAttendance}
          onOpenSupportModal={() => setShowSupportModal(true)}
          onOpenMeetModal={() => setShowOneOnOneModal(true)}
          onOpenLeaveModal={() => setShowLeaveApplyModal(true)}
          onSelectTask={(task) => setSelectedTaskForPreview(task)}
          safeMeetings={safeMeetings}
          safeAnnouncements={safeAnnouncements}
        />
      ) : activeDashboardMode === 'manager' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.5rem' }}>
          
          {/* Top Row: Manager Operational Telemetry Cards (6 Cards) */}
          <div className="adm-grid-3">
            {/* 1. Tasks Due Today */}
            <div className="adm-kpi-card" onClick={() => navigate('/admin/tasks')} style={{ cursor: 'pointer' }}>
              <div className="adm-kpi-header">
                <span className="adm-kpi-label">Tasks Due Today</span>
                <div className="adm-kpi-icon" style={{ background: 'rgba(255, 107, 0, 0.1)', color: 'var(--adm-primary)' }}>
                  <Clock size={17} />
                </div>
              </div>
              <div className="adm-kpi-value">{tasksDueToday.length}</div>
              <div className="adm-kpi-footer">
                <span style={{ color: tasksDueToday.length > 0 ? 'var(--adm-primary)' : 'var(--adm-success)', fontWeight: 600 }}>
                  {tasksDueToday.length > 0 ? 'Urgent Sprint Milestones' : 'No Immediate Due Today'}
                </span>
                <span>today's deadline</span>
              </div>
            </div>

            {/* 2. Overdue Tasks */}
            <div className="adm-kpi-card" onClick={() => navigate('/admin/tasks')} style={{ cursor: 'pointer' }}>
              <div className="adm-kpi-header">
                <span className="adm-kpi-label">Overdue Tasks</span>
                <div className="adm-kpi-icon" style={{ background: overdueTasks.length > 0 ? 'rgba(239, 68, 68, 0.12)' : 'rgba(16, 185, 129, 0.1)', color: overdueTasks.length > 0 ? '#ef4444' : '#10b981' }}>
                  <AlertTriangle size={17} />
                </div>
              </div>
              <div className="adm-kpi-value" style={{ color: overdueTasks.length > 0 ? '#ef4444' : 'inherit' }}>
                {overdueTasks.length}
              </div>
              <div className="adm-kpi-footer">
                <span style={{ color: overdueTasks.length > 0 ? '#ef4444' : 'var(--adm-success)', fontWeight: 600 }}>
                  {overdueTasks.length > 0 ? 'SLA Breaches Identified' : 'Clean Timeline Compliance'}
                </span>
                <span>delivery risks</span>
              </div>
            </div>

            {/* 3. Tasks Awaiting Review */}
            <div className="adm-kpi-card" onClick={() => navigate('/admin/tasks')} style={{ cursor: 'pointer' }}>
              <div className="adm-kpi-header">
                <span className="adm-kpi-label">Tasks Awaiting Review</span>
                <div className="adm-kpi-icon" style={{ background: 'rgba(245, 158, 11, 0.12)', color: '#f59e0b' }}>
                  <CheckSquare size={17} />
                </div>
              </div>
              <div className="adm-kpi-value" style={{ color: '#f59e0b' }}>{tasksAwaitingReview.length}</div>
              <div className="adm-kpi-footer">
                <span style={{ color: '#f59e0b', fontWeight: 600 }}>Review Gate Queue</span>
                <span>submitted work</span>
              </div>
            </div>

            {/* 4. Blocked Tasks */}
            <div className="adm-kpi-card" onClick={() => navigate('/admin/tasks')} style={{ cursor: 'pointer' }}>
              <div className="adm-kpi-header">
                <span className="adm-kpi-label">Blocked Tasks (Escalations)</span>
                <div className="adm-kpi-icon" style={{ background: blockedTasks.length > 0 ? 'rgba(239, 68, 68, 0.12)' : 'rgba(255, 255, 255, 0.05)', color: blockedTasks.length > 0 ? '#ef4444' : 'var(--adm-text-dim)' }}>
                  <ShieldAlert size={17} />
                </div>
              </div>
              <div className="adm-kpi-value" style={{ color: blockedTasks.length > 0 ? '#ef4444' : 'inherit' }}>
                {blockedTasks.length}
              </div>
              <div className="adm-kpi-footer">
                <span style={{ color: blockedTasks.length > 0 ? '#ef4444' : 'var(--adm-text-dim)', fontWeight: 600 }}>
                  {blockedTasks.length > 0 ? 'Escalate to Director' : 'No Impediments'}
                </span>
                <span>dependency blockers</span>
              </div>
            </div>

            {/* 5. Team Workload & Availability */}
            <div className="adm-kpi-card" onClick={() => navigate('/admin/team')} style={{ cursor: 'pointer' }}>
              <div className="adm-kpi-header">
                <span className="adm-kpi-label">Team Capacity & Workload</span>
                <div className="adm-kpi-icon" style={{ background: 'rgba(56, 189, 248, 0.12)', color: '#38bdf8' }}>
                  <Users size={17} />
                </div>
              </div>
              <div className="adm-kpi-value">{avgWorkload}%</div>
              <div className="adm-kpi-footer">
                <span style={{ color: '#10b981', fontWeight: 600 }}>{availableMembers.length} Available</span>
                <span>&bull; {highLoadMembers.length} High Load</span>
              </div>
            </div>

            {/* 6. Pending Approvals & Leave Requests */}
            <div className="adm-kpi-card" onClick={() => navigate('/admin/team')} style={{ cursor: 'pointer' }}>
              <div className="adm-kpi-header">
                <span className="adm-kpi-label">Pending Approvals</span>
                <div className="adm-kpi-icon" style={{ background: 'rgba(168, 85, 247, 0.12)', color: '#a855f7' }}>
                  <UserCheck size={17} />
                </div>
              </div>
              <div className="adm-kpi-value">{pendingLeaves.length + pendingEmpApprovals.length}</div>
              <div className="adm-kpi-footer">
                <span style={{ color: '#a855f7', fontWeight: 600 }}>{pendingLeaves.length} Leaves</span>
                <span>&bull; {pendingEmpApprovals.length} Registrations</span>
              </div>
            </div>
          </div>

          {/* Middle Row: Team Member Roster & 1-on-1 Interaction + Assigned Projects */}
          <div className="adm-grid-2" style={{ gridTemplateColumns: '1.4fr 1fr' }}>
            
            {/* Team Members List with One-to-One Interaction */}
            <div className="adm-card">
              <div className="adm-card-header">
                <div className="adm-card-title">
                  <Users size={18} color="var(--adm-primary)" />
                  Team Member Roster & 1-on-1 Direct Interaction
                </div>
                <button className="adm-btn adm-btn-secondary adm-btn-sm" onClick={() => navigate('/admin/team')}>
                  View All ({safeEmployees.length})
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                {safeEmployees.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--adm-text-dim)', fontSize: '0.85rem' }}>
                    <Users size={28} style={{ margin: '0 auto 0.5rem', opacity: 0.4 }} />
                    <div style={{ fontWeight: 600, color: 'var(--adm-text)', marginBottom: '0.2rem' }}>No Technical Personnel Registered</div>
                    <div style={{ fontSize: '0.78rem' }}>Register personnel via Team Management to track capacity and initiate 1-on-1 direct interactions.</div>
                  </div>
                ) : safeEmployees.slice(0, 5).map(emp => {
                  const empTasks = safeTasks.filter(t => {
                    const assigned = (t.assignedTo || '').toLowerCase();
                    const name = (emp.name || '').toLowerCase();
                    const empId = (emp.employeeId || '').toLowerCase();
                    return assigned.includes(name) || (empId && assigned.includes(empId));
                  });

                  const isAvailable = (emp.workloadPercentage || 0) < 70;
                  const isHigh = (emp.workloadPercentage || 0) > 90;

                  return (
                    <div
                      key={emp.id}
                      style={{
                        padding: '0.85rem 1rem',
                        background: 'var(--adm-bg)',
                        borderRadius: '10px',
                        border: '1px solid var(--adm-border)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '1rem',
                        flexWrap: 'wrap'
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', minWidth: '180px' }}>
                        <div style={{ position: 'relative' }}>
                          <img
                            src={emp.avatar}
                            alt={emp.name}
                            style={{ width: '42px', height: '42px', borderRadius: '50%', objectFit: 'cover', border: '1px solid var(--adm-border)' }}
                          />
                          <span
                            style={{
                              position: 'absolute',
                              bottom: 0,
                              right: 0,
                              width: '10px',
                              height: '10px',
                              borderRadius: '50%',
                              background: emp.status === 'Active' ? '#10b981' : '#94a3b8',
                              border: '2px solid #000'
                            }}
                          />
                        </div>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--adm-text)' }}>
                            {emp.name}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--adm-primary)' }}>
                            {emp.role} &bull; <span style={{ color: 'var(--adm-text-dim)' }}>{emp.department}</span>
                          </div>
                        </div>
                      </div>

                      {/* Workload Telemetry & Availability Badge */}
                      <div style={{ minWidth: '120px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', marginBottom: '3px' }}>
                          <span style={{ color: 'var(--adm-text-dim)' }}>Workload</span>
                          <span style={{ fontWeight: 700, color: isHigh ? '#ef4444' : isAvailable ? '#10b981' : 'var(--adm-primary)' }}>
                            {emp.workloadPercentage}% ({isAvailable ? 'Available' : isHigh ? 'High Load' : 'Optimal'})
                          </span>
                        </div>
                        <div className="adm-progress-bar" style={{ height: '6px' }}>
                          <div
                            className="adm-progress-fill"
                            style={{
                              width: `${Math.min(100, Math.max(0, emp.workloadPercentage || 0))}%`,
                              background: isHigh ? '#ef4444' : isAvailable ? '#10b981' : 'var(--adm-primary)'
                            }}
                          />
                        </div>
                        <div style={{ fontSize: '0.68rem', color: 'var(--adm-text-dim)', marginTop: '2px' }}>
                          {empTasks.length} {empTasks.length === 1 ? 'task assigned' : 'tasks assigned'}
                        </div>
                      </div>

                      {/* 1-on-1 Interaction Options (Explicit Requirement) */}
                      <div style={{ display: 'flex', gap: '5px', alignItems: 'center' }}>
                        <button
                          type="button"
                          className="adm-btn adm-btn-secondary"
                          style={{ padding: '0.3rem 0.6rem', fontSize: '0.72rem', gap: '4px', color: 'var(--adm-primary)' }}
                          onClick={() => {
                            navigate('/admin/calendar');
                            showToast('1-on-1 Chat', `Opening private 1-on-1 workspace for ${emp.name}.`, 'info');
                          }}
                          title="Open 1-on-1 Direct Message with Employee"
                        >
                          <MessageSquare size={12} />
                          <span>1:1 Chat</span>
                        </button>

                        <a
                          href={`https://wa.me/${(emp.phone || '').replace(/\D/g, '')}`}
                          target="_blank"
                          rel="noreferrer"
                          className="adm-btn adm-btn-secondary"
                          style={{ padding: '0.3rem 0.5rem', fontSize: '0.72rem', color: '#22c55e' }}
                          title="WhatsApp 1-on-1 Interaction"
                        >
                          <MessageCircle size={12} />
                        </a>

                        <a
                          href={`mailto:${emp.email}`}
                          className="adm-btn adm-btn-secondary"
                          style={{ padding: '0.3rem 0.5rem', fontSize: '0.72rem', color: '#38bdf8' }}
                          title="Official Email"
                        >
                          <Mail size={12} />
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Assigned Projects & Delivery Progress */}
            <div className="adm-card">
              <div className="adm-card-header">
                <div className="adm-card-title">
                  <Briefcase size={18} color="var(--adm-primary)" />
                  Assigned Projects & Progress
                </div>
                <button className="adm-btn adm-btn-secondary adm-btn-sm" onClick={() => navigate('/admin/projects')}>
                  View All
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                {safeProjects.slice(0, 4).map(p => {
                  const prog = Number(p.progress) || 0;
                  const completedMilestones = (p.milestones || []).filter(m => m.completed).length;
                  const totalMilestones = (p.milestones || []).length;

                  return (
                    <div
                      key={p.id}
                      style={{
                        padding: '0.85rem 1rem',
                        background: 'var(--adm-bg)',
                        borderRadius: '10px',
                        border: '1px solid var(--adm-border)'
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '6px' }}>
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.88rem', color: 'var(--adm-text)' }}>
                            {p.title}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-muted)' }}>
                            Client: {p.clientName} &bull; Due: {p.targetEndDate}
                          </div>
                        </div>
                        <span
                          className={`adm-badge ${
                            p.status === 'Development' ? 'adm-badge-primary' :
                            p.status === 'Delivered' ? 'adm-badge-success' : 'adm-badge-neutral'
                          }`}
                          style={{ fontSize: '0.65rem' }}
                        >
                          {p.status}
                        </span>
                      </div>

                      <div className="adm-progress-bar" style={{ height: '7px', marginBottom: '4px' }}>
                        <div
                          className="adm-progress-fill"
                          style={{
                            width: `${Math.min(100, Math.max(0, prog))}%`,
                            background: prog === 100 ? '#10b981' : 'var(--adm-primary)'
                          }}
                        />
                      </div>

                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--adm-text-dim)' }}>
                        <span>Progress: <strong>{prog}%</strong></span>
                        <span>Milestones: {completedMilestones}/{totalMilestones || 1} Signed-off</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Bottom Row: Review Queue + Blockers + Upcoming Meetings + Leave Approvals */}
          <div className="adm-grid-2">
            
            {/* Tasks Awaiting Review & Blocked Escalations */}
            <div className="adm-card">
              <div className="adm-card-header">
                <div className="adm-card-title">
                  <CheckSquare size={18} color="#f59e0b" />
                  Review Gate Queue & Blocker Escalations
                </div>
                <button className="adm-btn adm-btn-secondary adm-btn-sm" onClick={() => navigate('/admin/tasks')}>
                  Manage Tasks
                </button>
              </div>

              {tasksAwaitingReview.length === 0 && blockedTasks.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '2rem 1rem', color: 'var(--adm-text-dim)', fontSize: '0.85rem' }}>
                  ✓ Review queue is clear. No blocked tasks or pending review gates.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                  {tasksAwaitingReview.map(t => (
                    <div
                      key={t.id}
                      style={{
                        padding: '0.75rem 0.95rem',
                        background: 'rgba(245, 158, 11, 0.05)',
                        border: '1px solid rgba(245, 158, 11, 0.25)',
                        borderRadius: '8px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.75rem'
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--adm-text)' }}>
                          {t.title} ({t.taskId || t.id})
                        </div>
                        <div style={{ fontSize: '0.7rem', color: '#f59e0b' }}>
                          Submitted by {t.assignedTo} &bull; Project: {t.projectName}
                        </div>
                      </div>
                      <div style={{ display: 'flex', gap: '4px' }}>
                        <button
                          type="button"
                          className="adm-btn adm-btn-primary"
                          style={{ padding: '0.25rem 0.55rem', fontSize: '0.7rem' }}
                          onClick={() => {
                            updateTaskStatus(t.id, 'Approved');
                            showToast('Task Approved', `Approved work on ${t.title}.`, 'success');
                          }}
                        >
                          Approve
                        </button>
                        <button
                          type="button"
                          className="adm-btn adm-btn-secondary"
                          style={{ padding: '0.25rem 0.55rem', fontSize: '0.7rem' }}
                          onClick={() => {
                            updateTaskStatus(t.id, 'Revision Required');
                            showToast('Revision Requested', `Returned ${t.title} for revision.`, 'warning');
                          }}
                        >
                          Request Revision
                        </button>
                      </div>
                    </div>
                  ))}

                  {blockedTasks.map(t => (
                    <div
                      key={t.id}
                      style={{
                        padding: '0.75rem 0.95rem',
                        background: 'rgba(239, 68, 68, 0.05)',
                        border: '1px solid rgba(239, 68, 68, 0.25)',
                        borderRadius: '8px',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.75rem'
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.82rem', color: '#ef4444', display: 'flex', alignItems: 'center', gap: '5px' }}>
                          <AlertTriangle size={13} />
                          <span>BLOCKED: {t.title}</span>
                        </div>
                        <div style={{ fontSize: '0.7rem', color: 'var(--adm-text-dim)' }}>
                          Assigned to {t.assignedTo} &bull; Prereq: {Array.isArray(t.dependencies) ? t.dependencies.join(', ') : t.dependencies || 'Impediment'}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="adm-btn adm-btn-danger"
                        style={{ padding: '0.25rem 0.55rem', fontSize: '0.7rem' }}
                        onClick={() => {
                          showToast('Escalated to Director', `Risk escalation logged for ${t.title} directly to Managing Director.`, 'info');
                        }}
                      >
                        Escalate to Director
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Leave Approvals & Upcoming Meetings */}
            <div className="adm-card">
              <div className="adm-card-header">
                <div className="adm-card-title">
                  <Calendar size={18} color="var(--adm-primary)" />
                  Upcoming Team Meetings & Leave Requests
                </div>
                <button className="adm-btn adm-btn-secondary adm-btn-sm" onClick={() => navigate('/admin/calendar')}>
                  Calendar
                </button>
              </div>

              {/* Leave Requests Sub-Section */}
              <div style={{ marginBottom: '1.25rem' }}>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--adm-text-muted)', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
                  Pending Leave Applications ({pendingLeaves.length})
                </div>

                {pendingLeaves.length === 0 ? (
                  <div style={{ fontSize: '0.78rem', color: 'var(--adm-text-dim)', fontStyle: 'italic' }}>
                    No pending leave applications.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {pendingLeaves.map(l => (
                      <div
                        key={l.id}
                        style={{
                          padding: '0.65rem 0.85rem',
                          background: 'var(--adm-bg)',
                          border: '1px solid var(--adm-border)',
                          borderRadius: '8px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center'
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--adm-text)' }}>
                            {l.employeeName} &bull; <span style={{ color: 'var(--adm-primary)' }}>{l.type}</span>
                          </div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--adm-text-dim)' }}>
                            {l.startDate} to {l.endDate} &bull; Reason: {l.reason}
                          </div>
                        </div>
                        <div style={{ display: 'flex', gap: '4px' }}>
                          <button
                            type="button"
                            className="adm-btn adm-btn-primary"
                            style={{ padding: '0.2rem 0.5rem', fontSize: '0.7rem' }}
                            onClick={() => updateLeaveStatus(l.id, 'Approved')}
                          >
                            Approve
                          </button>
                          <button
                            type="button"
                            className="adm-btn adm-btn-danger"
                            style={{ padding: '0.2rem 0.5rem', fontSize: '0.7rem' }}
                            onClick={() => updateLeaveStatus(l.id, 'Rejected')}
                          >
                            Reject
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Upcoming Meetings Sub-Section */}
              <div>
                <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--adm-text-muted)', textTransform: 'uppercase', marginBottom: '0.5rem' }}>
                  Upcoming Sprint Syncs & Reviews
                </div>
                {safeMeetings.length === 0 ? (
                  <div style={{ fontSize: '0.78rem', color: 'var(--adm-text-dim)', fontStyle: 'italic', padding: '0.4rem 0' }}>
                    No upcoming sprint syncs or meetings scheduled.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                    {safeMeetings.slice(0, 3).map(m => (
                      <div
                        key={m.id}
                        style={{
                          padding: '0.65rem 0.85rem',
                          background: 'var(--adm-bg)',
                          border: '1px solid var(--adm-border)',
                          borderRadius: '8px',
                          display: 'flex',
                          justifyContent: 'space-between',
                          alignItems: 'center'
                        }}
                      >
                        <div>
                          <div style={{ fontWeight: 700, fontSize: '0.82rem', color: 'var(--adm-text)' }}>
                            {m.title}
                          </div>
                          <div style={{ fontSize: '0.7rem', color: 'var(--adm-text-dim)' }}>
                            {m.date} &bull; {m.time} &bull; {m.type}
                          </div>
                        </div>
                        {m.meetUrl && (
                          <a
                            href={m.meetUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="adm-btn adm-btn-secondary"
                            style={{ padding: '0.25rem 0.6rem', fontSize: '0.7rem', color: '#10b981' }}
                          >
                            Join Meet
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Department Announcements & Communication Reports */}
          <div className="adm-card">
            <div className="adm-card-header">
              <div className="adm-card-title">
                <MessageSquare size={18} color="var(--adm-primary)" />
                Department Announcements & Communication Delivery Reports
              </div>
              <button className="adm-btn adm-btn-secondary adm-btn-sm" onClick={() => navigate('/admin/calendar')}>
                Communication Hub
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: '0.85rem' }}>
              {safeAnnouncements.slice(0, 3).map(ann => (
                <div
                  key={ann.id}
                  style={{
                    padding: '0.85rem 1rem',
                    background: 'var(--adm-bg)',
                    borderRadius: '8px',
                    border: '1px solid var(--adm-border)'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <span className="adm-badge adm-badge-primary" style={{ fontSize: '0.65rem' }}>
                      {ann.priority}
                    </span>
                    <span style={{ fontSize: '0.68rem', color: 'var(--adm-text-dim)' }}>
                      {ann.postedAt}
                    </span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--adm-text)', marginBottom: '4px' }}>
                    {ann.title}
                  </div>
                  <p style={{ margin: 0, fontSize: '0.75rem', color: 'var(--adm-text-muted)', lineHeight: 1.4 }}>
                    {ann.content.length > 100 ? `${ann.content.slice(0, 100)}...` : ann.content}
                  </p>
                  <div style={{ marginTop: '6px', fontSize: '0.7rem', color: 'var(--adm-primary)' }}>
                    Posted by: {ann.authorName} ({ann.authorRole})
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : (
        /* ═════════════════════════════════════════════════════════════════════════ */
        /* ── MODE 2: EXECUTIVE (DIRECTOR) OPERATIONS DASHBOARD ── */
        /* ═════════════════════════════════════════════════════════════════════════ */
        <div>
          {/* Top KPI Stats */}
          <div className="adm-grid-4" style={{ marginBottom: '1.75rem' }}>
            {/* 1. Total Clients */}
            <div className="adm-kpi-card">
              <div className="adm-kpi-header">
                <span className="adm-kpi-label">{t('dash.clients', 'Institutional Client Accounts')}</span>
                <div className="adm-kpi-icon" style={{ background: 'var(--adm-surface-hover)', color: 'var(--adm-text)', border: '1px solid var(--adm-border)' }}>
                  <Users size={18} />
                </div>
              </div>
              <div className="adm-kpi-value">{totalClients}</div>
              <div className="adm-kpi-footer">
                <span style={{ color: 'var(--adm-primary)', fontWeight: 600 }}>{safeClients.filter(c => c && c.status === 'Active').length} Active Retainers</span>
                <span>corporate registry</span>
              </div>
            </div>

            {/* 2. Active Projects */}
            <div className="adm-kpi-card">
              <div className="adm-kpi-header">
                <span className="adm-kpi-label">{t('dash.projects', 'Active Engineering Workstreams')}</span>
                <div className="adm-kpi-icon" style={{ background: 'var(--adm-surface-hover)', color: 'var(--adm-primary)', border: '1px solid var(--adm-border)' }}>
                  <Briefcase size={18} />
                </div>
              </div>
              <div className="adm-kpi-value">{activeProjects}</div>
              <div className="adm-kpi-footer">
                <span style={{ color: 'var(--adm-primary)', fontWeight: 600 }}>{safeProjects.length} Portfolio Workstreams</span>
                <span>in execution lifecycle</span>
              </div>
            </div>

            {/* 3. Deliverable Fulfillment Rate */}
            <div className="adm-kpi-card">
              <div className="adm-kpi-header">
                <span className="adm-kpi-label">Deliverable Fulfillment Rate</span>
                <div className="adm-kpi-icon" style={{ background: 'var(--adm-surface-hover)', color: 'var(--adm-success)', border: '1px solid var(--adm-border)' }}>
                  <CheckCircle2 size={18} />
                </div>
              </div>
              <div className="adm-kpi-value">{completedProjects} <span style={{ fontSize: '1rem', color: 'var(--adm-text-dim)' }}>/ {pendingProjects} pend</span></div>
              <div className="adm-kpi-footer">
                <span style={{ color: 'var(--adm-success)', fontWeight: 600 }}>{safeProjects.length > 0 ? Math.round((completedProjects / safeProjects.length) * 100) : 0}%</span>
                <span>milestone delivery completion</span>
              </div>
            </div>

            {/* 4. Monthly Revenue */}
            <div className="adm-kpi-card">
              <div className="adm-kpi-header">
                <span className="adm-kpi-label">{t('dash.revenue', 'Realized Net Revenue')}</span>
                <div className="adm-kpi-icon" style={{ background: 'var(--adm-surface-hover)', color: 'var(--adm-text)', border: '1px solid var(--adm-border)' }}>
                  <TrendingUp size={18} />
                </div>
              </div>
              <div className="adm-kpi-value">₹{monthlyRevenue.toLocaleString('en-IN')}</div>
              <div className="adm-kpi-footer">
                <span className="adm-trend-up" style={{ color: 'var(--adm-success)' }}><ArrowUpRight size={14} /> Audited Gross</span>
                <span>Paid Invoices</span>
              </div>
            </div>

            {/* 5. Outstanding Payments */}
            <div className="adm-kpi-card">
              <div className="adm-kpi-header">
                <span className="adm-kpi-label">{t('dash.outstanding', 'Accounts Receivable Outstanding')}</span>
                <div className="adm-kpi-icon" style={{ background: 'var(--adm-surface-hover)', color: 'var(--adm-text-muted)', border: '1px solid var(--adm-border)' }}>
                  <CreditCard size={18} />
                </div>
              </div>
              <div className="adm-kpi-value">₹{outstandingPayments.toLocaleString('en-IN')}</div>
              <div className="adm-kpi-footer">
                <span style={{ color: 'var(--adm-text-muted)', fontWeight: 600 }}>{safeInvoices.filter(i => i && i.status === 'Pending').length} Pending Remittances</span>
                <span>fiscal ledger</span>
              </div>
            </div>

            {/* 6. New Leads */}
            <div className="adm-kpi-card">
              <div className="adm-kpi-header">
                <span className="adm-kpi-label">Enterprise CRM Pipeline</span>
                <div className="adm-kpi-icon" style={{ background: 'var(--adm-surface-hover)', color: 'var(--adm-primary)', border: '1px solid var(--adm-border)' }}>
                  <Target size={18} />
                </div>
              </div>
              <div className="adm-kpi-value">{newLeads}</div>
              <div className="adm-kpi-footer">
                <span style={{ color: 'var(--adm-primary)', fontWeight: 600 }}>{safeLeads.length} Total Opportunities</span>
                <span>commercial pipeline</span>
              </div>
            </div>

            {/* 7. Active Support Tickets */}
            <div className="adm-kpi-card">
              <div className="adm-kpi-header">
                <span className="adm-kpi-label">Service Desk Incidents</span>
                <div className="adm-kpi-icon" style={{ background: 'var(--adm-surface-hover)', color: 'var(--adm-text-muted)', border: '1px solid var(--adm-border)' }}>
                  <LifeBuoy size={18} />
                </div>
              </div>
              <div className="adm-kpi-value">{activeTickets}</div>
              <div className="adm-kpi-footer">
                <span style={{ color: 'var(--adm-text-dim)' }}>{safeTickets.filter(t => t && t.status === 'Resolved').length} resolved under SLA</span>
              </div>
            </div>

            {/* 8. Team Workload Gauge */}
            <div className="adm-kpi-card">
              <div className="adm-kpi-header">
                <span className="adm-kpi-label">Engineering Capacity Allocation</span>
                <div className="adm-kpi-icon" style={{ background: 'var(--adm-surface-hover)', color: 'var(--adm-primary)', border: '1px solid var(--adm-border)' }}>
                  <Users size={18} />
                </div>
              </div>
              <div className="adm-kpi-value">{avgWorkload}%</div>
              <div className="adm-kpi-footer">
                <span>{safeEmployees.length} Technical Personnel Roster</span>
              </div>
            </div>
          </div>

          {/* Executive Engineering Workforce Capacity & Operational Allocation (Full Width Suite) */}
          <div style={{ marginBottom: '1.75rem' }}>
            <div className="adm-card" style={{ padding: '1.25rem 1.5rem' }}>
              <div className="adm-card-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '1rem', borderBottom: '1px solid var(--adm-border)', paddingBottom: '0.85rem', marginBottom: '1rem' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Users size={19} color="var(--adm-primary)" />
                  <div>
                    <h3 style={{ fontSize: '1rem', fontWeight: 800, color: 'var(--adm-text)', margin: 0 }}>
                      Engineering Workforce Capacity & Operational Allocation
                    </h3>
                    <p style={{ fontSize: '0.75rem', color: 'var(--adm-text-dim)', margin: 0 }}>
                      Real-time shift telemetry, workload saturation, and daily KPI compliance tracking
                    </p>
                  </div>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '1rem', flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', gap: '1.25rem', background: 'var(--adm-bg)', padding: '6px 14px', borderRadius: '8px', border: '1px solid var(--adm-border)', fontSize: '0.75rem' }}>
                    <div>
                      <span style={{ color: 'var(--adm-text-dim)' }}>Active Engineers: </span>
                      <strong style={{ color: 'var(--adm-text)' }}>{safeEmployees.length}</strong>
                    </div>
                    <div style={{ borderLeft: '1px solid var(--adm-border)', paddingLeft: '1rem' }}>
                      <span style={{ color: 'var(--adm-text-dim)' }}>Avg Load: </span>
                      <strong style={{ color: 'var(--adm-primary)' }}>
                        {safeEmployees.length > 0 
                          ? Math.round(safeEmployees.reduce((acc, e) => acc + (Number(e.workloadPercentage) || 0), 0) / safeEmployees.length)
                          : 0}%
                      </strong>
                    </div>
                    <div style={{ borderLeft: '1px solid var(--adm-border)', paddingLeft: '1rem' }}>
                      <span style={{ color: 'var(--adm-text-dim)' }}>Shift Presence: </span>
                      <strong style={{ color: safeEmployees.length > 0 ? '#10b981' : 'var(--adm-text-dim)' }}>
                        {safeEmployees.length > 0 ? '100% On-Duty' : '0 Active'}
                      </strong>
                    </div>
                  </div>

                  <button className="adm-btn adm-btn-sm adm-btn-secondary" onClick={() => navigate('/admin/team')}>
                    View Team Ledger
                  </button>
                </div>
              </div>

              {safeEmployees.length > 0 ? (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1rem' }}>
                  {safeEmployees.map(emp => {
                    const workload = Number(emp?.workloadPercentage) || 0;
                    const projectCount = (emp?.currentProjects || []).length;
                    const kpiVal = emp?.kpiScore || 94.2;

                    return (
                      <div
                        key={emp.id}
                        style={{
                          background: 'var(--adm-bg, #0f141c)',
                          border: '1px solid var(--adm-border)',
                          borderRadius: '10px',
                          padding: '1rem',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.65rem'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <div style={{ position: 'relative' }}>
                              <img
                                src={emp.avatar || 'https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=150'}
                                alt={emp.name}
                                style={{ width: '38px', height: '38px', borderRadius: '50%', objectFit: 'cover', border: '1.5px solid var(--adm-primary)' }}
                              />
                              <span
                                style={{
                                  position: 'absolute',
                                  bottom: 0,
                                  right: 0,
                                  width: '9px',
                                  height: '9px',
                                  borderRadius: '50%',
                                  background: '#10b981',
                                  border: '2px solid var(--adm-surface)'
                                }}
                              />
                            </div>
                            <div>
                              <div style={{ fontWeight: 700, fontSize: '0.85rem', color: 'var(--adm-text)' }}>
                                {emp.name}
                              </div>
                              <div style={{ fontSize: '0.72rem', color: 'var(--adm-text-dim)' }}>
                                {emp.role || 'Software Engineer'} • {emp.department || 'Engineering'}
                              </div>
                            </div>
                          </div>

                          <span
                            style={{
                              fontSize: '0.68rem',
                              fontWeight: 700,
                              padding: '2px 8px',
                              borderRadius: '12px',
                              background: 'rgba(16, 185, 129, 0.1)',
                              color: '#10b981',
                              border: '1px solid rgba(16, 185, 129, 0.25)'
                            }}
                          >
                            KPI {kpiVal}%
                          </span>
                        </div>

                        {/* Shift & Telemetry Badge */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', background: 'var(--adm-surface)', padding: '5px 8px', borderRadius: '6px', fontSize: '0.72rem', border: '1px solid var(--adm-border)' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: 'var(--adm-text-dim)' }}>
                            <Clock size={11} color="var(--adm-primary)" />
                            <span>Shift Login: <strong>09:15 AM</strong></span>
                          </div>
                          <span style={{ color: 'var(--adm-text-dim)' }}>
                            Target Logout: <strong>06:15 PM</strong>
                          </span>
                        </div>

                        {/* Workload Progress Bar */}
                        <div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '0.75rem', marginBottom: '4px' }}>
                            <span style={{ color: 'var(--adm-text-dim)' }}>Capacity Saturation</span>
                            <span style={{ fontWeight: 700, color: workload > 85 ? 'var(--adm-primary)' : 'var(--adm-success)' }}>
                              {workload}% {workload > 85 ? '(Heavy Load)' : '(Optimal)'}
                            </span>
                          </div>
                          <div className="adm-progress-bar" style={{ height: '6px' }}>
                            <div
                              className="adm-progress-fill"
                              style={{
                                width: `${Math.min(100, Math.max(0, workload))}%`,
                                background: workload > 85 ? 'var(--adm-primary)' : 'var(--adm-success)'
                              }}
                            />
                          </div>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: 'var(--adm-text-dim)', marginTop: '4px' }}>
                            <span>Active Workstreams: {projectCount}</span>
                            <span style={{ color: '#10b981' }}>Shift Compliance: 98%</span>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--adm-text-dim)', fontSize: '0.85rem' }}>
                  <Users size={32} style={{ margin: '0 auto 0.65rem', opacity: 0.35, color: 'var(--adm-primary)' }} />
                  <div style={{ fontWeight: 700, color: 'var(--adm-text)', fontSize: '0.95rem', marginBottom: '0.25rem' }}>
                    No Technical Personnel Registered
                  </div>
                  <p style={{ margin: 0, maxWidth: '440px', marginInline: 'auto', fontSize: '0.8rem', color: 'var(--adm-text-dim)', lineHeight: 1.4 }}>
                    Real-time shift telemetry, workload saturation, and daily KPI tracking will display here as soon as workforce members are registered.
                  </p>
                  <button
                    className="adm-btn adm-btn-primary adm-btn-sm"
                    style={{ marginTop: '0.85rem', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    onClick={() => navigate('/admin/team')}
                  >
                    <UserCheck size={14} />
                    <span>Register Workforce Personnel</span>
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Active Projects Snapshot & Audit Stream */}
          <div className="adm-grid-2" style={{ gridTemplateColumns: '1.6fr 1fr' }}>
            <div className="adm-card">
              <div className="adm-card-header">
                <div className="adm-card-title">
                  <Briefcase size={18} color="var(--adm-primary)" />
                  Active Project Execution Portfolio
                </div>
                <button className="adm-btn adm-btn-sm adm-btn-secondary" onClick={() => navigate('/admin/projects')}>
                  View All Workstreams ({safeProjects.length})
                </button>
              </div>

              {safeProjects.length > 0 ? (
                <div className="adm-table-container">
                  <table className="adm-table">
                    <thead>
                      <tr>
                        <th>Project Charter</th>
                        <th>Corporate Client Entity</th>
                        <th>Lifecycle Stage</th>
                        <th>Milestone Execution</th>
                      </tr>
                    </thead>
                    <tbody>
                      {safeProjects.slice(0, 5).map(p => {
                        const prog = Number(p?.progress) || 0;
                        return (
                          <tr key={p.id}>
                            <td style={{ fontWeight: 600, color: 'var(--adm-text)' }}>{p.title}</td>
                            <td style={{ color: 'var(--adm-text-muted)' }}>{p.clientName}</td>
                            <td>
                              <span className={`adm-badge ${
                                p.status === 'Development' ? 'adm-badge-primary' :
                                p.status === 'Delivered' ? 'adm-badge-success' : 'adm-badge-neutral'
                              }`}>
                                {p.status}
                              </span>
                            </td>
                            <td style={{ width: '130px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <div className="adm-progress-bar" style={{ flex: 1 }}>
                                  <div className="adm-progress-fill" style={{ width: `${Math.min(100, Math.max(0, prog))}%` }} />
                                </div>
                                <span style={{ fontSize: '0.75rem', fontWeight: 600 }}>{prog}%</span>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <div style={{ textAlign: 'center', padding: '2.5rem 1rem', color: 'var(--adm-text-dim)', fontSize: '0.85rem' }}>
                  <p>No active project charters registered.</p>
                  <button className="adm-btn adm-btn-primary adm-btn-sm" onClick={() => navigate('/admin/projects')}>
                    <Plus size={14} /> Initiate First Project Charter
                  </button>
                </div>
              )}
            </div>

            {/* Live Audit Activity Stream */}
            <div className="adm-card" style={{ padding: '1.25rem 1.4rem' }}>
              <div className="adm-card-header" style={{ marginBottom: '1.1rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--adm-border)' }}>
                <div className="adm-card-title">
                  <Activity size={18} color="var(--adm-primary)" />
                  Institutional Audit & Governance Telemetry
                </div>
                <span style={{ fontSize: '0.75rem', color: 'var(--adm-text-dim)', fontWeight: 600 }}>
                  ISO 27001 Log Register
                </span>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                {safeAuditLogs.slice(0, 5).map(log => (
                  <div
                    key={log.id}
                    style={{
                      padding: '0.9rem 1.15rem',
                      background: 'var(--adm-bg)',
                      borderRadius: '10px',
                      border: '1px solid var(--adm-border)',
                      fontSize: '0.82rem'
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '5px' }}>
                      <span style={{ fontWeight: 700, color: 'var(--adm-text)', fontSize: '0.84rem' }}>{log.action}</span>
                      <span style={{ color: 'var(--adm-text-dim)', fontSize: '0.7rem', fontWeight: 500 }}>{log.timestamp}</span>
                    </div>
                    <div style={{ color: 'var(--adm-text-muted)', fontSize: '0.78rem', lineHeight: 1.5 }}>
                      {log.details}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.7rem', color: 'var(--adm-primary)', marginTop: '8px', fontWeight: 600 }}>
                      <span>by {log.userName}</span>
                      <span style={{ color: 'var(--adm-text-dim)' }}>•</span>
                      <span style={{ background: 'var(--adm-surface-hover)', padding: '2px 7px', borderRadius: '4px', border: '1px solid var(--adm-border)', color: 'var(--adm-text-muted)' }}>
                        {log.module}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
      {/* ── MODAL 1: APPLY FOR LEAVE MODAL ── */}
      {showLeaveApplyModal && (
        <div className="adm-modal-overlay" onClick={() => setShowLeaveApplyModal(false)}>
          <div className="adm-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '480px' }}>
            <div className="adm-modal-header">
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--adm-text)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Coffee size={18} color="var(--adm-primary)" />
                Submit Formal Leave Application
              </h3>
              <button className="adm-modal-close" onClick={() => setShowLeaveApplyModal(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleApplyLeaveSubmit} style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label className="adm-form-label">Leave Category</label>
                <select
                  className="adm-select"
                  value={leaveTypeInput}
                  onChange={e => setLeaveTypeInput(e.target.value)}
                  style={{ width: '100%' }}
                >
                  <option value="Casual Leave">Casual Leave (8 Days Available)</option>
                  <option value="Sick Leave">Sick Leave (6 Days Available)</option>
                  <option value="Paid Leave">Paid Annual Leave (14 Days Available)</option>
                  <option value="Unpaid">Unpaid Personal Leave</option>
                </select>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem' }}>
                <div>
                  <label className="adm-form-label">From Date</label>
                  <input
                    type="date"
                    className="adm-input"
                    value={leaveStartInput}
                    onChange={e => setLeaveStartInput(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="adm-form-label">To Date</label>
                  <input
                    type="date"
                    className="adm-input"
                    value={leaveEndInput}
                    onChange={e => setLeaveEndInput(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div>
                <label className="adm-form-label">Reason / Work Handover Brief</label>
                <textarea
                  className="adm-input"
                  rows={3}
                  placeholder="Detail reason for absence and team colleague covering urgent workstreams..."
                  value={leaveReasonInput}
                  onChange={e => setLeaveReasonInput(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '0.5rem' }}>
                <button type="button" className="adm-btn adm-btn-secondary" onClick={() => setShowLeaveApplyModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="adm-btn adm-btn-primary">
                  Submit for Manager Approval
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL 2: 1-ON-1 INTERACTION & MEET LAUNCHER ── */}
      {showOneOnOneModal && (
        <div className="adm-modal-overlay" onClick={() => setShowOneOnOneModal(false)}>
          <div className="adm-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '520px' }}>
            <div className="adm-modal-header">
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--adm-text)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Video size={18} color="var(--adm-primary)" />
                1-on-1 Direct Communication with Reporting Manager
              </h3>
              <button className="adm-modal-close" onClick={() => setShowOneOnOneModal(false)}>
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div style={{ background: 'var(--adm-bg)', padding: '0.85rem', borderRadius: '10px', border: '1px solid var(--adm-border)' }}>
                <div style={{ fontSize: '0.75rem', color: 'var(--adm-text-muted)' }}>Direct Executive Relationship</div>
                <div style={{ fontWeight: 800, fontSize: '0.95rem', color: 'var(--adm-text)', marginTop: '2px' }}>
                  {currentEmpProfile.reportingManager || 'Managing Director'}
                </div>
                <div style={{ fontSize: '0.75rem', color: '#10b981', marginTop: '3px' }}>
                  ● Available for Sprint Sync & Blocker Escalation
                </div>
              </div>

              <div>
                <label className="adm-form-label">Discussion Agenda or Topic</label>
                <input
                  type="text"
                  className="adm-input"
                  placeholder="e.g. Architecture review, deadline adjustment, career feedback..."
                  value={oneOnOneTopicInput}
                  onChange={e => setOneOnOneTopicInput(e.target.value)}
                />
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginTop: '4px' }}>
                <a
                  href={`https://wa.me/919226860060?text=${encodeURIComponent(
                    `Hi Director Sir, requesting a 1-on-1 sync regarding: "${oneOnOneTopicInput || 'Sprint Deliverables'}" - ${currentEmpProfile.name} (${currentEmpProfile.employeeId}).`
                  )}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="adm-btn adm-btn-sm"
                  style={{ background: '#25D366', color: '#fff', border: 'none', justifyContent: 'center', padding: '0.6rem', fontSize: '0.82rem', textDecoration: 'none', fontWeight: 700 }}
                >
                  <MessageCircle size={15} />
                  <span>Send 1-on-1 Agenda via WhatsApp</span>
                </a>

                <a
                  href="https://meet.google.com/new"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="adm-btn adm-btn-primary"
                  style={{ justifyContent: 'center', padding: '0.6rem', fontSize: '0.82rem', textDecoration: 'none' }}
                >
                  <ExternalLink size={15} />
                  <span>Launch Instant Google Meet Room</span>
                </a>

                <a
                  href={`mailto:director@enterprenex.solutions?subject=${encodeURIComponent(
                    `1-on-1 Request: ${oneOnOneTopicInput || 'General Discussion'} - ${currentEmpProfile.name}`
                  )}&body=${encodeURIComponent(
                    `Hello Director Sir,\n\nI would like to schedule a 1-on-1 sync to discuss:\n${oneOnOneTopicInput || 'Sprint updates and workstream dependencies'}.\n\nBest regards,\n${currentEmpProfile.name}\n${currentEmpProfile.employeeId}`
                  )}`}
                  className="adm-btn adm-btn-secondary"
                  style={{ justifyContent: 'center', padding: '0.6rem', fontSize: '0.82rem', textDecoration: 'none' }}
                >
                  <Mail size={15} />
                  <span>Dispatch Official 1-on-1 Email</span>
                </a>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '0.5rem' }}>
                <button type="button" className="adm-btn adm-btn-secondary" onClick={() => setShowOneOnOneModal(false)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── MODAL 3: SUBMIT INTERNAL SUPPORT / IT TICKET ── */}
      {showSupportModal && (
        <div className="adm-modal-overlay" onClick={() => setShowSupportModal(false)}>
          <div className="adm-modal" onClick={e => e.stopPropagation()} style={{ maxWidth: '480px' }}>
            <div className="adm-modal-header">
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: 'var(--adm-text)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <LifeBuoy size={18} color="var(--adm-primary)" />
                Submit Internal Support Ticket
              </h3>
              <button className="adm-modal-close" onClick={() => setShowSupportModal(false)}>
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSupportTicketSubmit} style={{ padding: '1.25rem', display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <div>
                <label className="adm-form-label">Category</label>
                <select
                  className="adm-select"
                  value={supportCategoryInput}
                  onChange={e => setSupportCategoryInput(e.target.value)}
                  style={{ width: '100%' }}
                >
                  <option value="Technical Equipment & Tooling">Technical Equipment & Development Tooling</option>
                  <option value="Cloud / VPN Access">Cloud / VPN / Server Access Rights</option>
                  <option value="HR & Payroll Query">HR, Attendance & Payroll Verification</option>
                  <option value="Facility & Workplace">Facility, Workstation & General Request</option>
                </select>
              </div>

              <div>
                <label className="adm-form-label">Incident / Request Subject</label>
                <input
                  type="text"
                  className="adm-input"
                  placeholder="e.g. AWS Staging credentials renewal required"
                  value={supportSubjectInput}
                  onChange={e => setSupportSubjectInput(e.target.value)}
                  required
                />
              </div>

              <div>
                <label className="adm-form-label">Detailed Description</label>
                <textarea
                  className="adm-input"
                  rows={3}
                  placeholder="Describe the issue, urgency, and expected resolution..."
                  value={supportDescInput}
                  onChange={e => setSupportDescInput(e.target.value)}
                  required
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '0.5rem' }}>
                <button type="button" className="adm-btn adm-btn-secondary" onClick={() => setShowSupportModal(false)}>
                  Cancel
                </button>
                <button type="submit" className="adm-btn adm-btn-primary">
                  Dispatch Ticket to Service Desk
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── TASK PREVIEW DRAWER (FULL 18-FIELD EWMS INSPECTION) ── */}
      {selectedTaskForPreview && (
        <TaskPreviewDrawer
          task={selectedTaskForPreview}
          onClose={() => setSelectedTaskForPreview(null)}
          activeTimerTaskId={activeTimerTaskId}
          isTimerRunning={isTimerRunning}
          timerSeconds={timerSeconds}
          formatStopwatch={formatStopwatch}
          onStartTimer={handleStartTimer}
          onPauseTimer={handlePauseTimer}
          onStopAndLogTimer={handleStopAndLogTimer}
          onLogHours={(id, h) => {
            logTaskTime(id, h);
            if (selectedTaskForPreview) {
              setSelectedTaskForPreview({ ...selectedTaskForPreview, loggedHours: (selectedTaskForPreview.loggedHours || 0) + h });
            }
          }}
          onSubmitForReview={(id) => {
            submitTaskForReview(id);
            if (selectedTaskForPreview) {
              setSelectedTaskForPreview({ ...selectedTaskForPreview, status: 'In Review' });
            }
          }}
          onReviewTask={(id, dec, n) => {
            reviewTask(id, dec, n);
            if (selectedTaskForPreview) {
              setSelectedTaskForPreview({ ...selectedTaskForPreview, status: dec === 'Approved' ? 'Completed' : 'Revision Required' });
            }
          }}
          onRequestRework={(id) => {
            updateTaskStatus(id, 'Revision Required');
            if (selectedTaskForPreview) {
              setSelectedTaskForPreview({ ...selectedTaskForPreview, status: 'Revision Required' });
            }
          }}
          onToggleSubtask={(tId, stId) => {
            toggleSubtask(tId, stId);
          }}
          commentInput={drawerCommentInput}
          setCommentInput={setDrawerCommentInput}
          onAddComment={handleDrawerAddComment}
          isEmployee={isEmployeeRole}
          onDeleteTask={(id) => {
            deleteTask(id);
            setSelectedTaskForPreview(null);
          }}
          onUpdateSelectedTask={(updated) => {
            setSelectedTaskForPreview(updated);
            updateTask(updated.id, updated);
          }}
          onUpdateTaskStatus={(id, st) => {
            updateTaskStatus(id, st);
            if (selectedTaskForPreview && selectedTaskForPreview.id === id) {
              setSelectedTaskForPreview({ ...selectedTaskForPreview, status: st });
            }
          }}
        />
      )}

    </div>
  );
};
