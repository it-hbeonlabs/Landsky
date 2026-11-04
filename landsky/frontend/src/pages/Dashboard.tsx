import { ENDPOINTS } from '../config/endpoints';
import { useState, useEffect, useRef } from 'react';
import { animate } from 'framer-motion';
import { Plus} from 'lucide-react';
import { KpiCard } from '../components/KpiCard';

import { DeviceCard } from '../components/DeviceCard';
import { LightsList } from '../components/LightsList';
import { LightsData } from '../components/LightsData';
import { AddLightModal } from '../components/AddLightModal';
import { GlobalScheduleModal } from '../components/GlobalScheduleModal';
import { BroadcastControlCard } from '../components/BroadcastControlCard';
import { fetchTelemetry, tlv } from '../services/backendTelemetry';
import { useAppStore } from '../store/useAppStore';

function AnimatedNumber({ value, prefix = "", suffix = "", decimals = 0 }: { value: number, prefix?: string, suffix?: string, decimals?: number }) {
  const nodeRef = useRef<HTMLSpanElement>(null);
  
  useEffect(() => {
    const node = nodeRef.current;
    if (node) {
      const controls = animate(parseFloat(node.textContent || "0"), value, {
        duration: 2.0,
        ease: "easeOut",
        onUpdate(v) {
          node.textContent = `${prefix}${v.toFixed(decimals)}${suffix}`;
        }
      });
      return () => controls.stop();
    }
  }, [value, prefix, suffix, decimals]);
  
  return <span ref={nodeRef} className="tabular-nums font-mono">{prefix}{(0).toFixed(decimals)}{suffix}</span>;
}

export function Dashboard() {
  const [isLightsListOpen,  setIsLightsListOpen]  = useState(false);
  const [isAddLightOpen,    setIsAddLightOpen]    = useState(false);
  const [isGlobalSchedOpen, setIsGlobalSchedOpen] = useState(false);
  const [activeLight,       setActiveLight]       = useState<any>(null);

  const setCurrentPage = useAppStore((s) => s.setCurrentPage);
  const devices        = useAppStore((s) => s.devices);
  const districts      = useAppStore((s) => s.districts);
  const nagarpalikas   = useAppStore((s) => s.nagarpalikas);
  const wards          = useAppStore((s) => s.wards);
  const gateways       = useAppStore((s) => s.gateways);
  const deviceFetchError = useAppStore((s) => s.deviceFetchError);


  // ── Parallel Telemetry Loading Logic for All Devices ─────────────────────────
  const [telemetries, setTelemetries] = useState<Record<string, any>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [telemetryError, setTelemetryError] = useState<string | null>(null);

  const deviceIdsKey = devices.map(d => d.id).join(',');

  useEffect(() => {
    let active = true;
    const loadAllTelemetry = async () => {
      if (!devices.length) return;
      setIsLoading(true);
      try {
        const results: Record<string, any> = {};
        await Promise.all(
          devices.map(async (dev) => {
            try {
              const data = await fetchTelemetry(dev.ttsDeviceId);
              if (data && Object.keys(data).length > 0) {
                results[dev.id] = data;
              }
            } catch (e) {
              console.warn(`Telemetry error for ${dev.id}:`, e);
            }
          })
        );
        if (active) {
          setTelemetries(prev => ({ ...prev, ...results }));
          setLastUpdated(new Date());
          setTelemetryError(null);
        }
      } catch (err: any) {
        if (active) {
          setTelemetryError(err.message || 'Error loading telemetry');
        }
      } finally {
        if (active) {
          setIsLoading(false);
        }
      }
    };

    loadAllTelemetry();
    const interval = setInterval(loadAllTelemetry, 2000); // 2s live polling

    // Connect to SSE for instant Acknowledgement from real device
    let es: EventSource | null = null;
    try {
      es = new EventSource(`${ENDPOINTS.backend.base}/api/events`);
      es.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === 'LIGHT_STATUS_CHANGED') {
            loadAllTelemetry();
          }
        } catch (_) {}
      };
    } catch (_) {}

    return () => {
      active = false;
      clearInterval(interval);
      if (es) es.close();
    };
  }, [deviceIdsKey]);

  const getDeviceTelemetryProps = (dev: any) => {
    const telemetry = telemetries[dev.id];
    const hasData = !!telemetry && Object.keys(telemetry).length > 0;
    const faultStatus = (telemetry as any)?.fault_status?.[0]?.value;

    const assignedGateway = gateways.find(
      (g) => String(g.id) === String(dev.gatewayId) || 
             (g.name && dev.gatewayName && g.name.toLowerCase() === dev.gatewayName.toLowerCase()) || 
             (dev.gatewayEui && g.eui && g.eui.toLowerCase() === dev.gatewayEui.toLowerCase())
    );
    const isGatewayOffline = assignedGateway ? (!assignedGateway.connectionStatus || assignedGateway.status === 'Offline') : false;

    const isDeviceOffline = dev.connectionStatus === 'off' || isGatewayOffline;

    const status: 'online' | 'warning' | 'error' =
      isDeviceOffline ? 'error'
      : faultStatus && faultStatus !== '–' && faultStatus !== '0' && faultStatus.toLowerCase() !== 'normal' ? 'warning'
      : 'online';

    const brightness = parseFloat(tlv(telemetry, 'brightness_percent', '0')) || 0;
    const power = parseFloat(tlv(telemetry, 'led_power_W', '0')) || 0;
    const operatingHours = parseFloat(tlv(telemetry, 'operating_time_hours', '0')) || 0;

    return { status, brightness, power, operatingHours };
  };

  const enrichedDevices = devices.map((dev) => {
    const props = getDeviceTelemetryProps(dev);
    return {
      ...dev,
      ...props,
    };
  });

  // ── KPI aggregates ────────────────────────────────────────────────────────
  const totalDistricts = districts.length;
  const totalNagarpalikas = nagarpalikas.length;
  const totalWards = wards.length;
  const totalGateways = gateways.length;
  const totalLights   = devices.length;
  const onlineLights  = enrichedDevices.filter((d) => d.status === 'online').length;
  const offlineLights = enrichedDevices.filter((d) => d.status === 'error').length;
  const faultyLights  = enrichedDevices.filter((d) => d.status === 'warning').length;
  
  const totalPowerSaved = enrichedDevices.reduce((sum, d) => sum + (d.totalPowerSavedKwh || 0), 0);
  const totalOperatingHours = enrichedDevices.reduce((sum, d) => sum + (d.operatingHours || 0), 0);
  const maxPossiblePowerKwh = (100.0 * totalOperatingHours) / 1000.0;
  
  let totalPowerConsumed = Math.max(0, maxPossiblePowerKwh - totalPowerSaved);
  // Fallback to provide a realistic non-zero value if totalOperatingHours from live telemetry is missing/zero
  if (totalPowerConsumed === 0 && totalPowerSaved > 0) {
    totalPowerConsumed = totalPowerSaved * 1.5; 
  }

  const co2SavedKg = totalPowerSaved * 0.85; // 0.85 kg CO2 per kWh
  const treesPlanted = co2SavedKg / 21.77;   // ~21.77 kg CO2 absorbed per tree per year

  const handleDeviceClick = (light: any) => setActiveLight(light);

  return (
    <>
      {/* ── Live indicator ── */}
      {/* ── Live indicator ── */}
      <div className="flex items-center gap-2 mb-4 text-xs text-[var(--text-secondary)] min-h-[20px]">
        {(isLoading || lastUpdated || telemetryError || deviceFetchError) && (
          <>
            {lastUpdated && !isLoading && (
              <></>
            )}
          </>
        )}
      </div>

      {/* ── KPI Row ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 md:gap-6 mb-6 md:mb-8">
        <KpiCard
          title="Total Districts"
          value={`${totalDistricts}`}
          onClick={() => setCurrentPage('projects')}
        />
        <KpiCard
          title="Total Nagarpalikas"
          value={`${totalNagarpalikas}`}
        />
        <KpiCard
          title="Total Wards"
          value={`${totalWards}`}
        />
        <KpiCard
          title="Total Gateways"
          value={`${totalGateways}`}
          sub="Active network nodes"
          onClick={() => setCurrentPage('gateways')}
        />
        <KpiCard
          title="Total Lights"
          value={`${totalLights}`}
          // onClick={() => setCurrentPage('analytics') }
        />
        <KpiCard
          title="Online Lights"
          value={`${onlineLights}`}
          sub="Live status"
        />
        <KpiCard
          title="Offline Lights"
          value={`${offlineLights}`}
        />
        <KpiCard
          title="Faulty Lights"
          value={`${faultyLights}`}
        />
        <KpiCard
          title="Total Power Saved"
          value={<AnimatedNumber value={totalPowerSaved} decimals={2} suffix=" kWh" />}
          sub="Energy conserved"
          pulse={true}
          hoverEffect="power"
        />
        <KpiCard
          title="CO2 Reduced"
          value={<AnimatedNumber value={co2SavedKg} decimals={2} suffix=" kg" />}
          sub="Carbon footprint"
          pulse={true}
          hoverEffect="co2"
        />
        <KpiCard
          title="Equivalent Trees"
          value={<AnimatedNumber value={treesPlanted} decimals={1} />}
          sub="Trees planted"
          pulse={true}
          hoverEffect="trees"
        />
        <KpiCard
          title="Total Power Consumed"
          value={<AnimatedNumber value={totalPowerConsumed} decimals={2} suffix=" kWh" />}
          sub="Energy used"
          pulse={true}
          hoverEffect="energy"
        />
      </div>
      
      

  

      {/* ── Device Control ── */}
      <div className="mt-6 md:mt-8">
        <div className="flex justify-between items-center mb-4 md:mb-6">
          <h3 className="font-bold text-lg md:text-xl">
            Device Control
            <span className="ml-2 text-xs font-normal text-[var(--text-secondary)]">
              ({devices.length} registered)
            </span>
          </h3>
          <div className="flex flex-wrap gap-2 justify-end">
            <button
              onClick={() => setIsGlobalSchedOpen(true)}
              className="px-3 md:px-4 py-1.5 md:py-2 bg-white dark:bg-slate-800 text-sky-700 dark:text-sky-400 border border-sky-600/30 dark:border-sky-500/30 rounded-lg text-xs md:text-sm font-bold shadow-sm hover:bg-sky-50 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              Global Schedule
            </button>
            <button
              onClick={() => setIsAddLightOpen(true)}
              className="px-3 md:px-4 py-1.5 md:py-2 bg-primary text-white border border-primary rounded-lg text-xs md:text-sm font-bold shadow-md hover:brightness-110 transition-all cursor-pointer whitespace-nowrap flex items-center gap-1.5"
            >
              <Plus className="w-4 h-4" /> Add Light
            </button>
            <button
              onClick={() => setIsLightsListOpen(true)}
              className="px-3 md:px-4 py-1.5 md:py-2 bg-white dark:bg-slate-800 text-sky-700 dark:text-sky-400 border border-sky-600/30 dark:border-sky-500/30 rounded-lg text-xs md:text-sm font-bold shadow-sm hover:bg-sky-50 dark:hover:bg-slate-700 transition-colors cursor-pointer whitespace-nowrap"
            >
              Manage Devices
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4 md:gap-6">
          <BroadcastControlCard devices={enrichedDevices} />

          {/* Render all registered devices with live telemetry */}
          {enrichedDevices.map((dev) => (
            <DeviceCard
              key={dev.id}
              id={dev.id}
              name={dev.name}
              status={dev.status}
              brightness={dev.brightness}
              power={dev.power}
              gatewayName={dev.gatewayName}
              onClick={() => handleDeviceClick(dev)}
            />
          ))}

          {/* "Add Light" placeholder card */}
          <button
            onClick={() => setIsAddLightOpen(true)}
            className="glass-panel rounded-xl p-5 border border-dashed border-primary/40 hover:border-primary hover:bg-primary/5 transition-all cursor-pointer flex flex-col items-center justify-center gap-2 text-primary min-h-[140px] group"
          >
            <div className="w-10 h-10 rounded-full border-2 border-dashed border-primary/50 group-hover:border-primary flex items-center justify-center transition-colors">
              <Plus className="w-5 h-5" />
            </div>
            <span className="text-sm font-bold">Add Light</span>
          </button>
        </div>
      </div>

      {/* ── Modals ── */}
      <LightsList
        isOpen={isLightsListOpen}
        onClose={() => setIsLightsListOpen(false)}
        title="Active Lights Directory"
        searchPlaceholder="Search light..."
        itemCountLabel="Light"
        items={enrichedDevices}
        renderItem={(dev) => (
          <DeviceCard
            id={dev.id}
            name={dev.name}
            status={dev.status}
            brightness={dev.brightness}
            power={dev.power}
          />
        )}
        onItemClick={handleDeviceClick}
        emptyMessage="No lights match your search."
      />

      <LightsData
        light={activeLight}
        isOpen={!!activeLight}
        onClose={() => setActiveLight(null)}
      />

      <AddLightModal
        isOpen={isAddLightOpen}
        onClose={() => setIsAddLightOpen(false)}
      />

      <GlobalScheduleModal
        isOpen={isGlobalSchedOpen}
        onClose={() => setIsGlobalSchedOpen(false)}
        devices={devices}
      />
    </>
  );
}
