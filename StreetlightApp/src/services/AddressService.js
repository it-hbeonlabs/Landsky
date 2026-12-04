import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  apiCreateDistrict,
  apiCreateDistrictLocation,
  apiFetchDistrictLocations,
  apiFetchDistricts,
} from './api';

const CUSTOM_LOCATIONS_KEY = '@landsky_custom_locations';

export const DISTRICTS = [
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

export const NAGARPALIKAS = [
  { id: 'bhimtal', districtId: 'nainital', name: 'Bhimtal', wardCount: 9, gatewayCount: 24, lightCount: 520, onlineLights: 498, status: 'Active' },
  { id: 'bhowali', districtId: 'nainital', name: 'Bhowali', wardCount: 0, gatewayCount: 0, lightCount: 0, onlineLights: 0, status: 'Active' },
  { id: 'ramnagar', districtId: 'nainital', name: 'Ramnagar', wardCount: 0, gatewayCount: 0, lightCount: 0, onlineLights: 0, status: 'Active' },
  { id: 'lalkua', districtId: 'nainital', name: 'Lalkua', wardCount: 0, gatewayCount: 0, lightCount: 0, onlineLights: 0, status: 'Active' },
  { id: 'kaladhungi', districtId: 'nainital', name: 'Kaladhungi', wardCount: 0, gatewayCount: 0, lightCount: 0, onlineLights: 0, status: 'Active' },
];

export const WARDS = [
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

let runtimeDistricts = DISTRICTS.map((d) => ({ ...d }));
let runtimeNagarpalikas = NAGARPALIKAS.map((n) => ({ ...n }));
let runtimeWards = WARDS.map((w) => ({ ...w }));

function slugifyId(value, prefix = 'item') {
  const base = String(value || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return base || `${prefix}-${Date.now()}`;
}

function applyLocationsToHierarchy(baseDistricts, baseNagarpalikas, baseWards, customLocations) {
  const districts = baseDistricts.map((d) => ({ ...d }));
  const nagarpalikas = baseNagarpalikas.map((n) => ({ ...n }));
  const wards = baseWards.map((w) => ({ ...w }));

  for (const loc of customLocations) {
    const districtName = String(loc?.district || '').trim();
    const wardName = String(loc?.ward || '').trim();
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

    let np = nagarpalikas.find((n) => n.districtId === dist.id);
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

    const districtNpIds = new Set(nagarpalikas.filter((n) => n.districtId === dist.id).map((n) => n.id));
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
        lat: loc.lat,
        lng: loc.lng,
      });
      np.wardCount += 1;
      dist.wardCount += 1;
      dist.nagarpalikaCount = Math.max(dist.nagarpalikaCount, 1);
    }
  }

  return { districts, nagarpalikas, wards };
}

async function loadLocalCustomLocations() {
  try {
    const raw = await AsyncStorage.getItem(CUSTOM_LOCATIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

async function saveLocalCustomLocation(loc) {
  try {
    const existing = await loadLocalCustomLocations();
    const dup = existing.some(
      (item) =>
        String(item?.district || '').trim().toLowerCase() === loc.district.trim().toLowerCase() &&
        String(item?.ward || '').trim().toLowerCase() === loc.ward.trim().toLowerCase()
    );
    if (!dup) {
      await AsyncStorage.setItem(CUSTOM_LOCATIONS_KEY, JSON.stringify([...existing, loc]));
    }
  } catch (err) {
    console.error('Failed to save custom location:', err);
  }
}

export const AddressService = {
  getDistricts: () => runtimeDistricts,
  getWardsByDistrictName: (districtName) => {
    const dist = runtimeDistricts.find(
      (d) => d.name.toLowerCase() === String(districtName || '').trim().toLowerCase()
    );
    if (!dist) return [];
    const npIds = new Set(runtimeNagarpalikas.filter((n) => n.districtId === dist.id).map((n) => n.id));
    return runtimeWards.filter((w) => npIds.has(w.nagarpalikaId)).map((w) => w.name);
  },
  fetchDistricts: async () => {
    const localExtras = await loadLocalCustomLocations();

    const locRes = await apiFetchDistrictLocations();
    if (locRes.success && locRes.data && Array.isArray(locRes.data.districts)) {
      const merged = applyLocationsToHierarchy(
        locRes.data.districts,
        Array.isArray(locRes.data.nagarpalikas) ? locRes.data.nagarpalikas : NAGARPALIKAS,
        Array.isArray(locRes.data.wards) ? locRes.data.wards : WARDS,
        localExtras
      );
      runtimeDistricts = merged.districts;
      runtimeNagarpalikas = merged.nagarpalikas;
      runtimeWards = merged.wards;
      return runtimeDistricts;
    }

    const res = await apiFetchDistricts();
    const baseDistricts = res.success && Array.isArray(res.districts) && res.districts.length > 0
      ? res.districts
      : DISTRICTS;

    const merged = applyLocationsToHierarchy(baseDistricts, NAGARPALIKAS, WARDS, localExtras);
    runtimeDistricts = merged.districts;
    runtimeNagarpalikas = merged.nagarpalikas;
    runtimeWards = merged.wards;
    return runtimeDistricts;
  },
  addDistrict: async (rawName) => {
    const cleanName = String(rawName || '').trim();
    if (!cleanName) {
      return { success: false, error: 'Please enter a district name.' };
    }
    const apiRes = await apiCreateDistrict(cleanName, 'Active');
    if (apiRes.success && apiRes.district) {
      runtimeDistricts = [...runtimeDistricts, apiRes.district];
      return { success: true, district: apiRes.district, districts: runtimeDistricts };
    }
    return AddressService.addLocation({
      state: 'Uttarakhand',
      district: cleanName,
      ward: 'Central Ward',
    });
  },
  addLocation: async ({ state, district, ward, lat, lng }) => {
    const cleanState = String(state || '').trim();
    const cleanDistrict = String(district || '').trim();
    const cleanWard = String(ward || '').trim();

    if (!cleanState) return { success: false, error: 'Please select a state.' };
    if (!cleanDistrict) return { success: false, error: 'Please select a district.' };
    if (!cleanWard) return { success: false, error: 'Please select a ward.' };

    const existingDist = runtimeDistricts.find(
      (d) => d.name.trim().toLowerCase() === cleanDistrict.toLowerCase()
    );
    if (existingDist) {
      const npIds = new Set(
        runtimeNagarpalikas.filter((n) => n.districtId === existingDist.id).map((n) => n.id)
      );
      const dupWard = runtimeWards.some(
        (w) => npIds.has(w.nagarpalikaId) && w.name.trim().toLowerCase() === cleanWard.toLowerCase()
      );
      if (dupWard) {
        return { success: false, error: 'This location already exists.' };
      }
    }

    const apiRes = await apiCreateDistrictLocation({
      state: cleanState,
      district: cleanDistrict,
      ward: cleanWard,
      lat,
      lng,
    });

    if (apiRes.success && apiRes.data) {
      const localExtras = await loadLocalCustomLocations();
      const merged = applyLocationsToHierarchy(
        apiRes.data.districts || DISTRICTS,
        apiRes.data.nagarpalikas || NAGARPALIKAS,
        apiRes.data.wards || WARDS,
        localExtras
      );
      runtimeDistricts = merged.districts;
      runtimeNagarpalikas = merged.nagarpalikas;
      runtimeWards = merged.wards;
      return { success: true, districts: runtimeDistricts };
    }

    if (apiRes.status === 400 || apiRes.status === 409) {
      return { success: false, error: apiRes.error || 'Failed to add location.' };
    }

    const customLoc = { state: cleanState, district: cleanDistrict, ward: cleanWard, lat, lng };
    await saveLocalCustomLocation(customLoc);

    const updated = applyLocationsToHierarchy(
      runtimeDistricts,
      runtimeNagarpalikas,
      runtimeWards,
      [customLoc]
    );
    runtimeDistricts = updated.districts;
    runtimeNagarpalikas = updated.nagarpalikas;
    runtimeWards = updated.wards;
    return { success: true, districts: runtimeDistricts };
  },
  getNagarpalikasByDistrict: (districtId) => {
    if (districtId === 'ALL') return runtimeNagarpalikas;
    return runtimeNagarpalikas.filter(n => n.districtId === districtId);
  },
  getWardsByNagarpalika: (nagarpalikaId) => {
    if (nagarpalikaId === 'ALL') return runtimeWards;
    return runtimeWards.filter(w => w.nagarpalikaId === nagarpalikaId);
  },
  
  getDistrictById: (id) => runtimeDistricts.find(d => d.id === id),
  getNagarpalikaById: (id) => runtimeNagarpalikas.find(n => n.id === id),
  getWardById: (id) => runtimeWards.find(w => w.id === id),
  getZoneCoordinates: ({ district, nagarpalika, ward } = {}) => {
    const WARD_COORDS = {
      'mallital': { latitude: 29.3490, longitude: 79.5550, zoom: 15 },
      'dak bangla': { latitude: 29.3460, longitude: 79.5520, zoom: 15 },
      'bilaspur': { latitude: 29.3420, longitude: 79.5610, zoom: 15 },
      'naukuchiatal': { latitude: 29.3220, longitude: 79.5830, zoom: 15 },
      'tallital': { latitude: 29.3430, longitude: 79.5500, zoom: 15 },
      'junestate': { latitude: 29.3540, longitude: 79.5460, zoom: 15 },
      'kuantal': { latitude: 29.3570, longitude: 79.5600, zoom: 15 },
      'industrial area': { latitude: 29.3400, longitude: 79.5440, zoom: 15 },
      'mehragaon': { latitude: 29.3660, longitude: 79.5380, zoom: 15 },
    };
    const NAGARPALIKA_COORDS = {
      'bhimtal': { latitude: 29.3461, longitude: 79.5519, zoom: 14 },
      'bhowali': { latitude: 29.3833, longitude: 79.5167, zoom: 14 },
      'ramnagar': { latitude: 29.3948, longitude: 79.1265, zoom: 13 },
      'lalkua': { latitude: 29.0760, longitude: 79.5194, zoom: 14 },
      'kaladhungi': { latitude: 29.2812, longitude: 79.3526, zoom: 14 },
    };
    const DISTRICT_COORDS = {
      'nainital': { latitude: 29.3803, longitude: 79.4636, zoom: 11 },
      'almora': { latitude: 29.5892, longitude: 79.6467, zoom: 11 },
      'bageshwar': { latitude: 29.8362, longitude: 79.7713, zoom: 11 },
      'chamoli': { latitude: 30.4090, longitude: 79.3210, zoom: 10 },
      'champawat': { latitude: 29.3360, longitude: 80.0910, zoom: 11 },
      'dehradun': { latitude: 30.3165, longitude: 78.0322, zoom: 11 },
      'haridwar': { latitude: 29.9457, longitude: 78.1642, zoom: 11 },
      'pauri garhwal': { latitude: 30.1498, longitude: 78.7747, zoom: 11 },
      'pithoragarh': { latitude: 29.5829, longitude: 80.2182, zoom: 11 },
      'rudraprayag': { latitude: 30.2844, longitude: 78.9811, zoom: 11 },
      'tehri garhwal': { latitude: 30.3753, longitude: 78.4337, zoom: 11 },
      'udham singh nagar': { latitude: 28.9610, longitude: 79.5152, zoom: 11 },
      'uttarkashi': { latitude: 30.7268, longitude: 78.4354, zoom: 11 },
    };

    const wKey = String(ward || '').trim().toLowerCase();
    if (wKey && WARD_COORDS[wKey]) return WARD_COORDS[wKey];

    const nKey = String(nagarpalika || '').trim().toLowerCase();
    if (nKey && NAGARPALIKA_COORDS[nKey]) return NAGARPALIKA_COORDS[nKey];

    const dKey = String(district || '').trim().toLowerCase();
    if (dKey && DISTRICT_COORDS[dKey]) return DISTRICT_COORDS[dKey];

    return { latitude: 29.3500, longitude: 79.5700, zoom: 12 };
  },
};

export default AddressService;
