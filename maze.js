"use strict";
// Procedural 3-tier (hidden) room-graph dungeon generator with 6 distinct puzzle types,
// directional exit floor signs, beat-lasers, and line-of-sight fog-of-war.

function shuffled(list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Trace 45-degree mirror beam inside a mirror puzzle room.
// mirror.dir: 0 = "/" (SW<->NE, NW<->SE), 1 = "\" (NW<->SE? wait: / reflects (1,0)->(0,-1), \ reflects (1,0)->(0,1))
function traceMirrorBeam(mp, cells, W, H) {
  const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1]];
  let cx = mp.emitter.x;
  let cy = mp.emitter.y;
  let dx = dirs[mp.emitter.dir][0];
  let dy = dirs[mp.emitter.dir][1];
  const points = [[cx + 0.5, cy + 0.5]];
  let hitReceiver = false;

  for (let step = 0; step < 24; step++) {
    cx += dx;
    cy += dy;
    if (cx < 0 || cy < 0 || cx >= W || cy >= H) break;
    const c = cells[cy * W + cx];
    if (c === 0 || c === 3) {
      // Stop right at wall edge
      points.push([cx + 0.5 - dx * 0.45, cy + 0.5 - dy * 0.45]);
      break;
    }
    points.push([cx + 0.5, cy + 0.5]);

    if (cx === mp.receiver.x && cy === mp.receiver.y) {
      hitReceiver = true;
      break;
    }

    const mir = mp.mirrors.find((m) => m.x === cx && m.y === cy);
    if (mir) {
      if (mir.type === 0) {
        // "/" mirror: (1,0)->(0,-1), (0,1)->(-1,0), (-1,0)->(0,1), (0,-1)->(1,0)
        const ndx = -dy;
        const ndy = -dx;
        dx = ndx;
        dy = ndy;
      } else {
        // "\" mirror: (1,0)->(0,1), (0,1)->(1,0), (-1,0)->(0,-1), (0,-1)->(-1,0)
        const ndx = dy;
        const ndy = dx;
        dx = ndx;
        dy = ndy;
      }
    }
  }
  mp.beam = points;
  mp.hit = hitReceiver;
  return hitReceiver;
}

function pickWeighted(items, weights) {
  let sum = 0;
  for (let i = 0; i < weights.length; i++) sum += Math.max(0, weights[i]);
  let r = Math.random() * (sum || 1);
  for (let i = 0; i < items.length; i++) {
    r -= Math.max(0, weights[i]);
    if (r <= 0) return items[i];
  }
  return items[items.length - 1];
}

function newMaze(careerScore = 0, meta = {}) {
  // Hidden 3-tier sizing based on player's cumulative extracted score (never exposed in UI)
  const runsPlayed = Math.max(0, Number(meta.runsPlayed) || 0);
  const discoveredCount = Math.max(0, Number(meta.discoveredCount) || 0);
  const prog = Math.min(1, runsPlayed * 0.10 + (careerScore / 3600) * 0.25 + (discoveredCount / 12) * 0.18);
  const tier = careerScore >= 950 ? 2 : careerScore >= 350 ? 1 : 0;
  const mechStage =
    careerScore >= 1600 ? 4 :
    careerScore >= 1000 ? 3 :
    careerScore >= 550  ? 2 :
    careerScore >= 200  ? 1 : 0;
  const stageCfg = [
    { puzzles: 1, rbox: 1, flip: false, lasers: 0, traps: 0, trapKinds: [],                  deck: () => ["lights", "lights"] },
    { puzzles: 2, rbox: 1, flip: false, lasers: 1, traps: 1, trapKinds: ["stasis"],          deck: () => ["core", "lights", "lights"] },
    { puzzles: 3, rbox: 2, flip: true,  lasers: 2, traps: 2, trapKinds: ["bunny", "stasis"], deck: () => ["pylons", ...shuffled(["core", "lights"]), "lights"] },
    { puzzles: 4, rbox: 2, flip: true,  lasers: 3, traps: 3, trapKinds: ["bunny", "stasis"], deck: () => ["mirror", ...shuffled(["pylons", "core", "lights"]), "lights"] },
    { puzzles: 5, rbox: 3, flip: true,  lasers: 4, traps: 4, trapKinds: ["bunny", "stasis"], deck: () => shuffled(["mirror", "lights", "core", "pylons", "mirror", "lights"]) }
  ][mechStage];
  const W = tier === 0 ? 21 : tier === 1 ? 25 : 29;
  const H = W;
  const targetRooms = tier === 0 ? 9 : tier === 1 ? 12 : 15;
  const targetPuzzles = stageCfg.puzzles;
  const idx = (x, y) => y * W + x;

  // Tile types: 0 = wall, 1 = normal floor, 2 = special/vault floor, 3 = low bumper pillar
  const cells = new Uint8Array(W * H);
  const rooms = [];

  function canPlaceRoom(rx, ry, rw, rh) {
    if (rx < 1 || ry < 1 || rx + rw > W - 1 || ry + rh > H - 1) return false;
    for (const r of rooms) {
      if (rx < r.x + r.w + 1 && rx + rw + 1 > r.x && ry < r.y + r.h + 1 && ry + rh + 1 > r.y) {
        return false;
      }
    }
    return true;
  }

  function addRoom(rx, ry, rw, rh, special = false) {
    for (let y = ry; y < ry + rh; y++) {
      for (let x = rx; x < rx + rw; x++) {
        cells[idx(x, y)] = special ? 2 : 1;
      }
    }
    const room = {
      id: rooms.length,
      x: rx,
      y: ry,
      w: rw,
      h: rh,
      cx: rx + Math.floor(rw / 2),
      cy: ry + Math.floor(rh / 2),
      role: "normal"
    };
    rooms.push(room);
    return room;
  }

  // First place 4 roomy 4x4 chambers for spatial puzzles (Mirror, Core, etc.)
  for (let attempt = 0; attempt < 500 && rooms.length < targetRooms; attempt++) {
    const forceLarge = rooms.length < 4;
    const rw = forceLarge ? 4 : 3 + Math.floor(Math.random() * 3); // 3..5
    const rh = forceLarge ? 4 : 3 + Math.floor(Math.random() * 3);
    const rx = 1 + Math.floor(Math.random() * (W - rw - 2));
    const ry = 1 + Math.floor(Math.random() * (H - rh - 2));
    if (canPlaceRoom(rx, ry, rw, rh)) {
      addRoom(rx, ry, rw, rh);
    }
  }
  // Safety pass with 3x3 rooms if dense placement fell short
  for (let attempt = 0; attempt < 300 && rooms.length < 7; attempt++) {
    const rx = 1 + Math.floor(Math.random() * (W - 5));
    const ry = 1 + Math.floor(Math.random() * (H - 5));
    if (canPlaceRoom(rx, ry, 3, 3)) addRoom(rx, ry, 3, 3);
  }

  // Carve L-corridors between rooms using Prim's Minimum Spanning Tree
  const corridorTiles = new Set();
  const loopCorridorTiles = new Set();

  function corridorPath(a, b, horizFirst) {
    const pts = [];
    let x = a.cx, y = a.cy;
    const stepX = () => { while (x !== b.cx) { x += Math.sign(b.cx - x); pts.push([x, y]); } };
    const stepY = () => { while (y !== b.cy) { y += Math.sign(b.cy - y); pts.push([x, y]); } };
    if (horizFirst) { stepX(); stepY(); } else { stepY(); stepX(); }
    return pts;
  }

  function carveCorridor(a, b, trackSet = corridorTiles, horizFirst = null) {
    let hf = horizFirst;
    if (hf === null) {
      const scoreOpt = (opt) => {
        let hits = 0;
        for (const [tx, ty] of corridorPath(a, b, opt)) {
          for (const rm of rooms) {
            if (rm.id === a.id || rm.id === b.id) continue;
            if (tx >= rm.x - 1 && tx <= rm.x + rm.w && ty >= rm.y - 1 && ty <= rm.y + rm.h) hits++;
          }
        }
        return hits;
      };
      const s0 = scoreOpt(false), s1 = scoreOpt(true);
      hf = s0 === s1 ? Math.random() < 0.5 : s1 < s0;
    }
    for (const [x, y] of corridorPath(a, b, hf)) {
      if (cells[idx(x, y)] === 0) {
        cells[idx(x, y)] = 1;
        trackSet.add(idx(x, y));
      }
    }
  }

  const connected = new Set([0]);
  const edges = [];
  while (connected.size < rooms.length) {
    let bestA = -1, bestB = -1, bestD = Infinity;
    for (const aId of connected) {
      for (let bId = 0; bId < rooms.length; bId++) {
        if (connected.has(bId)) continue;
        const d = Math.hypot(rooms[aId].cx - rooms[bId].cx, rooms[aId].cy - rooms[bId].cy);
        if (d < bestD) {
          bestD = d;
          bestA = aId;
          bestB = bId;
        }
      }
    }
    if (bestA === -1 || bestB === -1) break;
    connected.add(bestB);
    carveCorridor(rooms[bestA], rooms[bestB], corridorTiles);
    edges.push([bestA, bestB]);
  }

  // BFS distance utility on walkable floor grid
  function bfsDist(sx, sy, blockedTileSet = null) {
    const dist = new Int16Array(W * H).fill(-1);
    const q = [idx(sx, sy)];
    dist[idx(sx, sy)] = 0;
    let head = 0;
    while (head < q.length) {
      const cur = q[head++];
      const cx = cur % W, cy = Math.floor(cur / W);
      const d = dist[cur];
      for (const [ox, oy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        const nx = cx + ox, ny = cy + oy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const ni = idx(nx, ny);
        if (cells[ni] === 0 || cells[ni] === 3 || dist[ni] !== -1) continue;
        if (blockedTileSet && blockedTileSet.has(ni)) continue;
        dist[ni] = d + 1;
        q.push(ni);
      }
    }
    return dist;
  }

  // Choose Start Room & Exit Room on MST before adding loop corridors
  const d0 = bfsDist(rooms[0].cx, rooms[0].cy);
  let startRoom = rooms[0];
  let farD = -1;
  for (const r of rooms) {
    const d = d0[idx(r.cx, r.cy)];
    if (d > farD) { farD = d; startRoom = r; }
  }
  const dStartMst = bfsDist(startRoom.cx, startRoom.cy);
  let exitRoom = rooms[0];
  farD = -1;
  for (const r of rooms) {
    const d = dStartMst[idx(r.cx, r.cy)];
    if (d > farD) { farD = d; exitRoom = r; }
  }
  startRoom.role = "start";
  exitRoom.role = "exit";

  // Reserve up to (2 + tier) rooms with verified single-entrance MST chokepoints as Guarded Reward Rooms
  const deg = new Array(rooms.length).fill(0);
  for (const [u, v] of edges) {
    deg[u]++;
    deg[v]++;
  }
  function hasMstChoke(rm) {
    const inRm = (x, y) => x >= rm.x && x < rm.x + rm.w && y >= rm.y && y < rm.y + rm.h;
    for (let y = rm.y; y < rm.y + rm.h; y++) {
      for (let x = rm.x; x < rm.x + rm.w; x++) {
        for (const [ox, oy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
          const nx = x + ox, ny = y + oy;
          if (nx < 1 || ny < 1 || nx >= W - 1 || ny >= H - 1 || inRm(nx, ny)) continue;
          const ni = idx(nx, ny);
          if (cells[ni] !== 1) continue;
          if (nx === startRoom.cx && ny === startRoom.cy) continue;
          if (nx === exitRoom.cx && ny === exitRoom.cy) continue;
          const dCut = bfsDist(startRoom.cx, startRoom.cy, new Set([ni]));
          if (dCut[idx(rm.cx, rm.cy)] === -1 && dCut[idx(exitRoom.cx, exitRoom.cy)] !== -1) return true;
        }
      }
    }
    return false;
  }
  const guardedTarget = stageCfg.traps > 0 ? Math.max(2, stageCfg.traps) : 1;
  let candGuarded = shuffled(rooms.filter((r) => r.id !== startRoom.id && r.id !== exitRoom.id && hasMstChoke(r)));
  if (candGuarded.length < guardedTarget) {
    for (const rm of rooms) {
      if (candGuarded.length >= guardedTarget) break;
      if (rm.id === startRoom.id || rm.id === exitRoom.id || candGuarded.some((g) => g.id === rm.id)) continue;
      const inRm = (x, y) => x >= rm.x && x < rm.x + rm.w && y >= rm.y && y < rm.y + rm.h;
      const perim = [];
      for (let y = rm.y; y < rm.y + rm.h; y++) {
        for (let x = rm.x; x < rm.x + rm.w; x++) {
          for (const [ox, oy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
            const nx = x + ox, ny = y + oy;
            if (nx >= 1 && ny >= 1 && nx < W - 1 && ny < H - 1 && !inRm(nx, ny) && cells[idx(nx, ny)] === 1) {
              perim.push(idx(nx, ny));
            }
          }
        }
      }
      for (const ti of perim) {
        cells[ti] = 0;
        const dTest = bfsDist(startRoom.cx, startRoom.cy);
        const allOk = rooms.every((r) => dTest[idx(r.cx, r.cy)] !== -1);
        if (allOk && hasMstChoke(rm)) {
          corridorTiles.delete(ti);
          candGuarded.push(rm);
          break;
        }
        cells[ti] = 1;
      }
    }
  }
  candGuarded.sort((a, b) => (deg[a.id] === 1 ? 0 : 1) - (deg[b.id] === 1 ? 0 : 1));
  const guardedRooms = candGuarded.slice(0, guardedTarget);
  const guardedRoomIds = new Set(guardedRooms.map((r) => r.id));
  const guardedDoorTiles = new Set();
  for (const gr of guardedRooms) {
    const inGr = (x, y) => x >= gr.x && x < gr.x + gr.w && y >= gr.y && y < gr.y + gr.h;
    for (let y = gr.y; y < gr.y + gr.h; y++) {
      for (let x = gr.x; x < gr.x + gr.w; x++) {
        for (const [ox, oy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
          const nx = x + ox, ny = y + oy;
          if (nx >= 1 && ny >= 1 && nx < W - 1 && ny < H - 1 && !inGr(nx, ny) && cells[idx(nx, ny)] === 1) {
            guardedDoorTiles.add(idx(nx, ny));
          }
        }
      }
    }
  }

  function touchesGuarded(pts, skipA, skipB) {
    for (const [tx, ty] of pts) {
      for (const gr of guardedRooms) {
        if (gr.id === skipA || gr.id === skipB) continue;
        if (tx >= gr.x - 1 && tx <= gr.x + gr.w && ty >= gr.y - 1 && ty <= gr.y + gr.h) return true;
      }
    }
    return false;
  }

  // Add 2..4 extra loop corridors for exploration routing choices (never bypassing guarded rooms!)
  const hasEdge = (a, b) => edges.some(([u, v]) => (u === a && v === b) || (u === b && v === a));
  const extraTargets = tier + 2;
  let extraAdded = 0;
  const pairs = [];
  for (let i = 0; i < rooms.length; i++) {
    for (let j = i + 1; j < rooms.length; j++) {
      if (guardedRoomIds.has(i) || guardedRoomIds.has(j)) continue;
      if (!hasEdge(i, j)) {
        pairs.push({ i, j, d: Math.hypot(rooms[i].cx - rooms[j].cx, rooms[i].cy - rooms[j].cy) });
      }
    }
  }
  pairs.sort((a, b) => a.d - b.d);
  for (const pr of pairs) {
    if (extraAdded >= extraTargets) break;
    const hf = [false, true].find((opt) => !touchesGuarded(corridorPath(rooms[pr.i], rooms[pr.j], opt), pr.i, pr.j));
    if (hf === undefined) continue;
    carveCorridor(rooms[pr.i], rooms[pr.j], loopCorridorTiles, hf);
    edges.push([pr.i, pr.j]);
    extraAdded++;
  }

  const dStart = bfsDist(startRoom.cx, startRoom.cy);

  // Tint Exit Room & Guarded Reward Rooms with special gold-trimmed vault floor
  for (let y = exitRoom.y; y < exitRoom.y + exitRoom.h; y++) {
    for (let x = exitRoom.x; x < exitRoom.x + exitRoom.w; x++) {
      cells[idx(x, y)] = 2;
    }
  }
  for (const gr of guardedRooms) {
    for (let y = gr.y; y < gr.y + gr.h; y++) {
      for (let x = gr.x; x < gr.x + gr.w; x++) {
        if (cells[idx(x, y)] === 1) cells[idx(x, y)] = 2;
      }
    }
  }

  const start = { x: startRoom.cx + 0.5, y: startRoom.cy + 0.5 };
  const exit = { x: exitRoom.cx, y: exitRoom.cy };

  // Build puzzle pools
  const mirrorPuzzles = [];
  const lightPuzzles = [];
  const corePuzzles = [];
  const pylonPuzzles = [];
  const gates = [];
  const flipSwitches = [];
  const lasers = [];
  const rhythmBoxes = [];
  const boosts = [];
  const conduits = [];
  const items = [];
  const containers = [];
  const traps = [];
  const signs = [];
  let clocksSpawned = 0;
  let goldsSpawned = 0;
  const MAX_CLOCKS_PER_RUN = 1;
  const maxGolds = prog < 0.28 ? 2 : prog < 0.65 ? 3 : 4;
  const COMMON = [0, 1];
  const rareOrd = shuffled([2, 3, 9, 10]);
  const epicOrd = shuffled([4, 6, 7, 8]);
  const goldOrd = shuffled([5, 11]);
  const rareW = [0.64 - 0.36 * prog, 0.24 - 0.02 * prog, 0.09 + 0.16 * prog, 0.03 + 0.22 * prog];
  const epicW = [0.80 - 0.50 * prog, 0.14 + 0.11 * prog, 0.04 + 0.19 * prog, 0.02 + 0.20 * prog];
  const goldW = [0.95 - 0.35 * prog, 0.05 + 0.35 * prog];

  function pickRarity(r, allowSafeGold = false) {
    if (r === 0) return COMMON[Math.floor(Math.random() * COMMON.length)];
    if (r === 1) return pickWeighted(rareOrd, rareW);
    if (r === 2) return pickWeighted(epicOrd, epicW);
    if (goldsSpawned >= maxGolds && !allowSafeGold) return pickWeighted(epicOrd, epicW);
    let id = pickWeighted(goldOrd, goldW);
    if (id === 11 && clocksSpawned >= MAX_CLOCKS_PER_RUN) id = 5;
    if (id === 11) clocksSpawned++;
    goldsSpawned++;
    return id;
  }

  function rollLoot(probs, allowSafeGold = false) {
    return pickRarity(pickWeighted([0, 1, 2, 3], probs), allowSafeGold);
  }

  // Candidate rooms for puzzles (exclude start & exit)
  const midRooms = shuffled(rooms.filter((r) => r.role === "normal"));
  const largeRooms = midRooms.filter((r) => r.w >= 4 && r.h >= 4);
  const usedRooms = new Set([startRoom.id, exitRoom.id]);

  // Helper to mark room tiles as special vault floor
  function markSpecial(r) {
    for (let y = r.y; y < r.y + r.h; y++) {
      for (let x = r.x; x < r.x + r.w; x++) {
        if (cells[idx(x, y)] === 1) cells[idx(x, y)] = 2;
      }
    }
  }

  // Progressive puzzle type deck driven by cumulative careerScore (mechStage)
  const puzzleDeck = stageCfg.deck();
  let assignedPuzzles = 0;

  for (const pType of puzzleDeck) {
    if (assignedPuzzles >= targetPuzzles) break;

    if (pType === "mirror") {
      const r = largeRooms.find((rm) => !usedRooms.has(rm.id));
      if (!r) continue;
      usedRooms.add(r.id);
      r.role = "mirror";
      markSpecial(r);

      // Guaranteed solvable 2-mirror L-bounce layout in 4x4+ room
      const variant = Math.floor(Math.random() * 2);
      const emitter = { x: r.x, y: r.y, dir: 0 }; // aims East
      const m1 = { x: r.x + 2, y: r.y, type: 0 }; // starts "/", needs "\" (1)
      const m2 = { x: r.x + 2, y: r.y + 2, type: variant === 0 ? 1 : 0 }; // wrong init
      const receiver = variant === 0
        ? { x: r.x, y: r.y + 2 }       // needs m1=1, m2=0
        : { x: r.x + 3, y: r.y + 2 };  // needs m1=1, m2=1
      const rewardItem = rollLoot([0, 0.36 - 0.24 * prog, 0.44 + 0.10 * prog, 0.20 + 0.14 * prog]);
      const mp = {
        id: "mir_" + mirrorPuzzles.length,
        roomId: r.id,
        emitter,
        mirrors: [m1, m2],
        receiver,
        chest: { x: r.x + 1, y: r.y + 3 },
        reward: rewardItem,
        solved: false,
        beam: [],
        hit: false
      };
      traceMirrorBeam(mp, cells, W, H);
      mirrorPuzzles.push(mp);
      assignedPuzzles++;
    } else if (pType === "core") {
      const r = largeRooms.find((rm) => !usedRooms.has(rm.id));
      if (!r) continue;
      usedRooms.add(r.id);
      r.role = "core";
      markSpecial(r);

      // Solvable Energy Core push puzzle inside 4x4+ room (player always has space on opposite edges)
      const socketX = r.x + 1, socketY = r.y + 1;
      const coreX = r.x + 2, coreY = r.y + 2;
      const reward = rollLoot([0, 0.56 - 0.32 * prog, 0.34 + 0.20 * prog, 0.10 + 0.12 * prog]);
      corePuzzles.push({
        id: "core_" + corePuzzles.length,
        x: coreX,
        y: coreY,
        rx: coreX + 0.5,
        ry: coreY + 0.5,
        socketX,
        socketY,
        chest: { x: r.x + 1, y: r.y + 3 },
        reward,
        solved: false
      });
      conduits.push({
        color: "#ffd83d",
        active: () => corePuzzles[corePuzzles.length - 1]?.solved || false,
        points: [[socketX + 0.5, socketY + 0.5], [r.x + 1.5, r.y + 3.5]]
      });
      assignedPuzzles++;
    } else if (pType === "lights") {
      const r = midRooms.find((rm) => !usedRooms.has(rm.id));
      if (!r) continue;
      usedRooms.add(r.id);
      r.role = "lights";
      markSpecial(r);

      // 3-Node Lights-Out Circuit (linearly independent toggles -> guaranteed solvable in 1-2 hits!)
      const nodes = [
        { idx: 0, x: r.x, y: r.y + 1, on: true, pulse: 0, links: [0, 1] },
        { idx: 1, x: r.x + 1, y: r.y, on: true, pulse: 0, links: [0, 1, 2] },
        { idx: 2, x: r.x + 2, y: r.y + 1, on: true, pulse: 0, links: [1, 2] }
      ];
      const scramble = shuffled([0, 1, 2]).slice(0, 2);
      for (const sIdx of scramble) {
        for (const tIdx of nodes[sIdx].links) nodes[tIdx].on = !nodes[tIdx].on;
      }
      const lp = {
        id: "light_" + lightPuzzles.length,
        nodes,
        chest: { x: r.x + 1, y: r.y + 2 },
        reward: rollLoot([0, 0.68 - 0.32 * prog, 0.28 + 0.24 * prog, 0.04 + 0.08 * prog]),
        solved: false
      };
      lightPuzzles.push(lp);
      assignedPuzzles++;
    } else if (pType === "pylons") {
      const r = midRooms.find((rm) => !usedRooms.has(rm.id));
      if (!r) continue;
      usedRooms.add(r.id);
      r.role = "pylons";
      markSpecial(r);

      const pylonColors = ["#2be4c7", "#ffd83d", "#ff3c83"];
      const pylonSymbols = ["▲", "●", "★"];
      const pylonNames = ["青音柱", "黄音柱", "粉音柱"];
      const pylons = [
        { id: 0, x: r.x, y: r.y, color: pylonColors[0], symbol: pylonSymbols[0], name: pylonNames[0], lit: false, pulse: 0 },
        { id: 1, x: r.x + r.w - 1, y: r.y, color: pylonColors[1], symbol: pylonSymbols[1], name: pylonNames[1], lit: false, pulse: 0 },
        { id: 2, x: r.x + r.w - 1, y: r.y + r.h - 1, color: pylonColors[2], symbol: pylonSymbols[2], name: pylonNames[2], lit: false, pulse: 0 }
      ];
      const con = {
        id: "pylon_" + pylonPuzzles.length,
        x: r.x + 1,
        y: r.y + 1,
        seq: shuffled([0, 1, 2]),
        step: 0,
        revealed: false,
        solved: false,
        demoTimer: 0,
        demoIndex: -1,
        pylons,
        reward: rollLoot([0, 0.24 - 0.18 * prog, 0.50 + 0.04 * prog, 0.26 + 0.14 * prog])
      };
      pylonPuzzles.push(con);
      assignedPuzzles++;
    }
  }

  // Place 1 Flip-Flop Switch in an open normal room + 1-2 Flip Gates ONLY on safe loop corridor chokepoints
  const safeChokes = [];
  for (const ti of loopCorridorTiles) {
    if (corridorTiles.has(ti)) continue;
    const x = ti % W, y = Math.floor(ti / W);
    const hWalls = cells[idx(x - 1, y)] === 0 && cells[idx(x + 1, y)] === 0 && cells[idx(x, y - 1)] !== 0 && cells[idx(x, y + 1)] !== 0;
    const vWalls = cells[idx(x, y - 1)] === 0 && cells[idx(x, y + 1)] === 0 && cells[idx(x - 1, y)] !== 0 && cells[idx(x + 1, y)] !== 0;
    if (hWalls || vWalls) {
      // Verify Exit stays reachable from Start if this tile is blocked!
      const testDist = bfsDist(startRoom.cx, startRoom.cy, new Set([ti]));
      if (testDist[idx(exit.x, exit.y)] !== -1) {
        safeChokes.push({ x, y, ti });
      }
    }
  }

  const switchRoom = stageCfg.flip ? midRooms.find((rm) => !usedRooms.has(rm.id)) : null;
  if (switchRoom && safeChokes.length >= 1) {
    usedRooms.add(switchRoom.id);
    const flipState = Math.random() < 0.5 ? 0 : 1;
    const sw = { x: switchRoom.cx, y: switchRoom.cy, state: flipState, anim: flipState };
    flipSwitches.push(sw);
    const chosen = shuffled(safeChokes).slice(0, 2);
    chosen.forEach((ch, k) => {
      const channel = k % 2;
      const open = sw.state === channel;
      gates.push({
        id: "flip_" + k,
        x: ch.x,
        y: ch.y,
        kind: "flip",
        channel,
        color: channel === 0 ? "#2be4c7" : "#ff5e3a",
        open,
        anim: open ? 1 : 0
      });
      conduits.push({
        color: channel === 0 ? "#2be4c7" : "#ff5e3a",
        active: () => sw.state === channel,
        points: [[sw.x + 0.5, sw.y + 0.5], [ch.x + 0.5, ch.y + 0.5]]
      });
    });
  }

  // Place Beat-Lasers on corridor chokepoints (away from Start, Exit, Gates)
  const gateSet = new Set(gates.map((g) => idx(g.x, g.y)));
  const laserCandidates = [];
  for (const ti of [...corridorTiles, ...loopCorridorTiles]) {
    if (gateSet.has(ti) || guardedDoorTiles.has(ti)) continue;
    const x = ti % W, y = Math.floor(ti / W);
    if (Math.hypot(x - startRoom.cx, y - startRoom.cy) < 3.5) continue;
    if (Math.hypot(x - exit.x, y - exit.y) < 3.0) continue;
    const hWalls = cells[idx(x - 1, y)] === 0 && cells[idx(x + 1, y)] === 0 && cells[idx(x, y - 1)] !== 0 && cells[idx(x, y + 1)] !== 0;
    const vWalls = cells[idx(x, y - 1)] === 0 && cells[idx(x, y + 1)] === 0 && cells[idx(x - 1, y)] !== 0 && cells[idx(x + 1, y)] !== 0;
    if (hWalls || vWalls) {
      laserCandidates.push({ x, y, axis: hWalls ? "h" : "v" });
    }
  }
  const laserTargetCount = stageCfg.lasers;
  if (laserTargetCount > 0) {
    for (const lc of shuffled(laserCandidates)) {
      if (lasers.length >= laserTargetCount) break;
      if (lasers.some((l) => Math.hypot(l.x - lc.x, l.y - lc.y) < 4)) continue;
      lasers.push({
        id: "laser_" + lasers.length,
        x: lc.x,
        y: lc.y,
        axis: lc.axis,
        phase: (lasers.length % 2) * 2,
        color: lasers.length % 2 ? "#ff5e3a" : "#ff3c83"
      });
    }
  }

  // Place Rhythm Timing Boxes in remaining treasure rooms
  const rboxCount = stageCfg.rbox;
  for (const rm of midRooms) {
    if (rhythmBoxes.length >= rboxCount) break;
    if (usedRooms.has(rm.id)) continue;
    usedRooms.add(rm.id);
    rhythmBoxes.push({
      id: "rbox_" + rhythmBoxes.length,
      x: rm.cx,
      y: rm.cy,
      opened: false,
      reward: rollLoot([0, 0.52 - 0.28 * prog, 0.38 + 0.16 * prog, 0.10 + 0.12 * prog]),
      label: "节奏盲盒"
    });
  }

  // Collectibles spread across Start Room, Treasure Rooms, and Corridors
  const occupied = new Set([
    idx(startRoom.cx, startRoom.cy),
    idx(exit.x, exit.y),
    ...gates.map((g) => idx(g.x, g.y)),
    ...lasers.map((l) => idx(l.x, l.y)),
    ...rhythmBoxes.map((b) => idx(b.x, b.y)),
    ...flipSwitches.map((s) => idx(s.x, s.y))
  ]);
  for (const mp of mirrorPuzzles) {
    occupied.add(idx(mp.emitter.x, mp.emitter.y));
    occupied.add(idx(mp.receiver.x, mp.receiver.y));
    occupied.add(idx(mp.chest.x, mp.chest.y));
    mp.mirrors.forEach((m) => occupied.add(idx(m.x, m.y)));
  }
  for (const cp of corePuzzles) {
    occupied.add(idx(cp.x, cp.y));
    occupied.add(idx(cp.socketX, cp.socketY));
    occupied.add(idx(cp.chest.x, cp.chest.y));
  }
  for (const lp of lightPuzzles) {
    occupied.add(idx(lp.chest.x, lp.chest.y));
    lp.nodes.forEach((n) => occupied.add(idx(n.x, n.y)));
  }
  for (const pp of pylonPuzzles) {
    occupied.add(idx(pp.x, pp.y));
    pp.pylons.forEach((p) => occupied.add(idx(p.x, p.y)));
  }

  // Helper to roll a Loot Container with hidden slots (Delta-Force style)
  function makeContainer(kind, x, y, forcedItems = null) {
    const specs = {
      toolBox:   { name: "工具箱",     slots: 2, probs: [0.64 - 0.24 * prog, 0.34 + 0.16 * prog, 0.02 + 0.08 * prog, 0] },
      locker:    { name: "储物柜",     slots: 3, probs: [0.56 - 0.24 * prog, 0.41 + 0.08 * prog, 0.03 + 0.16 * prog, 0] },
      vinylCase: { name: "潮流唱片箱", slots: 3, probs: [0.28 - 0.16 * prog, 0.62 - 0.22 * prog, 0.09 + 0.34 * prog, 0.01 + 0.04 * prog] },
      goldSafe:  { name: "黄金保险箱", slots: 3, probs: [0.14 - 0.10 * prog, 0.72 - 0.36 * prog, 0.13 + 0.40 * prog, 0.01 + 0.06 * prog] }
    };
    const spec = specs[kind];
    const list = forcedItems ? forcedItems.slice() : [];
    while (list.length < spec.slots) {
      if (kind === "goldSafe" && list.length === 0) {
        list.push(rollLoot([0, 0, 0.18 - 0.08 * prog, 0.82 + 0.08 * prog], true));
      } else {
        list.push(rollLoot(spec.probs));
      }
    }
    return {
      id: "ctr_" + containers.length,
      kind,
      name: spec.name,
      x,
      y,
      slots: list.map((item) => ({
        item,
        state: "hidden", // "hidden" | "searching" | "revealed" | "taken"
        startBeat: 0,
        durationBeats: 2,
        progress: 0,
        revealPop: 0
      }))
    };
  }

  // Guaranteed starter ToolBox right inside Start Room
  const startCandidates = [];
  for (let y = startRoom.y; y < startRoom.y + startRoom.h; y++) {
    for (let x = startRoom.x; x < startRoom.x + startRoom.w; x++) {
      if (!occupied.has(idx(x, y))) startCandidates.push({ x, y });
    }
  }
  if (startCandidates.length) {
    const sPick = startCandidates[0];
    occupied.add(idx(sPick.x, sPick.y));
    containers.push(makeContainer("toolBox", sPick.x, sPick.y, [
      pickRarity(0),
      rollLoot([0.32 - 0.16 * prog, 0.67 + 0.08 * prog, 0.01 + 0.08 * prog, 0])
    ]));
  }

  // Populate Guarded Reward Rooms first with Gold Safes / Vinyl Cases
  const desiredContainers = 6 + tier * 2;
  const safeCountTarget = tier === 0 ? 1 : 2;
  let safesPlaced = 0;

  function roomHasReward(rm) {
    const inside = (x, y) => x >= rm.x && x < rm.x + rm.w && y >= rm.y && y < rm.y + rm.h;
    if (containers.some((c) => inside(c.x, c.y))) return true;
    if (rhythmBoxes.some((b) => inside(b.x, b.y))) return true;
    if (mirrorPuzzles.some((m) => inside(m.chest.x, m.chest.y))) return true;
    if (corePuzzles.some((c) => inside(c.chest.x, c.chest.y))) return true;
    if (lightPuzzles.some((l) => inside(l.chest.x, l.chest.y))) return true;
    if (pylonPuzzles.some((p) => inside(p.x, p.y))) return true;
    return false;
  }

  for (const gr of guardedRooms) {
    if (roomHasReward(gr)) continue;
    const spots = [];
    for (let y = gr.y; y < gr.y + gr.h; y++) {
      for (let x = gr.x; x < gr.x + gr.w; x++) {
        if (!occupied.has(idx(x, y))) spots.push({ x, y });
      }
    }
    if (!spots.length) continue;
    const pick = spots.find((s) => s.x === gr.cx && s.y === gr.cy) || spots[0];
    const kind = safesPlaced < safeCountTarget ? "goldSafe" : "vinylCase";
    if (kind === "goldSafe") safesPlaced++;
    containers.push(makeContainer(kind, pick.x, pick.y));
    occupied.add(idx(pick.x, pick.y));
  }

  // Populate remaining rooms across the dungeon with randomized Loot Containers
  const lootPool = [];
  for (const rm of rooms) {
    if (rm.id === startRoom.id) continue;
    for (let y = rm.y; y < rm.y + rm.h; y++) {
      for (let x = rm.x; x < rm.x + rm.w; x++) {
        if (!occupied.has(idx(x, y))) lootPool.push({ x, y, dist: dStart[idx(x, y)] });
      }
    }
  }

  // Place remaining Gold Safes in the deepest rooms
  const deepSpots = lootPool.slice().sort((a, b) => b.dist - a.dist);
  for (const spot of deepSpots) {
    if (safesPlaced >= safeCountTarget) break;
    if (containers.some((c) => Math.hypot(c.x - spot.x, c.y - spot.y) < 3.5)) continue;
    containers.push(makeContainer("goldSafe", spot.x, spot.y));
    occupied.add(idx(spot.x, spot.y));
    safesPlaced++;
  }

  // Fill remaining container quota with randomized lockers, vinyl cases, and toolboxes
  for (const spot of shuffled(lootPool)) {
    if (containers.length >= desiredContainers) break;
    if (occupied.has(idx(spot.x, spot.y))) continue;
    if (containers.some((c) => Math.hypot(c.x - spot.x, c.y - spot.y) < 2.6)) continue;
    const roll = Math.random();
    const kind = spot.dist > 14 && roll < 0.42
      ? "vinylCase"
      : roll < 0.45 ? "locker" : roll < 0.78 ? "toolBox" : "vinylCase";
    containers.push(makeContainer(kind, spot.x, spot.y));
    occupied.add(idx(spot.x, spot.y));
  }

  // Place Traps (bunny & stasis) STRICTLY on verified mandatory doorway chokepoints of reward rooms
  const trapTargetCount = stageCfg.traps;
  const candidateRewardRooms = trapTargetCount > 0
    ? [
      ...guardedRooms,
      ...rooms.filter((rm) => rm.id !== startRoom.id && rm.id !== exitRoom.id && !guardedRoomIds.has(rm.id) && roomHasReward(rm))
    ]
    : [];
  for (const rm of candidateRewardRooms) {
    if (traps.length >= trapTargetCount) break;
    const inRm = (x, y) => x >= rm.x && x < rm.x + rm.w && y >= rm.y && y < rm.y + rm.h;
    const doorways = [];
    const seenDoor = new Set();
    for (let y = rm.y; y < rm.y + rm.h; y++) {
      for (let x = rm.x; x < rm.x + rm.w; x++) {
        for (const [ox, oy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
          const nx = x + ox, ny = y + oy;
          if (nx < 1 || ny < 1 || nx >= W - 1 || ny >= H - 1 || inRm(nx, ny)) continue;
          const ni = idx(nx, ny);
          if (cells[ni] !== 0 && !seenDoor.has(ni)) {
            seenDoor.add(ni);
            doorways.push({ x: nx, y: ny, ti: ni, hop: 0 });
          }
        }
      }
    }
    // Walk up to 2 corridor steps outward as fallback if immediate doorway has a gate/laser
    const extraDoorways = [];
    for (const dw of doorways) {
      if (!occupied.has(dw.ti) && cells[dw.ti] === 1) continue;
      for (const [ox, oy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        const nx = dw.x + ox, ny = dw.y + oy;
        if (nx < 1 || ny < 1 || nx >= W - 1 || ny >= H - 1 || inRm(nx, ny)) continue;
        const ni = idx(nx, ny);
        if (cells[ni] === 1 && !seenDoor.has(ni)) {
          seenDoor.add(ni);
          extraDoorways.push({ x: nx, y: ny, ti: ni, hop: 1 });
        }
      }
    }
    const allDoors = [...doorways, ...extraDoorways];
    let picked = null;
    for (const cand of allDoors) {
      if (cells[cand.ti] !== 1 || occupied.has(cand.ti)) continue;
      if (cand.x === startRoom.cx && cand.y === startRoom.cy) continue;
      if (cand.x === exit.x && cand.y === exit.y) continue;
      if (traps.some((t) => Math.hypot(t.x - cand.x, t.y - cand.y) < 2.5)) continue;
      const dCut = bfsDist(startRoom.cx, startRoom.cy, new Set([cand.ti]));
      if (dCut[idx(rm.cx, rm.cy)] === -1 && dCut[idx(exit.x, exit.y)] !== -1) {
        picked = cand;
        break;
      }
    }
    if (picked) {
      const kind = stageCfg.trapKinds[traps.length % stageCfg.trapKinds.length];
      traps.push({ id: "trap_" + traps.length, kind, x: picked.x, y: picked.y, roomId: rm.id, cooldown: 0 });
      occupied.add(picked.ti);
    }
  }

  // Directional Exit Floor Signposts along shortest path from Start -> Exit
  function refreshExitSigns() {
    signs.length = 0;
    if (isSolidAtTile(exit.x, exit.y)) return;
    const blocked = new Set();
    for (const gate of gates) if (!gate.open) blocked.add(idx(gate.x, gate.y));
    for (const core of corePuzzles) if (!core.solved) blocked.add(idx(core.x, core.y));
    const dExit = bfsDist(exit.x, exit.y, blocked);
    const pathTiles = [];
    let px = startRoom.cx, py = startRoom.cy;
    for (let step = 0; step < 120; step++) {
      if (px === exit.x && py === exit.y) break;
      let bestN = null, bestD = dExit[idx(px, py)];
      for (const [ox, oy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        const nx = px + ox, ny = py + oy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const nd = dExit[idx(nx, ny)];
        if (nd !== -1 && nd < bestD) {
          bestD = nd;
          bestN = { x: nx, y: ny, dx: ox, dy: oy };
        }
      }
      if (!bestN) break;
      if (!occupied.has(idx(px, py)) && step > 1) {
        pathTiles.push({ x: px, y: py, dx: bestN.dx, dy: bestN.dy });
      }
      px = bestN.x;
      py = bestN.y;
    }
    const signInterval = Math.max(4, Math.floor(pathTiles.length / (3 + tier)));
    for (let i = 2; i < pathTiles.length - 1; i += signInterval) {
      signs.push(pathTiles[i]);
    }
  }
  refreshExitSigns();

  // Fog of War state: explored = permanently recorded, visible = active vision radius
  const explored = new Uint8Array(W * H);
  const visible = new Uint8Array(W * H);
  const revealAnim = new Float32Array(W * H);

  function isOpaque(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return true;
    return cells[idx(tx, ty)] === 0;
  }

  function hasLineOfSight(x0, y0, x1, y1) {
    const dx = x1 - x0, dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    const steps = Math.ceil(dist * 4);
    for (let s = 1; s < steps; s++) {
      const t = s / steps;
      const cx = Math.floor(x0 + dx * t);
      const cy = Math.floor(y0 + dy * t);
      if (cx === Math.floor(x1) && cy === Math.floor(y1)) break;
      if (isOpaque(cx, cy)) return false;
    }
    return true;
  }

  function updateFog(vx, vy, dt) {
    const radius = 3.35;
    visible.fill(0);
    const minX = Math.max(0, Math.floor(vx - radius - 1));
    const maxX = Math.min(W - 1, Math.ceil(vx + radius + 1));
    const minY = Math.max(0, Math.floor(vy - radius - 1));
    const maxY = Math.min(H - 1, Math.ceil(vy + radius + 1));

    for (let ty = minY; ty <= maxY; ty++) {
      for (let tx = minX; tx <= maxX; tx++) {
        const d = Math.hypot(tx + 0.5 - vx, ty + 0.5 - vy);
        if (d > radius) continue;
        const i = idx(tx, ty);
        if (cells[i] !== 0 && hasLineOfSight(vx, vy, tx + 0.5, ty + 0.5)) {
          visible[i] = 1;
          explored[i] = 1;
        }
      }
    }

    // Reveal walls bordering any visible floor tile
    for (let ty = minY; ty <= maxY; ty++) {
      for (let tx = minX; tx <= maxX; tx++) {
        const i = idx(tx, ty);
        if (cells[i] !== 0) continue;
        let adj = false;
        for (let oy = -1; oy <= 1 && !adj; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const nx = tx + ox, ny = ty + oy;
            if (nx >= 0 && nx < W && ny >= 0 && ny < H && visible[idx(nx, ny)] && cells[idx(nx, ny)] !== 0) {
              adj = true;
              break;
            }
          }
        }
        if (adj) {
          visible[i] = 1;
          explored[i] = 1;
        }
      }
    }

    const speed = dt > 0 ? dt * 5.6 : 1;
    for (let i = 0; i < W * H; i++) {
      if (explored[i] && revealAnim[i] < 1) {
        revealAnim[i] = Math.min(1, revealAnim[i] + speed);
      }
    }
  }

  function isSolidAtTile(tx, ty, ignoreCore = false) {
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return true;
    const c = cells[idx(tx, ty)];
    if (c === 0 || c === 3) return true;
    for (const g of gates) {
      if (!g.open && g.x === tx && g.y === ty) return true;
    }
    if (!ignoreCore) {
      for (const cp of corePuzzles) {
        if (!cp.solved && cp.x === tx && cp.y === ty) return true;
      }
    }
    return false;
  }

  function isLaserActive(laser, beatIdx) {
    return ((beatIdx + laser.phase) % 4 + 4) % 4 < 2;
  }

  function totalPuzzles() {
    return mirrorPuzzles.length + lightPuzzles.length + corePuzzles.length + pylonPuzzles.length;
  }

  function solvedPuzzles() {
    let n = 0;
    for (const m of mirrorPuzzles) if (m.solved) n++;
    for (const l of lightPuzzles) if (l.solved) n++;
    for (const c of corePuzzles) if (c.solved) n++;
    for (const p of pylonPuzzles) if (p.solved) n++;
    return n;
  }

  updateFog(start.x, start.y, 1);

  return {
    W,
    H,
    size: W,
    mechStage,
    cells,
    idx,
    start,
    exit,
    gates,
    flipSwitches,
    lasers,
    mirrorPuzzles,
    lightPuzzles,
    corePuzzles,
    pylonPuzzles,
    boosts,
    conduits,
    items,
    containers,
    traps,
    stasisTraps: traps.filter((t) => t.kind === "stasis"),
    bunnyTraps: traps.filter((t) => t.kind === "bunny"),
    rhythmBoxes,
    signs,
    refreshExitSigns,
    explored,
    visible,
    revealAnim,
    updateFog,
    isSolidAtTile,
    isLaserActive,
    traceMirrorBeam: (mp) => traceMirrorBeam(mp, cells, W, H),
    totalPuzzles,
    solvedPuzzles
  };
}
