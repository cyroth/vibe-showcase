# AGENTS.md — Vibe Showcase

Zero-build static showcase for vibe-coded apps/games. Vanilla HTML/CSS/JS
served from `public/` via Cloudflare Workers Static Assets (`wrangler.jsonc`:
`assets.directory = "./public"`). No bundler, framework, or Worker script —
don't add one.

## Adding a new app/game

1. **Put the runnable demo in `public/projects/<slug>/`** with an entry file
   `index.html`. Only `public/` is served, so build output must land there.
   - Single-file demos: drop the one HTML file in as `index.html`.
   - Multi-file demos: sibling assets (e.g. `style.css`, `game.js`) are fine —
     they are served as-is, exactly as `public/projects/vibe-tetris/` does.
   - Source living outside `public/` goes under `projects/<slug>/` at the
     repo root (e.g. `projects/snowboard-tricky/`, a TypeScript/Vite app):
     build it with its output directed into `public/projects/<slug>/`.
     Never put source — especially `node_modules/` — inside `public/`, and
     never point the showcase at a source directory directly: Wrangler
     serves/uploads everything under `public/` as static assets.
   - Import demos verbatim: don't alter a demo's internal logic or styling
     when placing it, unless explicitly asked.

2. **Register it in `public/projects.json`** (append one object):

   ```json
   {
     "slug": "my-thing",
     "title": "My Thing",
     "description": "One or two sentences shown on the card.",
     "tags": ["game", "canvas"],
     "date": "2026-12-18",
     "harness": "OpenCode",
     "model": "Muse Ember 1.1 Free",
     "entry": "/projects/my-thing/index.html",
     "repo": "https://github.com/you/my-thing"
   }
   ```

   - `slug` is the lookup key used by the player (`play.html?project=<slug>`);
     keep it unique. Prefer it matching the folder name.
   - `harness` / `model`: the coding harness and model actually used to build
     the project, shown on the card and in the player bar. Fill in honestly;
     use `"Unknown"` when not recorded — don't invent values.
   - `tags` drive the gallery filter chips automatically.
   - `entry` must be a same-origin path — the player refuses cross-origin
     entries. `repo` is optional and omitted when there is no source URL.

3. **Nothing else to change.** `public/app.js` fetches `projects.json` at
   runtime and `public/play.js` loads the entry in a sandboxed iframe, so
   new projects appear automatically — no edits to the gallery/player code,
   no build step.

### Linking a site hosted outside this repo

If the app already lives elsewhere (its own repo/hosting) and should not be
copied into `public/`, register it with `url` instead of `entry` — no folder
under `public/projects/` needed:

```json
{
  "slug": "vibesidian",
  "title": "Vibesidian",
  "description": "…",
  "tags": ["app", "notes"],
  "date": "2026-12-22",
  "harness": "Cline",
  "model": "Unknown",
  "url": "https://vibesidian.cyroth.dev/",
  "repo": "https://github.com/cyroth/vibesidian"
}
```

External cards get an “External site” badge and a **Visit site ↗** button
(opened in a new tab) instead of Run/Open-file; if `url` is set it wins over
`entry`. Only `http://`/`https://` URLs are linked. Opening
`play.html?project=<slug>` for an external project shows a “hosted
externally” message with a visit link rather than iframing it.

## Verify before finishing

```bash
npm run dev                        # wrangler dev → http://localhost:8787/
npx wrangler deploy --dry-run      # asset bundling must succeed
```

Check the gallery shows the new card (harness/model, tags), clicking **Run**
opens the playable demo in the player, and the demo also works directly at
its `entry` path — with no console or network errors. For external (`url`)
projects, check the card shows the “External site” badge and its **Visit
site** button points at the right absolute URL.

## Notes

- Demos run same-origin in a sandboxed iframe (`allow-scripts
  allow-same-origin allow-pointer-lock allow-modals`): only add demos you
  trust as first-party code.
- `wrangler.jsonc` is assets-only — no `main`, no assets `binding`
  (Wrangler rejects a binding there). Unknown paths serve `public/404.html`.
