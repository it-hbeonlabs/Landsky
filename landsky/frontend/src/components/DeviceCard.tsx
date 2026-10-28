interface DeviceCardProps {
  id: string;
  name: string;
  status: 'online' | 'warning' | 'error';
  brightness: number;
  power: number;
  gatewayName?: string;
  onClick?: () => void;
}

export function DeviceCard({ id, name, status, brightness, power, gatewayName, onClick }: DeviceCardProps) {
  const isOffline = status === 'error';
  const isLightOn = brightness > 0;

  // Status dot color:
  // - Online & Light ON  -> Sky Blue
  // - Online & Light OFF -> Gray
  // - Offline            -> Red
  const dotColor = isOffline
    ? 'var(--accent-error)'
    : !isLightOn
    ? '#9ca3af'
    : status === 'warning'
    ? 'var(--accent-warning)'
    : 'var(--accent-primary)';

  const color = isOffline
    ? 'var(--accent-error)'
    : status === 'warning'
    ? 'var(--accent-warning)'
    : 'var(--accent-primary)';

  return (
    <div 
      onClick={onClick}
      className={`glass-panel rounded-xl p-5 border glowing-border group relative overflow-hidden ${onClick ? 'cursor-pointer hover:scale-[1.02] transition-transform' : ''}`}
    >
      {/* Glow background */}
      <div className="absolute -inset-10 opacity-0 group-hover:opacity-20 transition-opacity duration-500 blur-2xl" style={{ backgroundColor: dotColor }} />
      
      <div className="flex justify-between items-start mb-4 relative z-10">
        <div>
          <div className="font-bold data-font text-lg">{id}</div>
          <div className="text-xs text-[var(--text-secondary)]">{name}</div>
          {gatewayName && (
            <div className="text-[10px] text-[var(--text-secondary)] bg-black/10 dark:bg-white/10 px-1.5 py-0.5 rounded mt-1 inline-block">
              {gatewayName}
            </div>
          )}
        </div>
        <div className="relative flex h-3 w-3">
          {status === 'online' && isLightOn && <span className="animate-ping absolute inline-flex h-full w-full rounded-full opacity-75" style={{ backgroundColor: dotColor }}></span>}
          <span className="relative inline-flex rounded-full h-3 w-3 shadow-[0_0_8px_currentColor]" style={{ backgroundColor: dotColor, color: dotColor }}></span>
        </div>
      </div>
      
      <div className="space-y-3 relative z-10">
        <div className={`space-y-3 ${status === 'error' ? 'invisible' : ''}`}>
          <div className="flex justify-between items-center text-sm">
            <span className="text-[var(--text-secondary)]">Brightness</span>
            <span className="data-font font-bold">{brightness}%</span>
          </div>
          <div className="h-1.5 w-full bg-black/10 dark:bg-white/10 rounded-full overflow-hidden">
            <div className="h-full rounded-full shadow-[0_0_10px_currentColor]" style={{ width: `${brightness}%`, backgroundColor: color, color }} />
          </div>
        </div>
        
        <div className="flex justify-between items-center text-sm pt-2 border-t border-[var(--panel-border)]">
          <span className="text-[var(--text-secondary)]">Power</span>
          <span className="data-font font-bold">{power} W</span>
        </div>
      </div>
    </div>
  );
}
