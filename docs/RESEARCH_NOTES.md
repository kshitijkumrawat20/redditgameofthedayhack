# Research Notes — INCursion: Last Stand

**Project:** INCursion: Last Stand (Reddit Game of the Day Hackathon 2026)  
**Base Repository:** [CozyTownGames/Cattack](https://github.com/CozyTownGames/Cattack) (BSD-3-Clause)  
**Date:** 2026-12-06

---

## 1. Resources Consulted & Accessibility

The following official hackathon, Devvit, and design reference resources were consulted via web search and repository inspection:

| Resource | Status | Key Takeaways |
| --- | --- | --- |
| Devpost Hackathon Overview & Rules (`redditgameofday2026.devpost.com`, `/rules`) | Consulted via web search | Build a daily game using Devvit Interactive Posts running natively inside a Reddit post; four equally weighted criteria (Delightful UX, Polish, Reddit-y, Daily Content); requires app link, public demo post in a public subreddit with `< 200` members, `README.md`, text description; upload/playtest preferred without public app publication during hackathon. |
| Devvit Web Overview & Quickstart (`developers.reddit.com/docs/...`) | Consulted via web search | Full-stack web architecture: Vite + client WebView + Hono/Express serverless backend (`@devvit/web/server` and `@devvit/web/client`), configured via `devvit.json`. |
| Interactive Posts (`interactive_posts_overview`) | Consulted via web search | Supports HTML-based splash/inline views (`default` entry) and expanded game viewports (`height: "regular" \| "tall"`), `requestExpandedMode` transitions, and `reddit.submitCustomPost`. |
| Devvit Redis (`capabilities/server/redis`) | Consulted via web search | Serverless environment with no local filesystem; Redis (`redis.get`, `redis.set`, `redis.incrBy`, `redis.zAdd`, `redis.zRange`, `redis.zScore`, `redis.zRank`, `redis.zCard`, `hSet`, `hSetNX`) provides subreddit-scoped persistence. Max Redis request size: 5 MB; storage: 100 MB unpublished / 5 GB published. |
| Reddit API (`capabilities/server/reddit-api`) | Consulted via web search | `reddit.getCurrentUsername()`, `reddit.submitCustomPost()`, `reddit.submitComment()`, `reddit.getSnoovatarUrl()`, `reddit.subscribeToCurrentSubreddit()`. User-attributed comments (`runAs: 'USER'`) require `SUBMIT_COMMENT` in `devvit.json` `permissions.reddit.asUser` and must only fire on explicit user button click. |
| Devvit Rules (`devvit_rules`) & FAQ (`guides/faq`) | Consulted via web search | No external linking out of Reddit, no client-side external API fetches (CSP), no WebSockets/long-running streams, `localStorage` is wiped on app version updates. Request timeout: 30s; max request payload: 4 MB; max response: 10 MB; `postData` max: 2 KB (public JSON). Local Node.js: project `package.json` specifies `>=22.2.0` (current Devvit docs recommend Node 24.18.0+ for new templates; local environment runs Node `v26.2.0`). |
| Community Engagement Playbook (`community_games`) | Consulted via web search | Bite-sized daily loops (1–5 min), shared UTC daily seed for FOMO and watercooler comparison, streaks, explicit opt-in score commenting (replying to a pinned/parent scoreboard comment or user-triggered share rather than auto-posting), avoid scroll traps (`touch-action`), clean separation of play/subscribe/comment actions. |
| `reddit/devvit-template-phaser` (`github.com/reddit/devvit-template-phaser`) | Consulted via web search (GitHub HTTP 502 on direct clone of Cattack resolved on retry; template reviewed via search summary) | Confirms standard `devvit.json` `post.dir: "dist/client"`, `server.dir: "dist/server"`, `entry: "index.cjs"`, Hono backend + Phaser client + Vite bundler pattern. |
| Existing Daily Reddit Games (`r/hotandcold`, `r/colorpuzzlegame`, `r/syllo`, `r/pocketgrids`, `r/GamesOnReddit`) | Consulted via web search | Successful daily games use a single shared UTC daily puzzle, minimal onboarding, crisp inline/mobile-friendly UI with clear buttons and zero awkward scroll traps, and comment-thread score sharing. |
| Combat Design Reference (`github.com/Pavelgq/fight-game`) | Consulted via web search | Turn-based tactical card battler with timeline/telegraphed turn planning and card-driven mechanics; validates keeping turn planning readable with explicit enemy intent previews before player commitment. |
| Devvit AI Helper (`developers.reddit.com/docs/?ask=1`) & Discord (`discord.gg/ZJQ3fmQVrm`) | Not directly queried interactively | Interactive web chat / Discord community channels were not queried directly; covered via Devvit documentation search above. |

---

## 2. Base Repository Inspection (`CozyTownGames/Cattack`)

Inspected the cloned repository (`package.json`, `devvit.json`, `LICENSE`, `AGENTS.md`, `tools/tsconfig.*.json`, `src/server/*`, `src/client/*`, `src/shared/*`, `tests/*`):

### Existing Stack & Conventions
- **License:** `BSD-3-Clause`, `Copyright (c) 2025 Reddit Inc.` (`LICENSE`). Must be preserved in full and upstream attribution noted.
- **Versions:** `@devvit/start@0.13.8`, `@devvit/web@0.13.8`, `devvit@0.13.8`, `hono@4.12.28`, `@hono/node-server@2.0.8`, `phaser@4.2.0`, `react@^19.2.7`, `typescript@5.8.3`, `vite@8.1.3`.
- **Scripts:** `npm run build` (`vite build` via `@devvit/start/vite`), `npm run type-check` (`tsc --build`), `npm run lint` (`eslint 'src/**/*.{ts,tsx}'`), `npm test` (`node --experimental-transform-types --test ...`).
- **TypeScript Strictness:** `tools/tsconfig.base.json` enables `strict: true`, `exactOptionalPropertyTypes: true`, `noUncheckedIndexedAccess: true`, `noUnusedLocals: true`, `noUnusedParameters: true`.
- **Architecture:**
  - `src/server/`: Hono app (`index.ts`) mounting `/api` (`routes/api.ts`) and `/internal` (`menu.ts`, `forms.ts`, `triggers.ts`, `scheduler.ts`).
  - `src/client/`: `splash.html` + `splash.tsx` (`default` entrypoint, inline in feed) and `game.html` + `game.ts` (`game` entrypoint). Note: Cattack runs Phaser inside `splash.tsx` as well (`SplashScene`, `CardBattleScene`, etc.) with React HUD overlays (`#ui-root`).
  - `src/shared/`: Pure TS shared modules imported by both client and server (`seed.ts` with `getDailySeed()` & `createRng()`, `api.ts`, etc.).
  - `devvit.json`: Defines `post.entrypoints.default` (`splash.html`) and `game` (`game.html`), `server.entry` (`index.cjs`), `menu`, `scheduler`, `triggers`, and `permissions`.

### Reusable vs. Replaced Components
- **Reused / Adapted:**
  - `vite.config.ts`, `tsconfig.json`, `tools/tsconfig.*.json`, `eslint.config.js`, `.prettierrc`, `LICENSE`.
  - `src/server/index.ts`, `src/server/routes/triggers.ts`, `src/server/routes/scheduler.ts`, `src/server/routes/menu.ts` (adapted for daily Incursion custom posts and daily cron at `0 0 * * *` UTC).
  - `src/shared/seed.ts` (adapted to `INCURSION-YYYY-MM-DD` UTC deterministic seeding + Mulberry32 PRNG).
  - `src/client/crispPhaserText.ts`, `src/client/uiSounds.ts` (WebAudio procedural SFX + mute setting), `src/client/soundSettings.ts` (renamed keys).
- **Replaced / Newly Authored:**
  - All Cattack game content, cat characters/sprites/tilesets/audio/UI views (`CardBattleScene`, `ExplorationScene`, `ExpeditionFlightScene`, `DailyBoosterScene`, `StarterBoosterScene`, `VsBattleIntroScene`, `CardShopView`, `CardTrophyView`, `cardBattle/*`, `playerProgress.ts`, `playerProfileSync.ts`).
  - Replaced with original **INCursion: Last Stand** domain engine (`src/shared/incursion/*`), server validation & Redis persistence (`src/server/routes/api.ts`), comic-book tactical Phaser battle arena + VFX (`src/client/scenes/BattleArenaScene.ts`), and responsive React tactical HUD (`src/client/ui/*`) that works seamlessly in both inline feed (`splash.html`) and expanded (`game.html`) views.

---

## 3. Platform Restrictions & Technical Decisions

1. **Zero Client Trust / Server-Side Replay Validation:**
   - The server generates the UTC daily encounter (`seed`, boss, phases, rift modifiers, hero pool, deterministic card draw RNG) from `INCURSION-YYYY-MM-DD`.
   - Ranked runs record every player turn action (`heroIds`, `turnActions` containing card plays / pass / counter choices) and send the full action log to `POST /api/daily/submit`.
   - The server **replays the entire combat deterministically** using the shared simulation engine (`src/shared/incursion/engine.ts`) against the daily seed. If the action log is invalid or illegal, it rejects the submission (`400`). The server computes the authoritative outcome (`victory` / `defeat`), remaining HP, turns, counters, combos, and score—never trusting client-reported scores!
2. **One Ranked Daily Attempt per Reddit Account:**
   - Tracked in Redis under `incursion:daily:{dateKey}:attempt:{playerId}` (`hSet` / `set` guard before updating leaderboard).
   - Once a ranked run finishes (victory or defeat) for that UTC day, additional runs on that day run in **Unranked Practice** mode (`mode: 'practice'`), allowing players to experiment with other 3-hero teams and optimize tactics without inflating ranked leaderboard scores.
3. **Redis Persistence (Not `localStorage`) & Small `postData`:**
   - Player profile stats (`bestScore`, `wins`, `gamesPlayed`, `currentStreak`, `bestStreak`, `lastWinDate`, `lastAttemptDate`) are persisted in Devvit Redis (`incursion:profile:{playerId}`).
   - Daily leaderboard uses Redis Sorted Set `incursion:daily:{dateKey}:leaderboard` (score = authoritative tactical score; member = `username`) plus a Redis Hash `incursion:daily:{dateKey}:entries` for metadata (team heroes, turns, victory, HP%).
   - `postData` stays minimal (`< 2 KB`) or omitted in favor of `/api/daily/state` hydration.
4. **Reddit-Native Community Experience:**
   - **Share Result to Thread:** Explicit user button (`Share Result`) after finishing a run. Calls `POST /api/daily/share` using `reddit.submitComment` (`runAs: 'USER'` with `SUBMIT_COMMENT` permission in `devvit.json`, falling back gracefully if user permission isn't available or posting under a pinned daily debrief comment if configured). Never auto-posts without explicit click.
   - **Join Community:** Explicit opt-in button (`Join`) using `reddit.subscribeToCurrentSubreddit()`.
   - **Daily Scheduled Post:** `scheduler` cron `"0 0 * * *"` creates the new UTC day's Incursion Briefing post automatically.
5. **Responsive Comic-Book Tactical UI:**
   - Works cleanly inside Reddit's compact inline post height (`TALL` / `regular`) and expanded view without clipping or horizontal overflow, using Phaser 4 (`BattleArenaScene`) for animated comic-book boss & squad arena, telegraphs, floating damage/block/heal popups, rift distortion particles, and screen shake, paired with crisp comic-paneled React tactical controls (Hero Draft, Hand Cards, Rift Banner, Boss Intent Preview, Combat Log, Result Debrief & Daily Leaderboard).
6. **Note on `src/shared` and `devvit.json` Permissions:**
   - Keep `tRPC` unused if Hono REST routes already handle typed endpoints cleanly via `src/shared/api.ts` (note: Cattack's `AGENTS.md` mentioned tRPC, though Cattack's actual codebase uses pure Hono routes in `src/server/routes/api.ts` + typed payloads in `src/shared/` — we preserve Cattack's actual Hono + typed `src/shared/` pattern).
   - Add `SUBMIT_COMMENT` to `devvit.json` `permissions.reddit.asUser` alongside `SUBMIT_POST` and `SUBSCRIBE_TO_SUBREDDIT` for user-triggered score comment sharing.
