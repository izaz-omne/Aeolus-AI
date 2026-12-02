# Chat SSE Streaming UI — Implementation Report

Updated the AEOLUS Assistant chat UI in [AeolusAi.html](../AeolusAi.html) to stream replies live over Server-Sent Events (`POST /chat/stream`) with a `"Thinking…"` state, smooth character pacing, Stop/abort support, smart auto-scrolling, and full error handling.

---

## 1. Codebase Discovery Summary

- **Frontend Stack:** Plain HTML/CSS/vanilla JavaScript static app ([package.json](../package.json), [dev-server.mjs](../dev-server.mjs), [vercel.json](../vercel.json)) — no React or Shopify Hydrogen framework is present.
- **Chatbot UI & Logic:** Located inside [AeolusAi.html](../AeolusAi.html):
  - **Markup:** `#assistantSec`, `#aiLog`, and `#aiForm` ([AeolusAi.html](../AeolusAi.html#L1133-L1142)).
  - **Styles:** `.ai-*` rules ([AeolusAi.html](../AeolusAi.html#L397-L459)).
  - **Markdown & Math Rendering:** `renderReply()` uses `marked.parse` (with `mathExtension` for `\[...\]`, `$$...$$`, and `\(...\)`), `DOMPurify.sanitize`, and `katex.render` ([AeolusAi.html](../AeolusAi.html#L3413-L3436)).
  - **Previous Send Logic:** `sendAi()` called `Api.fetch('/chat', ...)` and appended raw `TextDecoder` chunks from `POST /chat` directly without SSE event framing, thinking state, pacing, or a Stop button.
- **Backend URL & Auth Configuration:** Configured in [AeolusAi.html](../AeolusAi.html#L2818-L2875):
  - `HOSTED_API_BASE = 'https://aeolus-api.onrender.com/api/v1'`
  - `API_BASE = ['localhost', '127.0.0.1'].includes(location.hostname) ? 'http://localhost:8000/api/v1' : HOSTED_API_BASE`
  - `Api.fetch(path, options)` prefixes `${API_BASE}${path}`, attaches `'Content-Type': 'application/json'` and `Authorization: Bearer ${session?.accessToken}`, and automatically refreshes expired access tokens on `401`.

---

## 2. Implemented Changes

| Requirement | Implementation | Location |
|---|---|---|
| **1. SSE `POST /chat/stream` fetch & `TextDecoder`** | Switched `sendAi()` from `/chat` to `Api.fetch('/chat/stream', ...)` via shared `presentReply()`, preserving `{ messages }`, `Authorization`, `401` refresh/session-expiry handling, and `res.body.getReader()` + `new TextDecoder()` (`{ stream: true }`). | [AeolusAi.html](../AeolusAi.html#L3692-L3770) |
| **2. `\n\n` buffering & `data: ` parsing** | Buffered incoming text normalized on `\r\n`, split on `\n\n` while keeping the incomplete tail in `sseBuffer`, parsed each `data:` line as JSON, handled `thinking`, `token`, `error`, and terminated on `data: [DONE]`. | [AeolusAi.html](../AeolusAi.html#L3711-L3763) |
| **3. Thinking state, smart auto-scroll, disabled controls & Stop** | Immediately inserts an empty bot bubble in `.is-thinking` showing `Thinking` with animated `.ai-dots`, clears thinking on the first `token`, disables `#aiIn` and `#aiSendBtn`, reveals `#aiStopBtn` (`AbortController`), and auto-scrolls unless the user scrolls up (resuming when scrolled back to bottom). | [AeolusAi.html](../AeolusAi.html#L448-L459), [L1141](../AeolusAi.html#L1141), [L3448-L3648](../AeolusAi.html#L3448-L3648) |
| **4. Adaptive character pacing & Stop-only flush** | Queues incoming code points (`[...chunk]`) at base `STREAM_CHAR_MS = 14` ms/char, scaling chars per tick (`1 + Math.floor(remaining / 150)`) with a `STREAM_MAX_DISPLAY_MS = 12000` ms hard cap. Does **not** flush on `[DONE]`; flushes only when Stop is pressed. | [AeolusAi.html](../AeolusAi.html#L3440-L3443), [L3568-L3630](../AeolusAi.html#L3568-L3630), [L3662-L3668](../AeolusAi.html#L3662-L3668) |
| **5. Throttled Markdown & LaTeX rendering** | Re-renders accumulated `reply` via `renderReply(bubble, body)` (`marked` + `DOMPurify` + `katex`) throttled to `STREAM_RENDER_MS = 50` ms while draining (and immediately on first char, queue end, Stop, or error). | [AeolusAi.html](../AeolusAi.html#L3444), [L3541-L3560](../AeolusAi.html#L3541-L3560) |
| **6. Local answer thinking delay & shared pipeline** | Routes signed-in layout/forecast answers and signed-out built-in guide answers (`deliver()`) through `presentReply()` with a randomized `LOCAL_THINK_MIN_MS = 600` to `LOCAL_THINK_MAX_MS = 1600` ms thinking delay (plus length bonus capped at `LOCAL_THINK_CAP_MS = 2000` ms), followed by gradual typing and action/chip attachment on completion. | [AeolusAi.html](../AeolusAi.html#L3445-L3447), [L3778-L3834](../AeolusAi.html#L3778-L3834) |
| **7. Error handling & styling** | Preserved `.ai-panel`, `.ai-log`, `.ai-msg`, and `.ai-bubble.llm` styling; handles non-200 HTTP responses, SSE `{"type":"error"}` events, network drops, missing `res.body`, and empty replies without getting stuck in `.is-thinking`. | [AeolusAi.html](../AeolusAi.html#L426-L459), [L3561-L3568](../AeolusAi.html#L3561-L3568), [L3651-L3690](../AeolusAi.html#L3651-L3690) |

---

## 3. CORS Check (Backend Action Needed)

Checked the sibling backend repository (`d:\Projects\AEOLUS\windai-backend`):

- `app\main.py` configures `CORSMiddleware` with `allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]` and `allow_headers=["Authorization", "Content-Type", "X-Request-ID"]`, which already allows `/api/v1/chat/stream` requests for origins in `settings.cors_origins`.
- **Origin mismatch found:** [dev-server.mjs](../dev-server.mjs#L8) defaults to port **`5500`** (`http://localhost:5500`), whereas `d:\Projects\AEOLUS\windai-backend\.env` currently has:
  ```dotenv
  CORS_ORIGINS=http://localhost:5501,http://127.0.0.1:5501
  ```
- **What to change in the backend (no frontend workaround applied):** Update `CORS_ORIGINS` in `d:\Projects\AEOLUS\windai-backend\.env` (and your hosted Render environment variables if deploying the frontend on Vercel or another origin) to include port `5500`:
  ```dotenv
  CORS_ORIGINS=http://localhost:5500,http://127.0.0.1:5500,http://localhost:5501,http://127.0.0.1:5501
  ```
  (Include your production frontend URL, e.g. `https://<your-vercel-domain>`, when calling `https://aeolus-api.onrender.com/api/v1`.) Restart the backend after updating `.env`.

---

## 4. Verification Results

Verified after the final edit to [AeolusAi.html](../AeolusAi.html):

1. **Module Syntax Check (`node --check`):**
   - Extracted the `<script type="module">` block from `AeolusAi.html` and ran `node --check` → `Module syntax check PASSED!`.
2. **Headless Chrome End-to-End Verification (CDP against `dev-server.mjs` + local mock SSE API):**
   - **Test 1 (771-char API reply with early `[DONE]`):** Verified reply did NOT jump on `[DONE]` — progressed `53` (`230 ms`) → `216` (`730 ms`) → `354` (`1330 ms`) → `771` chars, with `marked.parse` throttled to `89` calls, KaTeX + Markdown rendered, and reasoning tokens never leaked.
   - **Test 2 (7,560-char hard-cap):** Verified progressive pacing finished in `11,417 ms` (`<= 12 s` cap) with `275` `marked.parse` calls.
   - **Test 3 (Stop during API typing):** Verified clicking `#aiStopBtn` mid-drain immediately flushed `53` → `771` chars and unlocked controls.
   - **Test 4 (Signed-in local answer):** Verified layout answer stayed in `Thinking…` for `1,173 ms`, typed gradually (`7` → `96` → `837` chars), and appended action buttons + `"Explain these numbers"` chip on completion.
   - **Test 5 (Stop during local thinking delay):** Verified timer cancellation (`Stopped.` remained untouched `1,900 ms` later) and controls unlocked immediately.
   - **Test 6 (Stop during local typing):** Verified immediate flush (`7` → `838` chars) and control unlock.
   - **Test 7 (Signed-out local guide):** Verified built-in guide answers also entered `Thinking…` (`1,182 ms`) and typed out gradually (`6` → `568` chars) with Markdown formatting.
   - **Console / Runtime errors:** `0` console errors and `0` uncaught exceptions.

---

## 5. Modified & Created Files

- **Modified:** [AeolusAi.html](../AeolusAi.html) — SSE streaming client for `POST /chat/stream`, `"Thinking…"` indicator, character pacing queue, Stop button (`AbortController`), smart auto-scroll, and error handling.
- **Created:** [docs/chat_streaming_report.md](chat_streaming_report.md) — this implementation and verification report.

---

## 6. How to Test in the Browser

1. Ensure `CORS_ORIGINS` in `windai-backend/.env` includes `http://localhost:5500,http://127.0.0.1:5500`, then start the backend on port `8000`.
2. Start the frontend dev server from `d:\Projects\AEOLUS\windai-frontend`:
   ```powershell
   npm run dev
   ```
3. Open `http://localhost:5500/dashboard` in your browser.
4. Click **Settings** (top-right gear icon) and sign in with your backend account.
5. Open the **Assistant** tab in the right panel and send a general wind-energy question (e.g., `"Explain how wake losses affect offshore wind farm spacing using Markdown and an equation"` — note that questions matching local layout/forecast calculators are still answered locally in the browser).
6. Confirm:
   - `"Thinking…"` with animated dots appears immediately, and `#aiIn` + Send are disabled while **Stop** is shown.
   - Reply text streams in smoothly once the first token arrives, formatting Markdown/LaTeX live.
   - Scrolling up pauses auto-scroll; clicking **Stop** mid-reply immediately aborts the request and unlocks the input.
   - Stopping the backend or sending with an invalid state shows an error inside the bubble instead of leaving `"Thinking…"` stuck.
