// Requests to the color API (the color-hobby repository).
// If API_BASE changes, change connect-src in the CSP in index.html too.
export const API_BASE = 'https://cepd8d48ok.execute-api.eu-west-1.amazonaws.com';
const API_URL = `${API_BASE}/get_closest_color`;
const PAINT_RANGES_URL = `${API_BASE}/paint_ranges`;
const REQUEST_TIMEOUT_MS = 15000;

// Sends a POST to the API with a timeout. Returns { ok, data } or { ok: false, status, message }.
export async function postJson(body) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const response = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
      signal: controller.signal,
    });
    if (!response.ok) {
      return { ok: false, status: response.status, message: await readErrorMessage(response) };
    }
    return { ok: true, data: await response.json() };
  } catch (err) {
    console.error(err);
    const message = err.name === 'AbortError'
      ? 'The request took too long. Please try again.'
      : 'Could not reach the server. Check your connection and try again.';
    return { ok: false, status: 0, message };
  } finally {
    clearTimeout(timeout);
  }
}

async function readErrorMessage(response) {
  try {
    const body = await response.json();
    if (body && typeof body.error === 'string') return body.error;
  } catch {
    // The body is not JSON; fall back to the status code.
  }
  return `The server answered with status ${response.status}.`;
}

// GET /paint_ranges. Returns the ranges that have an id and a name, and
// throws when the request fails or the list is empty.
export async function fetchPaintRanges() {
  const response = await fetch(PAINT_RANGES_URL);
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const { paint_ranges: ranges } = await response.json();
  if (!Array.isArray(ranges)) throw new Error('No paint ranges');
  const valid = ranges.filter(r => typeof r?.id === 'string' && r.id && typeof r.name === 'string');
  if (valid.length === 0) throw new Error('No paint ranges');
  return valid;
}
