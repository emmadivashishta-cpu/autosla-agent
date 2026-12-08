import { useState, useEffect, useCallback } from 'react';
import apiClient from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import Navbar from '../components/Navbar.jsx';
import KpiCards from '../components/KpiCards.jsx';
import TicketSimulator from '../components/TicketSimulator.jsx';
import WorkflowTable from '../components/WorkflowTable.jsx';
import AgentTraceDrawer from '../components/AgentTraceDrawer.jsx';

export default function DashboardPage() {
  const { user, canApprove } = useAuth();

  const [workflows, setWorkflows] = useState([]);
  const [metrics, setMetrics] = useState(null);
  const [accounts, setAccounts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [actionLoading, setActionLoading] = useState(false);
  const [reseeding, setReseeding] = useState(false);

  const [statusFilter, setStatusFilter] = useState('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedWorkflow, setSelectedWorkflow] = useState(null);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((type, message) => {
    setToast({ type, message });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const loadDashboard = useCallback(async () => {
    try {
      const [wfRes, metricsRes, accountsRes] = await Promise.all([
        apiClient.get('/workflows', {
          params: {
            status: statusFilter,
            search: searchQuery,
          },
        }),
        apiClient.get('/metrics'),
        apiClient.get('/accounts'),
      ]);

      setWorkflows(wfRes.data.workflows || []);
      setMetrics(metricsRes.data.metrics || null);
      setAccounts(accountsRes.data.accounts || []);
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

  async function handleDecision(workflowId, decision, reviewNotes, editedCustomerReply) {
    setActionLoading(true);
    try {
      const res = await apiClient.post(`/workflows/${workflowId}/decision`, {
        decision,
        reviewNotes,
        editedCustomerReply,
      });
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

  async function handleReseed() {
    setReseeding(true);
    try {
      await apiClient.post('/seed');
      setSelectedWorkflow(null);
      showToast('success', 'Demo database reset cleanly (ACC-101, ACC-202, ACC-303).');
      await loadDashboard();
    } catch (err) {
      showToast('error', err.response?.data?.error || 'Database reseed failed.');
    } finally {
      setReseeding(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <Navbar
        onReseed={handleReseed}
        reseeding={reseeding}
        onRoleSwitch={(u) => showToast('success', `Authenticated as ${u.role.toUpperCase()} (${u.email})`)}
        onRoleError={(msg) => showToast('error', msg)}
      />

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

        <KpiCards metrics={metrics} loading={loading || reseeding} />

        <TicketSimulator
          accounts={accounts}
          onSimulate={handleSimulateTicket}
          submitting={submitting}
        />

        <WorkflowTable
          workflows={workflows}
          loading={loading || reseeding}
          pendingCount={metrics?.pendingApprovalCount ?? 0}
          statusFilter={statusFilter}
          onStatusFilterChange={setStatusFilter}
          searchQuery={searchQuery}
          onSearchQueryChange={setSearchQuery}
          selectedWorkflowId={selectedWorkflow?._id}
          onSelectWorkflow={setSelectedWorkflow}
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
    </div>
  );
}
