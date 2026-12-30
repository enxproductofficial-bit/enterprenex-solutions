# Enterprenex Solutions Pvt Ltd — Enterprise Work & Employee Management System (EWMS)

Enterprise operations, workforce management, payroll, 18% GST billing, sprint time tracking, and reporting platform built with React 19, TypeScript, Vite, Node.js, Express, Prisma, and PostgreSQL (Neon).

---

## Verified Tech Stack

- **Frontend:** React 19, TypeScript (`tsc -b`), Vite, React Router (`HashRouter`), Lucide Icons, custom `.ewms-app` scoped portal styling (isolated from the public Enterprenex website).
- **Backend:** Node.js, Express 4, TypeScript, Prisma 5 (`@prisma/client`), Socket.IO, Argon2id (`argon2`), JWT (`jsonwebtoken`), Puppeteer + pure-Node PDF fallback builder.
- **Database:** PostgreSQL (Neon) managed via `backend/prisma/schema.prisma`.

---

## Safe Database & Environment Setup

> **SAFETY RULE:** Never run resets, destructive migrations, or seeds against the production database. Always create a separate **Neon development/staging branch** for local development, schema testing, and CI verification.

1. Copy `backend/.env.example` to `backend/.env` and populate values from your **Neon development branch**:
   - `DATABASE_URL` — PostgreSQL connection string (`?sslmode=require`)
   - `JWT_SECRET` — strong random 64-char secret
   - `JWT_EXPIRES_IN` — token lifetime (default `24h`)
   - `FRONTEND_URL` & `ALLOWED_ORIGINS` — strict CORS origin allowlist
   - `ENFORCE_ADMIN_IP` (`false` locally or `true` in production when restricting admin telemetry by IP) and `ALLOWED_ADMIN_IPS`
   - `DIRECTOR_INITIAL_PASSWORD` / `HR_INITIAL_PASSWORD` / `INITIAL_ADMIN_SEED_PASS` — bootstrap-only credentials (rotate immediately after first login)
   - `ADMIN_RECOVERY_EMAIL` & `SUPPORT_NOTIFICATION_EMAIL`
   - SMTP / WhatsApp / Cloudinary variables (leave empty unless enabling integrations)

2. Apply schema cleanly to your development Neon branch:
   ```bash
   npm --prefix backend run prisma:generate
   npm --prefix backend run prisma:push
   ```

---

## Local Development & Verification Commands

### Build, Typecheck & Lint
```bash
npm --prefix frontend run typecheck
npm --prefix frontend run lint
npm --prefix frontend run build
npm --prefix backend run build
```

### Regression & Role-Based Authorization Test Suite
Run all module and unauthorized-access tests (401/403 verification included):
```bash
npm --prefix backend run test:all
```

Individual module test scripts:
- `npm --prefix backend run test:security` — Auth, RBAC, CORS, IP allowlist, Aadhaar storage masking
- `npm --prefix backend run test:employees` — Employees, roles, PII masking
- `npm --prefix backend run test:attendance` — IST handling, single-punch guard, check-in/out & leave approvals
- `npm --prefix backend run test:tasks` — Canonical 9-stage Kanban workflow & normalization
- `npm --prefix backend run test:timer` — Server-validated stopwatch, 60s heartbeat, IDE/other-tab safety, 120s idle pause & timesheets
- `npm --prefix backend run test:payroll` — 50-20-30 payroll calculation, batch approval gating, Calibri/Carlito official PDFs & pure-Node fallback
- `npm --prefix backend run test:invoices` — 18% GST (`CGST+SGST` 9%+9% / `IGST` 18%), partial payments & overpayment guard
- `npm --prefix backend run test:reports` — IST executive dashboard totals, workforce summary, `/audit-logs`, KPI/OKR creation

---

## Production Deployment Checklist

1. **Rotate Any Previously Exposed Credentials Before Deploy:**
   - Rotate `JWT_SECRET`, `DIRECTOR_INITIAL_PASSWORD`, `HR_INITIAL_PASSWORD`, `DATABASE_URL` password, SMTP app passwords, and API keys; remove temporary bootstrap env values once accounts are active.
2. **Database Schema Sync (Neon Production Branch):**
   - Take a Neon snapshot/branch backup first.
   - Apply schema updates (`Invoice` GST/partial-payment columns and `AttendanceRecord` `(employeeId, date)` unique constraint) safely during maintenance window via Prisma on the target branch after verifying zero duplicate attendance rows.
3. **Environment Configuration (Render & Vercel):**
   - Verify `NODE_ENV=production`, strong `JWT_SECRET`, explicit `ALLOWED_ORIGINS`, `ENFORCE_ADMIN_IP` + `ALLOWED_ADMIN_IPS` (if corporate static IPs are used), and `VITE_API_URL` on Vercel.
4. **Build & Smoke Verification:**
   - Run `npm --prefix frontend run typecheck`, `npm --prefix frontend run lint`, `npm --prefix frontend run build`, `npm --prefix backend run build`, and `npm --prefix backend run test:all` before merging `feat/ewms-stabilize` into `main`.
   - Confirm public website routes remain visually and typographically unchanged (EWMS UI styles are strictly scoped under `.ewms-app`).
   - Spot-check one live official Payslip PDF & Offer Letter PDF for embedded/fallback layout and `₹` symbol rendering.

---

## Rollback Plan

1. **Application Rollback (Vercel / Render):**
   - Promote the previous known-good deployment directly in the Vercel & Render dashboards (instant zero-downtime traffic switch), OR revert the merge commit on `main`:
     ```bash
     git revert <merge-commit-sha>
     git push origin main
     ```
2. **Database Rollback (Neon PostgreSQL):**
   - Restore the Neon database branch to the pre-release point-in-time snapshot/branch created in step 2 of the deployment checklist.
3. **Session Invalidation After Security Incident:**
   - Rotate `JWT_SECRET` in Render env vars and redeploy so all existing bearer tokens invalidate immediately.

---

## Phase 6 Integrations Note (Pending Test Credentials)

External integrations (live SMTP delivery verification, DLT SMS, WhatsApp Cloud API, Razorpay/Stripe payment webhooks, biometric punch webhooks, and automated DB backup jobs) should be enabled behind explicit feature flags with webhook signature/device authentication and idempotency keys once sandbox/test credentials are supplied.
