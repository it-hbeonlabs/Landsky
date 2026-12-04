import { useEffect, useMemo, useState } from 'react';
import { Layers, Plus, Search, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import { AddLocationModal } from '../components/AddLocationModal';

export function Projects() {
  const districts = useAppStore((s) => s.districts);
  const fetchDistricts = useAppStore((s) => s.fetchDistricts);
  const setSelectedDistrictId = useAppStore((s) => s.setSelectedDistrictId);
  const setCurrentPage = useAppStore((s) => s.setCurrentPage);

  const [query, setQuery] = useState('');
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);

  useEffect(() => {
    fetchDistricts().catch(() => {});
  }, [fetchDistricts]);

  const filteredDistricts = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return districts;
    return districts.filter((district) =>
      district.name.toLowerCase().includes(q)
    );
  }, [districts, query]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <h1 className="text-3xl font-bold">Districts</h1>
          <p className="mt-2 text-[var(--text-secondary)]">Districts: {districts.length}</p>
        </div>

        <div className="flex items-center gap-3 w-full md:w-auto md:flex-1 md:max-w-lg md:justify-end">
          <button
            type="button"
            onClick={() => setIsAddModalOpen(true)}
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-full bg-blue-600 text-white text-sm font-semibold hover:bg-blue-500 transition-all shadow-md shadow-blue-500/20 active:scale-95 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add</span>
          </button>
          <div className="flex items-center bg-black/10 dark:bg-white/10 rounded-full px-4 py-2.5 border border-[var(--panel-border)] flex-1 md:max-w-md">
            <Search className="w-4 h-4 text-[var(--text-secondary)] mr-2 shrink-0" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search district..."
              className="bg-transparent border-none outline-none w-full text-sm text-[var(--text-primary)] placeholder-[var(--text-secondary)]"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery('')}
                className="ml-2 text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors"
                aria-label="Clear search"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6">
        {filteredDistricts.length === 0 ? (
          <div className="xl:col-span-2 glass-panel rounded-3xl border border-dashed border-[var(--panel-border)] p-8 text-center text-sm text-[var(--text-secondary)]">
            No districts match your search.
          </div>
        ) : (
          filteredDistricts.map((district) => (
            <button
              key={district.id}
              onClick={() => {
                setSelectedDistrictId(district.id);
                setCurrentPage('nagarpalikas'); // Reroutes to Nagarpalikas view
              }}
              className="glass-panel rounded-3xl p-6 border glowing-border text-left hover:scale-[1.01] transition-transform"
            >
              <div className="flex items-start justify-between gap-4">
                <div className="space-y-2">
                  <div className="text-xs uppercase tracking-widest text-[var(--text-secondary)]">District</div>
                  <h2 className="text-xl font-bold leading-tight">{district.name}</h2>
                  <div className="text-sm text-[var(--text-secondary)]">Status: {district.status}</div>
                </div>
                <div className="rounded-full bg-primary/10 border border-primary/30 text-primary p-3">
                  <Layers className="w-5 h-5" />
                </div>
              </div>

              <div className="mt-6 grid grid-cols-2 gap-4 text-sm text-[var(--text-secondary)]">
                <div className="rounded-2xl bg-black/5 dark:bg-white/5 p-4 border border-[var(--panel-border)]">
                  <div className="text-xs uppercase tracking-widest">Nagarpalikas</div>
                  <div className="mt-2 text-xl font-bold data-font">{district.nagarpalikaCount}</div>
                </div>
                <div className="rounded-2xl bg-black/5 dark:bg-white/5 p-4 border border-[var(--panel-border)]">
                  <div className="text-xs uppercase tracking-widest">Wards</div>
                  <div className="mt-2 text-xl font-bold data-font">{district.wardCount}</div>
                </div>
                <div className="rounded-2xl bg-black/5 dark:bg-white/5 p-4 border border-[var(--panel-border)]">
                  <div className="text-xs uppercase tracking-widest">Gateways</div>
                  <div className="mt-2 text-xl font-bold data-font">{district.gatewayCount}</div>
                </div>
                <div className="rounded-2xl bg-black/5 dark:bg-white/5 p-4 border border-[var(--panel-border)]">
                  <div className="text-xs uppercase tracking-widest">Lights</div>
                  <div className="mt-2 text-xl font-bold data-font">{district.lightCount}</div>
                </div>
              </div>
            </button>
          ))
        )}
      </div>

      <AddLocationModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
      />
    </div>
  );
}
