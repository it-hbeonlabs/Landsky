import { MainLayout } from './layouts/MainLayout';
import { Dashboard } from './pages/Dashboard';
import { Projects } from './pages/Projects';
import { Nagarpalikas } from './pages/Nagarpalikas';
import { Wards } from './pages/Wards';
import { WardDetails } from './pages/WardDetails';
import { Gateways } from './pages/Gateways';
import { GatewayDetails } from './pages/GatewayDetails';
import { Analytics } from './pages/Analytics';
import { Faults } from './pages/Faults';
import { Organization } from './pages/Organization';
import { Team } from './pages/Team';
import { Settings } from './pages/Settings';
import { Login } from './pages/Login';
import { Register } from './pages/Register';
import { useTheme } from './hooks/useTheme';
import { useAppStore } from './store/useAppStore';

import { useEffect, useState } from 'react';

function App() {
  useTheme();
  const isAuthenticated = useAppStore((s) => s.isAuthenticated);
  const currentPage     = useAppStore((s) => s.currentPage);
  const fetchDevices    = useAppStore((s) => s.fetchDevices);
  const fetchGateways   = useAppStore((s) => s.fetchGateways);
  const fetchCurrentUser = useAppStore((s) => s.fetchCurrentUser);
  
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');

  useEffect(() => {
    if (isAuthenticated) {
      fetchCurrentUser();
      fetchDevices();
      fetchGateways();

      // Real-time updates via Server-Sent Events (SSE)
      const serverIp = import.meta.env.VITE_SERVER_IP || (typeof window !== 'undefined' ? `${window.location.protocol}//${window.location.hostname}:5001` : 'http://localhost:5001');
      let es: EventSource | null = null;
      try {
        es = new EventSource(`${serverIp}/api/events`);
        es.onmessage = (event) => {
          try {
            const data = JSON.parse(event.data);
            if (data.type === 'LIGHT_STATUS_CHANGED' || data.type === 'DEVICE_UPDATE') {
              fetchDevices();
            } else if (data.type === 'GATEWAY_STATUS_CHANGED') {
              fetchGateways();
              fetchDevices();
            }
          } catch (_) {}
        };
      } catch (err) {
        console.warn('SSE connection failed, falling back to polling:', err);
      }

      // Fast sync polling (every 3s) so any backend/app changes reflect immediately
      const interval = setInterval(() => {
        fetchDevices();
        fetchGateways();
      }, 3000);

      return () => {
        if (es) es.close();
        clearInterval(interval);
      };
    }
  }, [isAuthenticated, fetchDevices, fetchGateways, fetchCurrentUser]);

  useEffect(() => {
    // Initial page load path mapping
    const path = window.location.pathname.replace('/', '');
    if (path && path !== 'dashboard') {
      useAppStore.getState().setCurrentPage(path as any, true);
    }

    const handlePopState = (event: PopStateEvent) => {
      const state = event.state;
      if (state && state.page) {
        useAppStore.getState().setCurrentPage(state.page, true);
      } else {
        const path = window.location.pathname.replace('/', '');
        useAppStore.getState().setCurrentPage((path || 'dashboard') as any, true);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  if (!isAuthenticated) {
    if (authMode === 'register') {
      return (
        <>
          <div className="cyber-bg"><div className="cyber-grid"></div></div>
          <Register onGoToLogin={() => setAuthMode('login')} />
        </>
      );
    }
    return (
      <>
        <div className="cyber-bg"><div className="cyber-grid"></div></div>
        <Login onGoToRegister={() => setAuthMode('register')} />
      </>
    );
  }

  return (
    <>
      <div className="cyber-bg"><div className="cyber-grid"></div></div>
      <MainLayout>
      {currentPage === 'dashboard' && <Dashboard />}
      {currentPage === 'projects' && <Projects />}
      {currentPage === 'nagarpalikas' && <Nagarpalikas />}
      {currentPage === 'wards' && <Wards />}
      {currentPage === 'wardDetails' && <WardDetails />}
      {currentPage === 'gateways' && <Gateways />}
      {currentPage === 'gatewayDetails' && <GatewayDetails />}
      {currentPage === 'analytics' && <Analytics />}
      {currentPage === 'faults' && <Faults />}
      {currentPage === 'organization' && <Organization />}
      {currentPage === 'team' && <Team />}
      {currentPage === 'settings'  && <Settings />}
    </MainLayout>
    </>
  );
}

export default App;
