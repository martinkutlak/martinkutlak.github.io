const search = document.getElementById("search");
const songsList = document.getElementById("songs");
const status = document.getElementById("catalog-status");
const filterPanel = document.getElementById("catalog-filters");

function addOptions(select, options) {
  for (const [value, label] of Object.entries(options)) {
    select.add(new Option(label, value));
  }
}

function searchable(text) {
  return text.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
}

function displayNumber(song) {
  return String(song.number).padStart(3, "0");
}

function songItem(song) {
  const item = document.createElement("li");
  const link = document.createElement("a");
  link.href = song.url;
  const number = document.createElement("span");
  number.className = "song-id";
  number.textContent = displayNumber(song);
  const details = document.createElement("span");
  const title = document.createElement("strong");
  title.textContent = song.title;
  const subtitle = document.createElement("span");
  subtitle.className = "song-meta";
  subtitle.textContent = [song.artist, song.version].filter(Boolean).join(" · ");
  details.append(title, subtitle);
  if (song.review_pending) {
    const draft = document.createElement("span");
    draft.className = "song-meta";
    draft.textContent = song.source_checked ? "Ready for review" : "Review draft";
    details.append(draft);
  }
  link.append(number, details);
  item.append(link);
  return item;
}

async function loadCatalog() {
  const response = await fetch("catalog.json");
  if (!response.ok) throw new Error("Catalog request failed");
  const catalog = await response.json();
  const filters = [];
  for (const select of filterPanel.querySelectorAll("select[data-filter]")) {
    const field = select.dataset.filter;
    const options = catalog.filters?.[field];
    select.parentElement.hidden = !options;
    if (options) {
      addOptions(select, options);
      filters.push({ select, field });
    }
  }
  filterPanel.hidden = filters.length === 0;
  const cutoff = document.getElementById("collection-date");
  if (catalog.collection_checked_through) {
    const date = document.createElement("time");
    date.dateTime = catalog.collection_checked_through;
    date.textContent = new Intl.DateTimeFormat("en", { dateStyle: "long", timeZone: "UTC" })
      .format(new Date(date.dateTime));
    cutoff.append("Collection checked through ", date);
    cutoff.hidden = false;
  }
  const entries = catalog.songs.map(song => ({
    song, text: searchable([song.title, song.artist, displayNumber(song), song.version].join(" ")),
  }));
  function render() {
    const terms = searchable(search.value).trim().split(/\s+/).filter(Boolean);
    const activeFilters = filters.filter(({ select }) => select.value);
    const items = entries.filter(({ song, text }) =>
      terms.every(term => text.includes(term)) && activeFilters.every(({ select, field }) => {
        const values = song[field];
        return Array.isArray(values) ? values.includes(select.value) : values === select.value;
      })
    );
    songsList.replaceChildren(...items.map(entry => songItem(entry.song)));
    if (items.length) {
      status.textContent = items.length === 1 ? "1 song" : `${items.length} songs`;
    } else {
      status.textContent = entries.length ? "No matching songs." : "No songs yet.";
    }
  }
  search.addEventListener("input", render);
  for (const { select } of filters) select.addEventListener("change", render);
  render();
}

loadCatalog().catch(() => { status.textContent = "Could not load the songbook."; });
