// Tiny fetch wrapper. Errors carry the server's rule code (e.g. "slot_full") so screens can translate it.
export class ApiError extends Error {
  constructor(code, status) {
    super(code);
    this.code = code;
    this.status = status;
  }
}

export function getToken() {
  return localStorage.getItem('token');
}

export async function api(path, { method = 'GET', body } = {}) {
  const headers = { 'content-type': 'application/json' };
  const token = getToken();
  if (token) headers.authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new ApiError('network', 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error ?? 'server_error', res.status);
  return data;
}

export const todayYmd = () => new Date().toLocaleDateString('sv'); // YYYY-MM-DD in local time
export const addDaysYmd = (ymd, n) => {
  const d = new Date(`${ymd}T12:00:00`);
  d.setDate(d.getDate() + n);
  return d.toLocaleDateString('sv');
};
export const waLink = (phone) => `https://wa.me/972${String(phone).replace(/^0/, '')}`;
