# Head-Tracked 3D Solar System

![Head-Tracked 3D Solar System](assets/solar-system-observatory.jpg)

A real-time **off-axis 3D window** (Kooima / Johnny Lee generalized perspective projection) powered by your webcam and **real JPL J2000 orbital mechanics** — turning any flat monitor into a physical portal into the live Solar System.

Move your head left, right, up, down, or closer to peek behind planets, around Saturn's rings, across Earth's rotating cloud layer, and through glowing sun-opposed comet tails — no VR headset or 3D glasses required.

---

## ✨ Highlights

- **True Off-Axis Perspective Projection** — The screen plane sits locked at `z = 0`; the asymmetric camera frustum updates every frame so planets recede deep inside your monitor while foreground objects float *in front of the glass*.
- **Live Real-Time JPL J2000 Orbits & Sidereal Rotations (100% Offline)** — Pure JavaScript Newton-Raphson Keplerian solver computing live heliocentric 3D `(x, y, z)` positions, inclinations, eccentricities, and axial tilts for all **8 planets (Mercury → Neptune)**, plus physically accurate **relative sidereal rotation rates** (GMST-locked Earth, retrograde Venus & Uranus, 9h 55m Jupiter) tied to simulation time.
- **17 Iconic Solar System Moons (Real Spacecraft Imagery)** — Earth's **Moon** (LRO + bump map), Mars's **Phobos & Deimos**, Jupiter's 4 **Galilean moons** (**Io, Europa, Ganymede, Callisto** in real 1:2:4 Laplace resonance), Saturn's **Enceladus, Rhea, Titan** *(Cassini surface map beneath super-rotating golden clouds + haze halo)*, **Hyperion** *(non-tidally-locked chaotic tumbler!)*, & **Iapetus**, Uranus's vertical-plane **Miranda, Ariel, Titania & Oberon**, and Neptune's retrograde **Triton** — orbit rings and mini labels fade in when zoomed into a planet, and **clicking any moon zooms right up to it** with its parent planet looming behind.
- **Two Voiced Guided Tours (`T`) — Solar System & Humanity in Space** — Switch between the **27-stop Solar System Tour** (Sun, 8 planets, 17 moons — or 10-stop planets-only) and the **16-stop Humanity in Space Tour** featuring custom 3D models & real relative positions for **15 iconic spacecraft** (**ISS, Tiangong, Hubble, JWST at Sun–Earth L2, Apollo 11, Perseverance, Curiosity, Parker Solar Probe, OSIRIS-APEX, Juno, Europa Clipper, Huygens on Titan, New Horizons, Voyager 1 & Voyager 2**). Complete with ***"Cosmic Emptiness"*** auto-ducking soundtrack, **43 custom ElevenLabs narrations**, spacecraft/planet dossiers, and `?tour=solar` / `?tour=spacecraft` embed support.
- **Classic Observatory Vector Labels** — Crisp 3D-projected HTML/DOM astronomical typography (`Cinzel` with classic serif fallback), fine hairline stems, and clickable planet/moon/Sun names that stay razor-sharp at every zoom level.
- **Slide-Out Vital Statistics Dossier** — Clicking any planet, moon, or the Sun smoothly slides out a Classic Observatory info pane right alongside the HUD with diameter, gravity, mass, temperature, orbital/rotation period, distance, atmosphere, discovery notes, quick-jump moon chips, and `← Back` / `× Full System` navigation (`I` toggles the dossier; `☰ HUD` in the top-left corner opens/closes controls cleanly on desktop).
- **Real NASA / Spacecraft Surface Textures** — Includes local mission maps (SDO, MESSENGER, Magellan, Blue Marble, LRO, Viking/MRO, Cassini, Voyager 2):
  - Topographic **bump relief** on Mercury, Venus, Earth, Moon, and Mars
  - **Earth** with glossy oceans / matte continents (`roughnessMap`), a **separate rotating translucent cloud layer**, and soft atmospheric limb glow
  - **Saturn** & **Uranus** with real translucent RGBA ring maps
  - **4K 360° Milky Way sky dome** sitting behind the 3D parallax starfield
  - Instant procedural texture fallback if any image fails to load
- **3D Comets with Sun-Opposed Tails** — **1P/Halley** (real retrograde eccentric orbit) and **C/2026 A1** (active inner-system visitor) with dynamically oriented cyan **ion tails**, curved warm-gold **dust tails**, wake particles, and distance-scaled intensity.
- **Click-to-Zoom Two-Level Focus** — Click any planet, moon, or the Sun to smoothly glide into close-up (`z ≈ -1.35`) with live orbital telemetry. Press **`Esc`** or click empty space to step back one level (moon → parent planet → full Solar System).
- **4 Switchable 3D Scenes (`1`–`4`)** — `Holo Room`, `Target Box`, `Solar System` *(default)*, and `Obsidian Gallery`.
- **Smooth One-Euro Head-Tracking** — Runs natively in browsers via MediaPipe `FaceLandmarker` (GPU with CPU fallback), plus an optional **auto-releasing OpenCV + YuNet desktop bridge** for **Lively Wallpaper** that frees your webcam whenever you launch a fullscreen game, Streamlabs, OBS, or a video-call app.

---

## 🚀 Quick Start

### 1. Instant Browser Experience (Any HTTPS Host)
Download **`HeadTracked_3D_Solar_System_Web.zip`** from the [**Latest Release**](https://github.com/ArcaneDomain/head-tracked-3d-solar-system/releases/latest) (or host `index.html`, `app.js`, `vendor/three.module.js`, `textures/`, and `CREDITS.txt` on GitHub Pages, Cloudflare Pages, Netlify, or your own HTTPS site).

1. Open the page in Chrome, Brave, Edge, or Firefox over **HTTPS** (or `localhost`).
2. Click **Allow** for webcam access *(or move your mouse to preview)*.
3. Press **`F`** for fullscreen and **`Space`** to recenter.

### 2. Lively Wallpaper (Windows 11 — 1-Drag Install)
1. Install [**Lively Wallpaper**](https://www.rocksdanister.com/lively/) (free & open-source).
2. Download **`HeadTracked_3D_Solar_System_Lively.zip`** from the [**Latest Release**](https://github.com/ArcaneDomain/head-tracked-3d-solar-system/releases/latest).
3. Drag the `.zip` straight into Lively Wallpaper.
4. Right-click the wallpaper in Lively → **Customize** to switch scenes, focus planets, toggle **Orbit Paths / Planet Labels / Comets & Tails**, or switch between **Real-Time (`Now`)** and **Time-Lapse** (`1 Hour/s` → `1 Month/s`).

> Mouse parallax works immediately out of the box inside Lively! Want live **webcam head-tracking directly on your desktop wallpaper** too? Run the optional local bridge below.
>
> **Stability tip:** Set Windows **Settings → Personalization → Background** to **Picture** or **Solid color** (not **Slideshow**). Every time Windows Slideshow advances, `explorer.exe` destroys and recreates `WorkerW`, which forces Lively Wallpaper to reset and reload.

### 3. macOS (Browser & Plash Live Wallpaper)
- **Browser (recommended):** Open the hosted HTTPS page (or unpack `HeadTracked_3D_Solar_System_Web.zip` and run `python3 -m http.server 8787`) in Chrome, Brave, Edge, Arc, or Safari. Live **FaceTime camera head-tracking**, both voiced Guided Tours, and all 3D features run natively on Apple Silicon and Intel Macs.
- **Live Desktop Wallpaper on macOS:** Install free open-source **[Plash](https://sindresorhus.com/plash)**, run `bash launch_mac_linux.sh` in this folder to start the local server + **AVFoundation** webcam bridge, and add `http://127.0.0.1:8787/?wallpaper=1` in Plash *(or point Plash directly at your hosted HTTPS URL for mouse parallax without running Python)*.

### 4. Optional Cross-Platform Desktop Webcam Bridge (Windows / macOS / Linux)
Because desktop wallpaper hosts (like Lively's WebView2 or Plash) don't display a camera permission prompt, this repo ships a lightweight localhost-only (`127.0.0.1:8787`) Python bridge using **OpenCV + YuNet** eye-landmark detection (`DSHOW`/`MSMF` on Windows, `AVFoundation` on macOS, `V4L2` on Linux):

```powershell
# Windows
git clone https://github.com/ArcaneDomain/head-tracked-3d-solar-system.git
cd head-tracked-3d-solar-system
python -m venv .venv
.venv\Scripts\pip install -r requirements.txt
.\Launch_HeadTrack_3D.bat
```

```bash
# macOS / Linux
git clone https://github.com/ArcaneDomain/head-tracked-3d-solar-system.git
cd head-tracked-3d-solar-system
bash launch_mac_linux.sh
```

- **Auto-releases your webcam automatically** (100% game-agnostic!) whenever **any fullscreen Direct3D game** or presentation mode starts on Windows (via `SHQueryUserNotificationState`), whenever common streaming/video-call apps (`OBS`, `Streamlabs`, `XSplit`, `Zoom`, `Teams`, `Webex`, `FaceTime`) are running, when no client polls for >12s, or when you uncheck **Desktop Webcam Head-Tracking**. Add extra process names via `HEADTRACK_PAUSE_APPS` (comma-separated).
- Includes a **self-healing capture watchdog** across platform backends (`DSHOW`/`MSMF`, `AVFOUNDATION`, `V4L2`).

---

## 🖥️ Multi-Monitor / Choose Your Screen

- **In Lively Wallpaper:** Click the **Monitor icon** in Lively's top-right toolbar to pick *Selected Screen Only*, *Span Across Screens*, or *Duplicate Same Wallpaper* — or run **`Select_Lively_Screen.bat`** to list your connected monitors and move the wallpaper to a specific display (`1`, `2`, etc.) with one key press.
- **In the Browser (Chrome / Edge / Brave):** Click **Display** in the HUD *(shown when multi-screen management is supported)* and pick which monitor opens fullscreen when you press **`F`** or **Full**.

---

## 🎮 Controls & Shortcuts

| Control | Action |
|---|---|
| **Click any planet, moon, or Sun** | Two-level zoom (System → Planet → Moon) with slide-out vital stats |
| **Drag while zoomed in** | Smooth 360° surface inspection (dark/far side, poles) |
| **`Esc`** or click empty space | Step back one level (Moon → Planet → Full Solar System) |
| **`T`** / **`←`** / **`→`** / **`M`** | Start/pause **Guided Tour**, step stops, and mute/unmute audio |
| **`I`** | Collapse / reopen the vital-statistics info pane |
| **`☰ HUD`** / **`H`** | Show / hide the HUD controls (subtle corner tab in Lively Wallpaper) |
| **`1` – `4`** | Switch scenes (`Holo Room`, `Target Box`, `Solar System`, `Obsidian`) |
| **`Space`** | Recenter head-tracking origin |
| **`F`** | Toggle fullscreen *(strongest floating-glass illusion)* |

---

## 🔒 Privacy

All webcam processing happens **100% locally on your own device** (either in-browser via MediaPipe WASM/WebGL or via `127.0.0.1:8787` on loopback only). No camera frames or tracking data are ever uploaded or sent anywhere. Public web deployments automatically hide the desktop bridge toggle and make **zero** localhost requests.

---

## 🙏 Credits & License

- **Planetary Texture Maps:** NASA / JPL / USGS mission imagery packaged via Planet Pixel Emporium / [`jeromeetienne/threex.planets`](https://github.com/jeromeetienne/threex.planets) — see [`CREDITS.txt`](CREDITS.txt).
- **3D Engine:** [Three.js](https://threejs.org/) (MIT, bundled locally in `vendor/three.module.js`).
- **In-Browser Tracking:** [MediaPipe Tasks Vision](https://developers.google.com/mediapipe) (Apache 2.0).
- **Orbital Math:** JPL / E.M. Standish J2000 Keplerian Elements (1800–2050 AD).
- **Guided Tour Audio:** Soundtrack *"Cosmic Emptiness"* by Arcane Domain; 43 observatory narrations (27 Solar System + 16 Spacecraft) generated via [ElevenLabs](https://elevenlabs.io/) — see [`CREDITS.txt`](CREDITS.txt).
- **License:** [MIT](LICENSE) © 2026 Arcane Domain.
