const titleEl = document.querySelector("#title");
const provenanceEl = document.querySelector("#provenance");
const messageEl = document.querySelector("#message");
const frame = document.querySelector("#frame");
const openRaw = document.querySelector("#open-raw");
const reloadBtn = document.querySelector("#reload");

function fail(text) {
  titleEl.textContent = "Not found";
  document.title = "Not found — Vibe Showcase";
  messageEl.textContent = text;
  messageEl.hidden = false;
  frame.hidden = true;
}

// Only allow same-origin entry paths from projects.json.
function safeEntry(project) {
  const fallback = `/projects/${encodeURIComponent(project.slug)}/index.html`;
  try {
    const url = new URL(project.entry ?? fallback, window.location.origin);
    return url.origin === window.location.origin ? url.pathname + url.search : null;
  } catch {
    return null;
  }
}

async function load() {
  const slug = new URLSearchParams(window.location.search).get("project");
  if (!slug) {
    fail("No project specified. Pick one from the gallery.");
    return;
  }

  let projects;
  try {
    const res = await fetch("./projects.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    projects = await res.json();
  } catch (err) {
    console.error("Failed to load projects.json", err);
    fail("Could not load the project list.");
    return;
  }

  const project = Array.isArray(projects) ? projects.find((p) => p.slug === slug) : null;
  if (!project) {
    fail(`No project with slug "${slug}" exists.`);
    return;
  }

  const entry = safeEntry(project);
  if (!entry) {
    fail("This project's entry path is not a valid same-origin URL.");
    return;
  }

  titleEl.childNodes[0].textContent = project.title ?? project.slug;
  document.title = `${project.title ?? project.slug} — Vibe Showcase`;
  provenanceEl.textContent = `Harness: ${project.harness ?? "Unknown"} · Model: ${project.model ?? "Unknown"}`;
  provenanceEl.hidden = false;
  frame.title = project.title ?? project.slug;
  frame.src = entry;
  frame.hidden = false;
  messageEl.hidden = true;

  openRaw.href = entry;
  openRaw.hidden = false;
  reloadBtn.hidden = false;
  reloadBtn.addEventListener("click", () => {
    frame.src = entry;
  });
}

load();
