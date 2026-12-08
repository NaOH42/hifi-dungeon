"use strict";
// Multi-shot Flash 2D vector cartoon intro cutscene ("深巷垃圾佬")
// Classic quick-cut camera framing (wide, boss CU, hero reaction ECU, shades ECU, boot CU,
// prop ECU, visor-snap ECU, sonar wide reveal) + seamless transition into the live dungeon title screen.
const intro = (() => {
  const INK = "#121728";
  const CREAM = "#fff6db";
  const CYAN = "#2be4c7";
  const ORANGE = "#ff5e3a";
  const GOLD = "#ffd83d";
  const PINK = "#ff3c83";

  // 10 snappy cuts across 18.8 seconds
  const CUT_STARTS = [0, 2.2, 4.3, 5.4, 6.7, 8.2, 10.2, 11.7, 13.0, 16.5, 18.8];

  let t = 0;
  let active = false;
  let firedKick = false;
  let firedThud = false;
  let firedDrop = false;
  let finished = false;

  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const easeOut = (k) => 1 - Math.pow(1 - clamp01(k), 3);
  const easeOutBack = (k) => {
    const x = clamp01(k) - 1;
    return 1 + x * x * (2.7 * x + 1.7);
  };

  function rbox(g, x, y, w, h, r, fill, stroke = "", lw = 2.6) {
    g.beginPath();
    g.roundRect(x, y, w, h, Math.max(0, Math.min(r, w * 0.5, h * 0.5)));
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = lw;
      g.lineJoin = "round";
      g.stroke();
    }
  }

  function poly(g, pts, fill, stroke = INK, lw = 2.6) {
    g.beginPath();
    pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.closePath();
    if (fill) {
      g.fillStyle = fill;
      g.fill();
    }
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = lw;
      g.lineJoin = "round";
      g.stroke();
    }
  }

  function starShape(g, cx, cy, r, fill = GOLD, stroke = INK, lw = 2) {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      const m = i % 2 ? 0.45 : 1;
      pts.push([cx + Math.cos(a) * r * m, cy + Math.sin(a) * r * m]);
    }
    poly(g, pts, fill, stroke, lw);
  }

  function burstShape(g, cx, cy, rx, ry, spikes, fill, stroke = INK, lw = 2.8) {
    const pts = [];
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2;
      const m = i % 2 ? 0.64 : 1.06;
      pts.push([cx + Math.cos(a) * rx * m, cy + Math.sin(a) * ry * m]);
    }
    poly(g, pts, fill, stroke, lw);
  }

  function drawSpeedLines(g, W, H, col = "rgba(255, 60, 131, 0.24)", step = 40, skew = -18) {
    g.strokeStyle = col;
    g.lineWidth = 3;
    for (let y = 76; y < H - 54; y += step) {
      g.beginPath();
      g.moveTo(-20, y);
      g.lineTo(W + 20, y + skew);
      g.stroke();
    }
  }

  function drawComicBubble(g, text, x, y, opts = {}) {
    const {
      tailX = x,
      tailY = y + 36,
      noTail = false,
      bg = "#ffffff",
      textCol = INK,
      border = INK,
      size = 14.5,
      pop = 1,
      jagged = false
    } = opts;
    if (pop <= 0.02) return;

    g.save();
    g.font = `900 ${size}px "Microsoft YaHei","PingFang SC",system-ui,sans-serif`;
    const tw = g.measureText(text).width;
    const bw = Math.min(378, Math.max(122, tw + (jagged ? 66 : 30)));
    const bh = size + (jagged ? 34 : 24);
    const bx = Math.max(10, Math.min(420 - bw - 10, x - bw * 0.5));
    const by = Math.max(66, Math.min(682 - bh, y - bh * 0.5));
    const sc = easeOutBack(pop);

    g.translate(bx + bw * 0.5, by + bh * 0.5);
    g.scale(sc, sc);
    g.translate(-(bx + bw * 0.5), -(by + bh * 0.5));

    const baseL = Math.max(bx + 22, Math.min(bx + bw - 32, tailX - 8));
    const baseR = baseL + 16;
    const attachY = tailY >= by + bh * 0.5 ? by + bh - 4 : by + 4;
    if (!noTail) {
      poly(g, [[baseL + 2, attachY + 2], [tailX + 2, tailY + 2], [baseR + 2, attachY + 2]], INK, "", 0);
    }

    if (jagged) {
      const ptsS = [], ptsB = [];
      const cx = bx + bw * 0.5, cy = by + bh * 0.5;
      const rx = bw * 0.56, ry = bh * 0.64;
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        const m = i % 2 ? 0.84 : 1.10;
        ptsS.push([cx + 3 + Math.cos(a) * rx * m, cy + 4 + Math.sin(a) * ry * m]);
        ptsB.push([cx + Math.cos(a) * rx * m, cy + Math.sin(a) * ry * m]);
      }
      poly(g, ptsS, INK, "", 0);
      if (!noTail) poly(g, [[baseL, attachY], [tailX, tailY], [baseR, attachY]], bg, border, 2.6);
      poly(g, ptsB, bg, border, 3);
    } else {
      rbox(g, bx + 3, by + 4, bw, bh, 15, INK);
      rbox(g, bx, by, bw, bh, 15, bg, border, 2.8);
      if (!noTail) {
        poly(g, [[baseL, attachY], [tailX, tailY], [baseR, attachY]], bg, border, 2.6);
        poly(g, [[baseL + 2, attachY - 1], [baseR - 2, attachY - 1], [baseR - 2, attachY + 3], [baseL + 2, attachY + 3]], bg, "", 0);
      }
    }

    g.fillStyle = textCol;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, bx + bw * 0.5, by + bh * 0.52);
    g.restore();
  }

  function drawDetectorProp(g, x, y, rot = 0, scale = 1, active = false, pulse = 0) {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.scale(scale, scale);

    if (active) {
      g.save();
      g.globalAlpha = 0.35 + pulse * 0.45;
      g.beginPath();
      g.arc(0, -18, 18 + pulse * 10, 0, Math.PI * 2);
      g.strokeStyle = CYAN;
      g.lineWidth = 2.6;
      g.stroke();
      g.restore();
    }

    rbox(g, -3.5, -14, 7, 26, 3, "#a8bdd1", INK, 2.4);
    rbox(g, -11, -24, 22, 11, 4, GOLD, INK, 2.4);
    rbox(g, -7, -22, 14, 6.5, 2.5, active ? "#96fff2" : CYAN, INK, 1.6);
    rbox(g, -10.5, -34, 6, 11, 2.5, GOLD, INK, 2.2);
    rbox(g, 4.5, -34, 6, 11, 2.5, GOLD, INK, 2.2);
    g.restore();
  }

  function drawFlashHero(g, x, y, st = {}) {
    const {
      scale = 1,
      dir = 1,
      rot = 0,
      bob = 0,
      visorDown = false,
      holdingDetector = false,
      cower = 0,
      dizzy = 0,
      sweat = false,
      tremble = 0,
      pose = "idle",
      pulse = 0
    } = st;

    g.save();
    g.translate(x + (tremble ? Math.sin(tremble * 55) * 1.5 : 0), y + bob);
    g.rotate(rot);
    g.scale(dir * scale, scale);

    if (pose !== "tumble") {
      g.fillStyle = "rgba(18, 23, 40, 0.34)";
      g.beginPath();
      g.ellipse(0, 38, pose === "down" ? 32 : 22, 7, 0, 0, Math.PI * 2);
      g.fill();
    }

    if (pose === "down") {
      g.save();
      g.translate(-4, 20);
      g.rotate(-0.18);
      rbox(g, -28, -10, 34, 18, 8, ORANGE, INK, 2.8);
      rbox(g, -14, -7, 10, 12, 3, CREAM, INK, 1.8);
      rbox(g, -38, -2, 16, 10, 5, "#203052", INK, 2.4);
      rbox(g, -44, -6, 11, 13, 4, "#eef2f8", INK, 2.2);
      g.translate(14, -10);
      rbox(g, -15, -16, 30, 28, 9, "#ffcba4", INK, 2.8);
      poly(g, [[-17, -10], [-10, -24], [-1, -18], [8, -27], [16, -15], [17, -4], [-17, -4]], "#213254", INK, 2.4);
      poly(g, [[2, -18], [9, -29], [14, -15]], CYAN, INK, 2);
      g.strokeStyle = INK;
      g.lineWidth = 2.4;
      for (const ex of [-4, 8]) {
        g.beginPath();
        g.arc(ex, -1, 3.2, 0, Math.PI * 1.6);
        g.stroke();
      }
      rbox(g, -17, -14, 10, 14, 5, ORANGE, INK, 2.4);
      g.restore();

      if (dizzy > 0) {
        for (let k = 0; k < 3; k++) {
          const a = dizzy * 4 + (k * Math.PI * 2) / 3;
          starShape(g, 14 + Math.cos(a) * 24, -10 + Math.sin(a) * 8, 6.5, GOLD, INK, 1.6);
        }
      }
      g.restore();
      return;
    }

    const crouch = cower * 7 + (pose === "rummage" ? 4 : 0);
    g.translate(0, crouch);

    const legSwing = pose === "victory" ? Math.sin(bob * 0.4) * 3 : 0;
    rbox(g, -12, 14, 10, 20, 4, "#203052", INK, 2.6);
    rbox(g, 2, 14 + legSwing * 0.4, 10, 20, 4, "#203052", INK, 2.6);
    rbox(g, -14, 29, 14, 9, 4, "#eef2f8", INK, 2.4);
    rbox(g, 1, 29 + legSwing * 0.4, 14, 9, 4, "#eef2f8", INK, 2.4);
    rbox(g, -14, 35, 14, 3.5, 2, CYAN, INK, 1.6);
    rbox(g, 1, 35 + legSwing * 0.4, 14, 3.5, 2, CYAN, INK, 1.6);

    rbox(g, -15, -12, 30, 29, 7, ORANGE, INK, 2.8);
    rbox(g, -7, -10, 14, 24, 3, CREAM, INK, 2);
    rbox(g, -4, -3, 8, 6, 2, CYAN, INK, 1.6);
    rbox(g, -20, -10, 8, 22, 4, "#ffbe2e", INK, 2.4);

    const armLAng = pose === "rummage" ? 0.55 : pose === "victory" ? -0.6 : cower ? -0.35 : 0.25;
    g.save();
    g.translate(-13, -7);
    g.rotate(armLAng);
    rbox(g, -5, 0, 9, 20, 4.5, ORANGE, INK, 2.5);
    rbox(g, -4, 15, 7, 7, 3.5, "#ffcba4", INK, 2.2);
    g.restore();

    g.save();
    g.translate(0, -25);
    g.rotate(cower ? -0.14 : pose === "victory" ? Math.sin(pulse * Math.PI) * 0.08 : 0);
    rbox(g, -15, -14, 30, 27, 9, "#ffcba4", INK, 2.8);
    poly(g, [[-17, -6], [-18, -19], [-9, -24], [0, -18], [9, -26], [17, -14], [16, -5], [-16, -5]], "#213254", INK, 2.6);
    poly(g, [[2, -16], [9, -28], [14, -14]], CYAN, INK, 2.2);

    if (visorDown) {
      rbox(g, -11, -7, 26, 10, 4, "#1e2e4f", INK, 2.4);
      rbox(g, -8, -5, 22, 6.5, 3, CYAN, INK, 1.5);
      starShape(g, 8, -2, 3.8 + pulse * 1.4, "#ffffff", "", 0);
      g.beginPath();
      g.arc(3, 5, 5.5, 0.1, Math.PI - 0.1);
      g.strokeStyle = INK;
      g.lineWidth = 2.4;
      g.stroke();
    } else {
      rbox(g, -13, -15, 26, 6.5, 3, CYAN, INK, 2.2);
      for (const ex of [-2, 9]) {
        g.fillStyle = "#ffffff";
        g.beginPath();
        g.ellipse(ex, -1, 4.2, pose === "tumble" || tremble ? 5.3 : 4.5, 0, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = INK;
        g.lineWidth = 2;
        g.stroke();
        g.fillStyle = INK;
        const pj = tremble ? Math.sin(tremble * 48) * 1.2 : 0;
        g.beginPath();
        g.arc(ex + 1 + pj, -1, tremble ? 1.5 : 2.1, 0, Math.PI * 2);
        g.fill();
      }
      if (pose === "tumble" || cower > 0.3) {
        g.fillStyle = INK;
        g.beginPath();
        g.ellipse(4, 7.5, 4.5, tremble ? 5.2 : 4.2, 0, 0, Math.PI * 2);
        g.fill();
      } else {
        g.beginPath();
        g.moveTo(0, 7);
        g.quadraticCurveTo(5, 8.5, 9, 6);
        g.strokeStyle = INK;
        g.lineWidth = 2.2;
        g.stroke();
      }
    }

    g.beginPath();
    g.arc(0, -11, 16.5, Math.PI, 0);
    g.strokeStyle = ORANGE;
    g.lineWidth = 5;
    g.stroke();
    g.strokeStyle = INK;
    g.lineWidth = 1.8;
    g.stroke();
    rbox(g, -18, -11, 9, 14, 4.5, ORANGE, INK, 2.4);
    rbox(g, -16, -8, 4.5, 8, 2, CYAN, INK, 1.4);

    if (sweat) {
      const syOff = tremble ? (tremble * 12) % 8 : 0;
      poly(g, [[-21, -15 + syOff], [-25, -7 + syOff], [-17, -7 + syOff]], "#7cd8ff", INK, 1.6);
    }
    g.restore();

    const armRAng =
      pose === "victory" ? -2.25 :
      pose === "reach" ? -1.15 :
      pose === "rummage" ? -0.75 :
      pose === "tumble" ? -2.1 : 0.25;
    g.save();
    g.translate(12, -7);
    g.rotate(armRAng);
    rbox(g, -4, 0, 9, 21, 4.5, ORANGE, INK, 2.5);
    rbox(g, -3.5, 16, 7, 7, 3.5, "#ffcba4", INK, 2.2);
    if (holdingDetector) {
      drawDetectorProp(g, 0, 22, Math.PI * 0.92, 0.88, true, pulse);
    }
    g.restore();

    g.restore();
  }

  function drawAlleyBoss(g, x, y, st = {}) {
    const { dir = -1, bob = 0, kick = 0, point = 0 } = st;
    g.save();
    g.translate(x, y + bob);
    g.scale(dir, 1);

    g.fillStyle = "rgba(18, 23, 40, 0.36)";
    g.beginPath();
    g.ellipse(0, 44, 30, 8, 0, 0, Math.PI * 2);
    g.fill();

    rbox(g, -15, 16, 13, 24, 5, "#192038", INK, 2.8);
    rbox(g, -17, 35, 17, 10, 4, "#2c3452", INK, 2.6);

    g.save();
    g.translate(6, 16);
    g.rotate(kick * -1.45);
    rbox(g, -6, 0, 14, 24, 5, "#192038", INK, 2.8);
    rbox(g, -6, 19, 20, 12, 5, GOLD, INK, 2.8);
    g.restore();

    poly(g, [[-23, -18], [23, -18], [20, 20], [-20, 20]], "#7830b5", INK, 3);
    rbox(g, -9, -15, 18, 30, 4, "#24193d", INK, 2);
    g.beginPath();
    g.arc(2, -10, 9, 0.1, Math.PI - 0.1);
    g.strokeStyle = GOLD;
    g.lineWidth = 3.5;
    g.stroke();

    g.save();
    g.translate(0, -32);
    g.rotate(kick * -0.16);
    rbox(g, -17, -14, 34, 28, 9, "#e8b38d", INK, 3);
    poly(g, [[-19, -8], [-17, -23], [6, -29], [28, -19], [20, -8], [-18, -8]], "#1c223b", INK, 2.8);
    poly(g, [[-5, -7], [17, -9], [16, 1], [-3, 1]], "#121728", PINK, 2.2);
    poly(g, [[-2, 7], [13, 5], [10, 12], [0, 11]], "#ffffff", INK, 2.2);
    g.restore();

    g.save();
    g.translate(16, -12);
    g.rotate(point * -0.85 - kick * 0.5);
    rbox(g, -5, 0, 11, 24, 5, "#7830b5", INK, 2.6);
    rbox(g, -4, 19, 9, 9, 4, "#e8b38d", INK, 2.4);
    g.restore();

    g.restore();
  }

  function drawHenchman(g, x, y, bob = 0, col = "#354975", scale = 0.85) {
    g.save();
    g.translate(x, y + bob);
    g.scale(-scale, scale);
    g.fillStyle = "rgba(18, 23, 40, 0.30)";
    g.beginPath();
    g.ellipse(0, 38, 19, 6, 0, 0, Math.PI * 2);
    g.fill();
    rbox(g, -10, 14, 8, 20, 4, "#151d33", INK, 2.4);
    rbox(g, 2, 14, 8, 20, 4, "#151d33", INK, 2.4);
    rbox(g, -14, -12, 28, 28, 8, col, INK, 2.6);
    rbox(g, -13, -34, 26, 24, 9, "#e4b28e", INK, 2.6);
    poly(g, [[-15, -24], [-6, -39], [12, -37], [15, -24]], "#222b45", INK, 2.4);
    rbox(g, -2, -26, 15, 7, 3, INK, PINK, 1.6);
    g.beginPath();
    g.moveTo(0, -15);
    g.lineTo(10, -17);
    g.strokeStyle = INK;
    g.lineWidth = 2.2;
    g.stroke();
    g.restore();
  }

  function drawAlleyBackdrop(g, W, H, lidOpen = 0, lidSpin = 0, shakeX = 0, shakeY = 0) {
    g.save();
    g.translate(shakeX, shakeY);
    const sky = g.createLinearGradient(0, 0, 0, 455);
    sky.addColorStop(0, "#14182b");
    sky.addColorStop(0.6, "#222944");
    sky.addColorStop(1, "#323b5c");
    g.fillStyle = sky;
    g.fillRect(-60, -60, W + 120, 520);

    g.fillStyle = "#1c233b";
    g.fillRect(-60, 90, 185, 365);
    g.fillRect(280, 70, 200, 385);
    g.strokeStyle = "#111629";
    g.lineWidth = 2.2;
    for (let y = 110; y < 445; y += 28) {
      g.beginPath();
      g.moveTo(-60, y); g.lineTo(125, y);
      g.moveTo(280, y); g.lineTo(480, y);
      g.stroke();
    }
    rbox(g, 42, 118, 12, 338, 4, "#3b486b", INK, 2.6);
    rbox(g, 38, 108, 44, 14, 5, "#4f618f", INK, 2.6);
    poly(g, [[66, 122], [-15, 455], [175, 455]], "rgba(255, 224, 130, 0.11)", "", 0);

    g.fillStyle = "#2b3248";
    g.fillRect(-60, 455, W + 120, H - 380);
    g.fillStyle = "#121728";
    g.fillRect(-60, 452, W + 120, 5);

    rbox(g, 24, 386, 56, 70, 6, "#466257", INK, 2.8);
    for (const bx of [36, 50, 64]) rbox(g, bx - 2, 398, 4, 46, 2, "#293d35");
    rbox(g, 19, 376, 66, 14, 5, "#5c7d70", INK, 2.6);

    g.fillStyle = "#080b14";
    g.beginPath();
    g.ellipse(142, 496, 38, 12, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#52607d";
    g.lineWidth = 3;
    g.stroke();

    g.save();
    if (lidOpen > 0) {
      const lx = lerp(142, 232, Math.min(1, lidOpen * 1.4));
      const ly = 496 - Math.sin(Math.min(1, lidOpen) * Math.PI) * 110;
      g.translate(lx, ly);
      g.rotate(lidSpin);
    } else {
      g.translate(142, 496);
    }
    g.fillStyle = "#5b6985";
    g.beginPath();
    g.ellipse(0, 0, 37, 11, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 2.8;
    g.stroke();
    g.restore();

    g.restore();
  }

  function drawSewerDungeonBg(g, W, H, glowAmt = 0, pulse = 0) {
    g.fillStyle = "#101626";
    g.fillRect(-40, -40, W + 80, H + 80);
    g.fillStyle = "#172038";
    g.fillRect(-40, -40, W + 80, 425);
    g.strokeStyle = "#0d1221";
    g.lineWidth = 2.4;
    for (let y = 40; y < 385; y += 44) {
      g.beginPath();
      g.moveTo(-40, y);
      g.lineTo(W + 40, y);
      g.stroke();
    }
    poly(g, [[155, 0], [265, 0], [320, 480], [95, 480]], `rgba(43, 228, 199, ${0.06 + glowAmt * 0.08 + pulse * 0.04})`, "", 0);

    const floorGrad = g.createLinearGradient(0, 385, 0, H);
    floorGrad.addColorStop(0, "#3b4b6e");
    floorGrad.addColorStop(0.18, "#d9cea9");
    floorGrad.addColorStop(1, "#cfc39d");
    g.fillStyle = floorGrad;
    g.fillRect(-40, 385, W + 80, H - 340);
    g.fillStyle = INK;
    g.fillRect(-40, 383, W + 80, 4);

    g.strokeStyle = "rgba(18, 23, 40, 0.16)";
    g.lineWidth = 2;
    for (let x = -20; x < W + 40; x += 64) {
      g.beginPath();
      g.moveTo(x, 385);
      g.lineTo(x - 36, H + 40);
      g.stroke();
    }
    if (glowAmt > 0.05) {
      for (let i = 0; i < 4; i++) {
        const dx = 72 + i * 92;
        const dy = 525 + (i % 2) * 32;
        const s = 5 + pulse * 3 * glowAmt;
        poly(g, [[dx, dy - s], [dx + s, dy], [dx, dy + s], [dx - s, dy]], CYAN, "", 0);
      }
    }
  }

  function drawSceneChrome(g, W, H, tNow, audioLocked) {
    g.fillStyle = INK;
    g.fillRect(0, 0, W, 56);
    g.fillRect(0, H - 48, W, 48);

    const pct = clamp01(tNow / CUT_STARTS[10]);
    rbox(g, 24, H - 27, W - 48, 8, 4, "#243152");
    rbox(g, 24, H - 27, (W - 48) * pct, 8, 4, tNow >= 11.7 ? CYAN : GOLD);

    if (audioLocked) {
      g.fillStyle = "rgba(255, 246, 219, 0.72)";
      g.font = '800 11px "Microsoft YaHei","PingFang SC",system-ui,sans-serif';
      g.textAlign = "left";
      g.textBaseline = "middle";
      g.fillText("🔊 轻点任意处开声", 24, 28);
    }

    rbox(g, 320, 12, 86, 32, 9, GOLD, CREAM, 2);
    g.fillStyle = INK;
    g.font = '900 13px "Microsoft YaHei","PingFang SC",system-ui,sans-serif';
    g.textAlign = "center";
    g.fillText("跳过 ⏭", 363, 29);
  }

  return {
    start() {
      t = 0;
      active = true;
      firedKick = false;
      firedThud = false;
      firedDrop = false;
      finished = false;
    },
    getTime() { return t; },
    getScene() {
      for (let i = 0; i < CUT_STARTS.length - 1; i++) {
        if (t < CUT_STARTS[i + 1]) return i + 1;
      }
      return CUT_STARTS.length - 1;
    },
    isTransitioning() {
      return active && t >= CUT_STARTS[9]; // >= 16.5s
    },
    homeReveal() {
      if (t < 17.0) return 0;
      return easeOut((t - 17.0) / 1.4);
    },
    update(dt, hooks = {}) {
      if (!active || finished) return;
      t += Math.min(0.08, Math.max(0, dt));

      if (!firedKick && t >= 7.05) {
        firedKick = true;
        hooks.onSfx?.("kickImpact");
      }
      if (!firedThud && t >= 7.9) {
        firedThud = true;
        hooks.onSfx?.("thud");
      }
      if (!firedDrop && t >= 11.7) {
        firedDrop = true;
        hooks.onSfx?.("scanWake");
        hooks.onMusicDrop?.();
      }
      if (!finished && t >= CUT_STARTS[10]) {
        finished = true;
        active = false;
        hooks.onFinish?.();
      }
    },
    advance(hooks = {}) {
      if (!active || finished) return;
      for (let i = 1; i <= 9; i++) {
        if (t < CUT_STARTS[i]) {
          t = CUT_STARTS[i];
          if (t >= 7.05) firedKick = true;
          if (t >= 7.9) firedThud = true;
          if (t >= 11.7 && !firedDrop) {
            firedDrop = true;
            hooks.onSfx?.("scanWake");
            hooks.onMusicDrop?.();
          }
          return;
        }
      }
      finished = true;
      active = false;
      if (!firedDrop) {
        firedDrop = true;
        hooks.onMusicDrop?.();
      }
      hooks.onFinish?.();
    },
    draw(g, W, H, pulse = 0, audioLocked = false) {
      g.save();
      // Hard clip scene content inside Flash letterbox frame (y: 56..H-48) so zoom cuts never bleed!
      g.beginPath();
      g.rect(0, 56, W, H - 104);
      g.clip();

      if (t < 2.2) {
        // CUT 1: Wide Back-Alley Establishing Shot
        const walkIn = easeOut(t / 1.1);
        const sneakBob = Math.sin(t * 7.2) * 3.5;
        drawAlleyBackdrop(g, W, H);
        const gangX = lerp(475, 290, walkIn);
        drawHenchman(g, gangX + 58, 434, Math.sin(t * 7.2 + 1) * 3, "#3b4e7d", 0.82);
        drawHenchman(g, gangX + 92, 442, Math.sin(t * 7.2 + 2.2) * 3, "#4e3975", 0.78);
        drawAlleyBoss(g, gangX, 438, { dir: -1, bob: sneakBob, point: t >= 1.2 ? 1 : 0 });
        drawFlashHero(g, 132, 446, {
          dir: 1,
          bob: t < 1.1 ? Math.sin(t * 8) * 2.5 : 0,
          pose: t < 1.1 ? "rummage" : "idle",
          sweat: t >= 1.4
        });
      } else if (t < 4.3) {
        // CUT 2: Boss & Henchmen Dutch-Angle Medium Close-Up!
        const dt2 = t - 2.2;
        const punch = 1.62 + Math.min(0.08, dt2 * 0.04);
        g.save();
        g.translate(210, 390);
        g.rotate(-0.04);
        g.scale(punch, punch);
        g.translate(-292, -412);
        drawAlleyBackdrop(g, W, H);
        drawHenchman(g, 348, 434, Math.sin(t * 7 + 1) * 2.5, "#3b4e7d", 0.84);
        drawHenchman(g, 384, 442, Math.sin(t * 7 + 2) * 2.5, "#4e3975", 0.80);
        drawAlleyBoss(g, 286, 438, { dir: -1, bob: Math.sin(t * 7) * 3, point: 1 });
        g.restore();

        drawComicBubble(g, "嘿，想在这里捡垃圾吗？", 196, 178, {
          tailX: 212, tailY: 290, bg: CREAM, pop: dt2 / 0.2
        });
      } else if (t < 5.4) {
        // CUT 3: Hero Shocked Sweat Extreme Close-Up!
        const dt3 = t - 4.3;
        g.fillStyle = "#1b243d";
        g.fillRect(0, 56, W, H - 104);
        // Classic anime/Flash vertical gloom bars at top
        for (let i = 0; i < 8; i++) {
          const x = 32 + i * 52;
          g.fillStyle = "rgba(18, 23, 40, 0.55)";
          g.fillRect(x, 56, 14, 140 + (i % 3) * 24);
        }
        g.save();
        g.translate(212, 456);
        g.scale(2.25, 2.25);
        g.translate(-132, -424);
        drawFlashHero(g, 132, 446, {
          dir: 1, cower: 0.7, sweat: true, tremble: t, pose: "idle"
        });
        g.restore();

        drawComicBubble(g, "呃……？", 136, 178, {
          tailX: 186, tailY: 276, bg: "#e8f6ff", pop: dt3 / 0.16
        });
      } else if (t < 6.7) {
        // CUT 4: Villain Extreme Close-Up on Sunglasses & Evil Grin!
        const dt4 = t - 5.4;
        g.fillStyle = "#261238";
        g.fillRect(0, 56, W, H - 104);
        drawSpeedLines(g, W, H, "rgba(255, 60, 131, 0.34)", 32, -22);

        // Giant stylized shades + pompadour extreme close-up
        g.save();
        g.translate(210, 488);
        g.rotate(0.05);
        g.scale(2.65, 2.65);
        drawAlleyBoss(g, 10, 26, { dir: -1, point: 1 });
        // Moving white glare sweep across shades!
        const glareX = lerp(-36, 22, clamp01(dt4 / 0.85));
        poly(g, [[glareX, -42], [glareX + 10, -42], [glareX + 2, -26], [glareX - 8, -26]], "rgba(255,255,255,0.7)", "", 0);
        g.restore();

        drawComicBubble(g, "弱者，这里不属于你！", 210, 182, {
          tailX: 218, tailY: 302, bg: "#ffd1e3", jagged: true, pop: dt4 / 0.18
        });
      } else if (t < 7.05) {
        // CUT 5A: Giant Boot Wind-Up Close-Up!
        const dtB = clamp01((t - 6.7) / 0.35);
        g.fillStyle = "#191c30";
        g.fillRect(0, 56, W, H - 104);
        drawSpeedLines(g, W, H, "rgba(255, 216, 61, 0.32)", 36, 16);

        g.save();
        g.translate(245, 420);
        g.scale(2.55, 2.55);
        // Oversized kicking leg pulling back dramatically
        g.rotate(0.28 + dtB * 0.25);
        rbox(g, -22, -70, 32, 85, 10, "#192038", INK, 2.8);
        rbox(g, -34, 6, 48, 28, 8, GOLD, INK, 3);
        rbox(g, -28, 12, 24, 9, 4, CREAM);
        g.restore();

        burstShape(g, 118, 250, 56, 36, 9, GOLD, INK, 2.8);
        g.fillStyle = PINK;
        g.font = 'italic 900 18px "Arial Black","Microsoft YaHei",sans-serif';
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText("蓄力!", 118, 251);
      } else if (t < 8.2) {
        // CUT 5B: Wide Alley Kick Impact -> Hero flies into Open Sewer Manhole!
        const dtK = t - 7.05;
        const kickP = clamp01(dtK / 0.35);
        const shakeAmt = dtK < 0.45 ? (1 - dtK / 0.45) * 12 : 0;
        const sx = (Math.random() - 0.5) * shakeAmt;
        const sy = (Math.random() - 0.5) * shakeAmt;
        const lidProg = clamp01(dtK / 0.8);
        const lidClosedAfter = t >= 7.9 ? 0 : lidProg;

        drawAlleyBackdrop(g, W, H, lidClosedAfter, lidProg * 9, sx, sy);
        g.save();
        g.translate(sx, sy);
        drawSpeedLines(g, W, H, "rgba(255, 216, 61, 0.35)", 42, -16);
        drawHenchman(g, 348, 434, 0, "#3b4e7d", 0.82);
        drawHenchman(g, 382, 442, 0, "#4e3975", 0.78);
        drawAlleyBoss(g, 224, 438, { dir: -1, kick: Math.sin(Math.min(1, kickP * 1.4) * Math.PI * 0.55) });

        if (t < 7.9) {
          const dropK = clamp01(dtK / 0.85);
          const hx = lerp(132, 142, dropK);
          const hy = 446 - Math.sin(dropK * Math.PI) * 145 + dropK * dropK * 118;
          drawFlashHero(g, hx, hy, {
            dir: 1,
            rot: dropK * -Math.PI * 3.2,
            scale: Math.max(0.45, 1 - Math.max(0, dropK - 0.55) * 0.9),
            pose: "tumble"
          });
          if (dtK < 0.45) {
            const bScale = easeOutBack(dtK / 0.2);
            g.save();
            g.translate(174, 416);
            g.scale(bScale, bScale);
            burstShape(g, 0, 0, 56, 36, 11, GOLD, INK, 3);
            g.fillStyle = PINK;
            g.font = 'italic 900 22px "Arial Black",sans-serif';
            g.textAlign = "center";
            g.textBaseline = "middle";
            g.strokeStyle = INK;
            g.lineWidth = 4;
            g.strokeText("咣!! BAM!", 0, 1);
            g.fillText("咣!! BAM!", 0, 1);
            g.restore();
          }
          if (dtK >= 0.22) {
            drawComicBubble(g, "啊啊啊——!!", 136, 276, { tailX: 140, tailY: 344, bg: CREAM, pop: (dtK - 0.22) / 0.16 });
          }
        } else {
          const dk = (t - 7.9) / 0.3;
          g.fillStyle = `rgba(255, 246, 219, ${(1 - dk) * 0.65})`;
          for (const ox of [-26, 26]) {
            g.beginPath();
            g.arc(142 + ox * (1 + dk), 492 - dk * 14, 12 * (1 - dk * 0.4), 0, Math.PI * 2);
            g.fill();
          }
        }
        g.restore();

        if (t >= 7.95) {
          g.fillStyle = `rgba(16, 22, 38, ${clamp01((t - 7.95) / 0.25)})`;
          g.fillRect(0, 56, W, H - 104);
        }
      } else if (t < 10.2) {
        // CUT 6: Low-Angle Sewer Floor Close-Up -> Dizzy Hero wakes up
        const dt6 = t - 8.2;
        const sitK = clamp01((t - 9.2) / 0.6);
        g.save();
        g.translate(210, 410);
        g.scale(1.38, 1.38);
        g.translate(-164, -445);
        drawSewerDungeonBg(g, W, H, 0, 0);
        if (sitK < 0.45) {
          drawFlashHero(g, 152, 466, { dir: 1, pose: "down", dizzy: t });
        } else {
          drawFlashHero(g, 162, 462, { dir: 1, pose: "idle", cower: (1 - sitK) * 0.45 });
        }
        drawDetectorProp(g, 286, 488, 0.55, 1.05, true, 0.5 + 0.5 * Math.sin(t * 7));
        g.restore();

        if (dt6 >= 0.3) {
          drawComicBubble(g, "嘶……这里是下水道？", 174, 240, { tailX: 178, tailY: 374, bg: CREAM, pop: (dt6 - 0.3) / 0.2 });
        }
        if (dt6 < 0.35) {
          g.fillStyle = `rgba(16, 22, 38, ${1 - easeOut(dt6 / 0.35)})`;
          g.fillRect(0, 56, W, H - 104);
        }
      } else if (t < 11.7) {
        // CUT 7: Extreme Prop Close-Up on the Glowing Junk Detector!
        const dt7 = t - 10.2;
        const detPulse = 0.5 + 0.5 * Math.sin(t * 8.5);
        const grabK = clamp01((t - 11.05) / 0.65);

        g.save();
        g.translate(215, 420);
        g.scale(2.35, 2.35);
        g.translate(-278, -468);
        drawSewerDungeonBg(g, W, H, 0.15, detPulse);
        // Reaching Hero sleeve & hand enters frame cleanly from left
        if (grabK > 0) {
          const armX = lerp(176, 250, easeOut(grabK));
          const armY = lerp(498, 476, easeOut(grabK));
          g.save();
          g.translate(armX, armY);
          g.rotate(-0.2);
          rbox(g, -46, -6, 46, 13, 6, ORANGE, INK, 2.4);
          rbox(g, -2, -7, 13, 14, 6, "#ffcba4", INK, 2.2);
          g.restore();
        }
        drawDetectorProp(g, 278, 482, 0.45 - grabK * 0.2, 1.15, true, detPulse);
        g.restore();

        g.fillStyle = CYAN;
        g.font = '900 16px "Microsoft YaHei",system-ui,sans-serif';
        g.textAlign = "center";
        g.fillText("嘀… 嘀…", 294, 260 + Math.sin(t * 9) * 4);
        drawComicBubble(g, "嗯？这闪着光的家伙是……", 174, 180, {
          tailX: 112, tailY: 320, bg: "#d9fff9", pop: dt7 / 0.2
        });
      } else if (t < 13.0) {
        // CUT 8: Visor-Snap Hero Extreme Close-Up (Kick Drum Beat Drops Here!)
        const dt8 = t - 11.7;
        g.fillStyle = "#101626";
        g.fillRect(0, 56, W, H - 104);
        drawSpeedLines(g, W, H, `rgba(43, 228, 199, ${0.24 + pulse * 0.26})`, 30, 14);

        // Energy aura behind face
        g.save();
        g.globalAlpha = 0.28 + pulse * 0.35;
        burstShape(g, 210, 410, 165 + pulse * 20, 165 + pulse * 20, 14, CYAN, "", 0);
        g.restore();

        g.save();
        g.translate(210, 444 - pulse * 10);
        g.scale(2.15 + pulse * 0.08, 2.15 - pulse * 0.04);
        g.translate(-206, -448);
        drawFlashHero(g, 206, 466, {
          dir: 1,
          pose: "victory",
          visorDown: true,
          holdingDetector: true,
          pulse
        });
        g.restore();

        drawComicBubble(g, "这节拍……全身都燃起来了!!", 210, 178, {
          tailX: 210, tailY: 280, bg: "#d9fff9", jagged: true, pop: dt8 / 0.16
        });
      } else {
        // CUT 9: Wide Dungeon Sonar Reveal -> Shows Nearby Treasures!
        const dt9 = t - 13.0;
        drawSewerDungeonBg(g, W, H, 1.0, pulse);

        for (let rIdx = 0; rIdx < 3; rIdx++) {
          const rk = ((dt9 * 0.9 + rIdx * 0.33) % 1.2) / 1.2;
          g.save();
          g.globalAlpha = Math.max(0, (1 - rk) * 0.72);
          g.beginPath();
          g.arc(210, 444, 24 + rk * 250, 0, Math.PI * 2);
          g.strokeStyle = rIdx % 2 ? GOLD : CYAN;
          g.lineWidth = 4 - rk * 2;
          g.stroke();
          g.restore();
        }

        const pingItems = [
          { id: 0, label: "电池", x: 64,  y: 244, delay: 0.15, col: "#9eb8cc" },
          { id: 2, label: "火箭", x: 348, y: 238, delay: 0.35, col: CYAN },
          { id: 6, label: "黑胶", x: 74,  y: 590, delay: 0.55, col: "#d373ff" },
          { id: 5, label: "★金扭蛋!", x: 336, y: 584, delay: 0.75, col: GOLD }
        ];
        pingItems.forEach((p, idx) => {
          if (dt9 < p.delay) return;
          const pk = easeOutBack((dt9 - p.delay) / 0.28);
          const bobY = Math.sin(t * 4 + idx) * 3;
          g.save();
          g.translate(p.x, p.y + bobY);
          g.scale(pk, pk);
          rbox(g, -30, -30, 60, 60, 14, "rgba(24, 34, 62, 0.88)", p.col, 2.8);
          if (typeof toy === "function") toy(p.id, 0, -3, 0, 0.46);
          rbox(g, -34, 22, 68, 19, 6, p.col, INK, 1.8);
          g.fillStyle = INK;
          g.font = '900 10px "Microsoft YaHei",system-ui,sans-serif';
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillText(p.label, 0, 32);
          g.restore();
        });

        drawFlashHero(g, 206, 466, {
          dir: 1,
          pose: "victory",
          visorDown: true,
          holdingDetector: true,
          bob: -pulse * 9,
          scale: 1.06 + pulse * 0.04,
          pulse
        });

        if (dt9 >= 0.15 && dt9 < 1.85) {
          drawComicBubble(g, "探测仪能扫出附近所有垃圾?!", 210, 322, { tailX: 206, tailY: 406, bg: "#d9fff9", pop: (dt9 - 0.15) / 0.18 });
        } else if (dt9 >= 1.9) {
          drawComicBubble(g, "捡垃圾之旅，正式开演!!", 210, 322, { tailX: 206, tailY: 406, bg: GOLD, jagged: true, pop: (dt9 - 1.9) / 0.18 });
        }
      }

      g.restore();
      drawSceneChrome(g, W, H, t, audioLocked);
    },
    drawTransitionOverlay(g, W, H, pulse = 0) {
      if (t < CUT_STARTS[9]) return;
      const dt5 = t - CUT_STARTS[9];
      if (dt5 < 1.0) {
        const k = easeOut(dt5 / 1.0);
        g.save();
        g.globalAlpha = (1 - k) * 0.85;
        g.beginPath();
        g.arc(210, 294, 30 + k * 280, 0, Math.PI * 2);
        g.strokeStyle = CYAN;
        g.lineWidth = 6 * (1 - k) + 1.5;
        g.stroke();

        g.globalAlpha = (1 - k) * 0.65;
        g.fillStyle = INK;
        g.fillRect(0, 64, W, H - 64);
        g.restore();
      } else {
        g.save();
        g.globalAlpha = Math.max(0, 1 - (dt5 - 1.0) / 1.0) * 0.35;
        g.beginPath();
        g.arc(210, 294, 48 + pulse * 14, 0, Math.PI * 2);
        g.strokeStyle = CYAN;
        g.lineWidth = 2.5;
        g.stroke();
        g.restore();
      }
    }
  };
})();
