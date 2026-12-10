/**
 * Step F7: Polish, Contrast & Mobile Layout Fixes, Legacy PDF Fallback Notice,
 * and Browser Print-to-PDF Report Export.
 * Loaded after /js/features/ranking-whatif.js as a separate ES module in js/features/.
 */

export const DEFAULT_DISCLAIMER = 'demo screening data, not bankable';

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (ch) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
  ));
}

/**
 * Detect whether report dialog status/error text indicates a missing static/legacy PDF attachment.
 */
export function isLegacyPdfMissingText(text) {
  const s = String(text ?? '').toLowerCase();
  if (!s.trim()) return false;
  return (
    s.includes('no report attached')
    || s.includes('no assessment pdf is attached')
    || s.includes('aeolusai_sample_report.pdf')
    || s.includes('assessment report unavailable')
    || s.includes('http status 404')
    || s.includes('status: 404')
  );
}

/**
 * Build calm, accurate non-error messaging when no legacy static PDF file is attached.
 */
export function formatLegacyPdfFallbackState(siteName = '') {
  const cleanName = String(siteName ?? '').trim();
  const sitePhrase = cleanName ? `for ${cleanName}` : 'for this site';
  return {
    headerLabel: 'Browser screening report · no legacy PDF attached',
    title: 'No legacy PDF attached',
    message:
      `No pre-generated static PDF (AeolusAI_Sample_Report.pdf) is bundled ${sitePhrase}. `
      + 'Use the live Dashboard view and click Print / Save PDF to export the current screening report '
      + '(screening figures only — never bankable P50/P75/P90 predictions).',
  };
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
      <span>All resource, physics yield, ML upper-range, and AI summary figures shown for ${escapeHtml(scopeLabel)} are screening-level estimates (${escapeHtml(DEFAULT_DISCLAIMER)}). Physics yield is the conservative lower baseline; ML-corrected yield is an upper-range scenario learned from US wind farms; bankable P50/P75/P90 exceedance figures remain unassessed.</span>
    </div>
  </div>`;
}

/**
 * Build a self-contained, light-background, print-ready HTML document for #dashboardView.
 * Preserves Bengali UTF-8 summaries, side-by-side Physics + ML cards, EXTRAPOLATING badges,
 * SVG charts, and mandatory "demo screening data, not bankable" header/footer notices.
 */
export function buildPrintableReportHtml({
  siteName = 'AEOLUS Site',
  coords = '',
  viewTitle = 'Wind site overview',
  viewDescription = '',
  generatedAt = '',
  bodyHtml = '',
  disclaimer = DEFAULT_DISCLAIMER,
} = {}) {
  const safeSite = escapeHtml(siteName || 'AEOLUS Site');
  const safeCoords = escapeHtml(coords || '');
  const safeTitle = escapeHtml(viewTitle || 'Wind site overview');
  const safeDesc = escapeHtml(viewDescription || '');
  const safeTime = escapeHtml(generatedAt || new Date().toISOString().slice(0, 16).replace('T', ' ') + ' UTC');
  const safeDisclaimer = escapeHtml((typeof disclaimer === 'string' && disclaimer.trim()) ? disclaimer.trim() : DEFAULT_DISCLAIMER);

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>AEOLUS Screening Report — ${safeSite}</title>
<style>
  @page { margin: 14mm; }
  * { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: #ffffff;
    color: #13222e;
    font-family: "IBM Plex Sans", "Noto Sans Bengali", "Nirmala UI", system-ui, -apple-system, sans-serif;
    font-size: 12px;
    line-height: 1.5;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
  }
  .mono { font-family: "IBM Plex Mono", ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }
  .print-shell { max-width: 960px; margin: 0 auto; padding: 18px 20px; }
  .print-banner {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 12px;
    border: 1px solid #d49428;
    border-left: 4px solid #b8730a;
    border-radius: 6px;
    background: #fff8eb;
    color: #5c3a04;
    font-size: 11px;
    margin-bottom: 14px;
  }
  .print-banner strong { text-transform: uppercase; letter-spacing: .04em; font-size: 10.5px; }
  .print-head {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 16px;
    padding-bottom: 12px;
    margin-bottom: 16px;
    border-bottom: 2px solid #d8e2e8;
  }
  .print-brand { font-size: 10.5px; font-weight: 600; letter-spacing: .16em; text-transform: uppercase; color: #0f766e; margin-bottom: 3px; }
  .print-head h1 { margin: 0; font-size: 20px; line-height: 1.2; color: #0f1e2b; }
  .print-head p { margin: 4px 0 0; color: #4b5e6d; font-size: 12px; }
  .print-meta { text-align: right; font-size: 11px; color: #4b5e6d; white-space: nowrap; }
  .print-meta strong { display: block; color: #0f1e2b; font-size: 12.5px; }

  .dashboard-kpis {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    border: 1px solid #d5e0e6;
    border-radius: 6px;
    background: #f6f9fb;
    margin-bottom: 12px;
  }
  .dashboard-kpi { padding: 10px 12px; border-right: 1px solid #d5e0e6; }
  .dashboard-kpi:last-child { border-right: 0; }
  .dashboard-kpi-label { font-size: 11px; color: #4b5e6d; }
  .dashboard-kpi-value { display: block; margin-top: 4px; font-size: 18px; font-weight: 600; color: #0f1e2b; }
  .dashboard-kpi-unit { font-size: 11px; font-weight: 400; color: #4b5e6d; margin-left: 3px; }
  .dashboard-kpi-note { font-size: 10px; color: #5b6d7c; margin-top: 3px; }

  .dashboard-grid, .dashboard-section-list {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 12px;
  }
  .dashboard-panel {
    border: 1px solid #d5e0e6;
    border-radius: 6px;
    padding: 12px;
    background: #ffffff;
    break-inside: avoid;
    page-break-inside: avoid;
  }
  .dashboard-panel-wide { grid-column: 1 / -1; }
  .dashboard-panel-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 10px; margin-bottom: 8px; }
  .dashboard-panel h2 { margin: 0; font-size: 13.5px; color: #0f1e2b; }
  .dashboard-panel-head p, .dashboard-note { margin: 3px 0 0; font-size: 10.5px; color: #556776; }
  .dashboard-reading { display: grid; grid-template-columns: 1fr auto; gap: 6px 12px; margin: 8px 0 0; font-size: 11.5px; }
  .dashboard-reading dt { color: #556776; }
  .dashboard-reading dd { margin: 0; color: #0f1e2b; font-weight: 500; text-align: right; }
  .dashboard-aep-highlight {
    display: grid;
    grid-template-columns: 1.5fr 1fr;
    gap: 14px;
    padding: 12px 14px;
    border: 1px solid #bfe3de;
    border-left: 4px solid #0f766e;
    border-radius: 6px;
    background: #f2fbfa;
    margin-bottom: 12px;
    break-inside: avoid;
  }
  .dashboard-aep-highlight h2 { margin: 0; font-size: 15px; color: #0f1e2b; }
  .dashboard-aep-highlight p { margin: 4px 0 0; font-size: 11.5px; color: #445866; }
  .dashboard-aep-status { border-left: 1px solid #c7dce0; padding-left: 14px; }
  .dashboard-aep-status strong { display: block; color: #9c5b07; font-size: 12.5px; }
  .dashboard-aep-status span { display: block; margin-top: 3px; font-size: 11px; color: #445866; }
  .dashboard-source-note {
    padding: 9px 11px;
    border-left: 3px solid #0f766e;
    background: #f4f8fa;
    color: #2c4152;
    font-size: 11px;
  }
  .dashboard-table, .f5-md table { width: 100%; border-collapse: collapse; font-size: 11px; }
  .dashboard-table th, .dashboard-table td, .f5-md th, .f5-md td {
    padding: 6px 7px;
    border-bottom: 1px solid #dce4e8;
    text-align: left;
  }
  .dashboard-table th, .f5-md th { background: #f2f6f8; color: #1f3444; font-weight: 600; }
  .dashboard-table td.numeric, .dashboard-table th.numeric { text-align: right; }
  .dashboard-chart, .dashboard-layout-svg, svg { max-width: 100%; height: auto; }
  .dashboard-chart text { fill: #334756; font-size: 10px; }
  .dashboard-chart .chart-grid { stroke: #dde5ea; }
  .dashboard-chart .chart-axis { stroke: #7d909e; }
  .dashboard-chart .chart-line { stroke: #0f766e; fill: none; stroke-width: 2; }
  .dashboard-layout-boundary { fill: #f4f8fa; stroke: #4b6170; }
  .dashboard-layout-label { fill: #0f1e2b; stroke: #ffffff; }
  .rose-wrap { display: grid; grid-template-columns: 120px 1fr; gap: 10px; align-items: center; }
  .rose-leg { display: flex; flex-direction: column; gap: 3px; font-size: 10.5px; color: #364b5a; }
  .rose-leg span { display: flex; align-items: center; gap: 5px; }
  .rose-leg i { width: 9px; height: 9px; display: inline-block; }

  .f3-compare-grid, .f5-yield-grid { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin: 8px 0; }
  .f3-card, .f5-yield-card {
    border: 1px solid #d5e0e6;
    border-radius: 6px;
    padding: 10px 11px;
    background: #fafcfd;
    break-inside: avoid;
  }
  .f3-card.is-physics, .f5-yield-card.is-physics { border-top: 3px solid #0f766e; }
  .f3-card.is-ml, .f5-yield-card.is-ml { border-top: 3px solid #15803d; background: #f4fbf6; }
  .f3-card.is-ml.is-extrap, .f5-yield-card.is-ml.is-extrap { border-top-color: #b8730a; background: #fff9ef; }
  .f3-card-head, .f5-yield-head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
  .f3-card-title, .f5-yield-title { font-weight: 600; color: #0f1e2b; font-size: 12px; }
  .f3-card-sub, .f5-yield-sub { font-size: 10px; color: #4b5e6d; margin-top: 2px; }
  .f3-card-tag, .f5-yield-tag { font-size: 9.5px; padding: 1px 6px; border: 1px solid #cbd7de; border-radius: 4px; color: #334756; background: #ffffff; }
  .f3-aep-val, .f5-yield-val { font-family: "IBM Plex Mono", monospace; font-size: 18px; font-weight: 600; color: #0f1e2b; margin-top: 4px; }
  .f3-aep-val small, .f5-yield-val small { font-family: inherit; font-size: 10.5px; font-weight: 400; color: #4b5e6d; margin-left: 4px; }
  .f3-gwh-hint, .f5-yield-gwh { font-size: 10px; color: #3d5160; }
  .f3-card-dl, .f5-yield-dl { margin: 6px 0 0; padding-top: 6px; border-top: 1px dashed #d5e0e6; display: flex; flex-direction: column; gap: 3px; }
  .f3-card-dl div, .f5-yield-dl div { display: flex; justify-content: space-between; gap: 8px; font-size: 10.5px; }
  .f3-card-dl dt, .f5-yield-dl dt { color: #4b5e6d; }
  .f3-card-dl dd, .f5-yield-dl dd { margin: 0; color: #0f1e2b; }

  .f3-extrap-banner, .f5-extrap-banner, .f5-warnings {
    padding: 8px 10px;
    margin: 8px 0;
    border: 1px solid #e0a63b;
    border-radius: 6px;
    background: #fff7e6;
    color: #4f3102;
    font-size: 11px;
    break-inside: avoid;
  }
  .f3-extrap-badge, .f3-extrap-pill, .f5-extrap-badge, .f5-extrap-pill {
    display: inline-block;
    padding: 1px 6px;
    border-radius: 4px;
    border: 1px solid #b8730a;
    background: #fde8be;
    color: #7c4702;
    font-family: "IBM Plex Mono", monospace;
    font-size: 9.5px;
    font-weight: 600;
  }
  .f3-context-strip, .f5-resource-strip, .f3-provenance {
    padding: 7px 10px;
    border: 1px solid #d5e0e6;
    border-radius: 6px;
    background: #f6f9fb;
    font-size: 11px;
    color: #2f4352;
    margin: 7px 0;
  }
  .f3-context-row, .f5-resource-strip, .f5-yield-bar { display: flex; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
  .f3-cf-bar { padding: 8px 10px; border: 1px solid #d5e0e6; border-radius: 6px; background: #f8fbfc; margin: 8px 0; }
  .f3-cf-bar-head { display: flex; justify-content: space-between; font-size: 10.5px; color: #4b5e6d; margin-bottom: 5px; }
  .f3-cf-track { position: relative; height: 10px; border-radius: 5px; background: #e3ebef; border: 1px solid #c9d6de; }
  .f3-cf-band { position: absolute; top: 1px; bottom: 1px; background: rgba(21,128,61,.25); border: 1px solid #15803d; border-radius: 4px; }
  .f3-cf-mark { position: absolute; top: -2px; bottom: -2px; width: 3px; transform: translateX(-50%); }
  .f3-cf-mark.is-physics { background: #0f766e; }
  .f3-cf-mark.is-ml { background: #15803d; }
  .f3-cf-legend { display: flex; flex-wrap: wrap; gap: 6px 12px; font-size: 10px; color: #334756; margin-top: 6px; }
  .f3-cf-legend span { display: inline-flex; align-items: center; gap: 4px; }
  .f3-cf-legend i { width: 8px; height: 8px; display: inline-block; }
  .f3-cf-legend i.is-physics { background: #0f766e; }
  .f3-cf-legend i.is-band { background: rgba(21,128,61,.3); border: 1px solid #15803d; }
  .f3-cf-legend i.is-ml { background: #15803d; }

  .f5-meta-row { display: flex; gap: 6px; flex-wrap: wrap; margin-bottom: 8px; }
  .f5-site-pill, .f5-model-badge, .f5-lang-badge {
    font-size: 10.5px;
    padding: 2px 7px;
    border: 1px solid #cbd7de;
    border-radius: 4px;
    background: #f4f8fa;
    color: #1e3343;
  }
  .f5-md { padding: 10px 12px; border: 1px solid #d5e0e6; border-radius: 6px; background: #ffffff; color: #13222e; font-size: 12px; line-height: 1.6; }
  .f5-md.is-bn { font-family: "Noto Sans Bengali", "Nirmala UI", "Kohinoor Bangla", sans-serif; font-size: 12.5px; line-height: 1.75; }
  .f3-disclaimer, .f5-disclaimer, .f7-report-disclaimer {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    margin-top: 10px;
    padding: 8px 10px;
    border: 1px solid #d49428;
    border-radius: 6px;
    background: #fff8eb;
    color: #4f3102;
    font-size: 11px;
  }
  .f3-disclaimer strong, .f5-disclaimer strong, .f7-report-disclaimer strong { color: #7c4702; text-transform: uppercase; font-size: 10px; letter-spacing: .04em; margin-right: 4px; }
  .f3-state-box, .f5-state-box { padding: 10px; border: 1px dashed #c4d1da; border-radius: 6px; color: #445866; background: #f8fbfc; }
  .f7-no-print, button, .btn, .f5-lang-seg, .f5-stale-banner { display: none !important; }
  .print-foot { margin-top: 16px; padding-top: 8px; border-top: 1px solid #d8e2e8; font-size: 10.5px; color: #556776; display: flex; justify-content: space-between; gap: 12px; }
</style>
</head>
<body>
  <div class="print-shell">
    <div class="print-banner">
      <div><strong>Screening Report · ${safeDisclaimer}</strong> — Physics yield is the conservative lower estimate; ML yield is an upper-range scenario learned from US wind farms.</div>
      <div class="mono">${safeTime}</div>
    </div>
    <header class="print-head">
      <div>
        <div class="print-brand">AEOLUS · Wind Farm Digital Twin</div>
        <h1>${safeTitle}</h1>
        ${safeDesc ? `<p>${safeDesc}</p>` : ''}
      </div>
      <div class="print-meta">
        <strong>${safeSite}</strong>
        ${safeCoords ? `<div class="mono">${safeCoords}</div>` : ''}
      </div>
    </header>
    <main>${bodyHtml}</main>
    <footer class="print-foot">
      <span>AEOLUS Screening Export · ${safeDisclaimer}</span>
      <span>Bankable P50/P75/P90 exceedance figures require site measurements and full energy-yield modelling.</span>
    </footer>
  </div>
</body>
</html>`;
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
      body.left-collapsed .panel.left,
      body.right-collapsed .panel.right { visibility: hidden; pointer-events: none; }
      .edge-toggle { transition: left .28s var(--ease), right .28s var(--ease), top .28s var(--ease); }
      body:not(.left-collapsed) .edge-toggle.left { left: calc(min(324px, 84vw) + 6px); }
      body:not(.right-collapsed) .edge-toggle.right { right: calc(min(324px, 84vw) + 6px); }
      body:not(.left-collapsed).right-collapsed .edge-toggle.right { top: 48px; }
      body:not(.right-collapsed).left-collapsed .edge-toggle.left { top: 48px; }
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

    /* Calm non-error notice when no legacy static PDF is attached */
    .pdf-viewer-state.f7-is-info {
      background: rgba(11, 20, 29, 0.92);
      color: #e4edf4;
    }
    .pdf-viewer-state.f7-is-info strong {
      color: #54c4b8;
      font-size: 15px;
    }
    .pdf-viewer-state.f7-is-info > span {
      max-width: 460px;
      line-height: 1.55;
      color: #b7c6d2;
    }
    .f7-fallback-actions {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 8px;
      margin-top: 10px;
    }
    .f7-fallback-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      min-height: 34px;
      padding: 0 12px;
      border-radius: 6px;
      border: 1px solid #384956;
      background: #16222c;
      color: #edf4f8;
      font: inherit;
      font-size: 12px;
      font-weight: 500;
      cursor: pointer;
    }
    .f7-fallback-btn:hover {
      background: #20313e;
      border-color: #54c4b8;
    }
    .f7-fallback-btn.is-primary {
      background: #54c4b8;
      border-color: #54c4b8;
      color: #071311;
      font-weight: 600;
    }
    .f7-fallback-btn.is-primary:hover {
      background: #6fd3c8;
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
  const headerActions = document.querySelector('#reportDialog .pdf-header-actions');
  const dashboardViewToggle = document.getElementById('dashboardViewToggle');
  const reportViewer = document.getElementById('reportViewer');
  const reportSourceState = document.getElementById('reportSourceState');
  const reportViewerState = document.getElementById('reportViewerState');
  const reportViewerMessage = document.getElementById('reportViewerMessage');
  const reportDownload = document.getElementById('reportDownload');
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

  function printDashboardReport() {
    if (!dashboardContent) return;
    const clone = dashboardContent.cloneNode(true);
    clone.querySelectorAll(
      'button, [data-f3-refresh], [data-f5-generate], [data-f5-lang], [data-f5-cancel], [data-f5-signin], [data-f3-signin], .f5-stale-banner, .f5-lang-seg',
    ).forEach((node) => node.remove());

    const siteName = document.getElementById('dashboardSiteName')?.textContent?.trim()
      || store?.site?.()?.name
      || 'AEOLUS Site';
    const coords = document.getElementById('dashboardSiteCoords')?.textContent?.trim() || '';
    const viewTitle = document.getElementById('dashboardTitle')?.textContent?.trim() || 'Wind site overview';
    const viewDescription = document.getElementById('dashboardDescription')?.textContent?.trim() || '';

    const html = buildPrintableReportHtml({
      siteName,
      coords,
      viewTitle,
      viewDescription,
      generatedAt: `${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC`,
      bodyHtml: clone.innerHTML,
      disclaimer: DEFAULT_DISCLAIMER,
    });

    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      window.print();
      return;
    }
    const doc = printWindow.document;
    doc.open();
    doc.write(html);
    doc.close();
    printWindow.addEventListener('afterprint', () => {
      try { printWindow.close(); } catch { /* ignore */ }
    }, { once: true });
    setTimeout(() => {
      try {
        printWindow.focus();
        printWindow.print();
      } catch {
        /* ignore print cancellation */
      }
    }, 120);
  }

  // 1. Add "Print / Save PDF" button in #reportDialog header when Dashboard view is active
  let printBtn = document.getElementById('f7PrintReportBtn');
  if (!printBtn && headerActions && dashboardViewToggle) {
    printBtn = document.createElement('button');
    printBtn.type = 'button';
    printBtn.id = 'f7PrintReportBtn';
    printBtn.className = 'pdf-download';
    printBtn.setAttribute('aria-label', 'Print or save screening report as PDF');
    printBtn.title = 'Print or save the live screening report as PDF';
    printBtn.innerHTML = '<i data-lucide="printer"></i><span>Print / Save PDF</span>';
    printBtn.addEventListener('click', printDashboardReport);
    headerActions.insertBefore(printBtn, dashboardViewToggle);
    refreshIcons();
  }

  const syncPrintButtonVisibility = () => {
    if (!printBtn || !reportViewer) return;
    printBtn.hidden = !reportViewer.hidden;
  };
  syncPrintButtonVisibility();

  if (reportViewer) {
    const viewerObserver = new MutationObserver(syncPrintButtonVisibility);
    viewerObserver.observe(reportViewer, { attributes: true, attributeFilter: ['hidden'] });
  }

  // 2. Calm legacy PDF attachment fallback notice when AeolusAI_Sample_Report.pdf or site PDF is missing
  let mutatingFallback = false;
  let stateObserver = null;
  let srcObserver = null;
  function syncLegacyPdfNotice() {
    if (mutatingFallback || !reportViewerState) return;
    const sourceText = reportSourceState?.textContent || '';
    const titleText = reportViewerState.querySelector('strong')?.textContent || '';
    const msgText = reportViewerMessage?.textContent || '';
    const combined = `${sourceText}\n${titleText}\n${msgText}`;
    const isError = reportViewerState.classList.contains('is-error');
    const isInfo = reportViewerState.classList.contains('f7-is-info');
    const isMissing = !reportViewerState.hidden && (isError || isInfo) && isLegacyPdfMissingText(combined);

    if (isMissing) {
      mutatingFallback = true;
      try {
        const siteName = document.getElementById('dashboardSiteName')?.textContent?.trim()
          || store?.site?.()?.name
          || '';
        const info = formatLegacyPdfFallbackState(siteName);

        if (reportSourceState && reportSourceState.textContent !== info.headerLabel) {
          reportSourceState.textContent = info.headerLabel;
        }
        if (reportDownload) {
          reportDownload.title = 'No legacy PDF file is attached — use Print / Save PDF from the Dashboard view';
        }
        if (isError) reportViewerState.classList.remove('is-error');
        if (!isInfo) reportViewerState.classList.add('f7-is-info');
        if (reportViewerState.getAttribute('role') !== 'status') {
          reportViewerState.setAttribute('role', 'status');
        }
        reportViewerState.querySelector('.pdf-retry')?.remove();

        const strongEl = reportViewerState.querySelector('strong');
        if (strongEl && strongEl.textContent !== info.title) strongEl.textContent = info.title;
        if (reportViewerMessage && reportViewerMessage.textContent !== info.message) {
          reportViewerMessage.textContent = info.message;
        }

        if (!reportViewerState.querySelector('.f7-fallback-actions')) {
          const actions = document.createElement('div');
          actions.className = 'f7-fallback-actions';

          const backBtn = document.createElement('button');
          backBtn.type = 'button';
          backBtn.className = 'f7-fallback-btn is-primary';
          backBtn.innerHTML = '<i data-lucide="layout-dashboard"></i><span>Back to Dashboard</span>';
          backBtn.addEventListener('click', () => {
            if (reportViewer && !reportViewer.hidden) {
              dashboardViewToggle?.click();
            }
          });

          const exportBtn = document.createElement('button');
          exportBtn.type = 'button';
          exportBtn.className = 'f7-fallback-btn';
          exportBtn.innerHTML = '<i data-lucide="printer"></i><span>Print / Save PDF</span>';
          exportBtn.addEventListener('click', printDashboardReport);

          actions.append(backBtn, exportBtn);
          reportViewerState.append(actions);
          refreshIcons();
        }
      } finally {
        stateObserver?.takeRecords();
        srcObserver?.takeRecords();
        mutatingFallback = false;
      }
      return;
    }

    if (reportViewerState.hidden || (!isError && !isMissing)) {
      const hasActions = !!reportViewerState.querySelector('.f7-fallback-actions');
      if (isInfo || hasActions) {
        mutatingFallback = true;
        try {
          reportViewerState.classList.remove('f7-is-info');
          reportViewerState.querySelector('.f7-fallback-actions')?.remove();
        } finally {
          stateObserver?.takeRecords();
          srcObserver?.takeRecords();
          mutatingFallback = false;
        }
      }
    }
  }

  if (reportViewerState) {
    stateObserver = new MutationObserver(syncLegacyPdfNotice);
    stateObserver.observe(reportViewerState, {
      attributes: true,
      attributeFilter: ['hidden', 'class'],
      childList: true,
      subtree: true,
    });
  }
  if (reportSourceState) {
    srcObserver = new MutationObserver(syncLegacyPdfNotice);
    srcObserver.observe(reportSourceState, { childList: true, characterData: true, subtree: true });
  }
  syncLegacyPdfNotice();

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
      syncPrintButtonVisibility();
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
