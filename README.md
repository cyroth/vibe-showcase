# Vibe Showcase

A lightweight, zero-build showcase for vibe-coded, single-file HTML projects.
Vanilla HTML/CSS/JS served as Cloudflare Workers Static Assets — no bundler, no framework.

## Layout

```
├── package.json          # wrangler devDep; `dev` / `deploy` scripts
├── wrangler.jsonc        # assets.directory = ./public, not_found_handling: 404-page
├── breakout.html         # original Breakout source (kept at repo root, unmodified)
└── public/               # everything served — this is assets.directory
    ├── index.html        # gallery landing page
    ├── app.js            # fetches projects.json, renders cards + tag filters
    ├── style.css
    ├── play.html         # player wrapper (?project=<slug>) with sandboxed iframe
    ├── play.js
    ├── projects.json     # single source of truth for the gallery
    ├── 404.html
    └── projects/
        └── breakout/
            └── index.html  # copy of breakout.html, internal logic/styling untouched
```

## Run locally

```bash
npm install     # installs wrangler (devDependency)
npm run dev     # wrangler dev → http://localhost:8787/
```

- Gallery: <http://localhost:8787/>
- Player: <http://localhost:8787/play.html?project=breakout>
- Raw demo: <http://localhost:8787/projects/breakout/index.html>

## Add a new project

1. Drop the single-file HTML in its own folder, e.g. `public/projects/<slug>/index.html`
   (keep the file self-contained; do not rename or edit it for the showcase).
2. Append an entry to `public/projects.json`:

   ```json
   {
     "slug": "my-thing",
     "title": "My Thing",
     "description": "One or two sentences shown on the card.",
     "tags": ["game", "canvas"],
     "date": "2026-12-11",
     "harness": "OpenCode",
     "model": "Muse Ember 1.1 Free",
     "entry": "/projects/my-thing/index.html",
     "repo": "https://github.com/you/my-thing"
   }
   ```

   `repo`, `harness`, and `model` are optional. `harness`/`model` name the coding
   harness and model used to build the project and are shown on the card and in
   the player bar (displayed as “Unknown” when omitted). `entry` must be a
   same-origin path — the player refuses cross-origin entries.
3. That's it. No build step: the gallery fetches `projects.json` at runtime and
   renders cards automatically; tag filter chips are derived from the tags.

### Linking a site hosted outside this repo

If the app already has its own hosting, skip the folder and register it with
`url` instead of `entry` (e.g. Vibesidian, hosted at
<https://vibesidian.cyroth.dev/>):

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

External cards show an “External site” badge and a **Visit site ↗** button
(new tab) instead of Run/Open-file. Only `http(s)` URLs are linked, and
`url` takes precedence over `entry` if both are present.

## Deploy to Cloudflare Workers

```bash
npx wrangler login   # once, if not already authenticated
npm run deploy       # wrangler deploy — serves ./public via Workers Static Assets
```

Or verify the config/bundling without deploying:

```bash
npx wrangler deploy --dry-run
```

## Notes

- Worker-free static routing: there is no Worker script. `wrangler.jsonc` points
  `assets.directory` at `./public` with `not_found_handling: "404-page"`, so unknown
  paths serve `public/404.html` with a real 404 status.
- Player demos run in a sandboxed iframe (`allow-scripts allow-same-origin
  allow-pointer-lock allow-modals`) so `localStorage` best scores etc. keep working.
  Only add demos you trust — same-origin + scripts is effectively first-party code.
- The seeded Breakout file is `public/projects/breakout/index.html`, a verbatim copy
  of the root `breakout.html`. To update it, replace that file with the new single-file
  HTML; its internal logic and styling are intentionally not altered by this scaffold.
