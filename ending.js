"use strict";
// Flash 2D Scrap-Mecha Finale Ending Cutscene:
// Cut 1 (0.0-2.0s): Hero bursts into Boss's Control Room
// Cut 2 (2.0-4.4s): Detector OVERDRIVE magnetically pulls scrap & collected treasures
// Cut 3 (4.4-7.6s): Iconic Scrap-Mecha Assembly Hero Pose (matches uploaded composition!)
// Cut 4 (7.6-10.8s): Rapid Heavy Punch Beatdown! Boss + Henchmen blasted skyward!
// Cut 5 (10.8-12.2s): Triumphant Victory Fade into Settlement

const ending = (() => {
  const INK = "#121728";
  const CREAM = "#fff6db";
  const CYAN = "#2be4c7";
  const ORANGE = "#ff6d1f";
  const BLUE = "#2f78c4";
  const BLUE_LIGHT = "#57a6eb";
  const GOLD = "#ffd83d";
  const PINK = "#ff3c83";

  const TOTAL_DUR = 12.2;
  let t = 0;
  let active = false;
  let finished = false;
  let lootIds = [2, 5, 6, 8];
  let firedAssemble = false;
  let punchMask = 0;

  const clamp01 = (v) => Math.max(0, Math.min(1, v));
  const lerp = (a, b, k) => a + (b - a) * k;
  const easeOut = (k) => 1 - Math.pow(1 - clamp01(k), 3);
  const easeOutBack = (k) => {
    const x = clamp01(k) - 1;
    return 1 + x * x * (2.7 * x + 1.7);
  };

  function rbox(g, x, y, w, h, r, fill, stroke = "", lw = 2.4) {
    g.beginPath();
    g.roundRect(x, y, w, h, Math.max(0, Math.min(r, w * 0.5, h * 0.5)));
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.lineJoin = "round"; g.stroke(); }
  }

  function poly(g, pts, fill, stroke = INK, lw = 2.4) {
    g.beginPath();
    pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.closePath();
    if (fill) { g.fillStyle = fill; g.fill(); }
    if (stroke) { g.strokeStyle = stroke; g.lineWidth = lw; g.lineJoin = "round"; g.stroke(); }
  }

  function burstShape(g, cx, cy, rx, ry, spikes, fill, stroke = INK, lw = 2.6) {
    const pts = [];
    for (let i = 0; i < spikes * 2; i++) {
      const a = (i / (spikes * 2)) * Math.PI * 2;
      const m = i % 2 ? 0.64 : 1.08;
      pts.push([cx + Math.cos(a) * rx * m, cy + Math.sin(a) * ry * m]);
    }
    poly(g, pts, fill, stroke, lw);
  }

  function drawComicBubble(g, text, x, y, opts = {}) {
    const { tailX = x, tailY = y + 34, bg = CREAM, textCol = INK, size = 14, pop = 1, jagged = false } = opts;
    if (pop <= 0.02) return;
    g.save();
    g.font = `900 ${size}px "Microsoft YaHei","PingFang SC",system-ui,sans-serif`;
    const bw = Math.min(378, Math.max(130, g.measureText(text).width + (jagged ? 92 : 30)));
    const bh = size + (jagged ? 40 : 22);
    const bx = Math.max(10, Math.min(420 - bw - 10, x - bw * 0.5));
    const by = Math.max(66, Math.min(675 - bh, y - bh * 0.5));
    const sc = easeOutBack(pop);
    g.translate(bx + bw * 0.5, by + bh * 0.5);
    g.scale(sc, sc);
    g.translate(-(bx + bw * 0.5), -(by + bh * 0.5));

    if (jagged) {
      burstShape(g, bx + bw * 0.5, by + bh * 0.5, bw * 0.58, bh * 0.72, 12, bg, INK, 2.8);
    } else {
      rbox(g, bx + 3, by + 4, bw, bh, 14, INK);
      rbox(g, bx, by, bw, bh, 14, bg, INK, 2.6);
      const baseL = Math.max(bx + 20, Math.min(bx + bw - 34, tailX - 8));
      poly(g, [[baseL, by + bh - 2], [tailX, tailY], [baseL + 16, by + bh - 2]], bg, INK, 2.4);
      rbox(g, baseL + 1, by + bh - 4, 14, 6, 2, bg);
    }
    g.fillStyle = textCol;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, bx + bw * 0.5, by + bh * 0.52);
    g.restore();
  }

  // Iconic Orange-Rollcage & Blue-Armed Scrap-Mecha inspired by reference composition!
  function drawScrapMecha(g, cx, cy, scale = 1, pose = "flex", pulse = 0, animT = 0) {
    g.save();
    g.translate(cx, cy);
    g.scale(scale, scale);

    // Waist / Heavy dark mechanical core & pelvis
    poly(g, [[-34, 48], [34, 48], [44, 118], [-44, 118]], "#1d2436", INK, 3);
    // Glowing orange energy conduits on torso core
    g.strokeStyle = ORANGE;
    g.lineWidth = 3;
    g.beginPath();
    g.moveTo(-22, 62); g.quadraticCurveTo(-8, 86, -14, 116);
    g.moveTo(22, 62); g.quadraticCurveTo(8, 86, 14, 116);
    g.stroke();
    // Hip wheel/drum servos
    for (const sx of [-42, 42]) {
      rbox(g, sx - 16, 100, 32, 34, 12, "#8c9bb3", INK, 2.8);
      rbox(g, sx - 9, 108, 18, 18, 7, ORANGE, INK, 2);
    }
    // Lower-left orange truck fender / junk bumper shield
    poly(g, [[-110, 62], [-28, 38], [-12, 130], [-115, 130]], ORANGE, INK, 3);
    poly(g, [[-98, 70], [-42, 54], [-34, 120], [-100, 120]], "#262f45", INK, 2.2);

    // Torso Blue Armored Backing Plate
    poly(g, [[-50, -64], [50, -64], [38, 52], [-38, 52]], BLUE, INK, 3);
    rbox(g, -28, -50, 56, 78, 10, "#1c3357", INK, 2.4);
    for (const vy of [-28, -10, 8]) {
      rbox(g, -18, vy, 36, 9, 3, BLUE_LIGHT, INK, 1.8);
    }

    // Iconic Orange Tubular Roll-Cage Exo-Frame over Chest!
    g.strokeStyle = INK;
    g.lineWidth = 13;
    g.lineCap = "round";
    g.lineJoin = "round";
    const drawCage = () => {
      g.beginPath();
      g.moveTo(-48, -48); g.lineTo(-42, 46); g.lineTo(42, 46); g.lineTo(48, -48);
      g.closePath();
      g.moveTo(-54, -22); g.quadraticCurveTo(0, -48, 54, -22);
      g.moveTo(-46, 12); g.lineTo(46, 12);
      g.moveTo(0, -64); g.lineTo(0, 46);
      g.stroke();
    };
    drawCage();
    g.strokeStyle = ORANGE;
    g.lineWidth = 7.5;
    drawCage();

    // Vertical Orange & Red Triple-Optic Sensor Head!
    g.save();
    g.translate(0, -76 - pulse * 3);
    // Neck pistons
    rbox(g, -13, -8, 26, 26, 4, "#92a4bf", INK, 2.4);
    rbox(g, -4, -6, 8, 24, 2, "#323d59", INK, 1.6);
    // Tall rectangular orange head housing + crest
    poly(g, [[-21, -70], [-10, -82], [14, -82], [23, -72], [20, -10], [-20, -10]], ORANGE, INK, 3);
    rbox(g, -13, -64, 26, 48, 5, "#421622", INK, 2.4);
    // Triple glowing crimson-orange scanner lenses (matches ref!)
    for (const [ey, er] of [[-53, 6], [-37, 8], [-22, 5.5]]) {
      g.fillStyle = "#ff2e3b";
      g.beginPath();
      g.arc(0, ey, er + pulse * 1.4, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#ffcf70";
      g.beginPath();
      g.arc(1.5, ey - 1.5, er * 0.42, 0, Math.PI * 2);
      g.fill();
    }
    g.restore();

    // Articulated Blue Arms & Orange Fists!
    for (const side of [-1, 1]) {
      const punchOff = pose === "punch"
        ? (side === 1 ? Math.max(0, Math.sin(animT * 24)) * 90 : Math.max(0, -Math.sin(animT * 24)) * 90)
        : 0;
      g.save();
      g.translate(side * 58, -42);
      // Big layered blue shoulder pauldron
      poly(g, [[-22 * side, -22], [22 * side, -16], [28 * side, 16], [-18 * side, 20]], BLUE, INK, 2.8);
      rbox(g, -12, -10, 24, 16, 5, BLUE_LIGHT, INK, 2);

      if (pose === "flex") {
        // Upper arm outward, forearm flexing UP with huge orange mechanical fist!
        g.save();
        g.rotate(side * -0.25);
        rbox(g, side > 0 ? 4 : -58, -8, 54, 22, 7, BLUE_LIGHT, INK, 2.8);
        g.translate(side * 66, 2);
        g.rotate(side * -0.22 - pulse * 0.08 * side);
        rbox(g, -12, -52, 24, 56, 8, BLUE, INK, 2.8);
        rbox(g, -6, -42, 12, 34, 4, "#92a4bf", INK, 1.8);
        // Chunky Orange Power Fist!
        rbox(g, -18, -78, 36, 32, 9, ORANGE, INK, 3);
        for (const ky of [-70, -61, -52]) rbox(g, -13, ky, 22, 6, 2, "#ffb347", INK, 1.4);
        g.restore();
      } else {
        // Forward smashing fist!
        const reach = 42 + punchOff;
        rbox(g, side > 0 ? 0 : -reach, -14, reach, 26, 8, BLUE_LIGHT, INK, 2.8);
        rbox(g, side > 0 ? reach - 8 : -reach - 28, -22, 38, 42, 10, ORANGE, INK, 3);
      }
      g.restore();
    }

    g.restore();
  }

  function drawSideHero(g, x, y, scale = 1, pulse = 0, facing = 1) {
    g.save();
    g.translate(x, y);
    g.scale(facing * scale, scale);
    // Cool hero in blue/orange jacket & spiky black/cyan hair with visor
    poly(g, [[-17, -14], [17, -14], [22, 38], [-22, 38]], ORANGE, INK, 2.6);
    rbox(g, -9, -12, 18, 44, 4, "#1f2d4d", INK, 2);
    // Head
    rbox(g, -13, -44, 26, 28, 8, "#ffcba4", INK, 2.6);
    poly(g, [[-17, -34], [-18, -50], [-6, -58], [2, -49], [12, -60], [19, -45], [16, -34]], "#18223d", INK, 2.4);
    rbox(g, -10, -35, 22, 9, 3, INK, INK, 2);
    rbox(g, -8, -33, 18, 5.5, 2, CYAN, INK, 1.4);
    g.restore();
  }

  function drawBossSprite(g, x, y, rot = 0, scale = 1, hit = false) {
    g.save();
    g.translate(x, y);
    g.rotate(rot);
    g.scale(scale, scale);
    poly(g, [[-22, -16], [22, -16], [19, 22], [-19, 22]], "#7830b5", INK, 2.8);
    rbox(g, -16, -42, 32, 26, 8, "#e8b38d", INK, 2.8);
    poly(g, [[-18, -34], [-15, -50], [8, -55], [24, -44], [16, -34]], "#1c223b", INK, 2.6);
    if (hit) {
      rbox(g, -12, -34, 24, 9, 3, PINK, GOLD, 2);
      poly(g, [[-6, -22], [8, -24], [6, -15], [-4, -15]], "#ffffff", INK, 2);
    } else {
      poly(g, [[-8, -34], [14, -36], [13, -27], [-6, -27]], INK, PINK, 2);
    }
    g.restore();
  }

  return {
    start(collectedIds = []) {
      t = 0;
      active = true;
      finished = false;
      firedAssemble = false;
      punchMask = 0;
      lootIds = collectedIds && collectedIds.length ? collectedIds.slice(0, 8) : [0, 2, 5, 6, 8, 10];
    },
    getTime() { return t; },
    isActive() { return active; },
    update(dt, hooks = {}) {
      if (!active || finished) return;
      t += Math.min(0.08, Math.max(0, dt));
      if (!firedAssemble && t >= 2.2) {
        firedAssemble = true;
        hooks.onSfx?.("mechaAssemble", 0);
      }
      const punchTimes = [7.75, 8.35, 8.95, 9.55];
      punchTimes.forEach((pt, i) => {
        if (!(punchMask & (1 << i)) && t >= pt) {
          punchMask |= (1 << i);
          hooks.onSfx?.("mechaPunch", i);
        }
      });
      if (!finished && t >= TOTAL_DUR) {
        finished = true;
        active = false;
        hooks.onFinish?.();
      }
    },
    skip(hooks = {}) {
      if (finished) return;
      finished = true;
      active = false;
      hooks.onFinish?.();
    },
    draw(g, W, H, pulse = 0) {
      g.save();
      g.fillStyle = INK;
      g.fillRect(0, 0, W, H);

      g.save();
      g.beginPath();
      g.rect(0, 56, W, H - 104);
      g.clip();

      if (t < 2.0) {
        // CUT 1: Control Room Door Kicked Open!
        g.fillStyle = "#18213a";
        g.fillRect(0, 56, W, H - 104);
        g.fillStyle = "#cfc39d";
        g.fillRect(0, 440, W, H - 440);
        const bossShake = Math.sin(t * 28) * 3;
        drawBossSprite(g, 290 + bossShake, 412, 0, 1.35, false);
        drawSideHero(g, lerp(40, 118, easeOut(t / 0.55)), 418, 1.25, pulse, 1);
        drawComicBubble(g, "老大的枪……该清账了！", 142, 232, { tailX: 120, tailY: 350, bg: "#d9fff9", pop: t / 0.25 });
        if (t > 0.7) {
          drawComicBubble(g, "怎么可能?! 居然真破门了!", 276, 296, { tailX: 290, tailY: 365, bg: "#ffd1e3", jagged: true, pop: (t - 0.7) / 0.2 });
        }
      } else if (t < 4.4) {
        // CUT 2: Junk Detector MAX OVERDRIVE — Pulls Scrap & Collected Toys!
        const dt2 = t - 2.0;
        g.fillStyle = "#131c33";
        g.fillRect(0, 56, W, H - 104);
        // Swirling cyan magnetic vortex lines
        for (let r = 0; r < 4; r++) {
          const rk = ((dt2 * 1.4 + r * 0.25) % 1);
          g.save();
          g.globalAlpha = rk * 0.7;
          g.beginPath();
          g.arc(210, 355, (1 - rk) * 230 + 24, 0, Math.PI * 2);
          g.strokeStyle = r % 2 ? CYAN : ORANGE;
          g.lineWidth = 4;
          g.stroke();
          g.restore();
        }
        // Pull collected treasures spiraling into the center!
        lootIds.forEach((tid, idx) => {
          const ang = idx * 1.1 + dt2 * 4.5;
          const dist = Math.max(12, 210 * (1 - easeOut(dt2 / 2.0)));
          const tx = 210 + Math.cos(ang) * dist;
          const ty = 340 + Math.sin(ang) * dist * 0.75;
          if (typeof toy === "function") toy(tid, tx, ty, ang * 0.4, 0.72);
        });
        drawSideHero(g, 210, 495, 1.35, pulse, 1);
        drawComicBubble(g, "探测仪最大功率——废铁合体!!", 210, 166, {
          tailX: 210, tailY: 260, bg: GOLD, jagged: true, pop: dt2 / 0.2
        });
      } else if (t < 7.6) {
        // CUT 3: HEROIC SCRAP-MECHA REVEAL (Exact Reference Composition!)
        const dt3 = t - 4.4;
        const enterK = easeOutBack(dt3 / 0.6);

        // Pale dusty daylight background with warm atmospheric haze (matches uploaded reference!)
        const sky = g.createLinearGradient(0, 56, 0, 540);
        sky.addColorStop(0, "#d8cfbe");
        sky.addColorStop(0.65, "#ece3d3");
        sky.addColorStop(1, "#c8b79f");
        g.fillStyle = sky;
        g.fillRect(0, 56, W, H - 104);

        // Distant hazy industrial skyline silhouette
        g.fillStyle = "rgba(148, 136, 120, 0.35)";
        g.fillRect(0, 395, 72, 130);
        g.fillRect(88, 412, 54, 110);
        g.fillRect(340, 385, 80, 140);

        // Dramatic airborne rust-red & dark scrap debris on upper-left (matches reference!)
        for (let i = 0; i < 16; i++) {
          const dx = 18 + ((i * 37) % 130);
          const dy = 110 + ((i * 53 + dt3 * 65) % 240);
          const sz = 4 + (i % 4) * 3.5;
          g.save();
          g.translate(dx, dy);
          g.rotate(dt3 * (1.2 + (i % 3)) + i);
          poly(g, [[-sz, -sz * 0.5], [sz, -sz * 0.3], [sz * 0.6, sz * 0.8], [-sz * 0.7, sz * 0.5]], i % 2 ? "#7a231c" : "#1c1f2e", "", 0);
          g.restore();
        }

        // Foreground scrap truck wreckage on lower-right
        poly(g, [[280, 620], [345, 455], [430, 415], [430, 695], [270, 695]], "#545966", INK, 3);
        poly(g, [[315, 520], [395, 470], [420, 570], [330, 610]], "#70788a", INK, 2.2);

        // Centerpiece: Iconic Orange-Rollcage Blue-Armed Scrap-Mecha!
        drawScrapMecha(g, 198, 495 + (1 - enterK) * 80 - pulse * 5, 1.06 * Math.min(1.04, enterK), "flex", pulse, dt3);

        // Hero standing beside lower-right leg in dusty blue/orange jacket!
        drawSideHero(g, 294, 572, 1.32, pulse, -1);

        if (dt3 >= 0.45) {
          drawComicBubble(g, "这就是我捡了一百把的成果——!!", 210, 142, {
            tailX: 292, tailY: 240, bg: GOLD, jagged: true, pop: (dt3 - 0.45) / 0.22
          });
        }
      } else if (t < 10.8) {
        // CUT 4: Comic Mecha Beatdown! Rapid Heavy Punches!
        const dt4 = t - 7.6;
        const jx = (Math.random() - 0.5) * 9;
        const jy = (Math.random() - 0.5) * 9;
        g.save();
        g.translate(jx, jy);
        g.fillStyle = "#2b1636";
        g.fillRect(-16, 56, W + 32, H - 104);
        // Diagonal speed lines
        g.strokeStyle = "rgba(255, 216, 61, 0.34)";
        g.lineWidth = 4;
        for (let y = 70; y < H - 50; y += 34) {
          g.beginPath(); g.moveTo(-20, y + 30); g.lineTo(W + 20, y - 30); g.stroke();
        }

        if (dt4 < 2.2) {
          drawScrapMecha(g, 130, 445, 0.92, "punch", pulse, dt4);
          const bx = 304 + Math.sin(dt4 * 34) * 14;
          const by = 415 + Math.cos(dt4 * 26) * 10;
          drawBossSprite(g, bx, by, Math.sin(dt4 * 18) * 0.45, 1.38, true);
          const punchLabels = ["ORA!!", "BAM!!", "KRASH!!", "KO!!"];
          const pIdx = Math.min(3, Math.floor(dt4 / 0.55));
          burstShape(g, 244, 345 - (pIdx % 2) * 35, 62, 34, 10, GOLD, INK, 3);
          g.fillStyle = PINK;
          g.font = 'italic 900 24px "Arial Black",sans-serif';
          g.textAlign = "center";
          g.textBaseline = "middle";
          g.fillText(punchLabels[pIdx], 244, 346 - (pIdx % 2) * 35);
        } else {
          // Final uppercut: Boss + Henchmen blasted skyward into a star twinkle!
          const flyK = easeOut((dt4 - 2.2) / 0.95);
          drawScrapMecha(g, 165, 505, 0.98, "flex", pulse, dt4);
          drawBossSprite(g, lerp(255, 360, flyK), lerp(360, 82, flyK), flyK * Math.PI * 5, Math.max(0.15, 1.2 - flyK * 1.0), true);
          drawComicBubble(g, "怎么这么硬的垃圾桶铁皮啊——!!", 215, 184, {
            tailX: 310, tailY: 130, bg: "#ffd1e3", jagged: true, pop: (dt4 - 2.2) / 0.18
          });
        }
        g.restore();
      } else {
        // CUT 5: Victory Sunset Horizon Fade
        const k = clamp01((t - 10.8) / 1.4);
        const sky = g.createLinearGradient(0, 56, 0, H - 48);
        sky.addColorStop(0, "#1d2b4d");
        sky.addColorStop(0.55, "#ff7b54");
        sky.addColorStop(1, "#ffd875");
        g.fillStyle = sky;
        g.fillRect(0, 56, W, H - 104);
        drawScrapMecha(g, 195, 515, 1.0, "flex", pulse, t);
        drawSideHero(g, 294, 580, 1.32, pulse, -1);
        g.fillStyle = `rgba(16, 22, 38, ${k * 0.72})`;
        g.fillRect(0, 56, W, H - 104);
      }

      g.restore();

      // Letterbox chrome + Progress bar + Skip button
      g.fillStyle = INK;
      g.fillRect(0, 0, W, 56);
      g.fillRect(0, H - 48, W, 48);
      rbox(g, 24, H - 27, W - 48, 8, 4, "#243152");
      rbox(g, 24, H - 27, (W - 48) * clamp01(t / TOTAL_DUR), 8, 4, GOLD);
      rbox(g, 320, 12, 86, 32, 9, GOLD, CREAM, 2);
      g.fillStyle = INK;
      g.font = '900 13px "Microsoft YaHei","PingFang SC",system-ui,sans-serif';
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText("跳过 ⏭", 363, 29);

      g.restore();
    }
  };
})();
