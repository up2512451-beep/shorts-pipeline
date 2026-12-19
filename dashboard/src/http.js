async function parse(res, url) {
  const text = await res.text();
  let body;
  try { body = JSON.parse(text); } catch { body = { raw: text.slice(0, 300) }; }
  if (!res.ok) {
    const msg = (body.error && (body.error.message || body.error_description || body.error)) || body.error_message || body.raw || res.statusText;
    throw new Error(`${new URL(url).hostname} ${res.status}: ${typeof msg === 'string' ? msg : JSON.stringify(msg)}`);
  }
  return body;
}
export async function getJson(url, headers = {}) {
  return parse(await fetch(url, { headers }), url);
}
export async function postForm(url, data, headers = {}) {
  return parse(await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', ...headers }, body: new URLSearchParams(data) }), url);
}
export async function postJson(url, data, headers = {}) {
  return parse(await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(data) }), url);
}
