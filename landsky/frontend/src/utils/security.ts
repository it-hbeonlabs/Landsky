import { fetchWithAuth } from './api';

const COMMON_PASSWORDS = new Set([
  'password', 'password123', 'password1234', 'password@123',
  '123456789012', 'qwerty123456', 'admin@123456', 'welcome@2026',
  'landsky@2026', 'landsky123456', 'streetlight123', 'changeme123!',
]);

export function escapeHtml(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
    .replace(/\//g, '&#x2F;');
}

export function validatePasswordStrength(password: string): { valid: boolean; message?: string } {
  if (!password || password.length < 12) {
    return {
      valid: false,
      message: 'Password must be at least 12 characters long.',
    };
  }
  if (password.length > 128) {
    return {
      valid: false,
      message: 'Password cannot exceed 128 characters.',
    };
  }
  if (
    !/[A-Z]/.test(password) ||
    !/[a-z]/.test(password) ||
    !/[0-9]/.test(password) ||
    !/[!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?`~]/.test(password)
  ) {
    return {
      valid: false,
      message: 'Password must include uppercase, lowercase, a number, and a special character.',
    };
  }
  if (COMMON_PASSWORDS.has(password.toLowerCase().trim())) {
    return {
      valid: false,
      message: 'Password is too common. Please choose a stronger password.',
    };
  }
  return { valid: true };
}

export function openAuthenticatedEventSource(
  baseUrl: string,
  onMessage: (event: MessageEvent) => void
): () => void {
  let closed = false;
  let es: EventSource | null = null;

  (async () => {
    try {
      const res = await fetchWithAuth(`${baseUrl}/api/auth/sse-ticket`, { method: 'POST' });
      if (!res.ok || closed) return;
      const data = await res.json().catch(() => null);
      if (!data?.ticket || closed) return;

      es = new EventSource(`${baseUrl}/api/events?ticket=${encodeURIComponent(data.ticket)}`);
      es.onmessage = onMessage;
      es.onerror = () => {
        if (es) {
          es.close();
          es = null;
        }
      };
    } catch {
      // Polling fallback handles updates silently
    }
  })();

  return () => {
    closed = true;
    if (es) {
      es.close();
      es = null;
    }
  };
}
