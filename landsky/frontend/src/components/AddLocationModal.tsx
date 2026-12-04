import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, Loader2, Plus, Search, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import {
  searchStatesFromMap,
  searchDistrictsFromMap,
  searchWardsFromMap,
  type MapLocationOption,
} from '../services/mapLocationService';

interface MapSearchDropdownProps {
  label: string;
  placeholder: string;
  searchPlaceholder: string;
  value: string;
  options: MapLocationOption[];
  loading: boolean;
  disabled?: boolean;
  searchQuery: string;
  onSearchChange: (q: string) => void;
  onSelect: (option: MapLocationOption) => void;
  allowCustomFallback?: boolean;
}

function MapSearchDropdown({
  label,
  placeholder,
  searchPlaceholder,
  value,
  options,
  loading,
  disabled = false,
  searchQuery,
  onSearchChange,
  onSelect,
  allowCustomFallback = true,
}: MapSearchDropdownProps) {
  const [open, setOpen] = useState(false);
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

  const trimmedQuery = searchQuery.trim();
  const hasExactMatch = options.some(
    (o) => o.label.toLowerCase() === trimmedQuery.toLowerCase()
  );

  return (
    <div ref={containerRef} className="relative">
      <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--text-secondary)] mb-1.5">
        {label}
      </label>
      <button
        type="button"
        disabled={disabled}
        onClick={() => !disabled && setOpen((prev) => !prev)}
        className="w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl bg-black/5 dark:bg-white/5 border border-[var(--panel-border)] focus:border-blue-500 focus:outline-none text-sm text-left text-[var(--text-primary)] disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <span className={`truncate ${value ? 'font-medium text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'}`}>
          {value || placeholder}
        </span>
        <ChevronDown className={`w-4 h-4 shrink-0 text-[var(--text-secondary)] transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="absolute left-0 right-0 mt-1.5 z-[70] rounded-xl bg-[var(--bg-color)] border border-[var(--panel-border)] shadow-2xl overflow-hidden">
          <div className="flex items-center gap-2 px-3 py-2 border-b border-[var(--panel-border)]">
            <Search className="w-4 h-4 text-[var(--text-secondary)] shrink-0" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              autoFocus
              className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder-[var(--text-secondary)] focus:outline-none"
            />
            {loading ? (
              <Loader2 className="w-4 h-4 text-blue-500 animate-spin shrink-0" />
            ) : searchQuery ? (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            ) : null}
          </div>

          <ul className="max-h-52 overflow-y-auto divide-y divide-[var(--panel-border)]">
            {options.length === 0 && !loading && !(allowCustomFallback && trimmedQuery) ? (
              <li className="px-3 py-3 text-xs text-[var(--text-secondary)] text-center">
                No map results found. Try typing a name.
              </li>
            ) : (
              options.map((opt) => {
                const isSelected = opt.label.toLowerCase() === value.toLowerCase();
                return (
                  <li key={`${opt.value}-${opt.sub || ''}`}>
                    <button
                      type="button"
                      onClick={() => {
                        onSelect(opt);
                        setOpen(false);
                      }}
                      className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left text-sm hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className={`truncate ${isSelected ? 'text-blue-500 font-semibold' : 'text-[var(--text-primary)]'}`}>
                          {opt.label}
                        </div>
                        {opt.sub && (
                          <div className="text-xs text-[var(--text-secondary)] truncate">{opt.sub}</div>
                        )}
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-blue-500 shrink-0" />}
                    </button>
                  </li>
                );
              })
            )}

            {allowCustomFallback && trimmedQuery && !hasExactMatch && (
              <li>
                <button
                  type="button"
                  onClick={() => {
                    onSelect({ value: trimmedQuery, label: trimmedQuery, sub: 'Selected location' });
                    setOpen(false);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left text-sm text-blue-500 font-medium hover:bg-black/5 dark:hover:bg-white/5 transition-colors"
                >
                  <span className="truncate">Use &ldquo;{trimmedQuery}&rdquo;</span>
                  <Plus className="w-4 h-4 shrink-0" />
                </button>
              </li>
            )}
          </ul>
        </div>
      )}
    </div>
  );
}

interface AddLocationModalProps {
  isOpen: boolean;
  onClose: () => void;
}

function AddLocationModalContent({ onClose }: { onClose: () => void }) {
  const districts = useAppStore((s) => s.districts);
  const nagarpalikas = useAppStore((s) => s.nagarpalikas);
  const allWards = useAppStore((s) => s.wards);
  const addLocation = useAppStore((s) => s.addLocation);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const [selectedState, setSelectedState] = useState('');
  const [selectedDistrict, setSelectedDistrict] = useState('');
  const [selectedWard, setSelectedWard] = useState('');
  const [selectedCoords, setSelectedCoords] = useState<{ lat?: number; lng?: number }>({});

  const [stateSearch, setStateSearch] = useState('');
  const [stateOptions, setStateOptions] = useState<MapLocationOption[]>([]);
  const [loadingStates, setLoadingStates] = useState(false);

  const [districtSearch, setDistrictSearch] = useState('');
  const [districtOptions, setDistrictOptions] = useState<MapLocationOption[]>([]);
  const [loadingDistricts, setLoadingDistricts] = useState(false);

  const [wardSearch, setWardSearch] = useState('');
  const [wardOptions, setWardOptions] = useState<MapLocationOption[]>([]);
  const [loadingWards, setLoadingWards] = useState(false);

  // Search States from map data
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingStates(true);
      try {
        const results = await searchStatesFromMap(stateSearch, controller.signal);
        if (!controller.signal.aborted) setStateOptions(results);
      } finally {
        if (!controller.signal.aborted) setLoadingStates(false);
      }
    }, stateSearch.trim() ? 280 : 0);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [stateSearch]);

  // Search Districts from map data
  useEffect(() => {
    if (!selectedState && !districtSearch.trim()) {
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingDistricts(true);
      try {
        const results = await searchDistrictsFromMap(selectedState, districtSearch, controller.signal);
        if (!controller.signal.aborted) setDistrictOptions(results);
      } finally {
        if (!controller.signal.aborted) setLoadingDistricts(false);
      }
    }, districtSearch.trim() ? 280 : 0);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [selectedState, districtSearch]);

  const knownWardsForDistrict = useMemo(() => {
    if (!selectedDistrict) return [];
    const dist = districts.find((d) => d.name.toLowerCase() === selectedDistrict.toLowerCase());
    if (!dist) return [];
    const npIds = new Set(nagarpalikas.filter((n) => n.districtId === dist.id).map((n) => n.id));
    return allWards.filter((w) => npIds.has(w.nagarpalikaId)).map((w) => w.name);
  }, [selectedDistrict, districts, nagarpalikas, allWards]);

  // Search Wards from map data
  useEffect(() => {
    if (!selectedDistrict && !wardSearch.trim()) {
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoadingWards(true);
      try {
        const results = await searchWardsFromMap(
          selectedState,
          selectedDistrict,
          wardSearch,
          knownWardsForDistrict,
          controller.signal
        );
        if (!controller.signal.aborted) setWardOptions(results);
      } finally {
        if (!controller.signal.aborted) setLoadingWards(false);
      }
    }, wardSearch.trim() ? 300 : 50);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [selectedState, selectedDistrict, wardSearch, knownWardsForDistrict]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedState.trim()) {
      setActionError('Please select a state.');
      return;
    }
    if (!selectedDistrict.trim()) {
      setActionError('Please select a district.');
      return;
    }
    if (!selectedWard.trim()) {
      setActionError('Please select a ward.');
      return;
    }

    setIsSubmitting(true);
    setActionError(null);

    try {
      const result = await addLocation({
        state: selectedState,
        district: selectedDistrict,
        ward: selectedWard,
        lat: selectedCoords.lat,
        lng: selectedCoords.lng,
      });
      if (!result.success) {
        setActionError(result.error || 'Failed to add location.');
        return;
      }
      onClose();
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-sm p-4"
      onClick={() => !isSubmitting && onClose()}
    >
      <div
        className="glass-panel w-full max-w-md rounded-2xl border border-[var(--panel-border)] p-6 shadow-2xl relative"
        onClick={(e) => e.stopPropagation()}
      >
        <h3 className="text-xl font-bold mb-1">Add Location</h3>
        <p className="text-xs text-[var(--text-secondary)] mb-4">
          Search and select your project location.
        </p>

        {actionError && (
          <div className="mb-4 p-3 rounded-xl bg-red-500/10 text-red-500 text-xs font-medium border border-red-500/20">
            {actionError}
          </div>
        )}

        <form onSubmit={handleAddSubmit} className="space-y-4">
          <MapSearchDropdown
            label="State *"
            placeholder="Select State"
            searchPlaceholder="Search state from map..."
            value={selectedState}
            options={stateOptions}
            loading={loadingStates}
            searchQuery={stateSearch}
            onSearchChange={setStateSearch}
            onSelect={(opt) => {
              setSelectedState(opt.label);
              setSelectedDistrict('');
              setSelectedWard('');
              setSelectedCoords({});
              setDistrictSearch('');
              setWardSearch('');
              setDistrictOptions([]);
              setWardOptions([]);
              if (actionError) setActionError(null);
            }}
          />

          <MapSearchDropdown
            label="District *"
            placeholder={selectedState ? 'Select District' : 'Select District'}
            searchPlaceholder="Search district from map..."
            value={selectedDistrict}
            options={districtOptions}
            loading={loadingDistricts}
            disabled={!selectedState}
            searchQuery={districtSearch}
            onSearchChange={setDistrictSearch}
            onSelect={(opt) => {
              setSelectedDistrict(opt.label);
              setSelectedWard('');
              setSelectedCoords({ lat: opt.lat, lng: opt.lng });
              setWardSearch('');
              setWardOptions([]);
              if (actionError) setActionError(null);
            }}
          />

          <MapSearchDropdown
            label="Ward *"
            placeholder={selectedDistrict ? 'Select Ward' : 'Select Ward'}
            searchPlaceholder="Search ward from map..."
            value={selectedWard}
            options={wardOptions}
            loading={loadingWards}
            disabled={!selectedDistrict}
            searchQuery={wardSearch}
            onSearchChange={setWardSearch}
            onSelect={(opt) => {
              setSelectedWard(opt.label);
              if (opt.lat !== undefined && opt.lng !== undefined) {
                setSelectedCoords({ lat: opt.lat, lng: opt.lng });
              }
              if (actionError) setActionError(null);
            }}
          />

          <div className="flex justify-center pt-2">
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-2 rounded-xl text-sm font-semibold bg-blue-600 text-white hover:bg-blue-500 transition-colors disabled:opacity-50 min-w-[110px] text-center"
            >
              {isSubmitting ? 'Adding...' : 'Add'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

export function AddLocationModal({ isOpen, onClose }: AddLocationModalProps) {
  if (!isOpen) return null;
  return <AddLocationModalContent onClose={onClose} />;
}
