# Submission Checklist — INCursion: Last Stand

**Hackathon:** Reddit Game of the Day Hackathon 2026 (`https://redditgameofday2026.devpost.com/`)  
**Important Rule Reminder:** Upload (`devvit upload`) and playtest on a public test subreddit (`< 200` members). Do **not** run `npm run launch` / `devvit publish` for App Directory review unless explicitly desired after hackathon judging.

---

## Pre-Submission Technical Checks (Completed Locally)

- [x] `npm run type-check` passes with zero errors (`tsc --build`)
- [x] `npm run lint` passes with zero errors (`eslint src`)
- [x] `npm test` passes all unit, replay validation, ranked-attempt lock, streak, and leaderboard tests
- [x] `npm run build` succeeds (`dist/client` and `dist/server/index.cjs` built cleanly)
- [x] Original universe, characters, mechanics, UI, and procedural icon (`public/assets/app-icon.png`) verified with zero third-party franchise assets
- [x] Upstream BSD-3-Clause `LICENSE` and attribution preserved in `LICENSE` and `README.md`
- [x] `docs/RESEARCH_NOTES.md` and `README.md` complete

---

## Manual Deployment & Devpost Submission Items

1. **Authenticate Devvit CLI**
   - Run `npm run login` and verify your Reddit developer account is active.
2. **Upload App (Do Not Publicly Publish)**
   - Run `npm run deploy` (runs `type-check`, `lint`, and `devvit upload`).
   - Record your **Devvit App Listing URL**: `https://developers.reddit.com/apps/incursion-last-stand`
3. **Create / Configure Public Test Subreddit (`< 200` members)**
   - Create or use a **public** subreddit with fewer than 200 members (e.g., `r/incursion_last_stand_dev`), or adjust the playtest subreddit privacy to public if initially created privately by `u/devvit-dev-bot` so hackathon judges can access the demo post directly.
   - Install the uploaded app version onto that public test subreddit (`devvit install <subreddit> incursion-last-stand`).
4. **Verify Live Public Demo Post**
   - Installing triggers `/internal/triggers/on-app-install` (or use mod menu **Post Daily Incursion**) to create a live Interactive Post.
   - Play through a full Ranked Daily run, test Practice mode, inspect the Daily Leaderboard, and test **Share Result as Comment** in the live Reddit thread (desktop and mobile Reddit app if available).
   - Record the **Public Demo Post URL**: `https://www.reddit.com/r/<your_public_test_subreddit>/comments/<post_id>/`
5. **Public GitHub Repository**
   - Push the repository to a public GitHub repo and verify `README.md`, `LICENSE`, and `docs/RESEARCH_NOTES.md` are visible.
6. **Optional Demo Video (< 60 seconds)**
   - Record a concise (< 60s) gameplay walkthrough showing Hero Draft, Telegraphed Boss Intent + Rift Shift, Victory Debrief, and Daily Leaderboard; upload to YouTube/Vimeo.
7. **Submit on Devpost**
   - Attach: App Listing URL, Public Demo Post URL, Game Description, Public GitHub Repository URL, and optional Demo Video.
8. **Optional Developer Feedback Survey**
   - Complete the official survey if desired:  
     `https://docs.google.com/forms/d/e/1FAIpQLSf7h7l0ARiuzSEYYE0CNryT-4paovdUJRj96ifqNw8RK1Dr1g/viewform`
