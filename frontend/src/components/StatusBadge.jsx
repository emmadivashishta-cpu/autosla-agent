const STATUS_STYLES = {
  AUTO_APPROVED: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
  APPROVED_BY_HUMAN: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
  PENDING_APPROVAL: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  REJECTED: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
  PLANNING: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  EXECUTING: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
};

const STATUS_LABELS = {
  AUTO_APPROVED: 'Auto-Approved',
  APPROVED_BY_HUMAN: 'Approved by Human',
  PENDING_APPROVAL: 'Pending Approval',
  REJECTED: 'Rejected',
  PLANNING: 'Planning',
  EXECUTING: 'Executing',
};

const TIER_STYLES = {
  ENTERPRISE: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  PRO: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  STANDARD: 'bg-slate-700/60 text-slate-300 border-slate-600',
};

const SENTIMENT_STYLES = {
  CALM: 'bg-slate-800 text-slate-300 border-slate-700',
  FRUSTRATED: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
  CHURN_LEGAL_THREAT: 'bg-rose-500/15 text-rose-300 border-rose-500/30',
};

const PHASE_STYLES = {
  PLAN: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
  TOOL_CALL: 'bg-indigo-500/15 text-indigo-300 border-indigo-500/30',
  OBSERVATION: 'bg-teal-500/15 text-teal-300 border-teal-500/30',
  POLICY_CHECK: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
  HUMAN_GATE: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
};

export function StatusBadge({ status, employeeView = false }) {
  const label =
    employeeView && status === 'PENDING_APPROVAL'
      ? 'Escalated to Manager'
      : STATUS_LABELS[status] || status;

  return (
    <span
      className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium border ${
        STATUS_STYLES[status] || STATUS_STYLES.PLANNING
      }`}
    >
      {label}
    </span>
  );
}

export function TierBadge({ tier }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium border ${
        TIER_STYLES[tier] || TIER_STYLES.STANDARD
      }`}
    >
      {tier}
    </span>
  );
}

export function SentimentBadge({ sentiment }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium border ${
        SENTIMENT_STYLES[sentiment] || SENTIMENT_STYLES.CALM
      }`}
    >
      {sentiment}
    </span>
  );
}

export function PhaseBadge({ phase }) {
  return (
    <span
      className={`inline-flex items-center px-2 py-0.5 rounded font-mono text-[10px] font-semibold border ${
        PHASE_STYLES[phase] || PHASE_STYLES.PLAN
      }`}
    >
      {phase}
    </span>
  );
}
