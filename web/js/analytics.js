// Loads Google Tag Manager / GA4 only when the gate allows it. External file: the container CSP blocks inline scripts.
// Config comes from <meta name="signalnews-analytics" content='{"id":"GTM-…","host":"…"}'>, injected by scripts/build.mjs.
import { shouldLoad, parseAnalyticsMeta, ANALYTICS_OFF_KEY } from './lib/analytics-gate.js';

(function start() {
  let cfg = null;
  try { cfg = parseAnalyticsMeta(document.querySelector('meta[name="signalnews-analytics"]')?.content); } catch { /* ignore */ }
  if (!cfg) return;
  let optedOut = false;
  try { optedOut = localStorage.getItem(ANALYTICS_OFF_KEY) === '1'; } catch { /* storage blocked */ }
  if (!shouldLoad({ hostname: location.hostname, host: cfg.host, optedOut, gpc: navigator.globalPrivacyControl, id: cfg.id })) return;

  const dl = (window.dataLayer = window.dataLayer || []);
  window.gtag = function gtag() { dl.push(arguments); }; // eslint-disable-line prefer-rest-params
  window.gtag('js', new Date());

  const s = document.createElement('script');
  s.async = true;
  if (cfg.id.startsWith('GTM-')) {
    dl.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
    s.src = `https://www.googletagmanager.com/gtm.js?id=${encodeURIComponent(cfg.id)}`;
  } else {
    s.src = `https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(cfg.id)}`;
    window.gtag('config', cfg.id);
  }
  document.head.append(s);

  // hash-routed SPA: report each view change
  window.addEventListener('hashchange', () => {
    dl.push({ event: 'virtual_page_view', page_path: location.pathname + location.hash, page_title: document.title });
  });
})();
