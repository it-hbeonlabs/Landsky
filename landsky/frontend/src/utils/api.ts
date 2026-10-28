import { useAppStore } from '../store/useAppStore';

const SERVER_IP = import.meta.env.VITE_SERVER_IP || (typeof window !== 'undefined' ? `${window.location.protocol}//${window.location.hostname}:5001` : 'http://localhost:5001');

let activeRefreshPromise: Promise<string | null> | null = null;

async function refreshAuthTokens(): Promise<string | null> {
  if (activeRefreshPromise) {
    return activeRefreshPromise;
  }

  activeRefreshPromise = (async () => {
    const store = useAppStore.getState();
    const refreshToken = store.refreshToken;
    if (!refreshToken) return null;

    try {
      const refreshResponse = await fetch(`${SERVER_IP}/api/auth/refresh`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh_token: refreshToken })
      });

      if (refreshResponse.ok) {
        const data = await refreshResponse.json();
        const newToken = data.access_token;
        const newRefreshToken = data.refresh_token;

        useAppStore.setState({ token: newToken, refreshToken: newRefreshToken });
        return newToken;
      } else {
        store.logout();
        return null;
      }
    } catch {
      store.logout();
      return null;
    } finally {
      activeRefreshPromise = null;
    }
  })();

  return activeRefreshPromise;
}

/**
 * A wrapper around fetch that automatically handles Authorization headers
 * and seamlessly retries with a new Access Token if a 401 Unauthorized occurs
 * and a Refresh Token is available.
 */
export async function fetchWithAuth(url: string, options: RequestInit = {}): Promise<Response> {
  const store = useAppStore.getState();
  const token = store.token;
  
  // 1. Set initial auth header
  const headers = new Headers(options.headers || {});
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  
  // 2. Perform original request
  let response = await fetch(url, { ...options, headers });
  
  // 3. Check for 401 Unauthorized
  if (response.status === 401) {
    const newToken = await refreshAuthTokens();
    if (newToken) {
      headers.set('Authorization', `Bearer ${newToken}`);
      response = await fetch(url, { ...options, headers });
    }
  }
  
  return response;
}
