const START_HZ = 440;
const MIN_HZ = 20;
const MAX_HZ = 8000;
const HISTORY_MAX = 12;
const A_KEY_NUMBER = 0;
const KEY_RANGE = 12;
const KEY_ORDER = "QAZWSXEDCRFVTGBYHNUJMIK,O".split("");

const PYTHAGORAS_RATIOS = [
  1 / 1,
  2187 / 2048,
  9 / 8,
  32 / 27,
  81 / 64,
  4 / 3,
  729 / 512,
  3 / 2,
  128 / 81,
  27 / 16,
  16 / 9,
  243 / 128,
];

const canvas = document.getElementById("keyboard");
const ctx = canvas.getContext("2d");
const statusBody = document.getElementById("statusBody");
const historyBody = document.getElementById("historyBody");

let synth = null;
let filter = null;
let fx = null;
let outputNode = null;
let audioReady = false;
let currentFreq = START_HZ;
let currentKey = A_KEY_NUMBER;
let lastRatio = 1;
let lastD = 0;
let history = [];
let activeKey = null;
let startingAudio = false;
const pressedKeys = new Set();
let isPointerDown = false;

let oscIndex = 0;
let synthIndex = 0;
let instIndex = 0;
let filterOn = false;
let fxOn = true;
let fxType = "reverb";
let filterFreq = 1200;
let synthOptions = {};

const OSC_TYPES = ["sine", "triangle", "square", "sawtooth"];
const SYNTH_TYPES = [
  { label: "Basic", ctor: (options) => new Tone.Synth(options) },
  { label: "FM", ctor: (options) => new Tone.FMSynth(options) },
  { label: "AM", ctor: (options) => new Tone.AMSynth(options) },
  { label: "Duo", ctor: (options) => new Tone.DuoSynth(options) },
  { label: "Membrane", ctor: (options) => new Tone.MembraneSynth(options) },
  { label: "Metal", ctor: (options) => new Tone.MetalSynth(options) },
];
const INSTRUMENTS = [
  {
    label: "Basic",
    synth: "Basic",
    osc: "sine",
    filter: null,
    fx: { type: "reverb", decay: 1.6, wet: 0.35 },
    options: { envelope: { attack: 0.01, decay: 0.08, sustain: 0.45, release: 0.18 } },
  },
  {
    label: "Marimba",
    synth: "Membrane",
    osc: "sine",
    filter: { frequency: 1800 },
    fx: null,
    options: { envelope: { attack: 0.001, decay: 0.3, sustain: 0.0, release: 0.2 } },
  },
  {
    label: "Flute",
    synth: "FM",
    osc: "sine",
    filter: { frequency: 1200 },
    fx: { type: "reverb", decay: 1.4, wet: 0.2 },
    options: { modulationIndex: 4, envelope: { attack: 0.02, decay: 0.1, sustain: 0.6, release: 0.3 } },
  },
  {
    label: "Strings",
    synth: "Duo",
    osc: "sawtooth",
    filter: { frequency: 1600 },
    fx: { type: "chorus", frequency: 1.8, delayTime: 3.5, depth: 0.3, wet: 0.35 },
    options: { vibratoAmount: 0.02, vibratoRate: 5, envelope: { attack: 0.02, decay: 0.2, sustain: 0.7, release: 0.4 } },
  },
  {
    label: "Bell",
    synth: "Metal",
    osc: null,
    filter: null,
    fx: { type: "reverb", decay: 2.2, wet: 0.45 },
    options: { resonance: 900, harmonicity: 5.1, modulationIndex: 18, envelope: { attack: 0.001, decay: 1.2, sustain: 0.0, release: 1.4 } },
  },
];

function resizeCanvas() {
  const rect = canvas.getBoundingClientRect();
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.floor(rect.width * scale);
  canvas.height = Math.floor(rect.height * scale);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
}

const KEY_COLOR_PATTERN = [
  false,
  true,
  false,
  false,
  true,
  false,
  true,
  false,
  false,
  true,
  false,
  true,
  false,
  true,
  false,
  false,
  true,
  false,
  true,
  false,
  false,
  true,
  false,
  true,
  false,
];

function getKeyCount() {
  return KEY_RANGE * 2 + 1;
}

function getKeyNumberFromIndex(index) {
  return A_KEY_NUMBER - KEY_RANGE + index;
}

function getIndexFromKeyNumber(keyNumber) {
  return keyNumber - (A_KEY_NUMBER - KEY_RANGE);
}

const KEY_MAP = KEY_ORDER.reduce((acc, key, index) => {
  acc[key] = getKeyNumberFromIndex(index);
  return acc;
}, {});

function isBlackKeyAtIndex(index) {
  return KEY_COLOR_PATTERN[index % KEY_COLOR_PATTERN.length];
}

function drawKeyboard() {
  const rect = canvas.getBoundingClientRect();
  const keyCount = getKeyCount();
  const keyW = rect.width / keyCount;
  ctx.clearRect(0, 0, rect.width, rect.height);

  for (let i = 0; i < keyCount; i++) {
    const keyNumber = getKeyNumberFromIndex(i);
    const isBlack = isBlackKeyAtIndex(i);
    const isActive = activeKey === keyNumber;
    ctx.fillStyle = isActive ? "#f7b84b" : isBlack ? "#2b2b2b" : "#f6f6f3";
    ctx.strokeStyle = "#1d1d1d";
    ctx.lineWidth = 1;
    ctx.fillRect(i * keyW, 0, keyW, rect.height);
    ctx.strokeRect(i * keyW, 0, keyW, rect.height);

    ctx.fillStyle = isBlack ? "#eaeaea" : "#222";
    ctx.font = "11px Georgia";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(KEY_ORDER[i], i * keyW + keyW / 2, rect.height / 2);
  }
}

function updateStatus() {
  statusBody.innerHTML = [
    rowHtml("Current key", currentKey),
    rowHtml("Current Hz", currentFreq.toFixed(3)),
    rowHtml("Last Δ", lastD),
    rowHtml("Last ratio", lastRatio.toFixed(6)),
    rowHtml("Audio", audioReady ? "ready" : "stopped"),
  ].join("");
}

function updateHistory() {
  historyBody.innerHTML = history
    .map(
      (entry) =>
        `<tr>` +
        `<td class="num">${entry.key}</td>` +
        `<td class="num">${entry.d}</td>` +
        `<td class="num">${entry.ratio.toFixed(6)}</td>` +
        `<td class="num">${entry.hz.toFixed(3)}</td>` +
        `</tr>`
    )
    .join("");
}

function appendHistory(keyNumber, d, ratio, hz) {
  history.unshift({ key: keyNumber, d, ratio, hz });
  history = history.slice(0, HISTORY_MAX);
  updateHistory();
}

function rowHtml(label, value) {
  return `<tr><td>${label}</td><td class="num">${value}</td></tr>`;
}

function ratioFromSemitone(d) {
  if (d === 0) {
    return 1;
  }
  const sign = d < 0 ? -1 : 1;
  const abs = Math.abs(d);
  const oct = Math.floor(abs / 12);
  const rem = abs % 12;
  const base = PYTHAGORAS_RATIOS[rem];
  const ratio = base * Math.pow(2, oct);
  return sign < 0 ? 1 / ratio : ratio;
}

function onNoteOn(newKey) {
  if (!audioReady || !synth) {
    return;
  }
  const d = newKey - currentKey;
  const ratio = ratioFromSemitone(d);
  const newFreq = currentFreq * ratio;
  if (newFreq > MAX_HZ || newFreq < MIN_HZ) {
    return;
  }
  if (activeKey !== null) {
    synth.triggerRelease();
  }
  synth.triggerAttack(newFreq);
  currentFreq = newFreq;
  currentKey = newKey;
  lastRatio = ratio;
  lastD = d;
  activeKey = newKey;
  appendHistory(newKey, d, ratio, newFreq);
  updateStatus();
  drawKeyboard();
}

function onNoteOff(keyNumber) {
  if (!audioReady || !synth) {
    return;
  }
  if (activeKey === keyNumber) {
    synth.triggerRelease();
    activeKey = null;
    drawKeyboard();
  }
}

window.onNoteOn = onNoteOn;
window.onNoteOff = onNoteOff;

function buildAudioGraph() {
  if (!window.Tone || !audioReady) {
    return;
  }
  if (synth) synth.dispose();
  if (filter) filter.dispose();
  if (fx) fx.dispose();

  synth = SYNTH_TYPES[synthIndex].ctor(synthOptions);
  const oscType = OSC_TYPES[oscIndex];
  if (synth.oscillator) {
    synth.oscillator.type = oscType;
  } else if (synth.voice0 && synth.voice0.oscillator) {
    synth.voice0.oscillator.type = oscType;
    if (synth.voice1 && synth.voice1.oscillator) {
      synth.voice1.oscillator.type = oscType;
    }
  }

  outputNode = synth;
  if (filterOn) {
    filter = new Tone.Filter(filterFreq, "lowpass");
    outputNode.connect(filter);
    outputNode = filter;
  }
  if (fxOn) {
    if (fxType === "chorus") {
      fx = new Tone.Chorus({ frequency: 1.8, delayTime: 3.5, depth: 0.3, wet: 0.35 }).start();
    } else if (fxType === "delay") {
      fx = new Tone.FeedbackDelay("8n", 0.25);
      fx.wet.value = 0.3;
    } else {
      fx = new Tone.Reverb({ decay: 1.6, wet: 0.35 });
    }
    outputNode.connect(fx);
    outputNode = fx;
  }
  outputNode.toDestination();
}

function applyInstrumentPreset() {
  const preset = INSTRUMENTS[instIndex];
  synthIndex = SYNTH_TYPES.findIndex((s) => s.label === preset.synth);
  if (synthIndex < 0) synthIndex = 0;
  oscIndex = preset.osc ? OSC_TYPES.indexOf(preset.osc) : oscIndex;
  synthOptions = preset.options || {};
  if (preset.filter) {
    filterOn = true;
    filterFreq = preset.filter.frequency || 1200;
  } else {
    filterOn = false;
    filterFreq = 1200;
  }
  if (preset.fx) {
    fxOn = true;
    fxType = preset.fx.type || "reverb";
  } else {
    fxOn = false;
    fxType = "reverb";
  }

  document.getElementById("filterBtn").textContent = `Filter: ${filterOn ? "On" : "Off"}`;
  document.getElementById("fxBtn").textContent = `FX: ${fxOn ? "On" : "Off"}`;
  updatePicklistSelection();
  buildAudioGraph();
}


function resetTuning() {
  currentFreq = START_HZ;
  currentKey = A_KEY_NUMBER;
  lastRatio = 1;
  lastD = 0;
  history = [];
  if (activeKey !== null && synth) {
    synth.triggerRelease();
    activeKey = null;
  }
  appendHistory(currentKey, 0, 1, currentFreq);
  updateStatus();
  drawKeyboard();
}

document.getElementById("resetBtn").addEventListener("click", () => {
  resetTuning();
});

function buildPicklist(listId, items, onSelect) {
  const list = document.getElementById(listId);
  list.innerHTML = "";
  items.forEach((item, index) => {
    const li = document.createElement("li");
    li.textContent = item;
    li.dataset.index = String(index);
    li.addEventListener("click", () => onSelect(index));
    list.appendChild(li);
  });
}

function updatePicklistSelection() {
  const instrumentList = document.getElementById("instrumentList").children;
  const oscList = document.getElementById("oscList").children;
  const synthList = document.getElementById("synthList").children;
  Array.from(instrumentList).forEach((li, index) => {
    li.classList.toggle("active", index === instIndex);
  });
  Array.from(oscList).forEach((li, index) => {
    li.classList.toggle("active", index === oscIndex);
  });
  Array.from(synthList).forEach((li, index) => {
    li.classList.toggle("active", index === synthIndex);
  });
}

document.getElementById("filterBtn").addEventListener("click", () => {
  filterOn = !filterOn;
  document.getElementById("filterBtn").textContent = `Filter: ${filterOn ? "On" : "Off"}`;
  buildAudioGraph();
});

document.getElementById("fxBtn").addEventListener("click", () => {
  fxOn = !fxOn;
  document.getElementById("fxBtn").textContent = `FX: ${fxOn ? "On" : "Off"}`;
  buildAudioGraph();
});

canvas.addEventListener("mousedown", (event) => {
  const rect = canvas.getBoundingClientRect();
  const keyCount = getKeyCount();
  const keyW = rect.width / keyCount;
  const index = Math.floor((event.clientX - rect.left) / keyW);
  if (index < 0 || index >= keyCount) {
    return;
  }
  const keyNumber = getKeyNumberFromIndex(index);
  ensureAudioStarted().then(() => onNoteOn(keyNumber));
  isPointerDown = true;
});

canvas.addEventListener("mouseup", () => {
  isPointerDown = false;
  if (activeKey !== null) {
    onNoteOff(activeKey);
  }
});

canvas.addEventListener("mouseleave", () => {
  isPointerDown = false;
  if (activeKey !== null) {
    onNoteOff(activeKey);
  }
});

canvas.addEventListener("mousemove", (event) => {
  if (!isPointerDown) {
    return;
  }
  const rect = canvas.getBoundingClientRect();
  const keyCount = getKeyCount();
  const keyW = rect.width / keyCount;
  const index = Math.floor((event.clientX - rect.left) / keyW);
  if (index < 0 || index >= keyCount) {
    return;
  }
  const keyNumber = getKeyNumberFromIndex(index);
  if (keyNumber !== activeKey) {
    ensureAudioStarted().then(() => onNoteOn(keyNumber));
  }
});

window.addEventListener("resize", () => {
  resizeCanvas();
  drawKeyboard();
});

window.addEventListener("keydown", (event) => {
  if (event.code === "Space") {
    event.preventDefault();
    resetTuning();
    return;
  }
  if (event.repeat) {
    return;
  }
  const keyUpper = event.key.toUpperCase();
  const keyNumber = KEY_MAP[keyUpper];
  if (keyNumber !== undefined) {
    if (pressedKeys.has(keyUpper)) {
      return;
    }
    pressedKeys.add(keyUpper);
    ensureAudioStarted().then(() => onNoteOn(keyNumber));
  }
});

window.addEventListener("keyup", (event) => {
  const keyUpper = event.key.toUpperCase();
  const keyNumber = KEY_MAP[keyUpper];
  if (keyNumber !== undefined) {
    pressedKeys.delete(keyUpper);
    onNoteOff(keyNumber);
  }
});

resizeCanvas();
drawKeyboard();
applyInstrumentPreset();
buildPicklist("instrumentList", INSTRUMENTS.map((i) => i.label), (index) => {
  instIndex = index;
  applyInstrumentPreset();
});
buildPicklist("oscList", OSC_TYPES, (index) => {
  oscIndex = index;
  updatePicklistSelection();
  buildAudioGraph();
});
buildPicklist("synthList", SYNTH_TYPES.map((s) => s.label), (index) => {
  synthIndex = index;
  updatePicklistSelection();
  buildAudioGraph();
});
updatePicklistSelection();
appendHistory(currentKey, 0, 1, currentFreq);
updateStatus();

async function ensureAudioStarted() {
  if (audioReady || startingAudio) {
    return;
  }
  if (!window.Tone) {
    return;
  }
  startingAudio = true;
  await Tone.start();
  audioReady = true;
  buildAudioGraph();
  updateStatus();
  startingAudio = false;
}
