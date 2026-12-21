const grid = document.querySelector("#grid");
const filtersEl = document.querySelector("#filters");
const errorEl = document.querySelector("#error");
const emptyEl = document.querySelector("#empty");

let projects = [];
let activeTag = "all";

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text != null) node.textContent = text;
  return node;
}

// External sites (hosted outside this repo) use `url` instead of `entry`.
// Only http(s) URLs are linked; anything else falls back to internal behaviour.
function externalUrl(project) {
  try {
    const url = new URL(project.url);
    return (url.protocol === "https:" || url.protocol === "http:") ? url.href : null;
  } catch {
    return null;
  }
}

function renderFilters() {
  const tags = [...new Set(projects.flatMap((p) => p.tags ?? []))];
  filtersEl.replaceChildren();

  for (const tag of ["all", ...tags]) {
    const btn = el("button", "chip", tag === "all" ? "All" : tag);
    btn.type = "button";
    btn.setAttribute("aria-pressed", String(activeTag === tag));
    btn.addEventListener("click", () => {
      activeTag = tag;
      renderFilters();
      renderGrid();
    });
    filtersEl.appendChild(btn);
  }
}

function renderGrid() {
  const visible = activeTag === "all"
    ? projects
    : projects.filter((p) => (p.tags ?? []).includes(activeTag));

  grid.replaceChildren();
  emptyEl.hidden = visible.length > 0;

  for (const project of visible) {
    const card = el("article", "card");

    const heading = el("h2", null, project.title ?? project.slug);
    card.appendChild(heading);

    const extUrl = externalUrl(project);
    if (extUrl) card.appendChild(el("p", "badge", "External site ↗"));

    if (project.description) card.appendChild(el("p", null, project.description));

    const provenance = el("p", "provenance");
    const harnessLabel = el("span", "prov-label", "Harness ");
    harnessLabel.appendChild(el("span", null, project.harness ?? "Unknown"));
    const modelLabel = el("span", "prov-label", "Model ");
    modelLabel.appendChild(el("span", null, project.model ?? "Unknown"));
    provenance.append(harnessLabel, document.createTextNode(" · "), modelLabel);
    card.appendChild(provenance);

    if (project.date) {
      const date = el("p", "date", project.date);
      const time = el("time", null, project.date);
      time.dateTime = project.date;
      date.replaceChildren(time);
      card.appendChild(date);
    }

    if (project.tags?.length) {
      const list = el("ul", "tags");
      for (const tag of project.tags) list.appendChild(el("li", null, tag));
      card.appendChild(list);
    }

    const actions = el("div", "card-actions");

    if (extUrl) {
      const visit = el("a", "btn btn-primary", "Visit site ↗");
      visit.href = extUrl;
      visit.target = "_blank";
      visit.rel = "noopener noreferrer";
      actions.appendChild(visit);
    } else {
      const run = el("a", "btn btn-primary", "Run");
      run.href = `./play.html?project=${encodeURIComponent(project.slug)}`;
      actions.appendChild(run);
    }

    if (!extUrl && project.entry) {
      const raw = el("a", "btn btn-ghost", "Open file directly");
      raw.href = project.entry;
      actions.appendChild(raw);
    }

    if (project.repo) {
      const repo = el("a", "btn btn-ghost", "Source");
      repo.href = project.repo;
      repo.target = "_blank";
      repo.rel = "noopener noreferrer";
      actions.appendChild(repo);
    }

    card.appendChild(actions);
    grid.appendChild(card);
  }
}

async function load() {
  try {
    const res = await fetch("./projects.json");
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    projects = await res.json();
    if (!Array.isArray(projects)) throw new Error("projects.json is not an array");
    renderFilters();
    renderGrid();
  } catch (err) {
    console.error("Failed to load projects.json", err);
    errorEl.textContent = "Could not load projects.json. Please try again later.";
    errorEl.hidden = false;
    document.querySelector("#loading")?.remove();
  }
}

load();
