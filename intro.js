"use strict";
// Flash 2D vector cartoon intro cutscene ("深巷垃圾佬") + seamless transition into the live dungeon title screen.
const intro = (() => {
  const INK = "#121728";
  const CREAM = "#fff6db";
  const CYAN = "#2be4c7";
  const ORANGE = "#ff5e3a";
  const GOLD = "#ffd83d";
  const PINK = "#ff3c83";

  const SCENE_ENDS = [4.2, 7.4, 10.6, 14.8, 17.0];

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

  function drawComicBubble(g, text, x, y, opts = {}) {
    const {
      tailX = x,
      tailY = y + 36,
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
    const bw = Math.min(376, Math.max(130, tw + (jagged ? 64 : 30)));
    const bh = size + (jagged ? 34 : 24);
    const bx = Math.max(10, Math.min(420 - bw - 10, x - bw * 0.5));
    const by = Math.max(58, y - bh * 0.5);
    const sc = easeOutBack(pop);

    g.translate(bx + bw * 0.5, by + bh * 0.5);
    g.scale(sc, sc);
    g.translate(-(bx + bw * 0.5), -(by + bh * 0.5));

    // Tail polygon pointing toward speaker
    const baseL = Math.max(bx + 22, Math.min(bx + bw - 32, tailX - 8));
    const baseR = baseL + 16;
    const attachY = tailY >= by + bh * 0.5 ? by + bh - 4 : by + 4;
    poly(g, [[baseL + 2, attachY + 2], [tailX + 2, tailY + 2], [baseR + 2, attachY + 2]], INK, "", 0);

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
      poly(g, [[baseL, attachY], [tailX, tailY], [baseR, attachY]], bg, border, 2.6);
      poly(g, ptsB, bg, border, 3);
    } else {
      rbox(g, bx + 3, by + 4, bw, bh, 15, INK);
      rbox(g, bx, by, bw, bh, 15, bg, border, 2.8);
      poly(g, [[baseL, attachY], [tailX, tailY], [baseR, attachY]], bg, border, 2.6);
      // Cleanly hide inner seam line
      poly(g, [[baseL + 2, attachY - 1], [baseR - 2, attachY - 1], [baseR - 2, attachY + 3], [baseL + 2, attachY + 3]], bg, "", 0);
    }

    g.fillStyle = textCol;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, bx + bw * 0.5, by + bh * 0.52);
    g.restore();
  }

  // Matches the Hero's gold/cyan fork Trash Detector in hero3d.js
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

    // Metallic handle shaft
    rbox(g, -3.5, -14, 7, 26, 3, "#a8bdd1", INK, 2.4);
    // Cyan glowing sensor head & gold tuning-fork prongs
    rbox(g, -11, -24, 22, 11, 4, GOLD, INK, 2.4);
    rbox(g, -7, -22, 14, 6.5, 2.5, active ? "#96fff2" : CYAN, INK, 1.6);
    rbox(g, -10.5, -34, 6, 11, 2.5, GOLD, INK, 2.2);
    rbox(g, 4.5, -34, 6, 11, 2.5, GOLD, INK, 2.2);
    g.restore();
  }

  // Flash 2D cartoon version of the protagonist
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
      pose = "idle", // "idle" | "rummage" | "tumble" | "down" | "reach" | "victory"
      pulse = 0
    } = st;

    g.save();
    g.translate(x, y + bob);
    g.rotate(rot);
    g.scale(dir * scale, scale);

    // Contact shadow
    if (pose !== "tumble") {
      g.fillStyle = "rgba(18, 23, 40, 0.34)";
      g.beginPath();
      g.ellipse(0, 38, pose === "down" ? 32 : 22, 7, 0, 0, Math.PI * 2);
      g.fill();
    }

    if (pose === "down") {
      // Hero sprawled flat on dungeon floor looking dizzy
      g.save();
      g.translate(-4, 20);
      g.rotate(-0.18);
      rbox(g, -28, -10, 34, 18, 8, ORANGE, INK, 2.8);
      rbox(g, -14, -7, 10, 12, 3, CREAM, INK, 1.8);
      // Legs kicking up slightly
      rbox(g, -38, -2, 16, 10, 5, "#203052", INK, 2.4);
      rbox(g, -44, -6, 11, 13, 4, "#eef2f8", INK, 2.2);
      // Head propped up slightly
      g.translate(14, -10);
      rbox(g, -15, -16, 30, 28, 9, "#ffcba4", INK, 2.8);
      poly(g, [[-17, -10], [-10, -24], [-1, -18], [8, -27], [16, -15], [17, -4], [-17, -4]], "#213254", INK, 2.4);
      poly(g, [[2, -18], [9, -29], [14, -15]], CYAN, INK, 2);
      // X / wavy dizzy eyes
      g.strokeStyle = INK;
      g.lineWidth = 2.4;
      for (const ex of [-4, 8]) {
        g.beginPath();
        g.arc(ex, -1, 3.2, 0, Math.PI * 1.6);
        g.stroke();
      }
      // DJ headphone cup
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

    // Legs & cyan-sole sneakers
    const legSwing = pose === "victory" ? Math.sin(bob * 0.4) * 3 : 0;
    rbox(g, -12, 14, 10, 20, 4, "#203052", INK, 2.6);
    rbox(g, 2, 14 + legSwing * 0.4, 10, 20, 4, "#203052", INK, 2.6);
    rbox(g, -14, 29, 14, 9, 4, "#eef2f8", INK, 2.4);
    rbox(g, 1, 29 + legSwing * 0.4, 14, 9, 4, "#eef2f8", INK, 2.4);
    rbox(g, -14, 35, 14, 3.5, 2, CYAN, INK, 1.6);
    rbox(g, 1, 35 + legSwing * 0.4, 14, 3.5, 2, CYAN, INK, 1.6);

    // Torso: cream tee + orange bomber jacket + chest beat core
    rbox(g, -15, -12, 30, 29, 7, ORANGE, INK, 2.8);
    rbox(g, -7, -10, 14, 24, 3, CREAM, INK, 2);
    rbox(g, -4, -3, 8, 6, 2, CYAN, INK, 1.6);
    // Yellow backpack peeking behind
    rbox(g, -20, -10, 8, 22, 4, "#ffbe2e", INK, 2.4);

    // Left arm
    const armLAng = pose === "rummage" ? 0.55 : pose === "victory" ? -0.6 : cower ? -0.35 : 0.25;
    g.save();
    g.translate(-13, -7);
    g.rotate(armLAng);
    rbox(g, -5, 0, 9, 20, 4.5, ORANGE, INK, 2.5);
    rbox(g, -4, 15, 7, 7, 3.5, "#ffcba4", INK, 2.2);
    g.restore();

    // Head + spiky hair + cyan tuft + DJ headphones + visor
    g.save();
    g.translate(0, -25);
    g.rotate(cower ? -0.14 : pose === "victory" ? Math.sin(pulse * Math.PI) * 0.08 : 0);
    // Face
    rbox(g, -15, -14, 30, 27, 9, "#ffcba4", INK, 2.8);
    // Hair + cyan anime spike
    poly(g, [[-17, -6], [-18, -19], [-9, -24], [0, -18], [9, -26], [17, -14], [16, -5], [-16, -5]], "#213254", INK, 2.6);
    poly(g, [[2, -16], [9, -28], [14, -14]], CYAN, INK, 2.2);

    // Eyes / Expression
    if (visorDown) {
      // Snapped neon visor with starry gleaming highlight!
      rbox(g, -11, -7, 26, 10, 4, "#1e2e4f", INK, 2.4);
      rbox(g, -8, -5, 22, 6.5, 3, CYAN, INK, 1.5);
      starShape(g, 8, -2, 3.8 + pulse * 1.4, "#ffffff", "", 0);
      // Big confident grin
      g.beginPath();
      g.arc(3, 5, 5.5, 0.1, Math.PI - 0.1);
      g.strokeStyle = INK;
      g.lineWidth = 2.4;
      g.stroke();
    } else {
      // Pushed-up visor forehead band
      rbox(g, -13, -15, 26, 6.5, 3, CYAN, INK, 2.2);
      // Wide expressive cartoon eyes
      for (const ex of [-2, 9]) {
        g.fillStyle = "#ffffff";
        g.beginPath();
        g.ellipse(ex, -1, 4.2, pose === "tumble" ? 5.2 : 4.5, 0, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = INK;
        g.lineWidth = 2;
        g.stroke();
        g.fillStyle = INK;
        g.beginPath();
        g.arc(ex + 1, -1, 2.1, 0, Math.PI * 2);
        g.fill();
      }
      if (pose === "tumble" || cower > 0.3) {
        g.fillStyle = INK;
        g.beginPath();
        g.ellipse(4, 7.5, 4.5, 4.2, 0, 0, Math.PI * 2);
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

    // DJ Headphone arch & earcup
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
      poly(g, [[-21, -15], [-25, -7], [-17, -7]], "#7cd8ff", INK, 1.6);
    }
    g.restore();

    // Right arm (reaches / holds Junk Detector or rusty tin can)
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

  // Alley Boss & sneaky henchmen
  function drawAlleyBoss(g, x, y, st = {}) {
    const { dir = -1, bob = 0, kick = 0, point = 0 } = st;
    g.save();
    g.translate(x, y + bob);
    g.scale(dir, 1);

    // Shadow
    g.fillStyle = "rgba(18, 23, 40, 0.36)";
    g.beginPath();
    g.ellipse(0, 44, 30, 8, 0, 0, Math.PI * 2);
    g.fill();

    // Back leg
    rbox(g, -15, 16, 13, 24, 5, "#192038", INK, 2.8);
    rbox(g, -17, 35, 17, 10, 4, "#2c3452", INK, 2.6);

    // Kicking front leg (rotates sharply forward during kick!)
    g.save();
    g.translate(6, 16);
    g.rotate(kick * -1.45);
    rbox(g, -6, 0, 14, 24, 5, "#192038", INK, 2.8);
    rbox(g, -6, 19, 20, 12, 5, GOLD, INK, 2.8); // heavy Flash kicker boot!
    g.restore();

    // Bulky purple-pink villain jacket + gold chain
    poly(g, [[-23, -18], [23, -18], [20, 20], [-20, 20]], "#7830b5", INK, 3);
    rbox(g, -9, -15, 18, 30, 4, "#24193d", INK, 2);
    // Gold chain & skull buckle
    g.beginPath();
    g.arc(2, -10, 9, 0.1, Math.PI - 0.1);
    g.strokeStyle = GOLD;
    g.lineWidth = 3.5;
    g.stroke();

    // Head + menacing pompadour + dark shades + smirk
    g.save();
    g.translate(0, -32);
    g.rotate(kick * -0.16);
    rbox(g, -17, -14, 34, 28, 9, "#e8b38d", INK, 3);
    // Chunky cartoon pompadour hair
    poly(g, [[-19, -8], [-17, -23], [6, -29], [28, -19], [20, -8], [-18, -8]], "#1c223b", INK, 2.8);
    // Purple angular shades
    poly(g, [[-5, -7], [17, -9], [16, 1], [-3, 1]], "#121728", PINK, 2.2);
    // Evil jagged grin
    poly(g, [[-2, 7], [13, 5], [10, 12], [0, 11]], "#ffffff", INK, 2.2);
    g.restore();

    // Pointing / menacing arm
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
    // Snicker grin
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
    // Deep dusk-purple gritty alleyway sky
    const sky = g.createLinearGradient(0, 0, 0, 455);
    sky.addColorStop(0, "#14182b");
    sky.addColorStop(0.6, "#222944");
    sky.addColorStop(1, "#323b5c");
    g.fillStyle = sky;
    g.fillRect(-20, -20, W + 40, 480);

    // Brick walls + halftone strip + gritty pipes
    g.fillStyle = "#1c233b";
    g.fillRect(-20, 90, 145, 365);
    g.fillRect(280, 70, 160, 385);
    g.strokeStyle = "#111629";
    g.lineWidth = 2.2;
    for (let y = 110; y < 445; y += 28) {
      g.beginPath();
      g.moveTo(-20, y); g.lineTo(125, y);
      g.moveTo(280, y); g.lineTo(440, y);
      g.stroke();
    }
    // Crooked streetlamp + warm cone
    rbox(g, 42, 118, 12, 338, 4, "#3b486b", INK, 2.6);
    rbox(g, 38, 108, 44, 14, 5, "#4f618f", INK, 2.6);
    poly(g, [[66, 122], [-15, 455], [175, 455]], "rgba(255, 224, 130, 0.11)", "", 0);

    // Cobble alley floor
    g.fillStyle = "#2b3248";
    g.fillRect(-20, 455, W + 40, H - 430);
    g.fillStyle = "#121728";
    g.fillRect(-20, 452, W + 40, 5);

    // Overflowing trash bin & stray cardboard box
    rbox(g, 24, 386, 56, 70, 6, "#466257", INK, 2.8);
    for (const bx of [36, 50, 64]) rbox(g, bx - 2, 398, 4, 46, 2, "#293d35");
    rbox(g, 19, 376, 66, 14, 5, "#5c7d70", INK, 2.6);

    // Manhole shaft on the alley floor (x=108..178)
    g.fillStyle = "#080b14";
    g.beginPath();
    g.ellipse(142, 496, 38, 12, 0, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#52607d";
    g.lineWidth = 3;
    g.stroke();

    // Heavy iron manhole cover (either seated or popped/spinning away!)
    g.save();
    if (lidOpen > 0) {
      const lx = lerp(142, 232, Math.min(1, lidOpen * 1.4));
      const ly = 496 - Math.sin(Math.min(1, lidOpen) * Math.PI) * 110;
      g.translate(lx, ly);
      g.rotate(lidSpin);
      g.fillStyle = "#5b6985";
      g.beginPath();
      g.ellipse(0, 0, 37, 11, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 2.8;
      g.stroke();
    } else {
      g.translate(142, 496);
      g.fillStyle = "#5b6985";
      g.beginPath();
      g.ellipse(0, 0, 37, 11, 0, 0, Math.PI * 2);
      g.fill();
      g.strokeStyle = INK;
      g.lineWidth = 2.8;
      g.stroke();
    }
    g.restore();

    g.restore();
  }

  function drawSewerDungeonBg(g, W, H, glowAmt = 0, pulse = 0) {
    // Subterranean comic brick dungeon (matches art.js palette!)
    g.fillStyle = "#101626";
    g.fillRect(0, 0, W, H);
    // Stone bricks wall top
    g.fillStyle = "#172038";
    g.fillRect(0, 0, W, 385);
    g.strokeStyle = "#0d1221";
    g.lineWidth = 2.4;
    for (let y = 40; y < 385; y += 44) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(W, y);
      g.stroke();
    }
    // Shaft of light from manhole high above
    poly(g, [[155, 0], [265, 0], [320, 480], [95, 480]], `rgba(43, 228, 199, ${0.06 + glowAmt * 0.08 + pulse * 0.04})`, "", 0);

    // Warm comic floor tiles matching art.js (#e8dec0 / #dfd4b2)
    const floorGrad = g.createLinearGradient(0, 385, 0, H);
    floorGrad.addColorStop(0, "#3b4b6e");
    floorGrad.addColorStop(0.18, "#d9cea9");
    floorGrad.addColorStop(1, "#cfc39d");
    g.fillStyle = floorGrad;
    g.fillRect(0, 385, W, H - 385);
    g.fillStyle = INK;
    g.fillRect(0, 383, W, 4);

    // Subtle tile diamonds & rhythm glow on floor once detector wakes!
    g.strokeStyle = "rgba(18, 23, 40, 0.16)";
    g.lineWidth = 2;
    for (let x = 30; x < W; x += 64) {
      g.beginPath();
      g.moveTo(x, 385);
      g.lineTo(x - 36, H);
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
    // Letterbox comic frame bars
    g.fillStyle = INK;
    g.fillRect(0, 0, W, 56);
    g.fillRect(0, H - 48, W, 48);

    // Progress timeline bar at bottom
    const pct = clamp01(tNow / SCENE_ENDS[4]);
    rbox(g, 24, H - 27, W - 48, 8, 4, "#243152");
    rbox(g, 24, H - 27, (W - 48) * pct, 8, 4, tNow >= 10.6 ? CYAN : GOLD);

    g.fillStyle = "rgba(255, 246, 219, 0.72)";
    g.font = '800 11px "Microsoft YaHei","PingFang SC",system-ui,sans-serif';
    g.textAlign = "left";
    g.textBaseline = "middle";
    g.fillText(audioLocked ? "🔊 点按屏幕开启音效 / 下一幕" : "点按屏幕快进剧情", 24, 28);

    // Skip button visual (hitbox registered by main.js)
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
      for (let i = 0; i < SCENE_ENDS.length; i++) {
        if (t < SCENE_ENDS[i]) return i + 1;
      }
      return 5;
    },
    isTransitioning() {
      return active && t >= SCENE_ENDS[3];
    },
    homeReveal() {
      if (t < 15.3) return 0;
      return easeOut((t - 15.3) / 1.4);
    },
    update(dt, hooks = {}) {
      if (!active || finished) return;
      t += Math.min(0.08, Math.max(0, dt));

      if (!firedKick && t >= 6.2) {
        firedKick = true;
        hooks.onSfx?.("kickImpact");
      }
      if (!firedThud && t >= 7.1) {
        firedThud = true;
        hooks.onSfx?.("thud");
      }
      if (!firedDrop && t >= 10.6) {
        firedDrop = true;
        hooks.onSfx?.("scanWake");
        hooks.onMusicDrop?.();
      }
      if (!finished && t >= SCENE_ENDS[4]) {
        finished = true;
        active = false;
        hooks.onFinish?.();
      }
    },
    advance(hooks = {}) {
      if (!active || finished) return;
      if (t < SCENE_ENDS[0]) {
        t = SCENE_ENDS[0];
      } else if (t < SCENE_ENDS[1]) {
        firedKick = true;
        firedThud = true;
        t = SCENE_ENDS[1];
      } else if (t < SCENE_ENDS[2]) {
        t = SCENE_ENDS[2];
        if (!firedDrop) {
          firedDrop = true;
          hooks.onSfx?.("scanWake");
          hooks.onMusicDrop?.();
        }
      } else if (t < SCENE_ENDS[3]) {
        if (!firedDrop) {
          firedDrop = true;
          hooks.onMusicDrop?.();
        }
        t = SCENE_ENDS[3];
      } else {
        finished = true;
        active = false;
        if (!firedDrop) {
          firedDrop = true;
          hooks.onMusicDrop?.();
        }
        hooks.onFinish?.();
      }
    },
    draw(g, W, H, pulse = 0, audioLocked = false) {
      g.save();
      if (t < SCENE_ENDS[1]) {
        // SCENES 1 & 2: Dark Back-Alley Provocation + Kick into Sewer
        const walkIn = easeOut(t / 1.0);
        const sneakBob = Math.sin(t * 7.2) * 3.5;
        const kickP = clamp01((t - 6.2) / 0.35);
        const kickWindup = t >= 5.8 && t < 6.2 ? clamp01((t - 5.8) / 0.4) : 0;
        const shakeAmt = t >= 6.2 && t < 6.65 ? (1 - (t - 6.2) / 0.45) * 11 : 0;
        const sx = (Math.random() - 0.5) * shakeAmt;
        const sy = (Math.random() - 0.5) * shakeAmt;

        const lidProg = t >= 6.2 ? clamp01((t - 6.2) / 0.8) : 0;
        const lidClosedAfter = t >= 7.1 ? 0 : lidProg;
        drawAlleyBackdrop(g, W, H, lidClosedAfter, lidProg * 9, sx, sy);

        g.save();
        g.translate(sx, sy);

        // Flash speed lines during villain intimidation & kick!
        if (t >= 4.2 && t < 6.7) {
          g.strokeStyle = t >= 6.2 ? "rgba(255, 216, 61, 0.38)" : "rgba(255, 60, 131, 0.24)";
          g.lineWidth = 3;
          for (let i = 0; i < 9; i++) {
            const ly = 130 + i * 44;
            g.beginPath();
            g.moveTo(0, ly);
            g.lineTo(W, ly - 16);
            g.stroke();
          }
        }

        // Boss + 2 cheeky henchmen enter from right
        const gangX = lerp(475, 290, walkIn);
        drawHenchman(g, gangX + 58, 434, Math.sin(t * 7.2 + 1) * 3, "#3b4e7d", 0.82);
        drawHenchman(g, gangX + 92, 442, Math.sin(t * 7.2 + 2.2) * 3, "#4e3975", 0.78);
        drawAlleyBoss(g, t >= 5.7 ? lerp(290, 224, clamp01((t - 5.7) / 0.5)) : gangX, 438, {
          dir: -1,
          bob: t < 5.7 ? sneakBob : 0,
          point: t >= 0.7 && t < 5.8 ? 1 : 0,
          kick: t >= 6.2 ? Math.sin(Math.min(1, kickP * 1.4) * Math.PI * 0.55) : -kickWindup * 0.38
        });

        // Protagonist: rummaging -> cowering -> tumbling into open sewer!
        if (t < 6.2) {
          drawFlashHero(g, 132, 446, {
            dir: 1,
            cower: t >= 3.8 ? easeOut((t - 3.8) / 0.5) : 0,
            sweat: t >= 1.2,
            bob: t < 1.0 ? Math.sin(t * 8) * 2.5 : 0,
            pose: t < 0.85 ? "rummage" : "idle"
          });
        } else if (t < 7.1) {
          const dropK = clamp01((t - 6.2) / 0.85);
          const hx = lerp(132, 142, dropK);
          const hy = 446 - Math.sin(dropK * Math.PI) * 140 + dropK * dropK * 115;
          drawFlashHero(g, hx, hy, {
            dir: 1,
            rot: dropK * -Math.PI * 3.2,
            scale: Math.max(0.45, 1 - Math.max(0, dropK - 0.55) * 0.9),
            pose: "tumble"
          });
          // Comic BAM starburst at kick point
          if (t < 6.65) {
            const bScale = easeOutBack((t - 6.2) / 0.22);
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
          if (t >= 6.42 && t < 7.08) {
            drawComicBubble(g, "啊啊啊——!!", 136, 304, { tailX: 140, tailY: 360, bg: CREAM, pop: (t - 6.42) / 0.16 });
          }
        } else {
          // Slam dust puff on closed manhole cover
          const dk = (t - 7.1) / 0.3;
          g.fillStyle = `rgba(255, 246, 219, ${(1 - dk) * 0.6})`;
          for (const ox of [-26, 26]) {
            g.beginPath();
            g.arc(142 + ox * (1 + dk), 492 - dk * 14, 12 * (1 - dk * 0.4), 0, Math.PI * 2);
            g.fill();
          }
        }

        // Villain dialogue bubbles
        if (t >= 0.75 && t < 4.05) {
          drawComicBubble(g, "嘿，想在这里捡垃圾吗？", 252, 272, { tailX: 274, tailY: 374, bg: CREAM, pop: (t - 0.75) / 0.22 });
        } else if (t >= 4.2 && t < 5.9) {
          drawComicBubble(g, "弱者，这里不属于你！", 232, 260, { tailX: 258, tailY: 364, bg: "#ffd1e3", jagged: true, pop: (t - 4.2) / 0.18 });
        }
        g.restore();

        // Dark iris fade at end of Scene 2
        if (t >= 7.15) {
          const fk = clamp01((t - 7.15) / 0.25);
          g.fillStyle = `rgba(16, 22, 38, ${fk})`;
          g.fillRect(0, 0, W, H);
        }
      } else {
        // SCENES 3 & 4: Dungeon Wakeup -> Finds Detector -> Rhythm & Radar Awakens!
        const awake = t >= 10.6;
        const glowAmt = awake ? clamp01((t - 10.6) / 0.5) : 0;
        drawSewerDungeonBg(g, W, H, glowAmt, awake ? pulse : 0);

        if (t < 10.6) {
          // Scene 3: Waking up + noticing glowing Junk Detector on floor
          const sitK = clamp01((t - 8.4) / 0.7);
          const reachK = clamp01((t - 9.65) / 0.9);
          const detPulse = 0.5 + 0.5 * Math.sin(t * 7);

          // Lying down -> sitting/reaching Hero
          if (sitK < 0.45) {
            drawFlashHero(g, 146, 466, { dir: 1, pose: "down", dizzy: t });
          } else {
            drawFlashHero(g, lerp(146, 178, reachK), 462, {
              dir: 1,
              pose: reachK > 0.2 ? "reach" : "idle",
              cower: (1 - sitK) * 0.4
            });
          }

          // Detector waiting on the dungeon tiles (until grabbed at 10.55s)
          if (t < 10.55) {
            drawDetectorProp(g, lerp(278, 224, reachK), lerp(488, 456, reachK), 0.55, 1.08, true, detPulse);
            g.fillStyle = CYAN;
            g.font = '900 12px "Microsoft YaHei",system-ui,sans-serif';
            g.textAlign = "center";
            g.fillText("嘀… 嘀…", 278, 438 + Math.sin(t * 8) * 3);
          }

          if (t >= 7.8 && t < 9.5) {
            drawComicBubble(g, "嘶……这里是下水道？", 174, 344, { tailX: 158, tailY: 432, bg: CREAM, pop: (t - 7.8) / 0.2 });
          } else if (t >= 9.55 && t < 10.55) {
            drawComicBubble(g, "嗯？那边闪着光的家伙是……", 222, 340, { tailX: 186, tailY: 422, bg: "#d9fff9", pop: (t - 9.55) / 0.18 });
          }

          // Circular iris reveal entering Scene 3
          if (t < 7.9) {
            const ik = 1 - easeOut((t - 7.4) / 0.5);
            g.fillStyle = `rgba(16, 22, 38, ${ik})`;
            g.fillRect(0, 0, W, H);
          }
        } else {
          // Scene 4: Detector picked up! Beat kicks in! Sonar reveals hidden loot all around!
          const dt4 = t - 10.6;
          // Expanding sonar rings synchronized with detector activation & beat
          for (let rIdx = 0; rIdx < 3; rIdx++) {
            const rk = ((dt4 * 0.9 + rIdx * 0.33) % 1.2) / 1.2;
            g.save();
            g.globalAlpha = Math.max(0, (1 - rk) * 0.72);
            g.beginPath();
            g.arc(210, 444, 24 + rk * 250, 0, Math.PI * 2);
            g.strokeStyle = rIdx % 2 ? GOLD : CYAN;
            g.lineWidth = 4 - rk * 2;
            g.stroke();
            g.restore();
          }

          // Hidden treasures / containers detected behind brick shadows!
          const pingItems = [
            { id: 0, label: "电池", x: 64,  y: 252, delay: 0.25, col: "#9eb8cc" },
            { id: 2, label: "火箭", x: 348, y: 244, delay: 0.45, col: CYAN },
            { id: 6, label: "黑胶", x: 74,  y: 590, delay: 0.65, col: "#d373ff" },
            { id: 5, label: "★金扭蛋!", x: 336, y: 584, delay: 0.85, col: GOLD }
          ];
          pingItems.forEach((p, idx) => {
            if (dt4 < p.delay) return;
            const pk = easeOutBack((dt4 - p.delay) / 0.3);
            const bobY = Math.sin(t * 4 + idx) * 3;
            g.save();
            g.translate(p.x, p.y + bobY);
            g.scale(pk, pk);
            rbox(g, -30, -30, 60, 60, 14, "rgba(24, 34, 62, 0.88)", p.col, 2.8);
            if (typeof toy === "function") {
              toy(p.id, 0, -3, 0, 0.46);
            }
            rbox(g, -34, 22, 68, 19, 6, p.col, INK, 1.8);
            g.fillStyle = INK;
            g.font = '900 10px "Microsoft YaHei",system-ui,sans-serif';
            g.textAlign = "center";
            g.textBaseline = "middle";
            g.fillText(p.label, 0, 32);
            g.restore();
          });

          // Hero bobbing vigorously on the beat with visor DOWN & Detector held high!
          drawFlashHero(g, 206, 466, {
            dir: 1,
            pose: "victory",
            visorDown: true,
            holdingDetector: true,
            bob: -pulse * 9,
            scale: 1.06 + pulse * 0.04,
            pulse
          });

          if (dt4 >= 0.35 && dt4 < 2.25) {
            drawComicBubble(g, "这探测仪能扫出附近所有垃圾?!", 210, 322, { tailX: 206, tailY: 406, bg: "#d9fff9", pop: (dt4 - 0.35) / 0.2 });
          } else if (dt4 >= 2.3) {
            drawComicBubble(g, "捡垃圾之旅，正式开演!!", 210, 322, { tailX: 206, tailY: 406, bg: GOLD, jagged: true, pop: (dt4 - 2.3) / 0.2 });
          }
        }
      }

      drawSceneChrome(g, W, H, t, audioLocked);
      g.restore();
    },
    // Rendered right above live renderDungeon() during Scene 5 (14.8s..17.0s) for seamless iris handoff!
    drawTransitionOverlay(g, W, H, pulse = 0) {
      if (t < SCENE_ENDS[3]) return;
      const dt5 = t - SCENE_ENDS[3];
      if (dt5 < 1.0) {
        const k = easeOut(dt5 / 1.0);
        // Sonar ripple around center Hero fading smoothly
        g.save();
        g.globalAlpha = (1 - k) * 0.85;
        g.beginPath();
        g.arc(210, 294, 30 + k * 280, 0, Math.PI * 2);
        g.strokeStyle = CYAN;
        g.lineWidth = 6 * (1 - k) + 1.5;
        g.stroke();

        // Dark vignette opening up from center
        g.globalAlpha = (1 - k) * 0.65;
        g.fillStyle = INK;
        g.fillRect(0, 64, W, H - 64);
        g.restore();
      } else {
        // Subtle lingering beat pulse ring around Hero while title settles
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
