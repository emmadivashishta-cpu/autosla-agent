import { useState, useEffect, useCallback } from 'react';
import { X, Users, Loader2, ShieldCheck } from 'lucide-react';
import apiClient from '../api/client.js';

export default function TeamManagementModal({ open, currentUserId, onClose, onNotify }) {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [updatingId, setUpdatingId] = useState('');

  const fetchUsers = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiClient.get('/admin/users');
      setUsers(res.data.users || []);
    } catch (err) {
      if (onNotify) onNotify('error', err.response?.data?.error || 'Failed to load team members.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    if (open) fetchUsers();
  }, [open, fetchUsers]);

  useEffect(() => {
    if (!open) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  async function handleRoleChange(userId, nextRole) {
    setUpdatingId(userId);
    try {
      const res = await apiClient.patch(`/admin/users/${userId}/role`, { role: nextRole });
      setUsers((prev) => prev.map((u) => (u.id === userId ? res.data.user : u)));
      if (onNotify) {
        onNotify('success', `Updated ${res.data.user.email} to ${res.data.user.role}.`);
      }
    } catch (err) {
      if (onNotify) {
        onNotify('error', err.response?.data?.error || 'Failed to update user role.');
      }
    } finally {
      setUpdatingId('');
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 backdrop-blur-xs p-4">
      <div className="w-full max-w-2xl rounded-2xl bg-slate-950 border border-slate-800 shadow-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-800 bg-slate-900/80 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="p-2 rounded-lg bg-purple-500/15 border border-purple-500/30 text-purple-300">
              <Users className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-semibold text-white">Team &amp; RBAC Role Management</h3>
              <p className="text-xs text-slate-400">
                Manage workspace access for registered employees, managers, and admins.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close team console"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto p-5">
          {loading ? (
            <div className="py-8 flex items-center justify-center gap-2 text-xs text-slate-400">
              <Loader2 className="w-4 h-4 animate-spin" />
              Loading workspace users...
            </div>
          ) : users.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">No users found.</div>
          ) : (
            <div className="divide-y divide-slate-800/80 rounded-xl border border-slate-800 bg-slate-900/50">
              {users.map((u) => {
                const isSelf = String(u.id) === String(currentUserId);
                const isBusy = updatingId === u.id;
                return (
                  <div
                    key={u.id}
                    className="px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-semibold text-white">{u.name}</span>
                        {isSelf && (
                          <span className="inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-300 border border-indigo-500/30">
                            <ShieldCheck className="w-3 h-3" />
                            You
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-400">{u.email}</div>
                    </div>

                    <div className="flex items-center gap-2">
                      {isBusy && <Loader2 className="w-3.5 h-3.5 text-indigo-400 animate-spin" />}
                      <select
                        value={u.role}
                        disabled={isBusy || isSelf}
                        onChange={(e) => handleRoleChange(u.id, e.target.value)}
                        className="rounded-lg bg-slate-950 border border-slate-700 px-2.5 py-1.5 text-xs text-white focus:outline-none focus:border-indigo-500 disabled:opacity-60"
                      >
                        <option value="employee">Employee</option>
                        <option value="manager">Manager</option>
                        <option value="admin">Admin</option>
                      </select>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
