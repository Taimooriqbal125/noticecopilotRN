import Constants from 'expo-constants';

export type SharePayload = { title: string; deadline: string | null; requiredFields: string[]; nextSteps: string[]; formUrl: string | null };
export type ShareResult = { id: string; shareUrl: string; expiresAt: string };
export function validHttps(value: string): boolean {
  try { const u = new URL(value); return u.protocol === 'https:' && !!u.hostname && !u.username && !u.password; } catch { return false; }
}
export async function publishShare(payload: SharePayload, key: string): Promise<ShareResult> {
  const base = (Constants.expoConfig?.extra?.API_BASE_URL as string | undefined)?.trim();
  let origin: URL;
  try { origin = new URL(base ?? ''); if (!['http:', 'https:'].includes(origin.protocol) || origin.pathname !== '/' || origin.search || origin.hash || origin.username || origin.password) throw new Error(); }
  catch { throw new Error('Set API_BASE_URL to the server origin and restart the app.'); }
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${origin.origin}/api/shared-notices`); xhr.timeout = 30000;
    xhr.setRequestHeader('Content-Type', 'application/json'); xhr.setRequestHeader('Idempotency-Key', key);
    xhr.onerror = () => reject(new Error('Could not reach the server. Check your connection and try again.'));
    xhr.ontimeout = () => reject(new Error('The request took too long. Check your connection and try again.'));
    xhr.onload = () => {
      if (xhr.status < 200 || xhr.status >= 300) {
        let error = 'Could not create the share link. Please try again.';
        if (xhr.status === 400) error = 'The summary could not be shared. Check the details and try again.';
        if (xhr.status === 409) error = 'This share request conflicts with an earlier request. Start a fresh attempt.';
        if (xhr.status === 429) {
          const retry = xhr.getResponseHeader('Retry-After');
          const secs = retry && /^\d+$/.test(retry) ? Number(retry) : retry ? Math.ceil((Date.parse(retry) - Date.now()) / 1000) : 0;
          error = secs > 0 ? `Too many requests. Try again in ${secs} seconds.` : 'Too many requests. Wait a moment and try again.';
          reject(Object.assign(new Error(error), { retryAt: secs > 0 ? Date.now() + secs * 1000 : 0 })); return;
        }
        if (xhr.status === 503 || xhr.status >= 500) error = 'Sharing is temporarily unavailable. Please try again later.';
        reject(new Error(error)); return;
      }
      try {
        const response = JSON.parse(xhr.responseText); const d = response?.data;
        if (response?.success !== true || !d || typeof d.id !== 'string' || !d.id.trim() || typeof d.shareUrl !== 'string' || !validHttps(d.shareUrl) || typeof d.expiresAt !== 'string' || !Number.isFinite(Date.parse(d.expiresAt))) throw new Error();
        resolve({ id: d.id, shareUrl: d.shareUrl, expiresAt: d.expiresAt });
      } catch { reject(new Error('The server returned an invalid share link. Please try again.')); }
    };
    xhr.send(JSON.stringify(payload));
  });
}
