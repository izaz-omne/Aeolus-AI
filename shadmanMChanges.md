# Shadman M Changes

A record of changes to this project, starting with the work on the dashboard (`AeolusAi.html`), newest first.

Earlier changes (up to the pricing section) are in `shadman changed.md`.

## Changes

### 2026-12-14: Card for a whole site
- **What changed:** Clicking a site name on the 2D map opens a card like the turbine card: status dot, installed size, and Analyze site, Compare nearby, View details and Monthly energy. The figures are estimates from modelled wind, before wake and electrical losses.
- **Files:** `js/app.js`
- **Why:** Shadman wanted the same details for a site as for each turbine.

### 2026-12-14: Questions type themselves into the ask bar
- **What changed:** The ask bar on the landing page now types out common questions, holds each one still, then cuts straight to the next, to invite visitors. It stops while someone is using the bar, and does not animate if the computer asks for reduced motion.
- **Files:** `js/faq-bot.js`, `css/faq-bot.css`
- **Why:** Shadman asked for a typing effect to hook visitors.

### 2026-12-14: Turbine card on the map
- **What changed:** Clicking a turbine on the 2D map or in the 3D view opens a card with its number and a status dot (generating, idle, stopped or no data) and four buttons: Analyze turbine, Compare nearby, View details and Monthly energy. The values are estimates from modelled wind, not live readings. Wake effects are not calculated, so turbines on a site show the same energy.
- **Files:** `js/app.js`, `css/app.css`
- **Why:** Shadman wanted information on each turbine.

### 2026-12-14: "Ask AeolusAI" bar on the landing page
- **What changed:** Under the main heading there is now an ask bar with four suggestions (Best offshore site?, Estimate generation, Optimize layout, Compare costs). Using either opens the chat, which now slides in from the right as a side panel; the round chat button opens the same panel. Answers are still pre-written.
- **Files:** `index.html`, `js/faq-bot.js`, `css/faq-bot.css`
- **Why:** Shadman asked for this look with a smooth animation.

### 2026-12-14: Clouds and zoom when going from 2D to 3D
- **What changed:** Choosing 3D from the 2D map now rolls clouds over the map, switches to 3D behind them, then parts them while the camera zooms down onto the selected site. The clouds stay until the terrain has loaded. They are skipped when no site is selected or the computer asks for reduced motion.
- **Files:** `js/app.js`, `css/app.css`
- **Why:** Shadman asked for it.

### 2026-12-14: AI button gets the sparkle logo and a glow
- **What changed:** Removed the "AI summary" button from the Analysis bar. The "AI" button now uses the sparkle logo and has a steady glow on the logo only. The AI executive summary is still at the top of Overview.
- **Files:** `AeolusAi.html`, `css/app.css`
- **Why:** Shadman asked for it.

### 2026-12-14: AI summary is English only
- **What changed:** Removed the Bangla choice from the AI executive summary, in the side panel and the report, and the mentions of Bangla next to it.
- **Files:** `js/features/ai-summary.js`
- **Why:** Shadman wanted English only.

### 2026-12-14: AI summary moved to the top
- **What changed:** In the right panel, the AI executive summary is now above the site overview and screening yield.
- **Files:** `AeolusAi.html`, `css/app.css`
- **Why:** Shadman asked for it on top.

### 2026-12-14: Month-by-month report, View report button removed
- **What changed:** The report now covers the last 12 complete months. A row of month bars (for example Dec to Nov) picks which month the report shows, and a "Month by month" table lists mean wind, capacity factor, gross energy and main direction with a 12-month total. Data is modelled history from Open-Meteo. The "View report" button in the site overview is removed; open the report with Report in the Analysis bar.
- **Files:** `js/app.js`, `css/app.css`, `js/features/polish-demo.js`
- **Why:** Shadman wanted a monthly report and did not need the extra button.

### 2026-12-14: The map can no longer be tilted at all
- **What changed:** The compass button and both 3D Terrain buttons could still tilt the 2D map, so they are removed from view and tilt is switched off. The separate 3D view is unchanged.
- **Files:** `js/app.js`, `AeolusAi.html`
- **Why:** Shadman did not want the map to leave 2D.

### 2026-12-14: The 2D map stays flat
- **What changed:** Dragging with the right mouse button no longer tilts or turns the 2D map. Touch and keyboard rotation are off too. Dragging with the left button still moves the map. The 3D Terrain button and the 3D view work as before.
- **Files:** `js/app.js`
- **Why:** Shadman wanted the map to stay in 2D.

### 2026-12-14: Right panel scrolls, map legend no longer vanishes
- **What changed:** The right panel no longer grows taller than the window. Before, a long panel could not be scrolled and pushed the map legend and zoom label off the screen. This came from the icon bar change.
- **Files:** `css/app.css`
- **Why:** Shadman reported both problems.

### 2026-12-14: Right panel open by default again
- **What changed:** On wide screens the dashboard now loads with the right panel open on Overview. Overview shows the site overview, screening yield, AI summary and turbine details again. Clicking the Overview icon closes it. Narrow screens still start with it closed.
- **Files:** `js/app.js`, `css/app.css`
- **Why:** Shadman wanted the information back that was hidden by the icon bar.

### 2026-12-14: Fixes before pushing
- **What changed:** Reopening the report now retries wind data that failed to load. A widened AI panel no longer covers the map when the window is made smaller. On phones, the Sites hint no longer covers the icon bar while a panel is open.
- **Files:** `js/app.js`, `css/app.css`
- **Why:** Found while checking the changes before the push.

### 2026-12-13: Report now covers the last 30 days
- **What changed:** The site report's wind figures, charts, wind rose, capacity factor, turbine comparison and notes use the last 30 days of hourly wind from Open-Meteo instead of the 48-hour forecast. The wind chart shows one point per day. Site readings add the average output and gross energy for the 30 days. These are modelled values, not measurements. The rest of the dashboard still uses the 48-hour forecast.
- **Files:** `js/app.js`
- **Why:** Shadman wanted the report to cover one month.

### 2026-12-13: Removed What-if and the "No site selected" text
- **What changed:** What-if was removed from the icon bar. The top bar no longer says "No site selected"; site details appear there only after a site is selected. The finance estimator is unchanged while the backend engineer prepares the finance service.
- **Files:** `AeolusAi.html`, `css/app.css`, `js/app.js`
- **Why:** Shadman asked for both.

### 2026-12-13: Built the finance estimator
- **What changed:** The Finance panel now takes build cost, running cost, electricity price, capacity factor, project life, discount rate and energy uncertainty, and shows CAPEX, OPEX, LCOE, IRR, payback, yearly revenue and P50/P90 energy for the selected site. Costs, price and capacity factor start empty; life (20), discount rate (8%) and uncertainty (10%) are editable examples. It is a simple pre-tax estimate and nothing is saved.
- **Files:** `js/features/finance.js` (new), `AeolusAi.html`, `css/app.css`, `js/app.js`
- **Why:** Shadman asked for the estimator to fill the Finance panel.

### 2026-12-13: Added a Finance icon
- **What changed:** The icon bar has a new "Finance" option where Ranking was. It lists CAPEX, OPEX, LCOE, IRR, payback and P50/P90 with no figures, marked "Not available yet", because the dashboard does not calculate them.
- **Files:** `AeolusAi.html`, `css/app.css`
- **Why:** Shadman asked for a finance icon in place of Ranking.

### 2026-12-13: Resizable AI panel, removed Ranking, added a Sites prompt
- **What changed:** The AI panel can be dragged by its left edge to make it wider (double-click the edge to reset). Other panels keep their normal size. Ranking was removed from the icon bar. When the sites panel is hidden, its button now says "Sites" with a pulsing dot, and a short hint points to it until it is opened.
- **Files:** `AeolusAi.html`, `css/app.css`, `js/app.js`
- **Why:** Shadman wanted a bigger chat when needed, no Ranking, and a way for customers to notice the hidden sites panel.

### 2026-12-13: Made the icon bar a floating card and renamed Assistant to AI
- **What changed:** Removed the button that hid the right side, so the options are always visible. The icon bar is now a floating card titled "Analysis" that ends after the last option, with the map around it. "Assistant" now reads "AI".
- **Files:** `AeolusAi.html`, `css/app.css`, `js/app.js`, `js/features/polish-demo.js`
- **Why:** Shadman wanted customers to always see the options, like the reference picture.

### 2026-12-13: Turned the dashboard's right panel into an icon bar
- **What changed:** The three tabs at the top of the right panel are now a slim icon bar on the far right: Overview, Wind, Yield, What-if, Ranking, Report, AI summary and Assistant. Each icon opens only its own content; clicking it again closes the panel so the map gets the space. The panel starts closed. Report opens the site report and asks you to select a site first if none is selected. The left side is unchanged.
- **Also fixed:** With a site selected, the top bar could be wider than the screen and push the right side out of view. Opening the chat could also slide the page sideways.
- **Files:** `AeolusAi.html`, `css/app.css`, `js/app.js`
- **Why:** Shadman wanted the options on the right side as icons, to make better use of space.
