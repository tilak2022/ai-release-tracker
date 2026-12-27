import "./styles.css";

const BOOKMARK_KEY = "dai-bookmarks-v1";
const LOCAL_KEY = "dai-local-releases-v1";
const CATEGORIES = [
  "Models",
  "Agents",
  "Robotics & Physical AI",
  "Benchmarks",
  "Hardware/Compute",
  "Open Source",
];

const state = {
  releases: [],
  local: loadJson(LOCAL_KEY, []),
  bookmarks: new Set(loadJson(BOOKMARK_KEY, [])),
  query: "",
  lab: "All",
  category: "All",
  sort: "newest",
  view: "feed",
  compare: [],
  loadedAt: null,
  datasetUpdated: null,
};

const els = {
  feed: document.getElementById("feed"),
  search: document.getElementById("search"),
  labFilters: document.getElementById("lab-filters"),
  categoryFilters: document.getElementById("category-filters"),
  status: document.getElementById("status-line"),
  heroMeta: document.getElementById("hero-meta"),
  savedCount: document.getElementById("saved-count"),
  sortToggle: document.getElementById("sort-toggle"),
  compareBar: document.getElementById("compare-bar"),
  compareText: document.getElementById("compare-bar-text"),
  openCompare: document.getElementById("open-compare"),
  compareGrid: document.getElementById("compare-grid"),
  compareDialog: document.getElementById("compare-dialog"),
  suggestDialog: document.getElementById("suggest-dialog"),
  suggestForm: document.getElementById("suggest-form"),
  suggestError: document.getElementById("suggest-error"),
  toast: document.getElementById("toast"),
};

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function saveJson(key, value) {
  localStorage.setItem(key, JSON.stringify(value));
}

function escapeHtml(value) {
  return String(value ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

function safeUrl(value) {
  try {
    const url = new URL(String(value));
    if (url.protocol === "https:" || url.protocol === "http:") return url.href;
  } catch {
    return "";
  }
  return "";
}

function formatDate(release) {
  if (release.dateLabel) return release.dateLabel;
  const date = new Date(`${release.date}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return release.date;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);
}

function allReleases() {
  return [...state.local, ...state.releases];
}

function labs() {
  return ["All", ...new Set(allReleases().map((item) => item.lab))];
}

function matches(release) {
  const q = state.query.trim().toLowerCase();
  const hay = [
    release.title,
    release.lab,
    release.category,
    release.why,
    release.capability,
    ...(release.highlights || []),
  ]
    .join(" ")
    .toLowerCase();
  const queryOk = !q || hay.includes(q);
  const labOk = state.lab === "All" || release.lab === state.lab;
  const catOk = state.category === "All" || release.category === state.category;
  const savedOk = state.view !== "saved" || state.bookmarks.has(release.id);
  return queryOk && labOk && catOk && savedOk;
}

function visibleReleases() {
  const items = allReleases().filter(matches);
  items.sort((a, b) => {
    if (state.sort === "impact") {
      if (b.impact !== a.impact) return b.impact - a.impact;
    }
    return b.date.localeCompare(a.date) || a.title.localeCompare(b.title);
  });
  return items;
}

function toast(message) {
  els.toast.hidden = false;
  els.toast.textContent = message;
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => {
    els.toast.hidden = true;
  }, 2200);
}

function shareText(release) {
  return `${release.title} (${formatDate(release)}): ${release.why} Tracked by @TlxkVoid`;
}

function shareUrl(release) {
  const text = `${shareText(release)} ${location.href}`;
  return `https://x.com/intent/tweet?text=${encodeURIComponent(text)}`;
}

function renderFilters() {
  els.labFilters.innerHTML = labs()
    .map(
      (lab) =>
        `<button class="chip${state.lab === lab ? " is-active" : ""}" type="button" data-lab="${escapeHtml(lab)}">${escapeHtml(lab)}</button>`
    )
    .join("");
  els.categoryFilters.innerHTML = ["All", ...CATEGORIES]
    .map(
      (category) =>
        `<button class="chip${state.category === category ? " is-active" : ""}" type="button" data-category="${escapeHtml(category)}">${escapeHtml(category)}</button>`
    )
    .join("");
}

function renderHero() {
  const count = state.releases.length;
  const latest = [...state.releases].sort((a, b) => b.date.localeCompare(a.date))[0];
  const checked = state.loadedAt
    ? new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short" }).format(state.loadedAt)
    : "—";
  els.heroMeta.innerHTML = `
    <span class="stat"><b>${count}</b> verified releases</span>
    <span class="stat">Latest: <b>${latest ? escapeHtml(latest.title) : "—"}</b></span>
    <span class="stat">Dataset <b>${escapeHtml(state.datasetUpdated || "—")}</b></span>
    <span class="stat">Checked <b>${escapeHtml(checked)}</b></span>
  `;
  els.savedCount.textContent = String(state.bookmarks.size);
  els.sortToggle.textContent = state.sort === "newest" ? "Sort: Newest" : "Sort: High Impact";
  els.sortToggle.setAttribute("aria-pressed", state.sort === "impact" ? "true" : "false");
}

function cardHtml(release) {
  const saved = state.bookmarks.has(release.id);
  const compared = state.compare.includes(release.id);
  const source = safeUrl(release.sourceUrl);
  const highlights = (release.highlights || [])
    .map((item) => `<li>${escapeHtml(item)}</li>`)
    .join("");
  return `
    <article class="card${compared ? " is-compared" : ""}${release.local ? " is-local" : ""}" data-id="${escapeHtml(release.id)}">
      <div class="card-top">
        <div class="meta-row">
          <span class="badge badge-lab">${escapeHtml(release.lab)}</span>
          <span class="badge badge-cat">${escapeHtml(release.category)}</span>
          <span class="badge">${escapeHtml(formatDate(release))}</span>
          <span class="badge badge-impact">Impact ${escapeHtml(release.impact)}/5</span>
          ${release.local ? `<span class="badge">Local</span>` : ""}
        </div>
      </div>
      <h2>${escapeHtml(release.title)}</h2>
      <p class="why">${escapeHtml(release.why)}</p>
      <ul class="highlights">${highlights}</ul>
      <div class="card-actions">
        <button class="btn btn-ghost" type="button" data-bookmark="${escapeHtml(release.id)}">${saved ? "Saved" : "Bookmark"}</button>
        <button class="btn btn-ghost" type="button" data-compare="${escapeHtml(release.id)}">${compared ? "Selected" : "Compare"}</button>
        <a class="btn btn-ghost" data-share="${escapeHtml(release.id)}" href="${escapeHtml(shareUrl(release))}" target="_blank" rel="noopener noreferrer">Share on X</a>
        <button class="btn btn-ghost" type="button" data-copy="${escapeHtml(release.id)}">Copy takeaway</button>
        ${source ? `<a class="btn btn-primary source-link" href="${escapeHtml(source)}" target="_blank" rel="noopener noreferrer">Source</a>` : ""}
      </div>
    </article>
  `;
}

function renderFeed() {
  const items = visibleReleases();
  const label = state.view === "saved" ? "saved" : "matching";
  els.status.textContent = `${items.length} ${label} release${items.length === 1 ? "" : "s"}`;
  if (!items.length) {
    els.feed.innerHTML = `<div class="empty">${
      state.view === "saved"
        ? "No saved releases yet. Bookmark a card to keep it here on this device."
        : "No releases match that search or filter."
    }</div>`;
    return;
  }
  els.feed.innerHTML = items.map(cardHtml).join("");
}

function renderCompareBar() {
  const count = state.compare.length;
  els.compareBar.hidden = count === 0 || els.compareDialog.open || els.suggestDialog.open;
  els.compareText.textContent =
    count < 2 ? `${count} selected · pick ${2 - count} more to compare` : `${count} selected · ready to compare`;
  els.openCompare.disabled = count < 2;
}

function renderCompareDialog() {
  const items = state.compare
    .map((id) => allReleases().find((release) => release.id === id))
    .filter(Boolean);
  els.compareGrid.innerHTML = items
    .map(
      (release) => `
      <article class="compare-col">
        <h3>${escapeHtml(release.title)}</h3>
        <dl>
          <div><dt>Release date</dt><dd>${escapeHtml(formatDate(release))}</dd></div>
          <div><dt>Lab</dt><dd>${escapeHtml(release.lab)}</dd></div>
          <div><dt>Category</dt><dd>${escapeHtml(release.category)}</dd></div>
          <div><dt>Key capability</dt><dd>${escapeHtml(release.capability || release.highlights?.[0] || "—")}</dd></div>
          <div><dt>Why it matters</dt><dd>${escapeHtml(release.why)}</dd></div>
        </dl>
      </article>`
    )
    .join("");
}

function render() {
  renderFilters();
  renderHero();
  renderFeed();
  renderCompareBar();
}

function findRelease(id) {
  return allReleases().find((release) => release.id === id);
}

async function loadFeed({ bust = false } = {}) {
  const url = bust ? `${import.meta.env.BASE_URL}releases.json?t=${Date.now()}` : `${import.meta.env.BASE_URL}releases.json`;
  const response = await fetch(url, { cache: bust ? "no-store" : "default" });
  if (!response.ok) throw new Error("Feed unavailable");
  const data = await response.json();
  state.releases = Array.isArray(data.releases) ? data.releases : [];
  state.datasetUpdated = data.updated || null;
  state.loadedAt = new Date();
}

function toggleBookmark(id) {
  if (state.bookmarks.has(id)) state.bookmarks.delete(id);
  else state.bookmarks.add(id);
  saveJson(BOOKMARK_KEY, [...state.bookmarks]);
  render();
}

function toggleCompare(id) {
  if (state.compare.includes(id)) {
    state.compare = state.compare.filter((item) => item !== id);
  } else if (state.compare.length >= 3) {
    toast("Compare up to 3 releases");
    return;
  } else {
    state.compare.push(id);
  }
  render();
}

async function copyTakeaway(id) {
  const release = findRelease(id);
  if (!release) return;
  const text = `${release.title}: ${release.why}`;
  try {
    await navigator.clipboard.writeText(text);
    toast("Takeaway copied");
  } catch {
    toast("Copy failed");
  }
}

document.getElementById("lab-filters").addEventListener("click", (event) => {
  const button = event.target.closest("[data-lab]");
  if (!button) return;
  state.lab = button.dataset.lab;
  render();
});

document.getElementById("category-filters").addEventListener("click", (event) => {
  const button = event.target.closest("[data-category]");
  if (!button) return;
  state.category = button.dataset.category;
  render();
});

document.querySelectorAll("[data-view]").forEach((button) => {
  button.addEventListener("click", () => {
    state.view = button.dataset.view;
    document.querySelectorAll("[data-view]").forEach((item) => {
      const active = item.dataset.view === state.view;
      item.classList.toggle("is-active", active);
      item.setAttribute("aria-selected", active ? "true" : "false");
    });
    render();
  });
});

els.search.addEventListener("input", () => {
  state.query = els.search.value;
  renderFeed();
  renderHero();
});

els.sortToggle.addEventListener("click", () => {
  state.sort = state.sort === "newest" ? "impact" : "newest";
  render();
});

document.getElementById("refresh-feed").addEventListener("click", async () => {
  try {
    await loadFeed({ bust: true });
    render();
    toast("Feed refreshed");
  } catch {
    toast("Could not refresh the feed");
  }
});

els.feed.addEventListener("click", (event) => {
  const bookmark = event.target.closest("[data-bookmark]");
  const compare = event.target.closest("[data-compare]");
  const copy = event.target.closest("[data-copy]");
  if (bookmark) toggleBookmark(bookmark.dataset.bookmark);
  if (compare) toggleCompare(compare.dataset.compare);
  if (copy) copyTakeaway(copy.dataset.copy);
});

document.getElementById("clear-compare").addEventListener("click", () => {
  state.compare = [];
  render();
});

els.openCompare.addEventListener("click", () => {
  renderCompareDialog();
  els.compareDialog.showModal();
  renderCompareBar();
});

document.getElementById("open-suggest").addEventListener("click", () => {
  els.suggestError.hidden = true;
  els.suggestDialog.showModal();
  renderCompareBar();
});

els.compareDialog.addEventListener("close", renderCompareBar);
els.suggestDialog.addEventListener("close", renderCompareBar);

document.querySelectorAll("[data-close]").forEach((button) => {
  button.addEventListener("click", () => {
    document.getElementById(button.dataset.close)?.close();
  });
});

els.suggestForm.addEventListener("submit", (event) => {
  event.preventDefault();
  const submitter = event.submitter;
  const data = new FormData(els.suggestForm);
  const source = safeUrl(data.get("source"));
  if (!source || !source.startsWith("https://")) {
    els.suggestError.hidden = false;
    els.suggestError.textContent = "Use an https source link.";
    return;
  }
  const release = {
    id: `local-${Date.now()}`,
    title: String(data.get("title") || "").trim(),
    lab: String(data.get("lab") || "").trim(),
    category: String(data.get("category") || "Models"),
    date: String(data.get("date") || ""),
    why: String(data.get("why") || "").trim(),
    capability: String(data.get("why") || "").trim(),
    highlights: ["Added on this device. Not part of the curated feed."],
    impact: 3,
    sourceUrl: source,
    local: true,
  };
  if (!release.title || !release.lab || !release.why || !release.date) {
    els.suggestError.hidden = false;
    els.suggestError.textContent = "Fill in every field.";
    return;
  }

  if (submitter?.value === "x") {
    const text = `Suggested release for @TlxkVoid: ${release.title} (${release.lab}, ${release.date}). ${release.why} ${source}`;
    window.open(`https://x.com/intent/tweet?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
    toast("Opened a pre-filled X post");
    return;
  }

  state.local.unshift(release);
  saveJson(LOCAL_KEY, state.local);
  els.suggestForm.reset();
  els.suggestDialog.close();
  state.view = "feed";
  render();
  toast("Added to your local tracker");
});

loadFeed()
  .then(render)
  .catch(() => {
    els.feed.innerHTML = `<div class="empty">The curated feed could not be loaded.</div>`;
  });
