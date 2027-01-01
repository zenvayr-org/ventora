// Environment validation. EXPO_PUBLIC_* values are public by design; no secrets here.
const apiBase = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'https://ventora-ivory.vercel.app/api/ventora';
const webOrigin = process.env.EXPO_PUBLIC_WEB_ORIGIN ?? 'https://ventora-ivory.vercel.app';
const wsBase = process.env.EXPO_PUBLIC_INVENTORY_WS_BASE_URL ?? '';

function assertHttps(name: string, value: string, allowEmpty = false) {
  if (allowEmpty && !value) return;
  let url: URL;
  try { url = new URL(value); } catch { throw new Error(`${name} is not a valid URL`); }
  const local = url.hostname === 'localhost' || url.hostname.startsWith('192.168.') || url.hostname.startsWith('10.');
  if (url.protocol !== 'https:' && url.protocol !== 'wss:' && !local) {
    throw new Error(`${name} must use HTTPS/WSS (got ${url.protocol})`);
  }
}
assertHttps('EXPO_PUBLIC_API_BASE_URL', apiBase);
assertHttps('EXPO_PUBLIC_WEB_ORIGIN', webOrigin);
assertHttps('EXPO_PUBLIC_INVENTORY_WS_BASE_URL', wsBase, true);

export const config = {
  apiBaseUrl: apiBase.replace(/\/$/, ''),
  webOrigin: webOrigin.replace(/\/$/, ''),
  inventoryWsBaseUrl: wsBase.replace(/\/$/, ''),
};
