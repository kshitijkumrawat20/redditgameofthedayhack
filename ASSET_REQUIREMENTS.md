# Asset Requirements — INCursion: Last Stand

## Explicit Generation Blocker

During development on **2026-12-07**, the `image-generator` backend (`gemini-3.1-flash-image`) succeeded on `public/assets/backgrounds/multiverse-arena.jpg`, then returned **`503 Service Unavailable` (`MODEL_CAPACITY_EXHAUSTED`)** and **`image failed to generate: no image generated in response`** across 4 consecutive hero and boss character generation attempts (`hero_volt9`, `boss_sovereign`, `test_hero_armor`, `hero_vesper`, `volt9_check`).

To avoid silently substituting bare circles/polygons or broken images, the codebase uses authored full-body comic SVG vector sprites in `public/assets/` as temporary stand-ins and keeps every character name and asset path configurable in `src/client/theme/rosterTheme.ts`. Once raster PNG generation is available, drop the generated assets into the exact paths below and update `assetExt` / `rosterTheme.ts` (or save alongside the `.svg` files).

---

## Required Raster Assets

### 1. Heroes (`public/assets/heroes/`)
- **Format:** Transparent RGBA `.png`
- **Full-Body Dimensions:** `512×680` px (3:4), character centered, facing right, zero floor shadows baked into alpha
- **Portrait Dimensions:** `256×256` px (1:1), chest-up bust with clean transparent or dark comic backdrop

| Expected Filenames | Archetype | Generation Prompt |
| --- | --- | --- |
| `volt9-full.png`, `volt9-portrait.png` | **Ironward** (Armored Tech Sentinel) | Full-body 2D comic-book digital painting of an armored technological superhero in sleek crimson and burnished gold exosuit with glowing cyan arc chest core and repulsor gauntlets, battle stance facing right, bold ink linework, cel-shaded lighting, isolated on pure flat white background (`#FFFFFF`) for clean alpha extraction, no text. |
| `kestrel-full.png`, `kestrel-portrait.png` | **Stormbreaker** (Thunder Warrior) | Full-body 2D comic-book digital painting of a thunder-powered warrior with winged silver war-helm, crimson cape, dark storm armor, and raised lightning-charged war hammer, facing right, bold ink linework, isolated on `#FFFFFF`, no text. |
| `vesper-full.png`, `vesper-portrait.png` | **Archon Astral** (Multiverse Sorcerer) | Full-body 2D comic-book digital painting of a multiverse sorcerer in flowing high-collared crimson cloak and indigo mystic robes, spinning glowing golden eldritch mandala portals in both hands, facing right, bold ink linework, isolated on `#FFFFFF`, no text. |
| `marrow-full.png`, `marrow-portrait.png` | **Colossus Rex** (Bio-Mutant Brute) | Full-body 2D comic-book digital painting of a towering emerald bio-mutant powerhouse titan with glowing green veins and clenched massive fists in a ground-smash stance, facing right, bold ink linework, isolated on `#FFFFFF`, no text. |
| `solaris-full.png`, `solaris-portrait.png` | **Aegis Prime** (Shield Leader) | Full-body 2D comic-book digital painting of a tactical superhero leader in cobalt-blue and silver combat suit with winged helmet crest holding a glowing circular red-silver-blue energy shield forward, facing right, bold ink linework, isolated on `#FFFFFF`, no text. |
| `riftblade-full.png`, `riftblade-portrait.png` | **Scarlet Hex** (Reality Mage) | Full-body 2D comic-book digital painting of a reality-manipulating mage in flowing scarlet coat and crimson crown headpiece conjuring glowing scarlet chaos spheres in both hands, facing right, bold ink linework, isolated on `#FFFFFF`, no text. |

### 2. Multi-Phase Boss (`public/assets/bosses/`)
- **Format:** Transparent RGBA `.png`
- **Full-Body Dimensions:** `640×760` px, facing left toward the hero squad
- **Portrait Dimensions:** `256×256` px

| Expected Filenames | Phase | Generation Prompt |
| --- | --- | --- |
| `sovereign-p1.png`, `sovereign-portrait.png` | Phase I Conqueror | Full-body 2D comic-book painting of an imposing armored multiverse conqueror in gunmetal-and-gold plate armor, dramatic hooded emerald cloak, sculpted steel faceplate with glowing green eyes, emerald cosmic energy swirling in raised hand, facing left, isolated on `#FFFFFF`, no text. |
| `sovereign-p2.png` | Phase II Rift Ascendant | Same conqueror transformed in Phase II: glowing fractured cyan-emerald rift armor seams, levitating cloak flared in cosmic wind, dual swirling dimensional energy halos around shoulders, facing left, isolated on `#FFFFFF`, no text. |
| `sovereign-p3.png` | Phase III Singularity Emperor | Same conqueror in Phase III climax: blazing crimson-and-emerald cosmic halo crown behind armor, reality-fracture lightning aura, cracked faceplate glowing fiercely, facing left, isolated on `#FFFFFF`, no text. |

### 3. Ability Card Artwork (`public/assets/cards/`)
- **Format:** `.png` or `.jpg` (`512×320` px, 16:10, full bleed, no card frame or text)
- **Expected Filenames (24):** `solaris_bulwark.png`, `solaris_flare.png`, `solaris_prism.png`, `solaris_nova.png`, `kestrel_jab.png`, `kestrel_volley.png`, `kestrel_feint.png`, `kestrel_finisher.png`, `vesper_stasis.png`, `vesper_siphon.png`, `vesper_lance.png`, `vesper_paradox.png`, `marrow_mend.png`, `marrow_adrenal.png`, `marrow_toxin.png`, `marrow_overdrive.png`, `volt_arc.png`, `volt_emp.png`, `volt_turret.png`, `volt_overload.png`, `rift_slash.png`, `rift_pact.png`, `rift_severance.png`, `rift_step.png`.
- **Prompt Pattern:** `"2D comic-book action panel illustration, no text, no borders: <Hero Archetype> unleashing <Ability Effect> with dramatic lighting and dynamic ink strokes."`
