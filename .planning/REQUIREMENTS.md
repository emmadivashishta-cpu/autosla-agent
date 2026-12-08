# Requirements: AutoSLA

## Authentication & RBAC
- `REQ-01.1`: User model with `employee`, `manager`, `admin` roles and `bcryptjs` password hashing.
- `REQ-01.2`: `POST /api/auth/login`, `POST /api/auth/demo-login`, `GET /api/auth/me` issuing/verifying `jsonwebtoken` JWTs.
- `REQ-01.3`: `requireAuth` and `requireRole` middleware enforcing manager/admin-only approval & rejection.

## AI Triage & Agent Tools
- `REQ-02.1`: Gemini `@google/genai` client with `responseSchema` structured JSON output.
- `REQ-02.2`: Fallback chain `gemini-3.1-flash-lite` -> `gemini-3.5-flash-lite` -> deterministic rule-based classifier on HTTP 429 or missing/failing API call.
- `REQ-03.1`: `queryTelemetryAndAccount` querying account + telemetry incidents, falling back to all services when `serviceName` is omitted.
- `REQ-03.2`: `calculateSlaCredit` using 30-day month (`43200` min), 99.9% SLA allowance (`43.2` min), tiered credit percentages (`10%`, `25%`, `50%`).
- `REQ-03.3`: `applyBillingCredit` gating behind manager/admin approval when any of the 6 escalation conditions hold (`credit > $100`, `Enterprise` tier, `bank_refund`, telemetry mismatch, `confidence < 0.85`, `2+ recent claims`).

## Seed & Simulator
- `REQ-04.1`: Auto-seed on startup when empty + `npm run seed` CLI + admin reseed endpoint for `ACC-101`, `ACC-202`, `ACC-303`.

## Frontend Operations Console
- `REQ-05.1`: Login page + Top Navbar with 1-click Quick Demo Role Switcher (`employee`, `manager`, `admin`).
- `REQ-05.2`: Live KPI summary cards.
- `REQ-05.3`: New Ticket Simulator with 1-click scenario presets (`ACC-101`, `ACC-202`, `ACC-303`).
- `REQ-05.4`: Filterable Workflow Table (status, tier, search).
- `REQ-05.5`: Interactive Step-by-Step Agent Trace Drawer with Manager Approve/Reject buttons.
