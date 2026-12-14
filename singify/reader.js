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

if (typeof module !== "undefined") module.exports = { transpose };

function initReader() {
  const chordLines = [...document.querySelectorAll(".chords")];
  const keyValue = document.getElementById("key-value");
  const tabNote = document.getElementById("tab-key");

  function updateKey() {
    keyValue.textContent = shift > 0n ? "+" + shift : String(shift);
    if (tabNote) tabNote.hidden = shift % 12n === 0n;
    for (const line of chordLines) {
      const chords = [...line.querySelectorAll("[data-chord]")].sort((a, b) => a.dataset.column - b.dataset.column);
      const laneEnds = [];
      for (const chord of chords) {
        chord.textContent = transpose(chord.dataset.chord, shift);
        const column = Number(chord.dataset.column);
        let lane = laneEnds.findIndex(end => end <= column);
        if (lane < 0) lane = laneEnds.length;
        chord.style.setProperty("--lane", lane);
        laneEnds[lane] = column + [...chord.textContent].length + 1;
      }
      line.style.setProperty("--lanes", laneEnds.length);
    }
  }

  document.getElementById("key-up").addEventListener("click", () => { shift++; updateKey(); });
  document.getElementById("key-down").addEventListener("click", () => { shift--; updateKey(); });
  document.getElementById("key-reset").addEventListener("click", () => { shift = 0n; updateKey(); });
  updateKey();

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
