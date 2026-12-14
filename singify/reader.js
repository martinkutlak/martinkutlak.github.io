const notes = ["C", "C#", "D", "Eb", "E", "F", "F#", "G", "Ab", "A", "Bb", "B"];
const aliases = { Db: "C#", "D#": "Eb", Gb: "F#", "G#": "Ab", "A#": "Bb", Cb: "B", Fb: "E", "B#": "C", "E#": "F" };
let shift = 0n;

function transpose(chord, steps) {
  if (steps % 12n === 0n) return chord;
  return chord.replace(/^(\(\s*)?([A-G][#b♯♭]?)|\/([A-G][#b♯♭]?)(?=\s*\)?$)/g, (_, opening, chordRoot, bassRoot) => {
    const root = chordRoot ?? bassRoot;
    const normalized = root.replace("♯", "#").replace("♭", "b");
    const index = notes.indexOf(aliases[normalized] ?? normalized);
    return (bassRoot ? "/" : opening ?? "") + notes[(index + Number((steps % 12n + 12n) % 12n)) % 12];
  });
}

function chordEnd(chord) {
  return chord.column + [...chord.text].length;
}

function splitColumns(length, width, chords, chooseBreak, inset = 0, skip = () => false) {
  const sections = [];
  for (let start = 0; start < length;) {
    const prefix = sections.length ? inset : 0;
    let end = Math.min(start + Math.max(1, width - prefix), length);
    // Keep a chord label together even when its anchor is near the right edge.
    for (const chord of chords) {
      if (chord.column > start && chord.column < end && chordEnd(chord) > end) {
        end = chord.column;
      }
    }
    if (end < length) end = chooseBreak(start, end);
    sections.push({
      start,
      end,
      chords: chords
        .filter(({ column }) => column >= start && column < end)
        .map(chord => ({ ...chord, column: chord.column - start + prefix })),
    });
    start = end;
    while (start < length && skip(start) && !chords.some(chord => chord.column === start)) {
      start++;
    }
  }
  return sections;
}

function wrapLyric(text, chords, width) {
  const chars = [...text];
  const length = Math.max(chars.length, ...chords.map(chordEnd));
  const space = char => char !== undefined && /\s/.test(char);
  const chooseBreak = (start, end) => {
    for (let cut = end; cut > start; cut--) {
      if (space(chars[cut - 1]) && !space(chars[cut]) && cut < chars.length) return cut;
    }
    return end;
  };
  return splitColumns(length, width, chords, chooseBreak, 0, column => space(chars[column]))
    .map(({ start, end, chords }) => ({ text: chars.slice(start, end).join(""), chords }));
}

function wrapTab(text, chords, width) {
  return text.split(/\n[ \t]*\n/).flatMap((block, index) => {
    const lines = block.split("\n").map(line => [...line]);
    const labels = block.split("\n").map(line => line.match(/^\s*[A-Ga-g][#b]?\|/)?.[0] ?? "");
    const inset = labels.every(Boolean) ? Math.max(...labels.map(label => label.length)) : 0;
    const placed = index === 0 ? chords : [];
    const length = Math.max(...lines.map(line => line.length), ...placed.map(chordEnd));
    const separator = char => char === undefined || /[-|\s]/.test(char);
    const chooseBreak = (start, end) => {
      const safe = cut => lines.every(line => separator(line[cut - 1]) || separator(line[cut]));
      // Prefer a bar line shared by every string, then a gap between fret groups.
      for (let cut = end; cut >= start + Math.ceil((end - start) / 2); cut--) {
        if (lines.every(line => line[cut - 1] === "|")) return cut;
      }
      for (let cut = end; cut > start; cut--) {
        if (safe(cut)) return cut;
      }
      return end;
    };
    return splitColumns(length, width, placed, chooseBreak, inset)
      .map(({ start, end, chords }, part) => ({
        text: lines.map((line, i) => {
          const label = part && inset ? labels[i].padEnd(inset) : "";
          return label + line.slice(start, end).join("");
        }).join("\n"),
        chords,
      }));
  });
}

if (typeof module !== "undefined") module.exports = { transpose, wrapLyric, wrapTab };

function initReader() {
  const chart = document.querySelector(".chart");
  const toolbar = document.querySelector(".reader-tools");
  const rows = [...chart.querySelectorAll(".music-row")].map(element => {
    const tab = element.querySelector("pre");
    const lyric = element.querySelector(".lyric");
    const chords = [...element.querySelectorAll("[data-chord]")].map(chord => ({
      column: Number(chord.dataset.column),
      symbol: chord.dataset.chord,
    })).sort((a, b) => a.column - b.column);
    return { element, tab: Boolean(tab), text: (tab ?? lyric)?.textContent ?? "", chords };
  });
  const measure = document.createElement("span");
  measure.className = "chart-column";
  measure.setAttribute("aria-hidden", "true");
  chart.prepend(measure);
  const keyValue = document.getElementById("key-value");
  const tabNote = document.getElementById("tab-key");
  let previousColumns = 0;
  let previousShift = null;

  function renderLine(fragment, tab) {
    const line = document.createElement("div");
    line.className = "music-line";
    if (fragment.chords.length) {
      const chordLine = document.createElement("div");
      chordLine.className = "chords";
      const laneEnds = [];
      for (const { column, symbol, text } of fragment.chords) {
        let lane = laneEnds.findIndex(end => end <= column);
        if (lane < 0) lane = laneEnds.length;
        const chord = document.createElement("span");
        chord.dataset.chord = symbol;
        chord.dataset.column = String(column);
        chord.textContent = text;
        chord.style.setProperty("--column", column);
        chord.style.setProperty("--lane", lane);
        laneEnds[lane] = column + [...text].length + 1;
        chordLine.append(chord);
      }
      chordLine.style.setProperty("--lanes", laneEnds.length);
      line.append(chordLine);
    }
    if (fragment.text) {
      const content = document.createElement(tab ? "pre" : "div");
      if (!tab) content.className = "lyric";
      content.textContent = fragment.text;
      line.append(content);
    }
    return line;
  }

  function visibleRow() {
    const top = Math.max(0, toolbar.getBoundingClientRect().bottom);
    const row = rows.find(({ element }) => element.getBoundingClientRect().bottom > top)?.element;
    return window.scrollY > 0 && row ? { row, top: row.getBoundingClientRect().top } : null;
  }

  function layoutChart(anchor = visibleRow()) {
    const style = getComputedStyle(chart);
    const available = chart.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
    const cell = measure.getBoundingClientRect().width;
    if (available <= 0 || cell <= 0) return;
    const columns = Math.max(3, Math.floor((available - 1) / cell));
    if (columns === previousColumns && shift === previousShift) return;
    previousColumns = columns;
    previousShift = shift;
    for (const row of rows) {
      const chords = row.chords.map(chord => ({ ...chord, text: transpose(chord.symbol, shift) }));
      const fragments = row.tab ? wrapTab(row.text, chords, columns) : wrapLyric(row.text, chords, columns);
      row.element.replaceChildren(...fragments.map(fragment => renderLine(fragment, row.tab)));
    }
    chart.dataset.wrapped = "";
    if (anchor) window.scrollBy({ top: anchor.row.getBoundingClientRect().top - anchor.top, behavior: "instant" });
  }

  function updateKey() {
    const anchor = visibleRow();
    keyValue.textContent = shift > 0n ? "+" + shift : String(shift);
    if (tabNote) tabNote.hidden = shift % 12n === 0n;
    layoutChart(anchor);
  }

  document.getElementById("key-up").addEventListener("click", () => { shift++; updateKey(); });
  document.getElementById("key-down").addEventListener("click", () => { shift--; updateKey(); });
  document.getElementById("key-reset").addEventListener("click", () => { shift = 0n; updateKey(); });

  const smaller = document.getElementById("font-down");
  const larger = document.getElementById("font-up");
  const fontValue = document.getElementById("font-value");
  const sizes = [.75, .8125, .9375, 1.0625, 1.1875, 1.3125];
  const savedSize = loadPreference("singify-font-size");
  let size = sizes.indexOf(Number(savedSize));
  if (size < 0) size = 2;
  function displayFont() {
    chart.style.setProperty("--chart-font-size", sizes[size] + "rem");
    if (smaller) smaller.disabled = size === 0;
    if (larger) larger.disabled = size === sizes.length - 1;
    if (fontValue) fontValue.textContent = "Song text size " + (size + 1) + " of " + sizes.length;
  }
  function changeFont(delta) {
    const anchor = visibleRow();
    size = Math.max(0, Math.min(sizes.length - 1, size + delta));
    savePreference("singify-font-size", String(sizes[size]));
    displayFont();
    layoutChart(anchor);
  }
  smaller?.addEventListener("click", () => changeFont(-1));
  larger?.addEventListener("click", () => changeFont(1));
  displayFont();
  updateKey();
  if ("ResizeObserver" in window) new ResizeObserver(() => layoutChart()).observe(chart);
  else window.addEventListener("resize", () => layoutChart());

  const scrollButton = document.getElementById("scroll-toggle");
  const speedDown = document.getElementById("speed-down");
  const speedUp = document.getElementById("speed-up");
  const speedValue = document.getElementById("speed-value");
  const speeds = [10, 15, 20, 26, 32];
  const savedSpeed = Number(loadPreference("singify-speed"));
  // Keep the closest available speed for preferences saved with the old scale.
  let speedIndex = savedSpeed > 0
    ? speeds.reduce((closest, speed, index) =>
        Math.abs(speed - savedSpeed) < Math.abs(speeds[closest] - savedSpeed) ? index : closest, 0)
    : 2;

  function displaySpeed() {
    speedValue.textContent = "Speed " + (speedIndex + 1);
    speedDown.disabled = speedIndex === 0;
    speedUp.disabled = speedIndex === speeds.length - 1;
  }
  function changeSpeed(delta) {
    speedIndex = Math.max(0, Math.min(speeds.length - 1, speedIndex + delta));
    savePreference("singify-speed", String(speeds[speedIndex]));
    displaySpeed();
  }
  speedDown.addEventListener("click", () => changeSpeed(-1));
  speedUp.addEventListener("click", () => changeSpeed(1));
  displaySpeed();

  let frame = null;
  let previousTime = null;
  let remainder = 0;
  const atEnd = () => {
    const page = document.scrollingElement;
    return page.scrollHeight - page.clientHeight - page.scrollTop <= 1;
  };
  function pause() {
    if (frame !== null) cancelAnimationFrame(frame);
    frame = null;
    previousTime = null;
    remainder = 0;
    scrollButton.textContent = "Start scroll";
  }
  function tick(time) {
    if (atEnd()) { pause(); return; }
    if (previousTime !== null) {
      remainder += Math.min(time - previousTime, 50) * speeds[speedIndex] / 1000;
      const pixels = Math.floor(remainder);
      if (pixels > 0) {
        window.scrollBy({ top: pixels, behavior: "instant" });
        remainder -= pixels;
      }
    }
    previousTime = time;
    frame = requestAnimationFrame(tick);
  }
  scrollButton.addEventListener("click", () => {
    if (frame !== null) pause();
    else if (!atEnd()) {
      scrollButton.textContent = "Pause scroll";
      frame = requestAnimationFrame(tick);
    }
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) pause(); });
  window.addEventListener("pagehide", pause);
}

if (typeof document !== "undefined") initReader();
