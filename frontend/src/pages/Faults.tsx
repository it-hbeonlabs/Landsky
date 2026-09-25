import { useMemo, useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ChevronLeft, X } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export function Faults() {
  const faults = useAppStore((s) => s.faults);
  const resolveFault = useAppStore((s) => s.resolveFault);
  const setCurrentPage = useAppStore((s) => s.setCurrentPage);

  const [activeFault, setActiveFault] = useState<any>(null);

  useEffect(() => {
    useAppStore.getState().fetchFaults();
  }, []);

  const filteredFaults = faults;

  const grouped = useMemo(() => {
    return filteredFaults.reduce((acc: Record<string, typeof faults>, fault) => {
      acc[fault.wardName] = acc[fault.wardName] || [];
      acc[fault.wardName].push(fault);
      return acc;
    }, {});
  }, [filteredFaults]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <h1 className="text-3xl font-bold">Faults</h1>
          <p className="mt-2 text-[var(--text-secondary)]">Manage active fault tickets by project, gateway, priority, and status.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5">
        {Object.keys(grouped).length === 0 ? (
          <div className="glass-panel rounded-3xl border border-dashed border-[var(--panel-border)] p-8 text-center text-[var(--text-secondary)]">
            No faults match the selected filters.
          </div>
        ) : (
          Object.entries(grouped).map(([wardName, wardFaults]) => (
            <div key={wardName} className="glass-panel rounded-3xl border border-[var(--panel-border)] p-5">
              <div className="flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-lg font-bold">Ward: {wardName}</h2>
                  <p className="text-sm text-[var(--text-secondary)]">{wardFaults.length} fault{wardFaults.length !== 1 ? 's' : ''}</p>
                </div>
              </div>

              <div className="mt-4 grid gap-4">
                {wardFaults.map((fault) => (
                  <button
                    key={fault.id}
                    onClick={() => setActiveFault(fault)}
                    className="w-full text-left rounded-3xl border border-[var(--panel-border)] bg-black/5 dark:bg-white/5 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 hover:border-primary transition-colors"
                  >
                    <div className="space-y-2">
                      <div className="text-sm font-bold">{fault.type}</div>
                      <div className="text-xs text-[var(--text-secondary)]">
                        {fault.gatewayId} · {fault.poleId} · {fault.timestamp}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-2 text-xs font-semibold text-[var(--text-secondary)]">
                      <span className="px-2 py-1 rounded-full bg-black/10 border border-[var(--panel-border)]">{fault.priority}</span>
                      <span className="px-2 py-1 rounded-full bg-black/10 border border-[var(--panel-border)]">{fault.status}</span>
                      <span className="px-2 py-1 rounded-full bg-black/10 border border-[var(--panel-border)]">{fault.assignedTo}</span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))
        )}
      </div>

      <AnimatePresence>
        {activeFault && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/70 backdrop-blur-md z-[60] flex items-center justify-end p-4"
          >
            <motion.div
              initial={{ x: 300 }}
              animate={{ x: 0 }}
              exit={{ x: 300 }}
              className="glass-panel w-full max-w-md h-full rounded-l-3xl border border-[var(--panel-border)] overflow-y-auto flex flex-col"
            >
              <div className="flex items-center justify-between p-5 border-b border-[var(--panel-border)]">
                <div>
                  <h2 className="text-xl font-bold">Fault details</h2>
                  <p className="text-sm text-[var(--text-secondary)]">{activeFault.id}</p>
                </div>
                <button onClick={() => setActiveFault(null)} className="p-2 rounded-full bg-black/5 dark:bg-white/5 hover:bg-error/20 text-[var(--text-secondary)] border border-[var(--panel-border)]">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <div className="p-6 space-y-4">
                {[
                  ['Ward', activeFault.wardName],
                  ['Gateway', activeFault.gatewayId],
                  ['Pole', activeFault.poleId],
                  ['Fault Type', activeFault.type],
                  ['Timestamp', activeFault.timestamp],
                  ['Status', activeFault.status],
                  ['Priority', activeFault.priority],
                  ['Assigned To', activeFault.assignedTo],
                ].map(([label, value]) => (
                  <div key={label} className="space-y-1 text-sm">
                    <div className="uppercase tracking-[0.2em] text-[var(--text-secondary)] text-[10px]">{label}</div>
                    <div className="rounded-2xl bg-black/5 dark:bg-white/5 p-4 border border-[var(--panel-border)] font-semibold">{value}</div>
                  </div>
                ))}
                <div className="flex gap-3">
                  <button 
                    onClick={async () => {
                      const success = await resolveFault(activeFault.id);
                      if (success) setActiveFault(null);
                    }}
                    className="flex-1 px-4 py-3 rounded-2xl bg-green-500/15 text-green-400 border border-green-400/30 hover:bg-green-500/30 transition-colors"
                  >
                    Resolve
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
