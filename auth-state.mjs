export function readAuthState(url) {
  const hash = new URLSearchParams(url.hash.slice(1));
  const query = url.searchParams;
  if (hash.has('error') || query.has('error')) return { mode: 'expired' };
  const type = hash.get('type') || query.get('type');
  const accessToken = hash.get('access_token');
  if (type === 'recovery' && accessToken) return { mode: 'recovery', accessToken };
  if (type === 'signup' && accessToken) return { mode: 'confirmation', accessToken };
  return { mode: 'request' };
}

export function passwordError(password, confirmation) {
  if (password.length < 12) return '새 비밀번호는 12자 이상 입력해 주세요.';
  if (password !== confirmation) return '두 비밀번호가 일치하지 않습니다.';
  return '';
}

export async function authRequest(path, { method = 'GET', body, token, signal } = {}) {
  const headers = { apikey: PUBLIC_KEY, 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(`${AUTH_URL}${path}`, {
    method, headers, body: body ? JSON.stringify(body) : undefined,
    signal, credentials: 'omit', cache: 'no-store', redirect: 'error',
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    const error = new Error('Authentication request failed');
    error.status = response.status;
    error.code = data.code || data.error_code;
    throw error;
  }
  return data;
}

export const AUTH_URL = 'https://yjqybxxrmauoxykfbpbw.supabase.co/auth/v1';
// Publishable client key only. Never put a secret or service-role key here.
const PUBLIC_KEY = 'sb_publishable_8CEcE7ciLjWJrCgfQX8RBw_C4UuR3H7';
