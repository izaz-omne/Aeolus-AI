# n8n to Telegram: Pallab's guide (local, no repo code)

> **This is a second, hand-built workflow that we did not test again.** The tested one, with its ready file, is in [backend/docs/N8N_GUIDE.md](backend/docs/N8N_GUIDE.md).

**Goal:** a workflow that wakes the live AEOLUS API, logs in, ranks the Bangladesh sites, gets physics and ML yield plus an AI summary for the top site, and sends one message to Telegram. It runs on your laptop in Docker and calls `https://aeolus-planner-api.onrender.com`. Cost: $0.

**Do this after the backend steps PB1 to PB4 are merged and deployed, or earlier if you want: it only uses endpoints that already exist.** Do one part at a time and stop when something does not match.

---

## Part 1. Start n8n (about 10 minutes)

Source: n8n's own Docker page (https://docs.n8n.io/hosting/installation/docker). That page marks plain `docker run` as the outdated method and recommends Docker Compose, but still lists the commands below. They are fine for a local demo. If they fail, use the Compose steps on that page.

1. Start Docker Desktop and wait until it says it is running.
2. Open **Git Bash** and run:
   ```
   docker volume create n8n_data
   ```
   This makes a folder n8n keeps its saved workflows in.
3. Run (one line per `\`, or paste as one line):
   ```
   docker run -it --rm --name n8n -p 5678:5678 -e GENERIC_TIMEZONE="Asia/Dhaka" -e TZ="Asia/Dhaka" -e N8N_ENFORCE_SETTINGS_FILE_PERMISSIONS=true -v n8n_data:/home/node/.n8n n8nio/n8n
   ```
4. Open http://localhost:5678 in your browser. n8n asks you to create an owner account the first time. Use any email and a password you remember.
5. Stop it later with Ctrl+C. Your workflows stay in `n8n_data`.

**Check:** you can see the n8n editor in the browser.

## Part 2. Telegram bot (about 10 minutes)

1. In Telegram, search **@BotFather**, send `/newbot`, choose a name and a username that ends in `bot`.
2. BotFather sends a **token**. Treat it like a password: never paste it in chat, git, Postman files or the workflow JSON.
3. Open a chat with your new bot and send it any message (for example "hi").
4. Find your chat id: in your browser open `https://api.telegram.org/bot<YOUR_TOKEN>/getUpdates` (replace the part in angle brackets). Look for `"chat":{"id": ...}`. Do this in a private window, then close it.
5. In n8n: **Credentials, Create credential, Telegram API**, paste the token, save.

**Check:** you have the token saved in n8n and a chat id number written somewhere private.

## Part 3. Save the AEOLUS login in n8n (never in the workflow)

Your admin email and password must live in n8n's credential store only. In n8n create a credential for the login request (an HTTP credential type such as **Custom Auth** that holds the JSON body, or the closest option your n8n version shows; **verify in the UI**). Do not type the password into a node's body field, because exports and screen recordings would show it.

## Part 4. Build the workflow

Create a new workflow named `AEOLUS daily site brief`. Add nodes in this order. Set **Timeout to 180000 ms** (3 minutes) on every HTTP node, because Render can need up to 2 minutes to wake. Use only paths and field names from the live API: open https://aeolus-planner-api.onrender.com/openapi.json or your Postman collection, and **check the real names; the ones below are what I expect, not verified**.

| # | Node | What it does |
|---|---|---|
| 1 | **Manual Trigger** | Starts the run when you click Execute. Add a Schedule Trigger later only if you will really keep n8n running |
| 2 | **HTTP Request "Wake"** | `GET https://aeolus-planner-api.onrender.com/health`, timeout 180000. Wakes the server |
| 3 | **HTTP Request "Login"** | `POST /api/v1/auth/login` with the credential from Part 3. The response holds `accessToken` (valid 30 minutes, so log in on every run) |
| 4 | **HTTP Request "Rank"** | `GET /api/v1/reference-sites/rank` (check whether it takes `?state=BD`). Header `Authorization: Bearer {{ $('Login').item.json.accessToken }}` |
| 5 | **Code or Edit Fields "Pick top site"** | Takes the first item of the ranking. Run the node once and look at its output to find the site id and name |
| 6 | **HTTP Request "Yield"** | `GET /api/v1/sites/{id}/yield` (physics), same Bearer header |
| 7 | **HTTP Request "Yield ML"** | `GET /api/v1/sites/{id}/yield/ml` (ML correction and the `extrapolating` flag) |
| 8 | **HTTP Request "Summary"** | `POST /api/v1/sites/{id}/summary` with body `{"language": "en"}` |
| 9 | **Code "Build message"** | Builds the text (see below) |
| 10 | **Telegram "Send Message"** | Your Telegram credential, your chat id, text from node 9 |

**One thing to verify at node 5:** the ranking may return reference-site ids that are not the same as the ids that `/sites/{id}/summary` accepts. If node 8 returns "not found", look the site up by name with `GET /api/v1/sites` and use that id instead.

**What the message must contain (project rule 14):** the top site's name; physics and ML values **side by side** (for example capacity factor and yearly energy for each); the `extrapolating` warning when it is true; the summary text (cut to under 3,500 characters, because Telegram's limit is 4,096); and the exact line `demo screening data, not bankable`.

Skeleton for node 9 (fill in the real field names after looking at the outputs of nodes 5 to 8):
```js
const site = $('Pick top site').first().json;
const phys = $('Yield').first().json;
const ml = $('Yield ML').first().json;
const sum = $('Summary').first().json;

// TODO: replace these field names with the real ones from the node outputs
const text = [
  'AEOLUS daily site brief',
  'Top site: ' + site.name,
  'Physics: CF ' + phys.capacity_factor + ' | ' + phys.aep_mwh + ' MWh/yr',
  'ML corrected: CF ' + ml.corrected_cf + ' | ' + ml.aep_mwh + ' MWh/yr' + (ml.extrapolating ? '  (EXTRAPOLATING)' : ''),
  '',
  String(sum.summary || '').slice(0, 3500),
  '',
  'demo screening data, not bankable'
].join('\n');

return [{ json: { text } }];
```

**Check:** click **Execute workflow**. Every node turns green and your phone gets the Telegram message. The first run may take about 2 minutes while Render wakes.

**If Telegram cannot be set up:** leave node 10 out and show the final output of node 9 in n8n's execution view. Say honestly that Telegram was not used.

## Part 5. Export and prepare for the demo

1. In the workflow menu choose **Download** to export the JSON. Open the file in a text editor and search for your password, your email and the Telegram token. **None of them may appear.** n8n normally exports only credential references, but check anyway. Save it as `docs/n8n/aeolus_daily_brief.json` only if the check is clean.
2. Keep Docker Desktop and the n8n container ready on the laptop you take on Dec 26. Run the workflow once the evening before and once on the morning of the demo.
3. Record a short screen recording of a full run (below) as a backup.

**Recording checklist:** Docker Desktop running; n8n editor open; click Execute; show each node going green; show the Telegram message on your phone or desktop Telegram; show the message containing physics and ML side by side and the disclaimer. Do not show the credential screens.

## Part 6. Honest text for the scoring form

> A self-hosted n8n workflow running locally in Docker, started manually (or on a schedule while n8n is running). It wakes the live AEOLUS API on Render, logs in with a stored credential, fetches the Bangladesh site ranking, retrieves physics and ML-corrected yield and an AI-written summary for the top-ranked site, and sends a formatted message with the screening disclaimer to a Telegram chat. n8n runs on a team laptop, not on the cloud server. Integrations: AEOLUS REST API (JWT), Telegram Bot API.

Rules: tick only what you really ran. Do not describe a schedule unless it is activated and was shown running. Do not say n8n runs in the cloud.

## Problems and quick answers

- **Login node returns 401 or 422:** the body field names are different from what I guessed. Copy them from your Postman login request.
- **A node times out:** Render was asleep. Run the Wake node again and wait 2 minutes.
- **Rate limit (429):** wait a minute and run again. Login is limited to 5 per minute per IP.
- **Telegram node says chat not found:** you have not sent your bot a first message, or the chat id is wrong.
