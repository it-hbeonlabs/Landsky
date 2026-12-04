export interface MapLocationOption {
  value: string;
  label: string;
  sub?: string;
  lat?: number;
  lng?: number;
}

export const INDIA_STATES: string[] = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
];

export const INDIA_DISTRICTS_BY_STATE: Record<string, string[]> = {
  'Andhra Pradesh': ['Anantapur', 'Chittoor', 'East Godavari', 'Guntur', 'Kadapa', 'Krishna', 'Kurnool', 'Nellore', 'Prakasam', 'Srikakulam', 'Visakhapatnam', 'Vizianagaram', 'West Godavari', 'Tirupati', 'Kakinada', 'Vijayawada'],
  'Arunachal Pradesh': ['Itanagar', 'Tawang', 'West Kameng', 'East Kameng', 'Papum Pare', 'Lower Subansiri', 'Upper Subansiri', 'West Siang', 'East Siang', 'Changlang', 'Lohit'],
  'Assam': ['Baksa', 'Barpeta', 'Bongaigaon', 'Cachar', 'Darrang', 'Dhemaji', 'Dhubri', 'Dibrugarh', 'Goalpara', 'Golaghat', 'Hailakandi', 'Jorhat', 'Kamrup', 'Kamrup Metropolitan', 'Karbi Anglong', 'Karimganj', 'Kokrajhar', 'Lakhimpur', 'Morigaon', 'Nagaon', 'Nalbari', 'Sivasagar', 'Sonitpur', 'Tinsukia', 'Udalguri'],
  'Bihar': ['Araria', 'Arwal', 'Aurangabad', 'Banka', 'Begusarai', 'Bhagalpur', 'Bhojpur', 'Buxar', 'Darbhanga', 'East Champaran', 'Gaya', 'Gopalganj', 'Jamui', 'Jehanabad', 'Kaimur', 'Katihar', 'Khagaria', 'Kishanganj', 'Lakhisarai', 'Madhepura', 'Madhubani', 'Munger', 'Muzaffarpur', 'Nalanda', 'Nawada', 'Patna', 'Purnia', 'Rohtas', 'Saharsa', 'Samastipur', 'Saran', 'Sheikhpura', 'Sheohar', 'Sitamarhi', 'Siwan', 'Supaul', 'Vaishali', 'West Champaran'],
  'Chhattisgarh': ['Balod', 'Baloda Bazar', 'Balrampur', 'Bastar', 'Bemetara', 'Bijapur', 'Bilaspur', 'Dantewada', 'Dhamtari', 'Durg', 'Gariaband', 'Janjgir-Champa', 'Jashpur', 'Kabirdham', 'Kanker', 'Kondagaon', 'Korba', 'Korea', 'Mahasamund', 'Mungeli', 'Narayanpur', 'Raigarh', 'Raipur', 'Rajnandgaon', 'Sukma', 'Surajpur', 'Surguja'],
  'Goa': ['North Goa', 'South Goa'],
  'Gujarat': ['Ahmedabad', 'Amreli', 'Anand', 'Aravalli', 'Banaskantha', 'Bharuch', 'Bhavnagar', 'Botad', 'Chhota Udaipur', 'Dahod', 'Dang', 'Devbhoomi Dwarka', 'Gandhinagar', 'Gir Somnath', 'Jamnagar', 'Junagadh', 'Kheda', 'Kutch', 'Mahisagar', 'Mehsana', 'Morbi', 'Narmada', 'Navsari', 'Panchmahal', 'Patan', 'Porbandar', 'Rajkot', 'Sabarkantha', 'Surat', 'Surendranagar', 'Tapi', 'Vadodara', 'Valsad'],
  'Haryana': ['Ambala', 'Bhiwani', 'Charkhi Dadri', 'Faridabad', 'Fatehabad', 'Gurugram', 'Hisar', 'Jhajjar', 'Jind', 'Kaithal', 'Karnal', 'Kurukshetra', 'Mahendragarh', 'Nuh', 'Palwal', 'Panchkula', 'Panipat', 'Rewari', 'Rohtak', 'Sirsa', 'Sonipat', 'Yamunanagar'],
  'Himachal Pradesh': ['Bilaspur', 'Chamba', 'Hamirpur', 'Kangra', 'Kinnaur', 'Kullu', 'Lahaul and Spiti', 'Mandi', 'Shimla', 'Sirmaur', 'Solan', 'Una'],
  'Jharkhand': ['Bokaro', 'Chatra', 'Deoghar', 'Dhanbad', 'Dumka', 'East Singhbhum', 'Garhwa', 'Giridih', 'Godda', 'Gumla', 'Hazaribagh', 'Jamtara', 'Khunti', 'Koderma', 'Latehar', 'Lohardaga', 'Pakur', 'Palamu', 'Ramgarh', 'Ranchi', 'Sahibganj', 'Seraikela Kharsawan', 'Simdega', 'West Singhbhum'],
  'Karnataka': ['Bagalkot', 'Ballari', 'Belagavi', 'Bengaluru Rural', 'Bengaluru Urban', 'Bidar', 'Chamarajanagar', 'Chikkaballapur', 'Chikkamagaluru', 'Chitradurga', 'Dakshina Kannada', 'Davanagere', 'Dharwad', 'Gadag', 'Hassan', 'Haveri', 'Kalaburagi', 'Kodagu', 'Kolar', 'Koppal', 'Mandya', 'Mysuru', 'Raichur', 'Ramanagara', 'Shivamogga', 'Tumakuru', 'Udupi', 'Uttara Kannada', 'Vijayapura', 'Yadgir'],
  'Kerala': ['Alappuzha', 'Ernakulam', 'Idukki', 'Kannur', 'Kasaragod', 'Kollam', 'Kottayam', 'Kozhikode', 'Malappuram', 'Palakkad', 'Pathanamthitta', 'Thiruvananthapuram', 'Thrissur', 'Wayanad'],
  'Madhya Pradesh': ['Agar Malwa', 'Alirajpur', 'Anuppur', 'Ashoknagar', 'Balaghat', 'Barwani', 'Betul', 'Bhind', 'Bhopal', 'Burhanpur', 'Chhatarpur', 'Chhindwara', 'Damoh', 'Datia', 'Dewas', 'Dhar', 'Dindori', 'Guna', 'Gwalior', 'Harda', 'Hoshangabad', 'Indore', 'Jabalpur', 'Jhabua', 'Katni', 'Khandwa', 'Khargone', 'Mandla', 'Mandsaur', 'Morena', 'Narsinghpur', 'Neemuch', 'Panna', 'Raisen', 'Rajgarh', 'Ratlam', 'Rewa', 'Sagar', 'Satna', 'Sehore', 'Seoni', 'Shahdol', 'Shajapur', 'Sheopur', 'Shivpuri', 'Sidhi', 'Singrauli', 'Tikamgarh', 'Ujjain', 'Umaria', 'Vidisha'],
  'Maharashtra': ['Ahmednagar', 'Akola', 'Amravati', 'Aurangabad', 'Beed', 'Bhandara', 'Buldhana', 'Chandrapur', 'Dhule', 'Gadchiroli', 'Gondia', 'Hingoli', 'Jalgaon', 'Jalna', 'Kolhapur', 'Latur', 'Mumbai City', 'Mumbai Suburban', 'Nagpur', 'Nanded', 'Nandurbar', 'Nashik', 'Osmanabad', 'Palghar', 'Parbhani', 'Pune', 'Raigad', 'Ratnagiri', 'Sangli', 'Satara', 'Sindhudurg', 'Solapur', 'Thane', 'Wardha', 'Washim', 'Yavatmal'],
  'Manipur': ['Bishnupur', 'Chandel', 'Churachandpur', 'Imphal East', 'Imphal West', 'Senapati', 'Tamenglong', 'Thoubal', 'Ukhrul'],
  'Meghalaya': ['East Garo Hills', 'East Jaintia Hills', 'East Khasi Hills', 'North Garo Hills', 'Ri Bhoi', 'South Garo Hills', 'South West Garo Hills', 'South West Khasi Hills', 'West Garo Hills', 'West Jaintia Hills', 'West Khasi Hills'],
  'Mizoram': ['Aizawl', 'Champhai', 'Kolasib', 'Lawngtlai', 'Lunglei', 'Mamit', 'Saiha', 'Serchhip'],
  'Nagaland': ['Dimapur', 'Kiphire', 'Kohima', 'Longleng', 'Mokokchung', 'Mon', 'Peren', 'Phek', 'Tuensang', 'Wokha', 'Zunheboto'],
  'Odisha': ['Angul', 'Balangir', 'Balasore', 'Bargarh', 'Bhadrak', 'Boudh', 'Cuttack', 'Deogarh', 'Dhenkanal', 'Gajapati', 'Ganjam', 'Jagatsinghpur', 'Jajpur', 'Jharsuguda', 'Kalahandi', 'Kandhamal', 'Kendrapara', 'Kendujhar', 'Khordha', 'Koraput', 'Malkangiri', 'Mayurbhanj', 'Nabarangpur', 'Nayagarh', 'Nuapada', 'Puri', 'Rayagada', 'Sambalpur', 'Subarnapur', 'Sundargarh'],
  'Punjab': ['Amritsar', 'Barnala', 'Bathinda', 'Faridkot', 'Fatehgarh Sahib', 'Fazilka', 'Ferozepur', 'Gurdaspur', 'Hoshiarpur', 'Jalandhar', 'Kapurthala', 'Ludhiana', 'Mansa', 'Moga', 'Mohali', 'Muktsar', 'Pathankot', 'Patiala', 'Rupnagar', 'Sangrur', 'Shaheed Bhagat Singh Nagar', 'Tarn Taran'],
  'Rajasthan': ['Ajmer', 'Alwar', 'Banswara', 'Baran', 'Barmer', 'Bharatpur', 'Bhilwara', 'Bikaner', 'Bundi', 'Chittorgarh', 'Churu', 'Dausa', 'Dholpur', 'Dungarpur', 'Hanumangarh', 'Jaipur', 'Jaisalmer', 'Jalore', 'Jhalawar', 'Jhunjhunu', 'Jodhpur', 'Karauli', 'Kota', 'Nagaur', 'Pali', 'Pratapgarh', 'Rajsamand', 'Sawai Madhopur', 'Sikar', 'Sirohi', 'Sri Ganganagar', 'Tonk', 'Udaipur'],
  'Sikkim': ['East Sikkim', 'North Sikkim', 'South Sikkim', 'West Sikkim', 'Gangtok'],
  'Tamil Nadu': ['Ariyalur', 'Chengalpattu', 'Chennai', 'Coimbatore', 'Cuddalore', 'Dharmapuri', 'Dindigul', 'Erode', 'Kallakurichi', 'Kancheepuram', 'Kanniyakumari', 'Karur', 'Krishnagiri', 'Madurai', 'Nagapattinam', 'Namakkal', 'Nilgiris', 'Perambalur', 'Pudukkottai', 'Ramanathapuram', 'Ranipet', 'Salem', 'Sivaganga', 'Tenkasi', 'Thanjavur', 'Theni', 'Thoothukudi', 'Tiruchirappalli', 'Tirunelveli', 'Tirupattur', 'Tiruppur', 'Tiruvallur', 'Tiruvannamalai', 'Tiruvarur', 'Vellore', 'Viluppuram', 'Virudhunagar'],
  'Telangana': ['Adilabad', 'Bhadradri Kothagudem', 'Hyderabad', 'Jagtial', 'Jangaon', 'Jayashankar Bhupalpally', 'Jogulamba Gadwal', 'Kamareddy', 'Karimnagar', 'Khammam', 'Komaram Bheem', 'Mahabubabad', 'Mahabubnagar', 'Mancherial', 'Medak', 'Medchal', 'Nagarkurnool', 'Nalgonda', 'Nirmal', 'Nizamabad', 'Peddapalli', 'Rajanna Sircilla', 'Rangareddy', 'Sangareddy', 'Siddipet', 'Suryapet', 'Vikarabad', 'Wanaparthy', 'Warangal', 'Yadadri Bhuvanagiri'],
  'Tripura': ['Dhalai', 'Gomati', 'Khowai', 'North Tripura', 'Sepahijala', 'South Tripura', 'Unakoti', 'West Tripura'],
  'Uttar Pradesh': ['Agra', 'Aligarh', 'Ambedkar Nagar', 'Amethi', 'Amroha', 'Auraiya', 'Ayodhya', 'Azamgarh', 'Baghpat', 'Bahraich', 'Ballia', 'Balrampur', 'Banda', 'Barabanki', 'Bareilly', 'Basti', 'Bhadohi', 'Bijnor', 'Budaun', 'Bulandshahr', 'Chandauli', 'Chitrakoot', 'Deoria', 'Etah', 'Etawah', 'Farrukhabad', 'Fatehpur', 'Firozabad', 'Gautam Buddha Nagar', 'Ghaziabad', 'Ghazipur', 'Gonda', 'Gorakhpur', 'Hamirpur', 'Hapur', 'Hardoi', 'Hathras', 'Jalaun', 'Jaunpur', 'Jhansi', 'Kannauj', 'Kanpur Dehat', 'Kanpur Nagar', 'Kasganj', 'Kaushambi', 'Kheri', 'Kushinagar', 'Lalitpur', 'Lucknow', 'Maharajganj', 'Mahoba', 'Mainpuri', 'Mathura', 'Mau', 'Meerut', 'Mirzapur', 'Moradabad', 'Muzaffarnagar', 'Noida', 'Pilibhit', 'Pratapgarh', 'Prayagraj', 'Raebareli', 'Rampur', 'Saharanpur', 'Sambhal', 'Sant Kabir Nagar', 'Shahjahanpur', 'Shamli', 'Shravasti', 'Siddharthnagar', 'Sitapur', 'Sonbhadra', 'Sultanpur', 'Unnao', 'Varanasi'],
  'Uttarakhand': ['Almora', 'Bageshwar', 'Chamoli', 'Champawat', 'Dehradun', 'Haridwar', 'Nainital', 'Pauri Garhwal', 'Pithoragarh', 'Rudraprayag', 'Tehri Garhwal', 'Udham Singh Nagar', 'Uttarkashi'],
  'West Bengal': ['Alipurduar', 'Bankura', 'Birbhum', 'Cooch Behar', 'Dakshin Dinajpur', 'Darjeeling', 'Hooghly', 'Howrah', 'Jalpaiguri', 'Jhargram', 'Kalimpong', 'Kolkata', 'Malda', 'Murshidabad', 'Nadia', 'North 24 Parganas', 'Paschim Bardhaman', 'Paschim Medinipur', 'Purba Bardhaman', 'Purba Medinipur', 'Purulia', 'South 24 Parganas', 'Uttar Dinajpur'],
  'Andaman and Nicobar Islands': ['Nicobar', 'North and Middle Andaman', 'South Andaman'],
  'Chandigarh': ['Chandigarh'],
  'Dadra and Nagar Haveli and Daman and Diu': ['Dadra and Nagar Haveli', 'Daman', 'Diu'],
  'Delhi': ['Central Delhi', 'East Delhi', 'New Delhi', 'North Delhi', 'North East Delhi', 'North West Delhi', 'Shahdara', 'South Delhi', 'South East Delhi', 'South West Delhi', 'West Delhi'],
  'Jammu and Kashmir': ['Anantnag', 'Bandipora', 'Baramulla', 'Budgam', 'Doda', 'Ganderbal', 'Jammu', 'Kathua', 'Kishtwar', 'Kulgam', 'Kupwara', 'Poonch', 'Pulwama', 'Rajouri', 'Ramban', 'Reasi', 'Samba', 'Shopian', 'Srinagar', 'Udhampur'],
  'Ladakh': ['Kargil', 'Leh'],
  'Lakshadweep': ['Lakshadweep'],
  'Puducherry': ['Karaikal', 'Mahe', 'Puducherry', 'Yanam'],
};

const queryCache = new Map<string, MapLocationOption[]>();

function dedupeOptions(list: MapLocationOption[]): MapLocationOption[] {
  const seen = new Set<string>();
  const out: MapLocationOption[] = [];
  for (const item of list) {
    const key = item.label.trim().toLowerCase();
    if (!key || seen.has(key)) continue;
    seen.add(key);
    out.push(item);
  }
  return out;
}

async function fetchNominatim(params: URLSearchParams, signal?: AbortSignal): Promise<any[]> {
  try {
    const url = `https://nominatim.openstreetmap.org/search?${params.toString()}`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

async function fetchPhoton(q: string, limit = 15, signal?: AbortSignal): Promise<any[]> {
  try {
    const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=${limit}&lang=en`;
    const res = await fetch(url, {
      headers: { Accept: 'application/json' },
      signal,
    });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data?.features) ? data.features : [];
  } catch {
    return [];
  }
}

function cleanDistrictLabel(raw: string): string {
  return raw
    .replace(/\s+District$/i, '')
    .replace(/\s+Tehsil$/i, '')
    .trim();
}

export async function searchStatesFromMap(query: string, signal?: AbortSignal): Promise<MapLocationOption[]> {
  const q = query.trim();
  const base = INDIA_STATES
    .filter((s) => !q || s.toLowerCase().includes(q.toLowerCase()))
    .map((s) => ({ value: s, label: s, sub: 'India' }));

  if (q.length < 2) return base;

  const cacheKey = `state:${q.toLowerCase()}`;
  if (queryCache.has(cacheKey)) {
    return dedupeOptions([...base, ...(queryCache.get(cacheKey) || [])]);
  }

  const params = new URLSearchParams({
    q,
    format: 'jsonv2',
    addressdetails: '1',
    limit: '15',
    'accept-language': 'en',
  });
  const rows = await fetchNominatim(params, signal);
  const mapResults: MapLocationOption[] = [];

  for (const item of rows) {
    const addr = item?.address || {};
    const stateName = addr.state || (item?.addresstype === 'state' ? item?.name : '');
    if (stateName) {
      mapResults.push({
        value: stateName,
        label: stateName,
        sub: addr.country || 'Map Data',
        lat: item.lat ? Number(item.lat) : undefined,
        lng: item.lon ? Number(item.lon) : undefined,
      });
    }
  }

  if (mapResults.length === 0) {
    const features = await fetchPhoton(q, 12, signal);
    for (const f of features) {
      const p = f?.properties || {};
      const stateName = p.state || (p.osm_value === 'state' ? p.name : '');
      if (stateName) {
        const coords = f?.geometry?.coordinates;
        mapResults.push({
          value: stateName,
          label: stateName,
          sub: p.country || 'Map Data',
          lng: Array.isArray(coords) ? Number(coords[0]) : undefined,
          lat: Array.isArray(coords) ? Number(coords[1]) : undefined,
        });
      }
    }
  }

  const dedupedRemote = dedupeOptions(mapResults);
  if (dedupedRemote.length > 0) queryCache.set(cacheKey, dedupedRemote);
  return dedupeOptions([...base, ...dedupedRemote]);
}

export async function searchDistrictsFromMap(
  stateName: string,
  query: string,
  signal?: AbortSignal
): Promise<MapLocationOption[]> {
  const q = query.trim();
  const state = stateName.trim();

  const stateMatchedKey = Object.keys(INDIA_DISTRICTS_BY_STATE).find(
    (k) => k.toLowerCase() === state.toLowerCase()
  );
  const localDistricts = stateMatchedKey
    ? INDIA_DISTRICTS_BY_STATE[stateMatchedKey]
    : state
      ? []
      : Object.values(INDIA_DISTRICTS_BY_STATE).flat();

  const base = localDistricts
    .filter((d) => !q || d.toLowerCase().includes(q.toLowerCase()))
    .map((d) => ({
      value: d,
      label: d,
      sub: state || 'District',
    }));

  if (!q && base.length > 0) return dedupeOptions(base);
  if (q.length < 2 && !state) return dedupeOptions(base);

  const searchTerm = q
    ? state ? `${q}, ${state}` : q
    : `district ${state}`;
  const cacheKey = `district:${state.toLowerCase()}:${q.toLowerCase()}`;
  if (queryCache.has(cacheKey)) {
    return dedupeOptions([...base, ...(queryCache.get(cacheKey) || [])]);
  }

  const params = new URLSearchParams({
    q: searchTerm,
    format: 'jsonv2',
    addressdetails: '1',
    limit: '20',
    'accept-language': 'en',
  });

  const rows = await fetchNominatim(params, signal);
  const mapResults: MapLocationOption[] = [];

  for (const item of rows) {
    const addr = item?.address || {};
    if (state && addr.state && !addr.state.toLowerCase().includes(state.toLowerCase()) && !state.toLowerCase().includes(addr.state.toLowerCase())) {
      continue;
    }
    const rawDistrict =
      addr.state_district ||
      addr.county ||
      (['county', 'state_district', 'city', 'administrative'].includes(item?.addresstype) ? item?.name : '') ||
      addr.city;
    if (rawDistrict) {
      const cleaned = cleanDistrictLabel(rawDistrict);
      if (cleaned) {
        mapResults.push({
          value: cleaned,
          label: cleaned,
          sub: addr.state || state || addr.country || 'Map Data',
          lat: item.lat ? Number(item.lat) : undefined,
          lng: item.lon ? Number(item.lon) : undefined,
        });
      }
    }
  }

  if (mapResults.length === 0) {
    const features = await fetchPhoton(searchTerm, 15, signal);
    for (const f of features) {
      const p = f?.properties || {};
      if (state && p.state && !String(p.state).toLowerCase().includes(state.toLowerCase())) {
        continue;
      }
      const rawDistrict = p.county || p.district || p.city || p.name;
      if (rawDistrict) {
        const cleaned = cleanDistrictLabel(String(rawDistrict));
        const coords = f?.geometry?.coordinates;
        if (cleaned) {
          mapResults.push({
            value: cleaned,
            label: cleaned,
            sub: p.state || state || p.country || 'Map Data',
            lng: Array.isArray(coords) ? Number(coords[0]) : undefined,
            lat: Array.isArray(coords) ? Number(coords[1]) : undefined,
          });
        }
      }
    }
  }

  const dedupedRemote = dedupeOptions(mapResults);
  if (dedupedRemote.length > 0) queryCache.set(cacheKey, dedupedRemote);
  return dedupeOptions([...base, ...dedupedRemote]);
}

export async function searchWardsFromMap(
  stateName: string,
  districtName: string,
  query: string,
  knownWards: string[] = [],
  signal?: AbortSignal
): Promise<MapLocationOption[]> {
  const q = query.trim();
  const district = districtName.trim();
  const state = stateName.trim();

  const localBase = knownWards
    .filter((w) => !q || w.toLowerCase().includes(q.toLowerCase()))
    .map((w) => ({
      value: w,
      label: w,
      sub: [district, state].filter(Boolean).join(', ') || 'Ward',
    }));

  if (!q && !district) return dedupeOptions(localBase);

  const searchTerm = [q || 'ward', district, state].filter(Boolean).join(', ');
  const cacheKey = `ward:${state.toLowerCase()}:${district.toLowerCase()}:${q.toLowerCase()}`;
  if (queryCache.has(cacheKey)) {
    return dedupeOptions([...localBase, ...(queryCache.get(cacheKey) || [])]);
  }

  const params = new URLSearchParams({
    q: searchTerm,
    format: 'jsonv2',
    addressdetails: '1',
    limit: '20',
    'accept-language': 'en',
  });

  const rows = await fetchNominatim(params, signal);
  const mapResults: MapLocationOption[] = [];

  for (const item of rows) {
    const addr = item?.address || {};
    const wardLabel =
      addr.suburb ||
      addr.neighbourhood ||
      addr.quarter ||
      addr.city_district ||
      addr.town ||
      addr.village ||
      addr.hamlet ||
      item?.name;

    if (wardLabel) {
      const subParts = [
        addr.city || addr.town || addr.state_district || addr.county || district,
        addr.state || state,
      ].filter(Boolean);

      mapResults.push({
        value: wardLabel,
        label: wardLabel,
        sub: Array.from(new Set(subParts)).join(', ') || item?.display_name,
        lat: item.lat ? Number(item.lat) : undefined,
        lng: item.lon ? Number(item.lon) : undefined,
      });
    }
  }

  if (mapResults.length === 0) {
    const features = await fetchPhoton(searchTerm, 15, signal);
    for (const f of features) {
      const p = f?.properties || {};
      const wardLabel = p.district || p.locality || p.city || p.name;
      if (wardLabel) {
        const coords = f?.geometry?.coordinates;
        const subParts = [p.county || p.city || district, p.state || state].filter(Boolean);
        mapResults.push({
          value: String(wardLabel),
          label: String(wardLabel),
          sub: Array.from(new Set(subParts)).join(', ') || 'Map Data',
          lng: Array.isArray(coords) ? Number(coords[0]) : undefined,
          lat: Array.isArray(coords) ? Number(coords[1]) : undefined,
        });
      }
    }
  }

  const dedupedRemote = dedupeOptions(mapResults);
  if (dedupedRemote.length > 0) queryCache.set(cacheKey, dedupedRemote);
  return dedupeOptions([...localBase, ...dedupedRemote]);
}
