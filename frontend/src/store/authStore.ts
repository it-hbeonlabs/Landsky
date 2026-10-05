const SERVER_IP = import.meta.env.VITE_SERVER_IP || (typeof window !== 'undefined' ? `${window.location.protocol}//${window.location.hostname}:5001` : 'http://localhost:5001');

export const createAuthSlice = (set: any) => ({
  isAuthenticated: false,
  username: '',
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
        set({ 
          isAuthenticated: true, 
          username: data.user.email, 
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
  logout: () => set({ isAuthenticated: false, username: '', role: '', token: null, refreshToken: null, currentPage: 'dashboard' as any }),
});