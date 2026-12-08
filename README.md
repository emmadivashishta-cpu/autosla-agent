# AutoSLA — Autonomous Support Refund & SLA Breach Resolution Agent (INR)

**AutoSLA** (AI Agents Hackathon — Theme 6: Workflow & Business Automation Agents) is a zero-cost, full-stack autonomous resolution agent tailored for the Indian B2B SaaS market (**INR / ₹ billing**). It triages support refund and SLA breach claims, verifies platform telemetry in MongoDB, calculates deterministic 99.9% SLA credits in Indian Rupees, enforces 6 deterministic risk guardrails, and gates high-risk payouts behind a Manager/Admin Human Approval Queue.

---

## Architecture Diagram

```mermaid
flowchart TD
    U["User (Employee / Manager / Admin)"] -->|JWT Bearer Auth| FE["Frontend: React + Vite + Tailwind CSS"]
    FE -->|POST /api/workflows| BE["Backend: Express + Zod + JWT RBAC"]

    subgraph Pipeline["6-Step Autonomous Agent Pipeline"]
        direction TB
        S1["Step 1 (PLAN): Gemini Structured JSON\n(gemini-3.1-flash-lite -> gemini-3.5-flash-lite -> 429 Fallback)"]
        S2["Step 2 (TOOL_CALL): queryTelemetryAndAccount\n(Broadened All-Services Fallback if UNKNOWN/No Match)"]
        S3["Step 3 (TOOL_CALL): calculateSlaCredit\n(43,200m/mo, 99.9% = 43.2m allowed, 10% <120m, 25% >=120m, INR)"]
        S4["Step 4 (OBSERVATION): Gemini Synthesis & Reply\n(Structured JSON reasoningSummary & draftedCustomerReply in ₹)"]
        S5["Step 5 (POLICY_CHECK): Deterministic 6-Rule Risk Gate (₹10,000 Cap)"]
        S1 --> S2 --> S3 --> S4 --> S5
    end

    BE --> Pipeline
    S2 <-->|Mongoose| DB[("MongoDB Atlas M0\nUser, Account, TelemetryLog, TicketWorkflow")]

    S5 -->|"All 6 Rules Pass"| Auto["Step 6 (TOOL_CALL): applyBillingCredit\nStatus: AUTO_APPROVED"]
    S5 -->|"Any Rule Triggers"| Gate["Step 6 (HUMAN_GATE): Pause Execution\nStatus: PENDING_APPROVAL"]
    Gate -->|"POST /api/workflows/:id/decision\n(requireRole: manager | admin)"| Decision{"Human Review"}
    Decision -->|Approve| Apply["applyBillingCredit -> APPROVED_BY_HUMAN"]
    Decision -->|Reject| Rej["Status: REJECTED (₹0.00)"]
```

---

## Tech Stack (100% Free Tier)
- **Frontend (`/frontend`):** React 19, Vite, Tailwind CSS v4, React Router, Axios, Lucide React (`en-IN` INR currency formatting).
- **Backend (`/backend`):** Node.js, Express.js, Mongoose, `jsonwebtoken`, `bcryptjs`, `zod`, `@google/genai`, Helmet, CORS.
- **Database:** MongoDB Atlas M0 Free Tier (`MONGODB_URI`).
- **AI:** Google Gemini Free Tier (`GEMINI_API_KEY` strictly in `backend/.env`), primary `gemini-3.1-flash-lite`, fallback `gemini-3.5-flash-lite`, and deterministic fallback on HTTP `429`.

---

## Environment Variable Templates

### `backend/.env.example`
```env
PORT=5000
NODE_ENV=development
CORS_ORIGIN=http://localhost:5173
MONGODB_URI=mongodb+srv://<username>:<password>@<cluster>.mongodb.net/autosla?retryWrites=true&w=majority
GEMINI_API_KEY=your_gemini_api_key_here
JWT_SECRET=replace_with_a_strong_random_secret_min_32_chars
JWT_EXPIRES_IN=8h
ALLOW_DEMO_AUTH=true
```

### `frontend/.env.example`
```env
VITE_API_URL=http://localhost:5000/api
```

---

## Pre-Seeded Demo Accounts & Scenarios (Indian Market — INR)

Auto-seeded on startup (if empty) and via `POST /api/seed` (Admin only):

- **Seeded Accounts** (verified via `POST /api/auth/login` with `bcryptjs` password hashes, or via the 1-click **Quick Role Switcher**):
  - `emmadivashishta@gmail.com` — Emmadi Vashishta (`admin`, password: `Vashi@AutoSLA2026`)
  - `manager@autosla.dev` — Rohan Deshmukh (`manager`, password: `Demo@AutoSLA2026`)
  - `employee@autosla.dev` — Ananya Sharma (`employee`, password: `Demo@AutoSLA2026`)
- **Demo Accounts & Telemetry (Autonomous Cap: `₹10,000`):**
  1. **`ACC-101`** (BharatMart Retail Pvt. Ltd., `STANDARD`, `₹15,000/mo`, `0` recent claims) + Verified `65 min` `API-Gateway` outage in `ap-south-1` (Mumbai) -> **`AUTO_APPROVED`** (`₹1,500` credit).
  2. **`ACC-202`** (FinSetu Capital Technologies, `ENTERPRISE`, `₹1,60,000/mo`, `0` recent claims) + Verified `140 min` `Auth-Service` outage in `ap-south-1` (Mumbai) -> **`PENDING_APPROVAL`** (`₹40,000` credit > `₹10,000` cap + `ENTERPRISE` tier).
  3. **`ACC-303`** (Vayu Commerce Solutions, `PRO`, `₹45,000/mo`, `2` recent claims) + `0 min` downtime in `ap-south-2` (Hyderabad) telemetry -> **`PENDING_APPROVAL`** (Telemetry mismatch + `BANK_REFUND` / NEFT reversal + repeat claimant).

---

## Run Locally

### 1. Backend
```bash
cd backend
npm install
cp .env.example .env
# Add your MongoDB Atlas M0 MONGODB_URI and Google AI Studio GEMINI_API_KEY
npm run dev
```

### 2. Frontend
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:5173` in your browser.

---

## Verification Commands

```bash
# Backend unit tests & ESLint
cd backend
npm test
npm run lint

# Frontend ESLint & production build
cd ../frontend
npm run lint
npm run build
```

---

## Free-Tier Deployment Guide (MongoDB Atlas + Render + Vercel)

1. **Database (MongoDB Atlas M0):**
   - Create a free M0 cluster on MongoDB Atlas, create a DB user, allow network access (`0.0.0.0/0` for Render), and copy the `mongodb+srv://...` connection string.
2. **Backend (Render Free Web Service):**
   - Connect your Git repo, set **Root Directory** to `backend`, **Build Command** to `npm install`, and **Start Command** to `npm start`.
   - Set environment variables: `MONGODB_URI`, `GEMINI_API_KEY`, `JWT_SECRET`, `CORS_ORIGIN=https://<your-vercel-domain>.vercel.app`, `NODE_ENV=production`.
3. **Frontend (Vercel Hobby Free Tier):**
   - Connect your Git repo, set **Root Directory** to `frontend`, **Build Command** to `npm run build`, and **Output Directory** to `dist`.
   - Set environment variable: `VITE_API_URL=https://<your-render-service>.onrender.com/api`.
