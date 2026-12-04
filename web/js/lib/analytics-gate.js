// Decides whether the analytics tag may load. Pure: no DOM, no window.
// analytics.js feeds it the page's facts; settings.js uses it to describe the state.

export const ANALYTICS_OFF_KEY = 'signaldesk:analytics:off';
export const ANALYTICS_ID_RE = /^(GTM|G)-[A-Z0-9]{4,}$/;

export function validAnalyticsId(id) {
  return typeof id === 'string' && ANALYTICS_ID_RE.test(id);
}

/** Parse the content of <meta name="signalnews-analytics">. Returns { id, host } or null. */
export function parseAnalyticsMeta(content) {
  if (!content) return null;
  try {
    const j = JSON.parse(content);
    if (!j || typeof j !== 'object' || !validAnalyticsId(j.id) || typeof j.host !== 'string' || !j.host) return null;
    return { id: j.id, host: j.host.toLowerCase() };
  } catch { return null; }
}

/** True only when every condition holds: valid id, matching host, not opted out, no Global Privacy Control. */
export function shouldLoad({ hostname, host, optedOut, gpc, id } = {}) {
  if (!validAnalyticsId(id)) return false;
  if (!host || !hostname || String(hostname).toLowerCase() !== String(host).toLowerCase()) return false;
  if (optedOut) return false;
  if (gpc === true) return false;
  return true;
}

/** Why the tag is (not) active, for the Settings switch. */
export function analyticsState({ hostname, host, optedOut, gpc, id } = {}) {
  if (!validAnalyticsId(id) || !host) return 'unconfigured';
  if (String(hostname || '').toLowerCase() !== String(host).toLowerCase()) return 'other-host';
  if (gpc === true) return 'gpc';
  return optedOut ? 'off' : 'on';
}
