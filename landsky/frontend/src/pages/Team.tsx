import { SERVER_IP } from '../config/endpoints';
import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { useAppStore } from '../store/useAppStore';
import { fetchWithAuth } from '../utils/api';
import {
  UserCheck,
  UserX,
  User,
  ShieldAlert,
  Mail,
  MapPin,
  PlusCircle,
  ChevronRight,
  ChevronDown,
  Search,
  Check,
} from 'lucide-react';
import { motion } from 'framer-motion';
import { TeamDetail, type TeamMember } from './TeamDetail';
import { AllottedZoneCard, getZoneCoordinates, type ZoneAllotment } from '../components/AllottedZoneCard';
import { CityMap } from '../components/CityMap';

interface PendingAccount {
  id: number;
  email: string;
  username: string;
  first_name: string;
  last_name: string;
  role: string;
  parent_email: string | null;
  created_at: string;
}

interface SelectOption {
  value: string;
  label: string;
  sub?: string;
  badge?: string;
}

interface SearchableSelectProps {
  label: string;
  placeholder: string;
  searchPlaceholder: string;
  value: string;
  options: SelectOption[];
  disabled?: boolean;
  onChange: (value: string) => void;
}

function SearchableSelect({
  label,
  placeholder,
  searchPlaceholder,
  value,
  options,
  disabled = false,
  onChange,
}: SearchableSelectProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectedOption = options.find((o) => o.value === value) || null;
  const q = search.trim().toLowerCase();
  const filteredOptions = useMemo(() => {
    if (!q) return options;
    return options.filter(
      (o) =>
        o.label.toLowerCase().includes(q) ||
        (o.sub && o.sub.toLowerCase().includes(q)) ||
        (o.badge && o.badge.toLowerCase().includes(q))
    );
  }, [options, q]);

  const handleToggle = () => {
    if (disabled) return;
    setSearch('');
    setOpen((v) => !v);
  };

  return (
    <div ref={containerRef} className="relative">
      <label className="block text-[11px] font-bold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
        {label}
      </label>
      <button
        type="button"
        disabled={disabled}
        onClick={handleToggle}
        className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-black/5 dark:bg-white/5 border border-[var(--panel-border)] focus:border-primary focus:outline-none text-sm text-left text-[var(--text-primary)] disabled:opacity-60 disabled:cursor-not-allowed"
      >
        <span className={`truncate ${selectedOption ? 'font-medium text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}>
          {selectedOption
            ? selectedOption.badge
              ? `${selectedOption.label} (${selectedOption.badge})`
              : selectedOption.label
            : placeholder}
        </span>
        <ChevronDown className={`w-4 h-4 shrink-0 text-[var(--text-secondary)] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute left-0 right-0 mt-1.5 z-50 rounded-xl bg-[var(--bg-color)] border border-[var(--panel-border)] shadow-xl overflow-hidden">
          <div className="flex items-center gap-2 px-3 py-2 border-b border-[var(--panel-border)]">
            <Search className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={searchPlaceholder}
              autoFocus
              className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder-[var(--text-secondary)] focus:outline-none"
            />
          </div>

          <ul className="max-h-56 overflow-y-auto divide-y divide-[var(--panel-border)]">
            {filteredOptions.length === 0 ? (
              <li className="px-3 py-3 text-xs text-[var(--text-secondary)] text-center">
                No matches found
              </li>
            ) : (
              filteredOptions.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <li key={opt.value}>
                    <button
                      type="button"
                      onClick={() => {
                        onChange(opt.value);
                        setOpen(false);
                        setSearch('');
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left text-sm hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className={`truncate ${isSelected ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-[var(--text-primary)]'}`}>
                          {opt.label}
                        </div>
                        {opt.sub && (
                          <div className="text-xs text-[var(--text-secondary)] truncate">{opt.sub}</div>
                        )}
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {opt.badge && (
                          <span className="text-[10px] font-bold uppercase text-[var(--text-secondary)]">
                            {opt.badge}
                          </span>
                        )}
                        {isSelected && <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
                      </div>
                    </button>
                  </li>
                );
              })
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

export function Team() {
  const token = useAppStore((s) => s.token);
  const role = useAppStore((s) => s.role);
  const districts = useAppStore((s) => s.districts);
  const nagarpalikas = useAppStore((s) => s.nagarpalikas);
  const wards = useAppStore((s) => s.wards);

  const roleLower = String(role || '').toLowerCase().trim();
  const isSuperAdmin = roleLower === 'superadmin';
  const isUser = roleLower === 'user';
  const isInstaller = roleLower === 'installer';
  const canAllot = isSuperAdmin || isUser;

  const [pending, setPending] = useState<PendingAccount[]>([]);
  const [users, setUsers] = useState<TeamMember[]>([]);
  const [zones, setZones] = useState<ZoneAllotment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  // Zone allotment form states
  const [selectedMemberId, setSelectedMemberId] = useState<string>('');
  const [selectedDistrictId, setSelectedDistrictId] = useState<string>('');
  const [selectedNagarpalikaId, setSelectedNagarpalikaId] = useState<string>('');
  const [selectedWardId, setSelectedWardId] = useState<string>('');
  const [allotting, setAllotting] = useState(false);
  const [zoneFeedback, setZoneFeedback] = useState<{ type: 'error' | 'success'; msg: string } | null>(null);

  // Selected member for TeamDetail view
  const [selectedMember, setSelectedMember] = useState<TeamMember | null>(null);
  const [mapFocus, setMapFocus] = useState<{ lat: number; lng: number; zoom: number; label: string } | null>(null);

  useEffect(() => {
    const handlePopState = (event: PopStateEvent) => {
      const memberId = event.state?.memberId;
      if (memberId) {
        const found = users.find((u) => u.id === memberId) || null;
        setSelectedMember(found);
      } else {
        setSelectedMember(null);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [users]);

  const handleOpenMember = (member: TeamMember) => {
    window.history.pushState({ page: 'team', memberId: member.id }, '', '/team');
    setSelectedMember(member);
  };

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      setError('');

      const requests: Promise<void>[] = [];

      if (!isInstaller) {
        requests.push(
          fetchWithAuth(`${SERVER_IP}/api/users/pending`).then(async (res) => {
            if (res.ok) {
              setPending(await res.json());
            }
          })
        );
        requests.push(
          fetchWithAuth(`${SERVER_IP}/api/users`).then(async (res) => {
            if (res.ok) {
              setUsers(await res.json());
            }
          })
        );
      } else {
        requests.push(
          fetchWithAuth(`${SERVER_IP}/api/zones`).then(async (res) => {
            if (res.ok) {
              const data = await res.json();
              setZones(Array.isArray(data) ? data : []);
            }
          })
        );
      }

      await Promise.all(requests);
    } catch (err: any) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, [isInstaller]);

  useEffect(() => {
    if (token) fetchData();
  }, [token, fetchData]);

  const allottableMembers = useMemo(() => {
    if (isSuperAdmin) {
      return users.filter((u) => {
        const r = String(u.role || '').toLowerCase();
        return r === 'user' || r === 'installer';
      });
    }
    if (isUser) {
      return users.filter((u) => String(u.role || '').toLowerCase() === 'installer');
    }
    return [];
  }, [users, isSuperAdmin, isUser]);

  const filteredNagarpalikas = useMemo(
    () => (selectedDistrictId ? nagarpalikas.filter((n) => n.districtId === selectedDistrictId) : []),
    [nagarpalikas, selectedDistrictId]
  );

  const filteredWards = useMemo(
    () => (selectedNagarpalikaId ? wards.filter((w) => w.nagarpalikaId === selectedNagarpalikaId) : []),
    [wards, selectedNagarpalikaId]
  );

  const memberOptions = useMemo<SelectOption[]>(
    () =>
      allottableMembers.map((m) => ({
        value: String(m.id),
        label: [m.first_name, m.last_name].filter(Boolean).join(' ').trim() || m.username || m.email,
        sub: m.email,
        badge: String(m.role || '').toUpperCase(),
      })),
    [allottableMembers]
  );

  const districtOptions = useMemo<SelectOption[]>(
    () => districts.map((d) => ({ value: d.id, label: d.name })),
    [districts]
  );

  const nagarpalikaOptions = useMemo<SelectOption[]>(
    () => filteredNagarpalikas.map((n) => ({ value: n.id, label: n.name })),
    [filteredNagarpalikas]
  );

  const wardOptions = useMemo<SelectOption[]>(
    () => filteredWards.map((w) => ({ value: w.id, label: w.name })),
    [filteredWards]
  );

  const handleApprove = async (id: number) => {
    try {
      const res = await fetchWithAuth(`${SERVER_IP}/api/users/approve/${id}`, {
        method: 'POST',
      });
      if (!res.ok) throw new Error('Approval failed');
      fetchData();
    } catch (err) {
      console.error(err);
      alert('Failed to approve');
    }
  };

  const handleReject = async (id: number) => {
    if (!confirm('Are you sure you want to reject this request?')) return;
    try {
      const res = await fetchWithAuth(`${SERVER_IP}/api/users/reject/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Rejection failed');
      fetchData();
    } catch (err) {
      console.error(err);
      alert('Failed to reject');
    }
  };

  const handleDeleteUser = async (id: number) => {
    if (!confirm('Are you sure you want to completely remove this active team member? This action cannot be undone.')) return;
    try {
      const res = await fetchWithAuth(`${SERVER_IP}/api/users/${id}`, {
        method: 'DELETE',
      });
      if (!res.ok) throw new Error('Removal failed');
      fetchData();
    } catch (err) {
      console.error(err);
      alert('Failed to remove team member');
    }
  };

  const handleDistrictChange = (districtId: string) => {
    setSelectedDistrictId(districtId);
    setSelectedNagarpalikaId('');
    setSelectedWardId('');
  };

  const handleNagarpalikaChange = (nagarpalikaId: string) => {
    setSelectedNagarpalikaId(nagarpalikaId);
    setSelectedWardId('');
  };

  const handleAllotZone = async (e: React.FormEvent) => {
    e.preventDefault();
    setZoneFeedback(null);

    if (!selectedMemberId) {
      setZoneFeedback({
        type: 'error',
        msg: isSuperAdmin ? 'Please select a User or Installer.' : 'Please select an Installer.',
      });
      return;
    }

    const districtObj = districts.find((d) => d.id === selectedDistrictId);
    if (!districtObj) {
      setZoneFeedback({
        type: 'error',
        msg: 'Please select a District.',
      });
      return;
    }

    const nagarpalikaObj = filteredNagarpalikas.find((n) => n.id === selectedNagarpalikaId);
    const wardObj = filteredWards.find((w) => w.id === selectedWardId);

    setAllotting(true);
    try {
      const res = await fetchWithAuth(`${SERVER_IP}/api/zones`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          user_id: Number(selectedMemberId),
          district: districtObj.name,
          nagarpalika: nagarpalikaObj ? nagarpalikaObj.name : null,
          ward: wardObj ? wardObj.name : null,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to allot zone');
      }
      setSelectedDistrictId('');
      setSelectedNagarpalikaId('');
      setSelectedWardId('');
      setZoneFeedback({ type: 'success', msg: 'Zone allotted successfully.' });
    } catch (err: any) {
      setZoneFeedback({ type: 'error', msg: err.message || 'Failed to allot zone' });
    } finally {
      setAllotting(false);
    }
  };

  if (selectedMember) {
    return (
      <TeamDetail
        member={selectedMember}
        onZonesChanged={fetchData}
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-3xl font-bold">Team Management</h1>
          <p className="text-[var(--text-secondary)] mt-1">Manage users, installers, and pending approvals.</p>
        </div>
      </div>

      {/* 1. Pending Approvals */}
      <div className="glass-panel rounded-3xl border border-[var(--panel-border)] p-6">
        <div className="flex items-center gap-3 text-warning mb-6">
          <div className="rounded-2xl bg-warning/10 p-3"><ShieldAlert className="w-5 h-5" /></div>
          <div>
            <div className="text-xl font-bold">Pending Approvals</div>
            <div className="text-xs text-[var(--text-secondary)]">Review access requests for your organization.</div>
          </div>
        </div>

        {loading ? (
          <div className="py-8 text-center text-[var(--text-secondary)] animate-pulse">Loading requests...</div>
        ) : error ? (
          <div className="py-8 text-center text-error">{error}</div>
        ) : pending.length === 0 ? (
          <div className="py-12 text-center text-[var(--text-secondary)]">
            <User className="w-12 h-12 mx-auto mb-3 opacity-20" />
            <p>No pending account requests at the moment.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {pending.map((req) => (
              <motion.div
                key={req.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex flex-col md:flex-row md:items-center justify-between p-4 rounded-2xl bg-black/5 dark:bg-white/5 border border-[var(--panel-border)] gap-4"
              >
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-bold text-[var(--text-primary)]">
                      {req.first_name} {req.last_name}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-primary/20 text-primary text-[10px] uppercase font-bold tracking-wider">
                      {req.role}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-[var(--text-secondary)]">
                    <div className="flex items-center gap-1"><Mail className="w-3 h-3" /> {req.email}</div>
                    <div>Requested: {new Date(req.created_at).toLocaleDateString()}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleReject(req.id)}
                    className="flex items-center gap-1 px-4 py-2 rounded-xl bg-error/10 text-error hover:bg-error/20 transition-colors text-sm font-bold"
                  >
                    <UserX className="w-4 h-4" /> Reject
                  </button>
                  <button
                    onClick={() => handleApprove(req.id)}
                    className="flex items-center gap-1 px-4 py-2 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/20 transition-colors text-sm font-bold"
                  >
                    <UserCheck className="w-4 h-4" /> Approve
                  </button>
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>

      {/* 2. Zone Allotment System (between Pending Approvals and Active Team Members) */}
      <div className="glass-panel rounded-3xl border border-[var(--panel-border)] p-6">
        <div className="flex items-center gap-3 text-emerald-600 dark:text-emerald-400 mb-6">
          <div className="rounded-2xl bg-emerald-500/10 p-3"><MapPin className="w-5 h-5" /></div>
          <div>
            <div className="text-xl font-bold">Zone Allotment</div>
          </div>
        </div>

        {canAllot ? (
          <form onSubmit={handleAllotZone} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <SearchableSelect
                label={isSuperAdmin ? 'Select Member (User / Installer)' : 'Select Installer'}
                placeholder={
                  allottableMembers.length === 0
                    ? 'No eligible members'
                    : isSuperAdmin
                      ? 'Choose a User or Installer'
                      : 'Choose an Installer'
                }
                searchPlaceholder="Search member..."
                value={selectedMemberId}
                options={memberOptions}
                onChange={setSelectedMemberId}
              />

              <SearchableSelect
                label="District"
                placeholder="Choose a District"
                searchPlaceholder="Search district..."
                value={selectedDistrictId}
                options={districtOptions}
                onChange={handleDistrictChange}
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <SearchableSelect
                label="Nagarpalika"
                placeholder={
                  !selectedDistrictId
                    ? 'Select District'
                    : nagarpalikaOptions.length === 0
                      ? 'None'
                      : 'Nagarpalika'
                }
                searchPlaceholder="Search nagarpalika..."
                value={selectedNagarpalikaId}
                options={nagarpalikaOptions}
                disabled={!selectedDistrictId || nagarpalikaOptions.length === 0}
                onChange={handleNagarpalikaChange}
              />

              <SearchableSelect
                label="Ward"
                placeholder={
                  !selectedNagarpalikaId
                    ? 'Select Nagarpalika'
                    : wardOptions.length === 0
                      ? 'None'
                      : 'Ward'
                }
                searchPlaceholder="Search ward..."
                value={selectedWardId}
                options={wardOptions}
                disabled={!selectedNagarpalikaId || wardOptions.length === 0}
                onChange={setSelectedWardId}
              />
            </div>

            {zoneFeedback && (
              <div
                className={`p-3 rounded-xl text-xs font-semibold border ${
                  zoneFeedback.type === 'error'
                    ? 'bg-error/10 border-error/30 text-error'
                    : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-700 dark:text-emerald-400'
                }`}
              >
                {zoneFeedback.msg}
              </div>
            )}

            <button
              type="submit"
              disabled={allotting}
              className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 active:bg-emerald-800 text-white font-bold text-sm shadow-md shadow-emerald-600/20 border border-emerald-700/30 cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed transition-all"
            >
              <PlusCircle className="w-4 h-4" />
              {allotting ? 'Allotting...' : 'Allot Zone'}
            </button>
          </form>
        ) : (
          /* Installer read-only allotted zones view */
          loading ? (
            <div className="py-6 text-center text-[var(--text-secondary)] animate-pulse">Loading zones...</div>
          ) : zones.length === 0 ? (
            <div className="py-10 text-center text-[var(--text-secondary)]">
              <MapPin className="w-10 h-10 mx-auto mb-2 opacity-20" />
              <p>No zones have been allotted to you yet.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {zones.map((zone) => (
                <AllottedZoneCard
                  key={zone.id}
                  zone={zone}
                  canDelete={false}
                  onDirectionClick={(z) => setMapFocus(getZoneCoordinates(z))}
                />
              ))}
            </div>
          )
        )}
      </div>

      {/* 3. Active Team Members */}
      <div className="glass-panel rounded-3xl border border-[var(--panel-border)] p-6">
        <div className="flex items-center gap-3 text-primary mb-6">
          <div className="rounded-2xl bg-primary/10 p-3"><UserCheck className="w-5 h-5" /></div>
          <div>
            <div className="text-xl font-bold">Active Team Members</div>
            <div className="text-xs text-[var(--text-secondary)]">Current members in your organization.</div>
          </div>
        </div>

        {loading ? (
          <div className="py-8 text-center text-[var(--text-secondary)] animate-pulse">Loading users...</div>
        ) : error ? (
          <div className="py-8 text-center text-error">{error}</div>
        ) : users.length === 0 ? (
          <div className="py-12 text-center text-[var(--text-secondary)]">
            <User className="w-12 h-12 mx-auto mb-3 opacity-20" />
            <p>No active team members found.</p>
          </div>
        ) : (
          <div className="space-y-4">
            {users.map((member) => (
              <motion.div
                key={member.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                onClick={() => handleOpenMember(member)}
                className="flex flex-col md:flex-row md:items-center justify-between p-4 rounded-2xl bg-black/5 dark:bg-white/5 border border-[var(--panel-border)] hover:border-primary/40 cursor-pointer transition-colors gap-4"
              >
                <div>
                  <div className="flex items-center gap-2 mb-1">
                    <span className="font-bold text-[var(--text-primary)]">
                      {member.first_name || member.username || 'Unknown'} {member.last_name || ''}
                    </span>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[10px] uppercase font-bold tracking-wider">
                      {member.role}
                    </span>
                  </div>
                  <div className="flex items-center gap-4 text-xs text-[var(--text-secondary)]">
                    <div className="flex items-center gap-1"><Mail className="w-3 h-3" /> {member.email}</div>
                    <div>Joined: {new Date(member.created_at).toLocaleDateString()}</div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDeleteUser(member.id);
                    }}
                    className="flex items-center gap-1 px-4 py-2 rounded-xl bg-error/10 text-error hover:bg-error/20 transition-colors text-sm font-bold"
                  >
                    <UserX className="w-4 h-4" /> Remove
                  </button>
                  <ChevronRight className="w-5 h-5 text-[var(--text-secondary)]" />
                </div>
              </motion.div>
            ))}
          </div>
        )}
      </div>

      <CityMap
        isOpen={Boolean(mapFocus)}
        onClose={() => setMapFocus(null)}
        focusLocation={mapFocus}
      />
    </div>
  );
}
