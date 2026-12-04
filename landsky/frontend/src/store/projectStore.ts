import { SERVER_IP } from '../config/endpoints';
import { fetchWithAuth } from '../utils/api';
import type { District, Nagarpalika, Ward, Fault } from './types';

const DISTRICTS: District[] = [
  { id: 'nainital', name: 'Nainital', nagarpalikaCount: 1, wardCount: 9, gatewayCount: 24, lightCount: 520, onlineLights: 498, faults: 12, status: 'Active' },
  { id: 'almora', name: 'Almora', nagarpalikaCount: 0, wardCount: 0, gatewayCount: 0, lightCount: 0, onlineLights: 0, faults: 0, status: 'Active' },
  { id: 'bageshwar', name: 'Bageshwar', nagarpalikaCount: 0, wardCount: 0, gatewayCount: 0, lightCount: 0, onlineLights: 0, faults: 0, status: 'Active' },
  { id: 'chamoli', name: 'Chamoli', nagarpalikaCount: 0, wardCount: 0, gatewayCount: 0, lightCount: 0, onlineLights: 0, faults: 0, status: 'Active' },
  { id: 'champawat', name: 'Champawat', nagarpalikaCount: 0, wardCount: 0, gatewayCount: 0, lightCount: 0, onlineLights: 0, faults: 0, status: 'Active' },
  { id: 'dehradun', name: 'Dehradun', nagarpalikaCount: 0, wardCount: 0, gatewayCount: 0, lightCount: 0, onlineLights: 0, faults: 0, status: 'Active' },
  { id: 'haridwar', name: 'Haridwar', nagarpalikaCount: 0, wardCount: 0, gatewayCount: 0, lightCount: 0, onlineLights: 0, faults: 0, status: 'Active' },
  { id: 'pauri-garhwal', name: 'Pauri Garhwal', nagarpalikaCount: 0, wardCount: 0, gatewayCount: 0, lightCount: 0, onlineLights: 0, faults: 0, status: 'Active' },
  { id: 'pithoragarh', name: 'Pithoragarh', nagarpalikaCount: 0, wardCount: 0, gatewayCount: 0, lightCount: 0, onlineLights: 0, faults: 0, status: 'Active' },
  { id: 'rudraprayag', name: 'Rudraprayag', nagarpalikaCount: 0, wardCount: 0, gatewayCount: 0, lightCount: 0, onlineLights: 0, faults: 0, status: 'Active' },
  { id: 'tehri-garhwal', name: 'Tehri Garhwal', nagarpalikaCount: 0, wardCount: 0, gatewayCount: 0, lightCount: 0, onlineLights: 0, faults: 0, status: 'Active' },
  { id: 'udham-singh-nagar', name: 'Udham Singh Nagar', nagarpalikaCount: 0, wardCount: 0, gatewayCount: 0, lightCount: 0, onlineLights: 0, faults: 0, status: 'Active' },
  { id: 'uttarkashi', name: 'Uttarkashi', nagarpalikaCount: 0, wardCount: 0, gatewayCount: 0, lightCount: 0, onlineLights: 0, faults: 0, status: 'Active' }
];

const NAGARPALIKAS: Nagarpalika[] = [
  { id: 'bhimtal', districtId: 'nainital', name: 'Bhimtal', wardCount: 9, gatewayCount: 24, lightCount: 520, onlineLights: 498, status: 'Active' },
  { id: 'bhowali', districtId: 'nainital', name: 'Bhowali', wardCount: 0, gatewayCount: 0, lightCount: 0, onlineLights: 0, status: 'Active' },
  { id: 'ramnagar', districtId: 'nainital', name: 'Ramnagar', wardCount: 0, gatewayCount: 0, lightCount: 0, onlineLights: 0, status: 'Active' },
  { id: 'lalkua', districtId: 'nainital', name: 'Lalkua', wardCount: 0, gatewayCount: 0, lightCount: 0, onlineLights: 0, status: 'Active' },
  { id: 'kaladhungi', districtId: 'nainital', name: 'Kaladhungi', wardCount: 0, gatewayCount: 0, lightCount: 0, onlineLights: 0, status: 'Active' },
];

const WARDS: Ward[] = [
  { id: 'ward-1', nagarpalikaId: 'bhimtal', name: 'Mallital', gatewayCount: 0, lightCount: 0, onlineLights: 0, status: 'Active' },
  { id: 'ward-2', nagarpalikaId: 'bhimtal', name: 'Dak Bangla', gatewayCount: 0, lightCount: 0, onlineLights: 0, status: 'Active' },
  { id: 'ward-3', nagarpalikaId: 'bhimtal', name: 'Bilaspur', gatewayCount: 0, lightCount: 0, onlineLights: 0, status: 'Active' },
  { id: 'ward-4', nagarpalikaId: 'bhimtal', name: 'Naukuchiatal', gatewayCount: 0, lightCount: 0, onlineLights: 0, status: 'Active' },
  { id: 'ward-5', nagarpalikaId: 'bhimtal', name: 'Tallital', gatewayCount: 0, lightCount: 0, onlineLights: 0, status: 'Active' },
  { id: 'ward-6', nagarpalikaId: 'bhimtal', name: 'Junestate', gatewayCount: 0, lightCount: 0, onlineLights: 0, status: 'Active' },
  { id: 'ward-7', nagarpalikaId: 'bhimtal', name: 'Kuantal', gatewayCount: 0, lightCount: 0, onlineLights: 0, status: 'Active' },
  { id: 'ward-8', nagarpalikaId: 'bhimtal', name: 'Industrial Area', gatewayCount: 0, lightCount: 0, onlineLights: 0, status: 'Active' },
  { id: 'ward-9', nagarpalikaId: 'bhimtal', name: 'Mehragaon', gatewayCount: 0, lightCount: 0, onlineLights: 0, status: 'At Risk' },
];

const LOCATIONS_STORAGE_KEY = 'landsky-custom-locations';

interface StoredCustomLocation {
  state: string;
  district: string;
  ward: string;
  lat?: number;
  lng?: number;
}

function loadLocalLocations(): StoredCustomLocation[] {
  try {
    const raw = localStorage.getItem(LOCATIONS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveLocalLocation(loc: StoredCustomLocation) {
  try {
    const existing = loadLocalLocations();
    const dup = existing.some(
      (item) =>
        item.district.toLowerCase() === loc.district.toLowerCase() &&
        item.ward.toLowerCase() === loc.ward.toLowerCase()
    );
    if (!dup) {
      localStorage.setItem(LOCATIONS_STORAGE_KEY, JSON.stringify([...existing, loc]));
    }
  } catch (err) {
    console.error('Failed to save local location', err);
  }
}

function slugifyId(value: string, prefix = 'item'): string {
  const base = value
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `${prefix}-${Date.now()}`;
}

function applyLocationsToHierarchy(
  baseDistricts: District[],
  baseNagarpalikas: Nagarpalika[],
  baseWards: Ward[],
  customLocations: StoredCustomLocation[]
) {
  const districts = baseDistricts.map((d) => ({ ...d }));
  const nagarpalikas = baseNagarpalikas.map((n) => ({ ...n }));
  const wards = baseWards.map((w) => ({ ...w }));

  for (const loc of customLocations) {
    const districtName = String(loc.district || '').trim();
    const wardName = String(loc.ward || '').trim();
    if (!districtName || !wardName) continue;

    let dist = districts.find((d) => d.name.toLowerCase() === districtName.toLowerCase());
    if (!dist) {
      let id = slugifyId(districtName, 'district');
      if (districts.some((d) => d.id === id)) id = `${id}-${Date.now()}`;
      dist = {
        id,
        name: districtName,
        nagarpalikaCount: 0,
        wardCount: 0,
        gatewayCount: 0,
        lightCount: 0,
        onlineLights: 0,
        faults: 0,
        status: 'Active',
      };
      districts.push(dist);
    }

    let np = nagarpalikas.find((n) => n.districtId === dist!.id);
    if (!np) {
      np = {
        id: `${dist.id}-nagarpalika`,
        districtId: dist.id,
        name: dist.name,
        wardCount: 0,
        gatewayCount: 0,
        lightCount: 0,
        onlineLights: 0,
        status: 'Active',
      };
      nagarpalikas.push(np);
      dist.nagarpalikaCount = Math.max(dist.nagarpalikaCount, 1);
    }

    const districtNpIds = new Set(nagarpalikas.filter((n) => n.districtId === dist!.id).map((n) => n.id));
    const wardExists = wards.some(
      (w) => districtNpIds.has(w.nagarpalikaId) && w.name.toLowerCase() === wardName.toLowerCase()
    );
    if (!wardExists) {
      wards.push({
        id: `${dist.id}-${slugifyId(wardName, 'ward')}-${wards.length + 1}`,
        nagarpalikaId: np.id,
        name: wardName,
        gatewayCount: 0,
        lightCount: 0,
        onlineLights: 0,
        status: 'Active',
      });
      np.wardCount += 1;
      dist.wardCount += 1;
      dist.nagarpalikaCount = Math.max(dist.nagarpalikaCount, 1);
    }
  }

  return { districts, nagarpalikas, wards };
}

const initialHierarchy = applyLocationsToHierarchy(DISTRICTS, NAGARPALIKAS, WARDS, loadLocalLocations());

export const createProjectSlice = (set: any, get?: any) => ({
  districts: initialHierarchy.districts,
  nagarpalikas: initialHierarchy.nagarpalikas,
  wards: initialHierarchy.wards,
  faults: [] as Fault[],
  activeFaultCount: 0,
  isLoadingFaults: false,
  fetchDistricts: async () => {
    const localExtras = loadLocalLocations();
    try {
      const res = await fetchWithAuth(`${SERVER_IP}/api/districts/locations`);
      if (res.ok) {
        const payload = await res.json();
        if (payload && Array.isArray(payload.districts)) {
          const merged = applyLocationsToHierarchy(
            payload.districts,
            Array.isArray(payload.nagarpalikas) ? payload.nagarpalikas : NAGARPALIKAS,
            Array.isArray(payload.wards) ? payload.wards : WARDS,
            localExtras
          );
          set({
            districts: merged.districts,
            nagarpalikas: merged.nagarpalikas,
            wards: merged.wards,
          });
          return;
        }
      }
    } catch (error) {
      console.error('Failed to fetch district locations', error);
    }

    const fallback = applyLocationsToHierarchy(DISTRICTS, NAGARPALIKAS, WARDS, localExtras);
    set({
      districts: fallback.districts,
      nagarpalikas: fallback.nagarpalikas,
      wards: fallback.wards,
    });
  },
  addDistrict: async (rawName: string) => {
    return get().addLocation({ state: 'Uttarakhand', district: rawName, ward: 'Central Ward' });
  },
  addLocation: async (payload: { state: string; district: string; ward: string; lat?: number; lng?: number }) => {
    const cleanState = String(payload.state || '').trim();
    const cleanDistrict = String(payload.district || '').trim();
    const cleanWard = String(payload.ward || '').trim();

    if (!cleanState) return { success: false, error: 'Please select a state.' };
    if (!cleanDistrict) return { success: false, error: 'Please select a district.' };
    if (!cleanWard) return { success: false, error: 'Please select a ward.' };

    const stateSnapshot = get ? get() : { districts: DISTRICTS, nagarpalikas: NAGARPALIKAS, wards: WARDS };
    const existingDist = (stateSnapshot.districts as District[]).find(
      (d) => d.name.trim().toLowerCase() === cleanDistrict.toLowerCase()
    );
    if (existingDist) {
      const npIds = new Set(
        (stateSnapshot.nagarpalikas as Nagarpalika[])
          .filter((n) => n.districtId === existingDist.id)
          .map((n) => n.id)
      );
      const dupWard = (stateSnapshot.wards as Ward[]).some(
        (w) => npIds.has(w.nagarpalikaId) && w.name.trim().toLowerCase() === cleanWard.toLowerCase()
      );
      if (dupWard) {
        return { success: false, error: 'This location already exists.' };
      }
    }

    try {
      const res = await fetchWithAuth(`${SERVER_IP}/api/districts/locations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          state: cleanState,
          district: cleanDistrict,
          ward: cleanWard,
          lat: payload.lat,
          lng: payload.lng,
        }),
      });

      if (res.ok) {
        const hierarchy = await res.json();
        const merged = applyLocationsToHierarchy(
          hierarchy.districts || DISTRICTS,
          hierarchy.nagarpalikas || NAGARPALIKAS,
          hierarchy.wards || WARDS,
          loadLocalLocations()
        );
        set({
          districts: merged.districts,
          nagarpalikas: merged.nagarpalikas,
          wards: merged.wards,
        });
        return { success: true };
      }

      if (res.status === 400 || res.status === 409) {
        const errData = await res.json().catch(() => ({}));
        return { success: false, error: errData.error || 'Failed to add location.' };
      }
    } catch {
      // Fall back to local persistence if backend route is unavailable
    }

    const customLoc: StoredCustomLocation = {
      state: cleanState,
      district: cleanDistrict,
      ward: cleanWard,
      lat: payload.lat,
      lng: payload.lng,
    };
    saveLocalLocation(customLoc);

    const updated = applyLocationsToHierarchy(
      stateSnapshot.districts || DISTRICTS,
      stateSnapshot.nagarpalikas || NAGARPALIKAS,
      stateSnapshot.wards || WARDS,
      [customLoc]
    );
    set({
      districts: updated.districts,
      nagarpalikas: updated.nagarpalikas,
      wards: updated.wards,
    });
    return { success: true };
  },
  fetchFaults: async () => {
    set({ isLoadingFaults: true });
    try {
      const res = await fetchWithAuth(`${SERVER_IP}/api/alerts?status=active`);
      if (res.ok) {
        const data = await res.json();
        const mappedFaults: Fault[] = data.map((alert: any) => ({
          id: `${alert.id}`,
          wardId: 'ward-1',
          wardName: 'Unassigned Ward',
          gatewayId: 'Unknown GW',
          poleId: alert.light_name || `Light-${alert.light_id}`,
          type: alert.alert_type,
          timestamp: new Date(alert.created_at).toLocaleString(),
          status: alert.status === 'active' ? 'Open' : alert.status === 'acknowledged' ? 'Assigned' : 'Resolved',
          priority: alert.severity === 'high' ? 'High' : alert.severity === 'medium' ? 'Medium' : 'Low',
          assignedTo: alert.acknowledged_by ? `User ${alert.acknowledged_by}` : 'Unassigned',
        }));
        set({ faults: mappedFaults, activeFaultCount: mappedFaults.length });
      }
    } catch (error) {
      console.error('Failed to fetch faults', error);
    } finally {
      set({ isLoadingFaults: false });
    }
  },
  fetchActiveFaultCount: async () => {
    try {
      const res = await fetchWithAuth(`${SERVER_IP}/api/alerts?status=active`);
      if (res.ok) {
        const data = await res.json();
        set({ activeFaultCount: data.length });
      }
    } catch (e) {
      console.error("Failed to fetch active fault count", e);
    }
  },
  resolveFault: async (id: string) => {
    try {
      const res = await fetchWithAuth(`${SERVER_IP}/api/alerts/${id}/resolve`, {
        method: 'PUT',
      });
      if (res.ok) {
        set((state: any) => ({
          faults: state.faults.filter((f: Fault) => f.id !== id),
          activeFaultCount: Math.max(0, state.activeFaultCount - 1)
        }));
        return true;
      }
      return false;
    } catch (e) {
      console.error("Failed to resolve fault", e);
      return false;
    }
  },
  selectedDistrictId: null as string | null,
  setSelectedDistrictId: (id: string | null) => set({ selectedDistrictId: id }),
  selectedNagarpalikaId: null as string | null,
  setSelectedNagarpalikaId: (id: string | null) => set({ selectedNagarpalikaId: id }),
  selectedWardId: null as string | null,
  setSelectedWardId: (id: string | null) => set({ selectedWardId: id }),
});
