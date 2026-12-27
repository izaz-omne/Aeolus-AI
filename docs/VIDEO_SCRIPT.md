# The 180-second video

The submitted video, https://youtu.be/SLEeXIhNtjs, was made before the Grid Planner. It shows the wind part well, but not usage, forecast,
control and savings. This script is for a new version. If time is short, keep the old start (0:00 to 0:30) and its product walk-through,
and put the rows from 0:36 to 2:18 of this script in place of the diagrams from 1:33 on.

For the submission link. It is not the talk with 19 slides (`DEMO_SCRIPT.md`): the video shows the running product and spends most of
its time on the four steps of the challenge: **usage, forecast, control, savings**. About 350 words, spoken calmly. Hard limit:
180 seconds; aim for 172.

## Before recording

1. Wake the server: open https://aeolusai.vercel.app/grid/ and wait until numbers show. Open `/dashboard` and `/docs` in two more tabs.
2. Sign in as the operator, so that **Approve** works. Hide bookmarks, e-mail address and notifications.
3. Screen 1920 x 1080, browser zoom 110 %, text large enough for a phone. Record the sound with a headset. Add English subtitles.
4. Record in five parts and join them. Do not speed up the product and do not cut away waiting without saying so.
5. Read the numbers on the screen while recording. If one differs from this script, say the one on the screen.

## Script

| Time | On the screen | Say |
|---|---|---|
| 0:00 | `/docs`, slide 1 | "Bangladesh cut power on 246 of 340 days this year. It wants much more wind power. But a wind plant in the wrong place, or wind at the wrong hour, does not help." |
| 0:15 | `/dashboard`: choose a place, build the plant | "Aeolus AI builds the plant on the screen first. We choose a place at sea. The server works out energy, cost and risk. It also says no: at today's price even the best place pays only on the hopeful estimate. So measure first." |
| 0:36 | `/grid/`, **Today, live**, **Usage** | "Now the grid. This is the country's electricity use, hour by hour, from the operator's own public log." |
| 0:47 | **Forecast** | "The AI forecasts the day. Over 340 days it had never learned from, it missed by 3.7 percent. 'Same as yesterday' missed by 6.2." |
| 0:58 | `/docs`, *Forecasts sealed before the day* | "And one forecast we wrote down the evening before and locked. The grid then marked it: 2.7 percent, against 8.1. That is one day, not a proof." |
| 1:10 | `/grid/`, **23 September**, **Plan** | "Here is a day with power cuts, and 1,000 megawatts of virtual wind. Charging, cooling and factories could move to better hours. Rules check every plan." |
| 1:24 | Close one hour, the plan changes; then **Approve this plan** | "The control room can close an hour, and the plan obeys. A person approves it, and the decision goes into a log. We switch nothing." |
| 1:38 | **Try to break it** | "Now we attack it: false meter data, a changed plan, no wind at all. Nine tests of our own, nine stopped." |
| 1:50 | **Savings** | "Over 335 real days, replayed: wind alone takes 198 megawatts off the highest hour. With our plan, 658. The best simple rule reaches 515." |
| 2:04 | Stay on **Savings** | "Two honest limits. One good timetable a month reaches 639, so the daily plan is for unusual days. And power cuts only shrink more if oil plants have power to spare." |
| 2:18 | `/grid/business/` | "One company can use it today with its own meter file. On 45 real meters it had never seen, the AI beat the best simple way: 5.1 against 5.9 percent." |
| 2:32 | `/docs`, slide 11 | "Wind developers pay first: from 49 dollars a month. Nobody pays yet. In January we want 40 talks and one measured evening." |
| 2:43 | `/docs`, last slide | "Real data, open tests, still a simulation. We look for a developer with a site and a grid engineer who checks us. Aeolus AI: the right place, the right hour." |
| 2:56 | End | |

## Check afterwards

- [ ] Not longer than 180 seconds.
- [ ] All four words are heard and seen in this order: usage, forecast, control, savings.
- [ ] "Could move", never "we moved". Virtual wind plant, not virtual power plant.
- [ ] No e-mail address, key or private name in the picture.
- [ ] The link opens in a private window without signing in.
