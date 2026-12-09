"use strict";
// Hi-Fi RUSH / Orbitals inspired 2D comic renderer:
// High-contrast bright warm floors vs dark 2.5D ink-bordered walls,
// heartbeat beat-pulse (no distracting wall EQ bars), dungeon fog-of-war mask, and 6 puzzle props.

const INK = "#121728";
const CREAM = "#fff6db";
const CYAN = "#2be4c7";
const ORANGE = "#ff5e3a";
const GOLD = "#ffd83d";
const PINK = "#ff3c83";
const NAVY = "#1b2540";
const TILE = 64;

const canvas = document.querySelector("canvas");
const g = canvas.getContext("2d");

let { fogPattern, halftonePattern } = (() => {
  // 1) Dungeon Default Style Fog Mask Tile (dark subterranean comic stone + crosshatch + halftone)
  const fc = document.createElement("canvas");
  fc.width = TILE;
  fc.height = TILE;
  const fg = fc.getContext("2d");
  fg.fillStyle = "#101626";
  fg.fillRect(0, 0, TILE, TILE);
  fg.fillStyle = "#151d33";
  fg.fillRect(2, 2, 28, 28);
  fg.fillRect(34, 2, 28, 28);
  fg.fillRect(16, 34, 30, 28);
  fg.fillRect(0, 34, 14, 28);
  fg.fillRect(48, 34, 16, 28);
  fg.strokeStyle = "#090d18";
  fg.lineWidth = 2;
  fg.strokeRect(1, 1, TILE - 2, TILE - 2);
  fg.beginPath();
  fg.moveTo(0, 32); fg.lineTo(TILE, 32);
  fg.moveTo(32, 0); fg.lineTo(32, 32);
  fg.moveTo(15, 32); fg.lineTo(15, 64);
  fg.moveTo(47, 32); fg.lineTo(47, 64);
  fg.stroke();
  fg.strokeStyle = "rgba(43, 228, 199, 0.045)";
  fg.lineWidth = 1.2;
  for (let i = -TILE; i < TILE * 2; i += 10) {
    fg.beginPath();
    fg.moveTo(i, 0);
    fg.lineTo(i + TILE, TILE);
    fg.stroke();
  }
  fg.fillStyle = "rgba(255, 246, 219, 0.04)";
  for (let y = 6; y < TILE; y += 12) {
    for (let x = 6; x < TILE; x += 12) {
      fg.beginPath();
      fg.arc(x + ((y / 12) % 2 ? 4 : 0), y, 1.3, 0, Math.PI * 2);
      fg.fill();
    }
  }

  // 2) Ben-Day Halftone overlay
  const hc = document.createElement("canvas");
  hc.width = 10;
  hc.height = 10;
  const hg = hc.getContext("2d");
  hg.fillStyle = "rgba(18, 23, 40, 0.22)";
  hg.beginPath();
  hg.arc(2.5, 2.5, 1.4, 0, Math.PI * 2);
  hg.arc(7.5, 7.5, 1.4, 0, Math.PI * 2);
  hg.fill();

  return {
    fogPattern: g.createPattern(fc, "repeat"),
    halftonePattern: g.createPattern(hc, "repeat")
  };
})();

function box(x, y, w, h, fill, r = 0, stroke = "", line = 2.4) {
  g.beginPath();
  g.roundRect(x, y, w, h, Math.max(0, Math.min(r, w / 2, h / 2)));
  g.fillStyle = fill;
  g.fill();
  if (stroke) {
    g.strokeStyle = stroke;
    g.lineWidth = line;
    g.stroke();
  }
}

function dot(x, y, r, fill, stroke = "", line = 2) {
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fillStyle = fill;
  g.fill();
  if (stroke) {
    g.lineWidth = line;
    g.strokeStyle = stroke;
    g.stroke();
  }
}

function label(str, x, y, size = 14, color = INK, align = "center", weight = 900, strokeColor = "", strokeW = 0) {
  g.textAlign = align;
  g.textBaseline = "middle";
  g.font = weight + " " + size + "px " + (window.springLaneFont || '"Microsoft YaHei","PingFang SC",system-ui,sans-serif');
  if (strokeColor && strokeW > 0) {
    g.lineJoin = "round";
    g.lineWidth = strokeW;
    g.strokeStyle = strokeColor;
    g.strokeText(str, x, y);
  }
  g.fillStyle = color;
  g.fillText(str, x, y);
}

function poly(points, fill, stroke = "", width = 2) {
  g.beginPath();
  points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
  g.closePath();
  if (fill) {
    g.fillStyle = fill;
    g.fill();
  }
  if (stroke) {
    g.lineWidth = width;
    g.strokeStyle = stroke;
    g.lineJoin = "round";
    g.stroke();
  }
}

function star(x, y, r, fill, stroke = "", lw = 2) {
  const pts = Array.from({ length: 10 }, (_, i) => [
    x + Math.cos((i * Math.PI) / 5 - Math.PI / 2) * r * (i % 2 ? 0.46 : 1),
    y + Math.sin((i * Math.PI) / 5 - Math.PI / 2) * r * (i % 2 ? 0.46 : 1)
  ]);
  poly(pts, fill, stroke, lw);
}

function comicBurst(x, y, rx, ry, spikes, fill, stroke = INK, lw = 2.6) {
  const pts = [];
  for (let i = 0; i < spikes * 2; i++) {
    const a = (i / (spikes * 2)) * Math.PI * 2;
    const m = i % 2 ? 0.68 : 1.05;
    pts.push([x + Math.cos(a) * rx * m, y + Math.sin(a) * ry * m]);
  }
  poly(pts, fill, stroke, lw);
}

// Comic stylized treasures
function toy(k, x, y, a = 0, scale = 1, fx = null) {
  const t = treasures[k];
  const w = t.w, h = t.h;
  const flash = fx && fx.flash ? fx.flash : 0;
  const ratio = fx && typeof fx.ratio === "number" ? fx.ratio : 0;
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.scale(scale, scale);

  if (flash > 0.05) {
    const auraColor = k === 7 ? ORANGE : (k === 8 || k === 11) ? GOLD : CYAN;
    g.save();
    g.globalAlpha = Math.min(1, flash * 0.78);
    dot(0, 0, Math.max(w, h) * 0.56 + flash * 6, "transparent", auraColor, 3.2);
    star(-w * 0.44, -h * 0.44, 4.5 + flash * 3, auraColor, INK, 1.2);
    star(w * 0.44, h * 0.44, 4 + flash * 2.5, CREAM, INK, 1.1);
    g.restore();
  }

  if (k === 1 || k === 5) {
    dot(0, 0, w * 0.49, t.color, INK, 2.8);
    g.save();
    g.beginPath();
    g.arc(0, 0, w * 0.45, 0, Math.PI * 2);
    g.clip();
    poly([[-w, 4], [w, -10], [w, h], [-w, h]], k === 5 ? "#f58220" : "#8946d6");
    poly([[-w, -2], [w, -16], [w, -10], [-w, 4]], CREAM, INK, 1.5);
    g.restore();
    star(6, -3, w * 0.21, CREAM, INK, 1.6);
    dot(-w * 0.2, -h * 0.22, w * 0.08, "#ffffff");
  } else if (k === 6) {
    dot(0, 0, w * 0.48, "#1e2742", INK, 2.8);
    dot(0, 0, w * 0.38, "transparent", "#354875", 1.8);
    dot(0, 0, w * 0.29, "transparent", CYAN, 1.4);
    dot(0, 0, w * 0.20, PINK, INK, 2);
    dot(0, 0, w * 0.06, CREAM, INK, 1.4);
    poly([[-w * 0.32, -w * 0.12], [-w * 0.14, -w * 0.34], [-w * 0.06, -w * 0.28], [-w * 0.24, -w * 0.06]], "rgba(255,255,255,0.55)");
  } else if (k === 2) {
    poly([[-40, -8], [-26, -18], [16, -16], [42, 0], [16, 16], [-26, 18], [-40, 8]], ORANGE, INK, 2.8);
    poly([[-28, -15], [-39, -22], [-37, -6], [-22, -6]], CYAN, INK, 2);
    poly([[-28, 15], [-39, 22], [-37, 6], [-22, 6]], CYAN, INK, 2);
    dot(9, 0, 9.5, CREAM, INK, 2.2);
    dot(9, 0, 5, "#2be4c7");
    poly([[-14, -14], [14, -14], [14, -9], [-14, -9]], "rgba(255,255,255,0.4)");
  } else if (k === 7) {
    // 蹦迪炸弹 (Disco Bomb)
    box(-6, -26, 12, 8, GOLD, 2, INK, 2);
    g.beginPath();
    g.moveTo(0, -26);
    g.quadraticCurveTo(9, -34, 15, -28);
    g.strokeStyle = CREAM;
    g.lineWidth = 3;
    g.stroke();
    dot(0, 2, 21, "#263357", INK, 2.8);
    box(-19, -3, 38, 9, ORANGE, 4, INK, 1.8);
    label("♪", 0, 2, 16, GOLD);
    star(15, -28, 5.5 + flash * 4.5, flash > 0.2 ? GOLD : ORANGE, INK, 1.4);
  } else if (k === 8) {
    // 蓄能水晶 (Charge Crystal — color climbs Cyan -> Mint-Gold -> Gold!)
    const fillCol = ratio >= 0.75 ? GOLD : ratio >= 0.35 ? "#8cf7b8" : CYAN;
    const pts = [[0, -24], [19, -8], [19, 10], [0, 24], [-19, 10], [-19, -8]];
    poly(pts, fillCol, INK, 2.8);
    poly([[0, -21], [12, -7], [0, 2], [-12, -7]], "rgba(255,255,255,0.52)");
    poly([[0, 2], [16, 9], [0, 21], [-16, 9]], "rgba(18,23,40,0.20)");
    star(0, -6, 5 + flash * 2.5, CREAM, INK, 1.2);
  } else if (k === 9) {
    // 疾风滑板 (Beat Dash Skateboard)
    for (const wx of [-22, 22]) {
      for (const wy of [-12, 12]) {
        box(wx - 5, wy - 4, 10, 8, CREAM, 3, INK, 2);
      }
    }
    box(-38, -11, 76, 22, CYAN, 10, INK, 2.8);
    box(-26, -3, 52, 6, ORANGE, 3, INK, 1.5);
    label("»", 0, 0, 17, CREAM, "center", 950, INK, 2.5);
  } else if (k === 10) {
    // 弹簧节拍蛙 (Spring Beat Frog)
    box(-14, 10, 28, 10, ORANGE, 4, INK, 2.2);
    box(-10, 5, 20, 6, GOLD, 2, INK, 1.8);
    box(-22, -10, 44, 22, "#5df29a", 11, INK, 2.8);
    dot(-12, -13, 8, CREAM, INK, 2.4);
    dot(12, -13, 8, CREAM, INK, 2.4);
    dot(-12, -13, 3.2, INK);
    dot(12, -13, 3.2, INK);
    dot(-14, 1, 3.5, PINK);
    dot(14, 1, 3.5, PINK);
    g.beginPath();
    g.arc(0, 1, 8, 0.2, Math.PI - 0.2);
    g.strokeStyle = INK;
    g.lineWidth = 2.2;
    g.stroke();
  } else if (k === 11) {
    // 鎏金节拍钟 (Gilded Beat Clock)
    dot(-18, -22, 8.5, ORANGE, INK, 2.4);
    dot(18, -22, 8.5, ORANGE, INK, 2.4);
    box(-5, -31, 10, 8, GOLD, 3, INK, 2);
    dot(0, 1, 28, GOLD, INK, 2.8);
    dot(0, 1, 20, CREAM, INK, 2.2);
    g.strokeStyle = INK;
    g.lineWidth = 2.6;
    g.lineCap = "round";
    g.beginPath();
    g.moveTo(0, 1); g.lineTo(0, -11);
    g.moveTo(0, 1); g.lineTo(9, 5);
    g.stroke();
    label("♪", -10, 10, 11, PINK);
  } else {
    box(-w / 2, -h / 2, w, h, t.color, 7, INK, 2.8);
    if (k === 0) {
      box(-w / 2 + 4, -h / 2 + 3, 14, h - 6, ORANGE, 3, INK, 1.8);
      label("⚡", 11, 1, 20, INK);
    } else if (k === 3) {
      box(-30, -17, 60, 23, CREAM, 4, INK, 2);
      dot(-15, -6, 5.5, INK);
      dot(15, -6, 5.5, INK);
      box(-17, 11, 34, 5, INK, 2);
    } else if (k === 4) {
      box(-20, -30, 40, 33, INK, 5);
      box(-16, -26, 32, 24, "#9ef7c8", 2);
      label("✦", 0, -14, 17, INK);
      label("+", -11, 16, 21, INK);
      dot(12, 14, 5.5, ORANGE, INK, 1.8);
    }
  }
  g.restore();
}

function drawConduits(maze, clock, pulse, minX, minY, maxX, maxY) {
  for (const c of maze.conduits) {
    const active = c.active();
    const pts = c.points;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      if (Math.max(ax, bx) < minX || Math.min(ax, bx) > maxX ||
          Math.max(ay, by) < minY || Math.min(ay, by) > maxY) continue;
      const mx = Math.floor((ax + bx) * 0.5), my = Math.floor((ay + by) * 0.5);
      const tA = maze.idx(Math.floor(ax), Math.floor(ay));
      const tB = maze.idx(Math.floor(bx), Math.floor(by));
      const tM = maze.idx(mx, my);
      if (!maze.explored[tA] && !maze.explored[tB] && !maze.explored[tM]) continue;

      g.save();
      g.lineCap = "round";
      g.lineJoin = "round";
      g.beginPath();
      g.moveTo(ax * TILE, ay * TILE);
      g.lineTo(bx * TILE, by * TILE);
      g.strokeStyle = INK;
      g.lineWidth = 9;
      g.stroke();
      g.strokeStyle = active ? c.color : "#6e788f";
      g.lineWidth = 4.5;
      g.stroke();
      if (active) {
        g.setLineDash([7, 9]);
        g.lineDashOffset = -clock * 44;
        g.strokeStyle = "#ffffff";
        g.lineWidth = 2.4 + pulse * 1.1;
        g.stroke();
      }
      g.restore();
    }
  }
}

// High-contrast 2.5D Comic Wall Tile with clean Heartbeat Pulse (ZERO equalizer bars!)
function drawWallTile(maze, tx, ty, pulse, hLevel = 0, hEnergy = 0) {
  const wx = tx * TILE;
  const wy = ty * TILE;
  const isFloor = (x, y) => x >= 0 && y >= 0 && x < maze.W && y < maze.H && maze.cells[maze.idx(x, y)] !== 0;

  const floorS = isFloor(tx, ty + 1);
  const floorN = isFloor(tx, ty - 1);
  const floorW = isFloor(tx - 1, ty);
  const floorE = isFloor(tx + 1, ty);

  const facadeH = floorS ? 22 : 0;
  const topH = TILE - facadeH;

  // Deep dark slate-navy solid wall top cap (high contrast against warm cream floors!)
  g.fillStyle = "#1b233b";
  g.fillRect(wx, wy, TILE, topH);

  // Clean subtle architectural bevel plate with gentle heartbeat expand on beat
  const hb = pulse * (1.8 + hEnergy * 1.4);
  g.fillStyle = "#232f50";
  g.fillRect(wx + 6 - hb * 0.5, wy + 6 - hb * 0.5, TILE - 12 + hb, Math.max(4, topH - 12 + hb));
  // Subtle pulse rim inside top cap
  if (pulse > 0.08) {
    g.strokeStyle = hLevel >= 3
      ? `rgba(255, 216, 61, ${0.14 + pulse * 0.34})`
      : hLevel >= 2
        ? `rgba(255, 118, 72, ${0.13 + pulse * 0.30})`
        : `rgba(43, 228, 199, ${0.12 + pulse * 0.28})`;
    g.lineWidth = 1.6;
    g.strokeRect(wx + 7 - hb * 0.4, wy + 7 - hb * 0.4, TILE - 14 + hb * 0.8, Math.max(4, topH - 14 + hb * 0.8));
  }

  // South-facing 2.5D wall facade (clean cel-shaded slate masonry, NO interactive-looking bars)
  if (floorS) {
    const fy = wy + topH;
    g.fillStyle = (tx + ty) % 2 ? "#2b4675" : "#33538a";
    g.fillRect(wx, fy, TILE, facadeH);
    // Crisp top bevel rim that breathes gently with the beat
    g.fillStyle = pulse > 0.42 ? (hLevel >= 2 ? "#ffe37a" : "#85c7ff") : "#5e97d6";
    g.fillRect(wx, fy, TILE, 3.5);
    // Deep cel shadow band at bottom edge
    g.fillStyle = "#182848";
    g.fillRect(wx, fy + facadeH - 6, TILE, 6);
    // Simple architectural seam line
    g.fillStyle = "#223961";
    g.fillRect(wx + 8, fy + 9, TILE - 16, 2);
  }

  // Bold 4px comic ink perimeter outline along EVERY edge bordering walkable floor!
  g.strokeStyle = "#0b0f1c";
  g.lineWidth = 4;
  g.lineCap = "square";
  g.beginPath();
  if (floorN) { g.moveTo(wx, wy + 1.5); g.lineTo(wx + TILE, wy + 1.5); }
  if (floorS) { g.moveTo(wx, wy + TILE - 1.5); g.lineTo(wx + TILE, wy + TILE - 1.5); }
  if (floorW) { g.moveTo(wx + 1.5, wy); g.lineTo(wx + 1.5, wy + TILE); }
  if (floorE) { g.moveTo(wx + TILE - 1.5, wy); g.lineTo(wx + TILE - 1.5, wy + TILE); }
  g.stroke();
}

function drawGate(gate, pulse) {
  const wx = gate.x * TILE;
  const wy = gate.y * TILE;
  const closed = 1 - gate.anim;
  if (closed <= 0.04) {
    box(wx + 4, wy + 24, 8, 16, gate.color, 3, INK, 2);
    box(wx + TILE - 12, wy + 24, 8, 16, gate.color, 3, INK, 2);
    return;
  }
  const barW = (TILE - 12) * 0.5 * closed;
  g.save();
  g.globalAlpha = 0.25 + pulse * 0.2;
  box(wx + 6, wy + 16, TILE - 12, 32, gate.color, 6);
  g.restore();

  box(wx + 4, wy + 12, barW + 4, 38, gate.color, 5, INK, 2.8);
  box(wx + TILE - 8 - barW, wy + 12, barW + 4, 38, gate.color, 5, INK, 2.8);
  if (closed > 0.65) {
    if (gate.kind === "bossDoor") {
      box(wx + 12, wy + 17, TILE - 24, 28, INK, 6, GOLD, 2);
      label("🔒 BOSS", wx + TILE * 0.5, wy + 31.5, 9.5, GOLD);
    } else if (gate.kind === "shortcut") {
      box(wx + 14, wy + 19, TILE - 28, 24, INK, 6, gate.color, 1.8);
      label("捷径", wx + TILE * 0.5, wy + 31.5, 10, gate.color);
    } else {
      dot(wx + TILE * 0.5, wy + 31, 11, INK);
      label(gate.channel === 0 ? "A" : "B", wx + TILE * 0.5, wy + 32, 12, gate.color);
    }
  }
}

function drawLaser(laser, beatIdx, beatFrac, pulse) {
  const wx = laser.x * TILE;
  const wy = laser.y * TILE;
  const step = ((beatIdx + laser.phase) % 4 + 4) % 4;
  const active = step < 2;
  const warning = step === 3 && beatFrac > 0.45;
  const cx = wx + TILE * 0.5;
  const cy = wy + TILE * 0.5;

  if (laser.axis === "h") {
    box(wx + 2, cy - 10, 12, 20, "#243559", 4, INK, 2.4);
    box(wx + TILE - 14, cy - 10, 12, 20, "#243559", 4, INK, 2.4);
    dot(wx + 8, cy, 4, active ? laser.color : "#4c648f", INK, 1.5);
    dot(wx + TILE - 8, cy, 4, active ? laser.color : "#4c648f", INK, 1.5);
  } else {
    box(cx - 10, wy + 2, 20, 12, "#243559", 4, INK, 2.4);
    box(cx - 10, wy + TILE - 14, 20, 12, "#243559", 4, INK, 2.4);
    dot(cx, wy + 8, 4, active ? laser.color : "#4c648f", INK, 1.5);
    dot(cx, wy + TILE - 8, 4, active ? laser.color : "#4c648f", INK, 1.5);
  }

  g.save();
  if (active) {
    const jitter = Math.sin(performance.now() * 0.05) * 2.5;
    g.lineCap = "round";
    g.beginPath();
    if (laser.axis === "h") {
      g.moveTo(wx + 12, cy);
      g.lineTo(cx, cy + jitter);
      g.lineTo(wx + TILE - 12, cy);
    } else {
      g.moveTo(cx, wy + 12);
      g.lineTo(cx + jitter, cy);
      g.lineTo(cx, wy + TILE - 12);
    }
    g.strokeStyle = INK;
    g.lineWidth = 13 + pulse * 3;
    g.stroke();
    g.strokeStyle = laser.color;
    g.lineWidth = 7 + pulse * 2.5;
    g.stroke();
    g.strokeStyle = "#ffffff";
    g.lineWidth = 2.5;
    g.stroke();
  } else {
    g.setLineDash([5, 6]);
    g.beginPath();
    if (laser.axis === "h") {
      g.moveTo(wx + 14, cy);
      g.lineTo(wx + TILE - 14, cy);
    } else {
      g.moveTo(cx, wy + 14);
      g.lineTo(cx, wy + TILE - 14);
    }
    g.strokeStyle = warning ? ORANGE : "rgba(18, 23, 40, 0.32)";
    g.lineWidth = warning ? 3.2 : 2;
    g.stroke();
  }
  g.restore();

  box(cx - 18, wy + 3, 36, 10, INK, 5);
  for (let i = 0; i < 4; i++) {
    const isNow = i === step;
    const isDanger = i < 2;
    const c = isNow ? "#ffffff" : isDanger ? laser.color : "#395075";
    dot(cx - 11 + i * 7.4, wy + 8, isNow ? 3.2 : 2.2, c);
  }
}

function drawEnergyCore(core, pulse) {
  const cx = core.rx * TILE;
  const cy = core.ry * TILE;
  const s = 40;
  box(cx - s / 2 + 3, cy - s / 2 + 7, s, s, "rgba(18,23,40,0.42)", 9);
  box(cx - s / 2, cy - s / 2 - 4, s, s, core.solved ? GOLD : "#ff8938", 9, INK, 3);
  box(cx - s / 2 + 4, cy - s / 2 - 1, s - 8, s - 14, core.solved ? "#fff59e" : "#ffd83d", 6, INK, 2);
  dot(cx, cy - 7, 8 + pulse * 2.2, core.solved ? CYAN : "#ffffff", INK, 2.2);
  label("⚡", cx, cy - 6, 13, INK);
}

// Draw Mirror Laser Puzzle Props (Emitter, Beam, Mirrors, Receiver, Reward Chest)
function drawMirrorPuzzle(mp, maze, pulse) {
  // 1) Laser Beam along traced path
  if (mp.beam && mp.beam.length >= 2) {
    g.save();
    g.lineCap = "round";
    g.lineJoin = "round";
    g.beginPath();
    mp.beam.forEach(([bx, by], idx) => (idx ? g.lineTo(bx * TILE, by * TILE) : g.moveTo(bx * TILE, by * TILE)));
    g.strokeStyle = INK;
    g.lineWidth = 9;
    g.stroke();
    g.strokeStyle = mp.solved ? GOLD : CYAN;
    g.lineWidth = 4.5 + pulse * 2;
    g.stroke();
    g.strokeStyle = "#ffffff";
    g.lineWidth = 1.8;
    g.stroke();
    g.restore();
  }

  // 2) Emitter turret
  if (maze.explored[maze.idx(mp.emitter.x, mp.emitter.y)]) {
    const ex = (mp.emitter.x + 0.5) * TILE, ey = (mp.emitter.y + 0.5) * TILE;
    dot(ex, ey + 6, 17, "rgba(18,23,40,0.35)");
    box(ex - 16, ey - 16, 32, 32, "#243559", 8, INK, 2.8);
    box(ex + 6, ey - 7, 14, 14, CYAN, 4, INK, 2);
    dot(ex, ey, 6, GOLD, INK, 1.8);
  }

  // 3) Receiver photocell
  if (maze.explored[maze.idx(mp.receiver.x, mp.receiver.y)]) {
    const rx = (mp.receiver.x + 0.5) * TILE, ry = (mp.receiver.y + 0.5) * TILE;
    dot(rx, ry + 6, 17, "rgba(18,23,40,0.35)");
    dot(rx, ry, 18 + (mp.solved ? pulse * 4 : 0), mp.solved ? GOLD : "#243559", INK, 2.8);
    dot(rx, ry, 10, mp.solved ? CYAN : PINK, INK, 2);
    label("◎", rx, ry + 0.5, 13, INK);
  }

  // 4) Rotatable 45° Mirrors
  for (const m of mp.mirrors) {
    if (!maze.explored[maze.idx(m.x, m.y)]) continue;
    const mx = (m.x + 0.5) * TILE, my = (m.y + 0.5) * TILE;
    dot(mx, my + 8, 17, "rgba(18,23,40,0.35)");
    dot(mx, my, 16, "#364b75", INK, 2.6);
    g.save();
    g.translate(mx, my);
    g.rotate(m.type === 0 ? -Math.PI / 4 : Math.PI / 4);
    box(-19, -5, 38, 10, CYAN, 4, INK, 2.6);
    box(-14, -2, 28, 4, "#ffffff", 2);
    g.restore();
  }

  // 5) Vault Chest unlocked by Receiver
  if (maze.explored[maze.idx(mp.chest.x, mp.chest.y)]) {
    const cx = (mp.chest.x + 0.5) * TILE, cy = (mp.chest.y + 0.5) * TILE;
    box(cx - 16, cy - 12, 32, 24, mp.solved ? "#384e78" : GOLD, 6, INK, 2.6);
    label(mp.solved ? "✓" : "🔒", cx, cy + 1, 13, mp.solved ? CYAN : INK);
  }
}

// Draw 3-Node Lights-Out Circuit Puzzle
function drawLightPuzzle(lp, maze, pulse) {
  // Draw connecting floor cables between nodes
  const n0 = lp.nodes[0], n1 = lp.nodes[1], n2 = lp.nodes[2];
  if (maze.explored[maze.idx(n1.x, n1.y)]) {
    g.save();
    g.strokeStyle = INK;
    g.lineWidth = 6;
    g.beginPath();
    g.moveTo((n0.x + 0.5) * TILE, (n0.y + 0.5) * TILE);
    g.lineTo((n1.x + 0.5) * TILE, (n1.y + 0.5) * TILE);
    g.lineTo((n2.x + 0.5) * TILE, (n2.y + 0.5) * TILE);
    g.stroke();
    g.strokeStyle = lp.solved ? GOLD : CYAN;
    g.lineWidth = 2.5;
    g.stroke();
    g.restore();
  }

  for (const nd of lp.nodes) {
    if (!maze.explored[maze.idx(nd.x, nd.y)]) continue;
    const nx = (nd.x + 0.5) * TILE, ny = (nd.y + 0.5) * TILE;
    const on = nd.on;
    box(nx - 20, ny - 20, 40, 40, "#1c2642", 10, INK, 2.6);
    dot(nx, ny, 13 + (on ? pulse * 2 : 0), on ? CYAN : "#33456b", INK, 2.4);
    label(on ? "ON" : "•", nx, ny + 0.5, on ? 10 : 14, on ? INK : "#8ca6cf");
  }

  if (maze.explored[maze.idx(lp.chest.x, lp.chest.y)]) {
    const cx = (lp.chest.x + 0.5) * TILE, cy = (lp.chest.y + 0.5) * TILE;
    box(cx - 16, cy - 12, 32, 24, lp.solved ? "#384e78" : PINK, 6, INK, 2.6);
    label(lp.solved ? "✓" : "⚡", cx, cy + 1, 13, lp.solved ? CYAN : CREAM);
  }
}

function drawPylon(p, pulse, clock) {
  const cx = (p.x + 0.5) * TILE;
  const cy = (p.y + 0.5) * TILE;
  const activeBoost = p.lit ? 1 : p.pulse;
  if (activeBoost > 0.05) {
    g.save();
    g.globalAlpha = 0.35 + activeBoost * 0.45;
    dot(cx, cy + 4, 24 + pulse * 4 + p.pulse * 8, "transparent", p.color, 3.2);
    g.restore();
  }
  dot(cx, cy + 12, 18, "rgba(18,23,40,0.42)");
  box(cx - 16, cy - 4, 32, 20, "#243559", 7, INK, 2.6);
  const bob = Math.sin(clock * 4 + p.id) * 1.5 - pulse * 2.2 - p.pulse * 6;
  box(cx - 14, cy - 24 + bob, 28, 30, p.lit ? p.color : "#394f7a", 7, INK, 2.6);
  box(cx - 10, cy - 20 + bob, 20, 18, p.lit || p.pulse > 0.2 ? CREAM : p.color, 5, INK, 2);
  label(p.symbol, cx, cy - 10 + bob, 14, INK);
}

function drawConsole(con, pulse) {
  const cx = (con.x + 0.5) * TILE;
  const cy = (con.y + 0.5) * TILE;
  dot(cx, cy + 12, 20, "rgba(18,23,40,0.38)");
  box(cx - 20, cy - 15, 40, 30, "#28395e", 8, INK, 2.6);
  box(cx - 16, cy - 11, 32, 16, INK, 4);
  if (con.solved) {
    label("SYNC!", cx, cy - 3, 10, CYAN);
  } else if (con.revealed) {
    con.seq.forEach((pid, idx) => {
      const py = con.pylons[pid];
      const sx = cx - 9 + idx * 9;
      const done = idx < con.step;
      const demoing = con.demoIndex === idx;
      dot(sx, cy - 3, demoing ? 5 : 3.8, done ? "#ffffff" : py.color);
    });
  } else {
    label("♪ ?", cx, cy - 3, 11, GOLD);
  }
  if (con.revealed && !con.solved) {
    box(cx - 32, cy - 40 - pulse * 2, 64, 21, CREAM, 6, INK, 2.4);
    con.seq.forEach((pid, idx) => {
      const py = con.pylons[pid];
      const sx = cx - 20 + idx * 20;
      const done = idx < con.step;
      dot(sx, cy - 29.5 - pulse * 2, 8, done ? "#8da3ba" : py.color, INK, 1.8);
      label(done ? "✓" : py.symbol, sx, cy - 29 - pulse * 2, 10, INK);
    });
  }
}

function drawFlipSwitch(sw, pulse) {
  const cx = (sw.x + 0.5) * TILE;
  const cy = (sw.y + 0.5) * TILE;
  const color = sw.state === 0 ? CYAN : ORANGE;
  dot(cx, cy + 10, 19, "rgba(18,23,40,0.38)");
  box(cx - 19, cy - 6, 38, 22, "#243559", 7, INK, 2.8);
  dot(cx - 9, cy + 5, 4.2, sw.state === 0 ? CYAN : "#33476e", INK, 1.6);
  dot(cx + 9, cy + 5, 4.2, sw.state === 1 ? ORANGE : "#33476e", INK, 1.6);
  const ang = (sw.anim - 0.5) * 1.15;
  const hx = cx + Math.sin(ang) * 19;
  const hy = cy - 4 - Math.cos(ang) * 19;
  g.save();
  g.lineCap = "round";
  g.beginPath();
  g.moveTo(cx, cy - 2);
  g.lineTo(hx, hy);
  g.strokeStyle = INK;
  g.lineWidth = 8;
  g.stroke();
  g.strokeStyle = CREAM;
  g.lineWidth = 3.6;
  g.stroke();
  g.restore();
  dot(hx, hy, 8 + pulse * 1.5, color, INK, 2.5);
  dot(hx - 2, hy - 2, 2.5, "#ffffff");
}

function drawContainer(ctr, pulse, clock) {
  const cx = (ctr.x + 0.5) * TILE;
  const cy = (ctr.y + 0.5) * TILE;
  const hasHidden = ctr.slots.some((s) => s.state === "hidden" || s.state === "searching");
  const hasRevealed = ctr.slots.some((s) => s.state === "revealed");
  const allTaken = !hasHidden && !hasRevealed;
  const bounce = allTaken ? 0 : pulse * 2.5;

  // Ground shadow
  g.save();
  g.beginPath();
  g.ellipse(cx, cy + 15, 19, 9, 0, 0, Math.PI * 2);
  g.fillStyle = "rgba(18, 23, 40, 0.44)";
  g.fill();
  g.restore();

  if (allTaken) {
    box(cx - 18, cy - 8, 36, 22, "#2a3958", 6, INK, 2.4);
    box(cx - 14, cy - 4, 28, 12, "#192238", 4);
    label("空", cx, cy + 2, 10, "#7b91b8");
    return;
  }

  if (ctr.kind === "toolBox") {
    // Teal-blue metal toolbox with handle & yellow latch
    box(cx - 11, cy - 23 - bounce, 22, 8, "#294066", 4, INK, 2.2);
    box(cx - 20, cy - 16 - bounce, 40, 28, "#3a98b8", 7, INK, 2.8);
    box(cx - 20, cy - 16 - bounce, 40, 11, "#62c5e3", 6, INK, 2.4);
    box(cx - 5, cy - 8 - bounce, 10, 7, GOLD, 2, INK, 1.8);
  } else if (ctr.kind === "locker") {
    // Tall coral-orange street locker
    box(cx - 16, cy - 26 - bounce, 32, 40, ORANGE, 6, INK, 2.8);
    box(cx - 12, cy - 21 - bounce, 24, 30, "#ff875e", 4, INK, 2);
    for (let v = 0; v < 3; v++) box(cx - 8, cy - 17 + v * 5 - bounce, 16, 2.5, INK, 1);
    dot(cx + 7, cy + 1 - bounce, 2.6, GOLD, INK, 1.4);
  } else if (ctr.kind === "vinylCase") {
    // Hot-pink & navy DJ flight case
    box(cx - 20, cy - 18 - bounce, 40, 32, "#253357", 7, INK, 2.8);
    box(cx - 16, cy - 14 - bounce, 32, 24, PINK, 5, INK, 2.2);
    box(cx - 18, cy - 16 - bounce, 7, 7, GOLD, 2, INK, 1.5);
    box(cx + 11, cy - 16 - bounce, 7, 7, GOLD, 2, INK, 1.5);
    label("♪", cx, cy - 2 - bounce, 13, CREAM);
  } else {
    // Gold Safe
    box(cx - 19, cy - 22 - bounce, 38, 36, GOLD, 8, INK, 3);
    box(cx - 14, cy - 17 - bounce, 28, 26, "#fff296", 5, INK, 2.2);
    dot(cx, cy - 4 - bounce, 8.5, "#2b3b5e", INK, 2);
    dot(cx, cy - 4 - bounce, 3.2, CYAN);
    star(cx + 14, cy - 20 - bounce + Math.sin(clock * 5) * 2, 5.5, "#ffffff", INK, 1.5);
  }

  // Unsearched / revealed corner pip
  if (hasRevealed && !hasHidden) {
    dot(cx + 15, cy - 18 - bounce, 6.5, CYAN, INK, 1.8);
    label("!", cx + 15, cy - 17.5 - bounce, 9.5, INK);
  } else if (hasHidden) {
    dot(cx + 15, cy - 18 - bounce, 7, ctr.kind === "goldSafe" ? GOLD : CREAM, INK, 1.8);
    label("?", cx + 15, cy - 17.5 - bounce, 9.5, INK);
  }
}

function drawRhythmBox(rb, pulse, clock) {
  const cx = (rb.x + 0.5) * TILE;
  const cy = (rb.y + 0.5) * TILE;
  if (rb.opened) {
    box(cx - 15, cy - 6, 30, 17, "#293959", 5, INK, 2.2);
    label("OPEN", cx, cy + 2.5, 8, "#7e96bd");
    return;
  }
  const bounce = pulse * 4;
  dot(cx, cy + 14, 17, "rgba(18,23,40,0.42)");
  box(cx - 18, cy - 18 - bounce, 36, 32, PINK, 8, INK, 2.8);
  box(cx - 14, cy - 14 - bounce, 28, 13, GOLD, 4, INK, 2);
  dot(cx, cy + 3 - bounce, 7.2, CYAN, INK, 2);
  label("♪", cx, cy + 3.5 - bounce, 11, INK);
  star(cx + 14, cy - 18 - bounce + Math.sin(clock * 6) * 2, 5.5, GOLD, INK, 1.5);
}

function drawExitSign(sign, pulse) {
  const cx = (sign.x + 0.5) * TILE;
  const cy = (sign.y + 0.5) * TILE;
  g.save();
  g.translate(cx, cy);
  g.rotate(Math.atan2(sign.dy, sign.dx) + Math.PI / 2);
  poly([[0, -14 - pulse * 2], [11, 4], [4, 4], [4, 12], [-4, 12], [-4, 4], [-11, 4]], CYAN, INK, 2.2);
  g.restore();
}

function drawStasisTrap(trap, pulse, clock, stasisActive) {
  const cx = (trap.x + 0.5) * TILE;
  const cy = (trap.y + 0.5) * TILE;
  const cooling = trap.cooldown > 0;
  const rot = clock * (stasisActive ? -0.9 : -2.1);

  const pts = Array.from({ length: 8 }, (_, i) => {
    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
    return [cx + Math.cos(a) * 23, cy + Math.sin(a) * 23];
  });
  poly(pts, cooling ? "#1c2240" : "#242454", INK, 2.6);

  g.save();
  g.translate(cx, cy);
  g.rotate(rot);
  g.setLineDash([6, 5]);
  g.strokeStyle = cooling ? "#566391" : (pulse > 0.35 ? "#b5c4ff" : "#7c6bff");
  g.lineWidth = cooling ? 1.8 : 2.6 + pulse * 1.1;
  g.beginPath();
  g.arc(0, 0, cooling ? 14 : 15 + pulse * 2.5, 0, Math.PI * 2);
  g.stroke();
  g.restore();

  if (cooling) {
    const remFrac = Math.max(0, Math.min(1, trap.cooldown / 8));
    g.save();
    g.strokeStyle = "#8ca4ff";
    g.lineWidth = 2.4;
    g.beginPath();
    g.arc(cx, cy, 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - remFrac));
    g.stroke();
    g.restore();
    label("⏳", cx, cy + 0.5, 13, "#7f8ec2");
  } else {
    dot(cx, cy, 8 + pulse * 1.5, "#3a3880", "#94a8ff", 1.6);
    label("⏳", cx, cy + 0.5, 14, "#e3ebff");
  }
}

function drawBunnyTrap(trap, pulse, clock) {
  const cx = (trap.x + 0.5) * TILE;
  const cy = (trap.y + 0.5) * TILE;
  const cooling = trap.cooldown > 0;
  const rot = clock * 2.4;

  const pts = [
    [cx, cy - 23], [cx + 23, cy], [cx, cy + 23], [cx - 23, cy]
  ];
  poly(pts, cooling ? "#2b1b2b" : "#4a1d42", INK, 2.6);

  g.save();
  g.translate(cx, cy);
  g.rotate(rot);
  g.setLineDash([6, 4]);
  g.strokeStyle = cooling ? "#6b5068" : (pulse > 0.35 ? "#5df29a" : PINK);
  g.lineWidth = cooling ? 1.8 : 2.6 + pulse * 1.1;
  g.beginPath();
  g.arc(0, 0, cooling ? 13 : 14 + pulse * 2.8, 0, Math.PI * 2);
  g.stroke();
  g.restore();

  if (cooling) {
    const remFrac = Math.max(0, Math.min(1, trap.cooldown / 8));
    g.save();
    g.strokeStyle = "#ff85b3";
    g.lineWidth = 2.4;
    g.beginPath();
    g.arc(cx, cy, 10, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - remFrac));
    g.stroke();
    g.restore();
    label("🐰", cx, cy + 0.5, 13, "#96748f");
  } else {
    dot(cx, cy, 8 + pulse * 1.6, "#6e2255", "#5df29a", 1.6);
    label("🐰", cx, cy + 0.5, 14, CREAM);
  }
}

function drawFinaleGlassTile(tx, ty, pulse) {
  const wx = tx * TILE, wy = ty * TILE;
  box(wx + 2, wy + 8, TILE - 4, TILE - 16, "#1b2b48", 6, INK, 2.8);
  box(wx + 7, wy + 14, TILE - 14, TILE - 28, "rgba(43, 228, 199, 0.28)", 4, CYAN, 1.8);
  g.save();
  g.strokeStyle = "rgba(255, 255, 255, 0.38)";
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(wx + 12, wy + 38);
  g.lineTo(wx + 24, wy + 18);
  g.moveTo(wx + 26, wy + 40);
  g.lineTo(wx + 34, wy + 25);
  g.stroke();
  g.restore();
  dot(wx + 8, wy + 32, 2.5, pulse > 0.45 ? PINK : GOLD);
  dot(wx + TILE - 8, wy + 32, 2.5, pulse > 0.45 ? PINK : GOLD);
}

function drawFinaleGenerator(gen, pulse, clock, isNear) {
  const cx = (gen.x + 0.5) * TILE;
  const cy = (gen.y + 0.5) * TILE;
  const done = gen.stage >= 2;
  const stg1 = gen.stage >= 1;
  const bounce = done ? pulse * 1.5 : (gen.sparkTimer > 0 ? Math.sin(clock * 45) * 2.5 : pulse * 2.8);

  g.save();
  g.beginPath();
  g.ellipse(cx, cy + 16, 22, 10, 0, 0, Math.PI * 2);
  g.fillStyle = "rgba(18, 23, 40, 0.45)";
  g.fill();
  g.restore();

  const bodyCol = gen.backfireTimer > 0 ? PINK : done ? CYAN : stg1 ? GOLD : "#394d78";
  box(cx - 22, cy - 22 - bounce, 44, 38, bodyCol, 7, INK, 2.8);
  box(cx - 17, cy - 17 - bounce, 34, 16, "#18233d", 4, INK, 2);

  // Progress bar with Stage 1 notch
  const pct = Math.max(0, Math.min(1, gen.hits / gen.stage2Hits));
  const s1Pct = gen.stage1Hits / gen.stage2Hits;
  box(cx - 15, cy + 2 - bounce, 30, 8, "#121728", 3);
  if (pct > 0) box(cx - 14, cy + 3 - bounce, 28 * pct, 6, done ? CYAN : stg1 ? GOLD : ORANGE, 2);
  g.fillStyle = CREAM;
  g.fillRect(cx - 14 + 28 * s1Pct - 1, cy + 1 - bounce, 2, 10);

  // Spinning rotor on top
  g.save();
  g.translate(cx, cy - 9 - bounce);
  g.rotate(clock * (done ? 7 : stg1 ? 4.2 : 1.5 + gen.hits * 0.4));
  box(-9, -2.5, 18, 5, done ? CREAM : gen.color, 2, INK, 1.4);
  box(-2.5, -9, 5, 18, done ? CREAM : gen.color, 2, INK, 1.4);
  g.restore();

  if (gen.backfireTimer > 0) {
    star(cx, cy - 28, 12, ORANGE, INK, 2);
  } else if (done) {
    box(cx - 14, cy - 35 - bounce, 28, 15, CYAN, 5, INK, 1.8);
    label("✓", cx, cy - 27.5 - bounce, 10, INK);
  }
}

function drawFinaleBoss(boss, sniper, pulse, clock) {
  const cx = boss.x * TILE;
  const cy = boss.y * TILE - pulse * 2.5;
  const ang = Math.atan2(sniper.aimY - boss.y, sniper.aimX - boss.x);
  const kick = (boss.recoil || 0) * 6;

  g.save();
  g.beginPath();
  g.ellipse(boss.x * TILE, boss.y * TILE + 18, 20, 9, 0, 0, Math.PI * 2);
  g.fillStyle = "rgba(18, 23, 40, 0.46)";
  g.fill();
  g.restore();

  // Heavy purple jacket body + gold chain
  box(cx - 16, cy - 10, 32, 24, "#7830b5", 8, INK, 2.8);
  box(cx - 6, cy - 8, 12, 18, "#22193d", 3, INK, 1.6);
  // Head + shades + pompadour
  box(cx - 12, cy - 31, 24, 21, "#e8b38d", 7, INK, 2.6);
  poly([[cx - 14, cy - 23], [cx - 11, cy - 37], [cx + 8, cy - 41], [cx + 16, cy - 29], [cx + 12, cy - 23]], "#1c223b", INK, 2.4);
  box(cx - 9, cy - 23, 18, 6, INK, 2, PINK, 1.6);

  // Sniper rifle aimed toward target
  g.save();
  g.translate(cx, cy - 1);
  g.rotate(ang);
  box(-kick + 2, -4, 34, 8, "#2a3552", 3, INK, 2.2);
  box(-kick + 28, -3, 12, 6, GOLD, 2, INK, 1.8);
  dot(-kick + 40, 0, sniper.phase === "lock" ? 4.5 + pulse * 2 : 3, sniper.phase === "lock" ? PINK : CYAN);
  g.restore();

  if (boss.shellTimer > 0) {
    const k = 1 - boss.shellTimer / 0.45;
    box(cx - 16 - k * 14, cy - 24 - Math.sin(k * Math.PI) * 18, 6, 3, GOLD, 1, INK, 1);
  }
}

function drawFinaleHenchman(h, pulse, clock) {
  const cx = h.x * TILE;
  const cy = h.y * TILE - (h.hopZ || 0) * 18;
  const stunned = h.stunBeats > 0;
  g.save();
  g.beginPath();
  g.ellipse(h.x * TILE, h.y * TILE + 15, 16, 7.5, 0, 0, Math.PI * 2);
  g.fillStyle = "rgba(18, 23, 40, 0.42)";
  g.fill();
  g.restore();

  box(cx - 13, cy - 8, 26, 20, stunned ? "#5c6887" : h.col, 7, INK, 2.6);
  box(cx - 11, cy - 26, 22, 18, "#e4b28e", 6, INK, 2.4);
  poly([[cx - 13, cy - 18], [cx - 6, cy - 31], [cx + 10, cy - 30], [cx + 13, cy - 18]], "#222b45", INK, 2.2);
  box(cx - 8, cy - 20, 16, 5.5, INK, 2, PINK, 1.4);

  if (stunned) {
    for (let k = 0; k < 3; k++) {
      const a = clock * 5.2 + (k * Math.PI * 2) / 3;
      star(cx + Math.cos(a) * 18, cy - 34 + Math.sin(a) * 5, 5, GOLD, INK, 1.4);
    }
  } else if (h.state === "chase" || h.alertTimer > 0) {
    box(cx - 11, cy - 46 - pulse * 2, 22, 16, h.state === "chase" ? PINK : GOLD, 6, INK, 2);
    label("!", cx, cy - 38 - pulse * 2, 11, h.state === "chase" ? CREAM : INK);
  }
}

function drawBeatPromptBar(view, gen, beatPos, beatFrac, pulse) {
  const isMob = view.h > 500;
  const bw = isMob ? 236 : 244, bh = 54;
  const bx = isMob ? view.x + 10 : view.x + view.w * 0.5 - bw * 0.5;
  const by = isMob ? view.y + 42 : view.y + 42;
  box(bx + 3, by + 3, bw, bh, INK, 12);
  box(bx, by, bw, bh, "#16203b", 12, gen.color, 2.6);

  label(gen.code + " 电机", bx + 10, by + 13, isMob ? 10.5 : 11, CREAM, "left");
  label(
    gen.hits + " / " + gen.stage2Hits,
    bx + bw - 10,
    by + 13,
    isMob ? 10.5 : 11,
    GOLD,
    "right"
  );

  // Beat hit window bar: shows upcoming beats scrolling right-to-left into center bullseye!
  const cx = bx + bw * 0.5;
  const cy = by + 35;
  box(bx + 14, cy - 10, bw - 28, 20, "#0f1528", 8, "#334770", 1.6);

  const pxPerBeat = 38;
  const centerBeat = Math.floor(beatPos);
  for (let b = centerBeat - 2; b <= centerBeat + 3; b++) {
    const dx = (b - beatPos) * pxPerBeat;
    const sx = cx + dx;
    if (sx < bx + 20 || sx > bx + bw - 20) continue;
    const isHitBeat = ((b % gen.period) + gen.period) % gen.period === 0;
    const dist = Math.abs(b - beatPos);
    const inWin = isHitBeat && dist <= 0.28;
    if (isHitBeat) {
      box(sx - 9, cy - 7, 18, 14, inWin ? "#ffffff" : GOLD, 4, INK, 1.8);
      label("⚡", sx, cy + 0.5, 9, INK);
    } else {
      dot(sx, cy, 4, "#3b4e78", "#5f78ad", 1.2);
    }
  }
  // Center strike cursor
  const curValid = ((Math.round(beatPos) % gen.period) + gen.period) % gen.period === 0 && Math.abs(beatPos - Math.round(beatPos)) <= 0.28;
  box(cx - 2, cy - 12, 4, 24, curValid ? CYAN : PINK, 2);
}

function drawExitPlatform(maze, pulse) {
  const cx = (maze.exit.x + 0.5) * TILE;
  const cy = (maze.exit.y + 0.5) * TILE;
  box(cx - 32, cy - 28, 64, 56, "#1c2744", 10, INK, 3);
  box(cx - 26, cy - 22, 52, 44, CYAN, 7, INK, 2.6);
  box(cx - 20, cy - 16, 40, 32, "#b5fff2", 5, INK, 2);
  g.save();
  g.globalAlpha = 0.4 + pulse * 0.35;
  dot(cx, cy, 32 + pulse * 7, "transparent", GOLD, 3.5);
  g.restore();
  label("EXIT", cx, cy - 4, 14, INK);
  label("▲ 撤离", cx, cy + 10, 10, "#0b5e54");
}

function renderDungeon(state) {
  const {
    view, maze, player, cam, shake, pulse, beatIdx, beatFrac, clock,
    nearestTarget, hoverTarget, rhythmGame, popups, particles
  } = state;
  const hype = state.hype || { level: 0, energy: 0 };
  const hEnergy = hype.energy || 0;
  const hLevel = hype.level || 0;
  const stasis = state.stasis || 0;
  const flowClock = state.flowClock !== undefined ? state.flowClock : clock;

  g.save();
  g.beginPath();
  g.roundRect(view.x, view.y, view.w, view.h, 12);
  g.clip();

  // Subtle organic heartbeat zoom kick on viewport (clean rhythmic feel without clutter!)
  const beatScale = 1 + pulse * (0.0055 + hEnergy * 0.0055);
  const vcx = view.x + view.w * 0.5;
  const vcy = view.y + view.h * 0.5;
  g.translate(vcx, vcy);
  g.scale(beatScale, beatScale);
  g.translate(-vcx, -vcy);

  g.fillStyle = "#101626";
  g.fillRect(view.x - 10, view.y - 10, view.w + 20, view.h + 20);

  const camPx = cam.x * TILE - view.w * 0.5 - view.x + shake.x;
  const camPy = cam.y * TILE - view.h * 0.5 - view.y + shake.y;

  g.save();
  g.translate(-camPx, -camPy);

  // World-aligned Dungeon Default Style Fog Mask across entire view
  g.fillStyle = fogPattern;
  g.fillRect(camPx + view.x - TILE, camPy + view.y - TILE, view.w + TILE * 2, view.h + TILE * 2);

  const minTx = Math.max(0, Math.floor((camPx + view.x) / TILE) - 1);
  const maxTx = Math.min(maze.W - 1, Math.ceil((camPx + view.x + view.w) / TILE) + 1);
  const minTy = Math.max(0, Math.floor((camPy + view.y) / TILE) - 1);
  const maxTy = Math.min(maze.H - 1, Math.ceil((camPy + view.y + view.h) / TILE) + 1);

  // PASS 1: High-Contrast Bright Warm Comic Floors (only for explored tiles!)
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      const i = maze.idx(tx, ty);
      if (!maze.explored[i]) continue;
      const cell = maze.cells[i];
      if (cell === 0) continue;

      const wx = tx * TILE, wy = ty * TILE;
      const odd = (tx + ty) % 2;
      const isVault = cell === 2;

      // Bright warm cream-sand floors vs dark navy walls -> unmistakable contrast!
      g.fillStyle = isVault
        ? (odd ? "#fae7a2" : "#efd886")
        : (odd ? "#ebe2c8" : "#dfd4b4");
      g.fillRect(wx, wy, TILE, TILE);

      // Clean warm comic stone tile grid seams
      g.strokeStyle = isVault ? "#d4b55b" : "#bfb18e";
      g.lineWidth = 1.8;
      g.strokeRect(wx + 0.5, wy + 0.5, TILE - 1, TILE - 1);

      // Subtle heartbeat center diamond on floor tiles
      if ((tx + ty) % 2 === 0) {
        const dSize = 4 + pulse * (1.8 + hEnergy * 1.6);
        g.fillStyle = hLevel >= 3
          ? `rgba(255, 216, 61, ${0.20 + pulse * 0.14})`
          : hLevel === 2
            ? "rgba(255, 138, 61, 0.22)"
            : isVault
              ? "rgba(255, 94, 58, 0.16)"
              : "rgba(43, 228, 199, 0.18)";
        g.beginPath();
        g.moveTo(wx + TILE * 0.5, wy + TILE * 0.5 - dSize);
        g.lineTo(wx + TILE * 0.5 + dSize, wy + TILE * 0.5);
        g.lineTo(wx + TILE * 0.5, wy + TILE * 0.5 + dSize);
        g.lineTo(wx + TILE * 0.5 - dSize, wy + TILE * 0.5);
        g.closePath();
        g.fill();
      }

      // Cool-indigo comic cast shadow along walls to the North / West
      if (ty > 0 && maze.cells[maze.idx(tx, ty - 1)] === 0) {
        g.fillStyle = "rgba(22, 30, 56, 0.24)";
        g.fillRect(wx, wy, TILE, 12);
        g.fillStyle = halftonePattern;
        g.fillRect(wx, wy, TILE, 12);
      }
      if (tx > 0 && maze.cells[maze.idx(tx - 1, ty)] === 0) {
        g.fillStyle = "rgba(22, 30, 56, 0.16)";
        g.fillRect(wx, wy, 9, TILE);
      }
    }
  }

  // Floor decals
  drawConduits(maze, flowClock, pulse, minTx - 1, minTy - 1, maxTx + 1, maxTy + 1);

  for (const trap of (maze.traps || maze.stasisTraps || [])) {
    if (maze.explored[maze.idx(trap.x, trap.y)]) {
      if (trap.kind === "bunny") drawBunnyTrap(trap, pulse, flowClock);
      else drawStasisTrap(trap, pulse, flowClock, stasis > 0);
    }
  }

  if (state.bunnyTarget) {
    const bt = state.bunnyTarget;
    const tx = bt.x * TILE, ty = bt.y * TILE;
    g.save();
    g.strokeStyle = bt.blocked ? ORANGE : "#5df29a";
    g.fillStyle = bt.blocked ? "rgba(255, 94, 58, 0.18)" : "rgba(93, 242, 154, 0.20)";
    g.lineWidth = 2.6 + pulse * 1.2;
    g.beginPath();
    g.roundRect(tx + 7, ty + 7, TILE - 14, TILE - 14, 10);
    g.fill();
    g.stroke();
    label(bt.blocked ? "✕" : "↴", tx + TILE * 0.5, ty + TILE * 0.5, 18, bt.blocked ? ORANGE : PINK);
    g.restore();
  }

  for (const sg of maze.signs) {
    if (maze.explored[maze.idx(sg.x, sg.y)]) drawExitSign(sg, pulse);
  }

  for (const cp of maze.corePuzzles) {
    if (!maze.explored[maze.idx(cp.socketX, cp.socketY)]) continue;
    const sx = (cp.socketX + 0.5) * TILE, sy = (cp.socketY + 0.5) * TILE;
    box(sx - 24, sy - 24, 48, 48, "#1c2642", 9, INK, 2.6);
    box(sx - 18, sy - 18, 36, 36, cp.solved ? CYAN : "#2c3d66", 6, cp.solved ? GOLD : CYAN, 2.2);
    if (!cp.solved) label("⚡槽", sx, sy, 12, GOLD);
  }

  for (const mp of maze.mirrorPuzzles) drawMirrorPuzzle(mp, maze, pulse);
  for (const lp of maze.lightPuzzles) drawLightPuzzle(lp, maze, pulse);

  if (!maze.isFinale && maze.explored[maze.idx(maze.exit.x, maze.exit.y)]) {
    drawExitPlatform(maze, pulse);
  }

  if (maze.isFinale) {
    // Henchman floor detection aura + 2-beat hop landing indicator
    for (const h of maze.henchmen) {
      if (h.stunBeats > 0) continue;
      const hx = Math.floor(h.x), hy = Math.floor(h.y);
      const nearShow = maze.visible[maze.idx(hx, hy)] || Math.hypot(h.x - player.x, h.y - player.y) < 7.8;
      if (!nearShow) continue;
      g.save();
      g.setLineDash([7, 6]);
      g.strokeStyle = h.state === "chase" ? `rgba(255, 60, 131, ${(0.36 + pulse * 0.35).toFixed(3)})` : "rgba(255, 216, 61, 0.24)";
      g.lineWidth = h.state === "chase" ? 2.4 : 1.6;
      g.beginPath();
      g.arc(h.x * TILE, h.y * TILE, (h.state === "chase" ? 30 : 24) + pulse * 4, 0, Math.PI * 2);
      g.stroke();
      g.restore();

      if (h.nextX !== h.tx || h.nextY !== h.ty) {
        g.save();
        g.setLineDash([5, 4]);
        g.strokeStyle = h.state === "chase" ? PINK : GOLD;
        g.lineWidth = 2.2;
        g.strokeRect(h.nextX * TILE + 12, h.nextY * TILE + 12, TILE - 24, TILE - 24);
        g.restore();
      }
    }
    // Sniper Floor Red-Lock Hazard Tile (animated warning stripes + 1-beat countdown arc!)
    const sn = maze.sniper;
    if (sn.phase === "lock" && sn.lockX >= 0) {
      const lx = sn.lockX * TILE, ly = sn.lockY * TILE;
      const cx = lx + TILE * 0.5, cy = ly + TILE * 0.5;
      g.save();
      g.fillStyle = `rgba(255, 44, 96, ${(0.30 + pulse * 0.30).toFixed(3)})`;
      g.fillRect(lx + 4, ly + 4, TILE - 8, TILE - 8);
      g.save();
      g.beginPath();
      g.rect(lx + 5, ly + 5, TILE - 10, TILE - 10);
      g.clip();
      g.strokeStyle = "rgba(255, 246, 219, 0.24)";
      g.lineWidth = 5;
      const off = (clock * 48) % 16;
      for (let s = -TILE + off; s < TILE * 2; s += 16) {
        g.beginPath();
        g.moveTo(lx + s, ly + TILE);
        g.lineTo(lx + s + TILE, ly);
        g.stroke();
      }
      g.restore();
      g.strokeStyle = "#ff2c60";
      g.lineWidth = 3.5 + pulse * 1.8;
      g.strokeRect(lx + 5, ly + 5, TILE - 10, TILE - 10);
      // Draining 1-beat countdown ring on tile floor
      g.beginPath();
      g.arc(cx, cy, 21, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0.04, 1 - beatFrac));
      g.strokeStyle = GOLD;
      g.lineWidth = 3.4;
      g.stroke();
      g.restore();
    }
  }

  // PASS 2: Y-Sorted Renderables
  const renderList = [];

  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      const i = maze.idx(tx, ty);
      if (!maze.explored[i]) continue;
      if (maze.cells[i] === 0) {
        renderList.push({ y: (ty + 0.96) * TILE, fn: () => drawWallTile(maze, tx, ty, pulse, hLevel, hEnergy) });
      } else if (maze.isFinale && maze.cells[i] === 3) {
        renderList.push({ y: (ty + 0.78) * TILE, fn: () => drawFinaleGlassTile(tx, ty, pulse) });
      }
    }
  }

  if (maze.isFinale) {
    for (const gen of maze.generators) {
      if (maze.explored[maze.idx(gen.x, gen.y)]) {
        const isNear = Boolean(state.nearGenerator && state.nearGenerator.id === gen.id);
        renderList.push({ y: (gen.y + 0.68) * TILE, fn: () => drawFinaleGenerator(gen, pulse, clock, isNear) });
      }
    }
    if (maze.explored[maze.idx(9, 9)]) {
      renderList.push({ y: maze.boss.y * TILE + 6, fn: () => drawFinaleBoss(maze.boss, maze.sniper, pulse, clock) });
    }
    for (const h of maze.henchmen) {
      const hx = Math.floor(h.x), hy = Math.floor(h.y);
      if (maze.visible[maze.idx(hx, hy)] || Math.hypot(h.x - player.x, h.y - player.y) < 7.8) {
        renderList.push({ y: h.y * TILE + 7, fn: () => drawFinaleHenchman(h, pulse, clock) });
      }
    }
  }

  for (const gt of maze.gates) {
    if (maze.explored[maze.idx(gt.x, gt.y)]) {
      renderList.push({ y: (gt.y + 0.72) * TILE, fn: () => drawGate(gt, pulse) });
    }
  }

  for (const ls of maze.lasers) {
    if (maze.explored[maze.idx(ls.x, ls.y)]) {
      renderList.push({ y: (ls.y + 0.65) * TILE, fn: () => drawLaser(ls, beatIdx, beatFrac, pulse) });
    }
  }

  for (const sw of maze.flipSwitches) {
    if (maze.explored[maze.idx(sw.x, sw.y)]) {
      renderList.push({ y: (sw.y + 0.65) * TILE, fn: () => drawFlipSwitch(sw, pulse) });
    }
  }

  for (const con of maze.pylonPuzzles) {
    if (maze.explored[maze.idx(con.x, con.y)]) {
      renderList.push({ y: (con.y + 0.65) * TILE, fn: () => drawConsole(con, pulse) });
    }
    for (const py of con.pylons) {
      if (maze.explored[maze.idx(py.x, py.y)]) {
        renderList.push({ y: (py.y + 0.68) * TILE, fn: () => drawPylon(py, pulse, clock) });
      }
    }
  }

  for (const cp of maze.corePuzzles) {
    if (maze.explored[maze.idx(cp.x, cp.y)]) {
      renderList.push({ y: (cp.ry + 0.22) * TILE, fn: () => drawEnergyCore(cp, pulse) });
    }
  }

  for (const ctr of maze.containers) {
    if (maze.explored[maze.idx(ctr.x, ctr.y)]) {
      renderList.push({ y: (ctr.y + 0.65) * TILE, fn: () => drawContainer(ctr, pulse, clock) });
    }
  }

  for (const rb of maze.rhythmBoxes) {
    if (maze.explored[maze.idx(rb.x, rb.y)]) {
      renderList.push({ y: (rb.y + 0.65) * TILE, fn: () => drawRhythmBox(rb, pulse, clock) });
    }
  }

  for (const it of maze.items) {
    if (it.taken || !maze.explored[maze.idx(it.x, it.y)]) continue;
    renderList.push({
      y: (it.y + 0.58) * TILE,
      fn: () => {
        const cx = (it.x + 0.5) * TILE;
        const cy = (it.y + 0.5) * TILE;
        const floatY = Math.sin(clock * 4 + it.x * 2) * 3.5 - pulse * 3;
        g.save();
        g.beginPath();
        g.ellipse(cx, cy + 13, 15, 8.5, 0, 0, Math.PI * 2);
        g.fillStyle = "rgba(18,23,40,0.42)";
        g.fill();
        g.beginPath();
        g.ellipse(cx, cy + 13, 19 + pulse * 3, 10.5 + pulse * 1.8, 0, 0, Math.PI * 2);
        g.strokeStyle = ORANGE;
        g.lineWidth = 2.2;
        g.stroke();
        g.restore();
        toy(it.item, cx, cy - 3 + floatY, Math.sin(clock * 2.5 + it.y) * 0.14, 0.58);
      }
    });
  }

  // 3渲2 Cel-Shaded Hero
  renderList.push({
    y: player.y * TILE + 8,
    fn: () => {
      hero3D.drawHero(g, player.x * TILE, player.y * TILE, {
        yaw: player.yaw,
        walkPhase: player.walkPhase,
        speed: player.speed,
        pulse,
        swing: player.swing,
        dash: 0,
        hurt: player.hurt,
        scale: 1.16,
        bagCount: state.bagCount,
        hypeEnergy: hEnergy,
        hopZ: player.hopZ || 0,
        mobileRendering: state.mobileRendering,
        clock
      });
      if (maze.isFinale && (state.finaleShields > 0 || state.finaleShieldFlash > 0)) {
        const px = player.x * TILE;
        const py = player.y * TILE - 4;
        if (state.finaleShields > 0) {
          const r = 24 + pulse * 3;
          g.save();
          g.fillStyle = "rgba(43, 228, 199, 0.14)";
          g.beginPath();
          g.arc(px, py, r, 0, Math.PI * 2);
          g.fill();
          g.strokeStyle = CYAN;
          g.lineWidth = 2.6 + pulse * 1.1;
          g.beginPath();
          g.arc(px, py, r, 0, Math.PI * 2);
          g.stroke();
          // Orbiting shield charge pips (1..3) so count is readable right on the hero
          const n = Math.min(3, state.finaleShields);
          for (let k = 0; k < n; k++) {
            const a = clock * 2.8 + (k * Math.PI * 2) / n;
            const ox = px + Math.cos(a) * (r + 2);
            const oy = py + Math.sin(a) * (r + 2);
            poly([[ox, oy - 5.5], [ox + 5, oy], [ox, oy + 5.5], [ox - 5, oy]], k === 0 ? GOLD : CYAN, INK, 1.5);
          }
          g.restore();
        }
        if (state.finaleShieldFlash > 0) {
          const f = state.finaleShieldFlash;
          const wr = 20 + (1 - f) * 66;
          g.save();
          g.globalAlpha = Math.min(1, f * 1.3);
          g.strokeStyle = CREAM;
          g.lineWidth = 6 * f + 1.5;
          g.beginPath();
          g.arc(px, py, wr, 0, Math.PI * 2);
          g.stroke();
          g.strokeStyle = CYAN;
          g.lineWidth = 3 * f + 1;
          g.beginPath();
          g.arc(px, py, wr * 0.82, 0, Math.PI * 2);
          g.stroke();
          g.restore();
        }
      }
    }
  });

  renderList.sort((a, b) => a.y - b.y);
  for (let i = 0; i < renderList.length; i++) renderList[i].fn();

  // PASS 3: Fog of War Mask & Memory Veil
  for (let ty = minTy; ty <= maxTy; ty++) {
    for (let tx = minTx; tx <= maxTx; tx++) {
      const i = maze.idx(tx, ty);
      const wx = tx * TILE, wy = ty * TILE;

      if (!maze.explored[i]) {
        g.fillStyle = fogPattern;
        g.fillRect(wx, wy, TILE + 0.5, TILE + 0.5);

        g.strokeStyle = "#080c18";
        g.lineWidth = 4;
        if (ty > 0 && maze.explored[maze.idx(tx, ty - 1)]) {
          g.beginPath(); g.moveTo(wx, wy + 1); g.lineTo(wx + TILE, wy + 1); g.stroke();
        }
        if (ty + 1 < maze.H && maze.explored[maze.idx(tx, ty + 1)]) {
          g.beginPath(); g.moveTo(wx, wy + TILE - 1); g.lineTo(wx + TILE, wy + TILE - 1); g.stroke();
        }
        if (tx > 0 && maze.explored[maze.idx(tx - 1, ty)]) {
          g.beginPath(); g.moveTo(wx + 1, wy); g.lineTo(wx + 1, wy + TILE); g.stroke();
        }
        if (tx + 1 < maze.W && maze.explored[maze.idx(tx + 1, ty)]) {
          g.beginPath(); g.moveTo(wx + TILE - 1, wy); g.lineTo(wx + TILE - 1, wy + TILE); g.stroke();
        }
      } else {
        const rev = maze.revealAnim[i];
        if (rev < 1) {
          const rem = 1 - rev;
          const inset = (TILE * 0.5) * rev;
          g.save();
          g.globalAlpha = rem * 0.92;
          g.fillStyle = fogPattern;
          g.fillRect(wx + inset, wy + inset, TILE * rem, TILE * rem);
          g.strokeStyle = CYAN;
          g.lineWidth = 2.5;
          g.strokeRect(wx + inset, wy + inset, TILE * rem, TILE * rem);
          g.restore();
        }
        if (!maze.visible[i]) {
          g.fillStyle = "rgba(18, 24, 44, 0.44)";
          g.fillRect(wx, wy, TILE + 0.5, TILE + 0.5);
          g.fillStyle = halftonePattern;
          g.fillRect(wx, wy, TILE + 0.5, TILE + 0.5);
        }
      }
    }
  }

  // Active interactable target reticle
  const focus = nearestTarget || hoverTarget;
  if (focus && !rhythmGame) {
    const fx = focus.wx * TILE;
    const fy = focus.wy * TILE;
    const inReach = focus === nearestTarget;
    const r = 27 + pulse * 4;
    g.save();
    g.strokeStyle = inReach ? ORANGE : CYAN;
    g.lineWidth = inReach ? 3.4 : 2.2;
    const arm = 10;
    for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
      g.beginPath();
      g.moveTo(fx + sx * r, fy + sy * (r - arm));
      g.lineTo(fx + sx * r, fy + sy * r);
      g.lineTo(fx + sx * (r - arm), fy + sy * r);
      g.stroke();
    }
    if (inReach) {
      const yOff = focus.kind === "generator" ? r + 14 : -r - 13.5;
      box(fx - 34, fy + yOff - 10.5, 68, 21, GOLD, 6, INK, 2.2);
      label(focus.cta + " [E]", fx, fy + yOff, 11, INK);
    }
    g.restore();
  }

  for (const pt of particles) {
    g.save();
    g.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    if (pt.star) star(pt.x * TILE, pt.y * TILE, pt.r, pt.color, INK, 1.5);
    else dot(pt.x * TILE, pt.y * TILE, pt.r, pt.color, INK, 1.4);
    g.restore();
  }

  if (rhythmGame) {
    const rx = (rhythmGame.box.x + 0.5) * TILE;
    const ry = (rhythmGame.box.y + 0.5) * TILE - 10;
    const prog = rhythmGame.steppedProgress || 0;
    const eb = rhythmGame.elapsedBeats ?? -0.1;
    const targetR = 26;
    const stepGap = 22;
    const ringR = Math.max(8, targetR + (1 - prog) * (stepGap * 3) + pulse * 2.5);
    const inTargetWindow = Math.abs(eb - 3) <= 0.22;

    // Dark focus halo
    dot(rx, ry, targetR + stepGap * 3 + 12, "rgba(18, 23, 40, 0.78)", INK, 3);

    // 3 faint concentric beat-step guide rings (Beat 0 -> Beat 1 -> Beat 2 -> Target Beat 3!)
    for (let s = 1; s <= 3; s++) {
      dot(rx, ry, targetR + s * stepGap, "transparent", "rgba(255, 246, 219, 0.22)", 1.6);
    }

    // Target hit ring (Cyan outer band + bright Gold bullseye)
    dot(rx, ry, targetR + 5, "transparent", CYAN, 6.5);
    dot(rx, ry, targetR, "transparent", inTargetWindow ? "#ffffff" : GOLD, inTargetWindow ? 5.5 : 4);

    // Shrinking beat-stepped ring
    dot(rx, ry, ringR, "transparent", INK, 7.5);
    dot(rx, ry, ringR, "transparent", inTargetWindow ? GOLD : PINK, 4.5);

    // 4 beat count pips (1, 2, 3, ★) above the ring
    box(rx - 44, ry - targetR - stepGap * 3 - 26, 88, 22, INK, 8, CREAM, 1.8);
    const pipLabels = ["1", "2", "3", "★"];
    for (let p = 0; p < 4; p++) {
      const px = rx - 27 + p * 18;
      const py = ry - targetR - stepGap * 3 - 15;
      const lit = eb >= p - 0.05;
      const isStar = p === 3;
      const fill = lit ? (isStar ? GOLD : CYAN) : "#2a395c";
      dot(px, py, isStar && lit ? 8.5 : 7, fill, INK, 1.5);
      label(pipLabels[p], px, py + 0.5, isStar ? 10 : 9.5, lit ? INK : "#8298bd");
    }

    box(rx - 46, ry + targetR + stepGap * 2 + 10, 92, 24, eb < 0 ? CYAN : inTargetWindow ? GOLD : CREAM, 7, INK, 2.4);
    label(eb < 0 ? "听拍准备..." : "踩拍按E / 点!", rx, ry + targetR + stepGap * 2 + 22, 11, INK);
  }

  for (const pop of popups) {
    const k = pop.life / pop.maxLife;
    const px = pop.x * TILE;
    const py = pop.y * TILE - (1 - k) * 34;
    const sc = k > 0.8 ? 1 + (1 - k) * 2.2 : 1;
    g.save();
    g.translate(px, py);
    g.rotate(pop.tilt);
    g.scale(sc, sc);
    g.globalAlpha = Math.min(1, k * 2.5);
    if (pop.burst) comicBurst(0, 0, pop.w * 0.58, 21, 9, pop.bg, INK, 2.5);
    else box(-pop.w / 2, -13, pop.w, 26, pop.bg, 7, INK, 2.4);
    label(pop.text, 0, 1, pop.size || 14, pop.color || INK, "center", 950, pop.outline || "", pop.outline ? 3 : 0);
    g.restore();
  }

  // Sniper Tracer & Above-Fog Crosshair Reticle HUD in Finale mode
  if (maze.isFinale) {
    const sn = maze.sniper;
    if (sn.fireFlash > 0 && sn.tracerFrom && sn.tracerTo) {
      g.save();
      g.globalAlpha = Math.min(1, sn.fireFlash * 2.2);
      g.lineCap = "round";
      g.beginPath();
      g.moveTo(sn.tracerFrom[0] * TILE, sn.tracerFrom[1] * TILE);
      g.lineTo(sn.tracerTo[0] * TILE, sn.tracerTo[1] * TILE);
      g.strokeStyle = GOLD;
      g.lineWidth = 7 * sn.fireFlash + 2;
      g.stroke();
      g.strokeStyle = "#ffffff";
      g.lineWidth = 2.5;
      g.stroke();
      dot(sn.tracerTo[0] * TILE, sn.tracerTo[1] * TILE, 26 * (1.2 - sn.fireFlash * 0.5), "rgba(255, 60, 131, 0.55)", GOLD, 3);
      g.restore();
    }

    if (sn.phase === "reload") {
      // Subtle 2-beat reload arc around Boss so player sees upcoming aim cycle cleanly
      const relProg = Math.min(1, ((sn.beatInCycle || 0) + beatFrac) / 2);
      const bx = maze.boss.x * TILE, by = maze.boss.y * TILE;
      g.save();
      g.globalAlpha = 0.72;
      g.beginPath();
      g.arc(bx, by, 32, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * relProg);
      g.strokeStyle = CYAN;
      g.lineWidth = 3;
      g.stroke();
      g.restore();
    } else if (sn.phase === "aim") {
      const tx = sn.aimX * TILE;
      const ty = sn.aimY * TILE;
      const aimStep = Math.max(0, Math.min(3, (sn.beatInCycle || 2) - 2));
      const stepped = aimStep + Math.pow(beatFrac, 4.2);

      // 1) Dashed laser sightline from Boss Sniper Tower -> Crosshair
      g.save();
      g.setLineDash([9, 7]);
      g.globalAlpha = 0.24 + pulse * 0.28;
      g.strokeStyle = aimStep >= 2 ? ORANGE : CYAN;
      g.lineWidth = 1.8 + pulse;
      g.beginPath();
      g.moveTo(maze.boss.x * TILE, maze.boss.y * TILE);
      g.lineTo(tx, ty);
      g.stroke();
      g.restore();

      // 2) Beat-stepped contracting & rotating reticle
      const aimColors = [CYAN, GOLD, "#ff9f38", ORANGE];
      const col = aimColors[aimStep];
      const rad = (48 - stepped * 7.6) + pulse * 7.5;
      const rot = stepped * (Math.PI / 8);

      // Expanding beat shockwave ring on each beat
      if (pulse > 0.12) {
        g.save();
        g.globalAlpha = pulse * 0.62;
        g.strokeStyle = GOLD;
        g.lineWidth = 2.6;
        g.beginPath();
        g.arc(tx, ty, rad + (1 - pulse) * 18, 0, Math.PI * 2);
        g.stroke();
        g.restore();
      }

      g.save();
      g.translate(tx, ty);
      g.rotate(rot);

      // Outer ink outline + vibrant inner circle
      g.strokeStyle = INK;
      g.lineWidth = 4.6;
      g.beginPath();
      g.arc(0, 0, rad, 0, Math.PI * 2);
      g.stroke();
      g.strokeStyle = col;
      g.lineWidth = 2.6;
      g.stroke();

      // 4 Comic corner L-brackets that snap inward on every beat
      const br = rad + 6 + (1 - Math.pow(beatFrac, 3)) * 5;
      const arm = 8;
      g.strokeStyle = CREAM;
      g.lineWidth = 2.4;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        g.beginPath();
        g.moveTo(sx * br, sy * (br - arm));
        g.lineTo(sx * br, sy * br);
        g.lineTo(sx * (br - arm), sy * br);
        g.stroke();
      }

      // Crosshair spokes
      g.strokeStyle = col;
      g.lineWidth = 2.4;
      for (let k = 0; k < 4; k++) {
        const a = (k * Math.PI) / 2;
        g.beginPath();
        g.moveTo(Math.cos(a) * (rad * 0.42), Math.sin(a) * (rad * 0.42));
        g.lineTo(Math.cos(a) * (rad + 7), Math.sin(a) * (rad + 7));
        g.stroke();
      }
      dot(0, 0, 3 + pulse, col, INK, 1.4);
      g.restore();

      // 3) 4-beat countdown pip badge cleanly above reticle
      const tagY = ty - Math.max(30, rad) - 20;
      box(tx - 38, tagY - 10, 76, 20, INK, 6, col, 1.8);
      for (let p = 0; p < 4; p++) {
        const lit = p <= aimStep;
        dot(tx - 21 + p * 14, tagY, lit ? (p === aimStep ? 4.8 + pulse * 1.3 : 3.8) : 3, lit ? col : "#36486e", INK, 1.2);
      }
    } else if (sn.phase === "lock" && sn.lockX >= 0) {
      const tx = (sn.lockX + 0.5) * TILE;
      const ty = (sn.lockY + 0.5) * TILE;

      // 1) Solid red laser sightline from Boss Sniper Tower -> locked tile center
      g.save();
      g.globalAlpha = 0.55 + pulse * 0.35;
      g.strokeStyle = "#ff2a62";
      g.lineWidth = 3 + pulse * 1.4;
      g.beginPath();
      g.moveTo(maze.boss.x * TILE, maze.boss.y * TILE);
      g.lineTo(tx, ty);
      g.stroke();
      g.restore();

      // 2) 4 tight outer corner brackets hugging the outside of the locked tile
      const br = TILE * 0.5 + 3 + pulse * 3;
      const arm = 11;
      g.save();
      g.translate(tx, ty);
      g.strokeStyle = GOLD;
      g.lineWidth = 3.2;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) {
        g.beginPath();
        g.moveTo(sx * br, sy * (br - arm));
        g.lineTo(sx * br, sy * br);
        g.lineTo(sx * (br - arm), sy * br);
        g.stroke();
      }
      g.restore();

      // 3) Compact dodge badge above the locked tile
      const tagY = ty - TILE * 0.5 - 16;
      box(tx - 24, tagY - 9, 48, 18, "#ff2a62", 6, GOLD, 1.8);
      label("躲!", tx, tagY, 10.5, CREAM);
    }
  }

  // Spotlight highlight ring during Finale Opening Briefing
  if (maze.isFinale && state.briefFocus) {
    const bf = state.briefFocus;
    const fx = bf.x * TILE, fy = bf.y * TILE;
    const rr = 34 + pulse * 7;
    g.save();
    g.strokeStyle = bf.color || GOLD;
    g.lineWidth = 4;
    g.beginPath();
    g.arc(fx, fy, rr, 0, Math.PI * 2);
    g.stroke();
    g.setLineDash([7, 5]);
    g.strokeStyle = CREAM;
    g.lineWidth = 2.2;
    g.beginPath();
    g.arc(fx, fy, rr + 8, clock * 1.4, clock * 1.4 + Math.PI * 2);
    g.stroke();
    g.setLineDash([]);
    if (bf.text) {
      box(fx - 48, fy + rr + 6, 96, 21, bf.color || GOLD, 6, INK, 2.2);
      label(bf.text, fx, fy + rr + 16.5, 10.5, INK);
    }
    g.restore();
  }

  g.restore();

  const barGen = maze.isFinale ? (state.nearGenerator || state.briefGen) : null;
  if (barGen && barGen.stage < 2) {
    drawBeatPromptBar(view, barGen, state.beatPos ?? beatIdx + beatFrac, beatFrac, pulse);
  }

  if (stasis > 0.02) {
    g.save();
    g.fillStyle = `rgba(96, 122, 255, ${(0.14 * stasis).toFixed(3)})`;
    g.fillRect(view.x, view.y, view.w, view.h);
    g.globalAlpha = 0.45 + pulse * 0.45;
    g.strokeStyle = "#94a8ff";
    g.lineWidth = 3.5;
    g.strokeRect(view.x + 5, view.y + 5, view.w - 10, view.h - 10);
    g.restore();
  } else if ((state.bunny || 0) > 0.02) {
    g.save();
    g.globalAlpha = 0.25 + pulse * 0.35;
    g.strokeStyle = "#ff5c9d";
    g.lineWidth = 3;
    g.strokeRect(view.x + 5, view.y + 5, view.w - 10, view.h - 10);
    g.restore();
  } else if (hLevel >= 2 && pulse > 0.12) {
    g.save();
    g.globalAlpha = pulse * 0.45;
    g.strokeStyle = hLevel >= 3 ? GOLD : ORANGE;
    g.lineWidth = 3;
    g.strokeRect(view.x + 5, view.y + 5, view.w - 10, view.h - 10);
    g.restore();
  }

  g.strokeStyle = INK;
  g.lineWidth = 4;
  g.strokeRect(view.x + 2, view.y + 2, view.w - 4, view.h - 4);
  g.restore();
}
