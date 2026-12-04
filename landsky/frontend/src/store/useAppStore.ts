import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { createUISlice } from './uiStore';
import { createAuthSlice } from './authStore';
import { createDeviceSlice } from './deviceStore';
import { createGatewaySlice } from './gatewayStore';
import { createProjectSlice } from './projectStore';
import { createAssetSlice } from './assetStore';

import type { Device, District, Nagarpalika, Ward, Gateway, LightAsset, Fault, TelemetrySnapshot, Page } from './types';

// ── Root Store Interface ───────────────────────────────────────────────────
export interface AppState {
  isDarkMode: boolean;
  toggleTheme: () => void;
  sidebarOpen: boolean;
  toggleSidebar: () => void;
  setSidebarOpen: (open: boolean) => void;
  currentPage: Page;
  setCurrentPage: (page: Page, skipHistory?: boolean) => void;

  isAuthenticated: boolean;
  username: string;
  name: string;
  email: string;
  role: string;
  token: string | null;
  refreshToken: string | null;
  login: (user: string, pass: string) => Promise<boolean>;
  register: (userData: any) => Promise<boolean>;
  fetchCurrentUser: () => Promise<void>;
  logout: () => void;

  devices: Device[];
  isLoadingDevices: boolean;
  deviceFetchError: string | null;
  fetchDevices: () => Promise<void>;
  addDevice: (device: Device) => void;
  removeDevice: (id: string) => void;

  districts: District[];
  fetchDistricts: () => Promise<void>;
  addDistrict: (name: string) => Promise<{ success: boolean; error?: string; district?: District }>;
  addLocation: (payload: { state: string; district: string; ward: string; lat?: number; lng?: number }) => Promise<{ success: boolean; error?: string }>;
  selectedDistrictId: string | null;
  setSelectedDistrictId: (id: string | null) => void;

  nagarpalikas: Nagarpalika[];
  selectedNagarpalikaId: string | null;
  setSelectedNagarpalikaId: (id: string | null) => void;

  wards: Ward[];
  selectedWardId: string | null;
  setSelectedWardId: (id: string | null) => void;

  faults: Fault[];
  activeFaultCount: number;
  isLoadingFaults: boolean;
  fetchFaults: () => Promise<void>;
  fetchActiveFaultCount: () => Promise<void>;
  resolveFault: (id: string) => Promise<boolean>;

  gateways: Gateway[];
  selectedGatewayId: string | null;
  setSelectedGatewayId: (id: string | null) => void;
  isLoadingGateways: boolean;
  gatewayFetchError: string | null;
  fetchGateways: () => Promise<void>;
  addGateway: (gateway: Gateway) => void;
  deleteGateway: (id: string) => void;
  telemetryHistory: TelemetrySnapshot[];
  pushTelemetrySnapshot: (snap: TelemetrySnapshot) => void;
  clearTelemetryHistory: () => void;

  lights: LightAsset[];
  selectedLightId: string | null;
  setSelectedLightId: (id: string | null) => void;
}

// ── Store Initialization ───────────────────────────────────────────────────
export const useAppStore = create<AppState>()(
  persist(
    (set, get) => ({
      ...createUISlice(set),
      ...createAuthSlice(set),
      ...createDeviceSlice(set, get),
      ...createGatewaySlice(set),
      ...createProjectSlice(set, get),
      ...createAssetSlice(set),
    }),
    {
      name: 'smartlight-store',
      partialize: (s) => ({
        isDarkMode:       s.isDarkMode,
        telemetryHistory: s.telemetryHistory,
        isAuthenticated:  s.isAuthenticated,
        username:         s.username,
        name:             s.name,
        email:            s.email,
        role:             s.role,
        token:            s.token,
        refreshToken:     s.refreshToken,
      }),
    },
  ),
);