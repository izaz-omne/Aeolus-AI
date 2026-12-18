/**
 * Dashboard commands: operate the dashboard by typing in the assistant.
 *
 * - parseCommand(text, sites) — pure: a typed command -> an action, or null when the text is
 *   a question for the AI. Works without the AI model (signed out, or model quota used up).
 * - applyAction(action) — carries out an action: one typed here, or a `ui_action` the AI
 *   assistant sent (POST /chat/stream). It only changes what is shown, never data.
 *
 * Actions use the backend's `dashboard_action` names (app/services/assistant_tools.py):
 * show_view {view: 2d|3d|wind_map}, select_site {site_id?|site_name}, open_panel {panel},
 * set_basemap {basemap}, fly_to {lat, lon, zoom?}, show_region, set_terrain {on},
 * set_orbit {on}, set_theme {theme}; plus `help` (typed only).
 */

export const PANELS = ['overview', 'wind', 'yield', 'finance', 'report', 'assistant'];
export const BASEMAPS = ['satellite', 'streets', 'topo', 'dark'];

export const HELP_TEXT = [
  '**Dashboard commands** (type them here; they work without the AI):',
  '- **Views:** `2D`, `3D`, `wind map`',
  '- **Sites:** `select Cox\'s Bazar` (any site name), `show all sites`',
  '- **Panels:** `open overview` · `open wind` · `open yield` · `open finance` · `open report`',
  '- **Map:** `satellite` · `streets` · `topo` · `dark map` · `terrain on/off` · `go to 21.45, 91.98`',
  '- **3D:** `start orbit` / `stop orbit`',
  '- **Theme:** `dark mode` / `light mode`',
  '',
  'Anything else goes to the AI assistant (signed in), which can also create and compare sites, e.g. *"create the best site in the Bay of Bengal"*.',
].join('\n');

/** Like the backend's name matching: case, punctuation and a lone "s" don't matter; a trailing
 * "s" is dropped too, so "st martins" finds "St. Martin's Island". */
export function normName(value) {
  return String(value ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').split(' ')
    .filter(w => w && w !== 's').map(w => (w.length > 3 ? w.replace(/s$/, '') : w)).join(' ');
}

/** The one site whose name matches `query` (exact, else a unique prefix/word match). */
export function findSite(query, sites) {
  const q = normName(query);
  if (!q) return null;
  const list = (sites || []).map(s => ({ s, n: normName(s.name) }));
  const exact = list.filter(x => x.n === q);
  if (exact.length === 1) return exact[0].s;
  const partial = list.filter(x => x.n.startsWith(q) || ` ${x.n} `.includes(` ${q} `) || x.n.includes(q));
  return partial.length === 1 ? partial[0].s : null;
}

function clean(text) {
  return String(text ?? '').trim().toLowerCase()
    .replace(/[.!?]+$/, '')
    .replace(/^(?:please\s+|can you\s+|could you\s+|pls\s+)/, '')
    .replace(/\s+please$/, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const VERB = '(?:show(?: me)?|open|switch(?: to)?|go(?: to)?|change(?: to)?|view|use|set(?: to)?|turn(?: on)?)';

/** A typed command -> action, or null (then the text is a question for the AI). */
export function parseCommand(text, sites = []) {
  const t = clean(text);
  if (!t || t.length > 80) return null;
  let m;

  if (/^(?:\/?help|commands|what can you do|show commands)$/.test(t)) return { action: 'help' };

  if ((m = t.match(new RegExp(`^(?:${VERB}\\s+)?(?:the\\s+)?(?:(dark|light)\\s+(?:mode|theme)|(?:theme|mode)\\s+(dark|light))$`)))) {
    return { action: 'set_theme', theme: m[1] || m[2] };
  }
  if ((m = t.match(new RegExp(`^(?:${VERB}\\s+)?(?:the\\s+)?(wind ?map|gwa(?: map)?|global wind atlas|2d|map|3d|3d twin|digital twin)(?:\\s+(?:view|mode))?$`)))) {
    const v = m[1];
    const view = /wind|gwa|atlas/.test(v) ? 'wind_map' : /3d|twin/.test(v) ? '3d' : '2d';
    return { action: 'show_view', view };
  }
  if ((m = t.match(new RegExp(`^(?:${VERB}\\s+)?(?:the\\s+)?(satellite|streets?|street map|topo|topographic|dark)(?:\\s+(?:map|basemap|base map|view|imagery))?$`)))) {
    const b = m[1];
    if (b === 'dark' && !/map|basemap|imagery/.test(t)) return null; // "dark" alone is ambiguous
    const basemap = b.startsWith('street') ? 'streets' : b.startsWith('topo') ? 'topo' : b;
    return { action: 'set_basemap', basemap };
  }
  if ((m = t.match(/^(?:turn\s+)?(?:3d\s+)?terrain\s+(on|off)$|^(show|hide|enable|disable)\s+(?:3d\s+)?terrain$/))) {
    return { action: 'set_terrain', on: m[1] ? m[1] === 'on' : ['show', 'enable'].includes(m[2]) };
  }
  if ((m = t.match(/^(start|stop)\s+(?:the\s+)?orbit(?:ing)?$|^orbit\s+(on|off)$/))) {
    return { action: 'set_orbit', on: m[1] ? m[1] === 'start' : m[2] === 'on' };
  }
  if (/^(?:show|zoom to|fit|go to)\s+(?:the\s+)?(?:whole\s+|entire\s+|full\s+)?(?:region|study area|bangladesh|all sites|everything)$/.test(t)) {
    return { action: 'show_region' };
  }
  if ((m = t.match(/^(?:go to|fly to|zoom to|center on|centre on)\s+(-?\d{1,2}(?:\.\d+)?)\s*[, ]\s*(-?\d{1,3}(?:\.\d+)?)$/))) {
    const lat = Number(m[1]), lon = Number(m[2]);
    if (Math.abs(lat) <= 90 && Math.abs(lon) <= 180) return { action: 'fly_to', lat, lon, zoom: 10 };
    return null;
  }
  if ((m = t.match(new RegExp(`^(?:${VERB}\\s+)?(?:the\\s+)?(overview|wind|yield|finance|financials|report|chat|assistant)(?:\\s+(?:tab|panel|page))$|^open\\s+(?:the\\s+)?(overview|wind|yield|finance|financials|report)$`)))) {
    const p = m[1] || m[2];
    const panel = p === 'financials' ? 'finance' : p === 'chat' ? 'assistant' : p;
    return { action: 'open_panel', panel };
  }
  if ((m = t.match(/^(?:select|open|go to|show|focus(?: on)?|zoom to|fly to)\s+(?:site\s+|the site\s+)?(.{2,60})$/))) {
    const site = findSite(m[1], sites);
    if (site) return { action: 'select_site', site_id: site.id, site_name: site.name };
  }
  return null;
}

/** One line saying what an action did. */
export function describe(action) {
  switch (action?.action) {
    case 'show_view': return { '2d': 'Switched to the 2D map.', '3d': 'Switched to the 3D view.', wind_map: 'Showing the wind map (Global Wind Atlas, 100 m; display only, not used in calculations).' }[action.view];
    case 'select_site': return `Selected **${action.site_name || 'the site'}**.`;
    case 'open_panel': return `Opened the ${action.panel} panel.`;
    case 'set_basemap': return `Basemap: ${action.basemap}.`;
    case 'fly_to': return `Moved the map to ${action.lat.toFixed(4)}°, ${action.lon.toFixed(4)}°.`;
    case 'show_region': return 'Showing the whole region.';
    case 'set_terrain': return `Map terrain ${action.on ? 'on' : 'off'}.`;
    case 'set_orbit': return action.on ? 'Started the 3D orbit.' : 'Stopped the 3D orbit.';
    case 'set_theme': return `Switched to ${action.theme} mode.`;
    default: return '';
  }
}

/* ------------------------------------------------------------------ browser side */

const $ = sel => document.querySelector(sel);
const VIEW_BUTTON = { '2d': 'map', '3d': '3d', wind_map: 'wind' };

function clickView(app, view) {
  const target = VIEW_BUTTON[view];
  if (!target || app.view === target) return;
  $(`#viewSeg [data-view="${target}"]`)?.click(); // same path as the user's click (3D transition)
}

function toMap(app) {
  if (app.view === '3d') clickView(app, '2d');
}

/** Carry out an action. Returns { ok, text }. */
export function applyAction(action, app = window.app, store = window.store) {
  if (!action || typeof action !== 'object') return { ok: false, text: 'Nothing to do.' };
  try {
    switch (action.action) {
      case 'help':
        return { ok: true, text: HELP_TEXT };
      case 'show_view':
        if (!VIEW_BUTTON[action.view]) break;
        clickView(app, action.view);
        return { ok: true, text: describe(action) };
      case 'select_site': {
        const site = (action.site_id && (app.siteSync?.findByRemoteId?.(action.site_id) || store.site(action.site_id)))
          || findSite(action.site_name, store.sites);
        if (!site) return { ok: false, text: `I can't find the site ${action.site_name ? `"${action.site_name}"` : ''} on the dashboard.` };
        store.selectSite(site.id);
        return { ok: true, text: describe({ ...action, site_name: site.name }) };
      }
      case 'open_panel': {
        if (!PANELS.includes(action.panel)) break;
        if (action.panel === 'report') { $('#reportRailBtn')?.click(); return { ok: true, text: 'Opened the site report.' }; }
        const tab = $(`[data-analysis-tab="${action.panel}"]`);
        if (tab && tab.getAttribute('aria-pressed') !== 'true') tab.click();
        const back = action.panel === 'assistant' ? '' : ' Click **AI** on the right to come back to the chat.';
        return { ok: true, text: describe(action) + back };
      }
      case 'set_basemap':
        if (!BASEMAPS.includes(action.basemap)) break;
        app.setBase(action.basemap);
        return { ok: true, text: describe(action) };
      case 'fly_to': {
        const { lat, lon } = action;
        if (!Number.isFinite(lat) || !Number.isFinite(lon)) break;
        toMap(app);
        setTimeout(() => app.map?.map.flyTo({ center: [lon, lat], zoom: Number.isFinite(action.zoom) ? action.zoom : 10, duration: 1200 }), 120);
        return { ok: true, text: describe(action) };
      }
      case 'show_region':
        toMap(app);
        setTimeout(() => app.map?.fitRegion(true), 120);
        return { ok: true, text: describe(action) };
      case 'set_terrain':
        toMap(app);
        app.map?.toggleTerrain(!!action.on);
        return { ok: true, text: describe(action) };
      case 'set_orbit':
        if (action.on) {
          if (!store.site()) return { ok: false, text: 'Select a site first; the orbit circles the selected site in 3D.' };
          clickView(app, '3d');
          setTimeout(() => { app.scene?.setOrbit(true); app.syncOrbitButton?.(); }, app.view === '3d' ? 0 : 1600);
        } else {
          app.scene?.setOrbit(false); app.syncOrbitButton?.();
        }
        return { ok: true, text: describe(action) };
      case 'set_theme': {
        const toggle = $('#themeToggle');
        const dark = action.theme === 'dark';
        if (toggle && toggle.checked !== dark) { toggle.checked = dark; toggle.onchange?.(); }
        return { ok: true, text: describe(action) };
      }
      default:
        break;
    }
  } catch (e) {
    console.error('dashboard action', action, e);
    return { ok: false, text: 'That dashboard action failed.' };
  }
  return { ok: false, text: 'I could not do that on the dashboard.' };
}

/** What the user is looking at, for the AI (ChatIn.dashboard). */
export function dashboardState(app = window.app) {
  const view = { map: '2d', '3d': '3d', wind: 'wind_map' }[app?.view] || null;
  const pressed = document.querySelector('[data-analysis-tab][aria-pressed="true"]')?.dataset.analysisTab;
  const theme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';
  return {
    view,
    panel: PANELS.includes(pressed) ? pressed : null,
    basemap: BASEMAPS.includes(app?.base) ? app.base : null,
    theme,
  };
}

function mount() {
  const app = window.app, store = window.store;
  if (!app || !store) return false;
  app.commands = {
    /** A typed command -> { text } after doing it, or null (not a command). */
    run(text) {
      const action = parseCommand(text, store.sites);
      if (!action) return null;
      return { text: applyAction(action, app, store).text };
    },
    apply: action => applyAction(action, app, store),
    dashboardState: () => dashboardState(app),
  };
  return true;
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (!mount()) window.addEventListener('DOMContentLoaded', mount, { once: true });
}
