import { SERVER_IP } from '../config/endpoints';
import React, { useState, useEffect, useCallback } from 'react';
import {
  Sun, User, Lock, Save, Shield,
  Clock, Send, CheckCircle, LogOut
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

import { fetchWithAuth } from '../utils/api';
import { validatePasswordStrength } from '../utils/security';
import { AddLightModal } from '../components/AddLightModal';

function SectionCard({ title, icon, children }: { title: string; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="glass-panel rounded-xl border p-5 md:p-6 glowing-border">
      <div className="flex items-center gap-2 mb-5 text-primary">
        {icon}
        <h3 className="font-bold text-base">{title}</h3>
      </div>
      {children}
    </div>
  );
}

function ToggleRow({ label, sub, value, onChange }: { label: string; sub?: string; value: boolean; onChange: () => void }) {
  return (
    <div className="flex items-center justify-between py-3 border-b border-[var(--panel-border)] last:border-0">
      <div>
        <div className="text-sm font-medium">{label}</div>
        {sub && <div className="text-xs text-[var(--text-secondary)] mt-0.5">{sub}</div>}
      </div>
      <button
        onClick={onChange}
        className={`relative w-11 h-6 rounded-full transition-colors ${value ? 'bg-primary' : 'bg-slate-300 dark:bg-slate-600'}`}
      >
        <span className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${value ? 'translate-x-5' : ''}`} />
      </button>
    </div>
  );
}

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between items-center py-3 border-b border-[var(--panel-border)] last:border-0 text-sm">
      <span className="text-[var(--text-secondary)]">{label}</span>
      <span className="font-mono font-bold text-xs bg-black/5 dark:bg-white/5 px-2 py-1 rounded-lg border border-[var(--panel-border)]">{value}</span>
    </div>
  );
}

export function Settings() {
  const { isDarkMode, toggleTheme, username, name, email, role, logout } = useAppStore();
  const [notifications, setNotifications] = useState(true);

  const displayName = name || username || 'Admin';

  const formatRole = (r: string) => {
    if (!r) return 'User';
    const roleLower = r.toLowerCase().trim();
    if (roleLower === 'superadmin') return 'SuperAdmin';
    if (roleLower === 'installer') return 'Installer';
    if (roleLower === 'user') return 'User';
    return r.charAt(0).toUpperCase() + r.slice(1);
  };

  const getInitials = (str: string) => {
    if (!str) return 'AD';
    const parts = str.trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) {
      return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
    }
    return str.slice(0, 2).toUpperCase();
  };

  const [addLightOpen, setAddLightOpen] = useState(false);
  const [saved, setSaved] = useState(false);
  const handleSave = () => { setSaved(true); setTimeout(() => setSaved(false), 2000); };

  // Password change state
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [passwordStatus, setPasswordStatus] = useState<{type: 'error' | 'success', msg: string} | null>(null);
  const [isChangingPassword, setIsChangingPassword] = useState(false);

  // Profile update state
  const [newUsername, setNewUsername] = useState('');
  const [newEmail, setNewEmail] = useState(email || (username?.includes('@') ? username : ''));
  const [profileStatus, setProfileStatus] = useState<{type: 'error' | 'success', msg: string} | null>(null);
  const [isUpdatingProfile, setIsUpdatingProfile] = useState(false);

  // Active sessions state (Finding 013)
  const [sessions, setSessions] = useState<Array<{
    session_id: string;
    ip_address?: string | null;
    user_agent?: string | null;
    last_seen_at?: string;
    is_current?: boolean;
  }>>([]);

  const fetchSessions = useCallback(async () => {
    try {
      const res = await fetchWithAuth(`${SERVER_IP}/api/auth/sessions`);
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data.sessions)) {
          setSessions(data.sessions);
        }
      }
    } catch (_) {}
  }, []);

  useEffect(() => {
    fetchSessions();
  }, [fetchSessions]);

  React.useEffect(() => {
    if (email) {
      setNewEmail(email);
    }
  }, [email]);

  const handleRevokeSession = async (sessionId: string, isCurrent?: boolean) => {
    try {
      const res = await fetchWithAuth(`${SERVER_IP}/api/auth/sessions/${encodeURIComponent(sessionId)}`, {
        method: 'DELETE',
      });
      if (res.ok) {
        if (isCurrent) {
          logout();
        } else {
          fetchSessions();
        }
      }
    } catch (_) {}
  };

  const handleTerminateAllSessions = async () => {
    if (!window.confirm('Sign out of all active devices and sessions?')) return;
    try {
      const res = await fetchWithAuth(`${SERVER_IP}/api/auth/terminate-sessions`, { method: 'POST' });
      if (res.ok) {
        logout();
      }
    } catch (_) {}
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordStatus(null);

    if (!currentPassword || !newPassword || !confirmPassword) {
      setPasswordStatus({ type: 'error', msg: 'Please fill in all password fields' });
      return;
    }

    if (newPassword !== confirmPassword) {
      setPasswordStatus({ type: 'error', msg: 'New passwords do not match' });
      return;
    }

    // Strong password validation (Finding 012)
    const passCheck = validatePasswordStrength(newPassword);
    if (!passCheck.valid) {
      setPasswordStatus({
        type: 'error',
        msg: passCheck.message || 'New password does not meet complexity requirements.'
      });
      return;
    }

    if (currentPassword === newPassword) {
      setPasswordStatus({
        type: 'error',
        msg: 'New password cannot be the same as your current password.'
      });
      return;
    }

    setIsChangingPassword(true);
    try {
      const res = await fetchWithAuth(`${SERVER_IP}/api/users/me/change-password`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ currentPassword, newPassword })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to change password');

      if (data.access_token && data.refresh_token) {
        useAppStore.setState({ token: data.access_token, refreshToken: data.refresh_token });
      }

      setPasswordStatus({ type: 'success', msg: 'Password updated successfully! Prior sessions revoked.' });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      fetchSessions();
    } catch (err: any) {
      setPasswordStatus({ type: 'error', msg: err.message });
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleUpdateProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileStatus(null);

    if (!newUsername && !newEmail) {
      setProfileStatus({ type: 'error', msg: 'Please provide a username or email to update' });
      return;
    }

    setIsUpdatingProfile(true);
    try {
      const body: any = {};
      if (newUsername) body.username = newUsername;
      if (newEmail) body.email = newEmail;

      const res = await fetchWithAuth(`${SERVER_IP}/api/users/me`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to update profile');

      await useAppStore.getState().fetchCurrentUser();
      setProfileStatus({ type: 'success', msg: 'Profile updated successfully!' });
    } catch (err: any) {
      setProfileStatus({ type: 'error', msg: err.message });
    } finally {
      setIsUpdatingProfile(false);
    }
  };

  const [delayValue, setDelayValue] = useState<number | ''>(20);
  const [isBroadcasting, setIsBroadcasting] = useState(false);

  const handleBroadcastDelay = async () => {
    if (delayValue === '' || delayValue < 20) {
      alert("Minimum delay allowed is 20 seconds.");
      return;
    }

    if (!window.confirm(`Are you sure you want to broadcast a ${delayValue} second delay to ALL lights?`)) {
      return;
    }

    setIsBroadcasting(true);
    try {
      const res = await fetchWithAuth(`${SERVER_IP}/smartlight/set-delay`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ delaySeconds: delayValue })
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to broadcast delay');

      alert(data.message || 'Broadcast initiated successfully!');
    } catch (err: any) {
      alert(`Error broadcasting delay: ${err.message}`);
    } finally {
      setIsBroadcasting(false);
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h2 className="text-2xl font-bold">Settings</h2>
        <p className="text-sm text-[var(--text-secondary)] mt-0.5">Manage your account, devices, and platform preferences</p>
      </div>

      {/* ── Appearance ─────────────────────────────────────────────────────── */}
      <SectionCard title="Appearance" icon={<Sun className="w-5 h-5" />}>
        <ToggleRow
          label="Dark Mode"
          sub="Switch between dark and light interface themes"
          value={isDarkMode}
          onChange={toggleTheme}
        />

        <ToggleRow
          label="Alert Notifications"
          sub="Show alert badges in the topbar"
          value={notifications}
          onChange={() => setNotifications((v) => !v)}
        />
      </SectionCard>

      {/* ── Account ────────────────────────────────────────────────────────── */}
      <SectionCard title="Account" icon={<User className="w-5 h-5" />}>
        <div className="flex items-center gap-4 p-4 bg-black/5 dark:bg-white/5 rounded-xl border border-[var(--panel-border)] mb-4">
          <div className="w-12 h-12 rounded-full bg-primary/20 border-2 border-primary flex items-center justify-center font-bold text-primary text-lg">
            {getInitials(displayName)}
          </div>
          <div>
            <div className="font-bold">{displayName}</div>
            <div className="text-xs text-[var(--text-secondary)]">{email || (username?.includes('@') ? username : '')}</div>
          </div>
          <span className="ml-auto px-2 py-1 text-xs font-bold bg-primary/10 text-primary border border-primary/30 rounded-full flex items-center gap-1">
            <Shield className="w-3 h-3" /> {formatRole(role)}
          </span>
        </div>
        <div className="space-y-1 text-sm">
          <InfoRow label="Role"          value={formatRole(role)} />
          <InfoRow label="Access Level"  value={role === 'superadmin' ? 'Full Access' : role === 'installer' ? 'Installer Access' : 'User Access'} />
          <InfoRow label="Session"       value="Active" />
        </div>
        <div className="flex flex-wrap gap-3 mt-4">
          <button
            onClick={logout}
            className="px-4 py-2 rounded-xl border border-error/30 text-error bg-error/5 hover:bg-error/10 text-sm font-bold transition-colors flex items-center gap-2"
          >
            <Lock className="w-4 h-4" /> Sign Out
          </button>
          <button
            onClick={handleTerminateAllSessions}
            className="px-4 py-2 rounded-xl border border-warning/30 text-warning bg-warning/5 hover:bg-warning/10 text-sm font-bold transition-colors flex items-center gap-2"
          >
            <LogOut className="w-4 h-4" /> Sign Out All Devices
          </button>
        </div>

        {sessions.length > 0 && (
          <div className="mt-6 pt-6 border-t border-[var(--panel-border)]">
            <h4 className="text-sm font-bold mb-3">Active Sessions ({sessions.length})</h4>
            <div className="space-y-2">
              {sessions.map((s) => (
                <div key={s.session_id} className="flex items-center justify-between gap-3 p-3 rounded-xl bg-black/5 dark:bg-white/5 border border-[var(--panel-border)] text-xs">
                  <div className="min-w-0">
                    <div className="font-semibold truncate">
                      {s.is_current ? 'Current Session' : 'Remote Session'} {s.ip_address ? `(${s.ip_address})` : ''}
                    </div>
                    <div className="text-[var(--text-secondary)] truncate">
                      {s.user_agent || 'Client Device'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRevokeSession(s.session_id, s.is_current)}
                    className="px-3 py-1 rounded-lg border border-error/30 text-error hover:bg-error/10 font-bold shrink-0"
                  >
                    Revoke
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <div className="mt-8 pt-6 border-t border-[var(--panel-border)]">
          <h4 className="text-sm font-bold mb-4">Update Profile details</h4>
          <form onSubmit={handleUpdateProfile} className="space-y-4 max-w-sm">
            <div>
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1 uppercase tracking-wider">
                New Username
              </label>
              <input
                type="text"
                value={newUsername}
                onChange={(e) => setNewUsername(e.target.value)}
                placeholder="Leave blank to keep current"
                className="w-full bg-black/5 dark:bg-white/5 border border-[var(--panel-border)] rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-primary transition-colors"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1 uppercase tracking-wider">
                New Email
              </label>
              <input
                type="email"
                value={newEmail}
                onChange={(e) => setNewEmail(e.target.value)}
                placeholder="Leave blank to keep current"
                className="w-full bg-black/5 dark:bg-white/5 border border-[var(--panel-border)] rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-primary transition-colors"
              />
            </div>

            {profileStatus && (
              <div className={`text-sm p-3 rounded-lg ${profileStatus.type === 'error' ? 'bg-error/10 text-error' : 'bg-green-500/10 text-green-500'}`}>
                {profileStatus.msg}
              </div>
            )}

            <button
              type="submit"
              disabled={isUpdatingProfile}
              className="px-4 py-2 rounded-xl bg-primary text-white font-bold text-sm hover:brightness-110 transition-all flex items-center gap-2 disabled:opacity-50"
            >
              {isUpdatingProfile ? 'Updating...' : 'Save Profile'}
            </button>
          </form>
        </div>
      </SectionCard>

      {/* ── Security ────────────────────────────────────────────────────────── */}
      <SectionCard title="Security" icon={<Lock className="w-5 h-5" />}>
        <form onSubmit={handleChangePassword} autoComplete="off" className="space-y-4 max-w-sm">
          <div>
            <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1 uppercase tracking-wider">
              Current Password
            </label>
            <input
              type="password"
              autoComplete="current-password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Enter Current Password"
              className="w-full bg-black/5 dark:bg-white/5 border border-[var(--panel-border)] rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-primary transition-colors"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1 uppercase tracking-wider">
              New Password
            </label>
            <input
              type="password"
              autoComplete="new-password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter New Password (min 12 chars)"
              className="w-full bg-black/5 dark:bg-white/5 border border-[var(--panel-border)] rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-primary transition-colors"
            />
            <p className="text-[10px] text-[var(--text-secondary)] mt-1">
              Min 12 characters with uppercase, lowercase, number &amp; special character.
            </p>
          </div>
          <div>
            <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1 uppercase tracking-wider">
              Confirm New Password
            </label>
            <input
              type="password"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Confirm New Password"
              className="w-full bg-black/5 dark:bg-white/5 border border-[var(--panel-border)] rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-primary transition-colors"
            />
          </div>

          {passwordStatus && (
            <div className={`text-sm p-3 rounded-lg ${passwordStatus.type === 'error' ? 'bg-error/10 text-error' : 'bg-green-500/10 text-green-500'}`}>
              {passwordStatus.msg}
            </div>
          )}

          <button
            type="submit"
            disabled={isChangingPassword}
            className="px-4 py-2 rounded-xl bg-primary text-white font-bold text-sm hover:brightness-110 transition-all flex items-center gap-2 disabled:opacity-50"
          >
            {isChangingPassword ? 'Updating...' : 'Update Password'}
          </button>
        </form>
      </SectionCard>

      {/* ── Global Controls ────────────────────────────────────────────────── */}
      <SectionCard title="Global Light Settings" icon={<Clock className="w-5 h-5" />}>
        <div className="flex flex-col gap-4">
          <div className="text-sm text-[var(--text-secondary)]">
            Set a transmission delay parameter for all lights in the network.
          </div>
          <div className="flex items-center gap-3">
            <div className="flex-1">
              <label className="block text-xs font-bold text-[var(--text-secondary)] mb-1 uppercase tracking-wider">
                Delay (Seconds)
              </label>
              <input
                type="number"
                min={20}
                value={delayValue}
                onChange={(e) => setDelayValue(e.target.value === '' ? '' : Number(e.target.value))}
                className="w-full bg-black/5 dark:bg-white/5 border border-[var(--panel-border)] rounded-xl px-4 py-2 text-sm focus:outline-none focus:border-primary transition-colors font-mono"
              />
              <p className="text-[10px] text-[var(--text-secondary)] mt-1">Minimum value: 20s (Converted to {Number(delayValue) * 10} for transmission)</p>
            </div>
            <div className="pt-5">
              <button
                onClick={handleBroadcastDelay}
                disabled={isBroadcasting || delayValue === '' || delayValue < 20}
                className="px-6 py-2.5 rounded-xl bg-primary text-white font-bold text-sm hover:brightness-110 transition-all flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isBroadcasting ? (
                  <><div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Broadcasting...</>
                ) : (
                  <><Send className="w-4 h-4" /> Broadcast to All</>
                )}
              </button>
            </div>
          </div>
        </div>
      </SectionCard>

      {/* ── Save bar ───────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between p-4 glass-panel rounded-xl border glowing-border">
        <p className="text-sm text-[var(--text-secondary)]">
          Theme and device preferences are saved automatically.
        </p>
        <button
          onClick={handleSave}
          className="px-5 py-2 rounded-xl bg-primary text-white font-bold text-sm hover:brightness-110 transition-all flex items-center gap-2 shadow-[0_0_16px_rgba(0,229,255,0.2)]"
        >
          {saved
            ? <><CheckCircle className="w-4 h-4" /> Saved!</>
            : <><Save className="w-4 h-4" /> Save Changes</>}
        </button>
      </div>

      <AddLightModal isOpen={addLightOpen} onClose={() => setAddLightOpen(false)} />
    </div>
  );
}
