const gateSelect = document.getElementById("gateSelect");
const addGateBtn = document.getElementById("addGateBtn");
const runBtn = document.getElementById("runBtn");
const stepBtn = document.getElementById("stepBtn");
const randomBtn = document.getElementById("randomBtn");
const clearBtn = document.getElementById("clearBtn");
const gateTrack = document.getElementById("gateTrack");

const blochCanvas = document.getElementById("blochCanvas");
const bctx = blochCanvas.getContext("2d");
const probCanvas = document.getElementById("probCanvas");
const pctx = probCanvas.getContext("2d");

const statusStat = document.getElementById("statusStat");
const stepStat = document.getElementById("stepStat");
const p0Stat = document.getElementById("p0Stat");
const p1Stat = document.getElementById("p1Stat");
const ampView = document.getElementById("ampView");
const blochView = document.getElementById("blochView");

const GATES = {
  H: [[1 / Math.sqrt(2), 0, 1 / Math.sqrt(2), 0], [1 / Math.sqrt(2), 0, -1 / Math.sqrt(2), 0]],
  X: [[0, 0, 1, 0], [1, 0, 0, 0]],
  Y: [[0, 0, 0, -1], [0, 1, 0, 0]],
  Z: [[1, 0, 0, 0], [0, 0, -1, 0]],
  S: [[1, 0, 0, 0], [0, 0, 0, 1]],
  T: [[1, 0, 0, 0], [0, 0, Math.cos(Math.PI / 4), Math.sin(Math.PI / 4)]]
};

const state = {
  circuit: [],
  stepIndex: 0,
  running: false,
  timer: null,
  amplitudes: [1, 0, 0, 0], // a.re, a.im, b.re, b.im
  trace: []
};

function cMul(ar, ai, br, bi) {
  return [ar * br - ai * bi, ar * bi + ai * br];
}

function cConj(r, i) {
  return [r, -i];
}

function magnitude2(r, i) {
  return r * r + i * i;
}

function resetState() {
  state.stepIndex = 0;
  state.amplitudes = [1, 0, 0, 0];
  state.trace = [blochCoords(state.amplitudes)];
}

function applyGate(name) {
  const m = GATES[name];
  if (!m) return;

  const [ar, ai, br, bi] = state.amplitudes;

  const [m00r, m00i, m01r, m01i] = m[0];
  const [m10r, m10i, m11r, m11i] = m[1];

  const a0 = cMul(m00r, m00i, ar, ai);
  const a1 = cMul(m01r, m01i, br, bi);
  const b0 = cMul(m10r, m10i, ar, ai);
  const b1 = cMul(m11r, m11i, br, bi);

  const na = [a0[0] + a1[0], a0[1] + a1[1]];
  const nb = [b0[0] + b1[0], b0[1] + b1[1]];

  state.amplitudes = [na[0], na[1], nb[0], nb[1]];
  state.trace.push(blochCoords(state.amplitudes));
}

function blochCoords(amplitudes) {
  const [ar, ai, br, bi] = amplitudes;

  const [acr, aci] = cConj(ar, ai);
  const ab = cMul(acr, aci, br, bi);

  const x = 2 * ab[0];
  const y = 2 * ab[1];
  const z = magnitude2(ar, ai) - magnitude2(br, bi);

  return { x, y, z };
}

function renderCircuit() {
  gateTrack.innerHTML = "";

  if (!state.circuit.length) {
    const empty = document.createElement("span");
    empty.textContent = "Circuit is empty.";
    empty.style.color = "#a9bde5";
    empty.style.fontSize = "0.82rem";
    gateTrack.appendChild(empty);
    return;
  }

  state.circuit.forEach((g, i) => {
    const span = document.createElement("span");
    span.className = "gate-pill" + (i === state.stepIndex - 1 ? " active" : "");
    span.textContent = `${i + 1}:${g}`;
    gateTrack.appendChild(span);
  });
}

function renderBloch() {
  const w = blochCanvas.width;
  const h = blochCanvas.height;
  bctx.clearRect(0, 0, w, h);
  bctx.fillStyle = "#101a2d";
  bctx.fillRect(0, 0, w, h);

  const cx = w * 0.5;
  const cy = h * 0.54;
  const r = Math.min(w, h) * 0.34;

  bctx.strokeStyle = "rgba(190,212,255,0.28)";
  bctx.lineWidth = 1.5;
  bctx.beginPath();
  bctx.arc(cx, cy, r, 0, Math.PI * 2);
  bctx.stroke();

  bctx.beginPath();
  bctx.moveTo(cx - r, cy);
  bctx.lineTo(cx + r, cy);
  bctx.stroke();

  bctx.beginPath();
  bctx.moveTo(cx, cy - r);
  bctx.lineTo(cx, cy + r);
  bctx.stroke();

  // Trace in x-z projection (x horizontal, z vertical).
  if (state.trace.length > 1) {
    bctx.strokeStyle = "rgba(125,230,208,0.85)";
    bctx.lineWidth = 2.2;
    bctx.beginPath();
    state.trace.forEach((p, i) => {
      const px = cx + p.x * r;
      const py = cy - p.z * r;
      if (i === 0) bctx.moveTo(px, py);
      else bctx.lineTo(px, py);
    });
    bctx.stroke();
  }

  const cur = state.trace[state.trace.length - 1];
  const px = cx + cur.x * r;
  const py = cy - cur.z * r;

  bctx.beginPath();
  bctx.arc(px, py, 8, 0, Math.PI * 2);
  bctx.fillStyle = "#6d98e9";
  bctx.fill();

  bctx.fillStyle = "#d9ebff";
  bctx.font = "13px Consolas, Monaco, monospace";
  bctx.fillText("|0>", cx - 14, cy - r - 12);
  bctx.fillText("|1>", cx - 14, cy + r + 20);
  bctx.fillText("x", cx + r + 12, cy + 4);
}

function renderProbabilities() {
  const w = probCanvas.width;
  const h = probCanvas.height;
  pctx.clearRect(0, 0, w, h);
  pctx.fillStyle = "#101a2d";
  pctx.fillRect(0, 0, w, h);

  const [ar, ai, br, bi] = state.amplitudes;
  const p0 = magnitude2(ar, ai);
  const p1 = magnitude2(br, bi);

  const leftX = w * 0.18;
  const rightX = w * 0.58;
  const barW = w * 0.24;

  const h0 = p0 * (h - 50);
  const h1 = p1 * (h - 50);

  pctx.fillStyle = "rgba(109,152,233,0.9)";
  pctx.fillRect(leftX, h - 26 - h0, barW, h0);

  pctx.fillStyle = "rgba(125,230,208,0.9)";
  pctx.fillRect(rightX, h - 26 - h1, barW, h1);

  pctx.fillStyle = "#d8e8ff";
  pctx.font = "13px Consolas, Monaco, monospace";
  pctx.fillText(`|0> ${p0.toFixed(3)}`, leftX, h - 8);
  pctx.fillText(`|1> ${p1.toFixed(3)}`, rightX, h - 8);

  p0Stat.textContent = p0.toFixed(3);
  p1Stat.textContent = p1.toFixed(3);
}

function renderStateText() {
  const [ar, ai, br, bi] = state.amplitudes;
  ampView.textContent = [
    `a = ${ar.toFixed(4)} ${ai >= 0 ? "+" : "-"} ${Math.abs(ai).toFixed(4)}i`,
    `b = ${br.toFixed(4)} ${bi >= 0 ? "+" : "-"} ${Math.abs(bi).toFixed(4)}i`
  ].join("\n");

  const c = state.trace[state.trace.length - 1];
  blochView.textContent = [
    `x = ${c.x.toFixed(4)}`,
    `y = ${c.y.toFixed(4)}`,
    `z = ${c.z.toFixed(4)}`
  ].join("\n");
}

function renderAll() {
  stepStat.textContent = String(state.stepIndex);
  renderCircuit();
  renderBloch();
  renderProbabilities();
  renderStateText();
}

function runCircuit() {
  if (!state.circuit.length) return;

  resetState();
  state.running = true;
  statusStat.textContent = "running";

  if (state.timer) clearInterval(state.timer);

  state.timer = setInterval(() => {
    if (state.stepIndex >= state.circuit.length) {
      clearInterval(state.timer);
      state.timer = null;
      state.running = false;
      statusStat.textContent = "done";
      return;
    }

    applyGate(state.circuit[state.stepIndex]);
    state.stepIndex += 1;
    renderAll();
  }, 360);
}

function stepCircuit() {
  if (!state.circuit.length) return;
  if (state.stepIndex === 0) {
    resetState();
  }

  if (state.stepIndex < state.circuit.length) {
    applyGate(state.circuit[state.stepIndex]);
    state.stepIndex += 1;
    statusStat.textContent = state.stepIndex >= state.circuit.length ? "done" : "stepping";
  }
  renderAll();
}

function randomCircuit() {
  const names = Object.keys(GATES);
  const len = 6 + Math.floor(Math.random() * 7);
  state.circuit = [];

  for (let i = 0; i < len; i += 1) {
    state.circuit.push(names[Math.floor(Math.random() * names.length)]);
  }

  resetState();
  statusStat.textContent = "idle";
  renderAll();
}

addGateBtn.addEventListener("click", () => {
  state.circuit.push(gateSelect.value);
  statusStat.textContent = "idle";
  renderCircuit();
});

runBtn.addEventListener("click", runCircuit);
stepBtn.addEventListener("click", stepCircuit);
randomBtn.addEventListener("click", randomCircuit);

clearBtn.addEventListener("click", () => {
  if (state.timer) {
    clearInterval(state.timer);
    state.timer = null;
  }
  state.circuit = [];
  state.running = false;
  resetState();
  statusStat.textContent = "idle";
  renderAll();
});

resetState();
renderAll();
