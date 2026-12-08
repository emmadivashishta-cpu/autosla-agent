import { useState, useEffect, useCallback } from 'react';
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

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedWorkflow, setSelectedWorkflow] = useState(null);
  const [teamModalOpen, setTeamModalOpen] = useState(false);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const loadDashboard = useCallback(async () => {
    try {
      const [wfRes, metricsRes, accountsRes, ledgerRes] = await Promise.all([
        apiClient.get('/workflows', {
          params: {
            status: statusFilter,
            search: searchQuery,
          },
        }),
        apiClient.get('/metrics'),
        apiClient.get('/accounts'),
        apiClient.get('/ledger'),
      ]);

      setWorkflows(wfRes.data.workflows || []);
      setMetrics(metricsRes.data.metrics || null);
      setAnalytics(metricsRes.data.analytics || null);
      setAccounts(accountsRes.data.accounts || []);
      setTelemetryLogs(accountsRes.data.telemetryLogs || []);
      setLedgerEntries(ledgerRes.data.ledgerEntries || []);
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Failed to load dashboard data.');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, searchQuery, showToast]);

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
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Failed to execute workflow.');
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

        <KpiCards metrics={metrics} loading={loading} />

        <TicketSimulator
          accounts={accounts}
          isAdmin={isAdmin}
          onLoadSampleData={handleLoadSampleData}
          sampleBusy={sampleBusy}
          onSimulate={handleSimulateTicket}
          onCreateAccount={handleCreateAccount}
          onCreateTelemetry={handleCreateTelemetry}
          submitting={submitting}
        />

        <WorkflowTable
          workflows={workflows}
          loading={loading}
          pendingCount={metrics?.pendingApprovalCount ?? 0}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          selectedWorkflowId={selectedWorkflow?._id}
          onSelectWorkflow={setSelectedWorkflow}
        />

        <CreditLedgerTable ledgerEntries={ledgerEntries} loading={loading} />

        <AnalyticsAndTelemetryPanel
          telemetryLogs={telemetryLogs}
          analytics={analytics}
          loading={loading}
        />
      </main>

      <AgentTraceDrawer
        workflow={selectedWorkflow}
        canApprove={canApprove}
        userRole={user?.role}
        onClose={() => setSelectedWorkflow(null)}
        onDecision={handleDecision}
        actionLoading={actionLoading}
      />

      <TeamManagementModal
        open={teamModalOpen}
        currentUserId={user?.id}
        onClose={() => setTeamModalOpen(false)}
        onNotify={showToast}
      />
    </div>
  );
}
