/**
 * Step F7: polish, contrast and mobile layout fixes, and the screening note under every report page.
 * Loaded after /js/features/ranking-whatif.js as a separate ES module in js/features/.
 */

export const DEFAULT_DISCLAIMER = 'demo screening data, not bankable';

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

/**
 * Build a consistent non-bankable screening disclaimer footer for #dashboardView.
 */
export function buildReportDisclaimerMarkup(siteName = '', view = 'overview') {
  const cleanName = String(siteName ?? '').trim();
  const scopeLabel = cleanName ? `${cleanName} (${view || 'overview'})` : 'this screening report';
  return `<div class="f7-report-disclaimer" role="note" aria-label="Screening data disclaimer">
    <i data-lucide="info"></i>
    <div>
      <strong>Screening Notice · ${escapeHtml(DEFAULT_DISCLAIMER)}</strong>
      <span>All resource, physics yield, AI upper-range, and AI summary figures shown for ${escapeHtml(scopeLabel)} are screening-level estimates (${escapeHtml(DEFAULT_DISCLAIMER)}). Physics yield is the conservative lower baseline; AI-corrected yield is an upper-range scenario learned from US wind farms; bankable P50/P75/P90 exceedance figures remain unassessed.</span>
    </div>
  </div>`;
}

function injectF7Styles() {
  if (document.getElementById('aeolus-f7-styles')) return;
  const style = document.createElement('style');
  style.id = 'aeolus-f7-styles';
  style.textContent = `
    /* Mobile topbar fit (375px-420px): keep Sign in + Settings visible without clipping */
    @media (max-width: 640px) {
      .topbar { gap: 6px; padding: 0 8px; }
      .top-controls { flex: 1; min-width: 0; justify-content: flex-end; gap: 4px; }
      .seg button { padding: 4px 6px; }
      .auth-btn { padding: 0 7px; font-size: 11px; flex: none; }
      #settingsBtn { flex: none; }
    }
    @media (max-width: 520px) {
      .brand-text { display: none; }
      #terrainSeg { display: none; }
      .top-controls > .seg:has(#orbitBtn) { display: none; }
    }

    /* Mobile drawer width, horizontal overflow guard, and non-overlapping edge toggles */
    @media (max-width: 900px) {
      #app, .workspace { overflow: hidden; max-width: 100vw; }
      .workspace { position: relative; }
      .panel { width: min(324px, 84vw); }
      body.left-collapsed .panel.left { visibility: hidden; pointer-events: none; }
      .edge-toggle { transition: left .28s var(--ease), right .28s var(--ease), top .28s var(--ease); }
      body:not(.left-collapsed) .edge-toggle.left { left: calc(min(324px, 84vw) + 6px); }
    }

    /* Consistent non-bankable screening disclaimer footer inside #dashboardView */
    .f7-report-disclaimer {
      display: flex;
      align-items: flex-start;
      gap: 9px;
      margin-top: 14px;
      padding: 10px 13px;
      border-radius: 6px;
      border: 1px solid color-mix(in srgb, #f2b350 45%, #27333d);
      background: rgba(242, 179, 80, 0.08);
      color: #c9d4dd;
      font-size: 11.5px;
      line-height: 1.48;
    }
    .f7-report-disclaimer svg {
      width: 15px;
      height: 15px;
      color: #f2b350;
      flex: none;
      margin-top: 2px;
    }
    .f7-report-disclaimer strong {
      display: block;
      color: #f2b350;
      font-size: 11px;
      letter-spacing: .04em;
      text-transform: uppercase;
      margin-bottom: 2px;
    }

    /* Native browser Ctrl+P fallback while #reportDialog is open */
    @media print {
      #app, #dashboardTour, .toasts, .pdf-header, .dashboard-sidebar, .dashboard-site-picker,
      .report-tour-finish, .f7-no-print {
        display: none !important;
      }
      body, html {
        height: auto !important;
        overflow: visible !important;
        background: #ffffff !important;
        color: #13222e !important;
      }
      #reportDialog, .report-shell, .report-workspace, .dashboard-view, .dashboard-main {
        position: static !important;
        display: block !important;
        width: 100% !important;
        height: auto !important;
        max-height: none !important;
        overflow: visible !important;
        border: 0 !important;
        background: #ffffff !important;
        color: #13222e !important;
        box-shadow: none !important;
        padding: 0 !important;
        margin: 0 !important;
      }
      .dashboard-panel, .dashboard-kpis, .dashboard-aep-highlight {
        background: #ffffff !important;
        color: #13222e !important;
        border-color: #d0dce3 !important;
        break-inside: avoid;
      }
    }
  `;
  document.head.appendChild(style);
}

function refreshIcons() {
  try {
    window.lucide?.createIcons({ attrs: { 'aria-hidden': 'true' } });
  } catch {
    /* icons are decorative */
  }
}

function mountF7Polish() {
  const store = window.store;
  const dashboardContent = document.getElementById('dashboardContent');

  injectF7Styles();

  // Fallback for browsers without CSS :has() support on narrow mobile topbar
  if (typeof CSS !== 'undefined' && typeof CSS.supports === 'function' && !CSS.supports('selector(:has(*))')) {
    const orbitSeg = document.getElementById('orbitBtn')?.closest('.seg');
    if (orbitSeg) {
      const updateOrbitVis = () => {
        orbitSeg.style.display = window.innerWidth <= 520 ? 'none' : '';
      };
      updateOrbitVis();
      window.addEventListener('resize', updateOrbitVis, { passive: true });
    }
  }

  // 3. Ensure every #dashboardView view ends with a clear non-bankable screening disclaimer
  function appendDashboardDisclaimer(site, view, container) {
    if (!container) return;
    container.querySelectorAll('.f7-report-disclaimer').forEach((n) => n.remove());
    container.insertAdjacentHTML('beforeend', buildReportDisclaimerMarkup(site?.name || '', view));
    refreshIcons();
  }

  if (store?.on) {
    store.on('ui:dashboard', ({ site, view, el }) => {
      appendDashboardDisclaimer(site, view, el);
    });
  }

  const dialog = document.getElementById('reportDialog');
  if (dialog?.open && dashboardContent && !dashboardContent.querySelector('.f7-report-disclaimer')) {
    const activeBtn = document.querySelector('#dashboardNav [data-dashboard-view][aria-current="page"]');
    appendDashboardDisclaimer(store?.site?.(), activeBtn?.dataset.dashboardView || 'overview', dashboardContent);
  }
}

if (typeof document !== 'undefined' && typeof window !== 'undefined') {
  if (window.store && window.app) {
    mountF7Polish();
  } else {
    window.addEventListener('DOMContentLoaded', mountF7Polish, { once: true });
  }
}
