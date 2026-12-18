<div align="center">

![Orca Desktop Pet Hero](docs/media/hero-banner.png)

# 🐋 Orca Desktop Pet

**Always-on-top Liquid Glass desktop companion connected live to your [Orca](https://github.com/stablyai/orca) AI agent chats.**

16 original 3D animated mascots · 5 live desktop states · 14 Liquid Glass & architectural UI themes · Drag-Tuck physics · Zero native C++ builds.

</div>

---

## ✨ Live Demo

<div align="center">

### Live 3D Poses & Drag-Tuck Physics
![Live 3D Mascot Poses & Drag-Tuck](docs/media/demo-animations.gif)

*Reacts automatically to your active Orca chat: **Idle**, **Working**, **Waiting for approval**, **Celebrate!** when a turn finishes, and **Drag** with auto-tucking glass panels while you move the pet.*

### 14 Themes on Right-Click (`6 Liquid Glass Tints + 8 Architectural UI Themes`)
![14 Live UI Themes](docs/media/demo-themes.gif)

</div>

---

## 🎯 Key Features

- **Live Two-Way Orca CLI Bridge:** Connects directly to your local Orca app via official `orca agent list`, `orca agent read`, and `orca agent send` (with `--now` steer toggle and strict `accepted` receipt validation).
- **Zero Accidental Mis-Sends:** Draft-pinning & target invalidation guard ensures unsent drafts never silently retarget to another chat if a session disappears.
- **16 Original 3D Animated Mascots (+ Classic Claudino):** Modeled in Blender 5.3, rigged and animated across 5 seamless transparent RGBA loops (`idle`, `working`, `waiting`, `celebrate`, `drag`).
- **14 Curated UI Themes:** Switch live without closing the menu between **6 Liquid Glass tints** (`Spatial`, `Obsidian`, `Clear`, `Aurora`, `Sakura`, `Amber`) and **8 distinct architectural themes** (`Fluted Prism Glass`, `Liquid Chrome`, `Frosted Ice Bento`, `Cyber-HUD Tactical`, `Cozy Cloud`, `Arcane Grimoire`, `16-Bit Pixel RPG`, `Swiss Leica Hardware`).
- **Right-Click Control Center:** Live **Pet Size (`S · M · L · XL` up to native 192px)**, live theme switcher, mascot gallery, chat target picker, and panel toggle.
- **Smart Click-Through & Multi-Monitor DPI Lock:** Empty transparent areas pass clicks straight through to your apps/games; DIP-anchored `setBounds` prevents Windows fractional-DPI window growth during dragging.
- **Global Hotkey (`Ctrl+Shift+O`):** Focus the floating quick-chat capsule from anywhere on Windows.

---

## 🐾 16 Original 3D Animated Mascots

<div align="center">

![16 Original 3D Animated Mascots](docs/media/mascots-gallery.png)

</div>

| Theme | Mascots |
| :--- | :--- |
| **Cozy** | `Mochi` (cloud-kitten) · `Luma` (star-fox) · `Pebble` (mushroom frog) · `Boba` (red panda) |
| **Sci-Fi & Cyberpunk** | `Kuro-09` (cyber-panther) · `Nova-Bit` (cyber-fairy) · `Volt` (CRT robot) · `Astra` (nebula baby orca) |
| **Fantasy & Mythic** | `Nyx` (crystal dragon) · `Hana` (nine-tail kitsune) · `Gloom` (shadow mage) · `Solis` (phoenix hatchling) |
| **Pixel & Quirky** | `Orca-Byte` (glasses baby orca) · `Sakura-Drop` (crystal slime) · `Shiba-Ronin` (samurai shiba) · `Bonsai-Bot` (terracotta golem) |

---

## 🎨 Architectural UI Themes & Controls

<div align="center">

![8 Architectural UI Themes](docs/media/themes-gallery.png)

![Controls Showcase](docs/media/controls-showcase.png)

</div>

---

## 🚀 Quick Start

### Prerequisites
- **[Orca](https://github.com/stablyai/orca)** installed and running locally (`orca` CLI available on `PATH` or `ORCA_CLI_COMMAND`)
- **Node.js 18+**

### Install & Run
```bash
git clone https://github.com/onderaktas54/orca-desktop-pet.git
cd orca-desktop-pet
npm install
npm start
```

On **Windows**, you can also double-click `start-pet.cmd` from Explorer to launch it cleanly without a console window.

### Controls & Shortcuts
| Action | Effect |
| :--- | :--- |
| **Drag pet** | Move anywhere across monitors (speech bubble & chat dock tuck into the pet while moving) |
| **Right-click pet** | Open the **Control Center** (`S / M / L / XL` size, 14 themes, mascot & chat pickers) |
| **Hover pet** | Reveal glossy glass droplet buttons (`✦` mascots, `▾` collapse/expand, `×` quit) |
| **Click `●` on chat pill** | Open the Liquid Glass **Target Chat Picker** |
| **Click `⚡`** | Toggle `--now` steer mode to interrupt a busy agent turn |
| **`Ctrl + Shift + O`** | Expand and focus the chat input from anywhere on your desktop |

---

## 🧩 Adding Your Own Custom Mascot

Drop a folder under `assets/pets/<your-mascot>/` containing `manifest.json`, `thumb.png` (`192×192` RGBA), and horizontal transparent RGBA sprite strips (`idle.png`, `working.png`, `waiting.png`, `celebrate.png`, `drag.png`):

```json
{
  "id": "my-pet",
  "name": "My Pet",
  "theme": "custom",
  "frameWidth": 192,
  "frameHeight": 192,
  "states": {
    "idle":      { "file": "idle.png",      "frames": 8, "fps": 8 },
    "working":   { "file": "working.png",   "frames": 8, "fps": 12 },
    "waiting":   { "file": "waiting.png",   "frames": 8, "fps": 8 },
    "celebrate": { "file": "celebrate.png", "frames": 8, "fps": 12 },
    "drag":      { "file": "drag.png",      "frames": 4, "fps": 10 }
  },
  "thumb": "thumb.png"
}
```

Click **`✦`** on the pet to pick it live — no restart required!

---

## 🔒 Architecture & Privacy
- **100% Local:** Talks only to your local Orca CLI (`orca agent list/read/send`) — no telemetry, no external servers, no cloud dependencies.
- **Standalone Companion App:** Runs as an independent transparent Electron overlay so your pet floats over *every* app (browsers, IDEs, Blender, games), without modifying Orca's installed host binaries.

## 📄 License
MIT License — see [LICENSE](LICENSE). Optional fallback `Claudino` sprite (`assets/pet.webp`) is credited to [stablyai/orca](https://github.com/stablyai/orca) (MIT License, Copyright © 2026 Lovecast Inc.).
