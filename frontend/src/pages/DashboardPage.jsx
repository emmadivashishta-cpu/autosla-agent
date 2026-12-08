import { useState, useEffect, useCallback, useRef } from 'react';
import { Database, SlidersHorizontal, ClockAlert } from 'lucide-react';
import apiClient from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import Navbar from '../components/Navbar.jsx';
import KpiCards from '../components/KpiCards.jsx';
import TicketSimulator from '../components/TicketSimulator.jsx';
import WorkflowTable from '../components/WorkflowTable.jsx';
import AgentTraceDrawer from '../components/AgentTraceDrawer.jsx';
import CreditLedgerTable from '../components/CreditLedgerTable.jsx';
import AnalyticsAndTelemetryPanel from '../components/AnalyticsAndTelemetryPanel.jsx';
import TeamManagementModal from '../components/TeamManagementModal.jsx';

export default function DashboardPage() {
  const { user, canApprove, isAdmin } = useAuth();
  const isEmployee = user?.role === 'employee';
  const isManager = user?.role === 'manager';

  const [workflows, setWorkflows] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [telemetryLogs, setTelemetryLogs] = useState([]);
  const [analytics, setAnalytics] = useState(null);
  const [ledgerEntries, setLedgerEntries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [sampleBusy, setSampleBusy] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [emailSending, setEmailSending] = useState(false);

  const [statusFilter, setStatusFilter] = useState(() =>
    user?.role === 'manager' ? 'PENDING_APPROVAL' : 'ALL'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedWorkflow, setSelectedWorkflow] = useState(null);
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [showAdminSimulator, setShowAdminSimulator] = useState(false);
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  useEffect(() => {
    setStatusFilter(user?.role === 'manager' ? 'PENDING_APPROVAL' : 'ALL');
  }, [user?.role]);

  const showToast = useCallback((type, message) => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ type, message });
    toastTimerRef.current = setTimeout(() => setToast(null), 4500);
  }, []);

  useEffect(() => () => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
  }, []);

  const loadDashboard = useCallback(async () => {
    try {
      const requests = [
        apiClient.get('/workflows', {
          params: {
            status: statusFilter,
            search: searchQuery,
          },
        }),
        apiClient.get('/metrics'),
        apiClient.get('/accounts'),
      ];
      if (canApprove) {
        requests.push(apiClient.get('/ledger'));
      }

      const results = await Promise.allSettled(requests);

      const [wfSettled, metricsSettled, accountsSettled, ledgerSettled] = results;
      const errors = [];

      if (wfSettled.status === 'fulfilled') {
        setWorkflows(wfSettled.value.data.workflows || []);
      } else {
        errors.push(wfSettled.reason?.response?.data?.error || 'Failed to load workflows.');
      }

      if (metricsSettled.status === 'fulfilled') {
        setMetrics(metricsSettled.value.data.metrics || null);
        setAnalytics(metricsSettled.value.data.analytics || null);
      } else {
        errors.push(metricsSettled.reason?.response?.data?.error || 'Failed to load metrics.');
      }

      if (accountsSettled.status === 'fulfilled') {
        setAccounts(accountsSettled.value.data.accounts || []);
        setTelemetryLogs(accountsSettled.value.data.telemetryLogs || []);
      } else {
        errors.push(accountsSettled.reason?.response?.data?.error || 'Failed to load accounts.');
      }

      if (canApprove && ledgerSettled) {
        if (ledgerSettled.status === 'fulfilled') {
          setLedgerEntries(ledgerSettled.value.data.ledgerEntries || []);
        } else {
          errors.push(ledgerSettled.reason?.response?.data?.error || 'Failed to load credit ledger.');
        }
      } else {
        setLedgerEntries([]);
      }

      if (errors.length > 0) {
        showToast('error', errors[0]);
      }
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchQuery, canApprove, showToast]);

  useEffect(() => {
    loadDashboard();
  }, [loadDashboard]);

  async function handleSimulateTicket(payload) {
    setSubmitting(true);
    try {
      const res = await apiClient.post('/workflows', payload);
      const created = res.data.workflow;
      setSelectedWorkflow(created);
      showToast('success', `${created.ticketId} processed -> ${created.status}`);
      await loadDashboard();
      return true;
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Failed to execute workflow.');
      return false;
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCreateAccount(payload) {
    try {
      const res = await apiClient.post('/accounts', payload);
      showToast('success', `Account ${res.data.account.accountId} added.`);
      await loadDashboard();
      return res.data.account;
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Failed to create account.');
      return null;
    }
  }

  async function handleCreateTelemetry(payload) {
    try {
      const res = await apiClient.post('/telemetry', payload);
      showToast(
        'success',
        `Logged ${res.data.telemetryLog.downtimeMinutes}m incident for ${res.data.telemetryLog.service}.`
      );
      await loadDashboard();
      return res.data.telemetryLog;
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Failed to log telemetry incident.');
      return null;
    }
  }

  async function handleDecision(
    workflowId,
    decision,
    reviewNotes,
    editedCustomerReply,
    approvedCreditAmount,
    overrideReason
  ) {
    setActionLoading(true);
    try {
      const payload = {
        decision,
        reviewNotes,
        editedCustomerReply,
      };
      if (decision === 'approve' && approvedCreditAmount !== undefined && approvedCreditAmount !== null) {
        payload.approvedCreditAmount = approvedCreditAmount;
        payload.overrideReason = overrideReason || '';
      }
      const res = await apiClient.post(`/workflows/${workflowId}/decision`, payload);
      const updated = res.data.workflow;
      setSelectedWorkflow(updated);
      showToast(
        'success',
        `${updated.ticketId} ${decision === 'approve' ? 'approved & credit applied' : 'rejected'}.`
      );
      await loadDashboard();
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Decision request failed.');
    } finally {
      setActionLoading(false);
    }
  }

  async function handleLoadSampleData() {
    setSampleBusy(true);
    try {
      const res = await apiClient.post('/seed/sample-data');
      const count = res.data?.result?.accountsUpserted ?? 3;
      showToast(
        'success',
        `Loaded ${count} sample Indian B2B SaaS accounts and telemetry logs.`
      );
      await loadDashboard();
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Failed to load sample workspace data.');
    } finally {
      setSampleBusy(false);
    }
  }

  async function handleResendEmail(workflowId, recipient) {
    setEmailSending(true);
    try {
      const res = await apiClient.post(`/workflows/${workflowId}/resend-email`, {
        recipient: recipient || '',
      });
      const updated = res.data.workflow;
      setSelectedWorkflow(updated);
      setWorkflows((prev) => prev.map((w) => (w._id === updated._id ? updated : w)));
      const delivery = updated.emailDelivery;
      if (delivery?.status === 'SENT') {
        showToast('success', `Email dispatched to ${delivery.recipient} (${delivery.transport}).`);
      } else {
        showToast('error', delivery?.error || 'Email delivery failed.');
      }
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Failed to dispatch email.');
    } finally {
      setEmailSending(false);
    }
  }

  const showSimulatorForRole = isEmployee || (isAdmin && (showAdminSimulator || accounts.length === 0));

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Navbar onOpenTeam={() => setTeamModalOpen(true)} />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 space-y-6">
        {toast && (
          <div
            className={`rounded-lg px-4 py-2.5 text-xs font-medium border ${
              toast.type === 'error'
                ? 'bg-rose-500/15 border-rose-500/30 text-rose-200'
                : 'bg-emerald-500/15 border-emerald-500/30 text-emerald-200'
            }`}
          >
            {toast.message}
          </div>
        )}

        {isManager && (metrics?.pendingApprovalCount ?? 0) > 0 && (
          <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs text-amber-200">
              <ClockAlert className="w-4 h-4 text-amber-400 shrink-0" />
              <span>
                <strong>Needs Your Review:</strong> {metrics.pendingApprovalCount} escalated claim
                {metrics.pendingApprovalCount > 1 ? 's are' : ' is'} awaiting Manager sign-off and GST
                credit issuance.
              </span>
            </div>
            {statusFilter !== 'PENDING_APPROVAL' && (
              <button
                type="button"
                onClick={() => setStatusFilter('PENDING_APPROVAL')}
                className="px-3 py-1.5 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-100 border border-amber-400/40 text-xs font-semibold cursor-pointer self-start sm:self-auto"
              >
                Filter Pending Queue
              </button>
            )}
          </div>
        )}

        {isAdmin && (
          <div className="rounded-xl bg-slate-900/70 border border-slate-800 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-300">
              <strong className="text-white">Admin Control Bar:</strong> Full governance access plus
              quick demo tools for seeding Indian B2B accounts or toggling the intake simulator.
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={sampleBusy}
                onClick={handleLoadSampleData}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-emerald-500/40 bg-emerald-500/15 hover:bg-emerald-500/25 text-emerald-200 text-xs font-medium transition disabled:opacity-50 cursor-pointer"
              >
                <Database className="w-3.5 h-3.5 text-emerald-400" />
                {sampleBusy ? 'Loading Sample Data...' : 'Load Sample Data'}
              </button>
              <button
                type="button"
                onClick={() => setShowAdminSimulator((prev) => !prev)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-950 hover:bg-slate-800 text-slate-200 text-xs font-medium transition cursor-pointer"
              >
                <SlidersHorizontal className="w-3.5 h-3.5 text-indigo-400" />
                {showSimulatorForRole ? 'Hide Demo Claim Simulator' : 'Open Demo Claim Simulator'}
              </button>
            </div>
          </div>
        )}

        <KpiCards
          metrics={metrics}
          loading={loading}
          userRole={user?.role}
          telemetryCount={telemetryLogs.length}
        />

        {showSimulatorForRole && (
          <TicketSimulator
            accounts={accounts}
            isAdmin={isAdmin}
            onLoadSampleData={isAdmin ? handleLoadSampleData : undefined}
            sampleBusy={sampleBusy}
            onSimulate={handleSimulateTicket}
            onCreateAccount={handleCreateAccount}
            onCreateTelemetry={handleCreateTelemetry}
            submitting={submitting}
          />
        )}

        <WorkflowTable
          workflows={workflows}
          loading={loading}
          pendingCount={metrics?.pendingApprovalCount ?? 0}
          userRole={user?.role}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          selectedWorkflowId={selectedWorkflow?._id}
          onSelectWorkflow={setSelectedWorkflow}
        />

        {canApprove && (
          <>
            <CreditLedgerTable ledgerEntries={ledgerEntries} loading={loading} />

            <AnalyticsAndTelemetryPanel
              telemetryLogs={telemetryLogs}
              accounts={accounts}
              analytics={analytics}
              loading={loading}
            />
          </>
        )}
      </main>

      <AgentTraceDrawer
        workflow={selectedWorkflow}
        canApprove={canApprove}
        userRole={user?.role}
        onClose={() => setSelectedWorkflow(null)}
        onDecision={handleDecision}
        onResendEmail={canApprove ? handleResendEmail : undefined}
        actionLoading={actionLoading}
        emailSending={emailSending}
      />

      {isAdmin && (
        <TeamManagementModal
          open={teamModalOpen}
          currentUserId={user?.id}
          onClose={() => setTeamModalOpen(false)}
          onNotify={showToast}
        />
      )}
    </div>
  );
}
