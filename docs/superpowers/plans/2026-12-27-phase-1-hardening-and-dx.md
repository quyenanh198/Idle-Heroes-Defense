# Phase 1 — Hardening, 13 Bug Fixes & Technical Foundation Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Fix all 13 verified audit bugs, format and modularize the vanilla JS codebase, add ESLint + JSDoc TypeScript checking + GitHub Actions CI, and upgrade the dev server and `esbuild` dual bundler while keeping `js/sim.js` headless and 0 runtime client dependencies.

**Architecture:** Keep vanilla ES modules with `js/data.js` and `js/sim.js` strictly DOM-free; extract `js/storage.js` and focused `js/ui/*` modules from `js/main.js`; replace regex bundling with `esbuild` producing both `dist/site/` (for Cloudflare Assets) and `dist/cong-co-tich.html` (single-file offline build).

**Tech Stack:** Vanilla ES2022 JS, HTML5 Canvas 2D, Web Audio API, Node.js >= 20, devDependencies: `eslint`, `@eslint/js`, `globals`, `typescript` (`tsc --noEmit` with `checkJs: true`), `esbuild`.

**Spec:** `docs/superpowers/specs/2026-12-27-cong-co-tich-upgrade-design.md` (Phase 1 of 5; Phases 2–5 will each get their own plan after the prior phase passes verification).

## Global Constraints

- Node.js >= 20; 0 runtime dependencies in client bundle (`devDependencies` only).
- `js/sim.js` and `js/data.js` must remain 100% headless (no DOM/`window`/`localStorage` access).
- Full backward compatibility with existing `v: 1` saves under `localStorage` key `cong-co-tich-1` via `migrate(raw)` + `revive(raw)`.
- All client asset and script paths must be relative (`./art/...`, `./style.css`, `./icon.svg`, `./js/main.js`) so the app works at `/`, `/defense/`, and as `dist/cong-co-tich.html`.
- `MAX_LEVEL = 5000` enforced consistently across `revive()`, `buyHero()`, `buyGate()`, and `most()`.
- Every task ends with `npm run test:quick` (or full `npm test` at final verification) passing.

## Review Focus

- **Malformed percent-encoding or path traversal in `tools/serve.mjs`** (e.g., `/%E0%A4%A`, `/../package.json`, `/%2e%2e/package.json`) → must return `400` or `404` without crashing the server (pinned in Task 6).
- **Legacy `v: 1` save with `offer > 0` when all 65 boon levels are already maxed** → `revive(migrate(raw))` must clamp `s.offer = 0` so `#dot-gate` never gets stuck on an empty offer list (pinned in Task 2).
- **Extreme gold (`1e300`) or near-cap `gate` (`4780+`) passed to `most()` / `buyGate()`** → must stop cleanly at `MAX_LEVEL = 5000` without `Infinity` or `NaN` gold (pinned in Task 2).
- **UTF-8 / emoji / corrupted Base64 strings passed to `decodeSave()`** → `encodeSave`/`decodeSave` must round-trip Vietnamese/Unicode cleanly, and invalid Base64 or malformed JSON must return `null` without throwing (pinned in Task 3).
- **Laptop sleep / wall-clock jump > 60s before `setInterval(save)` fires** → `frame()` must detect `nowWall - lastFrameWall > 60_000` and invoke `welcome()` before `save()` overwrites `s.last` (pinned in Task 5).

---

## File Structure

| File | Action | Responsibility |
| --- | --- | --- |
| `package.json` | Modify | Add `devDependencies` (`eslint`, `@eslint/js`, `globals`, `typescript`, `esbuild`) and scripts (`lint`, `typecheck`, `test:quick`, `test`, `build`, `start`). |
| `jsconfig.json` | Create | Enable JSDoc TypeScript checking (`checkJs: true`, `noEmit: true`) across `js/` and `tools/`. |
| `eslint.config.mjs` | Create | Flat ESLint config for browser ES modules (`js/`) and Node scripts (`tools/`). |
| `.github/workflows/ci.yml` | Create | CI running `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`. |
| `js/data.js` | Modify | Format multi-line; export `MAX_LEVEL = 5000`. |
| `js/art.js` | Modify | Format multi-line with JSDoc parameter annotations. |
| `js/sound.js` | Modify | Format multi-line; guard AudioContext cleanly. |
| `js/sim.js` | Modify | Format multi-line; add `migrate(raw)`, `offlineRate(s)`, and fix simulation bugs #1, #2, #4, #5, #6, #7, #9, #11. |
| `js/storage.js` | Create | `STORAGE_KEY`, UTF-8 `encodeSave`/`decodeSave`, `localStorage` helpers, and cross-tab `storage` listener. |
| `js/scene.js` | Modify | Format multi-line; relative `./art/` paths; direct `e.z`/`e.type` hit FX; separate `simDt` and `realDt`; `fall` banner shows target `backTo` wave. |
| `style.css` | Modify | Format multi-line; fix `dialog>.stack` duplicate `background` and scrolling corner border `::after`; compact `#pagebox` on `<= 600px`. |
| `index.html` | Modify | Use relative `./icon.svg`, `./style.css`, `./js/main.js`. |
| `js/ui/dom.js` | Create | Shared DOM helpers (`$`, `esc`, `put`, `width`, `COIN`, `PAGE`, `hours`). |
| `js/ui/dialogs.js` | Create | `toast`, `ask`, `closeDialog`, `openLook`, `openTell`, `openMenu`, `openWelcome`. |
| `js/ui/team.js` | Create | `initTeam` / `renderTeam` with lazy portrait paint (`dataset.painted`) on real `66x62` box. |
| `js/ui/gate.js` | Create | `initGate` / `renderGate` with accurate boss retreat copy. |
| `js/ui/book.js` | Create | `initBook` / `renderBook`. |
| `js/ui/hud.js` | Create | `initHud` / `renderHud` / `syncCrewButtons` without rebuilding `#skills` on resize. |
| `js/main.js` | Modify | Lean orchestrator: state init, guarded `ResizeObserver`, wake-from-sleep guard, cross-tab save protection, event wiring, `requestAnimationFrame` loop. |
| `tools/serve.mjs` | Modify | Export `createGameServer(root)`; wrap `decodeURIComponent` (`400`); block path traversal (`404`). |
| `tools/build.mjs` | Modify | Use `esbuild` to build both `dist/site/` and `dist/cong-co-tich.html`. |
| `tools/check.mjs` | Modify | Add regression assertions for all Phase 1 simulation bug fixes. |
| `tools/test-storage.mjs` | Create | Unit tests for `js/storage.js` codec and cross-tab watch. |
| `tools/test-tools.mjs` | Create | Integration tests for `tools/serve.mjs` and `tools/build.mjs` dual outputs. |

---

### Task 1: Tooling, Lint, Typecheck & CI Scaffold

**Files:**
- Modify: `package.json`
- Create: `jsconfig.json`
- Create: `eslint.config.mjs`
- Create: `.github/workflows/ci.yml`
- Modify: `js/data.js`
- Modify: `js/art.js`
- Modify: `js/sound.js`

**Interfaces:**
- Produces:
  - `MAX_LEVEL` exported constant (`5000`) from `js/data.js`.
  - npm scripts: `start`, `test`, `test:quick`, `lint`, `typecheck`, `build`.

- [ ] **Step 1: Install devDependencies and update `package.json` scripts**

Install `eslint`, `@eslint/js`, `globals`, `typescript`, and `esbuild` as `devDependencies` (zero runtime `dependencies`), and set `scripts` to:
```json
{
  "scripts": {
    "start": "node tools/serve.mjs",
    "test": "node tools/check.mjs && node tools/test-storage.mjs && node tools/test-tools.mjs",
    "test:quick": "node tools/check.mjs quick && node tools/test-storage.mjs && node tools/test-tools.mjs",
    "lint": "eslint js tools",
    "typecheck": "tsc -p jsconfig.json --noEmit",
    "build": "node tools/build.mjs"
  }
}
```
Run: `npm install -D eslint @eslint/js globals typescript esbuild`
Expected: `package-lock.json` created and `dependencies` field absent.

- [ ] **Step 2: Create `jsconfig.json`, `eslint.config.mjs`, and `.github/workflows/ci.yml`**

- `jsconfig.json`: `{ "compilerOptions": { "target": "ES2022", "module": "ESNext", "moduleResolution": "bundler", "checkJs": true, "strict": false, "noEmit": true, "skipLibCheck": true, "lib": ["ES2022", "DOM", "DOM.Iterable"] }, "include": ["js/**/*.js", "tools/**/*.mjs"] }` (exclude `tools/ve/` if unannotated drawing helpers cause noise).
- `eslint.config.mjs`: flat config using `@eslint/js` recommended rules, `globals.browser` for `js/**/*.js` (`globals.node` for `tools/**/*.mjs`, plus `globalThis.ART` allowed as readonly global), ignoring `dist/` and `node_modules/`.
- `.github/workflows/ci.yml`: runs on `push` (`main`) and `pull_request` on `ubuntu-latest` with Node 22: `npm ci`, `npm run lint`, `npm run typecheck`, `npm test`, `npm run build`.

- [ ] **Step 3: Format `js/data.js`, `js/art.js`, `js/sound.js` and export `MAX_LEVEL = 5000` in `js/data.js`**

Format all three files to readable multi-line ES2022 modules without changing any numeric balance constants or Vietnamese copy. Export `export const MAX_LEVEL = 5000;` in `js/data.js`.

- [ ] **Step 4: Verify formatting and scripts on the three core files**

Run: `npx eslint js/data.js js/art.js js/sound.js && node tools/check.mjs quick`
Expected: ESLint exits 0 with no errors; `13 checks passed`.

- [ ] **Step 5: Commit**

```bash
git add package.json package-lock.json jsconfig.json eslint.config.mjs .github/workflows/ci.yml js/data.js js/art.js js/sound.js
git commit -m "chore: add eslint, typecheck, CI and format core modules"
```

---

### Task 2: Simulation Bug Fixes (`js/sim.js`) & Regression Tests (`tools/check.mjs`)

**Files:**
- Modify: `js/sim.js`
- Modify: `tools/check.mjs`

**Interfaces:**
- Consumes: `MAX_LEVEL` from `js/data.js`.
- Produces (exported from `js/sim.js`):
  - `migrate(raw)` → normalizes legacy `v: 1` (or untagged) save objects without dropping fields.
  - `offlineRate(s)` → returns `Math.max(s.rate || 0, estimatedFloor)` using `dps(s)` and `foeGold(s.wave)`.
  - `revive(raw)` → calls `migrate(raw)`, clamps `levels`/`gate`/`wave`/`best`/`top` to `MAX_LEVEL`, and sets `s.offer = 0` when `offers(s).length === 0`.
  - `most(cost, gold, maxN = MAX_LEVEL)` → binary search `O(log n)` returning `1..maxN` while rejecting `Infinity`/`NaN`.
  - `buyHero(s, id, n = 1)` & `buyGate(s, n = 1)` → reject purchases that would exceed `MAX_LEVEL` or produce non-finite cost.
  - `step(s, b, dt)` → updates `s.rate` every `5s` via EMA, preserves last target position `(q.lx, q.ly)` on projectiles for overkill handling, clamps split `bicon` behind `b.fenceX`, emits `type: f.type` on `hit` events, awards `25 * foeGold(was) * goldMul(s)` on boss clear when all 65 boons are maxed, emits `backTo` on `fall` events and keeps ticking `b.ready` + `b.bug` during `b.fallen > 0`, simplifies auto-cast condition to `seen(b).length > 0`.

- [ ] **Step 1: Add failing regression tests to `tools/check.mjs`**

Add these 8 checks to `tools/check.mjs` (using the existing `ok(name, fn)` harness):
1. `overkill splash explodes at last position and poison retargets`: spawn 2 foes (`nam`) near `x = 8.0`, fire a `bot` splash shot at foe 0, mark foe 0 dead before arrival, step until projectile resolves → assert foe 1 took splash damage; repeat with `coc` poison shot → assert foe 1 receives `psnT > 0`.
2. `maxed boons award bonus gold instead of sticking offer`: max out all 11 boons in `s.boons` (65 total levels), set `s.offer = 3`, verify `G.revive(s).offer === 0`; also clear a boss wave with all boons maxed and assert `s.offer === 0` and gold increased by at least `25 * foeGold(was) * goldMul(s)`.
3. `MAX_LEVEL caps buying and most() avoids Infinity`: set `s.gold = 1e300`, `s.gate = 4780`, call `G.most((n) => G.gateCost(s.gate, n), s.gold, MAX_LEVEL - s.gate)` → assert `Number.isFinite(n)` and `s.gate + n <= MAX_LEVEL`; set `s.gate = MAX_LEVEL` → assert `G.buyGate(s, 1) === false` and `Number.isFinite(s.gold)`; set `s.levels.noi = MAX_LEVEL` → assert `G.buyHero(s, 'noi', 1) === false`.
4. `bicon split never spawns behind active fence`: set `b.fence = 6`, `b.fenceX = 9.0`, spawn `bi` at `x = 9.1` and kill it with `G.hurt(s, b, f, 1e9)` → assert every spawned `bicon` has `c.x >= b.fenceX + 0.35`.
5. `hit event carries foe type and fall event carries backTo`: hit a `qua` foe → assert `b.ev.find((e) => e.k === 'hit').type === 'qua'`; force gate fall on boss wave `20` → assert `fall` event has `backTo === 18`, and while `b.fallen > 0`, stepping `0.5s` decrements `b.ready.noi` and moves `b.bug.x`.
6. `rate updates within 5 seconds and offlineRate has a floor`: run a fresh fight for `6s` → assert `s.rate > 0`; call `G.tell(s)` after setting `s.best = 35` → assert `G.offlineRate(s) > 0` and `G.away(s, Date.now() + 3600_000)` produces `gold > 0` even when `s.rate === 0` right after reset (or simulate `last = now - 3600_000`).
7. `migrate handles legacy v1 and missing v`: pass `{ gold: 42, wave: 5, levels: { noi: 3 } }` and `{ v: 1, gold: 100, best: 12 }` through `G.migrate` + `G.revive` → assert valid saves with preserved fields.
8. `auto-cast skips empty field and casts when seen`: set `s.auto = true`, `b.ready.la = 0`, `s.team = ['la', null, null, null, null]`, empty `b.foes` → assert `s.casts === 0`; place 1 foe at `x = 9` → step → assert `s.casts === 1`.

- [ ] **Step 2: Run `node tools/check.mjs quick` to verify the new tests fail**

Run: `node tools/check.mjs quick`
Expected: FAIL (missing `migrate`/`offlineRate`, failing assertions on overkill, maxed boons, `MAX_LEVEL`, `bicon` fence clamp, `hit.type`/`fall.backTo`, 5s rate).

- [ ] **Step 3: Format `js/sim.js` and implement all simulation bug fixes**

Implement:
- `export const migrate = (raw) => (raw && typeof raw === 'object' ? { ...raw } : raw);` (clean extension point for Phase 2 `v: 2`).
- `export const offlineRate = (s) => Math.max(s.rate || 0, Math.min(dps(s) / Math.max(1, foeHp(s.wave)), 2) * foeGold(s.wave));` (or conservative floor `Math.max(s.rate || 0, Math.min(dps(s) / foeHp(s.wave), 1.5) * foeGold(s.wave))` so zero-rate reset exits still earn sensible offline gold).
- `revive(raw)`: call `migrate(raw)`, use `MAX_LEVEL` for `wave`, `best`, `top`, `gate`, `levels`, and set `s.offer = 0` if `offers(s).length === 0`.
- `most(cost, gold, maxN = MAX_LEVEL)`: binary search between `1` and `Math.max(1, maxN)` checking `Number.isFinite(c) && c <= gold`.
- `buyHero(s, id, n = 1)`: fail if `n < 1`, `lv + n > MAX_LEVEL`, or `!Number.isFinite(c)`.
- `buyGate(s, n = 1)`: fail if `n < 1`, `s.gate + n > MAX_LEVEL`, or `!Number.isFinite(c)`.
- `hurt()`: add `type: f.type` to `hit` event; when `f.split` spawns `bicon` while `b.fence > 0 && f.x >= b.fenceX`, set `c.x = Math.max(c.x, b.fenceX + 0.35)`.
- `step()` projectiles: track `q.lx = q.f.x; q.ly = q.f.y;` before advancing; in `land(s, b, q)`, when `q.f.dead`:
  - `q.kind === 'strike'`: retarget highest-HP `seen(b)` (existing).
  - `q.hit === 'splash'`: emit `pop` and splash all `alive(b)` within `1.6` of `(q.lx, q.ly)`.
  - `q.hit === 'poison'`: retarget nearest `alive(b)` within `1.8` of `(q.lx, q.ly)`.
  - `q.hit === 'chain'`: retarget nearest `alive(b)` within `3.4` of `(q.lx, q.ly)`.
  - Single-target (`one`, `root`, `slow`, `apple`): retarget nearest `alive(b)` within `1.4` of `(q.lx, q.ly)`.
- `step()` rate update: change `b.rateT > 30` to `b.rateT > 5` with EMA `s.rate = s.rate ? s.rate * 0.65 + r * 0.35 : r`.
- `step()` wave clear on boss: if `boss` and `s.wave > s.best` (about to beat new best boss): if `offers(s).length > 0`, `s.offer++`; else `s.gold += foeGold(was) * goldMul(s) * 25`.
- `step()` while `b.fallen > 0`: keep decrementing `b.ready[k]` and moving `b.bug` (if present).
- `gateHit()`: compute `const backTo = Math.max(1, s.wave - (isBoss(s.wave) ? 2 : 1));` and emit `{ k: 'fall', n: s.wave, backTo }`.
- Auto-cast condition: `if (s.auto && b.ready[id] <= 0 && seen(b).length > 0 && (id !== 'noi' || b.gate < gateMax(s) * 0.7)) cast(s, b, id);`.
- Update `away()` to use `offlineRate(s)` instead of raw `s.rate`.

- [ ] **Step 4: Run full simulation test suite including 6h balance bot**

Run: `npx eslint js/sim.js tools/check.mjs && npm run typecheck && node tools/check.mjs`
Expected: ESLint + typecheck clean, all 21 checks pass, 6h bot passes (`wave 10` in 2–9 min, `tells.length >= 2`, `top > 60`).

- [ ] **Step 5: Commit**

```bash
git add js/sim.js tools/check.mjs
git commit -m "fix(sim): resolve overkill, rate, max-level, boon cap, split fence and event bugs"
```

---

### Task 3: Storage & Save Codec Module (`js/storage.js`)

**Files:**
- Create: `js/storage.js`
- Create: `tools/test-storage.mjs`

**Interfaces:**
- Produces (exported from `js/storage.js`):
  - `STORAGE_KEY = 'cong-co-tich-1'`
  - `encodeSave(save)` → UTF-8 safe Base64 string using `TextEncoder`
  - `decodeSave(text)` → parsed object or `null` (handles both UTF-8 Base64 and legacy ASCII `btoa` JSON; never throws)
  - `loadLocal()` → parsed save object or `null`
  - `saveLocal(save)` → `boolean` (updates `save.last = Date.now()` and persists safely)
  - `clearLocal()` → removes `STORAGE_KEY` safely
  - `checkStorage()` → `boolean`
  - `watchExternalSave(onChange)` → subscribes to `window` `storage` event for `STORAGE_KEY` and returns unsubscribe fn

- [ ] **Step 1: Write failing tests in `tools/test-storage.mjs`**

Assert:
1. `encodeSave` / `decodeSave` round-trips Vietnamese text and emoji (`{ v: 1, levels: { noi: 5 }, note: 'Cổng Cổ Tích 🏰' }`).
2. `decodeSave` reads legacy plain `btoa(JSON.stringify({ v: 1, gold: 99, levels: { noi: 2 } }))`.
3. `decodeSave` returns `null` (without throwing) for `''`, `'not-base64!!!'`, valid Base64 of `'not-json'`, and valid JSON missing `levels`.
4. `watchExternalSave` calls `onChange(newValue)` only when a `storage` event matches `STORAGE_KEY` and `newValue` is truthy, and stops after calling the returned unsubscribe function (tested with a minimal mock `globalThis.window`).

- [ ] **Step 2: Run `node tools/test-storage.mjs` to verify it fails**

Run: `node tools/test-storage.mjs`
Expected: FAIL (`ERR_MODULE_NOT_FOUND` for `js/storage.js`).

- [ ] **Step 3: Implement `js/storage.js`**

Write clean, well-typed ES module implementing all exported functions with safe `try/catch` guards around `localStorage` and `TextEncoder`/`TextDecoder` + Base64 byte conversion.

- [ ] **Step 4: Run `node tools/test-storage.mjs` and lint/typecheck**

Run: `node tools/test-storage.mjs && npx eslint js/storage.js tools/test-storage.mjs`
Expected: All storage tests pass, ESLint exits 0.

- [ ] **Step 5: Commit**

```bash
git add js/storage.js tools/test-storage.mjs
git commit -m "feat(storage): add UTF-8 save codec and local storage module"
```

---

### Task 4: Scene, CSS & Relative Path Fixes (`js/scene.js`, `style.css`, `index.html`)

**Files:**
- Modify: `js/scene.js`
- Modify: `style.css`
- Modify: `index.html`

**Interfaces:**
- Produces (exported from `js/scene.js`):
  - `src(n)` returning `globalThis.ART?.[n] ?? \`./art/${n}.webp\``
  - `load()`, `setup(canvas)`, `fit()`, `toWorld(cx, cy)`, `say(x, y, s, c, size)`, `hear(s, b)`, `draw(s, b, simDt, realDt = simDt)`, `portrait(canvas, id, big)`

- [ ] **Step 1: Format `js/scene.js` and apply rendering fixes**

Apply these exact changes:
- `src(n)`: use `./art/${n}.webp` (relative path for `/defense/`).
- `hear(s, b)`:
  - For `e.k === 'hit'`: build `{ z: e.z ?? 0.5, y: e.y ?? 0, size: e.size ?? 1, type: e.type ?? 'nam' }` directly from the event (do not call `b.foes.find(...)`).
  - For `e.k === 'fall'`: set `lost = e.backTo ?? e.n`.
- `draw(s, b, simDt, realDt = simDt)`: decrement `shake` with `realDt`, advance `fx`, `flies`, `notes`, and `cleared.t` with `simDt`.
- Fall banner copy: `` `Lùi về đợt ${lost}, dựng lại cổng` ``.

- [ ] **Step 2: Format `style.css` and fix dialog & mobile `#pagebox` issues**

Apply these exact changes:
- In `dialog>.stack`: remove the overwritten first `background: var(--corner) ...` declaration, keep `position: relative`, and change `dialog>.stack::after` so the corner frame stays anchored cleanly without breaking on scroll (wrap corners on `dialog::before` / `dialog` or `position: sticky` / fixed frame container inside dialog).
- In `@media (max-width: 600px), (max-height: 480px)`: replace `#hud #pagebox { display: none }` with compact styling (`height: 32px; padding: 0 9px 0 4px; font-size: 14px;` and smaller SVG) so players on narrow screens still see their Page count once `s.pagesAll > 0`.

- [ ] **Step 3: Update `index.html` asset paths to relative `./`**

Change `href="icon.svg"`, `href="style.css"`, and `src="js/main.js"` to `href="./icon.svg"`, `href="./style.css"`, and `src="./js/main.js"`.

- [ ] **Step 4: Verify lint, typecheck and quick tests**

Run: `npx eslint js/scene.js && npm run typecheck && node tools/check.mjs quick`
Expected: ESLint exits 0; typecheck passes (remaining errors, if any, only in unsplit `js/main.js`); quick checks pass.

- [ ] **Step 5: Commit**

```bash
git add js/scene.js style.css index.html
git commit -m "fix(ui): use relative paths, fix hit FX coords, dt split, dialog frame and mobile pagebox"
```

---

### Task 5: Modular UI Split & Main Loop Hardening (`js/ui/*`, `js/main.js`)

**Files:**
- Create: `js/ui/dom.js`
- Create: `js/ui/dialogs.js`
- Create: `js/ui/hud.js`
- Create: `js/ui/team.js`
- Create: `js/ui/gate.js`
- Create: `js/ui/book.js`
- Modify: `js/main.js`

**Interfaces:**
- Consumes: `js/data.js`, `js/sim.js` (`migrate`, `revive`, `offlineRate`, `MAX_LEVEL`, etc.), `js/storage.js`, `js/scene.js`, `js/sound.js`.
- Produces:
  - `js/ui/dom.js`: `$`, `esc`, `put`, `width`, `COIN`, `PAGE`, `hours`.
  - `js/ui/dialogs.js`: `toast`, `ask`, `closeDialog`, `openLook`, `openTell`, `openMenu`, `openWelcome`.
  - `js/ui/team.js`: `initTeam`, `renderTeam`, `resetTeamPortraits`.
  - `js/ui/gate.js`: `initGate`, `renderGate`, `invalidateGate`.
  - `js/ui/book.js`: `initBook`, `renderBook`.
  - `js/ui/hud.js`: `renderHud`, `syncCrewButtons`, `resetCrewButtons`.

- [ ] **Step 1: Create `js/ui/dom.js` and `js/ui/dialogs.js`**

- `dom.js`: extract `$`, `esc`, `put`, `width`, `COIN`, `PAGE`, `hours`.
- `dialogs.js`: extract `toast`, `ask`, `closeDialog`, `openLook`, `openTell`, `openMenu`, `openWelcome`.
  - In `openMenu`: use `encodeSave` / `decodeSave` from `js/storage.js` (UTF-8 safe); on paste, run `G.revive(o)`, sync `put($('speed'), \`x${s.speed}\`)`, reset `crew` and `offerKey`, persist, and refresh.

- [ ] **Step 2: Create `js/ui/team.js`, `js/ui/gate.js`, `js/ui/book.js`, `js/ui/hud.js`**

- `team.js`: build team cards once; in `renderTeam`, paint `V.portrait(c.face.firstChild, h.id)` lazily **only when** `!c.d.hidden && c.face.dataset.painted !== '1'`, then set `c.face.dataset.painted = '1'`. `resetTeamPortraits()` clears `dataset.painted` on genuine size change.
- `gate.js`: update gate description copy to `"Cổng đầy máu lại ở đầu mỗi đợt. Cổng đổ lùi 1 đợt (thua Trùm lùi 2 đợt)."`
- `book.js`: render prestige panel, talents, and stats.
- `hud.js`: manage skill buttons (`#skills`) and HUD bars; only rebuild `#skills` when `s.team.join()` changes.

- [ ] **Step 3: Refactor `js/main.js` with hardened `ResizeObserver`, sleep detection & cross-tab sync**

Implement:
- `ResizeObserver` guard: track `lastW`, `lastH`; return early when `Math.abs(w - lastW) <= 1 && Math.abs(h - lastH) <= 1`; on real resize, call `V.fit()`, `resetTeamPortraits()`, and `refresh(true)` (do NOT wipe `#skills` unnecessarily unless DPR/height changed substantially).
- Sleep detection in `frame()`: track `lastWall = Date.now()`; if `nowWall - lastWall > 60_000`, call `welcome()` and reset `lastWall = nowWall` before proceeding so `setInterval(save, 5000)` never clobbers `s.last`.
- Cross-tab sync: subscribe with `watchExternalSave` from `js/storage.js`; when another tab writes a save while this tab is open, set `externalLock = true` (skipping auto-save writes) and display a toast/banner prompting reload.
- Call `V.draw(s, b, real * s.speed, real)` so `simDt` and `realDt` stay cleanly separated.
- Keep `window.game` debug hook compatible with existing usage.

- [ ] **Step 4: Run lint, typecheck, and tests**

Run: `npm run lint && npm run typecheck && npm run test:quick`
Expected: ESLint exits 0, `tsc --noEmit` exits 0, all tests pass.

- [ ] **Step 5: Commit**

```bash
git add js/ui/ js/main.js
git commit -m "refactor(ui): split main.js into focused modules and harden loop, resize and tab sync"
```

---

### Task 6: Hardened Dev Server & `esbuild` Dual Bundler (`tools/serve.mjs`, `tools/build.mjs`)

**Files:**
- Modify: `tools/serve.mjs`
- Modify: `tools/build.mjs`
- Create: `tools/test-tools.mjs`

**Interfaces:**
- Produces:
  - `tools/serve.mjs`: exports `createGameServer(rootDir)` and listens when invoked directly.
  - `tools/build.mjs`: outputs `dist/site/` (`index.html`, `style.css`, `app.js`, `icon.svg`, `art/*.webp`) and `dist/cong-co-tich.html` (single-file inline build).

- [ ] **Step 1: Write failing tests in `tools/test-tools.mjs`**

Assert:
1. Start `createGameServer(root)` on port `0`:
   - `GET /` returns `200` and includes `Cổng Cổ Tích`.
   - `GET /%E0%A4%A` returns `400` without closing/crashing the server.
   - `GET /../package.json` and `GET /%2e%2e/package.json` return `404`.
   - Subsequent `GET /index.html` still returns `200`.
2. Verify `dist/site/index.html`, `dist/site/app.js`, `dist/site/style.css`, `dist/site/icon.svg`, `dist/site/art/noi.webp`, and `dist/cong-co-tich.html` all exist after build, and `dist/site/index.html` references `./app.js` and `./style.css` (relative paths).

- [ ] **Step 2: Run `node tools/test-tools.mjs` to verify it fails**

Run: `node tools/test-tools.mjs`
Expected: FAIL (`createGameServer` not exported / `dist/site/` missing).

- [ ] **Step 3: Implement hardened `tools/serve.mjs` and `esbuild`-based `tools/build.mjs`**

- `tools/serve.mjs`:
  - Wrap `decodeURIComponent(new URL(q.url, 'http://x').pathname)` in `try/catch`, returning `400` on `URIError`.
  - Compute `const abs = resolve(root, '.' + file);` and reject if `!abs.startsWith(root + sep)` (or exact match) with `404`.
  - Guard direct execution with `import.meta.url === pathToFileURL(process.argv[1]).href` so importing `createGameServer` in tests does not auto-listen.
- `tools/build.mjs`:
  - Bundle `js/main.js` using `esbuild.build({ entryPoints: ['js/main.js'], bundle: true, format: 'esm', target: 'es2022', minify: true, write: false })`.
  - Write `dist/site/`: copy `art/*.webp`, `icon.svg`, `style.css`; write `app.js` from esbuild output; write `index.html` replacing `./js/main.js` with `./app.js`.
  - Write `dist/cong-co-tich.html`: inline `style.css`, Base64 `icon.svg`, `globalThis.ART` Base64 WebP map, and the `esbuild` bundle (escaping `</script`).
  - Log output sizes for both `dist/site/` and `dist/cong-co-tich.html`.

- [ ] **Step 4: Run full Phase 1 verification gate**

Run: `npm run lint && npm run typecheck && npm run build && npm test`
Expected:
- `npm run lint`: exits 0 (0 errors).
- `npm run typecheck`: exits 0 (0 errors).
- `npm run build`: prints sizes for both `dist/site/` and `dist/cong-co-tich.html`.
- `npm test`: all simulation checks (21+), 6h bot pacing assertions, storage tests, and tools tests pass!

- [ ] **Step 5: Commit**

```bash
git add tools/serve.mjs tools/build.mjs tools/test-tools.mjs
git commit -m "build: harden dev server and switch bundler to esbuild dual output"
```

---

## Self-Review Summary

- **Spec coverage:** All 13 audit bug fixes, formatting/modularization (`js/storage.js`, `js/ui/*`), ESLint, JSDoc TypeScript (`tsc --noEmit`), GitHub Actions CI, relative `./` paths, `serve.mjs` hardening, and `esbuild` dual outputs (`dist/site/` + `dist/cong-co-tich.html`) are mapped cleanly to Tasks 1–6.
- **Type & name consistency:** `MAX_LEVEL`, `migrate`, `offlineRate`, `encodeSave`, `decodeSave`, `watchExternalSave`, `createGameServer`, and `V.draw(s, b, simDt, realDt)` match consistently across tasks.
- **Review Focus:** All 5 risk classes are pinned to concrete failing-first tests in Tasks 2, 3, 5, and 6.
- **Next step after Phase 1:** Write the Phase 2 implementation plan (offline wave push + Rương Cổ Tích, `5x` post-reset speed, `autoUp`, balance plateau fix, target priority, range preview, synergies, resist indicator).
