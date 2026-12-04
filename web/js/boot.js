// Apply theme + density before first paint (no flash). Shared by index, builder and news. External file so the container's
// strict CSP (script-src 'self') allows it; loaded synchronously from <head>.
try {
  var s = JSON.parse(localStorage.getItem('signaldesk:state:v1') || 'null');
  var p = (s && s.prefs) || {};
  if (p.theme === 'light' || p.theme === 'dark') {
    document.documentElement.dataset.theme = p.theme;
    // a manual theme beats the media-query theme-color metas above this script
    var metas = document.querySelectorAll('meta[name="theme-color"]');
    for (var i = 0; i < metas.length; i++) metas[i].content = p.theme === 'dark' ? '#0b0e13' : '#1c2331';
  }
  if (p.density === 'compact') document.documentElement.dataset.density = 'compact';
} catch (e) {}
