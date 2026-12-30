import * as THREE from "three";

// ---------------------------------------------------------------------------
// One-Euro Filter (low-latency jitter suppression for webcam head tracking)
// ---------------------------------------------------------------------------
class OneEuroFilter {
  constructor(minCutoff = 1.1, beta = 0.08, dCutoff = 1.0) {
    this.minCutoff = minCutoff;
    this.beta = beta;
    this.dCutoff = dCutoff;
    this.xPrev = null;
    this.dxPrev = 0;
    this.tPrev = null;
  }

  alpha(cutoff, dt) {
    const tau = 1.0 / (2.0 * Math.PI * cutoff);
    return 1.0 / (1.0 + tau / dt);
  }

  filter(x, tSec) {
    if (this.xPrev === null || this.tPrev === null) {
      this.xPrev = x;
      this.tPrev = tSec;
      this.dxPrev = 0;
      return x;
    }
    const dt = Math.max(tSec - this.tPrev, 1e-4);
    const dx = (x - this.xPrev) / dt;
    const edx = this.dxPrev + this.alpha(this.dCutoff, dt) * (dx - this.dxPrev);
    const cutoff = this.minCutoff + this.beta * Math.abs(edx);
    const a = this.alpha(cutoff, dt);
    const xHat = this.xPrev + a * (x - this.xPrev);
    this.xPrev = xHat;
    this.dxPrev = edx;
    this.tPrev = tSec;
    return xHat;
  }

  reset() {
    this.xPrev = null;
    this.dxPrev = 0;
    this.tPrev = null;
  }
}

// ---------------------------------------------------------------------------
// DOM References
// ---------------------------------------------------------------------------
const canvas = document.getElementById("viewport");
const labelLayer = document.getElementById("labelLayer");
const video = document.getElementById("webcamVideo");
const hud = document.getElementById("hud");
const hudShowBtn = document.getElementById("hudShowBtn");
const hudCloseBtn = document.getElementById("hudCloseBtn");
const infoPane = document.getElementById("infoPane");
const infoTitle = document.getElementById("infoTitle");
const infoSubtitle = document.getElementById("infoSubtitle");
const infoLive = document.getElementById("infoLive");
const infoGrid = document.getElementById("infoGrid");
const infoNote = document.getElementById("infoNote");
const infoMoonsWrap = document.getElementById("infoMoonsWrap");
const infoMoonsLabel = document.getElementById("infoMoonsLabel");
const infoMoonsChips = document.getElementById("infoMoonsChips");
const infoBackBtn = document.getElementById("infoBackBtn");
const infoResetBtn = document.getElementById("infoResetBtn");
const infoHideBtn = document.getElementById("infoHideBtn");
const infoReopenChip = document.getElementById("infoReopenChip");
const tourToggleBtn = document.getElementById("tourToggleBtn");
const tourPrevBtn = document.getElementById("tourPrevBtn");
const tourNextBtn = document.getElementById("tourNextBtn");
const tourStopBtn = document.getElementById("tourStopBtn");
const tourMoonsCheck = document.getElementById("tourMoonsCheck");
const tourStatusText = document.getElementById("tourStatusText");
const tourProgressTrack = document.getElementById("tourProgressTrack");
const tourProgressFill = document.getElementById("tourProgressFill");
const infoTourBar = document.getElementById("infoTourBar");
const infoTourCounter = document.getElementById("infoTourCounter");
const infoTourProgressFill = document.getElementById("infoTourProgressFill");
const infoTourPrevBtn = document.getElementById("infoTourPrevBtn");
const infoTourPauseBtn = document.getElementById("infoTourPauseBtn");
const infoTourNextBtn = document.getElementById("infoTourNextBtn");
const infoTourStopBtn = document.getElementById("infoTourStopBtn");
const tourMusicCheck = document.getElementById("tourMusicCheck");
const tourVoiceCheck = document.getElementById("tourVoiceCheck");
const tourVolSlider = document.getElementById("tourVolSlider");
const infoTourMuteBtn = document.getElementById("infoTourMuteBtn");
const statusBadge = document.getElementById("statusBadge");
const statusText = document.getElementById("statusText");
const statusNote = document.getElementById("statusNote");
const camBtn = document.getElementById("camBtn");
const recenterBtn = document.getElementById("recenterBtn");
const screenBtn = document.getElementById("screenBtn");
const fsBtn = document.getElementById("fsBtn");
const cameraSelect = document.getElementById("cameraSelect");
const screenField = document.getElementById("screenField");
const screenSelect = document.getElementById("screenSelect");
const sceneButtons = Array.from(document.querySelectorAll(".scene-btn"));
const solarControls = document.getElementById("solarControls");
const solarDateVal = document.getElementById("solarDateVal");
const solarNowBtn = document.getElementById("solarNowBtn");
const focusSelect = document.getElementById("focusSelect");
const solarSpeedSelect = document.getElementById("solarSpeedSelect");
const orbitsCheck = document.getElementById("orbitsCheck");
const labelsCheck = document.getElementById("labelsCheck");
const cometsCheck = document.getElementById("cometsCheck");
const spacecraftCheck = document.getElementById("spacecraftCheck");
const tourModeSelect = document.getElementById("tourModeSelect");
const bridgeCheck = document.getElementById("bridgeCheck");
const strengthSlider = document.getElementById("strengthSlider");
const strengthVal = document.getElementById("strengthVal");
const depthSlider = document.getElementById("depthSlider");
const depthVal = document.getElementById("depthVal");
const smoothSlider = document.getElementById("smoothSlider");
const smoothVal = document.getElementById("smoothVal");
const mirrorCheck = document.getElementById("mirrorCheck");
const previewCheck = document.getElementById("previewCheck");
const mouseCheck = document.getElementById("mouseCheck");
const previewWrap = document.getElementById("previewWrap");
const previewCanvas = document.getElementById("previewCanvas");
const previewCtx = previewCanvas.getContext("2d");
const previewSource = document.getElementById("previewSource");
const headCoords = document.getElementById("headCoords");
const diagBanner = document.getElementById("diagBanner");
const isLocalOrigin =
  window.location.hostname === "127.0.0.1" ||
  window.location.hostname === "localhost" ||
  window.location.hostname.endsWith(".localhost") ||
  window.location.protocol === "file:";
const debugEnabled = isLocalOrigin && new URLSearchParams(window.location.search).get("debug") === "1";

const diag = {
  lastError: "",
  contextLost: false,
  frameCount: 0,
  glRenderer: "unknown",
  glVersion: "unknown",
};

function showDiag(msg) {
  diag.lastError = String(msg || "");
  if (diagBanner) {
    diagBanner.textContent = `Head-Tracked 3D Window diagnostic:\n${diag.lastError}`;
    diagBanner.classList.add("visible");
  }
}

function reportDebug(tag, extra = {}) {
  if (!debugEnabled) return;
  try {
    const payload = {
      tag,
      href: window.location.href,
      w: window.innerWidth,
      h: window.innerHeight,
      dpr: window.devicePixelRatio || 1,
      hidden: Boolean(document.hidden),
      visibility: document.visibilityState || "unknown",
      glRenderer: diag.glRenderer,
      glVersion: diag.glVersion,
      contextLost: diag.contextLost,
      frames: diag.frameCount,
      cameraActive: typeof state !== "undefined" ? state.cameraActive : false,
      faceDetected: typeof state !== "undefined" ? state.faceDetected : false,
      bridgeActive: typeof state !== "undefined" ? state.bridgeActive : false,
      bridgeDetected: typeof state !== "undefined" ? state.bridgeDetected : false,
      focusTarget: typeof state !== "undefined" ? state.focusTarget : "",
      lastError: diag.lastError,
      ...extra,
    };
    const json = JSON.stringify(payload);
    const url = `http://127.0.0.1:8787/debug?d=${encodeURIComponent(json)}`;
    fetch(url, { mode: "no-cors", keepalive: true }).catch(() => {});
  } catch {
    // ignore telemetry failures
  }
}

window.addEventListener("error", (ev) => {
  const msg = (ev && (ev.message || (ev.error && ev.error.stack))) || "Unknown script error";
  showDiag(`window.error: ${msg}`);
  reportDebug("error", { message: msg, src: ev.filename, line: ev.lineno });
});

window.addEventListener("unhandledrejection", (ev) => {
  const reason = ev && ev.reason ? (ev.reason.stack || ev.reason.message || String(ev.reason)) : "Unknown rejection";
  showDiag(`unhandledrejection: ${reason}`);
  reportDebug("unhandledrejection", { message: reason });
});

// ---------------------------------------------------------------------------
// Renderer & Camera (True Off-Axis Window Projection)
// Screen plane lies at z = 0 with world height = 2.0, width = 2.0 * aspect.
// ---------------------------------------------------------------------------
const initW = Math.max(1, window.innerWidth);
const initH = Math.max(1, window.innerHeight);

function createRendererWithFallback() {
  const attempts = [
    { canvas, antialias: true, powerPreference: "high-performance" },
    { canvas, antialias: false, powerPreference: "default" },
  ];
  let lastErr = null;
  for (const opts of attempts) {
    try {
      const r = new THREE.WebGLRenderer(opts);
      const gl = r.getContext();
      if (!gl) throw new Error("getContext() returned null");
      diag.glVersion = String(gl.getParameter(gl.VERSION) || "unknown");
      const dbg = gl.getExtension("WEBGL_debug_renderer_info");
      diag.glRenderer = dbg
        ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || gl.getParameter(gl.RENDERER) || "unknown")
        : String(gl.getParameter(gl.RENDERER) || "unknown");
      return r;
    } catch (err) {
      lastErr = err;
    }
  }
  const errMsg = `WebGL init failed: ${(lastErr && lastErr.message) || lastErr}`;
  showDiag(errMsg);
  throw lastErr || new Error(errMsg);
}

const renderer = createRendererWithFallback();
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setSize(initW, initH);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.15;

canvas.addEventListener("webglcontextlost", (ev) => {
  ev.preventDefault();
  diag.contextLost = true;
  showDiag("WebGL context lost — waiting for restore…");
  reportDebug("webglcontextlost");
});

canvas.addEventListener("webglcontextrestored", () => {
  diag.contextLost = false;
  if (diagBanner) diagBanner.classList.remove("visible");
  reportDebug("webglcontextrestored");
});

const camera = new THREE.PerspectiveCamera(45, initW / initH, 0.08, 420);
camera.rotation.set(0, 0, 0);

const SCREEN_HEIGHT = 2.0;
const BASE_EYE_Z = 3.2;

let windowWidth = SCREEN_HEIGHT * (initW / initH);
let windowHeight = SCREEN_HEIGHT;
let lastW = initW;
let lastH = initH;

const state = {
  sceneId: "holo",
  solarSpeedIndex: 0, // 0=Real-Time, 1=1h/s, 2=1d/s, 3=1w/s, 4=1mo/s
  showOrbits: true,
  showLabels: true,
  showComets: true,
  showSpacecraft: true,
  useWebcamBridge: true,
  focusTarget: "",
  infoCollapsed: false,
  tourMode: "solar",
  tourActive: false,
  tourPaused: false,
  tourIncludeMoons: true,
  tourMusicEnabled: true,
  tourVoiceEnabled: true,
  tourMuted: false,
  tourVolume: 0.80,
  tourIndex: 0,
  tourElapsed: 0,
  inspectYaw: 0,
  inspectPitch: 0,
  inspectTargetYaw: 0,
  inspectTargetPitch: 0,
  simTimeMs: Date.now(),
  parallaxStrength: parseFloat(strengthSlider.value),
  depthSensitivity: parseFloat(depthSlider.value),
  mirrorX: mirrorCheck.checked,
  showPreview: previewCheck.checked,
  mouseMode: mouseCheck.checked,
  cameraActive: false,
  faceDetected: false,
  bridgeActive: false,
  bridgeDetected: false,
  bridgeLastSeen: 0,
  bridgeLastFaceTime: 0,
  bridgeTargetX: 0,
  bridgeTargetY: 0,
  bridgeTargetZ: BASE_EYE_Z,
  trackingDelegate: "",
  // Raw normalized tracking (0..1 image coords, inter-ocular width)
  rawX: 0.5,
  rawY: 0.5,
  rawEyeDist: 0.14,
  // Center calibration offset (updated on Space / Recenter)
  centerX: 0.5,
  centerY: 0.5,
  centerEyeDist: 0.14,
  // Mouse target (-1..1)
  mouseX: 0,
  mouseY: 0,
  // Active head position in screen world units
  eyeX: 0,
  eyeY: 0,
  eyeZ: BASE_EYE_Z,
  lastFaceTime: 0,
  lastVideoTime: -1,
};

const filterX = new OneEuroFilter(parseFloat(smoothSlider.value), 0.12, 1.0);
const filterY = new OneEuroFilter(parseFloat(smoothSlider.value), 0.12, 1.0);
const filterZ = new OneEuroFilter(parseFloat(smoothSlider.value) * 0.75, 0.08, 1.0);

function updateStatus(label, kind = "warn", note = "") {
  statusText.textContent = label;
  statusBadge.className = `badge ${kind}`;
  if (note !== undefined && note !== "") {
    statusNote.textContent = note;
  }
}

function updatePreviewVisibility() {
  const show = state.showPreview && state.cameraActive;
  previewWrap.classList.toggle("hidden", !show);
}

// ---------------------------------------------------------------------------
// Off-Axis Projection Math (Kooima / Johnny Lee Generalized Perspective)
// ---------------------------------------------------------------------------
function applyOffAxisProjection(ex, ey, ez) {
  const near = camera.near;
  const far = camera.far;
  const safeZ = Math.max(0.75, Math.min(7.5, ez));
  const halfW = windowWidth * 0.5;
  const halfH = windowHeight * 0.5;
  const s = near / safeZ;

  const left = (-halfW - ex) * s;
  const right = (halfW - ex) * s;
  const bottom = (-halfH - ey) * s;
  const top = (halfH - ey) * s;

  camera.position.set(ex, ey, safeZ);
  camera.rotation.set(0, 0, 0);
  camera.projectionMatrix.makePerspective(left, right, top, bottom, near, far);
  camera.projectionMatrixInverse.copy(camera.projectionMatrix).invert();
  camera.updateMatrixWorld();
}

// ---------------------------------------------------------------------------
// Helper Builders for Procedural Textures & Room Geometry
// ---------------------------------------------------------------------------
function createGridTexture({
  bg = "#070b14",
  line = "#29d9ff",
  subLine = "rgba(41,217,255,0.20)",
  cells = 8,
  lineWidth = 4,
  borderGlow = false,
} = {}) {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, size, size);

  // Offset gridlines into cell centers so no harsh 1px border line sits on z = 0
  const step = size / cells;
  const halfStep = step * 0.5;
  ctx.strokeStyle = subLine;
  ctx.lineWidth = Math.max(1, lineWidth * 0.5);
  for (let i = 0; i < cells; i++) {
    const p = i * step + halfStep;
    ctx.beginPath(); ctx.moveTo(p, 0); ctx.lineTo(p, size); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(0, p); ctx.lineTo(size, p); ctx.stroke();
  }

  ctx.strokeStyle = line;
  ctx.lineWidth = lineWidth;
  if (borderGlow) {
    ctx.shadowColor = line;
    ctx.shadowBlur = 14;
  }
  ctx.beginPath();
  ctx.moveTo(size * 0.5, 0); ctx.lineTo(size * 0.5, size);
  ctx.moveTo(0, size * 0.5); ctx.lineTo(size, size * 0.5);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  return tex;
}

function createBullseyeTexture(primary = "#ff4fa3", secondary = "#ffffff") {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const cx = size / 2;
  const cy = size / 2;

  ctx.clearRect(0, 0, size, size);
  const rings = [1.0, 0.78, 0.56, 0.34, 0.16];
  rings.forEach((r, i) => {
    ctx.beginPath();
    ctx.arc(cx, cy, cx * 0.96 * r, 0, Math.PI * 2);
    ctx.fillStyle = i % 2 === 0 ? primary : secondary;
    ctx.fill();
  });

  ctx.strokeStyle = "rgba(0,0,0,0.28)";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(cx, cy, cx * 0.96, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createPlanetTexture() {
  const w = 1024;
  const h = 512;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  const bands = [
    "#18223d", "#283e6e", "#5b79a8", "#d7c3a3", "#a87e62",
    "#e8d4b7", "#896452", "#47608f", "#c9aa88", "#2d3f63",
    "#151d33",
  ];
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  bands.forEach((col, i) => grad.addColorStop(i / (bands.length - 1), col));
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle swirling storm bands
  for (let i = 0; i < 140; i++) {
    const y = Math.random() * h;
    const bandH = 2 + Math.random() * 14;
    ctx.fillStyle = `rgba(${180 + Math.floor(Math.random() * 75)}, ${160 + Math.floor(Math.random() * 70)}, ${140 + Math.floor(Math.random() * 70)}, ${0.04 + Math.random() * 0.08})`;
    ctx.fillRect(0, y, w, bandH);
  }

  // Great storm oval
  const sx = w * 0.36;
  const sy = h * 0.56;
  const stormGrad = ctx.createRadialGradient(sx, sy, 6, sx, sy, 74);
  stormGrad.addColorStop(0, "rgba(255, 168, 122, 0.92)");
  stormGrad.addColorStop(0.55, "rgba(186, 86, 62, 0.55)");
  stormGrad.addColorStop(1, "rgba(120, 60, 50, 0)");
  ctx.save();
  ctx.scale(1.6, 0.72);
  ctx.fillStyle = stormGrad;
  ctx.beginPath();
  ctx.arc(sx / 1.6, sy / 0.72, 74, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRingTexture() {
  const size = 512;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = 32;
  const ctx = c.getContext("2d");

  for (let x = 0; x < size; x++) {
    const t = x / size;
    const edgeFade = Math.sin(Math.min(1, t * 5) * Math.PI * 0.5) * Math.sin(Math.min(1, (1 - t) * 5) * Math.PI * 0.5);
    const wave = 0.55 + 0.45 * Math.sin(t * 78) * Math.cos(t * 23);
    const gap = t > 0.58 && t < 0.64 ? 0.08 : 1.0;
    const alpha = Math.max(0, Math.min(0.88, edgeFade * wave * gap * 0.85));
    const r = Math.floor(190 + 48 * t);
    const g = Math.floor(175 + 42 * (1 - Math.abs(t - 0.5)));
    const b = Math.floor(150 + 75 * (1 - t));
    ctx.fillStyle = `rgba(${r},${g},${b},${alpha})`;
    ctx.fillRect(x, 0, 1, 32);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBezelFrame(w, h, color = 0x38e8ff, thickness = 0.025, depth = 0.06) {
  const group = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({
    color: 0x0b1220,
    emissive: color,
    emissiveIntensity: 0.75,
    roughness: 0.25,
    metalness: 0.8,
  });

  const top = new THREE.Mesh(new THREE.BoxGeometry(w + thickness * 2, thickness, depth), mat);
  top.position.set(0, h * 0.5 + thickness * 0.5, 0);
  const bot = top.clone();
  bot.position.set(0, -h * 0.5 - thickness * 0.5, 0);

  const left = new THREE.Mesh(new THREE.BoxGeometry(thickness, h, depth), mat);
  left.position.set(-w * 0.5 - thickness * 0.5, 0, 0);
  const right = left.clone();
  right.position.set(w * 0.5 + thickness * 0.5, 0, 0);

  group.add(top, bot, left, right);
  return group;
}

function createRoomBox(w, h, depth, texFactory, color = 0xffffff, emissive = 0x000000) {
  const group = new THREE.Group();
  // Pad walls slightly outward so no plane edge sits exactly on the viewport frustum boundary (prevents jitter flashing)
  const pad = 0.006;
  const pwOuter = w + pad * 2;
  const phOuter = h + pad * 2;

  const makePlane = (pw, ph, repX, repY) => {
    const tex = texFactory();
    tex.repeat.set(repX, repY);
    const mat = new THREE.MeshStandardMaterial({
      map: tex,
      color,
      emissive,
      emissiveMap: tex,
      emissiveIntensity: emissive ? 0.55 : 0.0,
      roughness: 0.55,
      metalness: 0.25,
      side: THREE.FrontSide,
    });
    return new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), mat);
  };

  const back = makePlane(pwOuter, phOuter, Math.max(2, Math.round(w * 2)), Math.round(h * 2));
  back.position.set(0, 0, -depth);

  const floor = makePlane(pwOuter, depth, Math.max(2, Math.round(w * 2)), Math.round(depth * 2));
  floor.rotation.x = -Math.PI * 0.5;
  floor.position.set(0, -(h * 0.5 + pad), -depth * 0.5);

  const ceil = makePlane(pwOuter, depth, Math.max(2, Math.round(w * 2)), Math.round(depth * 2));
  ceil.rotation.x = Math.PI * 0.5;
  ceil.position.set(0, h * 0.5 + pad, -depth * 0.5);

  const left = makePlane(depth, phOuter, Math.round(depth * 2), Math.round(h * 2));
  left.rotation.y = Math.PI * 0.5;
  left.position.set(-(w * 0.5 + pad), 0, -depth * 0.5);

  const right = makePlane(depth, phOuter, Math.round(depth * 2), Math.round(h * 2));
  right.rotation.y = -Math.PI * 0.5;
  right.position.set(w * 0.5 + pad, 0, -depth * 0.5);

  group.add(back, floor, ceil, left, right);
  return group;
}

// ---------------------------------------------------------------------------
// Scene Builders (4 switchable 3D experiences)
// ---------------------------------------------------------------------------
let currentScene = null;
let sceneUpdateFn = null;

function disposeScene(sc) {
  if (!sc) return;
  sc.traverse((obj) => {
    if (obj.geometry) obj.geometry.dispose();
    if (obj.material) {
      const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
      for (const m of mats) {
        if (m.map) m.map.dispose();
        if (m.emissiveMap) m.emissiveMap.dispose();
        if (m.bumpMap) m.bumpMap.dispose();
        if (m.roughnessMap) m.roughnessMap.dispose();
        m.dispose();
      }
    }
  });
}

function buildHoloRoom(w, h) {
  const sc = new THREE.Scene();
  sc.background = new THREE.Color(0x04070e);
  sc.fog = new THREE.FogExp2(0x04070e, 0.14);

  const depth = 8.0;
  const room = createRoomBox(
    w, h, depth,
    () => createGridTexture({ bg: "#060b16", line: "#2ae8ff", subLine: "rgba(42,232,255,0.22)", cells: 4, lineWidth: 5 }),
    0xffffff,
    0x1c7ea8
  );
  sc.add(room);

  // Neon depth ribs along the tunnel
  const ribGroup = new THREE.Group();
  for (let i = 1; i <= 7; i++) {
    const z = -i * 1.05;
    const ribColor = i % 2 === 0 ? 0xff4fa3 : 0x38e8ff;
    const edges = new THREE.EdgesGeometry(new THREE.BoxGeometry(w * 0.99, h * 0.99, 0.02));
    const line = new THREE.LineSegments(edges, new THREE.LineBasicMaterial({ color: ribColor, transparent: true, opacity: 0.45 - i * 0.04 }));
    line.position.z = z;
    ribGroup.add(line);
  }
  sc.add(ribGroup);

  // Lights
  sc.add(new THREE.AmbientLight(0x88bfff, 0.55));
  const key = new THREE.PointLight(0x38e8ff, 12, 16, 1.4);
  key.position.set(-w * 0.25, h * 0.28, -1.2);
  sc.add(key);
  const rim = new THREE.PointLight(0xff4fa3, 14, 16, 1.4);
  rim.position.set(w * 0.28, -h * 0.2, -3.0);
  sc.add(rim);
  const frontLight = new THREE.DirectionalLight(0xffffff, 1.4);
  frontLight.position.set(1.2, 1.8, 3.0);
  sc.add(frontLight);

  // Centerpiece floating OUT in front of the screen plane (z = +0.45)
  const heroGroup = new THREE.Group();
  heroGroup.position.set(0, 0, 0.42);
  const coreGeo = new THREE.IcosahedronGeometry(0.27, 0);
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x0e192f,
    emissive: 0x26d8ff,
    emissiveIntensity: 0.45,
    metalness: 0.88,
    roughness: 0.16,
  });
  const core = new THREE.Mesh(coreGeo, coreMat);
  const wire = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.36, 1)),
    new THREE.LineBasicMaterial({ color: 0x38e8ff, transparent: true, opacity: 0.9 })
  );
  const ring1 = new THREE.Mesh(
    new THREE.TorusGeometry(0.49, 0.012, 12, 72),
    new THREE.MeshBasicMaterial({ color: 0xff4fa3 })
  );
  ring1.rotation.x = Math.PI * 0.38;
  const ring2 = new THREE.Mesh(
    new THREE.TorusGeometry(0.58, 0.008, 12, 72),
    new THREE.MeshBasicMaterial({ color: 0x38e8ff })
  );
  ring2.rotation.y = Math.PI * 0.28;
  heroGroup.add(core, wire, ring1, ring2);
  sc.add(heroGroup);

  // Staggered depth solids receding into the tunnel
  const floaters = [];
  const specs = [
    { pos: [-w * 0.29, h * 0.22, -0.7], geo: new THREE.OctahedronGeometry(0.18, 0), col: 0xff4fa3, speed: 0.9 },
    { pos: [w * 0.31, -h * 0.24, -1.1], geo: new THREE.TorusKnotGeometry(0.14, 0.04, 64, 12), col: 0x38e8ff, speed: -0.7 },
    { pos: [-w * 0.22, -h * 0.26, -2.1], geo: new THREE.BoxGeometry(0.28, 0.28, 0.28), col: 0x8dffb6, speed: 0.6 },
    { pos: [w * 0.25, h * 0.23, -2.9], geo: new THREE.DodecahedronGeometry(0.24, 0), col: 0xffb347, speed: -0.8 },
    { pos: [0, 0.05, -4.2], geo: new THREE.TorusGeometry(0.48, 0.07, 16, 48), col: 0xff4fa3, speed: 0.5 },
    { pos: [-w * 0.30, 0.0, -5.0], geo: new THREE.ConeGeometry(0.26, 0.52, 6), col: 0x38e8ff, speed: -1.0 },
    { pos: [w * 0.24, -0.1, -6.2], geo: new THREE.IcosahedronGeometry(0.36, 0), col: 0xa66bff, speed: 0.45 },
  ];
  specs.forEach((s, i) => {
    const m = new THREE.Mesh(
      s.geo,
      new THREE.MeshStandardMaterial({
        color: s.col,
        emissive: s.col,
        emissiveIntensity: 0.28,
        metalness: 0.65,
        roughness: 0.25,
      })
    );
    m.position.set(...s.pos);
    sc.add(m);
    floaters.push({ mesh: m, baseY: s.pos[1], speed: s.speed, phase: i * 1.15 });
  });

  // Floating particle field spanning z = -7.5 to +0.85
  const pCount = 260;
  const pPos = new Float32Array(pCount * 3);
  for (let i = 0; i < pCount; i++) {
    pPos[i * 3] = (Math.random() - 0.5) * (w * 0.96);
    pPos[i * 3 + 1] = (Math.random() - 0.5) * (h * 0.92);
    pPos[i * 3 + 2] = -7.4 + Math.random() * 8.2;
  }
  const pGeo = new THREE.BufferGeometry();
  pGeo.setAttribute("position", new THREE.BufferAttribute(pPos, 3));
  const pMat = new THREE.PointsMaterial({ color: 0x9cefff, size: 0.032, transparent: true, opacity: 0.85 });
  sc.add(new THREE.Points(pGeo, pMat));

  return {
    scene: sc,
    update(t) {
      core.rotation.y = t * 0.55;
      core.rotation.x = t * 0.31;
      wire.rotation.y = -t * 0.25;
      wire.rotation.z = t * 0.18;
      ring1.rotation.z = t * 0.85;
      ring2.rotation.x = t * 0.65;
      heroGroup.position.y = Math.sin(t * 1.2) * 0.04;

      floaters.forEach((f) => {
        f.mesh.rotation.x = t * f.speed * 0.6;
        f.mesh.rotation.y = t * f.speed;
        f.mesh.position.y = f.baseY + Math.sin(t * 1.1 + f.phase) * 0.06;
      });
    },
  };
}

function buildTargetBox(w, h) {
  const sc = new THREE.Scene();
  sc.background = new THREE.Color(0x06070a);
  sc.fog = new THREE.Fog(0x06070a, 4.5, 13);

  const depth = 7.0;
  const room = createRoomBox(
    w, h, depth,
    () => createGridTexture({ bg: "#0d1118", line: "#e8eef5", subLine: "rgba(232,238,245,0.28)", cells: 4, lineWidth: 6 }),
    0xdce4ee,
    0x202733
  );
  sc.add(room);

  sc.add(new THREE.AmbientLight(0xffffff, 0.85));
  const dir = new THREE.DirectionalLight(0xffffff, 1.3);
  dir.position.set(1.5, 2.2, 3.5);
  sc.add(dir);

  const targetDefs = [
    // Deep recessed targets (anchored to back wall or floor stalks)
    { x: -w * 0.30, y: h * 0.22, z: -5.2, r: 0.36, col: "#ff385c" },
    { x: w * 0.28, y: -h * 0.20, z: -4.2, r: 0.32, col: "#38d6ff" },
    { x: 0.0, y: h * 0.14, z: -3.1, r: 0.34, col: "#ffcc33" },
    { x: -w * 0.20, y: -h * 0.12, z: -1.9, r: 0.28, col: "#3df5a7" },
    { x: w * 0.23, y: h * 0.20, z: -1.0, r: 0.25, col: "#b47aff" },
    // Targets popping boldly OUT in front of the glass!
    { x: -w * 0.14, y: 0.08, z: 0.38, r: 0.21, col: "#ff3b6b" },
    { x: w * 0.18, y: -0.14, z: 0.56, r: 0.18, col: "#38e8ff" },
    { x: 0.01, y: -0.02, z: 0.78, r: 0.14, col: "#ffdd44" },
  ];

  const stalks = [];
  targetDefs.forEach((td) => {
    const tex = createBullseyeTexture(td.col, "#f7f9fc");
    const disc = new THREE.Mesh(
      new THREE.CircleGeometry(td.r, 48),
      new THREE.MeshBasicMaterial({ map: tex, transparent: true })
    );
    disc.position.set(td.x, td.y, td.z);
    sc.add(disc);

    // Subtle rim thickness so it feels like a real physical puck when viewed off-axis
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(td.r, td.r, 0.035, 48),
      new THREE.MeshStandardMaterial({ color: 0x1b2230, roughness: 0.4, metalness: 0.6 })
    );
    rim.rotation.x = Math.PI * 0.5;
    rim.position.set(td.x, td.y, td.z - 0.019);
    sc.add(rim);

    // Depth stalk connecting back to the rear wall (amplifies parallax readability!)
    const stalkLen = td.z - -depth;
    const stalk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.016, stalkLen, 10),
      new THREE.MeshStandardMaterial({ color: 0xd0d8e4, roughness: 0.35, metalness: 0.75 })
    );
    stalk.rotation.x = Math.PI * 0.5;
    stalk.position.set(td.x, td.y, -depth + stalkLen * 0.5 - 0.02);
    sc.add(stalk);

    stalks.push({ disc, rim, baseZ: td.z });
  });

  return {
    scene: sc,
    update(t) {
      // Very subtle gentle breathing on the 3 foreground targets only
      for (let i = 5; i < stalks.length; i++) {
        const s = stalks[i];
        const dz = Math.sin(t * 1.1 + i) * 0.03;
        s.disc.position.z = s.baseZ + dz;
        s.rim.position.z = s.baseZ - 0.019 + dz;
      }
    },
  };
}

// ---------------------------------------------------------------------------
// Live Real-Time Solar System (JPL Standish J2000 Keplerian Elements)
// ---------------------------------------------------------------------------
const DEG = Math.PI / 180;
const SOLAR_SPEED_FACTORS = [1, 3600, 86400, 604800, 2592000]; // sim seconds per real second
const SUN_ROT_PERIOD_DAYS = 25.38; // equatorial sidereal rotation period

const PLANET_ELEMENTS = [
  {
    name: "Mercury",
    color: 0xb7b2aa,
    orbitColor: 0x9aa4b2,
    radius: 0.048,
    tiltDeg: 0.03,
    rotPeriodDays: 58.6462,
    a: 0.38709927, da: 0.00000037,
    e: 0.20563593, de: 0.00001906,
    I: 7.00497902, dI: -0.00594749,
    L: 252.25032350, dL: 149472.67411175,
    wbar: 77.45779628, dwbar: 0.16047689,
    Omega: 48.33076593, dOmega: -0.12534081,
  },
  {
    name: "Venus",
    color: 0xe8cfa0,
    orbitColor: 0xe8c98a,
    radius: 0.072,
    tiltDeg: 177.4,
    rotPeriodDays: -243.025,
    a: 0.72333566, da: 0.00000390,
    e: 0.00677672, de: -0.00004107,
    I: 3.39467605, dI: -0.00078890,
    L: 181.97909950, dL: 58517.81538729,
    wbar: 131.60246718, dwbar: 0.00268329,
    Omega: 76.67984255, dOmega: -0.27769418,
  },
  {
    name: "Earth",
    color: 0x3f88ff,
    orbitColor: 0x4ca8ff,
    radius: 0.078,
    tiltDeg: 23.44,
    rotPeriodDays: 0.99726968,
    useGMST: true,
    a: 1.00000261, da: 0.00000562,
    e: 0.01671123, de: -0.00004392,
    I: -0.00001531, dI: -0.01294668,
    L: 100.46457166, dL: 35999.37244981,
    wbar: 102.93768193, dwbar: 0.32327364,
    Omega: 0.0, dOmega: 0.0,
  },
  {
    name: "Mars",
    color: 0xd46b47,
    orbitColor: 0xdc7653,
    radius: 0.06,
    tiltDeg: 25.19,
    rotPeriodDays: 1.02595675,
    a: 1.52371034, da: 0.00001847,
    e: 0.09339410, de: 0.00007882,
    I: 1.84969142, dI: -0.00813131,
    L: -4.55343205, dL: 19140.30268499,
    wbar: -23.94362959, dwbar: 0.44441088,
    Omega: 49.55953891, dOmega: -0.29257343,
  },
  {
    name: "Jupiter",
    color: 0xd8b18c,
    orbitColor: 0xd1a982,
    radius: 0.165,
    tiltDeg: 3.13,
    rotPeriodDays: 0.41354,
    a: 5.20288700, da: -0.00011607,
    e: 0.04838624, de: -0.00013253,
    I: 1.30439695, dI: -0.00183714,
    L: 34.39644051, dL: 3034.74612775,
    wbar: 14.72847983, dwbar: 0.21252668,
    Omega: 100.47390909, dOmega: 0.20469106,
  },
  {
    name: "Saturn",
    color: 0xe7d2a4,
    orbitColor: 0xe1c992,
    radius: 0.14,
    tiltDeg: 26.73,
    rotPeriodDays: 0.44401,
    hasRings: "saturn",
    a: 9.53667594, da: -0.00125060,
    e: 0.05386179, de: -0.00050991,
    I: 2.48599187, dI: 0.00193609,
    L: 49.95424423, dL: 1222.49362201,
    wbar: 92.59887831, dwbar: -0.41897216,
    Omega: 113.66242448, dOmega: -0.28867794,
  },
  {
    name: "Uranus",
    color: 0x8be2ec,
    orbitColor: 0x7fd4e0,
    radius: 0.102,
    tiltDeg: 97.77,
    rotPeriodDays: -0.71833,
    hasRings: "uranus",
    a: 19.18916464, da: -0.00196176,
    e: 0.04725744, de: -0.00004397,
    I: 0.77263783, dI: -0.00242939,
    L: 313.23810451, dL: 428.48202785,
    wbar: 170.95427630, dwbar: 0.40805281,
    Omega: 74.01692503, dOmega: 0.04240589,
  },
  {
    name: "Neptune",
    color: 0x4b74ff,
    orbitColor: 0x5c84ff,
    radius: 0.098,
    tiltDeg: 28.32,
    rotPeriodDays: 0.67125,
    a: 30.06992276, da: 0.00026291,
    e: 0.00859048, de: 0.00005105,
    I: 1.77004347, dI: 0.00035372,
    L: -55.12002969, dL: 218.45945325,
    wbar: 44.96476227, dwbar: -0.32241464,
    Omega: 131.78422574, dOmega: -0.00508664,
  },
];

function getJulianDate(ms) {
  return ms / 86400000 + 2440587.5;
}

function wrapRadSigned(rad) {
  let r = (rad + Math.PI) % (Math.PI * 2);
  if (r < 0) r += Math.PI * 2;
  return r - Math.PI;
}

function auToVisualRadius(rAU) {
  return 0.36 + 0.52 * Math.log2(1 + rAU * 2.4);
}

function solveHeliocentricAU(el, T) {
  const a = el.a + el.da * T;
  const e = el.e + el.de * T;
  const I = (el.I + el.dI * T) * DEG;
  const L = el.L + el.dL * T;
  const wbar = el.wbar + el.dwbar * T;
  const Omega = (el.Omega + el.dOmega * T) * DEG;
  const omega = (wbar - (el.Omega + el.dOmega * T)) * DEG;
  const M = wrapRadSigned((L - wbar) * DEG);

  // Solve Kepler's equation M = E - e*sin(E) with Newton-Raphson
  let E = M + e * Math.sin(M);
  for (let i = 0; i < 6; i++) {
    const f = E - e * Math.sin(E) - M;
    const fp = 1 - e * Math.cos(E);
    E -= f / fp;
  }

  const xPrime = a * (Math.cos(E) - e);
  const yPrime = a * Math.sqrt(Math.max(0, 1 - e * e)) * Math.sin(E);

  const cosO = Math.cos(Omega);
  const sinO = Math.sin(Omega);
  const cosw = Math.cos(omega);
  const sinw = Math.sin(omega);
  const cosI = Math.cos(I);
  const sinI = Math.sin(I);

  const xEcl = (cosO * cosw - sinO * sinw * cosI) * xPrime + (-cosO * sinw - sinO * cosw * cosI) * yPrime;
  const yEcl = (sinO * cosw + cosO * sinw * cosI) * xPrime + (-sinO * sinw + cosO * cosw * cosI) * yPrime;
  const zEcl = (sinw * sinI) * xPrime + (cosw * sinI) * yPrime;

  return { xEcl, yEcl, zEcl, rAU: Math.hypot(xEcl, yEcl, zEcl) };
}

function eclipticAUToVisual(pos) {
  const scale = auToVisualRadius(pos.rAU) / Math.max(1e-6, pos.rAU);
  // Three.js mapping: North Ecliptic Pole = +Y so orbits move counter-clockwise from above
  return { x: pos.xEcl * scale, y: pos.zEcl * scale, z: -pos.yEcl * scale };
}

function getMoonOffsetVisual(jd) {
  const d = jd - 2451545.0;
  const Lm = (218.316 + 13.176396 * d) * DEG;
  const F = (93.272 + 13.229350 * d) * DEG;
  const inc = 5.145 * DEG;
  const dist = 0.148;
  const xEcl = dist * Math.cos(Lm);
  const yEcl = dist * Math.sin(Lm);
  const zEcl = dist * Math.sin(F) * Math.sin(inc);
  return { x: xEcl, y: zEcl, z: -yEcl };
}

function createGlowTexture(inner = "rgba(255,244,204,1)", mid = "rgba(255,168,54,0.45)", outer = "rgba(255,90,0,0)") {
  const size = 256;
  const c = document.createElement("canvas");
  c.width = size;
  c.height = size;
  const ctx = c.getContext("2d");
  const g = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  g.addColorStop(0.0, inner);
  g.addColorStop(0.28, mid);
  g.addColorStop(0.7, "rgba(255,120,24,0.12)");
  g.addColorStop(1.0, outer);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createSunSurfaceTexture() {
  const w = 512;
  const h = 256;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");
  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, "#ff9922");
  grad.addColorStop(0.5, "#ffe48f");
  grad.addColorStop(1, "#ff8c1a");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  for (let i = 0; i < 420; i++) {
    const x = Math.random() * w;
    const y = Math.random() * h;
    const r = 3 + Math.random() * 18;
    const bright = Math.random() > 0.45;
    ctx.fillStyle = bright
      ? `rgba(255, 250, 210, ${0.08 + Math.random() * 0.14})`
      : `rgba(220, 88, 12, ${0.08 + Math.random() * 0.16})`;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createBodyTexture(name) {
  const w = 512;
  const h = 256;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  const addNoiseDots = (count, colFn, minR = 1, maxR = 8) => {
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = colFn(i);
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, minR + Math.random() * (maxR - minR), 0, Math.PI * 2);
      ctx.fill();
    }
  };

  if (name === "Mercury") {
    ctx.fillStyle = "#8c8780";
    ctx.fillRect(0, 0, w, h);
    addNoiseDots(260, () => `rgba(${105 + Math.floor(Math.random() * 70)},${100 + Math.floor(Math.random() * 68)},${95 + Math.floor(Math.random() * 60)},0.38)`, 2, 11);
  } else if (name === "Venus") {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#c8a979");
    g.addColorStop(0.5, "#edd6a4");
    g.addColorStop(1, "#b89668");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 65; i++) {
      ctx.fillStyle = `rgba(255,240,205,${0.06 + Math.random() * 0.1})`;
      ctx.fillRect(0, Math.random() * h, w, 3 + Math.random() * 14);
    }
  } else if (name === "Earth") {
    const ocean = ctx.createLinearGradient(0, 0, 0, h);
    ocean.addColorStop(0, "#234f8c");
    ocean.addColorStop(0.5, "#1f68c4");
    ocean.addColorStop(1, "#1b447d");
    ctx.fillStyle = ocean;
    ctx.fillRect(0, 0, w, h);
    // Stylized continents
    ctx.fillStyle = "#3f8c54";
    const blobs = [
      [110, 88, 52, 28], [150, 148, 28, 42], [275, 82, 68, 30],
      [295, 138, 38, 44], [385, 92, 62, 34], [435, 168, 30, 18],
    ];
    blobs.forEach(([bx, by, rx, ry]) => {
      ctx.beginPath();
      ctx.ellipse(bx, by, rx, ry, 0.2, 0, Math.PI * 2);
      ctx.fill();
    });
    // Polar ice caps
    ctx.fillStyle = "rgba(242,248,255,0.92)";
    ctx.fillRect(0, 0, w, 18);
    ctx.fillRect(0, h - 18, w, 18);
    // Soft cloud wisps
    addNoiseDots(95, () => `rgba(255,255,255,${0.12 + Math.random() * 0.22})`, 4, 18);
  } else if (name === "Mars") {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#a84a2c");
    g.addColorStop(0.5, "#d86e44");
    g.addColorStop(1, "#8f3d24");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    addNoiseDots(180, () => Math.random() > 0.5 ? "rgba(110,42,26,0.34)" : "rgba(240,146,96,0.25)", 3, 15);
    ctx.fillStyle = "rgba(245,238,232,0.75)";
    ctx.fillRect(0, 0, w, 10);
    ctx.fillRect(0, h - 10, w, 10);
  } else if (name === "Jupiter") {
    return createPlanetTexture();
  } else if (name === "Saturn") {
    const bands = ["#b89f72", "#e2cfa0", "#cbb180", "#f0e1bc", "#c6ab7a", "#e8d6ab", "#a89065"];
    const g = ctx.createLinearGradient(0, 0, 0, h);
    bands.forEach((col, i) => g.addColorStop(i / (bands.length - 1), col));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 80; i++) {
      ctx.fillStyle = `rgba(255,244,216,${0.04 + Math.random() * 0.09})`;
      ctx.fillRect(0, Math.random() * h, w, 2 + Math.random() * 9);
    }
  } else if (name === "Uranus") {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#6dc5d1");
    g.addColorStop(0.5, "#a3ecf2");
    g.addColorStop(1, "#5bb4c2");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
  } else if (name === "Neptune") {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#2340b3");
    g.addColorStop(0.5, "#4270ff");
    g.addColorStop(1, "#1e3596");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 45; i++) {
      ctx.fillStyle = `rgba(145,190,255,${0.06 + Math.random() * 0.14})`;
      ctx.fillRect(0, Math.random() * h, w, 2 + Math.random() * 6);
    }
  } else {
    ctx.fillStyle = "#b8c0cc";
    ctx.fillRect(0, 0, w, h);
    addNoiseDots(120, () => "rgba(95,100,110,0.45)", 2, 10);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

const MAJOR_MOONS = {
  Mars: [
    { name: "Phobos", dist: 0.095, radius: 0.0085, scale: [1.28, 0.92, 1.05], periodDays: 0.3189, incDeg: 1.1, phaseDeg: 40, color: "#9c8b7e", type: "rock" },
    { name: "Deimos", dist: 0.132, radius: 0.0065, scale: [1.22, 0.88, 1.02], periodDays: 1.2624, incDeg: 1.8, phaseDeg: 215, color: "#b5a698", type: "rock" },
  ],
  Jupiter: [
    { name: "Io", dist: 0.235, radius: 0.017, periodDays: 1.7691, incDeg: 0.05, phaseDeg: 25, color: "#ebd06b", type: "io" },
    { name: "Europa", dist: 0.285, radius: 0.015, periodDays: 3.5512, incDeg: 0.47, phaseDeg: 148, color: "#dde9f2", type: "europa" },
    { name: "Ganymede", dist: 0.345, radius: 0.022, periodDays: 7.1546, incDeg: 0.20, phaseDeg: 262, color: "#bdb2a4", type: "ganymede" },
    { name: "Callisto", dist: 0.415, radius: 0.020, periodDays: 16.6890, incDeg: 0.19, phaseDeg: 35, color: "#8c8176", type: "callisto" },
  ],
  Saturn: [
    { name: "Enceladus", dist: 0.348, radius: 0.010, periodDays: 1.3702, incDeg: 0.02, phaseDeg: 70, color: "#f0f7ff", type: "ice" },
    { name: "Rhea", dist: 0.388, radius: 0.013, periodDays: 4.5182, incDeg: 0.35, phaseDeg: 195, color: "#d5dae0", type: "rock" },
    { name: "Titan", dist: 0.445, radius: 0.023, periodDays: 15.9454, incDeg: 0.35, phaseDeg: 310, color: "#e5b462", type: "titan", hasAtmo: true },
    { name: "Hyperion", dist: 0.480, radius: 0.0085, scale: [1.36, 0.92, 0.80], periodDays: 21.2766, incDeg: 0.43, phaseDeg: 45, color: "#c9bea9", type: "rock", chaoticTumble: true },
    { name: "Iapetus", dist: 0.515, radius: 0.013, periodDays: 79.3215, incDeg: 15.47, phaseDeg: 125, color: "#cfc5b0", type: "iapetus" },
  ],
  Uranus: [
    { name: "Miranda", dist: 0.212, radius: 0.0085, periodDays: 1.4135, incDeg: 4.23, phaseDeg: 15, color: "#cddce2", type: "ice" },
    { name: "Ariel", dist: 0.248, radius: 0.011, periodDays: 2.5204, incDeg: 0.26, phaseDeg: 115, color: "#dce8ec", type: "ice" },
    { name: "Titania", dist: 0.292, radius: 0.0135, periodDays: 8.7059, incDeg: 0.34, phaseDeg: 230, color: "#cfc9c2", type: "rock" },
    { name: "Oberon", dist: 0.336, radius: 0.013, periodDays: 13.4632, incDeg: 0.06, phaseDeg: 325, color: "#b8b0a8", type: "rock" },
  ],
  Neptune: [
    { name: "Triton", dist: 0.215, radius: 0.016, periodDays: -5.8769, incDeg: 23.0, phaseDeg: 160, color: "#ebd7d1", type: "triton" },
  ],
};

function createMoonTexture(type, baseColor = "#c8c4be") {
  const w = 256;
  const h = 128;
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d");

  ctx.fillStyle = baseColor;
  ctx.fillRect(0, 0, w, h);

  const dots = (n, colFn, minR = 1, maxR = 6) => {
    for (let i = 0; i < n; i++) {
      ctx.fillStyle = colFn();
      ctx.beginPath();
      ctx.arc(Math.random() * w, Math.random() * h, minR + Math.random() * (maxR - minR), 0, Math.PI * 2);
      ctx.fill();
    }
  };

  if (type === "io") {
    dots(75, () => Math.random() > 0.4 ? "rgba(214,154,32,0.45)" : "rgba(255,244,160,0.42)", 3, 14);
    dots(28, () => "rgba(68,36,16,0.55)", 1, 4);
  } else if (type === "europa") {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#d8e6f0");
    g.addColorStop(0.5, "#eef4f8");
    g.addColorStop(1, "#cadce8");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(162,118,98,0.34)";
    ctx.lineWidth = 1;
    for (let i = 0; i < 24; i++) {
      ctx.beginPath();
      ctx.moveTo(Math.random() * w, Math.random() * h);
      ctx.lineTo(Math.random() * w, Math.random() * h);
      ctx.stroke();
    }
  } else if (type === "titan") {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#b88232");
    g.addColorStop(0.35, "#e6b458");
    g.addColorStop(0.65, "#f0c874");
    g.addColorStop(1, "#b07b2e");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    for (let i = 0; i < 24; i++) {
      ctx.fillStyle = `rgba(255,232,175,${0.05 + Math.random() * 0.08})`;
      ctx.fillRect(0, Math.random() * h, w, 2 + Math.random() * 7);
    }
  } else if (type === "iapetus") {
    ctx.fillStyle = "#4b3e35";
    ctx.fillRect(0, 0, w * 0.48, h);
    ctx.fillStyle = "#dfd8c8";
    ctx.fillRect(w * 0.48, 0, w * 0.52, h);
    dots(50, () => "rgba(120,104,90,0.28)", 2, 9);
  } else if (type === "triton") {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#dec6c0");
    g.addColorStop(0.5, "#f0dcd6");
    g.addColorStop(1, "#ccb2aa");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    dots(80, () => "rgba(165,126,118,0.25)", 2, 7);
  } else if (type === "ice") {
    dots(60, () => Math.random() > 0.5 ? "rgba(255,255,255,0.38)" : "rgba(145,165,180,0.28)", 1, 6);
  } else {
    dots(95, () => Math.random() > 0.5 ? "rgba(65,60,55,0.38)" : "rgba(215,208,198,0.24)", 1, 7);
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function clearObservatoryLabels() {
  if (labelLayer) labelLayer.innerHTML = "";
}

function createObservatoryLabel(text, { color = "#efe2c6", kind = "planet", focusName = "" } = {}) {
  const el = document.createElement("div");
  el.className = `obs-label ${kind}-label${focusName ? " clickable" : ""}`;
  el.style.setProperty("--lbl-color", color);
  el.style.setProperty("--lbl-rule", `${color}66`);
  el.style.setProperty("--lbl-glow", `${color}aa`);
  const nameSpan = document.createElement("span");
  nameSpan.className = "obs-name";
  nameSpan.textContent = text;
  const stem = document.createElement("span");
  stem.className = "obs-stem";
  const dot = document.createElement("span");
  dot.className = "obs-dot";
  el.append(nameSpan, stem, dot);
  if (focusName) {
    el.addEventListener("click", (ev) => {
      ev.stopPropagation();
      setFocusTarget(focusName);
    });
  }
  if (labelLayer) labelLayer.appendChild(el);
  return el;
}

function buildMoonOrbitRing(dist, incDeg, material) {
  const pts = [];
  const inc = incDeg * DEG;
  const samples = 72;
  for (let i = 0; i < samples; i++) {
    const theta = (i / samples) * Math.PI * 2;
    pts.push(new THREE.Vector3(
      dist * Math.cos(theta),
      dist * Math.sin(theta) * Math.sin(inc),
      -dist * Math.sin(theta) * Math.cos(inc)
    ));
  }
  return new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), material);
}

function formatUtcTimestamp(ms) {
  const d = new Date(ms);
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())} UTC`;
}

const FOCUS_TARGETS = [
  "", "Sun",
  "Mercury", "Venus", "Earth", "Mars", "Jupiter", "Saturn", "Uranus", "Neptune",
  "Moon", "Phobos", "Deimos",
  "Io", "Europa", "Ganymede", "Callisto",
  "Enceladus", "Rhea", "Titan", "Hyperion", "Iapetus",
  "Miranda", "Ariel", "Titania", "Oberon",
  "Triton",
  "ISS", "Tiangong", "Hubble", "JWST",
  "Apollo 11", "Perseverance", "Curiosity",
  "Parker Solar Probe", "OSIRIS-APEX", "Juno", "Europa Clipper",
  "Huygens", "New Horizons", "Voyager 1", "Voyager 2",
];

const MOON_TEXTURE_PATHS = {
  Phobos: "./textures/moons/phobos.jpg",
  Deimos: "./textures/moons/deimos.jpg",
  Io: "./textures/moons/io.jpg",
  Europa: "./textures/moons/europa.jpg",
  Ganymede: "./textures/moons/ganymede.jpg",
  Callisto: "./textures/moons/callisto.jpg",
  Enceladus: "./textures/moons/enceladus.jpg",
  Rhea: "./textures/moons/rhea.jpg",
  Titan: "./textures/moons/titan.jpg",
  Hyperion: "./textures/moons/hyperion.jpg",
  Iapetus: "./textures/moons/iapetus.jpg",
  Miranda: "./textures/moons/miranda.jpg",
  Ariel: "./textures/moons/ariel.jpg",
  Titania: "./textures/moons/titania.jpg",
  Oberon: "./textures/moons/oberon.jpg",
  Triton: "./textures/moons/triton.jpg",
};

const BODY_VITALS = {
  Sun: {
    type: "G2V Main-Sequence Star",
    accent: "#ffd97d",
    diameter: "1,392,700 km",
    mass: "1.989 × 10³⁰ kg (333,000 M⊕)",
    gravity: "274 m/s² (27.9 g)",
    temp: "5,505 °C (photosphere)",
    orbitPeriod: "~230 Myr (galactic)",
    rotation: "25.4 d (equator)",
    distanceLabel: "0.000 AU (system center)",
    atmosphere: "73.5% Hydrogen, 24.9% Helium, 1.6% heavier elements",
    note: "Contains 99.86% of the Solar System's mass, fusing ~600 million tonnes of hydrogen into helium every second.",
  },
  Mercury: {
    type: "Terrestrial Planet",
    accent: "#b7b2aa",
    diameter: "4,879 km",
    mass: "3.30 × 10²³ kg (0.055 M⊕)",
    gravity: "3.70 m/s² (0.38 g)",
    temp: "−180 °C to +430 °C",
    orbitPeriod: "87.97 days",
    rotation: "58.65 days (prograde)",
    distanceLabel: "0.39 AU mean",
    atmosphere: "Trace exosphere (O₂, Na, H₂, He, K)",
    note: "Smallest planet with an oversized iron core making up ~85% of its radius and a 3:2 spin–orbit resonance.",
  },
  Venus: {
    type: "Terrestrial Planet",
    accent: "#e8c98a",
    diameter: "12,104 km",
    mass: "4.87 × 10²⁴ kg (0.815 M⊕)",
    gravity: "8.87 m/s² (0.90 g)",
    temp: "+464 °C (mean surface)",
    orbitPeriod: "224.7 days",
    rotation: "243.0 days (retrograde)",
    distanceLabel: "0.72 AU mean",
    atmosphere: "96.5% CO₂, 3.5% N₂, sulfuric-acid clouds (92 bar)",
    note: "Spins backward relative to most planets; a runaway greenhouse makes it hotter than Mercury.",
  },
  Earth: {
    type: "Terrestrial Planet",
    accent: "#5cb8ff",
    diameter: "12,742 km",
    mass: "5.97 × 10²⁴ kg (1.00 M⊕)",
    gravity: "9.81 m/s² (1.00 g)",
    temp: "+15 °C (mean surface)",
    orbitPeriod: "365.26 days",
    rotation: "23 h 56 m (prograde)",
    distanceLabel: "1.00 AU mean",
    atmosphere: "78% N₂, 21% O₂, 0.9% Ar, trace CO₂ & H₂O",
    note: "Densest planet in the Solar System and the only known world with liquid surface oceans, plate tectonics, and life.",
  },
  Mars: {
    type: "Terrestrial Planet",
    accent: "#dc7653",
    diameter: "6,779 km",
    mass: "6.42 × 10²³ kg (0.107 M⊕)",
    gravity: "3.72 m/s² (0.38 g)",
    temp: "−65 °C (mean surface)",
    orbitPeriod: "686.98 days (1.88 yr)",
    rotation: "24 h 37 m (prograde)",
    distanceLabel: "1.52 AU mean",
    atmosphere: "95.3% CO₂, 2.7% N₂, 1.6% Ar (0.006 bar)",
    note: "Home to Olympus Mons, the tallest volcano in the Solar System (21.9 km), and the 4,000 km Valles Marineris canyon.",
  },
  Jupiter: {
    type: "Gas Giant",
    accent: "#d8b18c",
    diameter: "139,820 km",
    mass: "1.90 × 10²⁷ kg (317.8 M⊕)",
    gravity: "24.79 m/s² (2.53 g)",
    temp: "−110 °C (cloud tops)",
    orbitPeriod: "11.86 years",
    rotation: "9 h 56 m (fastest spin)",
    distanceLabel: "5.20 AU mean",
    atmosphere: "90% H₂, 10% He, trace NH₃ & CH₄",
    note: "More than twice as massive as all other planets combined; its Great Red Spot storm has raged for centuries.",
  },
  Saturn: {
    type: "Gas Giant",
    accent: "#e1c992",
    diameter: "116,460 km",
    mass: "5.68 × 10²⁶ kg (95.2 M⊕)",
    gravity: "10.44 m/s² (1.07 g)",
    temp: "−140 °C (cloud tops)",
    orbitPeriod: "29.45 years",
    rotation: "10 h 33 m (prograde)",
    distanceLabel: "9.54 AU mean",
    atmosphere: "96% H₂, 3.2% He, trace NH₃ & CH₄",
    note: "Less dense than liquid water (0.69 g/cm³); its iconic rings span 282,000 km yet average only tens of metres thick.",
  },
  Uranus: {
    type: "Ice Giant",
    accent: "#7fd4e0",
    diameter: "50,724 km",
    mass: "8.68 × 10²⁵ kg (14.5 M⊕)",
    gravity: "8.69 m/s² (0.89 g)",
    temp: "−195 °C (cloud tops)",
    orbitPeriod: "84.01 years",
    rotation: "17 h 14 m (retrograde)",
    distanceLabel: "19.19 AU mean",
    atmosphere: "83% H₂, 15% He, 2.3% CH₄ (cyan tint)",
    note: "Tilted 97.8° onto its side — its rings and major moons roll vertically around the Sun like a wheel.",
  },
  Neptune: {
    type: "Ice Giant",
    accent: "#5c84ff",
    diameter: "49,244 km",
    mass: "1.02 × 10²⁶ kg (17.1 M⊕)",
    gravity: "11.15 m/s² (1.14 g)",
    temp: "−200 °C (cloud tops)",
    orbitPeriod: "164.8 years",
    rotation: "16 h 06 m (prograde)",
    distanceLabel: "30.07 AU mean",
    atmosphere: "80% H₂, 19% He, 1.5% CH₄",
    note: "First planet predicted by mathematics (1846); supersonic methane winds scream across its cloud tops at 2,100 km/h.",
  },
  Moon: {
    parent: "Earth",
    type: "Moon of Earth",
    accent: "#d9e0ea",
    diameter: "3,474 km",
    mass: "7.34 × 10²² kg (0.012 M⊕)",
    gravity: "1.62 m/s² (0.165 g)",
    temp: "−173 °C to +127 °C",
    orbitPeriod: "27.32 days",
    rotation: "Tidally locked",
    distanceLabel: "384,400 km from Earth",
    atmosphere: "Trace exosphere (vacuum)",
    note: "Formed ~4.5 billion years ago from giant-impact debris; stabilizes Earth's axial tilt and drives ocean tides.",
  },
  Phobos: {
    parent: "Mars",
    type: "Moon of Mars",
    accent: "#b5a396",
    diameter: "22.5 km (irregular)",
    mass: "1.07 × 10¹⁶ kg",
    gravity: "0.0057 m/s²",
    temp: "−40 °C (mean)",
    orbitPeriod: "7 h 39 m",
    rotation: "Tidally locked",
    distanceLabel: "9,376 km from Mars",
    atmosphere: "None (vacuum)",
    note: "Orbits faster than Mars rotates, rising in the west and setting in the east — spiralling inward to break up in ~50 Myr.",
  },
  Deimos: {
    parent: "Mars",
    type: "Moon of Mars",
    accent: "#c4b6a8",
    diameter: "12.4 km (irregular)",
    mass: "1.48 × 10¹⁵ kg",
    gravity: "0.0030 m/s²",
    temp: "−40 °C (mean)",
    orbitPeriod: "30 h 18 m",
    rotation: "Tidally locked",
    distanceLabel: "23,463 km from Mars",
    atmosphere: "None (vacuum)",
    note: "Discovered by Asaph Hall in 1877; its dusty regolith smooths older craters, giving it a softer profile than Phobos.",
  },
  Io: {
    parent: "Jupiter",
    type: "Galilean Moon of Jupiter",
    accent: "#ebd06b",
    diameter: "3,643 km",
    mass: "8.93 × 10²² kg",
    gravity: "1.80 m/s² (0.183 g)",
    temp: "−143 °C (lava: +1,600 °C)",
    orbitPeriod: "1.77 days",
    rotation: "Tidally locked",
    distanceLabel: "421,700 km from Jupiter",
    atmosphere: "Tenuous SO₂ volcanic haze",
    note: "Most volcanically active world in the Solar System, flexed nonstop by tidal heating in a 1:2:4 resonance with Europa and Ganymede.",
  },
  Europa: {
    parent: "Jupiter",
    type: "Galilean Moon of Jupiter",
    accent: "#dde9f2",
    diameter: "3,122 km",
    mass: "4.80 × 10²² kg",
    gravity: "1.31 m/s² (0.134 g)",
    temp: "−171 °C (mean surface)",
    orbitPeriod: "3.55 days",
    rotation: "Tidally locked",
    distanceLabel: "671,100 km from Jupiter",
    atmosphere: "Trace O₂ exosphere",
    note: "Cracked water-ice crust concealing a global salty subsurface ocean holding roughly twice as much liquid water as Earth.",
  },
  Ganymede: {
    parent: "Jupiter",
    type: "Galilean Moon of Jupiter",
    accent: "#bdb2a4",
    diameter: "5,268 km",
    mass: "1.48 × 10²³ kg",
    gravity: "1.43 m/s² (0.146 g)",
    temp: "−163 °C (mean surface)",
    orbitPeriod: "7.15 days",
    rotation: "Tidally locked",
    distanceLabel: "1,070,400 km from Jupiter",
    atmosphere: "Trace O₂ exosphere",
    note: "Largest moon in the Solar System — bigger than Mercury — and the only moon known to generate its own intrinsic magnetosphere.",
  },
  Callisto: {
    parent: "Jupiter",
    type: "Galilean Moon of Jupiter",
    accent: "#a89d92",
    diameter: "4,821 km",
    mass: "1.08 × 10²³ kg",
    gravity: "1.24 m/s² (0.126 g)",
    temp: "−139 °C (mean surface)",
    orbitPeriod: "16.69 days",
    rotation: "Tidally locked",
    distanceLabel: "1,882,700 km from Jupiter",
    atmosphere: "Trace CO₂ / O₂ exosphere",
    note: "Most heavily cratered body in the Solar System, preserving an ancient ~4-billion-year-old icy surface outside Jupiter's worst radiation belts.",
  },
  Enceladus: {
    parent: "Saturn",
    type: "Moon of Saturn",
    accent: "#f0f7ff",
    diameter: "504 km",
    mass: "1.08 × 10²⁰ kg",
    gravity: "0.113 m/s²",
    temp: "−201 °C (mean surface)",
    orbitPeriod: "1.37 days",
    rotation: "Tidally locked",
    distanceLabel: "238,000 km from Saturn",
    atmosphere: "Water-vapor south-polar plumes",
    note: "One of the brightest worlds in space; hydrothermal 'tiger stripe' geysers vent a subsurface ocean directly into Saturn's E ring.",
  },
  Rhea: {
    parent: "Saturn",
    type: "Moon of Saturn",
    accent: "#d5dae0",
    diameter: "1,528 km",
    mass: "2.31 × 10²¹ kg",
    gravity: "0.264 m/s²",
    temp: "−190 °C (mean surface)",
    orbitPeriod: "4.52 days",
    rotation: "Tidally locked",
    distanceLabel: "527,100 km from Saturn",
    atmosphere: "Ultra-tenuous O₂ / CO₂",
    note: "Second-largest moon of Saturn, discovered by Cassini in 1672 — composed of roughly 75% water ice and 25% silicate rock.",
  },
  Titan: {
    parent: "Saturn",
    type: "Moon of Saturn",
    accent: "#e5b462",
    diameter: "5,150 km",
    mass: "1.35 × 10²³ kg",
    gravity: "1.35 m/s² (0.138 g)",
    temp: "−179 °C (mean surface)",
    orbitPeriod: "15.95 days",
    rotation: "Tidally locked",
    distanceLabel: "1,221,900 km from Saturn",
    atmosphere: "95% N₂, 5% CH₄ (1.45 bar golden haze)",
    note: "Only moon with a dense atmosphere and liquid hydrocarbon rain, rivers, and seas on its icy surface (explored by ESA's Huygens lander).",
  },
  Hyperion: {
    parent: "Saturn",
    type: "Moon of Saturn · Chaotic Rotator",
    accent: "#c9bea9",
    diameter: "270 km (irregular)",
    mass: "5.62 × 10¹⁸ kg",
    gravity: "0.020 m/s²",
    temp: "−180 °C (mean surface)",
    orbitPeriod: "21.28 days",
    rotation: "Chaotic tumble (not locked)",
    distanceLabel: "1,481,000 km from Saturn",
    atmosphere: "None (vacuum)",
    note: "Sponge-like low-density ice world — NOT tidally locked. Resonant gravitational tugs from Titan drive an unpredictable multi-axis chaotic tumble.",
  },
  Iapetus: {
    parent: "Saturn",
    type: "Moon of Saturn",
    accent: "#cfc5b0",
    diameter: "1,469 km",
    mass: "1.81 × 10²¹ kg",
    gravity: "0.223 m/s²",
    temp: "−163 °C to −143 °C",
    orbitPeriod: "79.32 days",
    rotation: "Tidally locked",
    distanceLabel: "3,560,800 km from Saturn",
    atmosphere: "None (vacuum)",
    note: "Famous 'yin-yang' world with a coal-black leading hemisphere and bright snowy trailing face, circled by a 20 km-high equatorial ridge.",
  },
  Miranda: {
    parent: "Uranus",
    type: "Moon of Uranus",
    accent: "#cddce2",
    diameter: "472 km",
    mass: "6.59 × 10¹⁹ kg",
    gravity: "0.079 m/s²",
    temp: "−213 °C (mean surface)",
    orbitPeriod: "1.41 days",
    rotation: "Tidally locked",
    distanceLabel: "129,900 km from Uranus",
    atmosphere: "None (vacuum)",
    note: "Frankenstein-like patchwork moon featuring Verona Rupes, the tallest known cliff in the Solar System (~20 km drop).",
  },
  Ariel: {
    parent: "Uranus",
    type: "Moon of Uranus",
    accent: "#dce8ec",
    diameter: "1,158 km",
    mass: "1.25 × 10²¹ kg",
    gravity: "0.269 m/s²",
    temp: "−213 °C (mean surface)",
    orbitPeriod: "2.52 days",
    rotation: "Tidally locked",
    distanceLabel: "190,900 km from Uranus",
    atmosphere: "None (vacuum)",
    note: "Brightest and youngest-looking moon of Uranus, scarred by deep rift canyons resurfaced by icy cryovolcanism.",
  },
  Titania: {
    parent: "Uranus",
    type: "Moon of Uranus",
    accent: "#cfc9c2",
    diameter: "1,578 km",
    mass: "3.40 × 10²¹ kg",
    gravity: "0.379 m/s²",
    temp: "−203 °C (mean surface)",
    orbitPeriod: "8.71 days",
    rotation: "Tidally locked",
    distanceLabel: "436,300 km from Uranus",
    atmosphere: "Trace CO₂ (seasonal)",
    note: "Largest moon of Uranus, discovered by William Herschel in 1787 and slashed by Messina Chasmata, a 1,500 km fault canyon.",
  },
  Oberon: {
    parent: "Uranus",
    type: "Moon of Uranus",
    accent: "#b8b0a8",
    diameter: "1,523 km",
    mass: "3.08 × 10²¹ kg",
    gravity: "0.346 m/s²",
    temp: "−198 °C (mean surface)",
    orbitPeriod: "13.46 days",
    rotation: "Tidally locked",
    distanceLabel: "583,500 km from Uranus",
    atmosphere: "None (vacuum)",
    note: "Outermost major Uranian moon with dark crater floors and an 11 km mountain peak glimpsed on Voyager 2's 1986 flyby limb.",
  },
  Triton: {
    parent: "Neptune",
    type: "Moon of Neptune",
    accent: "#ebd7d1",
    diameter: "2,707 km",
    mass: "2.14 × 10²² kg",
    gravity: "0.779 m/s² (0.079 g)",
    temp: "−235 °C (mean surface)",
    orbitPeriod: "5.88 days (retrograde)",
    rotation: "Tidally locked",
    distanceLabel: "354,800 km from Neptune",
    atmosphere: "Ultra-thin N₂ + CH₄ (14 μbar)",
    note: "Largest moon of Neptune — a captured Kuiper Belt world orbiting backward with active nitrogen-ice geysers erupting 8 km high.",
  },
  // --- Humanity in Space: 15 Iconic Spacecraft & Explorers ---
  ISS: {
    isSpacecraft: true,
    parent: "Earth",
    type: "Modular Space Station",
    accent: "#72e8ff",
    agency: "NASA · Roscosmos · ESA · JAXA · CSA",
    launched: "20 Nov 1998",
    status: "Active (crewed continuously since 2000)",
    mass: "450,000 kg (109 m span)",
    power: "~240 kW (8 solar array wings)",
    speedOrAlt: "408 km alt · 27,600 km/h",
    orbitLocation: "Low Earth Orbit · 51.6° incl · 92.7 min period",
    instruments: "Microgravity labs, Cupola observatory, Canadarm2, AMS-02",
    note: "Humanity's largest structure in space — circling Earth 16 times daily and hosting over 280 astronauts from 23 countries.",
  },
  Tiangong: {
    isSpacecraft: true,
    parent: "Earth",
    type: "Modular Space Station",
    accent: "#86dfff",
    agency: "CMSA (China)",
    launched: "29 Apr 2021",
    status: "Active (permanently crewed)",
    mass: "~100,000 kg (3 T-shaped modules)",
    power: "~27–36 kW (flexible solar wings)",
    speedOrAlt: "390 km alt · 27,650 km/h",
    orbitLocation: "Low Earth Orbit · 41.5° incl · 92.4 min period",
    instruments: "Tianhe, Wentian & Mengtian science racks, robotic arms",
    note: "Sleek third-generation orbital laboratory enabling long-duration microgravity biology, physics, and Earth observation.",
  },
  Hubble: {
    isSpacecraft: true,
    parent: "Earth",
    type: "Space Telescope (UV / Optical)",
    accent: "#b8dcff",
    agency: "NASA · ESA",
    launched: "24 Apr 1990",
    status: "Active (>36 years in orbit)",
    mass: "11,110 kg (2.4 m mirror)",
    power: "2.1 kW (twin solar arrays)",
    speedOrAlt: "535 km alt · 27,300 km/h",
    orbitLocation: "Low Earth Orbit · 28.5° incl · 95.4 min period",
    instruments: "WFC3, ACS, COS, STIS, Fine Guidance Sensors",
    note: "Transformed modern astronomy — measuring the universe's expansion rate and capturing Deep Field views of billions of galaxies.",
  },
  JWST: {
    isSpacecraft: true,
    parent: "Earth",
    type: "Infrared Space Telescope",
    accent: "#ffd97d",
    agency: "NASA · ESA · CSA",
    launched: "25 Dec 2021",
    status: "Active (science operations)",
    mass: "6,161 kg (6.5 m gold mirror)",
    power: "2.0 kW (solar panel, sun-facing side)",
    speedOrAlt: "1.5M km behind Earth · L2 halo orbit",
    orbitLocation: "Sun–Earth L2 Lagrange Point (anti-sunward)",
    instruments: "NIRCam, NIRSpec, MIRI, FGS/NIRISS",
    note: "Protected by a five-layer tennis-court sunshield, peering back >13.5 billion years to image the earliest stars and exoplanet atmospheres.",
  },
  "Apollo 11": {
    isSpacecraft: true,
    parent: "Moon",
    type: "Lunar Lander Descent Stage",
    accent: "#f2d28b",
    agency: "NASA",
    launched: "16 Jul 1969",
    status: "Historic monument (Tranquility Base)",
    mass: "2,134 kg dry descent stage",
    power: "Silver-zinc batteries (depleted)",
    speedOrAlt: "0.67° N, 23.47° E (surface)",
    orbitLocation: "Sea of Tranquility, Earth's Moon",
    instruments: "Lunar Ranging Retroreflector (still active!), seismometer",
    note: "Site of humanity's first steps on another world (20 July 1969). Its laser retroreflector still measures the Earth–Moon distance to millimetres.",
  },
  Perseverance: {
    isSpacecraft: true,
    parent: "Mars",
    type: "Surface Rover",
    accent: "#f0a978",
    agency: "NASA / JPL",
    launched: "30 Jul 2020",
    status: "Active (Jezero Crater delta)",
    mass: "1,025 kg (car-sized)",
    power: "MMRTG plutonium battery (~110 W)",
    speedOrAlt: "18.38° N, 77.58° E (surface)",
    orbitLocation: "Jezero Crater, Mars (ancient river delta)",
    instruments: "SuperCam, Mastcam-Z, PIXL, SHERLOC, MOXIE, sample tubes",
    note: "Sealing rock cores from an ancient lakebed for future return to Earth; carried Ingenuity, the first powered aircraft on another planet.",
  },
  Curiosity: {
    isSpacecraft: true,
    parent: "Mars",
    type: "Surface Rover",
    accent: "#e5996e",
    agency: "NASA / JPL",
    launched: "26 Nov 2011",
    status: "Active (>14 years on Mars)",
    mass: "899 kg (6-wheel nuclear lab)",
    power: "MMRTG plutonium battery (~110 W)",
    speedOrAlt: "4.59° S, 137.44° E (surface)",
    orbitLocation: "Gale Crater / Mount Sharp, Mars",
    instruments: "ChemCam, Mastcam, SAM chemistry lab, CheMin, RAD",
    note: "Confirmed Mars once held habitable freshwater lakes and organic molecules; still climbing Mount Sharp reading ancient stone layers.",
  },
  "Parker Solar Probe": {
    isSpacecraft: true,
    parent: "",
    type: "Heliocentric Solar Probe",
    accent: "#ffae5c",
    agency: "NASA / APL",
    launched: "12 Aug 2018",
    status: "Active (perihelion passes)",
    mass: "685 kg (with 11.4 cm carbon shield)",
    power: "Retractable water-cooled solar arrays",
    speedOrAlt: "Up to 692,000 km/h (fastest craft ever)",
    orbitLocation: "Inner heliocentric orbit (~6.1M km perihelion)",
    instruments: "FIELDS, WISPR corona imager, SWEAP, IS☉IS",
    note: "Literally touches the Sun's outer corona — the fastest human-made object in history, surviving 1,400 °C behind its white ceramic-carbon shield.",
  },
  "OSIRIS-APEX": {
    isSpacecraft: true,
    parent: "",
    type: "Asteroid Rendezvous Probe",
    accent: "#9be2ff",
    agency: "NASA / Univ. of Arizona",
    launched: "8 Sep 2016",
    status: "Active (en route to Apophis)",
    mass: "2,110 kg at launch",
    power: "Twin solar arrays (~1.2–3.0 kW)",
    speedOrAlt: "Inner-system elliptical cruise",
    orbitLocation: "Heliocentric transfer to asteroid 99942 Apophis",
    instruments: "OCAMS, OTES, OVIRS, OLA laser altimeter",
    note: "Previously OSIRIS-REx (returned Bennu dust to Earth in 2023); renamed to study asteroid Apophis during its historic 2029 Earth flyby.",
  },
  Juno: {
    isSpacecraft: true,
    parent: "Jupiter",
    type: "Polar Planetary Orbiter",
    accent: "#ecc49a",
    agency: "NASA / JPL",
    launched: "5 Aug 2011",
    status: "Active (extended mission)",
    mass: "3,625 kg (20 m pinwheel span)",
    power: "~435 W (3 huge 9 m solar blades at 5.2 AU)",
    speedOrAlt: "4,200 km cloud-top skims · polar orbit",
    orbitLocation: "Jupiter Polar Orbit (90° incl · 33 d perijove)",
    instruments: "JunoCam, MWR microwave radiometer, JIRAM, gravity/mag",
    note: "First solar-powered spacecraft at Jupiter — mapping intense polar cyclones, lightning, auroras, and a fuzzy, dilute planetary core.",
  },
  "Europa Clipper": {
    isSpacecraft: true,
    parent: "",
    type: "Ocean-World Reconnaissance Probe",
    accent: "#bfe9ff",
    agency: "NASA / JPL",
    launched: "14 Oct 2024",
    status: "Active (deep-space cruise to Jupiter)",
    mass: "6,065 kg (30.5 m wingspan)",
    power: "~700 W at Jupiter (largest NASA solar wings)",
    speedOrAlt: "Cruise trajectory (arrives Apr 2030)",
    orbitLocation: "Heliocentric transfer orbit (Mars–Earth gravity assists)",
    instruments: "REASON ice radar, EIS cameras, MISE, Europa-UVS, SUDA",
    note: "Will perform nearly 50 close flybys of Jupiter's icy moon Europa to measure its ice shell and search its subsurface ocean for habitability.",
  },
  Huygens: {
    isSpacecraft: true,
    parent: "Titan",
    type: "Atmospheric Descent Lander",
    accent: "#e8b96a",
    agency: "ESA · NASA (Cassini carrier)",
    launched: "15 Oct 1997 (landed 14 Jan 2005)",
    status: "Historic lander (Adiri region)",
    mass: "318 kg (1.3 m heat-shielded saucer)",
    power: "Li-SO₂ batteries (lasted 72 min post-landing)",
    speedOrAlt: "10.2° S, 167.6° E (surface)",
    orbitLocation: "Adiri / Xanadu plain, Titan (Saturn)",
    instruments: "DISR cameras, GCMS, ACP, HASI weather & acoustics",
    note: "Farthest landing in human history (1.2 billion km from Earth) — photographed pebble-strewn methane riverbeds beneath Titan's amber sky.",
  },
  "New Horizons": {
    isSpacecraft: true,
    parent: "",
    type: "Kuiper Belt Flyby Probe",
    accent: "#a8d8ff",
    agency: "NASA / APL",
    launched: "19 Jan 2006",
    status: "Active (Kuiper Belt cruise)",
    mass: "478 kg (grand-piano chassis)",
    power: "~180 W (RTG plutonium generator)",
    speedOrAlt: "~13.5 km/s outward (~66 AU)",
    orbitLocation: "Deep Kuiper Belt (past Pluto & Arrokoth)",
    instruments: "LORRI, Ralph, Alice, SWAP, PEPSSI, SDC dust counter",
    note: "Revealed Pluto's nitrogen-ice heart (Sputnik Planitia) in 2015 and the snowman-shaped relic Arrokoth in 2019; still exploring deep space.",
  },
  "Voyager 1": {
    isSpacecraft: true,
    parent: "",
    type: "Interstellar Space Probe",
    accent: "#70f0ff",
    agency: "NASA / JPL",
    launched: "5 Sep 1977",
    status: "Active (interstellar space since 2012)",
    mass: "722 kg (3.7 m dish + Golden Record)",
    power: "~225 W remaining (3 RTGs)",
    speedOrAlt: "~17.0 km/s · ~172 AU from Sun",
    orbitLocation: "Interstellar space (+35° north of ecliptic)",
    instruments: "Magnetometer, plasma wave, cosmic-ray, Golden Record",
    note: "Farthest human-made object from Earth — over 25.7 billion km away (~23.8 light-hours one-way radio delay) and still transmitting data.",
  },
  "Voyager 2": {
    isSpacecraft: true,
    parent: "",
    type: "Interstellar Space Probe",
    accent: "#60d8ff",
    agency: "NASA / JPL",
    launched: "20 Aug 1977",
    status: "Active (interstellar space since 2018)",
    mass: "722 kg (3.7 m dish + Golden Record)",
    power: "~225 W remaining (3 RTGs)",
    speedOrAlt: "~15.3 km/s · ~144 AU from Sun",
    orbitLocation: "Interstellar space (−48° south of ecliptic)",
    instruments: "Magnetometer, plasma, cosmic-ray, Golden Record",
    note: "Only spacecraft ever to visit all four giant planets — Jupiter, Saturn, Uranus, and Neptune — now diving south through interstellar space.",
  },
};

const PLANET_MOONS_LIST = {
  Earth: ["Moon"],
  Mars: ["Phobos", "Deimos"],
  Jupiter: ["Io", "Europa", "Ganymede", "Callisto"],
  Saturn: ["Enceladus", "Rhea", "Titan", "Hyperion", "Iapetus"],
  Uranus: ["Miranda", "Ariel", "Titania", "Oberon"],
  Neptune: ["Triton"],
};

const HOST_SPACECRAFT_LIST = {
  Earth: ["ISS", "Tiangong", "Hubble", "JWST"],
  Moon: ["Apollo 11"],
  Mars: ["Perseverance", "Curiosity"],
  Jupiter: ["Juno"],
  Titan: ["Huygens"],
};

const SPACECRAFT_SPECS = [
  // Earth-orbiting stations & telescopes
  { name: "ISS", kind: "iss", mode: "orbit", parent: "Earth", dist: 0.101, incDeg: 51.6, phaseDeg: 25, periodDays: 0.0644, orbitColor: 0x72e8ff, scale: 0.011, focusScale: 24, labelColor: "#72e8ff" },
  { name: "Tiangong", kind: "tiangong", mode: "orbit", parent: "Earth", dist: 0.098, incDeg: 41.5, phaseDeg: 195, periodDays: 0.0642, orbitColor: 0x86dfff, scale: 0.010, focusScale: 25, labelColor: "#86dfff" },
  { name: "Hubble", kind: "hubble", mode: "orbit", parent: "Earth", dist: 0.107, incDeg: 28.5, phaseDeg: 112, periodDays: 0.0663, orbitColor: 0xb8dcff, scale: 0.010, focusScale: 26, labelColor: "#b8dcff" },
  // Sun–Earth L2 (dynamically anti-sunward behind Earth)
  { name: "JWST", kind: "jwst", mode: "l2", parent: "Earth", l2Dist: 0.215, scale: 0.014, focusScale: 20, labelColor: "#ffd97d" },
  // Surface landers & rovers (pinned to real lat/lon on rotating host bodies)
  { name: "Apollo 11", kind: "lander", mode: "surface", parent: "Moon", latDeg: 0.67, lonDeg: 23.47, hostRadius: 0.024, scale: 0.0046, focusScale: 48, labelColor: "#f2d28b" },
  { name: "Perseverance", kind: "rover", mode: "surface", parent: "Mars", latDeg: 18.38, lonDeg: 77.58, hostRadius: 0.06, scale: 0.0075, focusScale: 32, labelColor: "#f0a978" },
  { name: "Curiosity", kind: "rover", mode: "surface", parent: "Mars", latDeg: -4.59, lonDeg: 137.44, hostRadius: 0.06, scale: 0.0072, focusScale: 32, labelColor: "#e5996e" },
  { name: "Huygens", kind: "huygens", mode: "surface", parent: "Titan", latDeg: -10.2, lonDeg: 167.6, hostRadius: 0.023, scale: 0.0048, focusScale: 46, labelColor: "#e8b96a" },
  // Jupiter polar orbiter
  { name: "Juno", kind: "juno", mode: "orbit", parent: "Jupiter", dist: 0.205, incDeg: 90.0, phaseDeg: 40, periodDays: 33.0, orbitColor: 0xecc49a, scale: 0.019, focusScale: 14, labelColor: "#ecc49a" },
  // Heliocentric inner & transfer probes
  {
    name: "Parker Solar Probe", kind: "parker", mode: "heliocentric",
    orbitColor: 0xffae5c, scale: 0.028, focusScale: 10.5, labelColor: "#ffae5c",
    a: 0.39, da: 0, e: 0.87, de: 0, I: 3.4, dI: 0, Omega: 112.0, dOmega: 0, wbar: 184.0, dwbar: 0,
    L: 240.0, dL: (36525.0 / (Math.pow(0.39, 1.5) * 365.25)) * 360,
  },
  {
    name: "OSIRIS-APEX", kind: "osiris", mode: "heliocentric",
    orbitColor: 0x9be2ff, scale: 0.028, focusScale: 10.5, labelColor: "#9be2ff",
    a: 1.06, da: 0, e: 0.16, de: 0, I: 5.8, dI: 0, Omega: 38.0, dOmega: 0, wbar: 155.0, dwbar: 0,
    L: 215.0, dL: (36525.0 / (Math.pow(1.06, 1.5) * 365.25)) * 360,
  },
  {
    name: "Europa Clipper", kind: "clipper", mode: "heliocentric",
    orbitColor: 0xbfe9ff, scale: 0.036, focusScale: 8.5, labelColor: "#bfe9ff",
    a: 3.10, da: 0, e: 0.67, de: 0, I: 1.9, dI: 0, Omega: 22.0, dOmega: 0, wbar: 46.0, dwbar: 0,
    L: 162.0, dL: (36525.0 / (Math.pow(3.10, 1.5) * 365.25)) * 360,
  },
  // Deep Kuiper Belt & Interstellar probes (real 2026–2027 directions & AU distances)
  { name: "New Horizons", kind: "newhorizons", mode: "interstellar", rAU2026: 66.0, speedAUPerYr: 2.85, eclLonDeg: 300.5, eclLatDeg: 2.1, orbitColor: 0xa8d8ff, scale: 0.038, focusScale: 7.5, labelColor: "#a8d8ff" },
  { name: "Voyager 1", kind: "voyager", mode: "interstellar", rAU2026: 172.0, speedAUPerYr: 3.58, eclLonDeg: 256.8, eclLatDeg: 35.1, orbitColor: 0x70f0ff, scale: 0.046, focusScale: 6.8, labelColor: "#70f0ff" },
  { name: "Voyager 2", kind: "voyager", mode: "interstellar", rAU2026: 144.0, speedAUPerYr: 3.22, eclLonDeg: 314.2, eclLatDeg: -48.0, orbitColor: 0x60d8ff, scale: 0.046, focusScale: 6.8, labelColor: "#60d8ff" },
];

function createSpacecraftModel(kind) {
  const g = new THREE.Group();
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xe6b64c, metalness: 0.85, roughness: 0.25, emissive: 0x5c3d08, emissiveIntensity: 0.25 });
  const silverMat = new THREE.MeshStandardMaterial({ color: 0xd8e0ea, metalness: 0.78, roughness: 0.28, emissive: 0x2a3444, emissiveIntensity: 0.22 });
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f7fc, metalness: 0.18, roughness: 0.42, emissive: 0x3b4658, emissiveIntensity: 0.22 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x262c38, metalness: 0.45, roughness: 0.55 });
  const solarBlueMat = new THREE.MeshStandardMaterial({ color: 0x2458a8, metalness: 0.6, roughness: 0.22, emissive: 0x0c2860, emissiveIntensity: 0.35, side: THREE.DoubleSide });
  const solarGoldMat = new THREE.MeshStandardMaterial({ color: 0xb87a2e, metalness: 0.65, roughness: 0.28, emissive: 0x422408, emissiveIntensity: 0.25, side: THREE.DoubleSide });
  const shieldMat = new THREE.MeshStandardMaterial({ color: 0xc2b8d8, metalness: 0.72, roughness: 0.28, emissive: 0x282238, emissiveIntensity: 0.22, side: THREE.DoubleSide });
  const beaconMat = new THREE.MeshBasicMaterial({ color: 0x6ef0ff });

  if (kind === "iss") {
    const truss = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.08, 0.08), silverMat);
    const habMain = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.15, 14), whiteMat);
    habMain.rotation.x = Math.PI * 0.5;
    const habCross = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.72, 12), silverMat);
    habCross.rotation.z = Math.PI * 0.5;
    g.add(truss, habMain, habCross);
    [-0.92, -0.66, 0.66, 0.92].forEach((x) => {
      const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.015, 0.68), solarGoldMat);
      p1.position.set(x, 0, 0.44);
      const p2 = p1.clone();
      p2.position.set(x, 0, -0.44);
      g.add(p1, p2);
    });
    const rad1 = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.012, 0.42), whiteMat);
    rad1.position.set(-0.34, 0.05, -0.28);
    const rad2 = rad1.clone();
    rad2.position.set(0.34, 0.05, -0.28);
    g.add(rad1, rad2);
  } else if (kind === "tiangong") {
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 1.35, 14), whiteMat);
    core.rotation.x = Math.PI * 0.5;
    const labs = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 1.25, 14), silverMat);
    labs.rotation.z = Math.PI * 0.5;
    labs.position.z = -0.32;
    g.add(core, labs);
    [-0.86, 0.86].forEach((x) => {
      const w1 = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.015, 0.22), solarBlueMat);
      w1.position.set(x, 0, -0.32);
      g.add(w1);
    });
    [-0.36, 0.36].forEach((x) => {
      const w2 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.015, 0.16), solarBlueMat);
      w2.position.set(x, 0, 0.42);
      g.add(w2);
    });
  } else if (kind === "hubble") {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.27, 1.28, 18), silverMat);
    tube.rotation.x = Math.PI * 0.5;
    const door = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.03, 0.36), silverMat);
    door.position.set(0, 0.24, 0.68);
    door.rotation.x = -0.7;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.02, 0.30), solarBlueMat);
    wingL.position.set(-0.74, 0, 0.04);
    const wingR = wingL.clone();
    wingR.position.x = 0.74;
    g.add(tube, door, wingL, wingR);
  } else if (kind === "jwst") {
    // 5-layer diamond sunshield stacked along Y
    const kiteShape = new THREE.Shape();
    kiteShape.moveTo(0, 1.15);
    kiteShape.lineTo(0.76, 0.08);
    kiteShape.lineTo(0, -1.15);
    kiteShape.lineTo(-0.76, 0.08);
    kiteShape.closePath();
    const kiteGeo = new THREE.ShapeGeometry(kiteShape);
    for (let i = 0; i < 5; i++) {
      const layer = new THREE.Mesh(kiteGeo, i === 0 ? whiteMat : shieldMat);
      layer.rotation.x = Math.PI * 0.5;
      layer.position.y = -0.22 + i * 0.045;
      layer.scale.setScalar(1 - i * 0.025);
      g.add(layer);
    }
    // Golden hexagonal honeycomb mirror (7 clusters)
    const hexGeo = new THREE.CylinderGeometry(0.145, 0.145, 0.04, 6);
    hexGeo.rotateX(Math.PI * 0.5);
    const coords = [[0, 0], [0.26, 0], [-0.26, 0], [0.13, 0.225], [-0.13, 0.225], [0.13, -0.225], [-0.13, -0.225]];
    coords.forEach(([hx, hy]) => {
      const seg = new THREE.Mesh(hexGeo, goldMat);
      seg.position.set(hx, 0.42 + hy, -0.05);
      g.add(seg);
    });
    const secMirror = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.03, 12), darkMat);
    secMirror.rotation.x = Math.PI * 0.5;
    secMirror.position.set(0, 0.42, 0.55);
    const boomTop = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.68, 6), darkMat);
    boomTop.position.set(0, 0.62, 0.25);
    boomTop.rotation.x = 1.25;
    g.add(secMirror, boomTop);
  } else if (kind === "lander") {
    const body = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.50, 0.42, 8), goldMat);
    body.position.y = 0.42;
    g.add(body);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI * 0.25;
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.62, 6), silverMat);
      leg.position.set(Math.cos(a) * 0.56, 0.24, Math.sin(a) * 0.56);
      leg.rotation.z = -Math.cos(a) * 0.65;
      leg.rotation.x = Math.sin(a) * 0.65;
      const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 0.04, 10), goldMat);
      pad.position.set(Math.cos(a) * 0.78, 0.02, Math.sin(a) * 0.78);
      g.add(leg, pad);
    }
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), beaconMat);
    beacon.position.y = 0.86;
    g.add(beacon);
  } else if (kind === "rover") {
    const chassis = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.30, 0.92), whiteMat);
    chassis.position.y = 0.34;
    const rtg = new THREE.Mesh(new THREE.CylinderGeometry(0.10, 0.12, 0.38, 8), darkMat);
    rtg.position.set(0, 0.42, -0.58);
    rtg.rotation.x = -0.55;
    const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 0.56, 8), silverMat);
    mast.position.set(0.16, 0.70, 0.28);
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.16), whiteMat);
    head.position.set(0.16, 0.98, 0.30);
    g.add(chassis, rtg, mast, head);
    [-0.42, 0.42].forEach((wx) => {
      [-0.42, 0.0, 0.42].forEach((wz) => {
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 12), darkMat);
        wheel.rotation.z = Math.PI * 0.5;
        wheel.position.set(wx, 0.14, wz);
        g.add(wheel);
      });
    });
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), beaconMat);
    beacon.position.set(0.16, 1.18, 0.30);
    g.add(beacon);
  } else if (kind === "parker") {
    const shield = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.58, 0.10, 6), whiteMat);
    shield.rotation.x = Math.PI * 0.5;
    shield.position.z = 0.38;
    const backing = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.52, 0.08, 6), darkMat);
    backing.rotation.x = Math.PI * 0.5;
    backing.position.z = 0.30;
    const bus = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.62, 6), goldMat);
    bus.rotation.x = Math.PI * 0.5;
    bus.position.z = -0.05;
    const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.92, 6), silverMat);
    boom.rotation.x = Math.PI * 0.5;
    boom.position.z = -0.78;
    const p1 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.02, 0.18), solarBlueMat);
    p1.position.set(-0.36, 0, -0.04);
    const p2 = p1.clone();
    p2.position.x = 0.36;
    g.add(shield, backing, bus, boom, p1, p2);
  } else if (kind === "osiris") {
    const bus = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.50, 0.50), goldMat);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), whiteMat);
    dish.rotation.x = Math.PI * 0.5;
    dish.position.z = 0.14;
    const wL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.02, 0.40), solarBlueMat);
    wL.position.x = -0.74;
    const wR = wL.clone();
    wR.position.x = 0.74;
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.72, 6), silverMat);
    arm.position.set(0, -0.52, -0.05);
    g.add(bus, dish, wL, wR, arm);
  } else if (kind === "juno") {
    const vault = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.24, 6), goldMat);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.28, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.4), whiteMat);
    dish.position.y = 0.04;
    g.add(vault, dish);
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * Math.PI * 2;
      const blade = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.02, 1.38), solarBlueMat);
      blade.position.set(Math.sin(a) * 0.96, 0, Math.cos(a) * 0.96);
      blade.rotation.y = a;
      g.add(blade);
    }
  } else if (kind === "clipper") {
    const bus = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.26, 0.72, 10), goldMat);
    bus.rotation.x = Math.PI * 0.5;
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.34, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), whiteMat);
    dish.rotation.x = -Math.PI * 0.5;
    dish.position.z = 0.22;
    const wingL = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.02, 0.38), solarBlueMat);
    wingL.position.x = -0.96;
    const wingR = wingL.clone();
    wingR.position.x = 0.96;
    g.add(bus, dish, wingL, wingR);
  } else if (kind === "huygens") {
    const saucer = new THREE.Mesh(new THREE.ConeGeometry(0.56, 0.34, 18), goldMat);
    saucer.position.y = 0.20;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.52, 0.05, 8, 22), silverMat);
    rim.rotation.x = Math.PI * 0.5;
    rim.position.y = 0.05;
    const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.38, 6), whiteMat);
    ant.position.y = 0.52;
    const beacon = new THREE.Mesh(new THREE.SphereGeometry(0.09, 10, 8), beaconMat);
    beacon.position.y = 0.74;
    g.add(saucer, rim, ant, beacon);
  } else if (kind === "newhorizons") {
    const bus = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.38, 0.34, 3), goldMat);
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.52, 20, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), whiteMat);
    dish.position.set(0, 0.02, 0.05);
    dish.rotation.x = Math.PI * 0.5;
    const rtg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, 0.65, 10), darkMat);
    rtg.rotation.z = Math.PI * 0.5;
    rtg.position.set(0.58, -0.04, 0);
    g.add(bus, dish, rtg);
  } else {
    // Voyager 1 & 2: iconic 3.7m parabolic dish + decagonal bus + 3 long booms
    const dish = new THREE.Mesh(new THREE.SphereGeometry(0.62, 24, 12, 0, Math.PI * 2, 0, Math.PI * 0.42), whiteMat);
    dish.rotation.x = Math.PI * 0.5;
    dish.position.z = -0.04;
    const bus = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.22, 10), darkMat);
    bus.rotation.x = Math.PI * 0.5;
    bus.position.z = -0.18;
    const record = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.02, 14), goldMat);
    record.rotation.z = Math.PI * 0.5;
    record.position.set(0.24, 0, -0.18);
    const magBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.85, 6), silverMat);
    magBoom.rotation.z = Math.PI * 0.5;
    magBoom.position.set(-1.05, 0, -0.18);
    const rtgBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.065, 0.72, 8), darkMat);
    rtgBoom.rotation.z = -Math.PI * 0.45;
    rtgBoom.position.set(0.48, -0.18, -0.18);
    const sciBoom = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.85, 6), goldMat);
    sciBoom.rotation.z = -Math.PI * 0.15;
    sciBoom.position.set(0.26, 0.48, -0.18);
    g.add(dish, bus, record, magBoom, rtgBoom, sciBoom);
  }
  return g;
}

function latLonToSphereNormal(latDeg, lonDeg) {
  const phi = (lonDeg + 180) * DEG;
  const theta = (90 - latDeg) * DEG;
  return new THREE.Vector3(
    -Math.cos(phi) * Math.sin(theta),
    Math.cos(theta),
    Math.sin(phi) * Math.sin(theta)
  );
}

function getMoonParent(name) {
  return (name && BODY_VITALS[name] && BODY_VITALS[name].parent) || "";
}

const FOCUS_SCALES = {
  Sun: 2.0,
  Mercury: 4.5,
  Venus: 3.6,
  Earth: 3.3,
  Mars: 4.0,
  Jupiter: 2.25,
  Saturn: 2.05,
  Uranus: 2.95,
  Neptune: 3.05,
};

const COMET_ELEMENTS = [
  {
    name: "1P/Halley",
    ionColor: "#6be8ff",
    dustColor: "#ffdca0",
    // Real retrograde highly eccentric orbit (perihelion 1986-02-09 JD 2446470.5, period ~75.32 yr)
    a: 17.83414429, da: 0,
    e: 0.96714291, de: 0,
    I: 162.26269, dI: 0,
    Omega: 58.42008, dOmega: 0,
    wbar: 58.42008 + 111.33249, dwbar: 0,
    L: (58.42008 + 111.33249) + ((2451545.0 - 2446470.5) / (75.32 * 365.25)) * 360,
    dL: (36525.0 / (75.32 * 365.25)) * 360,
  },
  {
    name: "C/2026 A1",
    ionColor: "#5ef2ff",
    dustColor: "#ffd28a",
    // Inner-system visitor passing near perihelion in early Jan 2027 so a vivid tail is visible live now!
    a: 2.85, da: 0,
    e: 0.72, de: 0,
    I: 26.5, dI: 0,
    Omega: 142.0, dOmega: 0,
    wbar: 268.0, dwbar: 0,
    // Perihelion anchored at 2027-01-12T00:00:00Z (period = a^1.5 yr)
    L: 268.0 + ((2451545.0 - (Date.parse("2027-01-12T00:00:00Z") / 86400000 + 2440587.5)) / (Math.pow(2.85, 1.5) * 365.25)) * 360,
    dL: (36525.0 / (Math.pow(2.85, 1.5) * 365.25)) * 360,
  },
];

function createCometTailTexture(hexColor) {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 256;
  const ctx = c.getContext("2d");
  const g = ctx.createLinearGradient(0, 256, 0, 0);
  g.addColorStop(0.0, hexColor);
  g.addColorStop(0.28, `${hexColor}aa`);
  g.addColorStop(0.7, `${hexColor}28`);
  g.addColorStop(1.0, "rgba(0,0,0,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 256);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

let activeSolarPickables = [];
let activeMoonPickables = [];
let activeCraftPickables = [];
let activeSolarGroup = null;

function syncInfoReopenChip() {
  if (!infoReopenChip) return;
  const shouldShow = state.sceneId === "space" && Boolean(state.focusTarget) && state.infoCollapsed;
  infoReopenChip.classList.toggle("visible", shouldShow);
  infoReopenChip.classList.toggle("hud-collapsed", hud.classList.contains("hidden"));
}

function updateInfoPane() {
  if (!infoPane) return;
  const name = state.focusTarget;
  const data = name ? BODY_VITALS[name] : null;
  const showPane = Boolean(data) && state.sceneId === "space" && !state.infoCollapsed;
  infoPane.classList.toggle("hidden", !showPane);
  infoPane.classList.toggle("hud-collapsed", hud.classList.contains("hidden"));
  syncInfoReopenChip();
  if (!data) return;

  infoPane.style.setProperty("--info-accent", data.accent || "#f2dfc0");
  if (infoTitle) infoTitle.textContent = name;
  if (infoSubtitle) infoSubtitle.textContent = data.type;
  if (infoNote) infoNote.textContent = data.note;

  if (infoGrid) {
    const cells = data.isSpacecraft
      ? [
          ["Agency", data.agency, false],
          ["Launched", data.launched, false],
          ["Status", data.status, false],
          ["Mass", data.mass, false],
          ["Power", data.power, false],
          ["Alt / Speed", data.speedOrAlt, false],
          ["Orbit / Location", data.orbitLocation, true],
          ["Key Instruments", data.instruments, true],
        ]
      : [
          ["Diameter", data.diameter, false],
          ["Gravity", data.gravity, false],
          ["Mass", data.mass, false],
          ["Temperature", data.temp, false],
          ["Orbital Period", data.orbitPeriod, false],
          ["Rotation", data.rotation, false],
          ["Mean Distance", data.distanceLabel, true],
          ["Atmosphere", data.atmosphere, true],
        ];
    infoGrid.innerHTML = "";
    cells.forEach(([k, v, full]) => {
      const cell = document.createElement("div");
      cell.className = `stat-cell${full ? " full" : ""}`;
      const kEl = document.createElement("div");
      kEl.className = "stat-k";
      kEl.textContent = k;
      const vEl = document.createElement("div");
      vEl.className = "stat-v";
      vEl.textContent = v;
      cell.append(kEl, vEl);
      infoGrid.appendChild(cell);
    });
  }

  const parentPlanet = data.parent || "";
  const chipHost = parentPlanet || name;
  const moonsList = data.isSpacecraft ? [] : (PLANET_MOONS_LIST[chipHost] || []);
  const craftList = HOST_SPACECRAFT_LIST[chipHost] || [];
  if (infoMoonsWrap && infoMoonsChips) {
    if (moonsList.length > 0 || craftList.length > 0) {
      infoMoonsWrap.classList.remove("hidden");
      if (infoMoonsLabel) {
        if (data.isSpacecraft && parentPlanet) {
          infoMoonsLabel.textContent = `${parentPlanet} Spacecraft`;
        } else if (moonsList.length > 0 && craftList.length > 0) {
          infoMoonsLabel.textContent = "Moons & Spacecraft";
        } else if (craftList.length > 0) {
          infoMoonsLabel.textContent = `Spacecraft (${craftList.length})`;
        } else {
          infoMoonsLabel.textContent = parentPlanet ? `${parentPlanet} Moons` : `Notable Moons (${moonsList.length})`;
        }
      }
      infoMoonsChips.innerHTML = "";
      moonsList.forEach((mName) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = `moon-chip${mName === name ? " active" : ""}`;
        chip.textContent = mName;
        chip.addEventListener("click", () => setFocusTarget(mName));
        infoMoonsChips.appendChild(chip);
      });
      craftList.forEach((cName) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = `moon-chip${cName === name ? " active" : ""}`;
        chip.style.borderColor = "rgba(96, 224, 255, 0.36)";
        chip.textContent = cName;
        chip.addEventListener("click", () => setFocusTarget(cName));
        infoMoonsChips.appendChild(chip);
      });
    } else {
      infoMoonsWrap.classList.add("hidden");
    }
  }

  if (infoBackBtn) {
    if (parentPlanet) {
      infoBackBtn.classList.remove("hidden");
      infoBackBtn.textContent = `← Back to ${parentPlanet}`;
      infoBackBtn.dataset.parent = parentPlanet;
    } else {
      infoBackBtn.classList.add("hidden");
      infoBackBtn.dataset.parent = "";
    }
  }
}

const FULL_TOUR_STOPS = [
  { target: "", durationSec: 6.0, isMoon: false },
  { target: "Sun", durationSec: 7.5, isMoon: false },
  { target: "Mercury", durationSec: 7.5, isMoon: false },
  { target: "Venus", durationSec: 7.5, isMoon: false },
  { target: "Earth", durationSec: 8.5, isMoon: false },
  { target: "Moon", durationSec: 7.0, isMoon: true },
  { target: "Mars", durationSec: 7.5, isMoon: false },
  { target: "Phobos", durationSec: 6.5, isMoon: true },
  { target: "Deimos", durationSec: 6.5, isMoon: true },
  { target: "Jupiter", durationSec: 8.5, isMoon: false },
  { target: "Io", durationSec: 7.0, isMoon: true },
  { target: "Europa", durationSec: 7.0, isMoon: true },
  { target: "Ganymede", durationSec: 6.5, isMoon: true },
  { target: "Callisto", durationSec: 6.5, isMoon: true },
  { target: "Saturn", durationSec: 9.0, isMoon: false },
  { target: "Enceladus", durationSec: 7.0, isMoon: true },
  { target: "Rhea", durationSec: 6.5, isMoon: true },
  { target: "Titan", durationSec: 8.0, isMoon: true },
  { target: "Hyperion", durationSec: 7.5, isMoon: true },
  { target: "Iapetus", durationSec: 7.0, isMoon: true },
  { target: "Uranus", durationSec: 8.5, isMoon: false },
  { target: "Miranda", durationSec: 6.5, isMoon: true },
  { target: "Ariel", durationSec: 6.5, isMoon: true },
  { target: "Titania", durationSec: 6.5, isMoon: true },
  { target: "Oberon", durationSec: 6.5, isMoon: true },
  { target: "Neptune", durationSec: 8.5, isMoon: false },
  { target: "Triton", durationSec: 8.0, isMoon: true },
];

const SPACECRAFT_TOUR_STOPS = [
  { target: "", durationSec: 6.0, isMoon: false },
  { target: "ISS", durationSec: 8.0, isMoon: false },
  { target: "Tiangong", durationSec: 7.5, isMoon: false },
  { target: "Hubble", durationSec: 8.0, isMoon: false },
  { target: "JWST", durationSec: 8.5, isMoon: false },
  { target: "Apollo 11", durationSec: 8.5, isMoon: false },
  { target: "Perseverance", durationSec: 8.5, isMoon: false },
  { target: "Curiosity", durationSec: 8.0, isMoon: false },
  { target: "Parker Solar Probe", durationSec: 8.0, isMoon: false },
  { target: "OSIRIS-APEX", durationSec: 7.5, isMoon: false },
  { target: "Juno", durationSec: 8.0, isMoon: false },
  { target: "Europa Clipper", durationSec: 8.0, isMoon: false },
  { target: "Huygens", durationSec: 8.5, isMoon: false },
  { target: "New Horizons", durationSec: 8.0, isMoon: false },
  { target: "Voyager 1", durationSec: 8.5, isMoon: false },
  { target: "Voyager 2", durationSec: 8.5, isMoon: false },
];

const TOUR_AUDIO_SLUGS = {
  "": "overview",
  Sun: "sun",
  Mercury: "mercury",
  Venus: "venus",
  Earth: "earth",
  Moon: "moon",
  Mars: "mars",
  Phobos: "phobos",
  Deimos: "deimos",
  Jupiter: "jupiter",
  Io: "io",
  Europa: "europa",
  Ganymede: "ganymede",
  Callisto: "callisto",
  Saturn: "saturn",
  Enceladus: "enceladus",
  Rhea: "rhea",
  Titan: "titan",
  Hyperion: "hyperion",
  Iapetus: "iapetus",
  Uranus: "uranus",
  Miranda: "miranda",
  Ariel: "ariel",
  Titania: "titania",
  Oberon: "oberon",
  Neptune: "neptune",
  Triton: "triton",
  ISS: "sc_iss",
  Tiangong: "sc_tiangong",
  Hubble: "sc_hubble",
  JWST: "sc_jwst",
  "Apollo 11": "sc_apollo11",
  Perseverance: "sc_perseverance",
  Curiosity: "sc_curiosity",
  "Parker Solar Probe": "sc_parker",
  "OSIRIS-APEX": "sc_osiris_apex",
  Juno: "sc_juno",
  "Europa Clipper": "sc_europa_clipper",
  Huygens: "sc_huygens",
  "New Horizons": "sc_new_horizons",
  "Voyager 1": "sc_voyager1",
  "Voyager 2": "sc_voyager2",
};

const tourMusicAudio = new Audio("./audio/tour/soundtrack.mp3");
tourMusicAudio.loop = true;
tourMusicAudio.preload = "auto";
tourMusicAudio.volume = 0;

const tourVoiceAudio = new Audio();
tourVoiceAudio.preload = "auto";
tourVoiceAudio.volume = 0.8;

let musicCurrentGain = 0;
let voiceSpeaking = false;
let voicePlayTimer = null;
let voiceStartedForStop = false;
let currentStopDuration = 6.0;
let tourVoiceToken = 0;

tourVoiceAudio.addEventListener("ended", () => {
  voiceSpeaking = false;
});
tourVoiceAudio.addEventListener("error", () => {
  voiceSpeaking = false;
});
tourVoiceAudio.addEventListener("loadedmetadata", () => {
  if (!state.tourActive) return;
  const stops = getActiveTourStops();
  const curStop = stops[state.tourIndex];
  const baseDur = curStop ? curStop.durationSec : 6.0;
  if (Number.isFinite(tourVoiceAudio.duration) && tourVoiceAudio.duration > 0) {
    currentStopDuration = Math.max(baseDur, 0.55 + tourVoiceAudio.duration + 1.6);
  }
});

function clearVoiceTimer() {
  if (voicePlayTimer !== null) {
    clearTimeout(voicePlayTimer);
    voicePlayTimer = null;
  }
}

function stopTourVoice() {
  tourVoiceToken++;
  clearVoiceTimer();
  voiceSpeaking = false;
  voiceStartedForStop = false;
  try {
    tourVoiceAudio.pause();
    tourVoiceAudio.currentTime = 0;
  } catch {}
}

function scheduleTourVoice(targetName) {
  stopTourVoice();
  const slug = targetName === ""
    ? (state.tourMode === "spacecraft" ? "sc_overview" : "overview")
    : (Object.prototype.hasOwnProperty.call(TOUR_AUDIO_SLUGS, targetName) ? TOUR_AUDIO_SLUGS[targetName] : "");
  if (!slug || !state.tourVoiceEnabled || state.tourMuted || !state.tourActive) return;

  const token = tourVoiceToken;
  tourVoiceAudio.src = `./audio/tour/${slug}.mp3`;
  tourVoiceAudio.load();
  tourVoiceAudio.volume = state.tourVolume;

  voicePlayTimer = setTimeout(() => {
    voicePlayTimer = null;
    if (token !== tourVoiceToken || !state.tourActive || state.tourPaused || !state.tourVoiceEnabled || state.tourMuted) {
      return;
    }
    voiceStartedForStop = true;
    voiceSpeaking = true;
    tourVoiceAudio.volume = state.tourVolume;
    tourVoiceAudio.play().catch(() => {
      voiceSpeaking = false;
    });
  }, 550);
}

function ensureTourMusicPlaying() {
  if (!state.tourActive || state.tourPaused || !state.tourMusicEnabled || state.tourMuted) return;
  if (tourMusicAudio.paused) {
    tourMusicAudio.play().catch(() => {});
  }
}

function syncTourMuteUI() {
  if (infoTourMuteBtn) {
    infoTourMuteBtn.classList.toggle("muted", state.tourMuted);
    infoTourMuteBtn.textContent = state.tourMuted ? "🔇" : "🔊";
  }
  if (tourMusicCheck) tourMusicCheck.checked = state.tourMusicEnabled;
  if (tourVoiceCheck) tourVoiceCheck.checked = state.tourVoiceEnabled;
  if (tourVolSlider) tourVolSlider.value = String(state.tourVolume);
}

function getActiveTourStops() {
  if (state.tourMode === "spacecraft") {
    return SPACECRAFT_TOUR_STOPS;
  }
  return state.tourIncludeMoons
    ? FULL_TOUR_STOPS
    : FULL_TOUR_STOPS.filter((s) => !s.isMoon);
}

function syncTourUI() {
  if (tourModeSelect) tourModeSelect.value = state.tourMode;
  if (tourMoonsCheck) {
    const moonsRow = tourMoonsCheck.closest("label");
    if (moonsRow) moonsRow.style.opacity = state.tourMode === "spacecraft" ? "0.45" : "1";
    tourMoonsCheck.disabled = state.tourMode === "spacecraft";
  }
  const stops = getActiveTourStops();
  const safeIdx = Math.max(0, Math.min(stops.length - 1, state.tourIndex));
  const curStop = stops[safeIdx] || stops[0];
  const dur = state.tourActive ? currentStopDuration : (curStop ? curStop.durationSec : 6.0);
  const pct = state.tourActive && dur > 0
    ? Math.max(0, Math.min(100, (state.tourElapsed / dur) * 100))
    : 0;

  if (tourToggleBtn) {
    tourToggleBtn.classList.toggle("active", state.tourActive);
    tourToggleBtn.textContent = !state.tourActive
      ? "▶ Guided Tour"
      : (state.tourPaused ? "▶ Resume Tour" : "❚❚ Pause Tour");
  }
  if (tourStopBtn) tourStopBtn.style.display = state.tourActive ? "inline-block" : "none";
  if (tourProgressTrack) tourProgressTrack.style.display = state.tourActive ? "block" : "none";
  if (tourProgressFill) tourProgressFill.style.width = `${pct.toFixed(1)}%`;
  if (tourStatusText) {
    if (state.tourActive && curStop) {
      const lbl = curStop.target || "Full System";
      tourStatusText.textContent = `${safeIdx + 1} / ${stops.length} · ${lbl}`;
    } else {
      tourStatusText.textContent = `${stops.length} stops`;
    }
  }
  if (infoTourBar) infoTourBar.classList.toggle("hidden", !state.tourActive);
  if (infoTourCounter) infoTourCounter.textContent = `${safeIdx + 1} / ${stops.length}`;
  if (infoTourProgressFill) infoTourProgressFill.style.width = `${pct.toFixed(1)}%`;
  if (infoTourPauseBtn) infoTourPauseBtn.textContent = state.tourPaused ? "▶ Resume" : "❚❚ Pause";
  syncTourMuteUI();
}

function applyTourStop(index) {
  const stops = getActiveTourStops();
  if (!stops.length) return;
  const wrapped = ((index % stops.length) + stops.length) % stops.length;
  const stop = stops[wrapped];
  state.tourIndex = wrapped;
  state.tourElapsed = 0;
  currentStopDuration = stop.durationSec;
  setFocusTarget(stop.target, { fromTour: true });
  scheduleTourVoice(stop.target);
  ensureTourMusicPlaying();
  syncTourUI();
}

function startGuidedTour(startIdx = null) {
  if (state.sceneId !== "space") loadScene("space");
  const stops = getActiveTourStops();
  if (!stops.length) return;
  state.tourActive = true;
  state.tourPaused = false;
  let idx = startIdx;
  if (idx === null) {
    const match = stops.findIndex((s) => s.target === state.focusTarget);
    // If starting from Full System overview, dive straight into the Sun so feedback is immediate
    idx = state.focusTarget === "" ? Math.min(1, stops.length - 1) : (match >= 0 ? match : 1);
  }
  ensureTourMusicPlaying();
  applyTourStop(idx);
}

function toggleGuidedTour() {
  if (!state.tourActive) {
    startGuidedTour();
  } else {
    state.tourPaused = !state.tourPaused;
    if (state.tourPaused) {
      clearVoiceTimer();
      try { tourVoiceAudio.pause(); } catch {}
      try { tourMusicAudio.pause(); } catch {}
      voiceSpeaking = false;
    } else {
      ensureTourMusicPlaying();
      if (state.tourVoiceEnabled && !state.tourMuted) {
        if (voiceStartedForStop && !tourVoiceAudio.ended && tourVoiceAudio.currentTime > 0) {
          voiceSpeaking = true;
          tourVoiceAudio.play().catch(() => { voiceSpeaking = false; });
        } else if (!voiceStartedForStop && state.tourElapsed < 1.5) {
          const stops = getActiveTourStops();
          const curStop = stops[state.tourIndex];
          if (curStop) scheduleTourVoice(curStop.target);
        }
      }
    }
    syncTourUI();
  }
}

function stopGuidedTour() {
  state.tourActive = false;
  state.tourPaused = false;
  state.tourElapsed = 0;
  state.inspectTargetYaw = 0;
  state.inspectTargetPitch = 0;
  stopTourVoice();
  syncTourUI();
}

function stepGuidedTour(delta) {
  const stops = getActiveTourStops();
  if (!stops.length) return;
  if (!state.tourActive) {
    startGuidedTour(delta > 0 ? Math.min(1, stops.length - 1) : stops.length - 1);
  } else {
    applyTourStop(state.tourIndex + delta);
  }
}

function setFocusTarget(name, opts = {}) {
  const next = name && FOCUS_TARGETS.includes(name) ? name : "";
  if (!opts.fromTour && state.tourActive) {
    stopGuidedTour();
  }
  if (next !== state.focusTarget) {
    state.inspectTargetYaw = 0;
    state.inspectTargetPitch = 0;
  }
  state.focusTarget = next;
  if (next) state.infoCollapsed = false;
  if (focusSelect) focusSelect.value = next;
  updateInfoPane();
}

function stepBackFocus() {
  if (!state.focusTarget) return;
  const parent = getMoonParent(state.focusTarget);
  setFocusTarget(parent || "");
}

const texLoader = new THREE.TextureLoader();

function loadLocalTexture(path, isSRGB = true, onReady = null) {
  texLoader.load(
    path,
    (tex) => {
      tex.colorSpace = isSRGB ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      tex.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      tex.needsUpdate = true;
      if (onReady) onReady(tex);
    },
    undefined,
    () => {
      // Keep procedural fallback texture silently if image missing
    }
  );
}

const PLANET_BUMP_MAPS = {
  Mercury: "./textures/mercury_bump.jpg",
  Venus: "./textures/venus_bump.jpg",
  Earth: "./textures/earth_bump.jpg",
  Mars: "./textures/mars_bump.jpg",
  Moon: "./textures/moon_bump.jpg",
};

const PLANET_BUMP_SCALES = {
  Mercury: 0.011,
  Venus: 0.008,
  Earth: 0.010,
  Mars: 0.013,
  Moon: 0.010,
};

function buildSolarSystem(w) {
  const sc = new THREE.Scene();
  sc.background = new THREE.Color(0x020309);

  // Subtle ambient so shadowed night sides remain softly visible
  sc.add(new THREE.AmbientLight(0x465578, 0.65));

  // Real 360° Milky Way panoramic sky dome behind the 3D parallax starfield
  const skyMat = new THREE.MeshBasicMaterial({
    color: 0xaab8d8,
    side: THREE.BackSide,
    depthWrite: false,
    transparent: true,
    opacity: 0.0,
  });
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(180, 40, 28), skyMat);
  sc.add(skyDome);
  loadLocalTexture("./textures/milky_way.jpg", true, (tex) => {
    skyMat.map = tex;
    skyMat.opacity = 0.62;
    skyMat.needsUpdate = true;
  });

  // Deep 3D starfield background
  const starCount = 2200;
  const starPos = new Float32Array(starCount * 3);
  const starColors = new Float32Array(starCount * 3);
  for (let i = 0; i < starCount; i++) {
    const z = -2.2 - Math.random() * 52;
    const spread = Math.abs(z) * 0.85 + w;
    starPos[i * 3] = (Math.random() - 0.5) * spread * 2.2;
    starPos[i * 3 + 1] = (Math.random() - 0.5) * spread * 1.4;
    starPos[i * 3 + 2] = z;
    const tint = Math.random();
    if (tint < 0.25) { starColors[i * 3] = 0.72; starColors[i * 3 + 1] = 0.86; starColors[i * 3 + 2] = 1.0; }
    else if (tint < 0.42) { starColors[i * 3] = 1.0; starColors[i * 3 + 1] = 0.88; starColors[i * 3 + 2] = 0.72; }
    else { starColors[i * 3] = 0.96; starColors[i * 3 + 1] = 0.97; starColors[i * 3 + 2] = 1.0; }
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  starGeo.setAttribute("color", new THREE.BufferAttribute(starColors, 3));
  sc.add(new THREE.Points(starGeo, new THREE.PointsMaterial({ size: 0.06, vertexColors: true })));

  // Master ecliptic diorama container centered inside the off-axis 3D window
  const defaultPos = new THREE.Vector3(0, 0.02, -2.85);
  const defaultScale = 0.78;
  const solarTiltX = 0.56;

  const solarGroup = new THREE.Group();
  solarGroup.position.copy(defaultPos);
  solarGroup.rotation.x = solarTiltX;
  solarGroup.scale.setScalar(defaultScale);
  sc.add(solarGroup);
  activeSolarGroup = solarGroup;
  activeSolarPickables = [];

  // Sun + corona + real point light (starts procedural, swaps to real SDO map immediately on load)
  const sunMat = new THREE.MeshBasicMaterial({ map: createSunSurfaceTexture() });
  const sunMesh = new THREE.Mesh(new THREE.SphereGeometry(0.31, 48, 36), sunMat);
  solarGroup.add(sunMesh);
  loadLocalTexture("./textures/sun.jpg", true, (tex) => {
    if (sunMat.map) sunMat.map.dispose();
    sunMat.map = tex;
    sunMat.needsUpdate = true;
  });

  const sunHit = new THREE.Mesh(
    new THREE.SphereGeometry(0.44, 16, 12),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  sunHit.userData.focusName = "Sun";
  solarGroup.add(sunHit);
  activeSolarPickables.push(sunHit);

  const glowMat = new THREE.SpriteMaterial({
    map: createGlowTexture(),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    opacity: 0.92,
  });
  const glowSprite = new THREE.Sprite(glowMat);
  glowSprite.scale.set(1.42, 1.42, 1);
  solarGroup.add(glowSprite);

  const sunLight = new THREE.PointLight(0xfff5e0, 11.5, 0, 0);
  sunLight.position.set(0, 0, 0);
  solarGroup.add(sunLight);

  // Asteroid Belt between Mars (~1.52 AU) and Jupiter (~5.20 AU)
  const beltCount = 900;
  const beltPos = new Float32Array(beltCount * 3);
  for (let i = 0; i < beltCount; i++) {
    const rAU = 2.15 + Math.random() * 1.15;
    const rVis = auToVisualRadius(rAU);
    const theta = Math.random() * Math.PI * 2;
    const spreadY = (Math.random() - 0.5) * 0.09;
    beltPos[i * 3] = Math.cos(theta) * rVis;
    beltPos[i * 3 + 1] = spreadY;
    beltPos[i * 3 + 2] = -Math.sin(theta) * rVis;
  }
  const beltGeo = new THREE.BufferGeometry();
  beltGeo.setAttribute("position", new THREE.BufferAttribute(beltPos, 3));
  const beltPoints = new THREE.Points(
    beltGeo,
    new THREE.PointsMaterial({ color: 0xaab0ba, size: 0.022, transparent: true, opacity: 0.58 })
  );
  solarGroup.add(beltPoints);

  // Orbit paths group
  const orbitLinesGroup = new THREE.Group();
  solarGroup.add(orbitLinesGroup);

  const refT = (getJulianDate(state.simTimeMs) - 2451545.0) / 36525.0;
  const planetNodes = [];
  const planetNodeMap = {};
  const moonNodes = [];
  const moonNodeMap = {};
  const moonOrbitControls = {};
  const craftNodes = [];
  const craftNodeMap = {};
  const craftGroup = new THREE.Group();
  const craftOrbitGroup = new THREE.Group();
  solarGroup.add(craftGroup, craftOrbitGroup);
  let moonMesh = null;
  let earthPivot = null;
  let earthCloudsMesh = null;
  let titanCloudsMesh = null;

  PLANET_ELEMENTS.forEach((el) => {
    // Exact elliptical orbit line (128 samples via Kepler solver)
    const orbitPts = [];
    const e = el.e + el.de * refT;
    const a = el.a + el.da * refT;
    const I = (el.I + el.dI * refT) * DEG;
    const Omega = (el.Omega + el.dOmega * refT) * DEG;
    const omega = (el.wbar - (el.Omega + el.dOmega * refT)) * DEG;
    const cosO = Math.cos(Omega);
    const sinO = Math.sin(Omega);
    const cosw = Math.cos(omega);
    const sinw = Math.sin(omega);
    const cosI = Math.cos(I);
    const sinI = Math.sin(I);

    const samples = 128;
    for (let i = 0; i < samples; i++) {
      const E = (i / samples) * Math.PI * 2;
      const xPrime = a * (Math.cos(E) - e);
      const yPrime = a * Math.sqrt(Math.max(0, 1 - e * e)) * Math.sin(E);
      const xEcl = (cosO * cosw - sinO * sinw * cosI) * xPrime + (-cosO * sinw - sinO * cosw * cosI) * yPrime;
      const yEcl = (sinO * cosw + cosO * sinw * cosI) * xPrime + (-sinO * sinw + cosO * cosw * cosI) * yPrime;
      const zEcl = (sinw * sinI) * xPrime + (cosw * sinI) * yPrime;
      const vis = eclipticAUToVisual({ xEcl, yEcl, zEcl, rAU: Math.hypot(xEcl, yEcl, zEcl) });
      orbitPts.push(new THREE.Vector3(vis.x, vis.y, vis.z));
    }
    const orbitLine = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(orbitPts),
      new THREE.LineBasicMaterial({ color: el.orbitColor, transparent: true, opacity: 0.34 })
    );
    orbitLinesGroup.add(orbitLine);

    // Planet pivot (positioned dynamically every frame)
    const pivot = new THREE.Group();
    const tiltGroup = new THREE.Group();
    tiltGroup.rotation.z = el.tiltDeg * DEG;
    pivot.add(tiltGroup);

    const bodyMat = new THREE.MeshStandardMaterial({
      map: createBodyTexture(el.name),
      roughness: el.name === "Earth" ? 0.55 : 0.78,
      metalness: 0.05,
      emissive: el.color,
      emissiveIntensity: 0.04,
    });
    const bodyMesh = new THREE.Mesh(new THREE.SphereGeometry(el.radius, 48, 32), bodyMat);
    tiltGroup.add(bodyMesh);

    // Swap in real NASA/spacecraft surface map + topographic bump relief
    loadLocalTexture(`./textures/${el.name.toLowerCase()}.jpg`, true, (tex) => {
      if (bodyMat.map) bodyMat.map.dispose();
      bodyMat.map = tex;
      bodyMat.emissiveIntensity = 0.015;
      bodyMat.needsUpdate = true;
    });
    if (PLANET_BUMP_MAPS[el.name]) {
      loadLocalTexture(PLANET_BUMP_MAPS[el.name], false, (tex) => {
        bodyMat.bumpMap = tex;
        bodyMat.bumpScale = PLANET_BUMP_SCALES[el.name] || 0.01;
        bodyMat.needsUpdate = true;
      });
    }

    if (el.hasRings === "saturn") {
      const innerR = el.radius * 1.32;
      const outerR = el.radius * 2.28;
      const ringGeo = new THREE.RingGeometry(innerR, outerR, 96);
      const posAttr = ringGeo.attributes.position;
      const uvAttr = ringGeo.attributes.uv;
      for (let i = 0; i < posAttr.count; i++) {
        const len = Math.hypot(posAttr.getX(i), posAttr.getY(i));
        uvAttr.setXY(i, (len - innerR) / (outerR - innerR), 0.5);
      }
      const ringMat = new THREE.MeshBasicMaterial({
        map: createRingTexture(),
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.94,
      });
      const rings = new THREE.Mesh(ringGeo, ringMat);
      rings.rotation.x = Math.PI * 0.5;
      tiltGroup.add(rings);
      loadLocalTexture("./textures/saturn_ring.png", true, (tex) => {
        if (ringMat.map) ringMat.map.dispose();
        ringMat.map = tex;
        ringMat.needsUpdate = true;
      });
    } else if (el.hasRings === "uranus") {
      const innerR = el.radius * 1.38;
      const outerR = el.radius * 1.78;
      const ringGeo = new THREE.RingGeometry(innerR, outerR, 72);
      const posAttr = ringGeo.attributes.position;
      const uvAttr = ringGeo.attributes.uv;
      for (let i = 0; i < posAttr.count; i++) {
        const len = Math.hypot(posAttr.getX(i), posAttr.getY(i));
        uvAttr.setXY(i, (len - innerR) / (outerR - innerR), 0.5);
      }
      const uRingMat = new THREE.MeshBasicMaterial({
        color: 0xa6eef7,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.42,
      });
      const rings = new THREE.Mesh(ringGeo, uRingMat);
      rings.rotation.x = Math.PI * 0.5;
      tiltGroup.add(rings);
      loadLocalTexture("./textures/uranus_ring.png", true, (tex) => {
        uRingMat.map = tex;
        uRingMat.color.setHex(0xffffff);
        uRingMat.opacity = 0.65;
        uRingMat.needsUpdate = true;
      });
    }

    if (el.name === "Earth") {
      earthPivot = pivot;
      // Glossy oceans vs matte continents via inverted NASA specular map
      loadLocalTexture("./textures/earth_roughness.jpg", false, (tex) => {
        bodyMat.roughnessMap = tex;
        bodyMat.roughness = 1.0;
        bodyMat.needsUpdate = true;
      });

      // Separate rotating translucent real Earth cloud layer
      const cloudsMat = new THREE.MeshStandardMaterial({
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
        roughness: 0.9,
        metalness: 0.0,
      });
      earthCloudsMesh = new THREE.Mesh(new THREE.SphereGeometry(el.radius * 1.024, 48, 32), cloudsMat);
      tiltGroup.add(earthCloudsMesh);
      loadLocalTexture("./textures/earth_clouds.png", true, (tex) => {
        cloudsMat.map = tex;
        cloudsMat.opacity = 0.85;
        cloudsMat.needsUpdate = true;
      });

      // Subtle atmospheric scattering limb halo
      const atmo = new THREE.Mesh(
        new THREE.SphereGeometry(el.radius * 1.07, 36, 24),
        new THREE.MeshBasicMaterial({
          color: 0x58b8ff,
          transparent: true,
          opacity: 0.16,
          blending: THREE.AdditiveBlending,
          side: THREE.BackSide,
          depthWrite: false,
        })
      );
      tiltGroup.add(atmo);

      // Real LRO Moon texture + crater bump map
      const moonMat = new THREE.MeshStandardMaterial({ map: createBodyTexture("Moon"), roughness: 0.92 });
      moonMesh = new THREE.Mesh(new THREE.SphereGeometry(0.024, 24, 18), moonMat);
      pivot.add(moonMesh);
      loadLocalTexture("./textures/moon.jpg", true, (tex) => {
        if (moonMat.map) moonMat.map.dispose();
        moonMat.map = tex;
        moonMat.needsUpdate = true;
      });
      loadLocalTexture("./textures/moon_bump.jpg", false, (tex) => {
        moonMat.bumpMap = tex;
        moonMat.bumpScale = 0.004;
        moonMat.needsUpdate = true;
      });

      const earthMoonOrbitMat = new THREE.LineBasicMaterial({
        color: el.orbitColor,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      });
      const earthMoonOrbitsGroup = new THREE.Group();
      earthMoonOrbitsGroup.add(buildMoonOrbitRing(0.148, 5.145, earthMoonOrbitMat));
      earthMoonOrbitsGroup.visible = false;
      pivot.add(earthMoonOrbitsGroup);
      moonOrbitControls.Earth = { group: earthMoonOrbitsGroup, mat: earthMoonOrbitMat, count: 1 };

      const earthMoonLabelEl = createObservatoryLabel("Moon", { color: "#d9e0ea", kind: "moon", focusName: "Moon" });
      const earthMoonHit = new THREE.Mesh(
        new THREE.SphereGeometry(Math.max(0.036, 0.024 * 2.5), 12, 10),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      earthMoonHit.userData.focusName = "Moon";
      earthMoonHit.userData.parentPlanet = "Earth";
      moonMesh.add(earthMoonHit);
      activeMoonPickables.push(earthMoonHit);

      const eMoonNode = {
        name: "Moon",
        parentName: "Earth",
        mesh: moonMesh,
        radius: 0.024,
        tiltDeg: 0,
        distKm: "384,400 km",
        periodDays: 27.32,
        spec: null,
        labelEl: earthMoonLabelEl,
      };
      moonNodes.push(eMoonNode);
      moonNodeMap.Moon = eMoonNode;
    }

    // Major known moons for Mars, Jupiter, Saturn, Uranus, and Neptune
    const moonSpecs = MAJOR_MOONS[el.name];
    if (moonSpecs && moonSpecs.length > 0) {
      const mOrbitMat = new THREE.LineBasicMaterial({
        color: el.orbitColor,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      });
      const mOrbitsGroup = new THREE.Group();
      mOrbitsGroup.visible = false;
      tiltGroup.add(mOrbitsGroup);
      moonOrbitControls[el.name] = { group: mOrbitsGroup, mat: mOrbitMat, count: moonSpecs.length };

      moonSpecs.forEach((m) => {
        mOrbitsGroup.add(buildMoonOrbitRing(m.dist, m.incDeg, mOrbitMat));
        const mMat = new THREE.MeshStandardMaterial({
          map: createMoonTexture(m.type, m.color),
          roughness: m.type === "ice" || m.type === "europa" ? 0.52 : 0.86,
          metalness: 0.04,
          emissive: m.color,
          emissiveIntensity: 0.04,
        });
        const mMesh = new THREE.Mesh(new THREE.SphereGeometry(m.radius, 36, 24), mMat);
        if (m.scale) mMesh.scale.set(m.scale[0], m.scale[1], m.scale[2]);

        // Load real NASA / JPL / USGS / Cassini / Voyager / Viking surface imagery
        if (MOON_TEXTURE_PATHS[m.name]) {
          loadLocalTexture(MOON_TEXTURE_PATHS[m.name], true, (tex) => {
            if (mMat.map) mMat.map.dispose();
            mMat.map = tex;
            mMat.emissiveIntensity = 0.015;
            mMat.needsUpdate = true;
          });
        }

        if (m.hasAtmo) {
          // Real Cassini haze/cloud layer letting Titan's surface subtly peek through
          if (m.name === "Titan") {
            const tCloudMat = new THREE.MeshStandardMaterial({
              transparent: true,
              opacity: 0.0,
              depthWrite: false,
              roughness: 0.9,
              metalness: 0.0,
              color: 0xffc66e,
            });
            titanCloudsMesh = new THREE.Mesh(new THREE.SphereGeometry(m.radius * 1.045, 32, 22), tCloudMat);
            mMesh.add(titanCloudsMesh);
            loadLocalTexture("./textures/moons/titan_clouds.jpg", true, (tex) => {
              tCloudMat.map = tex;
              tCloudMat.opacity = 0.46;
              tCloudMat.needsUpdate = true;
            });
          }
          const halo = new THREE.Mesh(
            new THREE.SphereGeometry(m.radius * 1.16, 22, 16),
            new THREE.MeshBasicMaterial({
              color: 0xffb84d,
              transparent: true,
              opacity: 0.20,
              blending: THREE.AdditiveBlending,
              side: THREE.BackSide,
              depthWrite: false,
            })
          );
          mMesh.add(halo);
        }

        const mHit = new THREE.Mesh(
          new THREE.SphereGeometry(Math.max(0.032, m.radius * 2.6), 12, 10),
          new THREE.MeshBasicMaterial({ visible: false })
        );
        mHit.userData.focusName = m.name;
        mHit.userData.parentPlanet = el.name;
        mMesh.add(mHit);
        activeMoonPickables.push(mHit);

        tiltGroup.add(mMesh);

        const mLabelEl = createObservatoryLabel(m.name, { color: m.color, kind: "moon", focusName: m.name });
        const mVital = BODY_VITALS[m.name] || {};
        const distKm = mVital.distanceLabel ? mVital.distanceLabel.replace(/\s+from\s+.+$/i, "") : "";
        const mNode = {
          name: m.name,
          parentName: el.name,
          mesh: mMesh,
          radius: m.radius,
          tiltDeg: el.tiltDeg,
          distKm,
          periodDays: m.periodDays,
          spec: m,
          labelEl: mLabelEl,
        };
        moonNodes.push(mNode);
        moonNodeMap[m.name] = mNode;
      });
    }

    solarGroup.add(pivot);

    // Generous invisible click target sphere for easy click-to-zoom
    const hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(Math.max(0.18, el.radius * 2.4), 12, 10),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitSphere.userData.focusName = el.name;
    pivot.add(hitSphere);
    activeSolarPickables.push(hitSphere);

    const accentHex = `#${el.orbitColor.toString(16).padStart(6, "0")}`;
    const labelEl = createObservatoryLabel(el.name, { color: accentHex, kind: "planet", focusName: el.name });

    planetNodes.push({ el, pivot, bodyMesh, labelEl });
    planetNodeMap[el.name] = { el, pivot, bodyMesh, tiltGroup, labelEl };
  });

  // -------------------------------------------------------------------------
  // Humanity in Space: 15 Iconic Spacecraft & Explorers
  // -------------------------------------------------------------------------
  const upAxis = new THREE.Vector3(0, 1, 0);
  const tmpCraftWorld = new THREE.Vector3();
  const craftLookTarget = new THREE.Vector3(0, 0, 0);
  let jwstLinkLine = null;
  let jwstLinkGeo = null;

  SPACECRAFT_SPECS.forEach((sp) => {
    const root = new THREE.Group();
    const model = createSpacecraftModel(sp.kind);
    model.scale.setScalar(sp.scale);
    root.add(model);

    const hitSphere = new THREE.Mesh(
      new THREE.SphereGeometry(Math.max(sp.scale * 2.2, sp.mode === "surface" ? 0.014 : 0.048), 10, 8),
      new THREE.MeshBasicMaterial({ visible: false })
    );
    hitSphere.userData.focusName = sp.name;
    hitSphere.userData.parentHost = sp.parent || "";
    hitSphere.userData.isDeepSpace = !sp.parent;
    root.add(hitSphere);
    activeCraftPickables.push(hitSphere);

    const labelEl = createObservatoryLabel(sp.name, { color: sp.labelColor, kind: "craft", focusName: sp.name });
    let orbitLine = null;
    let orbitMat = null;

    if (sp.mode === "orbit" && planetNodeMap[sp.parent]) {
      orbitMat = new THREE.LineBasicMaterial({
        color: sp.orbitColor,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      });
      orbitLine = buildMoonOrbitRing(sp.dist, sp.incDeg, orbitMat);
      planetNodeMap[sp.parent].pivot.add(orbitLine);
      planetNodeMap[sp.parent].pivot.add(root);
    } else if (sp.mode === "l2") {
      craftGroup.add(root);
      jwstLinkGeo = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3()]);
      orbitMat = new THREE.LineBasicMaterial({
        color: 0xffd97d,
        transparent: true,
        opacity: 0.0,
        depthWrite: false,
      });
      jwstLinkLine = new THREE.Line(jwstLinkGeo, orbitMat);
      craftOrbitGroup.add(jwstLinkLine);
      orbitLine = jwstLinkLine;
    } else if (sp.mode === "surface") {
      let hostMesh = null;
      if (sp.parent === "Moon" && moonMesh) hostMesh = moonMesh;
      else if (sp.parent === "Mars" && planetNodeMap.Mars) hostMesh = planetNodeMap.Mars.bodyMesh;
      else if (sp.parent === "Titan" && moonNodeMap.Titan) hostMesh = moonNodeMap.Titan.mesh;
      if (hostMesh) {
        const normal = latLonToSphereNormal(sp.latDeg, sp.lonDeg);
        root.position.copy(normal).multiplyScalar(sp.hostRadius * 1.015);
        root.quaternion.setFromUnitVectors(upAxis, normal);
        hostMesh.add(root);
      } else {
        craftGroup.add(root);
      }
    } else if (sp.mode === "heliocentric") {
      const pts = [];
      const I = sp.I * DEG;
      const Omega = sp.Omega * DEG;
      const omega = (sp.wbar - sp.Omega) * DEG;
      const cosO = Math.cos(Omega);
      const sinO = Math.sin(Omega);
      const cosw = Math.cos(omega);
      const sinw = Math.sin(omega);
      const cosI = Math.cos(I);
      const sinI = Math.sin(I);
      for (let i = 0; i < 128; i++) {
        const E = (i / 128) * Math.PI * 2;
        const xp = sp.a * (Math.cos(E) - sp.e);
        const yp = sp.a * Math.sqrt(Math.max(0, 1 - sp.e * sp.e)) * Math.sin(E);
        const xE = (cosO * cosw - sinO * sinw * cosI) * xp + (-cosO * sinw - sinO * cosw * cosI) * yp;
        const yE = (sinO * cosw + cosO * sinw * cosI) * xp + (-sinO * sinw + cosO * cosw * cosI) * yp;
        const zE = (sinw * sinI) * xp + (cosw * sinI) * yp;
        const vis = eclipticAUToVisual({ xEcl: xE, yEcl: yE, zEcl: zE, rAU: Math.hypot(xE, yE, zE) });
        pts.push(new THREE.Vector3(vis.x, vis.y, vis.z));
      }
      orbitMat = new THREE.LineBasicMaterial({
        color: sp.orbitColor,
        transparent: true,
        opacity: 0.24,
        depthWrite: false,
      });
      orbitLine = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(pts), orbitMat);
      craftOrbitGroup.add(orbitLine);
      craftGroup.add(root);
    } else if (sp.mode === "interstellar") {
      const lon = sp.eclLonDeg * DEG;
      const lat = sp.eclLatDeg * DEG;
      const dirX = Math.cos(lat) * Math.cos(lon);
      const dirY = Math.cos(lat) * Math.sin(lon);
      const dirZ = Math.sin(lat);
      const rStart = auToVisualRadius(6.0);
      const rEnd = auToVisualRadius(sp.rAU2026);
      const pStart = new THREE.Vector3(dirX * rStart, dirZ * rStart, -dirY * rStart);
      const pEnd = new THREE.Vector3(dirX * rEnd, dirZ * rEnd, -dirY * rEnd);
      orbitMat = new THREE.LineBasicMaterial({
        color: sp.orbitColor,
        transparent: true,
        opacity: 0.34,
        depthWrite: false,
      });
      orbitLine = new THREE.Line(new THREE.BufferGeometry().setFromPoints([pStart, pEnd]), orbitMat);
      craftOrbitGroup.add(orbitLine);
      craftGroup.add(root);
    }

    const cNode = { sp, root, model, hitSphere, labelEl, orbitLine, orbitMat, curAU: 0, curAngleDeg: 0 };
    craftNodes.push(cNode);
    craftNodeMap[sp.name] = cNode;
  });

  // Subtle Sun label (vector DOM overlay)
  const sunLabelEl = createObservatoryLabel("Sun", { color: "#ffd97d", kind: "planet", focusName: "Sun" });

  // 3D Comets with dynamically sun-opposed Ion (cyan) & Dust (warm gold) tails
  const cometsGroup = new THREE.Group();
  const cometOrbitLinesGroup = new THREE.Group();
  solarGroup.add(cometsGroup, cometOrbitLinesGroup);

  const cometNodes = [];
  const upVec = new THREE.Vector3(0, 1, 0);
  const tmpPos = new THREE.Vector3();
  const tmpNext = new THREE.Vector3();
  const tmpAntiSun = new THREE.Vector3();
  const tmpVel = new THREE.Vector3();
  const tmpDustDir = new THREE.Vector3();

  COMET_ELEMENTS.forEach((ce) => {
    // Comet orbital path (128 samples)
    const cPts = [];
    const e = ce.e;
    const a = ce.a;
    const I = ce.I * DEG;
    const Omega = ce.Omega * DEG;
    const omega = (ce.wbar - ce.Omega) * DEG;
    const cosO = Math.cos(Omega);
    const sinO = Math.sin(Omega);
    const cosw = Math.cos(omega);
    const sinw = Math.sin(omega);
    const cosI = Math.cos(I);
    const sinI = Math.sin(I);
    for (let i = 0; i < 128; i++) {
      const E = (i / 128) * Math.PI * 2;
      const xp = a * (Math.cos(E) - e);
      const yp = a * Math.sqrt(Math.max(0, 1 - e * e)) * Math.sin(E);
      const xE = (cosO * cosw - sinO * sinw * cosI) * xp + (-cosO * sinw - sinO * cosw * cosI) * yp;
      const yE = (sinO * cosw + cosO * sinw * cosI) * xp + (-sinO * sinw + cosO * cosw * cosI) * yp;
      const zE = (sinw * sinI) * xp + (cosw * sinI) * yp;
      const vis = eclipticAUToVisual({ xEcl: xE, yEcl: yE, zEcl: zE, rAU: Math.hypot(xE, yE, zE) });
      cPts.push(new THREE.Vector3(vis.x, vis.y, vis.z));
    }
    const cOrbit = new THREE.LineLoop(
      new THREE.BufferGeometry().setFromPoints(cPts),
      new THREE.LineBasicMaterial({ color: 0x62e8ff, transparent: true, opacity: 0.16 })
    );
    cometOrbitLinesGroup.add(cOrbit);

    const pivot = new THREE.Group();
    const nucleus = new THREE.Mesh(
      new THREE.SphereGeometry(0.032, 16, 12),
      new THREE.MeshBasicMaterial({ color: 0xe6fbff })
    );
    const coma = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: createGlowTexture("rgba(235,252,255,1)", "rgba(110,235,255,0.55)", "rgba(40,140,255,0)"),
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0.9,
      })
    );
    coma.scale.set(0.28, 0.28, 1);

    // Ion tail (straight away from Sun)
    const ionGeo = new THREE.CylinderGeometry(0.075, 0.012, 1.0, 12, 1, true);
    ionGeo.translate(0, 0.5, 0);
    const ionMat = new THREE.MeshBasicMaterial({
      map: createCometTailTexture(ce.ionColor),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      opacity: 0.72,
    });
    const ionTail = new THREE.Mesh(ionGeo, ionMat);

    // Dust tail (wider warm gold, curves slightly behind velocity)
    const dustGeo = new THREE.CylinderGeometry(0.145, 0.016, 1.0, 12, 1, true);
    dustGeo.translate(0, 0.5, 0);
    const dustMat = new THREE.MeshBasicMaterial({
      map: createCometTailTexture(ce.dustColor),
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      opacity: 0.42,
    });
    const dustTail = new THREE.Mesh(dustGeo, dustMat);

    // Wake dust particles trailing inside tail
    const wCount = 48;
    const wPos = new Float32Array(wCount * 3);
    for (let i = 0; i < wCount; i++) {
      const f = Math.random();
      wPos[i * 3] = (Math.random() - 0.5) * (0.04 + f * 0.14);
      wPos[i * 3 + 1] = f * 0.95;
      wPos[i * 3 + 2] = (Math.random() - 0.5) * (0.04 + f * 0.14);
    }
    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute("position", new THREE.BufferAttribute(wPos, 3));
    const wake = new THREE.Points(
      wGeo,
      new THREE.PointsMaterial({ color: 0xbaf6ff, size: 0.018, transparent: true, opacity: 0.65, blending: THREE.AdditiveBlending, depthWrite: false })
    );
    ionTail.add(wake);

    pivot.add(nucleus, coma, ionTail, dustTail);
    cometsGroup.add(pivot);

    const cLabelEl = createObservatoryLabel(ce.name, { color: "#82f2ff", kind: "comet" });

    cometNodes.push({ ce, pivot, ionTail, dustTail, ionMat, dustMat, cLabelEl });
  });

  let lastHudUpdate = 0;
  const focusGoalPos = defaultPos.clone();
  const focusLocal = new THREE.Vector3();
  const zAxisVec = new THREE.Vector3(0, 0, 1);
  const projCenter = new THREE.Vector3();
  const projTop = new THREE.Vector3();
  const worldPosTmp = new THREE.Vector3();
  const planetPosMap = {};

  function projectLabel(domEl, worldCenter, worldClearanceRadius, gapPx, shouldShow, isFocused = false) {
    if (!domEl) return;
    if (!shouldShow) {
      domEl.classList.remove("visible", "is-focused");
      return;
    }
    projCenter.copy(worldCenter).project(camera);
    if (projCenter.z < -1 || projCenter.z > 1) {
      domEl.classList.remove("visible", "is-focused");
      return;
    }
    projTop.copy(worldCenter);
    projTop.y += worldClearanceRadius;
    projTop.project(camera);

    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const sx = (projCenter.x * 0.5 + 0.5) * vw;
    const syCenter = (-projCenter.y * 0.5 + 0.5) * vh;
    const syTop = (-projTop.y * 0.5 + 0.5) * vh;
    const rPx = Math.max(4, Math.abs(syCenter - syTop));
    const sy = syCenter - rPx - gapPx;

    if (sx < -80 || sx > vw + 80 || sy < -40 || sy > vh + 60) {
      domEl.classList.remove("visible", "is-focused");
      return;
    }
    domEl.classList.add("visible");
    domEl.classList.toggle("is-focused", isFocused);
    domEl.style.transform = `translate3d(${sx.toFixed(1)}px, ${sy.toFixed(1)}px, 0) translate(-50%, -100%)`;
  }

  let spinEpochDays = (getJulianDate(state.simTimeMs) - 2451545.0);

  function applyPositions(nowMs, dt) {
    const jd = getJulianDate(nowMs);
    const dJ2000 = jd - 2451545.0;
    const T = dJ2000 / 36525.0;
    const Tnext = T + (1 / 36525.0);

    // Exact physical real-time / GMST rotation up through 1 Day/s; smooth anti-aliased
    // relative ratios at 1 Week/s & 1 Month/s so fast planets never Nyquist-strobe.
    if (state.solarSpeedIndex <= 2) {
      spinEpochDays = dJ2000;
    } else {
      spinEpochDays += dt * (1.2 + (state.solarSpeedIndex - 2) * 0.65);
    }
    const spinDays = spinEpochDays;

    const inspectLerp = 1 - Math.exp(-dt * 8.0);
    if (!state.focusTarget) {
      state.inspectTargetYaw = 0;
      state.inspectTargetPitch = 0;
    }
    state.inspectYaw += (state.inspectTargetYaw - state.inspectYaw) * inspectLerp;
    state.inspectPitch += (state.inspectTargetPitch - state.inspectPitch) * inspectLerp;

    const sunFocused = state.focusTarget === "Sun";
    sunMesh.rotation.y = (spinDays / SUN_ROT_PERIOD_DAYS) * Math.PI * 2 + (sunFocused ? state.inspectYaw : 0);
    sunMesh.rotation.x = sunFocused ? state.inspectPitch : 0;
    beltPoints.rotation.y = (spinDays / 1680.0) * Math.PI * 2;

    planetNodes.forEach(({ el, pivot, bodyMesh }) => {
      const posAU = solveHeliocentricAU(el, T);
      const vis = eclipticAUToVisual(posAU);
      pivot.position.set(vis.x, vis.y, vis.z);

      const isFocused = state.focusTarget === el.name;
      const baseRotY = el.useGMST
        ? (((280.46061837 + 360.98564736629 * spinDays) % 360) * DEG)
        : ((el.L * DEG) + (spinDays / el.rotPeriodDays) * Math.PI * 2);
      bodyMesh.rotation.y = baseRotY + (isFocused ? state.inspectYaw : 0);
      bodyMesh.rotation.x = isFocused ? state.inspectPitch : 0;

      if (el.name === "Earth" && earthCloudsMesh) {
        earthCloudsMesh.rotation.y = baseRotY + (spinDays / 18.0) * Math.PI * 2 + (isFocused ? state.inspectYaw : 0);
        earthCloudsMesh.rotation.x = isFocused ? state.inspectPitch : 0;
      }

      planetPosMap[el.name] = { el, posAU, vis };
    });

    if (earthPivot && moonMesh) {
      const m = getMoonOffsetVisual(jd);
      moonMesh.position.set(m.x, m.y, m.z);
    }
    if (titanCloudsMesh) {
      // Real ~4-day upper-atmosphere super-rotation relative to Titan's 15.95-day locked surface
      titanCloudsMesh.rotation.y = (spinDays / 4.0) * Math.PI * 2;
    }

    // Update major planetary moons around their parent planet
    moonNodes.forEach((mn) => {
      const isFocused = state.focusTarget === mn.name;
      if (!mn.spec) {
        // Earth's Moon: tidally locked synchronous rotation facing Earth
        const mLonDeg = (((218.316 + 13.176396 * dJ2000) % 360) + 360) % 360;
        mn.curAngleDeg = mLonDeg;
        mn.mesh.rotation.y = mLonDeg * DEG + Math.PI + (isFocused ? state.inspectYaw : 0);
        mn.mesh.rotation.x = isFocused ? state.inspectPitch : 0;
        return;
      }
      const rawDeg = mn.spec.phaseDeg + (360.0 / mn.spec.periodDays) * dJ2000;
      const angle = rawDeg * DEG;
      const inc = mn.spec.incDeg * DEG;
      mn.curAngleDeg = ((rawDeg % 360) + 360) % 360;
      mn.mesh.position.set(
        mn.spec.dist * Math.cos(angle),
        mn.spec.dist * Math.sin(angle) * Math.sin(inc),
        -mn.spec.dist * Math.sin(angle) * Math.cos(inc)
      );
      if (mn.spec.chaoticTumble) {
        // Hyperion: non-tidally-locked multi-axis chaotic rotation driven by Titan resonances
        const tau = spinDays * 0.92;
        mn.mesh.rotation.set(
          tau * 0.87 + Math.sin(tau * 0.61) * 0.9 + (isFocused ? state.inspectPitch : 0),
          tau * 1.24 + Math.cos(tau * 0.43) * 1.1 + (isFocused ? state.inspectYaw : 0),
          tau * 0.53 + Math.sin(tau * 0.79) * 0.7
        );
      } else {
        // Synchronous tidal lock (prime meridian facing parent planet)
        mn.mesh.rotation.y = angle + Math.PI + (isFocused ? state.inspectYaw : 0);
        mn.mesh.rotation.x = isFocused ? state.inspectPitch : 0;
      }
    });

    // Update comets + dynamic sun-opposed ion/dust tails
    cometNodes.forEach(({ ce, pivot, ionTail, dustTail, ionMat, dustMat }) => {
      const pAU = solveHeliocentricAU(ce, T);
      const pNextAU = solveHeliocentricAU(ce, Tnext);
      const vis = eclipticAUToVisual(pAU);
      const visNext = eclipticAUToVisual(pNextAU);

      tmpPos.set(vis.x, vis.y, vis.z);
      tmpNext.set(visNext.x, visNext.y, visNext.z);
      pivot.position.copy(tmpPos);

      tmpAntiSun.copy(tmpPos).normalize();
      tmpVel.subVectors(tmpNext, tmpPos).normalize();
      tmpDustDir.copy(tmpAntiSun).multiplyScalar(0.86).addScaledVector(tmpVel, -0.34).normalize();

      const activity = Math.max(0.28, Math.min(1.35, 1.35 / Math.pow(Math.max(0.35, pAU.rAU), 0.72)));
      ionTail.quaternion.setFromUnitVectors(upVec, tmpAntiSun);
      ionTail.scale.set(1, activity * 0.92, 1);
      ionMat.opacity = Math.min(0.85, 0.25 + activity * 0.42);

      dustTail.quaternion.setFromUnitVectors(upVec, tmpDustDir);
      dustTail.scale.set(1, activity * 0.72, 1);
      dustMat.opacity = Math.min(0.55, 0.16 + activity * 0.26);
    });

    // Update all 15 spacecraft positions & realistic sunward / nadir orientations
    craftNodes.forEach((cn) => {
      const sp = cn.sp;
      const isFocused = state.focusTarget === sp.name;
      cn.root.visible = state.showSpacecraft;
      if (cn.orbitLine && (sp.mode === "heliocentric" || sp.mode === "interstellar")) {
        cn.orbitLine.visible = state.showSpacecraft && state.showOrbits;
      }
      if (sp.mode === "orbit") {
        const effectivePeriod = sp.periodDays < 1 ? Math.max(0.064, sp.periodDays) : sp.periodDays;
        const rawDeg = sp.phaseDeg + (360.0 / effectivePeriod) * (sp.periodDays < 1 ? dJ2000 * 0.08 : spinDays);
        const angle = rawDeg * DEG;
        const inc = sp.incDeg * DEG;
        cn.curAngleDeg = ((rawDeg % 360) + 360) % 360;
        cn.root.position.set(
          sp.dist * Math.cos(angle),
          sp.dist * Math.sin(angle) * Math.sin(inc),
          -sp.dist * Math.sin(angle) * Math.cos(inc)
        );
        cn.root.rotation.set(0, angle + Math.PI * 0.5, 0);
      } else if (sp.mode === "l2" && planetPosMap.Earth) {
        const ev = planetPosMap.Earth.vis;
        const len = Math.hypot(ev.x, ev.y, ev.z) || 1;
        const lx = ev.x + (ev.x / len) * sp.l2Dist;
        const ly = ev.y + (ev.y / len) * sp.l2Dist;
        const lz = ev.z + (ev.z / len) * sp.l2Dist;
        cn.root.position.set(lx, ly, lz);
        cn.root.lookAt(craftLookTarget);
        if (jwstLinkGeo) {
          const arr = jwstLinkGeo.attributes.position.array;
          arr[0] = ev.x; arr[1] = ev.y; arr[2] = ev.z;
          arr[3] = lx; arr[4] = ly; arr[5] = lz;
          jwstLinkGeo.attributes.position.needsUpdate = true;
        }
      } else if (sp.mode === "heliocentric") {
        const pAU = solveHeliocentricAU(sp, T);
        const vis = eclipticAUToVisual(pAU);
        cn.curAU = pAU.rAU;
        cn.root.position.set(vis.x, vis.y, vis.z);
        cn.root.lookAt(craftLookTarget);
      } else if (sp.mode === "interstellar") {
        const yrsFrom2026 = (jd - 2461406.5) / 365.25;
        const rAU = sp.rAU2026 + sp.speedAUPerYr * yrsFrom2026;
        const rVis = auToVisualRadius(rAU);
        const lon = sp.eclLonDeg * DEG;
        const lat = sp.eclLatDeg * DEG;
        const x = Math.cos(lat) * Math.cos(lon) * rVis;
        const y = Math.sin(lat) * rVis;
        const z = -Math.cos(lat) * Math.sin(lon) * rVis;
        cn.curAU = rAU;
        cn.root.position.set(x, y, z);
        cn.root.lookAt(craftLookTarget);
      }
      // Apply smooth 360° drag-to-inspect / Guided Tour turntable rotation on the craft model
      cn.model.rotation.y = isFocused ? state.inspectYaw : 0;
      cn.model.rotation.x = isFocused ? state.inspectPitch : 0;
    });
  }

  // Initial real-time placement
  applyPositions(state.simTimeMs, 0);
  orbitLinesGroup.visible = state.showOrbits;
  cometsGroup.visible = state.showComets;
  cometOrbitLinesGroup.visible = state.showOrbits && state.showComets;
  if (solarDateVal) solarDateVal.textContent = formatUtcTimestamp(state.simTimeMs);
  updateInfoPane();

  return {
    scene: sc,
    update(t, dt) {
      if (state.solarSpeedIndex === 0) {
        state.simTimeMs = Date.now();
      } else {
        const factor = SOLAR_SPEED_FACTORS[state.solarSpeedIndex] || 1;
        state.simTimeMs += dt * factor * 1000;
      }

      applyPositions(state.simTimeMs, dt);
      orbitLinesGroup.visible = state.showOrbits;

      // Smooth soundtrack fade & automatic voiceover ducking
      const targetMusicGain =
        state.tourActive && !state.tourPaused && state.tourMusicEnabled && !state.tourMuted
          ? (voiceSpeaking ? 0.16 : 0.48) * state.tourVolume
          : 0.0;
      const gainRate = targetMusicGain < musicCurrentGain ? 6.0 : 2.2;
      musicCurrentGain += (targetMusicGain - musicCurrentGain) * (1 - Math.exp(-dt * gainRate));
      tourMusicAudio.volume = Math.max(0, Math.min(1, musicCurrentGain));
      if (!state.tourActive && musicCurrentGain < 0.005 && !tourMusicAudio.paused) {
        tourMusicAudio.pause();
      }
      tourVoiceAudio.volume = state.tourVoiceEnabled && !state.tourMuted
        ? Math.max(0, Math.min(1, state.tourVolume))
        : 0.0;

      if (state.tourActive && !state.tourPaused && !dragState.active) {
        const stops = getActiveTourStops();
        const curStop = stops[state.tourIndex];
        if (curStop) {
          state.tourElapsed += dt;
          if (state.focusTarget) {
            state.inspectTargetYaw += dt * 0.16;
          }
          const dur = Math.max(curStop.durationSec, currentStopDuration);
          const pct = Math.max(0, Math.min(100, (state.tourElapsed / dur) * 100));
          if (tourProgressFill) tourProgressFill.style.width = `${pct.toFixed(1)}%`;
          if (infoTourProgressFill) infoTourProgressFill.style.width = `${pct.toFixed(1)}%`;
          if (state.tourElapsed >= dur && !voiceSpeaking) {
            applyTourStop(state.tourIndex + 1);
          }
        }
      }
      cometsGroup.visible = state.showComets;
      cometOrbitLinesGroup.visible = state.showOrbits && state.showComets;

      const focusedMoonNode = state.focusTarget ? moonNodeMap[state.focusTarget] : null;
      const focusedCraftNode = state.focusTarget ? craftNodeMap[state.focusTarget] : null;
      const craftParent = focusedCraftNode ? focusedCraftNode.sp.parent : "";
      const activeParentPlanet = focusedMoonNode
        ? focusedMoonNode.parentName
        : (craftParent && moonNodeMap[craftParent]
            ? moonNodeMap[craftParent].parentName
            : (craftParent || state.focusTarget));

      // Smoothly fade moon orbit rings in when zoomed into a planet, its moons, or its spacecraft
      const orbitFade = 1 - Math.exp(-dt * 5.0);
      Object.keys(moonOrbitControls).forEach((pName) => {
        const ctrl = moonOrbitControls[pName];
        const targetOp =
          activeParentPlanet === pName && state.showOrbits
            ? (focusedMoonNode || focusedCraftNode ? 0.20 : 0.34)
            : 0.0;
        ctrl.mat.opacity += (targetOp - ctrl.mat.opacity) * orbitFade;
        ctrl.group.visible = ctrl.mat.opacity > 0.005;
      });

      // Fade local spacecraft orbit rings (ISS, Tiangong, Hubble, Juno, JWST link)
      craftNodes.forEach((cn) => {
        if (!cn.orbitMat || (cn.sp.mode !== "orbit" && cn.sp.mode !== "l2")) return;
        const showRing = state.showSpacecraft && state.showOrbits &&
          (state.focusTarget === cn.sp.name || activeParentPlanet === cn.sp.parent || state.tourMode === "spacecraft");
        const targetOp = showRing ? (state.focusTarget === cn.sp.name ? 0.45 : 0.24) : 0.0;
        cn.orbitMat.opacity += (targetOp - cn.orbitMat.opacity) * orbitFade;
        if (cn.orbitLine) cn.orbitLine.visible = cn.orbitMat.opacity > 0.005;
      });

      // Sync world matrices before computing exact local focus coords for spacecraft
      solarGroup.updateMatrixWorld(true);

      // Smooth click-to-zoom lerp onto Sun, planet, moon, spacecraft, or full Solar System
      let goalScale = defaultScale;
      if (focusedCraftNode) {
        goalScale = focusedCraftNode.sp.focusScale || 18;
        focusedCraftNode.root.getWorldPosition(tmpCraftWorld);
        focusLocal.copy(tmpCraftWorld);
        solarGroup.worldToLocal(focusLocal);
        const cosX = Math.cos(solarTiltX);
        const sinX = Math.sin(solarTiltX);
        const sx = focusLocal.x * goalScale;
        const sy = focusLocal.y * goalScale;
        const sz = focusLocal.z * goalScale;
        const ry = sy * cosX - sz * sinX;
        const rz = sy * sinX + sz * cosX;
        focusGoalPos.set(-sx, -ry, -1.35 - rz);
      } else if (focusedMoonNode && planetPosMap[focusedMoonNode.parentName]) {
        goalScale = Math.min(24, Math.max(9.5, 0.23 / focusedMoonNode.radius));
        if (focusedMoonNode.parentName === "Earth" && earthPivot) {
          focusLocal.copy(earthPivot.position).add(focusedMoonNode.mesh.position);
        } else {
          const pv = planetPosMap[focusedMoonNode.parentName].vis;
          focusLocal
            .copy(focusedMoonNode.mesh.position)
            .applyAxisAngle(zAxisVec, focusedMoonNode.tiltDeg * DEG)
            .add({ x: pv.x, y: pv.y, z: pv.z });
        }
        const cosX = Math.cos(solarTiltX);
        const sinX = Math.sin(solarTiltX);
        const sx = focusLocal.x * goalScale;
        const sy = focusLocal.y * goalScale;
        const sz = focusLocal.z * goalScale;
        const ry = sy * cosX - sz * sinX;
        const rz = sy * sinX + sz * cosX;
        focusGoalPos.set(-sx, -ry, -1.35 - rz);
      } else if (state.focusTarget && (state.focusTarget === "Sun" || planetPosMap[state.focusTarget])) {
        goalScale = FOCUS_SCALES[state.focusTarget] || 2.6;
        if (state.focusTarget === "Sun") {
          focusLocal.set(0, 0, 0);
        } else {
          const pv = planetPosMap[state.focusTarget].vis;
          focusLocal.set(pv.x, pv.y, pv.z);
        }
        // Transform local scaled point under rotation.x = solarTiltX so target sits at world (0, 0, -1.35)
        const cosX = Math.cos(solarTiltX);
        const sinX = Math.sin(solarTiltX);
        const sx = focusLocal.x * goalScale;
        const sy = focusLocal.y * goalScale;
        const sz = focusLocal.z * goalScale;
        const ry = sy * cosX - sz * sinX;
        const rz = sy * sinX + sz * cosX;
        focusGoalPos.set(-sx, -ry, -1.35 - rz);
      } else {
        focusGoalPos.copy(defaultPos);
      }

      const lerpAlpha = 1 - Math.exp(-dt * 4.5);
      solarGroup.scale.setScalar(solarGroup.scale.x + (goalScale - solarGroup.scale.x) * lerpAlpha);
      solarGroup.position.lerp(focusGoalPos, lerpAlpha);

      // Sync world matrices and project Classic Observatory vector DOM labels (zero lag)
      solarGroup.updateMatrixWorld(true);
      const curScale = solarGroup.scale.x;

      sunMesh.getWorldPosition(worldPosTmp);
      projectLabel(sunLabelEl, worldPosTmp, 0.34 * curScale, state.focusTarget === "Sun" ? 12 : 8, state.showLabels, state.focusTarget === "Sun");

      planetNodes.forEach(({ el, pivot, labelEl }) => {
        pivot.getWorldPosition(worldPosTmp);
        const isFocused = state.focusTarget === el.name;
        const clearance = (el.hasRings === "uranus" ? el.radius * 1.82 : el.radius * 1.15) * curScale;
        projectLabel(labelEl, worldPosTmp, clearance, isFocused ? 12 : 7, state.showLabels, isFocused);
      });

      cometNodes.forEach(({ pivot, cLabelEl }) => {
        pivot.getWorldPosition(worldPosTmp);
        projectLabel(cLabelEl, worldPosTmp, 0.06 * curScale, 6, state.showLabels && state.showComets, false);
      });

      moonNodes.forEach((mn) => {
        const showMoon = state.showLabels && activeParentPlanet === mn.parentName;
        if (showMoon) {
          const isFocused = state.focusTarget === mn.name;
          mn.mesh.getWorldPosition(worldPosTmp);
          projectLabel(mn.labelEl, worldPosTmp, mn.radius * curScale, isFocused ? 10 : 5, true, isFocused);
        } else {
          mn.labelEl.classList.remove("visible", "is-focused");
        }
      });

      craftNodes.forEach((cn) => {
        const sp = cn.sp;
        const isFocused = state.focusTarget === sp.name;
        const isDeep = !sp.parent;
        const hostMatches =
          sp.parent &&
          (state.focusTarget === sp.parent ||
            activeParentPlanet === sp.parent ||
            (sp.parent === "Moon" && state.focusTarget === "Moon") ||
            (sp.parent === "Titan" && state.focusTarget === "Titan"));
        const showCraftLabel =
          state.showLabels &&
          state.showSpacecraft &&
          (isFocused || (isDeep && (state.focusTarget === "" || state.tourMode === "spacecraft")) || hostMatches);
        if (showCraftLabel) {
          cn.root.getWorldPosition(worldPosTmp);
          projectLabel(cn.labelEl, worldPosTmp, sp.scale * 1.15 * curScale, isFocused ? 12 : 6, true, isFocused);
        } else {
          cn.labelEl.classList.remove("visible", "is-focused");
        }
      });

      if (t - lastHudUpdate > 0.15) {
        if (solarDateVal) solarDateVal.textContent = formatUtcTimestamp(state.simTimeMs);
        if (infoLive && state.focusTarget) {
          if (focusedCraftNode) {
            const sp = focusedCraftNode.sp;
            if (sp.mode === "interstellar") {
              const ltHours = (focusedCraftNode.curAU * 499.005) / 3600.0;
              infoLive.textContent = `${focusedCraftNode.curAU.toFixed(2)} AU from Sun · ${ltHours.toFixed(1)} light-hours one-way`;
            } else if (sp.mode === "heliocentric") {
              infoLive.textContent = `${focusedCraftNode.curAU.toFixed(3)} AU from Sun · Live heliocentric orbit`;
            } else if (sp.mode === "surface") {
              infoLive.textContent = `${sp.parent} surface · ${Math.abs(sp.latDeg).toFixed(2)}°${sp.latDeg >= 0 ? "N" : "S"}, ${Math.abs(sp.lonDeg).toFixed(2)}°${sp.lonDeg >= 0 ? "E" : "W"}`;
            } else if (sp.mode === "l2") {
              infoLive.textContent = `Sun–Earth L2 · 1.5M km anti-sunward · Shield sun-locked`;
            } else {
              infoLive.textContent = `${sp.parent} orbit · phase ${focusedCraftNode.curAngleDeg.toFixed(1)}° · ${sp.incDeg.toFixed(1)}° incl`;
            }
          } else if (focusedMoonNode) {
            const angDeg = focusedMoonNode.curAngleDeg || 0;
            const dirLabel = focusedMoonNode.spec && focusedMoonNode.spec.chaoticTumble
              ? "Chaotic tumble"
              : (focusedMoonNode.periodDays < 0 ? "Retrograde" : "Prograde");
            infoLive.textContent = `${focusedMoonNode.distKm} from ${focusedMoonNode.parentName} · orbital angle ${angDeg.toFixed(1)}° · ${dirLabel}`;
          } else if (state.focusTarget === "Sun") {
            infoLive.textContent = "G2V Star · 0.000 AU · Live Solar Center";
          } else if (planetPosMap[state.focusTarget]) {
            const { el, posAU } = planetPosMap[state.focusTarget];
            const lon = ((Math.atan2(posAU.yEcl, posAU.xEcl) * 180 / Math.PI) + 360) % 360;
            infoLive.textContent = `${posAU.rAU.toFixed(3)} AU from Sun · lon ${lon.toFixed(1)}° · tilt ${el.tiltDeg.toFixed(1)}°`;
          }
        }
        lastHudUpdate = t;
      }
    },
  };
}

function buildObsidianGallery(w, h) {
  const sc = new THREE.Scene();
  sc.background = new THREE.Color(0x070709);
  sc.fog = new THREE.FogExp2(0x070709, 0.12);

  const depth = 6.5;
  const room = createRoomBox(
    w, h, depth,
    () => createGridTexture({ bg: "#101116", line: "#3a352c", subLine: "rgba(218,178,102,0.10)", cells: 4, lineWidth: 3 }),
    0xbfc0c8,
    0x0c0a08
  );
  sc.add(room);

  // Warm museum lighting + cool rim
  sc.add(new THREE.AmbientLight(0x404452, 0.45));
  const key = new THREE.PointLight(0xffd79a, 22, 14, 1.5);
  key.position.set(0, h * 0.38, -1.6);
  sc.add(key);
  const backLight = new THREE.PointLight(0x66aaff, 16, 14, 1.5);
  backLight.position.set(-w * 0.3, -h * 0.1, -4.4);
  sc.add(backLight);
  const frontFill = new THREE.DirectionalLight(0xfff0dc, 1.1);
  frontFill.position.set(1.8, 1.4, 3.0);
  sc.add(frontFill);

  // Architectural columns you can physically lean around!
  const colMat = new THREE.MeshStandardMaterial({ color: 0x16171d, roughness: 0.32, metalness: 0.65 });
  const colPositions = [
    [-w * 0.32, -1.2],
    [w * 0.32, -1.2],
    [-w * 0.32, -3.4],
    [w * 0.32, -3.4],
  ];
  colPositions.forEach(([cx, cz]) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, h, 24), colMat);
    col.position.set(cx, 0, cz);
    sc.add(col);
  });

  // Pedestal + gold sculpture hidden partly behind depth
  const ped = new THREE.Mesh(
    new THREE.BoxGeometry(0.68, 0.56, 0.68),
    new THREE.MeshStandardMaterial({ color: 0x14151a, roughness: 0.28, metalness: 0.5 })
  );
  ped.position.set(0, -h * 0.5 + 0.28, -2.0);
  sc.add(ped);

  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf4c868, metalness: 0.94, roughness: 0.14 });
  const knot = new THREE.Mesh(new THREE.TorusKnotGeometry(0.32, 0.085, 128, 20), goldMat);
  knot.position.set(0, -0.05, -2.0);
  sc.add(knot);

  // Foreground crystal shard hovering slightly out in front of the glass
  const crystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.16, 0),
    new THREE.MeshStandardMaterial({
      color: 0xdff6ff,
      emissive: 0x2a6d8a,
      emissiveIntensity: 0.3,
      metalness: 0.25,
      roughness: 0.06,
      transparent: true,
      opacity: 0.86,
    })
  );
  crystal.scale.set(0.75, 1.45, 0.75);
  crystal.position.set(0.0, 0.05, 0.42);
  sc.add(crystal);

  // Hidden neon accent orb tucked behind the left column — visible when you lean right!
  const secretOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.20, 32, 24),
    new THREE.MeshStandardMaterial({ color: 0x4ef0ff, emissive: 0x1cc8ff, emissiveIntensity: 1.4, roughness: 0.15 })
  );
  secretOrb.position.set(-w * 0.32, 0.12, -2.2);
  sc.add(secretOrb);

  // Dust motes
  const dCount = 180;
  const dPos = new Float32Array(dCount * 3);
  for (let i = 0; i < dCount; i++) {
    dPos[i * 3] = (Math.random() - 0.5) * (w * 0.92);
    dPos[i * 3 + 1] = (Math.random() - 0.5) * (h * 0.9);
    dPos[i * 3 + 2] = -5.8 + Math.random() * 6.4;
  }
  const dGeo = new THREE.BufferGeometry();
  dGeo.setAttribute("position", new THREE.BufferAttribute(dPos, 3));
  sc.add(new THREE.Points(dGeo, new THREE.PointsMaterial({ color: 0xf4d38c, size: 0.022, transparent: true, opacity: 0.65 })));

  return {
    scene: sc,
    update(t) {
      knot.rotation.y = t * 0.35;
      knot.rotation.x = t * 0.2;
      crystal.rotation.y = -t * 0.6;
      crystal.position.y = 0.05 + Math.sin(t * 1.15) * 0.04;
      secretOrb.position.y = 0.12 + Math.cos(t * 1.4) * 0.08;
    },
  };
}

function loadScene(sceneId) {
  if (sceneId !== "space" && state.tourActive) {
    stopGuidedTour();
  }
  state.sceneId = sceneId;
  sceneButtons.forEach((b) => b.classList.toggle("active", b.dataset.scene === sceneId));
  if (solarControls) solarControls.classList.toggle("hidden", sceneId !== "space");
  updateInfoPane();
  activeSolarPickables = [];
  activeMoonPickables = [];
  activeCraftPickables = [];
  activeSolarGroup = null;
  if (currentScene) disposeScene(currentScene);
  clearObservatoryLabels();

  let built;
  if (sceneId === "targets") built = buildTargetBox(windowWidth, windowHeight);
  else if (sceneId === "space") built = buildSolarSystem(windowWidth);
  else if (sceneId === "gallery") built = buildObsidianGallery(windowWidth, windowHeight);
  else built = buildHoloRoom(windowWidth, windowHeight);

  currentScene = built.scene;
  sceneUpdateFn = built.update;
}

// ---------------------------------------------------------------------------
// MediaPipe FaceLandmarker Setup (with GPU -> CPU fallback)
// ---------------------------------------------------------------------------
let faceLandmarker = null;
let mediapipeLoading = null;

async function ensureFaceLandmarker() {
  if (faceLandmarker) return faceLandmarker;
  if (mediapipeLoading) return mediapipeLoading;

  mediapipeLoading = (async () => {
    updateStatus("Loading AI…", "warn", "Loading MediaPipe FaceLandmarker model…");
    const vision = await import("https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/+esm");
    const filesetResolver = await vision.FilesetResolver.forVisionTasks(
      "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.14/wasm"
    );

    const modelUrl =
      "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

    try {
      faceLandmarker = await vision.FaceLandmarker.createFromOptions(filesetResolver, {
        baseOptions: { modelAssetPath: modelUrl, delegate: "GPU" },
        runningMode: "VIDEO",
        numFaces: 1,
        minFaceDetectionConfidence: 0.45,
        minFacePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      });
      state.trackingDelegate = "GPU";
    } catch {
      faceLandmarker = await vision.FaceLandmarker.createFromOptions(filesetResolver, {
        baseOptions: { modelAssetPath: modelUrl, delegate: "CPU" },
        runningMode: "VIDEO",
        numFaces: 1,
        minFaceDetectionConfidence: 0.45,
        minFacePresenceConfidence: 0.45,
        minTrackingConfidence: 0.45,
      });
      state.trackingDelegate = "CPU";
    }
    return faceLandmarker;
  })();

  try {
    return await mediapipeLoading;
  } finally {
    mediapipeLoading = null;
  }
}

// ---------------------------------------------------------------------------
// Webcam Enumeration & Start (prefers hardware camera e.g. Vision Mini TP)
// ---------------------------------------------------------------------------
let currentStream = null;

function isVirtualCamera(label) {
  return /youcam|virtual|obs|snap|manycam|ndi|droidcam/i.test(label || "");
}

async function populateCameras(selectedId = "") {
  if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) return;
  const devices = await navigator.mediaDevices.enumerateDevices();
  const cams = devices.filter((d) => d.kind === "videoinput");

  cameraSelect.innerHTML = "";
  if (cams.length === 0) {
    const opt = document.createElement("option");
    opt.value = "";
    opt.textContent = "No camera detected";
    cameraSelect.appendChild(opt);
    return;
  }

  let bestId = selectedId;
  if (!bestId) {
    const hwCam = cams.find((c) => !isVirtualCamera(c.label));
    bestId = hwCam ? hwCam.deviceId : cams[0].deviceId;
  }

  cams.forEach((cam, idx) => {
    const opt = document.createElement("option");
    opt.value = cam.deviceId;
    opt.textContent = cam.label || `Camera ${idx + 1}`;
    if (cam.deviceId === bestId) opt.selected = true;
    cameraSelect.appendChild(opt);
  });
}

function stopWebcam() {
  if (currentStream) {
    currentStream.getTracks().forEach((t) => t.stop());
    currentStream = null;
  }
  video.srcObject = null;
  state.cameraActive = false;
  state.faceDetected = false;
  camBtn.textContent = "Enable Webcam";
  updatePreviewVisibility();
}

async function startWebcam(deviceId = "") {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    updateStatus("No Camera API", "err", "Browser blocked webcam access — using Mouse Preview mode.");
    return;
  }

  stopWebcam();
  updateStatus("Opening Cam…", "warn", "Requesting webcam permission (choose Allow)…");

  try {
    // First discover preferred hardware device if none specified and labels already available
    let chosenId = deviceId;
    if (!chosenId) {
      const existing = await navigator.mediaDevices.enumerateDevices();
      const cams = existing.filter((d) => d.kind === "videoinput");
      const visionCam = cams.find((c) => /vision mini/i.test(c.label));
      const hwCam = visionCam || cams.find((c) => c.label && !isVirtualCamera(c.label));
      if (hwCam) chosenId = hwCam.deviceId;
    }

    const constraints = {
      audio: false,
      video: chosenId
        ? { deviceId: { exact: chosenId }, width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 30, max: 60 } }
        : { facingMode: "user", width: { ideal: 640 }, height: { ideal: 360 }, frameRate: { ideal: 30, max: 60 } },
    };

    currentStream = await navigator.mediaDevices.getUserMedia(constraints);
    video.srcObject = currentStream;
    await video.play();

    const activeTrack = currentStream.getVideoTracks()[0];
    const activeSettings = activeTrack.getSettings ? activeTrack.getSettings() : {};
    await populateCameras(activeSettings.deviceId || chosenId);

    // If we didn't have labels before permission and accidentally got a virtual cam, switch to Vision Mini / hardware cam
    if (!deviceId && isVirtualCamera(activeTrack.label)) {
      const devs = await navigator.mediaDevices.enumerateDevices();
      const cams = devs.filter((d) => d.kind === "videoinput");
      const preferred = cams.find((c) => /vision mini/i.test(c.label)) || cams.find((c) => !isVirtualCamera(c.label));
      if (preferred && preferred.deviceId !== activeSettings.deviceId) {
        return startWebcam(preferred.deviceId);
      }
    }

    state.cameraActive = true;
    state.mouseMode = false;
    mouseCheck.checked = false;
    camBtn.textContent = "Restart Webcam";
    previewSource.textContent = (activeTrack.label || "Camera").slice(0, 26);
    updatePreviewVisibility();

    await ensureFaceLandmarker();
    state.lastVideoTime = -1;
    filterX.reset();
    filterY.reset();
    filterZ.reset();
    updateStatus("Searching…", "warn", `Camera active (${activeTrack.label || "Webcam"}, ${state.trackingDelegate}). Look at the screen.`);
  } catch (err) {
    stopWebcam();
    const msg = err && err.name === "NotAllowedError"
      ? "Camera permission denied — move your mouse to preview, or click Enable Webcam."
      : `Webcam error: ${(err && err.message) || err} — using Mouse Preview mode.`;
    updateStatus("Mouse Mode", "warn", msg);
  }
}

function recenter() {
  state.inspectTargetYaw = 0;
  state.inspectTargetPitch = 0;
  if (state.faceDetected || state.bridgeDetected) {
    state.centerX = state.rawX;
    state.centerY = state.rawY;
    state.centerEyeDist = Math.max(0.05, state.rawEyeDist);
    filterX.reset();
    filterY.reset();
    filterZ.reset();
    updateStatus("Tracking Face", "ok", `Recentered (${state.trackingDelegate || "Bridge"}). Move your head around!`);
  } else {
    state.mouseX = 0;
    state.mouseY = 0;
    state.eyeX = 0;
    state.eyeY = 0;
    state.eyeZ = BASE_EYE_Z;
  }
}

// ---------------------------------------------------------------------------
// Localhost Webcam Head-Tracking Bridge (powers live head tracking in Lively)
// ---------------------------------------------------------------------------
let bridgePollBusy = false;

async function pollHeadBridge() {
  if (!isLocalOrigin || !state.useWebcamBridge || state.cameraActive || state.mouseMode) {
    state.bridgeActive = false;
    state.bridgeDetected = false;
    return;
  }
  if (bridgePollBusy) return;
  bridgePollBusy = true;
  try {
    const resp = await fetch("http://127.0.0.1:8787/head", { cache: "no-store" });
    if (!resp.ok) throw new Error("bridge HTTP " + resp.status);
    const data = await resp.json();
    state.bridgeActive = Boolean(data.active);
    state.bridgeLastSeen = performance.now() * 0.001;
    if (data.detected) {
      const nowSec = performance.now() * 0.001;
      state.rawX = data.x;
      state.rawY = data.y;
      state.rawEyeDist = Math.max(0.05, data.size || 0.2);

      if (!state.bridgeDetected && state.bridgeLastFaceTime === 0) {
        state.centerX = state.rawX;
        state.centerY = state.rawY;
        state.centerEyeDist = state.rawEyeDist;
      }
      state.bridgeDetected = true;
      state.bridgeLastFaceTime = nowSec;
      state.trackingDelegate = "Desktop Bridge";

      const signX = state.mirrorX ? -1 : 1;
      const normX = (state.rawX - state.centerX) * signX;
      const normY = -(state.rawY - state.centerY);

      const targetX = normX * 4.0 * state.parallaxStrength;
      const targetY = normY * 2.8 * state.parallaxStrength;
      const ratio = Math.max(0.55, Math.min(1.85, state.rawEyeDist / Math.max(0.05, state.centerEyeDist)));
      const zDelta = (1 / ratio - 1) * 2.2 * state.depthSensitivity;
      const targetZ = Math.max(1.25, Math.min(5.6, BASE_EYE_Z + zDelta));

      state.bridgeTargetX = filterX.filter(targetX, nowSec);
      state.bridgeTargetY = filterY.filter(targetY, nowSec);
      state.bridgeTargetZ = filterZ.filter(targetZ, nowSec);
    } else if (state.bridgeDetected && (performance.now() * 0.001) - state.bridgeLastFaceTime > 1.5) {
      state.bridgeDetected = false;
    }
  } catch {
    state.bridgeActive = false;
    state.bridgeDetected = false;
  } finally {
    bridgePollBusy = false;
  }
}

setInterval(() => {
  pollHeadBridge().catch(() => {});
}, 40);

function drawPreview(landmarks) {
  if (!state.showPreview || !state.cameraActive || video.readyState < 2) return;
  const pw = previewCanvas.width;
  const ph = previewCanvas.height;

  previewCtx.save();
  previewCtx.clearRect(0, 0, pw, ph);
  if (state.mirrorX) {
    previewCtx.translate(pw, 0);
    previewCtx.scale(-1, 1);
  }
  previewCtx.drawImage(video, 0, 0, pw, ph);
  previewCtx.restore();

  if (landmarks) {
    const px = (state.mirrorX ? 1 - state.rawX : state.rawX) * pw;
    const py = state.rawY * ph;

    // Draw tracked eye-center crosshair
    previewCtx.strokeStyle = "#38e8ff";
    previewCtx.lineWidth = 2;
    previewCtx.beginPath();
    previewCtx.arc(px, py, 8, 0, Math.PI * 2);
    previewCtx.moveTo(px - 14, py); previewCtx.lineTo(px + 14, py);
    previewCtx.moveTo(px, py - 14); previewCtx.lineTo(px, py + 14);
    previewCtx.stroke();
  }
}

// ---------------------------------------------------------------------------
// UI Events & Hotkeys
// ---------------------------------------------------------------------------
camBtn.addEventListener("click", () => startWebcam(cameraSelect.value));
recenterBtn.addEventListener("click", recenter);
fsBtn.addEventListener("click", () => toggleFullscreen());

cameraSelect.addEventListener("change", () => {
  if (cameraSelect.value) startWebcam(cameraSelect.value);
});

sceneButtons.forEach((btn) => {
  btn.addEventListener("click", () => loadScene(btn.dataset.scene));
});

strengthSlider.addEventListener("input", () => {
  state.parallaxStrength = parseFloat(strengthSlider.value);
  strengthVal.textContent = `${state.parallaxStrength.toFixed(2)}×`;
});

depthSlider.addEventListener("input", () => {
  state.depthSensitivity = parseFloat(depthSlider.value);
  depthVal.textContent = `${state.depthSensitivity.toFixed(2)}×`;
});

smoothSlider.addEventListener("input", () => {
  const v = parseFloat(smoothSlider.value);
  smoothVal.textContent = `${v.toFixed(2)} Hz`;
  filterX.minCutoff = v;
  filterY.minCutoff = v;
  filterZ.minCutoff = v * 0.75;
});

mirrorCheck.addEventListener("change", () => { state.mirrorX = mirrorCheck.checked; });
previewCheck.addEventListener("change", () => {
  state.showPreview = previewCheck.checked;
  updatePreviewVisibility();
});
mouseCheck.addEventListener("change", () => {
  state.mouseMode = mouseCheck.checked;
  if (state.mouseMode) {
    updateStatus("Mouse Mode", "warn", "Move your mouse across the window to test off-axis 3D parallax.");
  }
});

hudShowBtn.addEventListener("click", () => toggleHud(true));

if (solarSpeedSelect) {
  solarSpeedSelect.addEventListener("change", () => {
    const idx = parseInt(solarSpeedSelect.value, 10);
    if (!Number.isNaN(idx)) state.solarSpeedIndex = Math.max(0, Math.min(SOLAR_SPEED_FACTORS.length - 1, idx));
  });
}

if (solarNowBtn) {
  solarNowBtn.addEventListener("click", () => {
    state.solarSpeedIndex = 0;
    state.simTimeMs = Date.now();
    if (solarSpeedSelect) solarSpeedSelect.value = "0";
    if (solarDateVal) solarDateVal.textContent = formatUtcTimestamp(state.simTimeMs);
  });
}

if (orbitsCheck) {
  orbitsCheck.addEventListener("change", () => { state.showOrbits = orbitsCheck.checked; });
}

if (labelsCheck) {
  labelsCheck.addEventListener("change", () => { state.showLabels = labelsCheck.checked; });
}

if (cometsCheck) {
  cometsCheck.addEventListener("change", () => { state.showComets = cometsCheck.checked; });
}

if (spacecraftCheck) {
  spacecraftCheck.addEventListener("change", () => { state.showSpacecraft = spacecraftCheck.checked; });
}

if (tourModeSelect) {
  tourModeSelect.addEventListener("change", () => {
    const nextMode = tourModeSelect.value === "spacecraft" ? "spacecraft" : "solar";
    if (nextMode === state.tourMode) return;
    state.tourMode = nextMode;
    state.tourIndex = 0;
    state.tourElapsed = 0;
    if (state.tourActive) {
      applyTourStop(1);
    } else {
      syncTourUI();
    }
  });
}

if (focusSelect) {
  focusSelect.addEventListener("change", () => { setFocusTarget(focusSelect.value); });
}

if (hudCloseBtn) {
  hudCloseBtn.addEventListener("click", () => toggleHud(false));
}

if (infoHideBtn) {
  infoHideBtn.addEventListener("click", () => {
    state.infoCollapsed = true;
    updateInfoPane();
  });
}

if (infoReopenChip) {
  infoReopenChip.addEventListener("click", () => {
    state.infoCollapsed = false;
    updateInfoPane();
  });
}

if (infoBackBtn) {
  infoBackBtn.addEventListener("click", () => {
    const p = infoBackBtn.dataset.parent || "";
    setFocusTarget(p);
  });
}

if (infoResetBtn) {
  infoResetBtn.addEventListener("click", () => { setFocusTarget(""); });
}

if (tourToggleBtn) {
  tourToggleBtn.addEventListener("click", () => toggleGuidedTour());
}

if (tourPrevBtn) {
  tourPrevBtn.addEventListener("click", () => stepGuidedTour(-1));
}

if (tourNextBtn) {
  tourNextBtn.addEventListener("click", () => stepGuidedTour(1));
}

if (tourStopBtn) {
  tourStopBtn.addEventListener("click", () => stopGuidedTour());
}

if (tourMoonsCheck) {
  tourMoonsCheck.addEventListener("change", () => {
    state.tourIncludeMoons = tourMoonsCheck.checked;
    if (state.tourActive) {
      const stops = getActiveTourStops();
      const parentOrSelf = state.tourIncludeMoons
        ? state.focusTarget
        : (getMoonParent(state.focusTarget) || state.focusTarget);
      const match = stops.findIndex((s) => s.target === parentOrSelf);
      if (match >= 0) {
        state.tourIndex = match;
        if (!state.tourIncludeMoons && getMoonParent(state.focusTarget)) {
          state.tourElapsed = 0;
          setFocusTarget(parentOrSelf, { fromTour: true });
        }
      } else {
        state.tourIndex = 0;
        state.tourElapsed = 0;
      }
    }
    syncTourUI();
  });
}

if (infoTourPrevBtn) {
  infoTourPrevBtn.addEventListener("click", () => stepGuidedTour(-1));
}

if (infoTourPauseBtn) {
  infoTourPauseBtn.addEventListener("click", () => toggleGuidedTour());
}

if (infoTourNextBtn) {
  infoTourNextBtn.addEventListener("click", () => stepGuidedTour(1));
}

if (infoTourStopBtn) {
  infoTourStopBtn.addEventListener("click", () => stopGuidedTour());
}

if (tourMusicCheck) {
  tourMusicCheck.addEventListener("change", () => {
    state.tourMusicEnabled = tourMusicCheck.checked;
    if (state.tourMusicEnabled) ensureTourMusicPlaying();
    else try { tourMusicAudio.pause(); } catch {}
    syncTourMuteUI();
  });
}

if (tourVoiceCheck) {
  tourVoiceCheck.addEventListener("change", () => {
    state.tourVoiceEnabled = tourVoiceCheck.checked;
    if (!state.tourVoiceEnabled) {
      stopTourVoice();
    } else if (state.tourActive && !state.tourPaused) {
      const stops = getActiveTourStops();
      const curStop = stops[state.tourIndex];
      if (curStop) scheduleTourVoice(curStop.target);
    }
    syncTourMuteUI();
  });
}

if (tourVolSlider) {
  tourVolSlider.addEventListener("input", () => {
    const v = parseFloat(tourVolSlider.value);
    if (!Number.isNaN(v)) {
      state.tourVolume = Math.max(0, Math.min(1, v));
      if (state.tourVolume > 0 && state.tourMuted) state.tourMuted = false;
      syncTourMuteUI();
    }
  });
}

if (infoTourMuteBtn) {
  infoTourMuteBtn.addEventListener("click", () => {
    state.tourMuted = !state.tourMuted;
    if (state.tourMuted) {
      stopTourVoice();
    } else {
      ensureTourMusicPlaying();
    }
    syncTourMuteUI();
  });
}

// Autoplay fallback: if tour started via ?tour=1, unlock audio on first user gesture
window.addEventListener("pointerdown", () => {
  ensureTourMusicPlaying();
}, { passive: true });

if (bridgeCheck) {
  bridgeCheck.addEventListener("change", () => {
    state.useWebcamBridge = bridgeCheck.checked;
    if (!state.useWebcamBridge) {
      state.bridgeActive = false;
      state.bridgeDetected = false;
    }
  });
}

// Click-to-zoom raycaster & drag-to-inspect 360° while zoomed into a body
const raycaster = new THREE.Raycaster();
const clickNDC = new THREE.Vector2();
let dragState = { active: false, pointerId: null, startX: 0, startY: 0, lastX: 0, lastY: 0, moved: false };
let suppressNextClick = false;

canvas.addEventListener("pointerdown", (e) => {
  if (state.sceneId !== "space" || !state.focusTarget || e.target !== canvas || e.button !== 0) return;
  dragState = {
    active: true,
    pointerId: e.pointerId,
    startX: e.clientX,
    startY: e.clientY,
    lastX: e.clientX,
    lastY: e.clientY,
    moved: false,
  };
  try { canvas.setPointerCapture(e.pointerId); } catch {}
});

canvas.addEventListener("pointermove", (e) => {
  if (!dragState.active || e.pointerId !== dragState.pointerId) return;
  const dx = e.clientX - dragState.lastX;
  const dy = e.clientY - dragState.lastY;
  dragState.lastX = e.clientX;
  dragState.lastY = e.clientY;
  if (!dragState.moved && Math.hypot(e.clientX - dragState.startX, e.clientY - dragState.startY) >= 5) {
    dragState.moved = true;
  }
  if (dragState.moved) {
    state.inspectTargetYaw += dx * 0.008;
    state.inspectTargetPitch = Math.max(-1.1, Math.min(1.1, state.inspectTargetPitch + dy * 0.006));
  }
});

function endDrag(e) {
  if (!dragState.active || (e.pointerId !== undefined && e.pointerId !== dragState.pointerId)) return;
  if (dragState.moved) suppressNextClick = true;
  try { canvas.releasePointerCapture(dragState.pointerId); } catch {}
  dragState.active = false;
  dragState.pointerId = null;
}

canvas.addEventListener("pointerup", endDrag);
canvas.addEventListener("pointercancel", endDrag);

canvas.addEventListener("click", (e) => {
  if (suppressNextClick) {
    suppressNextClick = false;
    return;
  }
  if (state.sceneId !== "space" || !activeSolarPickables.length) return;
  if (e.target !== canvas) return;
  clickNDC.x = (e.clientX / Math.max(1, window.innerWidth)) * 2 - 1;
  clickNDC.y = -((e.clientY / Math.max(1, window.innerHeight)) * 2 - 1);
  raycaster.setFromCamera(clickNDC, camera);

  // When spacecraft are visible, check spacecraft hit targets first (scoped cleanly to host/deep space)
  const activeParent = getMoonParent(state.focusTarget) || state.focusTarget;
  if (state.showSpacecraft && activeCraftPickables.length > 0) {
    const scopedCraft = activeCraftPickables.filter((c) => {
      if (c.userData.isDeepSpace) return state.focusTarget === "" || state.tourMode === "spacecraft" || c.userData.focusName === state.focusTarget;
      return c.userData.parentHost === state.focusTarget || c.userData.parentHost === activeParent;
    });
    if (scopedCraft.length > 0) {
      const cHits = raycaster.intersectObjects(scopedCraft, false);
      if (cHits.length > 0 && cHits[0].object.userData.focusName) {
        setFocusTarget(cHits[0].object.userData.focusName);
        return;
      }
    }
  }

  // When zoomed into a planet or one of its moons, check its moons first for smooth 2-level zoom
  if (activeParent && activeMoonPickables.length > 0) {
    const scopedMoons = activeMoonPickables.filter((m) => m.userData.parentPlanet === activeParent);
    if (scopedMoons.length > 0) {
      const mHits = raycaster.intersectObjects(scopedMoons, false);
      if (mHits.length > 0 && mHits[0].object.userData.focusName) {
        setFocusTarget(mHits[0].object.userData.focusName);
        return;
      }
    }
  }

  const hits = raycaster.intersectObjects(activeSolarPickables, false);
  if (hits.length > 0 && hits[0].object.userData.focusName) {
    setFocusTarget(hits[0].object.userData.focusName);
  } else {
    stepBackFocus();
  }
});

window.addEventListener("mousemove", (e) => {
  state.mouseX = (e.clientX / window.innerWidth) * 2 - 1;
  state.mouseY = -((e.clientY / window.innerHeight) * 2 - 1);
});

const urlParams = new URLSearchParams(window.location.search);
let isWallpaperMode = urlParams.get("wallpaper") === "1" || urlParams.get("hud") === "0";
let wallpaperModeInitialized = false;

function toggleHud(forceVisible) {
  const isHidden = forceVisible !== undefined ? !forceVisible : !hud.classList.contains("hidden");
  hud.classList.toggle("hidden", isHidden);
  // Always keep the compact HUD chip accessible (whisper-subtle in wallpaper mode) so mouse clicks always work
  hudShowBtn.classList.toggle("visible", isHidden);
  if (infoPane) infoPane.classList.toggle("hud-collapsed", isHidden);
  syncInfoReopenChip();
}

function enableWallpaperMode() {
  isWallpaperMode = true;
  document.body.classList.add("wallpaper-mode");
  if (wallpaperModeInitialized) return;
  wallpaperModeInitialized = true;
  state.showPreview = false;
  previewCheck.checked = false;
  updatePreviewVisibility();
  toggleHud(false);
}

// ---------------------------------------------------------------------------
// Multi-Monitor Fullscreen Picker (Window Management API in Chromium)
// ---------------------------------------------------------------------------
let availableScreens = [];

async function refreshScreens(requestPermission = false) {
  if (!("getScreenDetails" in window)) return;
  try {
    if (!requestPermission && navigator.permissions && navigator.permissions.query) {
      const p = await navigator.permissions.query({ name: "window-management" }).catch(() => null);
      if (p && p.state !== "granted") {
        if (screenBtn && !isWallpaperMode) screenBtn.style.display = "inline-block";
        return;
      }
    }
    const details = await window.getScreenDetails();
    availableScreens = Array.from(details.screens || []);
    if (screenSelect && availableScreens.length > 0) {
      screenSelect.innerHTML = "";
      availableScreens.forEach((s, i) => {
        const opt = document.createElement("option");
        opt.value = String(i);
        const tag = s.isPrimary ? "Primary" : "Secondary";
        const label = s.label || `Display ${i + 1}`;
        opt.textContent = `${i + 1}: ${label} (${s.width}×${s.height} ${tag})`;
        if (s === details.currentScreen) opt.selected = true;
        screenSelect.appendChild(opt);
      });
    }
    const showPicker = availableScreens.length >= 2 && !isWallpaperMode;
    if (screenField) screenField.style.display = showPicker ? "block" : "none";
    if (screenBtn) screenBtn.style.display = "none";
  } catch {
    if (screenField) screenField.style.display = "none";
  }
}

if (screenBtn) {
  screenBtn.addEventListener("click", () => refreshScreens(true));
}

function toggleFullscreen() {
  if (!document.fullscreenElement) {
    const idx = screenSelect && screenSelect.value !== "" ? parseInt(screenSelect.value, 10) : -1;
    const chosenScreen = idx >= 0 && availableScreens[idx] ? availableScreens[idx] : null;
    const opts = chosenScreen ? { screen: chosenScreen } : undefined;
    document.documentElement.requestFullscreen(opts).catch(() => {
      document.documentElement.requestFullscreen().catch(() => {});
    });
  } else {
    document.exitFullscreen().catch(() => {});
  }
}

window.addEventListener("keydown", (e) => {
  if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "SELECT")) return;
  if (e.code === "Space") { e.preventDefault(); recenter(); }
  else if (e.code === "Escape") { stepBackFocus(); }
  else if (e.key === "t" || e.key === "T") { toggleGuidedTour(); }
  else if ((e.key === "m" || e.key === "M") && state.tourActive) {
    state.tourMuted = !state.tourMuted;
    if (state.tourMuted) stopTourVoice();
    else ensureTourMusicPlaying();
    syncTourMuteUI();
  }
  else if (e.code === "ArrowRight" && state.tourActive) { e.preventDefault(); stepGuidedTour(1); }
  else if (e.code === "ArrowLeft" && state.tourActive) { e.preventDefault(); stepGuidedTour(-1); }
  else if (e.key === "h" || e.key === "H") toggleHud();
  else if (e.key === "i" || e.key === "I") {
    if (state.focusTarget) {
      state.infoCollapsed = !state.infoCollapsed;
      updateInfoPane();
    }
  }
  else if (e.key === "f" || e.key === "F") toggleFullscreen();
  else if (e.key === "1") loadScene("holo");
  else if (e.key === "2") loadScene("targets");
  else if (e.key === "3") loadScene("space");
  else if (e.key === "4") loadScene("gallery");
});

function syncViewportSize() {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  if (vw <= 0 || vh <= 0) return;
  if (vw === lastW && vh === lastH) return;
  lastW = vw;
  lastH = vh;
  const aspect = vw / Math.max(1, vh);
  windowWidth = SCREEN_HEIGHT * aspect;
  windowHeight = SCREEN_HEIGHT;
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(vw, vh);
  loadScene(state.sceneId);
}

window.addEventListener("resize", syncViewportSize);

// ---------------------------------------------------------------------------
// Main Animation & Head-Tracking Loop
// ---------------------------------------------------------------------------
const clock = new THREE.Clock();
let lastFrameMs = 0;

function animate(nowMs) {
  requestAnimationFrame(animate);
  // Note: do NOT skip on document.hidden — Lively Wallpaper's WorkerW desktop layer reports
  // document.hidden === true even when visible, and Lively natively pauses WebView2 for fullscreen apps.
  syncViewportSize();
  const dt = lastFrameMs > 0 ? Math.min(0.1, Math.max(0, (nowMs - lastFrameMs) * 0.001)) : 0.016;
  lastFrameMs = nowMs;
  const tSec = nowMs * 0.001;
  const elapsed = clock.getElapsedTime();

  // 1) Process webcam frame via MediaPipe FaceLandmarker
  let activeLandmarks = null;
  if (state.cameraActive && !state.mouseMode && faceLandmarker && video.readyState >= 2) {
    if (video.currentTime !== state.lastVideoTime) {
      state.lastVideoTime = video.currentTime;
      const result = faceLandmarker.detectForVideo(video, nowMs);
      if (result && result.faceLandmarks && result.faceLandmarks.length > 0) {
        const lm = result.faceLandmarks[0];
        activeLandmarks = lm;
        const leftOuter = lm[263];
        const rightOuter = lm[33];
        const bridge = lm[168];

        state.rawX = (leftOuter.x + rightOuter.x + bridge.x) / 3;
        state.rawY = (leftOuter.y + rightOuter.y + bridge.y) / 3;
        const dx = leftOuter.x - rightOuter.x;
        const dy = leftOuter.y - rightOuter.y;
        state.rawEyeDist = Math.hypot(dx, dy);

        // Auto-calibrate center on very first detection
        if (!state.faceDetected && state.lastFaceTime === 0) {
          state.centerX = state.rawX;
          state.centerY = state.rawY;
          state.centerEyeDist = Math.max(0.05, state.rawEyeDist);
        }
        state.faceDetected = true;
        state.lastFaceTime = tSec;

        const signX = state.mirrorX ? -1 : 1;
        const normX = (state.rawX - state.centerX) * signX;
        const normY = -(state.rawY - state.centerY);

        const targetX = normX * 4.2 * state.parallaxStrength;
        const targetY = normY * 3.0 * state.parallaxStrength;

        // Relative Z distance from inter-ocular width ratio
        const ratio = Math.max(0.55, Math.min(1.85, state.rawEyeDist / Math.max(0.04, state.centerEyeDist)));
        const zDelta = (1 / ratio - 1) * 2.4 * state.depthSensitivity;
        const targetZ = Math.max(1.25, Math.min(5.6, BASE_EYE_Z + zDelta));

        state.eyeX = filterX.filter(targetX, tSec);
        state.eyeY = filterY.filter(targetY, tSec);
        state.eyeZ = filterZ.filter(targetZ, tSec);

        if (statusText.textContent !== "Tracking Face") {
          updateStatus("Tracking Face", "ok", `Live head tracking (${state.trackingDelegate}). Press Space to recenter, F for fullscreen.`);
        }
      } else if (state.faceDetected && tSec - state.lastFaceTime > 0.65) {
        state.faceDetected = false;
        updateStatus("No Face", "warn", "Step back into view of your webcam.");
      }
      drawPreview(activeLandmarks);
    }
  } else if (state.bridgeDetected && !state.mouseMode) {
    // Smooth 60fps display-rate interpolation toward One-Euro filtered bridge target
    const k = 1 - Math.exp(-dt * 18);
    state.eyeX += (state.bridgeTargetX - state.eyeX) * k;
    state.eyeY += (state.bridgeTargetY - state.eyeY) * k;
    state.eyeZ += (state.bridgeTargetZ - state.eyeZ) * k;
    if (statusText.textContent !== "Tracking Face") {
      updateStatus("Tracking Face", "ok", "Live desktop webcam bridge active. Press Space to recenter.");
    }
  } else {
    // Smooth mouse preview fallback when webcam isn't tracking
    const targetX = state.mouseX * 1.45 * state.parallaxStrength;
    const targetY = state.mouseY * 0.95 * state.parallaxStrength;
    state.eyeX += (targetX - state.eyeX) * 0.14;
    state.eyeY += (targetY - state.eyeY) * 0.14;
    state.eyeZ += (BASE_EYE_Z - state.eyeZ) * 0.08;
  }

  // 2) Update off-axis frustum & scene animation
  applyOffAxisProjection(state.eyeX, state.eyeY, state.eyeZ);
  if (sceneUpdateFn) sceneUpdateFn(elapsed, dt);

  headCoords.textContent = `x:${state.eyeX.toFixed(2)} y:${state.eyeY.toFixed(2)} z:${state.eyeZ.toFixed(2)}`;
  if (!diag.contextLost) {
    renderer.render(currentScene, camera);
    diag.frameCount++;
  }
}

// ---------------------------------------------------------------------------
// Lively Wallpaper Live Properties Hook
// ---------------------------------------------------------------------------
const SCENE_LIST = ["holo", "targets", "space", "gallery"];

window.livelyPropertyListener = function (name, val) {
  enableWallpaperMode();
  if (name === "scene") {
    const next = typeof val === "number" ? SCENE_LIST[val] : val;
    if (next && SCENE_LIST.includes(next)) loadScene(next);
  } else if (name === "solarSpeed") {
    const idx = typeof val === "number" ? val : parseInt(val, 10);
    if (!Number.isNaN(idx)) {
      state.solarSpeedIndex = Math.max(0, Math.min(SOLAR_SPEED_FACTORS.length - 1, idx));
      if (state.solarSpeedIndex === 0) state.simTimeMs = Date.now();
      if (solarSpeedSelect) solarSpeedSelect.value = String(state.solarSpeedIndex);
    }
  } else if (name === "showOrbits") {
    state.showOrbits = Boolean(val);
    if (orbitsCheck) orbitsCheck.checked = state.showOrbits;
  } else if (name === "showLabels") {
    state.showLabels = Boolean(val);
    if (labelsCheck) labelsCheck.checked = state.showLabels;
  } else if (name === "focusTarget") {
    const tName = typeof val === "number" ? (FOCUS_TARGETS[val] || "") : (val === "Full Solar System" ? "" : String(val || ""));
    setFocusTarget(tName);
  } else if (name === "showComets") {
    state.showComets = Boolean(val);
    if (cometsCheck) cometsCheck.checked = state.showComets;
  } else if (name === "showSpacecraft") {
    state.showSpacecraft = Boolean(val);
    if (spacecraftCheck) spacecraftCheck.checked = state.showSpacecraft;
  } else if (name === "tourMode") {
    const nextMode = val === 1 || val === "spacecraft" || String(val).includes("Humanity") ? "spacecraft" : "solar";
    state.tourMode = nextMode;
    state.tourIndex = 0;
    state.tourElapsed = 0;
    if (tourModeSelect) tourModeSelect.value = nextMode;
    if (state.tourActive) applyTourStop(1);
    else syncTourUI();
  } else if (name === "showHud") {
    toggleHud(Boolean(val));
  } else if (name === "guidedTour") {
    if (Boolean(val)) startGuidedTour();
    else stopGuidedTour();
  } else if (name === "tourAudio") {
    const enabled = Boolean(val);
    state.tourMuted = !enabled;
    if (!enabled) stopTourVoice();
    else ensureTourMusicPlaying();
    syncTourMuteUI();
  } else if (name === "useWebcamBridge") {
    state.useWebcamBridge = Boolean(val);
    if (bridgeCheck) bridgeCheck.checked = state.useWebcamBridge;
    if (!state.useWebcamBridge) {
      state.bridgeActive = false;
      state.bridgeDetected = false;
    }
  } else if (name === "strength") {
    const v = parseFloat(val);
    if (!Number.isNaN(v)) {
      state.parallaxStrength = v;
      strengthSlider.value = String(v);
      strengthVal.textContent = `${v.toFixed(2)}×`;
    }
  } else if (name === "depth") {
    const v = parseFloat(val);
    if (!Number.isNaN(v)) {
      state.depthSensitivity = v;
      depthSlider.value = String(v);
      depthVal.textContent = `${v.toFixed(2)}×`;
    }
  } else if (name === "mirrorX") {
    state.mirrorX = Boolean(val);
    mirrorCheck.checked = state.mirrorX;
  } else if (name === "recenter") {
    recenter();
  }
};

// ---------------------------------------------------------------------------
// Boot (supports ?wallpaper=1, ?hud=0, ?scene=..., ?strength=..., ?depth=..., ?mirror=0|1)
// ---------------------------------------------------------------------------
const qScene = urlParams.get("scene");
const initialScene = qScene && SCENE_LIST.includes(qScene) ? qScene : "space";

if (!isLocalOrigin && bridgeCheck) {
  const lbl = bridgeCheck.closest("label");
  if (lbl) lbl.style.display = "none";
  state.useWebcamBridge = false;
}

const qStrength = parseFloat(urlParams.get("strength"));
if (!Number.isNaN(qStrength)) {
  state.parallaxStrength = Math.max(0.5, Math.min(2.5, qStrength));
  strengthSlider.value = String(state.parallaxStrength);
  strengthVal.textContent = `${state.parallaxStrength.toFixed(2)}×`;
}

const qDepth = parseFloat(urlParams.get("depth"));
if (!Number.isNaN(qDepth)) {
  state.depthSensitivity = Math.max(0.0, Math.min(2.0, qDepth));
  depthSlider.value = String(state.depthSensitivity);
  depthVal.textContent = `${state.depthSensitivity.toFixed(2)}×`;
}

const qMirror = urlParams.get("mirror");
if (qMirror === "0" || qMirror === "1") {
  state.mirrorX = qMirror === "1";
  mirrorCheck.checked = state.mirrorX;
}

const qSpeed = parseInt(urlParams.get("speed"), 10);
if (!Number.isNaN(qSpeed)) {
  state.solarSpeedIndex = Math.max(0, Math.min(SOLAR_SPEED_FACTORS.length - 1, qSpeed));
  if (solarSpeedSelect) solarSpeedSelect.value = String(state.solarSpeedIndex);
}

const qOrbits = urlParams.get("orbits");
if (qOrbits === "0" || qOrbits === "1") {
  state.showOrbits = qOrbits === "1";
  if (orbitsCheck) orbitsCheck.checked = state.showOrbits;
}

const qLabels = urlParams.get("labels");
if (qLabels === "0" || qLabels === "1") {
  state.showLabels = qLabels === "1";
  if (labelsCheck) labelsCheck.checked = state.showLabels;
}

const qComets = urlParams.get("comets");
if (qComets === "0" || qComets === "1") {
  state.showComets = qComets === "1";
  if (cometsCheck) cometsCheck.checked = state.showComets;
}

const qFocus = urlParams.get("focus");
if (qFocus && FOCUS_TARGETS.includes(qFocus)) {
  state.focusTarget = qFocus;
  if (focusSelect) focusSelect.value = qFocus;
}

if (isWallpaperMode) {
  enableWallpaperMode();
} else {
  refreshScreens(false).catch(() => {});
}

loadScene(initialScene);
const qTour = urlParams.get("tour");
if (qTour === "spacecraft") {
  state.tourMode = "spacecraft";
  if (tourModeSelect) tourModeSelect.value = "spacecraft";
}
syncTourUI();
if (qTour === "1" || qTour === "solar" || qTour === "spacecraft") {
  startGuidedTour();
}
updateStatus("Mouse Mode", "warn", "Starting webcam automatically… (move mouse anytime to preview).");
requestAnimationFrame(animate);
reportDebug("boot");
setTimeout(() => reportDebug("post_boot_1500ms"), 1500);
populateCameras().catch(() => {});
startWebcam().catch(() => {});
