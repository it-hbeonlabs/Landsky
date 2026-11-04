import { SERVER_IP } from '../config/endpoints';


const formatDisplayName = (user: any): string => {
  if (!user) return '';
  const fullName = [user.first_name, user.last_name]
    .filter(Boolean)
    .map((s: any) => String(s).trim())
    .filter(Boolean)
    .join(' ');
  if (fullName) return fullName;
  if (user.username && String(user.username).trim()) return String(user.username).trim();
  if (user.name && String(user.name).trim()) return String(user.name).trim();
  if (user.email && user.email.includes('@')) return user.email.split('@')[0];
  return user.email || '';
};

export const createAuthSlice = (set: any) => ({
  isAuthenticated: false,
  username: '',
  name: '',
  email: '',
  role: '',
  token: null,
  refreshToken: null,
  login: async (user: string, pass: string) => {
    try {
      const response = await fetch(`${SERVER_IP}/api/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user, password: pass })
      });
      if (response.ok) {
        const data = await response.json();
        const displayName = formatDisplayName(data.user);
        set({ 
          isAuthenticated: true, 
          username: displayName || data.user.email,
          name: displayName,
          email: data.user.email || '',
          role: data.user.role || 'user',
          token: data.access_token || data.token,
          refreshToken: data.refresh_token || data.refreshToken,
          currentPage: 'dashboard' as any 
        });
        return true;
      }
      
      const errData = await response.json().catch(() => ({}));
      throw new Error(errData.error || 'Invalid credentials');
    } catch (error: any) {
      console.error("Login failed:", error);
      throw new Error(error.message === 'Failed to fetch' ? 'Network error: Cannot reach server.' : error.message || 'Login failed');
    }
  },
  fetchCurrentUser: async () => {
    try {
      const { fetchWithAuth } = await import('../utils/api');
      const response = await fetchWithAuth(`${SERVER_IP}/api/auth/me`);
      if (response.ok) {
        const userData = await response.json();
        const displayName = formatDisplayName(userData);
        set({
          name: displayName,
          username: displayName || userData.email,
          email: userData.email || '',
          role: userData.role || 'user',
        });
      }
    } catch (err) {
      console.warn("Failed to fetch current user profile:", err);
    }
  },
  register: async (userData: any) => {
    try {
      const response = await fetch(`${SERVER_IP}/api/auth/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(userData)
      });
      if (response.ok) {
        // Do NOT log the user in immediately. They are pending approval.
        return true;
      }
      return false;
    } catch (error) {
      console.error("Registration failed:", error);
      return false;
    }
  },
  logout: async () => {
    try {
      const state = (await import('./useAppStore')).useAppStore.getState();
      const currentRefresh = state.refreshToken;
      const currentToken = state.token;
      if (currentRefresh) {
        const headers: Record<string, string> = { 'Content-Type': 'application/json' };
        if (currentToken) headers['Authorization'] = `Bearer ${currentToken}`;
        fetch(`${SERVER_IP}/api/auth/logout`, {
          method: 'POST',
          headers,
          body: JSON.stringify({ refresh_token: currentRefresh })
        }).catch(() => {});
      }
    } catch (_) {}
    set({ isAuthenticated: false, username: '', name: '', email: '', role: '', token: null, refreshToken: null, currentPage: 'dashboard' as any });
  },
});