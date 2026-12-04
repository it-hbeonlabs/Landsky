import { Navigation, Trash2 } from 'lucide-react';

export interface ZoneAllotment {
  id: number;
  user_id: number;
  zone_name: string;
  district?: string | null;
  nagarpalika?: string | null;
  ward?: string | null;
  location: string | null;
  area: string | null;
  region: string | null;
  allotted_by: number | null;
  created_at: string;
  member_username?: string;
  member_email?: string;
  member_first_name?: string;
  member_last_name?: string;
  member_role?: string;
  allotted_by_username?: string;
  allotted_by_email?: string;
  allotted_by_first_name?: string;
  allotted_by_last_name?: string;
}

const WARD_COORDS: Record<string, { lat: number; lng: number; zoom: number }> = {
  'mallital': { lat: 29.3490, lng: 79.5550, zoom: 15 },
  'dak bangla': { lat: 29.3460, lng: 79.5520, zoom: 15 },
  'bilaspur': { lat: 29.3420, lng: 79.5610, zoom: 15 },
  'naukuchiatal': { lat: 29.3220, lng: 79.5830, zoom: 15 },
  'tallital': { lat: 29.3430, lng: 79.5500, zoom: 15 },
  'junestate': { lat: 29.3540, lng: 79.5460, zoom: 15 },
  'kuantal': { lat: 29.3570, lng: 79.5600, zoom: 15 },
  'industrial area': { lat: 29.3400, lng: 79.5440, zoom: 15 },
  'mehragaon': { lat: 29.3660, lng: 79.5380, zoom: 15 },
};

const NAGARPALIKA_COORDS: Record<string, { lat: number; lng: number; zoom: number }> = {
  'bhimtal': { lat: 29.3461, lng: 79.5519, zoom: 14 },
  'bhowali': { lat: 29.3833, lng: 79.5167, zoom: 14 },
  'ramnagar': { lat: 29.3948, lng: 79.1265, zoom: 13 },
  'lalkua': { lat: 29.0760, lng: 79.5194, zoom: 14 },
  'kaladhungi': { lat: 29.2812, lng: 79.3526, zoom: 14 },
};

const DISTRICT_COORDS: Record<string, { lat: number; lng: number; zoom: number }> = {
  'nainital': { lat: 29.3803, lng: 79.4636, zoom: 11 },
  'almora': { lat: 29.5892, lng: 79.6467, zoom: 11 },
  'bageshwar': { lat: 29.8362, lng: 79.7713, zoom: 11 },
  'chamoli': { lat: 30.4090, lng: 79.3210, zoom: 10 },
  'champawat': { lat: 29.3360, lng: 80.0910, zoom: 11 },
  'dehradun': { lat: 30.3165, lng: 78.0322, zoom: 11 },
  'haridwar': { lat: 29.9457, lng: 78.1642, zoom: 11 },
  'pauri garhwal': { lat: 30.1498, lng: 78.7747, zoom: 11 },
  'pithoragarh': { lat: 29.5829, lng: 80.2182, zoom: 11 },
  'rudraprayag': { lat: 30.2844, lng: 78.9811, zoom: 11 },
  'tehri garhwal': { lat: 30.3753, lng: 78.4337, zoom: 11 },
  'udham singh nagar': { lat: 28.9610, lng: 79.5152, zoom: 11 },
  'uttarkashi': { lat: 30.7268, lng: 78.4354, zoom: 11 },
};

export function getZoneCoordinates(zone: ZoneAllotment): { lat: number; lng: number; zoom: number; label: string } {
  const wKey = String(zone.ward || zone.region || '').trim().toLowerCase();
  if (wKey && WARD_COORDS[wKey]) return { ...WARD_COORDS[wKey], label: zone.zone_name };

  const nKey = String(zone.nagarpalika || zone.area || '').trim().toLowerCase();
  if (nKey && NAGARPALIKA_COORDS[nKey]) return { ...NAGARPALIKA_COORDS[nKey], label: zone.zone_name };

  const dKey = String(zone.district || zone.location || '').trim().toLowerCase();
  if (dKey && DISTRICT_COORDS[dKey]) return { ...DISTRICT_COORDS[dKey], label: zone.zone_name };

  return { lat: 29.3500, lng: 79.5700, zoom: 12, label: zone.zone_name };
}

interface AllottedZoneCardProps {
  zone: ZoneAllotment;
  canDelete?: boolean;
  onDirectionClick?: (zone: ZoneAllotment) => void;
  onDeleteClick?: (zone: ZoneAllotment) => void;
}

export function AllottedZoneCard({
  zone,
  canDelete = false,
  onDirectionClick,
  onDeleteClick,
}: AllottedZoneCardProps) {
  const allottedByUsername =
    zone.allotted_by_username ||
    zone.allotted_by_email ||
    'N/A';

  return (
    <div className="flex items-center justify-between gap-4 p-4 rounded-2xl bg-black/5 dark:bg-white/5 border border-[var(--panel-border)]">
      <div className="min-w-0 flex-1">
        <div className="font-bold text-[var(--text-primary)] truncate">{zone.zone_name}</div>
        <div className="text-xs text-[var(--text-secondary)] mt-1">
          Allotted by: <span className="font-medium text-[var(--text-primary)]">{allottedByUsername}</span>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {onDirectionClick && (
          <button
            type="button"
            title="Show on map"
            onClick={() => onDirectionClick(zone)}
            className="w-9 h-9 rounded-xl bg-sky-500/10 text-sky-600 dark:text-sky-400 hover:bg-sky-500/20 transition-colors flex items-center justify-center cursor-pointer"
          >
            <Navigation className="w-4 h-4" />
          </button>
        )}

        {canDelete && onDeleteClick && (
          <button
            type="button"
            title="Remove zone"
            onClick={() => onDeleteClick(zone)}
            className="w-9 h-9 rounded-xl bg-error/10 text-error hover:bg-error/20 transition-colors flex items-center justify-center cursor-pointer"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
}
