/**
 * Enterprenex EWMS - Enterprise API Client
 * Automatically manages JWT authorization headers and connects to Port 5000.
 */

export const getBackendBaseUrl = (): string => {
  if (typeof window !== 'undefined') {
    // If running under ngrok, devtunnels, or remote IP, use relative path so Vite reverse-proxies
    const isDirectLocal = window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1';
    if (!isDirectLocal) {
      return '';
    }
    return '';
  }
  return 'http://localhost:5000';
};

const API_BASE_URL = import.meta.env.VITE_API_URL || (getBackendBaseUrl() ? `${getBackendBaseUrl()}/api/v1` : '/api/v1');

class ApiClient {
  private getToken(): string | null {
    const token = localStorage.getItem('ewms_auth_token') || localStorage.getItem('ewms_token');
    if (!token || token === 'undefined' || token === 'null' || token.trim() === '') {
      return null;
    }
    return token;
  }

  public setToken(token: string): void {
    localStorage.setItem('ewms_auth_token', token);
    localStorage.setItem('ewms_token', token);
  }

  public clearToken(): void {
    localStorage.removeItem('ewms_auth_token');
    localStorage.removeItem('ewms_token');
  }

  private async request<T>(endpoint: string, options: RequestInit = {}): Promise<T> {
    const url = `${API_BASE_URL}${endpoint}`;
    const token = this.getToken();

    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(options.headers as Record<string, string> || {})
    };

    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    const response = await fetch(url, {
      ...options,
      headers
    });

    if (!response.ok) {
      const errorData = await response.json().catch(() => ({}));
      throw new Error(errorData.error || `HTTP error ${response.status}: ${response.statusText}`);
    }

    return await response.json();
  }

  // 1. Auth Endpoints
  async login(identifier: string, password: string) {
    const data = await this.request<{ token?: string; user?: any; requires2FA?: boolean; tempToken?: string }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password })
    });
    if (data.token) {
      this.setToken(data.token);
    }
    return data;
  }

  async verify2fa(tempToken: string, code: string) {
    const data = await this.request<{ token: string; user: any; mustChangePassword?: boolean }>('/auth/verify-2fa', {
      method: 'POST',
      body: JSON.stringify({ tempToken, code })
    });
    if (data.token) {
      this.setToken(data.token);
    }
    return data;
  }

  async changePassword(currentPassword: string, newPassword: string, confirmPassword: string) {
    const data = await this.request<{ message: string; token?: string; user?: any }>('/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword, confirmPassword })
    });
    if (data.token) {
      this.setToken(data.token);
    }
    return data;
  }

  async getMe() {
    return this.request<{ user: any; preferences?: any; permissionsSummary?: any; currentSessionJti?: string | null }>('/auth/me');
  }

  // 24. Portal Settings, Preferences, 2FA, Sessions, Login History & Company Policies
  async getMySettings() {
    return this.request<{
      preferences: any;
      sessionInfo: any;
      roleAccess: { isDirector: boolean; isHr: boolean; isManager: boolean; isEmployee: boolean };
      companySecurity: any;
      departmentSettings: any;
    }>('/settings/me');
  }

  async updatePreferences(updates: Record<string, any>) {
    return this.request<{ message: string; preferences: any }>('/settings/preferences', {
      method: 'PUT',
      body: JSON.stringify(updates)
    });
  }

  async setup2fa() {
    return this.request<{ manualKey: string; otpauthUri: string; issuer: string; accountName: string }>('/settings/2fa/setup', {
      method: 'POST'
    });
  }

  async enable2fa(code: string) {
    return this.request<{ message: string; backupCodes: string[]; preferences: any }>('/settings/2fa/verify-enable', {
      method: 'POST',
      body: JSON.stringify({ code })
    });
  }

  async disable2fa(currentPassword: string, code: string) {
    return this.request<{ message: string; preferences: any }>('/settings/2fa/disable', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, code })
    });
  }

  async getActiveSessions() {
    return this.request<{ sessions: any[] }>('/settings/sessions');
  }

  async revokeSession(sessionId: string) {
    return this.request<{ message: string }>(`/settings/sessions/${sessionId}`, {
      method: 'DELETE'
    });
  }

  async logoutOtherSessions() {
    return this.request<{ message: string; revokedCount: number }>('/settings/sessions/logout-others', {
      method: 'POST'
    });
  }

  async getLoginHistory(scope: 'me' | 'all' = 'me') {
    return this.request<{ history: any[] }>(`/settings/login-history?scope=${scope}`);
  }

  async getCompanyPolicies() {
    return this.request<{ canEdit: boolean; policies: any[] }>('/settings/policies');
  }

  async updateCompanyPolicy(slug: string, payload: { title: string; summary: string; content: string; version?: string }) {
    return this.request<{ message: string; policy: any }>(`/settings/policies/${slug}`, {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  }

  async getCompanySecurity() {
    return this.request<{ config: any }>('/settings/company-security');
  }

  async updateCompanySecurity(payload: Record<string, any>) {
    return this.request<{ message: string; config: any }>('/settings/company-security', {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  }

  async getDepartmentSettings(department?: string) {
    const qs = department ? `?department=${encodeURIComponent(department)}` : '';
    return this.request<{ config: any }>(`/settings/department${qs}`);
  }

  async updateDepartmentSettings(payload: Record<string, any>) {
    return this.request<{ message: string; config: any }>('/settings/department', {
      method: 'PUT',
      body: JSON.stringify(payload)
    });
  }

  async getHrSettingsOverview() {
    return this.request<{ overview: any }>('/settings/hr-overview');
  }

  // 2. Employees Endpoints
  async getEmployees() {
    return this.request<{ employees: any[] }>('/employees');
  }

  async getEmployee(id: string) {
    return this.request<{ employee: any }>(`/employees/${id}`);
  }

  async createEmployee(employeeData: any) {
    return this.request<{ message: string; employee: any; temporaryPassword?: string }>('/employees', {
      method: 'POST',
      body: JSON.stringify(employeeData)
    });
  }

  async updateEmployee(employeeId: string, updates: any) {
    return this.request<{ message: string; employee: any }>(`/employees/${employeeId}`, {
      method: 'PUT',
      body: JSON.stringify(updates)
    });
  }

  async deleteEmployee(employeeId: string) {
    return this.request<{ message: string }>(`/employees/${employeeId}`, {
      method: 'DELETE'
    });
  }

  async updateMyContact(contactData: { personalPhone?: string; personalEmail?: string; phone?: string }) {
    return this.request<{ message: string; employee: any }>('/employees/me/contact', {
      method: 'PUT',
      body: JSON.stringify(contactData)
    });
  }

  async verifySkill(employeeId: string, skillName: string, verifiedRating: number) {
    return this.request(`/employees/${employeeId}/skills/verify`, {
      method: 'PUT',
      body: JSON.stringify({ skillName, verifiedRating })
    });
  }

  // 3. Attendance Endpoints
  async getAttendance(params: Record<string, string> = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request<{ attendance: any[] }>(`/attendance${qs ? `?${qs}` : ''}`);
  }

  async getAttendanceSummary() {
    return this.request<any>('/attendance/summary');
  }

  async checkIn() {
    return this.request<{ message: string; record: any }>('/attendance/check-in', {
      method: 'POST'
    });
  }

  async checkOut(breakMinutes = 0) {
    return this.request<{ message: string; record: any }>('/attendance/check-out', {
      method: 'POST',
      body: JSON.stringify({ breakMinutes })
    });
  }

  async correctAttendance(id: string, data: { checkIn?: string; checkOut?: string; status?: string; breakMinutes?: number; correctionRemarks: string }) {
    return this.request<{ message: string; record: any }>(`/attendance/${id}/correct`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    });
  }

  async punchAttendance(status = 'Present') {
    return this.request<{ message: string; record: any }>('/attendance/punch', {
      method: 'POST',
      body: JSON.stringify({ status })
    });
  }

  async submitAbsenceNote(recordId: string, absenceReason: string, absenceNotes: string, notifiedVia?: string[]) {
    return this.request(`/attendance/${recordId}/absence-note`, {
      method: 'PUT',
      body: JSON.stringify({ absenceReason, absenceNotes, notifiedVia })
    });
  }

  // 3b. Leave Management Endpoints
  async getLeaves(params: Record<string, string> = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request<{ leaves: any[] }>(`/leaves${qs ? `?${qs}` : ''}`);
  }

  async getLeaveBalance() {
    return this.request<{ balance: any }>('/leaves/balance');
  }

  async applyLeave(data: { employeeName?: string; type: string; startDate: string; endDate: string; reason: string; documentUrl?: string }) {
    return this.request<{ message: string; leave: any }>('/leaves/apply', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async reviewLeave(id: string, status: 'Approved' | 'Rejected', remarks?: string) {
    return this.request<{ message: string; leave: any }>(`/leaves/${id}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ status, remarks })
    });
  }

  async cancelLeave(id: string) {
    return this.request<{ message: string; leave: any }>(`/leaves/${id}/cancel`, {
      method: 'POST'
    });
  }

  async updateLeaveStatus(leaveId: string, status: 'Approved' | 'Rejected' | 'Pending') {
    return this.request<{ message: string; leave: any }>(`/leaves/${leaveId}/status`, {
      method: 'PUT',
      body: JSON.stringify({ status })
    });
  }

  // 4. Task Endpoints
  async getTasks() {
    return this.request<{ tasks: any[] }>('/tasks');
  }

  async createTask(taskData: any) {
    return this.request<{ task: any }>('/tasks', {
      method: 'POST',
      body: JSON.stringify(taskData)
    });
  }

  async updateTask(taskId: string, updates: any) {
    return this.request<{ task: any }>(`/tasks/${taskId}`, {
      method: 'PUT',
      body: JSON.stringify(updates)
    });
  }

  async deleteTask(taskId: string) {
    return this.request<{ message: string }>(`/tasks/${taskId}`, {
      method: 'DELETE'
    });
  }

  async addTaskComment(taskId: string, text: string) {
    return this.request<{ comment: any }>(`/tasks/${taskId}/comments`, {
      method: 'POST',
      body: JSON.stringify({ text })
    });
  }

  async logTaskTime(taskId: string, hours: number, sessionMinutes?: number, activityNote?: string) {
    return this.request(`/tasks/${taskId}/log-time`, {
      method: 'PUT',
      body: JSON.stringify({ hours, sessionMinutes, activityNote })
    });
  }

  async getTimesheets(params: Record<string, string> = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request<{ sessions: any[]; summary: any }>(`/tasks/timesheets${qs ? `?${qs}` : ''}`);
  }

  async startStopwatch(taskId: string) {
    return this.request<{ message: string; sessionId: string; startedAt: string; resumed?: boolean }>(
      `/tasks/${taskId}/stopwatch/start`,
      { method: 'POST' }
    );
  }

  async heartbeatStopwatch(
    taskId: string,
    payload: { sessionId: string; isTabActive: boolean; userActiveRecent: boolean; isIdle?: boolean }
  ) {
    return this.request<{
      success: boolean;
      verifiedActiveMinutes: number;
      idleMinutes: number;
      isTamperFlagged: boolean;
    }>(`/tasks/${taskId}/stopwatch/heartbeat`, {
      method: 'POST',
      body: JSON.stringify(payload)
    });
  }

  async stopStopwatch(taskId: string, sessionId: string, activityNote?: string) {
    return this.request<{
      message: string;
      hoursAdded: number;
      totalLoggedHours: number;
      verifiedActiveMinutes: number;
      task?: any;
    }>(`/tasks/${taskId}/stopwatch/stop`, {
      method: 'POST',
      body: JSON.stringify({ sessionId, activityNote })
    });
  }

  async reviewTask(taskId: string, action: 'submit' | 'approve' | 'rework', notes?: string) {
    if (action === 'submit') {
      return this.request(`/tasks/${taskId}/submit`, {
        method: 'POST',
        body: JSON.stringify({ completionRemarks: notes })
      });
    }
    return this.request(`/tasks/${taskId}/director-review`, {
      method: 'POST',
      body: JSON.stringify({ action: action === 'approve' ? 'Approve' : 'Reject', remarks: notes })
    });
  }

  // 5. KPI & OKR Endpoints
  async getKpis() {
    return this.request<{ kpis: any[] }>('/kpi');
  }

  async createKpi(data: any) {
    return this.request<{ message: string; kpi: any }>('/kpi', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async updateKpiMetric(employeeId: string, metricId: string, actual: string, score: number) {
    return this.request(`/kpi/${employeeId}/metric`, {
      method: 'PUT',
      body: JSON.stringify({ metricId, actual, score })
    });
  }

  async getOkrs() {
    return this.request<{ okrs: any[] }>('/kpi/okrs');
  }

  async createOkr(data: any) {
    return this.request<{ message: string; okr: any }>('/kpi/okrs', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async updateOkrProgress(okrId: string, krId: string, current: string, progressPercent: number) {
    return this.request(`/kpi/okrs/${okrId}/progress`, {
      method: 'PUT',
      body: JSON.stringify({ krId, current, progressPercent })
    });
  }


  // 6. Offer Letter Management & Approval Workflow
  async getOfferLetters() {
    return this.request<{ offerLetters: any[] }>('/offer-letters');
  }

  async getOfferLetter(id: string) {
    return this.request<{ offerLetter: any }>(`/offer-letters/${id}`);
  }

  async createOfferLetter(data: any) {
    return this.request<{ message: string; offerLetter: any }>('/offer-letters', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async updateOfferLetter(id: string, updates: any) {
    return this.request<{ message: string; offerLetter: any }>(`/offer-letters/${id}`, {
      method: 'PUT',
      body: JSON.stringify(updates)
    });
  }

  async directorReviewOfferLetter(id: string, action: 'Approve' | 'Reject', remarks?: string) {
    return this.request<{ message: string; offerLetter: any }>(`/offer-letters/${id}/director-review`, {
      method: 'PUT',
      body: JSON.stringify({ action, remarks })
    });
  }

  async sendOfferLetter(id: string) {
    return this.request<{ message: string; offerLetter: any }>(`/offer-letters/${id}/send`, {
      method: 'POST'
    });
  }

  async respondOfferLetter(id: string, action: 'Accept' | 'Decline', remarks?: string) {
    return this.request<{ message: string; offerLetter: any }>(`/offer-letters/${id}/respond`, {
      method: 'POST',
      body: JSON.stringify({ action, remarks })
    });
  }

  async deleteOfferLetter(id: string) {
    return this.request<{ message: string }>(`/offer-letters/${id}`, {
      method: 'DELETE'
    });
  }

  // 7. Employee Onboarding & Account Activation
  async approveEmployeeOnboarding(id: string, action: 'Approve' | 'Reject', remarks?: string) {
    return this.request<{ message: string; employee: any }>(`/employees/${id}/approval`, {
      method: 'PUT',
      body: JSON.stringify({ action, remarks })
    });
  }

  async activateEmployeeAccount(id: string, assignedRole?: string) {
    return this.request<{ message: string; employeeId: string; email: string; role: string; temporaryPassword?: string }>(`/employees/${id}/activate`, {
      method: 'POST',
      body: JSON.stringify({ assignedRole })
    });
  }

  // 8. Task Workflow: Submit Completion, Director Review, Reassign
  async submitTaskCompletion(taskId: string, completionRemarks: string, supportingDocuments?: string[]) {
    return this.request<{ message: string; task: any }>(`/tasks/${taskId}/submit`, {
      method: 'POST',
      body: JSON.stringify({ completionRemarks, supportingDocuments })
    });
  }

  async reviewTaskSubmission(taskId: string, action: 'Approve' | 'Reject', remarks?: string) {
    return this.request<{ message: string; task: any }>(`/tasks/${taskId}/director-review`, {
      method: 'POST',
      body: JSON.stringify({ action, remarks })
    });
  }

  async reassignTask(taskId: string, data: { assignedTo: string; dueDate?: string; priority?: string; notes?: string }) {
    return this.request<{ message: string; task: any }>(`/tasks/${taskId}/reassign`, {
      method: 'PUT',
      body: JSON.stringify(data)
    });
  }

  // 9. Notifications Stream
  async getNotifications() {
    return this.request<{ notifications: any[]; unreadCount?: number; moduleCounts?: Record<string, number> }>('/notifications');
  }

  async createNotification(data: {
    type: string;
    title: string;
    message: string;
    recipientRole?: string;
    recipientEmail?: string;
    recipientEmployeeId?: string;
    actionUrl?: string;
  }) {
    return this.request<{ notification: any }>('/notifications', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async markNotificationRead(id: string) {
    return this.request<{ notification: any }>(`/notifications/${id}/read`, {
      method: 'PUT'
    });
  }

  async markAllNotificationsRead() {
    return this.request<{ message: string }>('/notifications/read-all', {
      method: 'PUT'
    });
  }

  // 10. Official Puppeteer PDF Generation & Download
  async downloadOfferLetterPdf(id: string, offerNo = 'Offer_Letter') {
    const token = this.getToken();
    const url = `${API_BASE_URL}/offer-letters/${id}/pdf`;
    const res = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) {
      let errMsg = 'Failed to generate or download offer letter PDF';
      try {
        const errJson = await res.json();
        if (errJson && errJson.error) errMsg = errJson.error;
      } catch {
        // use default message
      }
      throw new Error(errMsg);
    }
    const blob = await res.blob();
    const downloadUrl = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = `Enterprenex_Offer_Letter_${offerNo}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => {
      window.URL.revokeObjectURL(downloadUrl);
    }, 5000);
  }

  // 11. Reports & Performance Telemetry
  async getWorkforceSummaryReport() {
    return this.request<{ summary: any }>('/reports/workforce-summary');
  }

  async getEmployeePerformanceReport(params: Record<string, string> = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request<{ performance: any[] }>(`/reports/employee-performance${qs ? `?${qs}` : ''}`);
  }

  // 14. Projects & Team Sprints
  async getProjects(params: Record<string, string> = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request<{ projects: any[] }>(`/projects${qs ? `?${qs}` : ''}`);
  }

  async createProject(data: any) {
    return this.request<{ message: string; project: any }>('/projects', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async updateProject(id: string, data: any) {
    return this.request<{ message: string; project: any }>(`/projects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    });
  }

  async updateProjectMilestones(id: string, milestones: any[], completionRate?: number) {
    return this.request<{ message: string; project: any }>(`/projects/${id}/milestones`, {
      method: 'PATCH',
      body: JSON.stringify({ milestones, completionRate })
    });
  }

  async updateProjectTeam(id: string, teamMembers: any[]) {
    return this.request<{ message: string; project: any }>(`/projects/${id}/team`, {
      method: 'PATCH',
      body: JSON.stringify({ teamMembers })
    });
  }

  async deleteProject(id: string) {
    return this.request<{ message: string }>(`/projects/${id}`, {
      method: 'DELETE'
    });
  }

  // 15. Company Announcements
  async getAnnouncements() {
    return this.request<{ announcements: any[] }>('/announcements');
  }

  async createAnnouncement(data: any) {
    return this.request<{ message: string; announcement: any }>('/announcements', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async markAnnouncementRead(id: string) {
    return this.request<{ message: string }>(`/announcements/${id}/read`, {
      method: 'POST'
    });
  }

  async acknowledgeAnnouncement(id: string) {
    return this.request<{ message: string }>(`/announcements/${id}/acknowledge`, {
      method: 'POST'
    });
  }

  // 16. Helpdesk & Support Tickets
  async getTickets() {
    return this.request<{ tickets: any[] }>('/tickets');
  }

  async createTicket(data: any) {
    return this.request<{ message: string; ticket: any }>('/tickets', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async updateTicket(id: string, data: any) {
    return this.request<{ message: string; ticket: any }>(`/tickets/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    });
  }

  // 17. Calendar & Corporate Meetings
  async getMeetings() {
    return this.request<{ meetings: any[] }>('/meetings');
  }

  async createMeeting(data: any) {
    return this.request<{ message: string; meeting: any }>('/meetings', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async rsvpMeeting(id: string, status: string) {
    return this.request<{ message: string; meeting: any }>(`/meetings/${id}/rsvp`, {
      method: 'PATCH',
      body: JSON.stringify({ status })
    });
  }

  async saveMeetingNotes(id: string, notes: string, actionItems?: any[]) {
    return this.request<{ message: string; meeting: any }>(`/meetings/${id}/notes`, {
      method: 'PATCH',
      body: JSON.stringify({ notes, actionItems })
    });
  }

  // 18. CRM Leads & Sales Pipeline
  async getLeads(params: Record<string, string> = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request<{ leads: any[] }>(`/leads${qs ? `?${qs}` : ''}`);
  }

  async createLead(data: any) {
    return this.request<{ message: string; lead: any }>('/leads', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async updateLead(id: string, data: any) {
    return this.request<{ message: string; lead: any }>(`/leads/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    });
  }

  async logLeadActivity(id: string, data: { type: string; summary: string }) {
    return this.request<{ message: string; activity: any; lead: any }>(`/leads/${id}/activity`, {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async deleteLead(id: string) {
    return this.request<{ message: string }>(`/leads/${id}`, {
      method: 'DELETE'
    });
  }

  // 19. Document Vault & Compliance
  async getDocuments(params: Record<string, string> = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request<{ documents: any[] }>(`/documents${qs ? `?${qs}` : ''}`);
  }

  async uploadVaultDocument(data: any) {
    return this.request<{ message: string; document: any }>('/documents', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async updateVaultDocument(id: string, data: any) {
    return this.request<{ message: string; document: any }>(`/documents/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    });
  }

  async deleteVaultDocument(id: string) {
    return this.request<{ message: string }>(`/documents/${id}`, {
      method: 'DELETE'
    });
  }

  // 20. Enterprise Communications & Emails
  async getEmails(params: Record<string, string> = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request<{ emails: any[] }>(`/emails${qs ? `?${qs}` : ''}`);
  }

  async sendEnterpriseEmail(data: any) {
    return this.request<{ message: string; email: any }>('/emails', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async updateEnterpriseEmail(id: string, data: any) {
    return this.request<{ message: string; email: any }>(`/emails/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    });
  }

  async deleteEnterpriseEmail(id: string) {
    return this.request<{ message: string }>(`/emails/${id}`, {
      method: 'DELETE'
    });
  }

  // 16. Payroll & Payslips
  async getPayroll(params: Record<string, string> = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request<{ payroll: any[] }>(`/payroll${qs ? `?${qs}` : ''}`);
  }

  async generatePayrollBatch(month: string, year: number) {
    return this.request<{ message: string; count: number; records: any[] }>('/payroll/generate-batch', {
      method: 'POST',
      body: JSON.stringify({ month, year })
    });
  }

  async approvePayroll(id: string, remarks?: string) {
    return this.request<{ message: string; record: any }>(`/payroll/${id}/approve`, {
      method: 'PATCH',
      body: JSON.stringify({ remarks })
    });
  }

  async payPayroll(id: string, paymentMethod = 'NEFT/RTGS', paymentReference?: string) {
    return this.request<{ message: string; record: any }>(`/payroll/${id}/pay`, {
      method: 'PATCH',
      body: JSON.stringify({ paymentMethod, paymentReference })
    });
  }

  async downloadPayslipPdf(id: string, payrollNo = 'Payslip') {
    const token = this.getToken();
    const url = `${API_BASE_URL}/payroll/${id}/payslip`;
    const res = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) throw new Error('Failed to generate or download payslip PDF');
    const blob = await res.blob();
    const downloadUrl = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = `Enterprenex_${payrollNo}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(downloadUrl);
  }

  // 17. Employee Exit Management
  async getExitRequests(params: Record<string, string> = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request<{ exits: any[] }>(`/exit${qs ? `?${qs}` : ''}`);
  }

  async submitResignation(data: { proposedLastWorkingDay: string; reason: string; noticePeriodDays?: number }) {
    return this.request<{ message: string; exit: any }>('/exit/resignation', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async reviewExitRequest(id: string, status: string, actualLastWorkingDay?: string, directorRemarks?: string) {
    return this.request<{ message: string; exit: any }>(`/exit/${id}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ status, actualLastWorkingDay, directorRemarks })
    });
  }

  async updateExitClearance(id: string, data: any) {
    return this.request<{ message: string; exit: any }>(`/exit/${id}/clearance`, {
      method: 'PATCH',
      body: JSON.stringify(data)
    });
  }

  async downloadRelievingLetterPdf(id: string, empId = 'Emp') {
    const token = this.getToken();
    const url = `${API_BASE_URL}/exit/${id}/letter`;
    const res = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : {}
    });
    if (!res.ok) throw new Error('Failed to generate or download relieving letter PDF');
    const blob = await res.blob();
    const downloadUrl = window.URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = downloadUrl;
    a.download = `Enterprenex_Relieving_Letter_${empId}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(downloadUrl);
  }

  // 18. Asset Management
  async getAssets(params: Record<string, string> = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request<{ assets: any[] }>(`/assets${qs ? `?${qs}` : ''}`);
  }

  async createAsset(data: any) {
    return this.request<{ message: string; asset: any }>('/assets', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async allocateAsset(id: string, employeeId: string, employeeName: string) {
    return this.request<{ message: string; asset: any }>(`/assets/${id}/allocate`, {
      method: 'PATCH',
      body: JSON.stringify({ employeeId, employeeName })
    });
  }

  async returnAsset(id: string, condition = 'Good') {
    return this.request<{ message: string; asset: any }>(`/assets/${id}/return`, {
      method: 'PATCH',
      body: JSON.stringify({ condition })
    });
  }

  async requestAsset(data: { category: string; reason: string; urgency?: string }) {
    return this.request<{ message: string }>('/assets/request', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  // 19. Expense Management
  async getExpenses(params: Record<string, string> = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request<{ expenses: any[] }>(`/expenses${qs ? `?${qs}` : ''}`);
  }

  async submitExpense(data: any) {
    return this.request<{ message: string; expense: any }>('/expenses', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async reviewExpense(id: string, status: string, remarks?: string) {
    return this.request<{ message: string; expense: any }>(`/expenses/${id}/review`, {
      method: 'PATCH',
      body: JSON.stringify({ status, remarks })
    });
  }

  async reimburseExpense(id: string) {
    return this.request<{ message: string; expense: any }>(`/expenses/${id}/reimburse`, {
      method: 'PATCH'
    });
  }

  // 20. Dashboard Snapshots
  async getWorkspaceSnapshot() {
    return this.request<any>('/dashboard/workspace');
  }

  async getExecutiveDashboard() {
    return this.request<any>('/dashboard/executive');
  }

  // 21. Invoices & 18% GST Billing
  async getInvoices(params: Record<string, string> = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request<{ invoices: any[] }>(`/invoices${qs ? `?${qs}` : ''}`);
  }

  async createInvoice(data: any) {
    return this.request<{ message: string; invoice: any }>('/invoices', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async updateInvoice(id: string, updates: any) {
    return this.request<{ message: string; invoice: any }>(`/invoices/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates)
    });
  }

  async recordInvoicePayment(id: string, amount: number, method = 'NEFT / Bank Transfer', reference?: string, date?: string) {
    return this.request<{ message: string; invoice: any }>(`/invoices/${id}/payments`, {
      method: 'POST',
      body: JSON.stringify({ amount, method, reference, date })
    });
  }

  async deleteInvoice(id: string) {
    return this.request<{ message: string }>(`/invoices/${id}`, {
      method: 'DELETE'
    });
  }

  // 22. Security Audit Logs
  async getAuditLogs(params: Record<string, string> = {}) {
    const qs = new URLSearchParams(params).toString();
    return this.request<{ logs: any[] }>(`/audit-logs${qs ? `?${qs}` : ''}`);
  }

  // 23. Clients, Services Catalogue & CMS
  async getClients() {
    return this.request<{ clients: any[] }>('/clients');
  }

  async createClient(data: any) {
    return this.request<{ message: string; client: any }>('/clients', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async updateClient(id: string, updates: any) {
    return this.request<{ message: string; client: any }>(`/clients/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates)
    });
  }

  async deleteClient(id: string) {
    return this.request<{ message: string }>(`/clients/${id}`, {
      method: 'DELETE'
    });
  }

  async getServices() {
    return this.request<{ services: any[] }>('/services');
  }

  async createService(data: any) {
    return this.request<{ message: string; service: any }>('/services', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  }

  async updateService(id: string, updates: any) {
    return this.request<{ message: string; service: any }>(`/services/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(updates)
    });
  }

  async deleteService(id: string) {
    return this.request<{ message: string }>(`/services/${id}`, {
      method: 'DELETE'
    });
  }

  async getCms() {
    return this.request<{ cms: any | null }>('/cms');
  }

  async saveCms(cms: any) {
    return this.request<{ message: string; cms: any }>('/cms', {
      method: 'PUT',
      body: JSON.stringify({ cms })
    });
  }

  // Health check
  async checkBackendHealth(): Promise<boolean> {
    try {
      const res = await fetch(`${API_BASE_URL}/health`);
      return res.ok;
    } catch {
      return false;
    }
  }
}

export const api = new ApiClient();
