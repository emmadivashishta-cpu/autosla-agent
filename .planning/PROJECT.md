# AutoSLA — Autonomous Support Refund & SLA Breach Resolution Agent

## What This Is

AutoSLA is an autonomous workflow and business automation agent (Hackathon Theme 6) that triages inbound customer SLA/refund support tickets, verifies real-time service telemetry against a deterministic 99.9% SLA math engine, enforces 6 financial/compliance guardrails, and either auto-issues billing credits or escalates high-risk claims to a Manager/Admin approval queue with full step-by-step agent tracing.

## Core Value

Zero-hallucination financial SLA credit automation: LLM intelligence is strictly confined to structured intent classification and empathetic reply drafting, while telemetry lookup, SLA math, and billing ledger mutations execute through deterministic, RBAC-protected tools.

## Mode

- **Origin:** greenfield
- **Design input:** none (clean SaaS Operations Console)
- **Code-quality baseline:** clean
- **Combination:** greenfield + free-tier-stack (MongoDB Atlas M0 + Gemini Free Tier)

## Requirements

### Active

- [ ] **REQ-01 (RBAC Auth):** JWT authentication with `employee`, `manager`, `admin` roles + 1-click Quick Demo Role Switcher on login & navbar.
- [ ] **REQ-02 (Gemini Structured Agent):** `@google/genai` `responseSchema` JSON classification, confidence scoring, and reply drafting (`gemini-3.1-flash-lite` primary → `gemini-3.5-flash-lite` fallback → deterministic HTTP 429/unavailable fallback).
- [ ] **REQ-03 (3 Deterministic Tools):** `queryTelemetryAndAccount` (with all-services fallback), `calculateSlaCredit` (99.9% = 43.2 min/month allowance), and `applyBillingCredit` (6-rule escalation gate).
- [ ] **REQ-04 (Auto-Seed):** Canonical demo accounts `ACC-101` (auto-approve), `ACC-202` (high-value escalation), and `ACC-303` (disputed no-outage escalation).
- [ ] **REQ-05 (Operations Dashboard):** KPI cards, New Ticket Simulator with 1-click presets, filterable workflow table, and interactive Step-by-Step Agent Trace Drawer with Manager Approve/Reject actions.
- [ ] **REQ-06 (Verification & Docs):** Clean ESLint + build + automated API/unit tests + `README.md` with Mermaid.js architecture diagram.

## Constraints

- **Budget:** 100% free services (MongoDB Atlas M0, Google Gemini free tier).
- **Security:** `GEMINI_API_KEY` and `JWT_SECRET` strictly in backend `.env`, validated with Zod, protected by JWT RBAC.

---
*Last updated: 2026-12-08 after GSD Core initialization*
