import { SERVER_IP } from '../config/endpoints';
import { useEffect, useState, useCallback } from 'react';
import { useAppStore } from '../store/useAppStore';
import { fetchWithAuth } from '../utils/api';
import { MapPin } from 'lucide-react';
import { AllottedZoneCard, getZoneCoordinates, type ZoneAllotment } from '../components/AllottedZoneCard';
import { CityMap } from '../components/CityMap';

export interface TeamMember {
  id: number;
  email: string;
  username: string;
  first_name: string;
  last_name: string;
  role: string;
  phone: string | null;
  created_at: string;
}

interface TeamDetailProps {
  member: TeamMember;
  onZonesChanged?: () => void;
}

export function TeamDetail({ member, onZonesChanged }: TeamDetailProps) {
  const role = useAppStore((s) => s.role);
  const roleLower = String(role || '').toLowerCase().trim();
  const isSuperAdmin = roleLower === 'superadmin';
  const isUser = roleLower === 'user';
  const memberRoleLower = String(member.role || '').toLowerCase().trim();
  const canDeleteZones = isSuperAdmin || (isUser && memberRoleLower === 'installer');

  const [zones, setZones] = useState<ZoneAllotment[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mapFocus, setMapFocus] = useState<{ lat: number; lng: number; zoom: number; label: string } | null>(null);

  const fetchMemberZones = useCallback(async () => {
    try {
      setLoading(true);
      setError('');
      const res = await fetchWithAuth(`${SERVER_IP}/api/zones/user/${member.id}`);
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to load allotted zones');
      }
      const data = await res.json();
      setZones(Array.isArray(data) ? data : []);
    } catch (err: any) {
      setError(err.message || 'Failed to load allotted zones');
    } finally {
      setLoading(false);
    }
  }, [member.id]);

  useEffect(() => {
    fetchMemberZones();
  }, [fetchMemberZones]);

  const handleRemoveZone = async (zone: ZoneAllotment) => {
    if (!confirm(`Remove "${zone.zone_name}"?`)) return;
    try {
      const res = await fetchWithAuth(`${SERVER_IP}/api/zones/${zone.id}`, {
        method: 'DELETE',
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to remove zone');
      }
      setZones((prev) => prev.filter((z) => z.id !== zone.id));
      onZonesChanged?.();
    } catch (err: any) {
      alert(err.message || 'Failed to remove zone');
    }
  };

  const handleDirectionClick = (zone: ZoneAllotment) => {
    setMapFocus(getZoneCoordinates(zone));
  };

  return (
    <div className="space-y-6">
      <h1 className="text-2xl md:text-3xl font-bold">Allotted Zones</h1>

      <div className="glass-panel rounded-3xl border border-[var(--panel-border)] p-6">
        {loading ? (
          <div className="py-8 text-center text-[var(--text-secondary)] animate-pulse">
            Loading allotted zones...
          </div>
        ) : error ? (
          <div className="py-8 text-center text-error">{error}</div>
        ) : zones.length === 0 ? (
          <div className="py-12 text-center text-[var(--text-secondary)]">
            <MapPin className="w-12 h-12 mx-auto mb-3 opacity-20" />
            <p>No allotted zones.</p>
          </div>
        ) : (
          <div className="space-y-3">
            {zones.map((zone) => (
              <AllottedZoneCard
                key={zone.id}
                zone={zone}
                canDelete={canDeleteZones}
                onDirectionClick={handleDirectionClick}
                onDeleteClick={handleRemoveZone}
              />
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
