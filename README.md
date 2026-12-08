# AutoSLA — Autonomous SLA & Refund Resolution Agent (INR)

**AutoSLA** is a full-stack neuro-symbolic AI operations agent built for Indian B2B SaaS teams (`INR / ₹` billing). When a customer submits an SLA breach or refund claim, AutoSLA extracts the affected service and sentiment with Google Gemini, verifies live platform outage telemetry in MongoDB Atlas, computes deterministic SLA credit math (`99.9%` / custom SLA targets), enforces **7 deterministic financial risk guardrails**, and either settles verified payouts into an immutable credit ledger or pauses at a Role-Based Human Approval Gate.

### The Problem AutoSLA Solves
- **Manual SLA Triage Bottlenecks:** Ops teams normally cross-check support tickets against monitoring logs, contract SLA percentages, and invoice fees by hand.
- **Unbounded LLM Financial Risk:** Letting an LLM issue billing credits directly risks hallucinated rupee amounts, duplicate payouts ("double-dipping"), and unapproved cash/NEFT reversals.
- **Compliance & Auditability Gaps:** Indian B2B SaaS finance teams require immutable ledger traceability and `18% GST` (SAC `998314`) credit note breakups on settled adjustments.

---

## Live Deployment & Judge Quick-Start

| Surface | URL |
| :--- | :--- |
| **Live Web App (Vercel)** | https://frontend-seven-mu-55.vercel.app/ |
| **Live Backend API (Render)** | https://autosla-backend.onrender.com (`GET /api/health`) |
| **GitHub Repository** | https://github.com/emmadivashishta-cpu/autosla-agent |

*(Note: Render free-tier instances sleep after inactivity—allow ~30–50 seconds for the very first API request to wake the backend.)*

### Quick-Start Accounts & Sample Data
- **Seeded Admin Account:**
  - **Email:** `emmadivashishta@gmail.com`
  - **Password:** `Vashi@AutoSLA2026`
  - **Role:** `admin` (full access: claim submission, Human Approval Gate, credit override, **Team & Access**, and **Load Sample Data**)
- **Employee & Manager Roles (Dynamic Auth):**
  - Open `/login` -> **Create Account** to register any email/password as an **`employee`** or **`manager`** (`bcryptjs` hashed in MongoDB Atlas, JWT Bearer auth).
  - Admins can also promote or demote registered users live via the **Team & Access** button in the top navigation bar.
- **1-Click Sample Workspace Loader:**
  - Sign in as Admin and click **Load Sample Data** (`POST /api/seed/sample-data`) to idempotently upsert 3 Indian B2B SaaS accounts (`ACC-101`, `ACC-202`, `ACC-303`) and their telemetry logs for instant testing.

---

## Core Features & Agent Architecture

```mermaid
flowchart TD
    U["User (Employee / Manager / Admin)"] -->|JWT Bearer Auth + Live DB Role Sync| FE["Frontend: React 19 + Vite + Tailwind CSS v4"]
    FE -->|POST /api/workflows| BE["Backend: Express + Zod + RBAC Middleware"]

    subgraph Pipeline["6-Step Gemini Neuro-Symbolic Agent Pipeline"]
        direction TB
        S1["1. PLAN (Gemini Structured JSON)\ngemini-3.1-flash-lite -> gemini-3.5-flash-lite -> Deterministic Fallback"]
        S2["2. TELEMETRY LOOKUP (queryTelemetryAndAccount)\nSeparates Unsettled vs. Already-Settled TelemetryLogs"]
        S3["3. SLA MATH (calculateSlaCredit)\n43,200 mins/mo, allowed downtime, 10% (<120m) or 25% (>=120m) in INR"]
        S4["4. OBSERVATION (Gemini Synthesis)\nGenerates reasoningSummary & polite INR customer reply draft"]
        S5["5. POLICY GATE (evaluatePolicyGate)\n7 Deterministic Risk Guardrails (Cap: INR 10,000)"]
        S1 --> S2 --> S3 --> S4 --> S5
    end

    BE --> Pipeline
    S2 <-->|Mongoose| DB[("MongoDB Atlas M0\nUser, Account, TelemetryLog,\nTicketWorkflow, CreditLedger")]

    S5 -->|"All 7 Rules Clear"| Auto["6. TOOL_CALL: applyBillingCredit\nAUTO_APPROVED + LDG Ledger + SAC 998314 GST Note"]
    S5 -->|"Any Guardrail Triggers"| Gate["6. HUMAN_GATE: Pause Execution\nStatus: PENDING_APPROVAL"]
    Gate -->|"POST /api/workflows/:id/decision\n(requireRole: manager | admin)"| Decision{"Human Review + Optional INR Override"}
    Decision -->|Approve| Apply["applyBillingCredit -> APPROVED_BY_HUMAN + LDG Ledger"]
    Decision -->|Reject| Rej["Status: REJECTED (INR 0.00)"]
```

### Key Capabilities
1. **6-Step Gemini Neuro-Symbolic Pipeline (`backend/agent/`):**
   - Uses `@google/genai` (`gemini-3.1-flash-lite` -> `gemini-3.5-flash-lite` -> deterministic HTTP `429`/timeout fallback) strictly for natural-language planning, service extraction, sentiment classification (`CALM`, `FRUSTRATED`, `CHURN_LEGAL_THREAT`), and reply synthesis—while **all INR credit math and policy enforcement remain 100% deterministic** in code.
   - Evaluates **7 risk guardrails**: `DUPLICATE_INCIDENT_CLAIM`, Telemetry Mismatch, Credit `> ₹10,000` autonomous cap, `BANK_REFUND` (NEFT/IMPS), `ENTERPRISE` / Churn Threat, AI Confidence `< 0.85`, and Repeat Claimant (`>= 2` claims in 90 days).
2. **Idempotent Incident Deduplication & Immutable Credit Ledger (`LDG-YYYY-XXXXXX`):**
   - Compensated `TelemetryLog` documents are atomically marked `settled: true` with `creditedWorkflowId` and stored in an immutable `CreditLedger` collection ([CreditLedger.js](backend/models/CreditLedger.js)).
   - Subsequent claims referencing already-credited incidents trigger `DUPLICATE_INCIDENT_CLAIM` (`₹0` new payout) and display the blocking original ticket reference (`Already credited in TKT-...`).
3. **Human-in-the-Loop Credit Override & Indian B2B GST Credit Note Export:**
   - Managers/Admins can inspect the 6-step JSON trace, edit the drafted customer reply, set an adjusted **`approvedCreditAmount`** with an **`overrideReason`**, or reject the claim.
   - Approved workflows generate an `18% GST` inclusive breakup under SAC **`998314`** (`Taxable Base` + `CGST 9%` + `SGST 9%`) with clean preview, `.txt` download, and printable invoice output.
4. **Role-Based Access Control (RBAC) & Admin Team Console:**
   - JWT authentication paired with live MongoDB role verification in [auth.js](backend/middleware/auth.js) across `employee`, `manager`, and `admin`.
   - Admins manage workspace user roles via `GET /api/admin/users` and `PATCH /api/admin/users/:id/role` in the **Team & Access** modal (with self-demotion protection).
5. **Live Telemetry Log Explorer & Policy Escalation Analytics:**
   - Dedicated dashboard panel (`GET /api/accounts` and `GET /api/metrics`) showing real-time settlement status per telemetry log, 7-rule guardrail trigger counts, tier-wise INR credits, and service downtime totals.

---

## Tech Stack

- **Frontend (`/frontend`):** React 19, Vite 7, Tailwind CSS v4, React Router v7, Axios, Lucide React (`en-IN` INR currency formatting).
- **Backend (`/backend`):** Node.js (ESM), Express 4, Mongoose 8, Zod, `jsonwebtoken`, `bcryptjs`, Helmet, CORS.
- **AI Engine:** Google Gemini API (`@google/genai`) with automatic multi-model fallback and deterministic rate-limit fallback.
- **Database:** MongoDB Atlas (`User`, `Account`, `TelemetryLog`, `TicketWorkflow`, `CreditLedger`).
- **Deployment:** Vercel (frontend + `vercel.json` SPA rewrite) & Render (backend web service + `render.yaml`).

---

## Local Setup & Installation

### Prerequisites
- Node.js `>= 20`
- MongoDB Atlas connection string (`MONGODB_URI`)
- Google AI Studio API key (`GEMINI_API_KEY`, optional—deterministic fallback runs automatically if omitted)

### 1. Clone & Configure Environment Files
```bash
git clone https://github.com/emmadivashishta-cpu/autosla-agent.git
cd autosla-agent
```

Copy the environment templates and fill in your credentials (never commit `.env` files):

```bash
# Backend (.env)
cp backend/.env.example backend/.env

# Frontend (.env)
cp frontend/.env.example frontend/.env
```

- **`backend/.env`:** Set `MONGODB_URI`, `GEMINI_API_KEY`, `JWT_SECRET` (at least 16 chars; required in production), `CORS_ORIGIN=http://localhost:5173`, `PORT=5000`.
- **`frontend/.env`:** Set `VITE_API_URL=http://localhost:5000/api`.

### 2. Install Dependencies & Start Locally
Open two terminals:

**Terminal 1 — Backend (`http://localhost:5000`):**
```bash
cd backend
npm install
npm run dev
```

**Terminal 2 — Frontend (`http://localhost:5173`):**
```bash
cd frontend
npm install
npm run dev
```

### 3. Tests, Linting & Production Build
```bash
# Backend unit tests (13 tests) & ESLint
cd backend
npm test
npm run lint

# Frontend ESLint & Vite production build
cd ../frontend
npm run lint
npm run build
```

---

## Demo & End-to-End Walkthrough Guide

1. **Sign In:** Open the app (live or `http://localhost:5173/login`) and sign in with `emmadivashishta@gmail.com` / `Vashi@AutoSLA2026`.
2. **Load Sample Workspace Data:** Click **Load Sample Data** next to **Add Account** to upsert the 3 Indian B2B SaaS accounts and telemetry logs:
   - **`ACC-101` — BharatMart Retail Pvt. Ltd.** (`STANDARD`, `₹15,000`/mo, `99.9%` SLA, `0` recent claims) — unsettled `65 min` `API-Gateway` outage (`ap-south-1`).
   - **`ACC-202` — FinVault Payments India Ltd.** (`ENTERPRISE`, `₹2,00,000`/mo, `99.95%` SLA, `1` recent claim) — unsettled `140 min` `Settlement-Engine` outage (`ap-south-1`).
   - **`ACC-303` — Veloce Logistics Tech** (`PRO`, `₹45,000`/mo, `99.9%` SLA, `2` recent claims) — `0 min` logged downtime on `Dispatch-API`.
3. **Test Autonomous Approval + Credit Ledger (`ACC-101`):**
   - Select **`ACC-101`**, keep **`ACCOUNT_CREDIT`**, and submit: *"API-Gateway experienced 65 minutes of downtime today in ap-south-1. Requesting SLA credit."*
   - **Expected:** Clears all 7 risk gates -> **`AUTO_APPROVED`** (`₹1,500.00` = `10%` of `₹15,000`), creates an immutable **`LDG-YYYY-XXXXXX`** ledger entry, marks telemetry settled, and enables the **Indian B2B GST Credit Note** (`SAC 998314`) preview/download/print.
4. **Test Idempotent Duplicate Prevention ("Double-Dip" Block):**
   - Submit a second SLA claim on **`ACC-101`** for `API-Gateway` without logging any new outage.
   - **Expected:** Escalates to **`PENDING_APPROVAL`** with `calculatedCredit = ₹0.00` and displays the **`Duplicate Claim Blocked`** callout referencing the first `TKT-...` workflow.
5. **Test Human-in-the-Loop Escalation & Partial Manager Override (`ACC-202`):**
   - Select **`ACC-202`**, submit a claim for `Settlement-Engine` outage.
   - **Expected:** Escalates to **`PENDING_APPROVAL`** (`₹50,000.00` exceeds `₹10,000` cap + `ENTERPRISE` tier).
   - Open the **Agent Trace Drawer**, adjust **Approved Credit Amount (INR)** to `10000`, enter an override reason (e.g., `Partial goodwill settlement`), and click **Approve & Execute Credit** -> transitions to **`APPROVED_BY_HUMAN`** with `Manager Override`, updated KPI totals, ledger receipt, and `₹10,000.00` GST Credit Note.
6. **Test Zero-Telemetry Dispute (`ACC-303`) & Reset:**
   - Submit a claim on **`ACC-303`** for `Dispatch-API` -> escalates with Telemetry Mismatch + Repeat Claimant -> click **Reject Claim**.
   - Admins can call `POST /api/seed/reset` anytime to clear workflows/ledger records and reset `settled: false` across sample telemetry logs.
