# INCursion: Last Stand

**A daily comic-book tactical superhero boss-battle card game built for Reddit's Game of the Day Hackathon 2026.**

Every UTC day opens a new dimensional fracture in an original superhero universe. Every player faces the **exact same daily multi-phase Boss**, the **exact same 3-phase Rift Modifier sequence**, and the **exact same deterministic deck shuffle**. Draft 3 heroes from 6 distinct archetypes, counter telegraphed boss strikes, adapt as Rift rules mutate mid-fight, and climb the daily leaderboard in 3–5 minute tactical runs.

---

## How to Play

1. **Inspect Today's Daily Briefing (`UTC`)**
   - Each UTC day (`YYYY-MM-DD`) generates one shared encounter: 1 of 4 multi-phase Bosses (`Chrono-Tyrant Veyl`, `Obsidian Maw`, `Nyx-Protocol Zero`, or `Aether-Seraph Ignis`) and a 3-phase sequence of **Rift Modifiers**.
2. **Draft Your 3-Hero Squad**
   - Pick **3 of 6 original heroes**:
     - **Solaris Ward** (*Vanguard*, 34 HP) — Aegis Reflection reflects 4 Radiant DMG whenever Squad Block absorbs Boss damage.
     - **Kestrel** (*Striker*, 26 HP) — Momentum Surge adds +3 DMG to the 2nd+ card played each turn.
     - **Vesper** (*Controller*, 28 HP) — Phase Distortion grants +3 Squad Block and strips 2 Boss Shield on Control/debuff plays.
     - **Marrow** (*Support*, 30 HP) — Nanite Triage heals the lowest-HP living ally at the end of every turn.
     - **Volt-9** (*Tactician*, 29 HP) — Capacitor Grid converts unspent Energy into Overcharge (+4 next Attack & +3 Block).
     - **Riftblade** (*Assassin*, 25 HP) — Void Edge empowers 2-cost attacks and Vulnerable strikes (+4 DMG, +3 more below 60% HP).
3. **Play Tactical Turns**
   - Each turn you start with **3 Energy** and draw **3 cards** from your 12-card squad deck.
   - Read the **Boss Intent Telegraph** in the top-right panel and arena threat beams—watch for **`COUNTERABLE`** strikes!
   - Manage **Squad Block**, **Burn**, **Corrosion**, **Vulnerable**, **Weak**, and **Parry/Counter** cards before pressing **End Turn**.
4. **Adapt to Rift Shifts**
   - At **66% HP** (Phase II) and **33% HP** (Phase III), the Boss gains Shield and the active **Rift Modifier** mutates one battlefield rule (e.g., *Chrono-Acceleration*, *Volatile Feedback*, *Gravity Anchor*, *Aether Resonance*, *Singularity Surge*, or *Entropy Veil*).

---

## Controls

- **Draft Screen:** Click/tap any hero card to add or remove from your 3-hero squad; click **View 4 Cards** to inspect their deck; choose **Ranked Daily** or **Practice**; click **Deploy Squad**.
- **Battle Arena:** Click/tap any playable card in your hand to resolve it immediately; click **End Turn** when ready for Boss status ticks and Boss intent resolution; click **Log** to toggle the full turn-by-turn combat log.
- **Inline / Expanded View:** Click **⛶ Expand** in the top bar (when viewing inline in the Reddit feed) to launch the larger expanded game view, and **🔊/🔇** to toggle WebAudio sound effects.

---

## Daily Challenge & Scoring Rules

- **One Ranked Daily Attempt per Reddit Account per UTC Day:** Your first completed Ranked run is validated on the server via full deterministic action-log replay and recorded to the daily leaderboard (`incursion:daily:{YYYY-MM-DD}:lb`) and your persistent profile streak.
- **Unlimited Unranked Practice:** After completing your Ranked attempt (or before signing in), play unlimited Practice runs on the exact same daily seed to test new 3-hero squads.
- **Server-Validated Tactical Score:**
  - **Boss Containment Bonus:** `+1,000` on Victory
  - **Boss Damage Dealt:** `damageDealt × 5`
  - **Squad Survival & HP:** `(livingHeroes × 120) + (hpRemaining × 8)` on Victory (`hpRemaining × 4` on Defeat)
  - **Tactical Mastery:** `(countersTriggered × 85) + (combosTriggered × 55)`
  - **Turn Efficiency:** `max(0, (14 - turnsTaken) × 60)` on Victory

---

## Tech Stack

- **Game Engine:** Phaser 4 (`phaser@4.2.0`) procedural comic-book arena, Rift fracture portal, unit silhouettes, threat beams, and battle VFX
- **Frontend UI:** React 19 + TypeScript 5.8 + Vite 8 (`src/client/`)
- **Backend Server:** Devvit Web (`@devvit/web@0.13.8`, `@devvit/start@0.13.8`) + Hono (`src/server/`)
- **Persistence & Identity:** Devvit Redis (profiles, daily attempt lock, daily sorted-set leaderboard) & Reddit API (`reddit.getCurrentUsername()`, `reddit.submitCustomPost()`, `reddit.submitComment()`, `reddit.subscribeToCurrentSubreddit()`)
- **Shared Simulation:** Pure TypeScript deterministic engine (`src/shared/incursion/`) shared by client and server

---

## Local Setup

### Prerequisites
- **Node.js** `>= 22.2.0` (Node 24.18+ recommended by current Devvit CLI docs; tested on Node `v26.2.0`)
- **npm** `>= 10`
- A Reddit developer account logged in via Devvit CLI for Reddit playtesting

### Install & Verify Locally
```bash
npm install
npm run type-check
npm run lint
npm test
npm run build
```

---

## Devvit Playtesting Instructions

1. Authenticate the Devvit CLI (if not already logged in):
   ```bash
   npm run login
   ```
2. Update `dev.subreddit` in `devvit.json` to your test subreddit (must be a subreddit with **fewer than 200 members**, or let `devvit upload` create a private playtest subreddit via `u/devvit-dev-bot`).
3. Start a live Devvit playtest session:
   ```bash
   npm run dev
   ```
4. Open the generated Reddit playtest URL, verify the interactive post loads inline (`splash.html`), test **Expand** (`game.html`), complete a daily run, verify Redis persistence/leaderboard updates, and test optional user-triggered comment sharing.

---

## Build & Upload Instructions

- **Build client and server bundles (`dist/client` & `dist/server`):**
  ```bash
  npm run build
  ```
- **Type-check, lint, and upload to Reddit (without public publishing):**
  ```bash
  npm run deploy
  ```
  > **Note for Hackathon Submissions:** Do **not** run `npm run launch` (`devvit publish`) unless you intend to submit the app for public App Directory review. Uploading (`devvit upload`) and installing on a public test subreddit (`< 200` members) makes the demo post playable for judges.

---

## Attribution & Licenses

- **Project License:** BSD-3-Clause (`LICENSE`).
- **Upstream Base Repository:** Adapted from [CozyTownGames/Cattack](https://github.com/CozyTownGames/Cattack) (`Copyright (c) 2025 Reddit Inc.`, `BSD-3-Clause`). Reused infrastructure includes the Devvit Web + Vite + Hono + Phaser build configuration (`vite.config.ts`, `tools/tsconfig.*.json`, `eslint.config.js`), the Mulberry32 PRNG pattern in `src/shared/seed.ts`, and `src/client/crispPhaserText.ts`.
- **Original Work (`INCursion: Last Stand`):** All game lore, 6 heroes, 24 cards, 4 multi-phase bosses, 6 Rift Modifiers, deterministic combat & replay validation engine (`src/shared/incursion/*`), Redis daily attempt/streak/leaderboard persistence (`src/server/core/incursionStore.ts`), Hono daily API (`src/server/routes/api.ts`), procedural Phaser `BattleArenaScene`, comic-book tactical React UI (`src/client/ui/*`), procedural WebAudio SFX (`src/client/uiSounds.ts`), and `public/assets/app-icon.png` are newly authored original works.
- **Third-Party Packages:** `phaser` (MIT), `react` / `react-dom` (MIT), `hono` (MIT), `@hono/node-server` (MIT), `@devvit/web` / `@devvit/start` / `devvit` (BSD-3-Clause). No external copyrighted art, logos, or audio files are bundled.
