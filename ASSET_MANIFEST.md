# Asset Manifest — INCursion: Last Stand

All runtime static assets live under `public/assets/` (copied by Vite to `dist/client/assets/` and served at `assets/...` in both Devvit Web and local Vite builds).

---

## Inventory & Licenses

| Directory / File | Description | Source / Tool | License / Status |
| --- | --- | --- | --- |
| `public/assets/backgrounds/multiverse-arena.jpg` | `1280×720` shattered futuristic metropolis & colliding multiverse sky battleground | Generated via Antigravity `image-generator` (`gemini-3.1-flash-image`), resized/optimized with Pillow | Original project asset; **COMPLETE** |
| `public/assets/app-icon.png` | `1024×1024` glowing Rift Shield emblem for Devvit `marketingAssets.icon` | Procedurally generated via Node/zlib PNG script | Original project asset; **COMPLETE** |
| `public/assets/heroes/{id}-full.svg` (`volt9`, `kestrel`, `vesper`, `marrow`, `solaris`, `riftblade`) | Full-body comic-book superhero vector illustrations (configurable stand-ins while raster PNGs are blocked) | Original authored SVG illustrations | Original project asset (**Vector stand-in**; raster PNG blocked by `503 MODEL_CAPACITY_EXHAUSTED` — see `ASSET_REQUIREMENTS.md`) |
| `public/assets/heroes/{id}-portrait.svg` | Square comic bust portraits framed from each hero illustration | Original authored SVG illustrations | Original project asset (**Vector stand-in**; raster PNG listed in `ASSET_REQUIREMENTS.md`) |
| `public/assets/bosses/sovereign-p1.svg`, `sovereign-p2.svg`, `sovereign-p3.svg`, `sovereign-portrait.svg` | 3-phase armored Multiverse Conqueror sprites + bust portrait | Original authored SVG illustrations | Original project asset (**Vector stand-in**; raster PNG listed in `ASSET_REQUIREMENTS.md`) |
| `public/assets/cards/{cardId}.svg` (24 files) | Ability artwork thumbnails for all 24 cards (`solaris_*`, `kestrel_*`, `vesper_*`, `marrow_*`, `volt_*`, `rift_*`) | Original authored SVG illustrations | Original project asset (**Vector stand-in**; raster PNG listed in `ASSET_REQUIREMENTS.md`) |
| `public/assets/effects/portal.svg`, `shield-dome.svg` | Eldritch portal & protective Aegis barrier overlays | Original authored SVG illustrations | Original project asset |
| `public/assets/audio/` | Procedural WebAudio SFX synthesized at runtime in `src/client/uiSounds.ts` | WebAudio API (`OscillatorNode`) | Original procedural audio (no third-party audio files) |
| `public/assets/ui/` | Reserved directory for optional UI chrome textures | CSS + SVG comic panels | Original project styling |

---

## Upstream Attribution

- Built on the Devvit Web + Phaser + Hono + Vite project skeleton from [CozyTownGames/Cattack](https://github.com/CozyTownGames/Cattack) (`BSD-3-Clause`, `Copyright (c) 2025 Reddit Inc.`). All Cattack cat/planet/pixel assets were removed and replaced.
