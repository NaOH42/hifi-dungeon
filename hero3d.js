"use strict";
// Real-time 3D-to-2D Cel-Shaded Comic Hero Renderer (3渲2 · Hi-Fi RUSH / Orbitals style).
// Renders an articulated 3D character mesh from a micro-top-down 3/4 oblique camera,
// applies hard 3-band comic cel-shading + rim highlights + halftone shadow hatching,
// and wraps the entire 3D silhouette in a bold comic ink outline via offscreen silhouette stamping.

const hero3D = (() => {
  const BUF = 180;
  const buf = document.createElement("canvas");
  buf.width = BUF;
  buf.height = BUF;
  const bg = buf.getContext("2d");

  const maskBuf = document.createElement("canvas");
  maskBuf.width = BUF;
  maskBuf.height = BUF;
  const mg = maskBuf.getContext("2d");

  // Camera pitch (~41 deg micro-top-down) & directional comic key light
  const CAM_TILT = 0.72;
  const COS_T = Math.cos(CAM_TILT);
  const SIN_T = Math.sin(CAM_TILT);
  // Key light from top-front-left (normalized)
  const LX = -0.42, LY = 0.78, LZ = 0.46;
  // Rim light from back-top-right
  const RX = 0.62, RY = 0.56, RZ = -0.55;

  // Color palette with pre-tuned Hi-Fi RUSH cel-shade ramps: [highlight, base, shadow]
  const PAL = {
    skin:     ["#ffe6cb", "#ffcba4", "#d68d76"],
    jacket:   ["#ff8859", "#ff5e3a", "#b82c2c"],
    jacketDk: ["#475c82", "#283858", "#151e34"],
    tee:      ["#ffffff", "#fff6db", "#cad4e0"],
    pants:    ["#354c78", "#203052", "#121a30"],
    shoe:     ["#fff7df", "#eef2f8", "#9cb0c9"],
    cyan:     ["#a2ffef", "#2be4c7", "#118a88"],
    gold:     ["#fff494", "#ffd83d", "#c78114"],
    pink:     ["#ff8cb8", "#ff3c83", "#a81856"],
    hair:     ["#3e598c", "#213254", "#10182b"],
    hairTip:  ["#7affec", "#2be4c7", "#158f8c"],
    visor:    ["#d8fffb", "#39f5da", "#0e9b9b"],
    metal:    ["#e6eff7", "#a8bdd1", "#576e87"],
    pack:     ["#ffe978", "#ffbe2e", "#bd6c12"]
  };

  // Transform helpers (3D point rotation + translation)
  function rotX(p, a) {
    if (!a) return p;
    const c = Math.cos(a), s = Math.sin(a);
    return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c];
  }
  function rotY(p, a) {
    if (!a) return p;
    const c = Math.cos(a), s = Math.sin(a);
    return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
  }
  function rotZ(p, a) {
    if (!a) return p;
    const c = Math.cos(a), s = Math.sin(a);
    return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]];
  }

  // Generate 3D box faces in local space (outward CCW normals)
  function makeBox(cx, cy, cz, sx, sy, sz, pal, faceOverrides = null) {
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const v = [
      [cx - hx, cy - hy, cz + hz], // 0: front-bot-left (+Z is front)
      [cx + hx, cy - hy, cz + hz], // 1: front-bot-right
      [cx + hx, cy + hy, cz + hz], // 2: front-top-right
      [cx - hx, cy + hy, cz + hz], // 3: front-top-left
      [cx - hx, cy - hy, cz - hz], // 4: back-bot-left
      [cx + hx, cy - hy, cz - hz], // 5: back-bot-right
      [cx + hx, cy + hy, cz - hz], // 6: back-top-right
      [cx - hx, cy + hy, cz - hz]  // 7: back-top-left
    ];
    const quads = [
      { idx: [0, 1, 2, 3], n: [0, 0, 1], tag: "front" },
      { idx: [5, 4, 7, 6], n: [0, 0, -1], tag: "back" },
      { idx: [3, 2, 6, 7], n: [0, 1, 0], tag: "top" },
      { idx: [4, 5, 1, 0], n: [0, -1, 0], tag: "bottom" },
      { idx: [1, 5, 6, 2], n: [1, 0, 0], tag: "right" },
      { idx: [4, 0, 3, 7], n: [-1, 0, 0], tag: "left" }
    ];
    return quads.map((q) => ({
      pts: q.idx.map((i) => v[i]),
      n: q.n,
      pal: (faceOverrides && faceOverrides[q.tag]) || pal,
      emissive: Boolean(faceOverrides && faceOverrides[q.tag + "Glow"])
    }));
  }

  // Generate 3D faceted octagonal cylinder along X, Y, or Z
  function makeCyl(cx, cy, cz, r, len, axis, sides, pal, capGlow = false) {
    const faces = [];
    const half = len * 0.5;
    const ringA = [], ringB = [];
    for (let i = 0; i < sides; i++) {
      const a = (i / sides) * Math.PI * 2;
      const ca = Math.cos(a) * r, sa = Math.sin(a) * r;
      if (axis === "x") {
        ringA.push([cx - half, cy + sa, cz + ca]);
        ringB.push([cx + half, cy + sa, cz + ca]);
      } else if (axis === "y") {
        ringA.push([cx + ca, cy - half, cz + sa]);
        ringB.push([cx + ca, cy + half, cz + sa]);
      } else {
        ringA.push([cx + ca, cy + sa, cz - half]);
        ringB.push([cx + ca, cy + sa, cz + half]);
      }
    }
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      const midA = ((i + 0.5) / sides) * Math.PI * 2;
      const cn = Math.cos(midA), sn = Math.sin(midA);
      const n = axis === "x" ? [0, sn, cn] : axis === "y" ? [cn, 0, sn] : [cn, sn, 0];
      const pts = axis === "y"
        ? [ringA[i], ringA[j], ringB[j], ringB[i]]
        : [ringA[i], ringB[i], ringB[j], ringA[j]];
      faces.push({ pts, n, pal, emissive: false });
    }
    // End caps (outward CCW)
    const nA = axis === "x" ? [-1, 0, 0] : axis === "y" ? [0, -1, 0] : [0, 0, -1];
    const nB = axis === "x" ? [1, 0, 0] : axis === "y" ? [0, 1, 0] : [0, 0, 1];
    if (axis === "x") {
      faces.push({ pts: ringA.slice(), n: nA, pal, emissive: capGlow });
      faces.push({ pts: ringB.slice().reverse(), n: nB, pal, emissive: capGlow });
    } else {
      faces.push({ pts: ringA.slice().reverse(), n: nA, pal, emissive: capGlow });
      faces.push({ pts: ringB.slice(), n: nB, pal, emissive: capGlow });
    }
    return faces;
  }

  // Generate 3D pyramid/spike (for anime spiky hair tufts!)
  function makeSpike(bx, by, bz, tx, ty, tz, r, pal) {
    const dx = tx - bx, dy = ty - by, dz = tz - bz;
    const len = Math.hypot(dx, dy, dz) || 1;
    const ux = dx / len, uy = dy / len, uz = dz / len;
    // Arbitrary perpendicular basis
    const ref = Math.abs(uy) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let ax = ref[1] * uz - ref[2] * uy;
    let ay = ref[2] * ux - ref[0] * uz;
    let az = ref[0] * uy - ref[1] * ux;
    const al = Math.hypot(ax, ay, az) || 1;
    ax /= al; ay /= al; az /= al;
    const cx = uy * az - uz * ay;
    const cy = uz * ax - ux * az;
    const cz = ux * ay - uy * ax;

    const base = [];
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const c = Math.cos(a) * r, s = Math.sin(a) * r;
      base.push([bx + ax * c + cx * s, by + ay * c + cy * s, bz + az * c + cz * s]);
    }
    const tip = [tx, ty, tz];
    const faces = [];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const p0 = base[i], p1 = base[j];
      const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
      const e2 = [tip[0] - p0[0], tip[1] - p0[1], tip[2] - p0[2]];
      let nx = e1[1] * e2[2] - e1[2] * e2[1];
      let ny = e1[2] * e2[0] - e1[0] * e2[2];
      let nz = e1[0] * e2[1] - e1[1] * e2[0];
      const nl = Math.hypot(nx, ny, nz) || 1;
      faces.push({ pts: [p0, p1, tip], n: [nx / nl, ny / nl, nz / nl], pal, emissive: false });
    }
    return faces;
  }

  // Transform a part's faces by local pivot rotation, offset, then root yaw/lean/squash
  function emitPart(out, faces, localRot, localPos, rootState, depthBias = 0) {
    const { yaw, leanX, bobY, sx, sy, sz } = rootState;
    for (let i = 0; i < faces.length; i++) {
      const f = faces[i];
      // Transform normal
      let n = f.n;
      if (localRot[0]) n = rotX(n, localRot[0]);
      if (localRot[1]) n = rotY(n, localRot[1]);
      if (localRot[2]) n = rotZ(n, localRot[2]);
      if (leanX) n = rotX(n, leanX);
      n = rotY(n, yaw);
      const nl = Math.hypot(n[0], n[1], n[2]) || 1;
      const wx = n[0] / nl, wy = n[1] / nl, wz = n[2] / nl;

      // Transform vertices to world, then camera
      const proj = [];
      let avgCamZ = 0;
      for (let k = 0; k < f.pts.length; k++) {
        let p = f.pts[k];
        if (localRot[0]) p = rotX(p, localRot[0]);
        if (localRot[1]) p = rotY(p, localRot[1]);
        if (localRot[2]) p = rotZ(p, localRot[2]);
        p = [p[0] + localPos[0], p[1] + localPos[1], p[2] + localPos[2]];
        if (leanX) p = rotX(p, leanX);
        p = [p[0] * sx, p[1] * sy + bobY, p[2] * sz];
        p = rotY(p, yaw);

        // Micro-top-down 3/4 oblique camera projection:
        // World +X = right, +Y = up, +Z = toward viewer (South)
        const camX = p[0];
        const camY = p[1] * COS_T - p[2] * SIN_T;
        const camZ = p[1] * SIN_T + p[2] * COS_T; // larger camZ = closer to camera
        const persp = 1 / (1 - camZ * 0.0024);
        proj.push([BUF * 0.5 + camX * persp, BUF * 0.67 - camY * persp]);
        avgCamZ += camZ;
      }
      avgCamZ = avgCamZ / f.pts.length + depthBias;

      // 2D winding check for crisp backface culling (canvas Y is flipped down, so CCW world -> negative signed area)
      const a = proj[0], b = proj[1], c = proj[2];
      const cross = (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
      if (cross >= 0.4) continue; // Back-facing

      // Hard 3-band Cel Shading
      const ndotl = wx * LX + wy * LY + wz * LZ;
      const rim = Math.max(0, wx * RX + wy * RY + wz * RZ);
      let color;
      let isShadow = false;
      if (f.emissive) {
        color = f.pal[0];
      } else if (ndotl > 0.62) {
        color = f.pal[0];
      } else if (ndotl > 0.06) {
        color = f.pal[1];
      } else {
        color = f.pal[2];
        isShadow = true;
      }

      out.push({
        proj,
        z: avgCamZ,
        color,
        isShadow,
        rim: rim > 0.58 && !f.emissive,
        emissive: f.emissive
      });
    }
  }

  // Pre-build static local-space 3D limb geometries once for zero-allocation speed!
  const GEO = {
    torso: [
      ...makeBox(0, 7, 0, 21, 18, 13, PAL.jacket, { front: PAL.tee }),
      // Jacket lapels / sides on front
      ...makeBox(-7.5, 7.2, 5.4, 6.2, 17.5, 3.2, PAL.jacket),
      ...makeBox(7.5, 7.2, 5.4, 6.2, 17.5, 3.2, PAL.jacket),
      // Glowing cyan chest beat core
      ...makeBox(0, 8.2, 6.8, 7.2, 5.2, 1.4, PAL.cyan, { front: PAL.cyan, frontGlow: true }),
      // High collar
      ...makeBox(0, 17, -1, 18, 4.5, 11, PAL.jacketDk),
      // Waist belt
      ...makeBox(0, -1.5, 0, 20, 4.2, 12.5, PAL.pants)
    ],
    backpack: [
      ...makeBox(0, 8, -9.5, 16, 15, 7.5, PAL.pack),
      ...makeBox(0, 12, -13.4, 11, 4.2, 2.2, PAL.cyan, { back: PAL.cyan, backGlow: true }),
      ...makeBox(0, 4, -13.4, 9, 4.5, 2, PAL.jacketDk),
      // Antenna on backpack
      ...makeBox(5.5, 19, -9.5, 2.2, 8.5, 2.2, PAL.metal),
      ...makeBox(5.5, 23.8, -9.5, 4.2, 4.2, 4.2, PAL.pink, { frontGlow: true, backGlow: true, topGlow: true })
    ],
    head: [
      // Stylized comic head
      ...makeBox(0, 9.5, 0, 19.5, 18.5, 18.5, PAL.skin, { back: PAL.hair, top: PAL.hair }),
      // Cool wrap-around neon visor goggles across eyes
      ...makeBox(0, 10.6, 8.8, 17.6, 6.2, 3.4, PAL.visor, { front: PAL.visor, frontGlow: true }),
      ...makeBox(0, 10.6, 7.2, 20.6, 7.4, 3.6, PAL.jacketDk),
      // Hair cap & anime spiky tufts!
      ...makeBox(0, 18.4, -0.5, 20.6, 5.5, 19.8, PAL.hair),
      ...makeSpike(-5, 19.5, 5, -10, 28, 12, 4.5, PAL.hair),
      ...makeSpike(1, 20, 6, 4, 30, 14, 4.8, PAL.hairTip),
      ...makeSpike(6, 19.5, 3, 13, 27, 9, 4.2, PAL.hair),
      ...makeSpike(-2, 20, -4, -7, 29, -12, 5.0, PAL.hair),
      ...makeSpike(4, 19.5, -5, 11, 27, -13, 4.5, PAL.hairTip),
      // Chunky DJ Headphones (arch + glowing left/right ear-cups)
      ...makeBox(0, 21.8, 0, 23, 3.4, 5.5, PAL.jacket),
      ...makeCyl(-11.8, 10.5, 0, 6.2, 4.8, "x", 8, PAL.jacket),
      ...makeCyl(-13.8, 10.5, 0, 3.8, 1.4, "x", 8, PAL.cyan, true),
      ...makeCyl(11.8, 10.5, 0, 6.2, 4.8, "x", 8, PAL.jacket),
      ...makeCyl(13.8, 10.5, 0, 3.8, 1.4, "x", 8, PAL.cyan, true)
    ],
    leg: [
      ...makeBox(0, -5.5, 0, 7.6, 10, 7.6, PAL.pants),
      ...makeBox(0, -12.5, 1.6, 8.6, 6.2, 11.4, PAL.shoe),
      // Neon cyan sneaker sole
      ...makeBox(0, -15.8, 1.6, 9.0, 2.2, 11.8, PAL.cyan, { frontGlow: true, leftGlow: true, rightGlow: true })
    ],
    armL: [
      ...makeBox(0, -5.5, 0, 6.4, 12, 6.4, PAL.jacket),
      ...makeBox(0, -12.2, 0.4, 6.8, 5.4, 6.8, PAL.jacketDk)
    ],
    armRWithTool: [
      ...makeBox(0, -5.5, 0, 6.4, 12, 6.4, PAL.jacket),
      ...makeBox(0, -12.2, 0.8, 6.8, 5.4, 6.8, PAL.jacketDk),
      // Rhythm Beat-Wrench / Keytar Baton held in right hand!
      ...makeBox(0, -13.2, 9.5, 3.4, 3.6, 18, PAL.metal),
      ...makeBox(0, -13.2, 20.5, 11.5, 5.2, 7.6, PAL.gold, { front: PAL.cyan, frontGlow: true }),
      ...makeBox(-4.6, -13.2, 25.2, 3.2, 4.6, 4.6, PAL.gold),
      ...makeBox(4.6, -13.2, 25.2, 3.2, 4.6, 4.6, PAL.gold)
    ]
  };

  function renderPose({ yaw, walkPhase, speed, pulse, swing, dash, hurt, bagCount, hypeEnergy, hopZ, mobileRendering }) {
    const runAmt = Math.min(1, speed);
    const stride = Math.sin(walkPhase) * 0.72 * runAmt;
    const bounce = Math.abs(Math.sin(walkPhase)) * 3.8 * runAmt + pulse * (3.2 + hypeEnergy * 1.4) + hopZ * 22;
    const swingAngle = swing > 0 ? Math.sin(swing * Math.PI) * 1.9 : 0;

    // Squash & stretch synced to beat / dash / hurt / hop
    const beatSquash = pulse * 0.055;
    const hurtShake = hurt > 0 ? Math.sin(hurt * 36) * 0.28 : 0;
    const rootState = {
      yaw: yaw + hurtShake + (swing > 0 ? Math.sin(swing * Math.PI) * 0.45 : 0),
      leanX: runAmt * 0.22 + dash * 0.36 - hurt * 0.35,
      bobY: bounce,
      sx: 1 + beatSquash - dash * 0.12 + hurt * 0.15 - hopZ * 0.06,
      sy: 1 - beatSquash * 0.8 + dash * 0.14 - hurt * 0.14 + hopZ * 0.12,
      sz: 1 + beatSquash + dash * 0.16 - hopZ * 0.06
    };

    const faces = [];

    // Legs (pivoted at hip y = 16)
    emitPart(faces, GEO.leg, [stride, 0, 0], [-5.2, 16, 0], rootState, -1);
    emitPart(faces, GEO.leg, [-stride, 0, 0], [5.2, 16, 0], rootState, -1);

    // Torso & Backpack (base at y = 18)
    const torsoTwist = Math.sin(walkPhase) * 0.12 * runAmt;
    emitPart(faces, GEO.torso, [0, torsoTwist, 0], [0, 18, 0], rootState, 0);
    // Backpack bobs slightly with bag load!
    const packBob = Math.sin(walkPhase * 2) * 0.06 * runAmt + (bagCount > 0 ? pulse * 0.08 : 0);
    emitPart(faces, GEO.backpack, [packBob, torsoTwist, 0], [0, 18.5, 0], rootState, -0.5);

    // Arms (pivoted at shoulders y = 30.5)
    emitPart(faces, GEO.armL, [-stride * 0.85 - 0.12, 0, 0.18], [-13.5, 30.5, 0], rootState, 0.5);
    const armRPitch = swing > 0 ? -1.45 + swingAngle : stride * 0.85 - 0.25;
    const armRYaw = swing > 0 ? -0.45 + swingAngle * 0.5 : 0;
    emitPart(faces, GEO.armRWithTool, [armRPitch, armRYaw, -0.18], [13.5, 30.5, 0], rootState, 1.0);

    // Head (pivoted at neck y = 34.5) with cute Hi-Fi RUSH beat head-bob!
    const headPitch = pulse * 0.12 - runAmt * 0.08;
    const headRoll = Math.sin(walkPhase) * 0.06 * runAmt;
    emitPart(faces, GEO.head, [headPitch, -torsoTwist * 0.4, headRoll], [0, 34.5, 0], rootState, 2.0);

    // Painter's sort back-to-front by camera depth
    faces.sort((a, b) => a.z - b.z);

    // 1) Draw cel-shaded 3D polygons onto offscreen buffer
    bg.clearRect(0, 0, BUF, BUF);
    bg.lineJoin = "round";
    bg.lineCap = "round";

    for (let i = 0; i < faces.length; i++) {
      const f = faces[i];
      const pts = f.proj;
      bg.beginPath();
      bg.moveTo(pts[0][0], pts[0][1]);
      for (let k = 1; k < pts.length; k++) bg.lineTo(pts[k][0], pts[k][1]);
      bg.closePath();

      bg.fillStyle = f.color;
      bg.fill();

      // Comic rim-light accent pop
      if (f.rim) {
        bg.strokeStyle = "rgba(255, 246, 219, 0.6)";
        bg.lineWidth = 1.8;
        bg.stroke();
      }

      // Crisp inner comic ink contour (drawn BEFORE shadow hatch so path stays exact!)
      bg.strokeStyle = "#121728";
      bg.lineWidth = 1.6;
      bg.stroke();

      // Subtle comic cross-hatch shadow detail clipped strictly inside shadow faces
      if (f.isShadow && !mobileRendering) {
        bg.save();
        bg.clip();
        bg.strokeStyle = "rgba(10, 14, 28, 0.30)";
        bg.lineWidth = 1.1;
        let minX = pts[0][0], maxX = pts[0][0], minY = pts[0][1], maxY = pts[0][1];
        for (let k = 1; k < pts.length; k++) {
          if (pts[k][0] < minX) minX = pts[k][0];
          if (pts[k][0] > maxX) maxX = pts[k][0];
          if (pts[k][1] < minY) minY = pts[k][1];
          if (pts[k][1] > maxY) maxY = pts[k][1];
        }
        const span = Math.max(maxX - minX, maxY - minY) + 12;
        bg.beginPath();
        for (let h = -span; h <= span; h += 5.5) {
          bg.moveTo(minX + h, minY - 4);
          bg.lineTo(minX + h + span, minY + span - 4);
        }
        bg.stroke();
        bg.restore();
      }
    }

    // 2) Generate solid deep-ink silhouette mask for bold Hi-Fi RUSH outer comic outline
    mg.globalCompositeOperation = "source-over";
    mg.clearRect(0, 0, BUF, BUF);
    mg.drawImage(buf, 0, 0);
    mg.globalCompositeOperation = "source-in";
    mg.fillStyle = "#121728";
    mg.fillRect(0, 0, BUF, BUF);
  }

  let lastPoseTime = -Infinity;
  let lastAction = -1;
  function drawHero(ctx, screenX, screenY, state) {
    const {
      yaw = 0, walkPhase = 0, speed = 0, pulse = 0, swing = 0, dash = 0,
      hurt = 0, scale = 1, bagCount = 0, hypeEnergy = 0, hopZ = 0,
      mobileRendering = false, clock = 0
    } = state;
    const action = (swing > 0 ? 1 : 0) + (hurt > 0 ? 2 : 0) + (dash > 0 ? 4 : 0);
    // Keep world movement and beat effects at full speed while reusing the mobile pose.
    if (!mobileRendering || action !== lastAction || clock < lastPoseTime || clock - lastPoseTime >= 1 / 30 - 0.001) {
      renderPose({ yaw, walkPhase, speed, pulse, swing, dash, hurt, bagCount, hypeEnergy, hopZ, mobileRendering });
      lastPoseTime = clock;
      lastAction = action;
    }

    // 3) Composite onto world canvas: ground contact shadow + beat ring + bold comic silhouette + cel-shaded 3D hero!
    const drawW = BUF * 0.62 * scale;
    const drawH = BUF * 0.62 * scale;
    const dx = screenX - drawW * 0.5;
    const dy = screenY - drawH * 0.67;

    // Ground comic contact shadow & beat pulse ring
    ctx.save();
    ctx.translate(screenX, screenY + 2 * scale);
    ctx.beginPath();
    ctx.ellipse(0, 0, (17 + pulse * (4.5 + hypeEnergy * 2.5)) * scale, (10 + pulse * (2.5 + hypeEnergy * 1.4)) * scale, 0, 0, Math.PI * 2);
    ctx.strokeStyle = dash > 0
      ? "#2be4c7"
      : hypeEnergy >= 0.65 && pulse > 0.35
        ? "rgba(255, 216, 61, 0.72)"
        : "rgba(43, 228, 199, 0.48)";
    ctx.lineWidth = (2 + pulse * (1.4 + hypeEnergy * 0.8)) * scale;
    ctx.stroke();

    const shScale = Math.max(0.65, 1 - hopZ * 0.26);
    ctx.beginPath();
    ctx.ellipse(0, 0, 14.5 * scale * shScale, 8.2 * scale * shScale, 0, 0, Math.PI * 2);
    ctx.fillStyle = "rgba(18, 23, 40, 0.55)";
    ctx.fill();
    ctx.restore();

    // The small mobile sprite needs fewer outline stamps.
    const ol = 2.6 * scale;
    const outlineSteps = mobileRendering ? 4 : 8;
    for (let k = 0; k < outlineSteps; k++) {
      const a = (k / outlineSteps) * Math.PI * 2;
      ctx.drawImage(maskBuf, dx + Math.cos(a) * ol, dy + Math.sin(a) * ol, drawW, drawH);
    }

    // Cel-shaded 3D hero on top!
    ctx.drawImage(buf, dx, dy, drawW, drawH);

    // Swing comic arc VFX in front of hero when interacting!
    if (swing > 0) {
      ctx.save();
      ctx.translate(screenX, screenY - 14 * scale);
      const aimX = Math.sin(yaw);
      const aimY = Math.cos(yaw) * 0.72;
      const baseA = Math.atan2(aimY, aimX);
      ctx.strokeStyle = "#121728";
      ctx.lineWidth = 9 * scale;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.arc(0, 0, 26 * scale, baseA - 1.1, baseA + 1.1);
      ctx.stroke();
      ctx.strokeStyle = "#ffd83d";
      ctx.lineWidth = 5 * scale;
      ctx.beginPath();
      ctx.arc(0, 0, 26 * scale, baseA - 1.0, baseA + 1.0);
      ctx.stroke();
      ctx.restore();
    }
  }

  return { drawHero };
})();
