"use strict";
// Handcrafted Finale Challenge ("终极结局 · 复仇废铁王"):
// 19x19 multi-loop stealth-rhythm arena with:
// - 3 Rhythm Generators (Stage 1 grants +1 Shield Charge, Stage 2 unlocks 1/3 of Central Boss Door)
// - 2 Henchmen patrolling & chasing every 2 beats (can be blasted away by Shield or stunned by Boss sniper)
// - Central Alley Boss sniper on an 8-beat cycle (Reload -> Track Aim -> Red-Lock 1 beat -> Fire)

function createFinaleMaze() {
  // Legend:
  // '#' = wall (0), '.' = floor (1), '=' = special/vault floor (2), 'W' = low glass window (3, see-through barrier)
  // 'S' = start (2), 'B' = Boss turret center (2), 'D' = Boss Door gate (x=9,y=11)
  // '1','2','3' = 3 Rhythm Generators (each placed on a 3x3 open vault pad with 4-way escape loops)
  const LAYOUT = [
    "###################", // 0
    "#.................#", // 1  Outer North ring
    "#.##.##.===.##.##.#", // 2  North cover pillars
    "#.#.....=2=.....#.#", // 3  Gen 2 (β) at (9,3)
    "#...##..===..##...#", // 4  North rotunda cover
    "#.#.............#.#", // 5  Wide North cross-lane
    "#.###.........###.#", // 6  Inner North Boss ring (x=5..13)
    "#.....#W#W#W#.....#", // 7  Boss North glass wall (x=6..12)
    "#.#===#=====#===#.#", // 8  West/East Gen rooms + outer divider pillars
    "#..=1=#W=B=W#=3=..#", // 9  Gen 1 (α) at (4,9), Boss at (9,9), Gen 3 (γ) at (14,9)
    "#.#===#=====#===#.#", // 10 West/East Gen rooms + outer divider pillars
    "#.....#W#D#W#.....#", // 11 Boss Door 'D' at (9,11)
    "#.###.........###.#", // 12 Inner South Boss ring (x=5..13)
    "#.#...#.....#...#.#", // 13 Dual juke pillars (6,13) & (12,13)
    "#.#.....###.....#.#", // 14 Start shield wall (8..10,14)
    "#.......===.......#", // 15 Wide South cross-lane
    "#..###..=S=..###..#", // 16 Start 'S' at (9,16)
    "#.......===.......#", // 17 Outer South ring
    "###################"  // 18
  ];

  const W = 19, H = 19;
  const idx = (x, y) => y * W + x;
  const cells = new Uint8Array(W * H);
  const gates = [];
  const conduits = [];
  const explored = new Uint8Array(W * H);
  const visible = new Uint8Array(W * H);
  const revealAnim = new Float32Array(W * H);

  let start = { x: 9.5, y: 16.5 };
  let bossPos = { x: 9.5, y: 9.5 };
  const genCoords = {};

  for (let y = 0; y < H; y++) {
    const row = LAYOUT[y];
    for (let x = 0; x < W; x++) {
      const ch = row[x];
      const i = idx(x, y);
      if (ch === "#") {
        cells[i] = 0;
      } else if (ch === "W") {
        cells[i] = 3; // Low glass/barrier wall (can see Boss through it, cannot walk through)
      } else if (ch === "=" || ch === "S" || ch === "B" || ch === "D") {
        cells[i] = 2;
      } else {
        cells[i] = 1;
      }

      if (ch === "S") start = { x: x + 0.5, y: y + 0.5 };
      else if (ch === "B") bossPos = { x: x + 0.5, y: y + 0.5 };
      else if (ch === "1" || ch === "2" || ch === "3") genCoords[ch] = { x, y };
      else if (ch === "D") {
        gates.push({ id: "bossDoor", kind: "bossDoor", x, y, channel: 3, open: false, anim: 0, color: "#ff3c83" });
      }
    }
  }

  const generators = [
    {
      id: 0,
      code: "α",
      x: genCoords["1"].x,
      y: genCoords["1"].y,
      name: "α 电机",
      period: 1,
      hits: 0,
      stage: 0,
      stage1Hits: 4,
      stage2Hits: 8,
      lastHitBeat: -99,
      sparkTimer: 0,
      backfireTimer: 0,
      color: "#2be4c7"
    },
    {
      id: 1,
      code: "β",
      x: genCoords["2"].x,
      y: genCoords["2"].y,
      name: "β 电机",
      period: 2,
      hits: 0,
      stage: 0,
      stage1Hits: 3,
      stage2Hits: 6,
      lastHitBeat: -99,
      sparkTimer: 0,
      backfireTimer: 0,
      color: "#ffd83d"
    },
    {
      id: 2,
      code: "γ",
      x: genCoords["3"].x,
      y: genCoords["3"].y,
      name: "γ 电机",
      period: 3,
      hits: 0,
      stage: 0,
      stage1Hits: 2,
      stage2Hits: 4,
      lastHitBeat: -99,
      sparkTimer: 0,
      backfireTimer: 0,
      color: "#ff5e3a"
    }
  ];

  // Floor conduits linking each generator straight into Central Boss Door
  for (const gen of generators) {
    conduits.push({
      points: [[gen.x + 0.5, gen.y + 0.5], [9.5, 11.5]],
      color: gen.color,
      active: () => gen.stage >= 2
    });
  }

  const boss = {
    x: bossPos.x,
    y: bossPos.y,
    yaw: 0,
    recoil: 0,
    shellTimer: 0
  };

  const sniper = {
    phase: "reload", // "reload" | "aim" | "lock" | "fire"
    beatInCycle: 0,
    aimX: start.x,
    aimY: start.y,
    lockX: Math.floor(start.x),
    lockY: Math.floor(start.y),
    fireFlash: 0,
    tracerFrom: null,
    tracerTo: null,
    shotCount: 0,
    dodgedCount: 0
  };

  const henchmen = [
    {
      id: 0,
      name: "红镜跟班",
      x: 3.5,
      y: 5.5,
      tx: 3,
      ty: 5,
      nextX: 3,
      nextY: 5,
      hop: null,
      hopZ: 0,
      yaw: 0,
      state: "patrol",
      patrol: [
        [3, 5], [7, 6], [7, 3], [1, 3], [1, 9], [5, 12], [1, 13], [1, 7]
      ],
      patrolIdx: 0,
      targetX: 3,
      targetY: 5,
      loseBeats: 0,
      stunBeats: 0,
      alertTimer: 0,
      bubbleText: "",
      col: "#3b4e7d"
    },
    {
      id: 1,
      name: "紫衣打手",
      x: 15.5,
      y: 5.5,
      tx: 15,
      ty: 5,
      nextX: 15,
      nextY: 5,
      hop: null,
      hopZ: 0,
      yaw: 0,
      state: "patrol",
      patrol: [
        [15, 5], [11, 6], [11, 3], [17, 3], [17, 9], [13, 12], [17, 13], [17, 7]
      ],
      patrolIdx: 0,
      targetX: 15,
      targetY: 5,
      loseBeats: 0,
      stunBeats: 0,
      alertTimer: 0,
      bubbleText: "",
      col: "#573d85"
    }
  ];

  function isSolidAtTile(tx, ty) {
    if (tx < 0 || ty < 0 || tx >= W || ty >= H) return true;
    const c = cells[idx(tx, ty)];
    if (c === 0 || c === 3) return true;
    for (const gt of gates) {
      if (!gt.open && gt.x === tx && gt.y === ty) return true;
    }
    for (const gen of generators) {
      if (gen.x === tx && gen.y === ty) return true;
    }
    return false;
  }

  // Sight check: ignores glass ('3'), generators & open gates; blocked by solid walls ('0') and closed doors
  function hasLineOfSight(x0, y0, x1, y1, maxDist = 7.5) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const dist = Math.hypot(dx, dy);
    if (dist > maxDist) return false;
    const steps = Math.max(1, Math.ceil(dist * 7));
    for (let s = 1; s < steps; s++) {
      const sx = Math.floor(x0 + (dx * s) / steps);
      const sy = Math.floor(y0 + (dy * s) / steps);
      if (sx < 0 || sy < 0 || sx >= W || sy >= H) return false;
      if (cells[idx(sx, sy)] === 0) return false;
      for (const gt of gates) {
        if (!gt.open && gt.x === sx && gt.y === sy) return false;
      }
    }
    return true;
  }

  // BFS next tile for 4-directional grid movement (entities can stand on generators? No, avoid generator tiles)
  function bfsNextStep(sx, sy, gx, gy) {
    if (sx === gx && sy === gy) return { x: sx, y: sy };
    const dist = new Int16Array(W * H).fill(-1);
    const parent = new Int16Array(W * H).fill(-1);
    const q = [];
    const sIdx = idx(sx, sy);
    dist[sIdx] = 0;
    q.push(sIdx);
    let head = 0;
    let bestAltIdx = -1;
    let bestAltH = Infinity;

    while (head < q.length) {
      const cur = q[head++];
      const cx = cur % W;
      const cy = Math.floor(cur / W);
      if (cx === gx && cy === gy) break;
      const h = Math.abs(cx - gx) + Math.abs(cy - gy);
      if (cur !== sIdx && h < bestAltH) {
        bestAltH = h;
        bestAltIdx = cur;
      }
      for (const [ox, oy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
        const nx = cx + ox;
        const ny = cy + oy;
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const ni = idx(nx, ny);
        if (dist[ni] !== -1) continue;
        // Allow destination if it's a generator adjacent goal fallback, otherwise require walkable
        if (isSolidAtTile(nx, ny)) continue;
        dist[ni] = dist[cur] + 1;
        parent[ni] = cur;
        q.push(ni);
      }
    }

    let trace = idx(gx, gy);
    if (dist[trace] === -1) trace = bestAltIdx;
    if (trace === -1 || dist[trace] <= 0) return { x: sx, y: sy };
    while (parent[trace] !== -1 && parent[trace] !== sIdx) {
      trace = parent[trace];
    }
    return { x: trace % W, y: Math.floor(trace / W) };
  }

  function updateFog() {
    // Finale arena has no fog of war so Boss, henchmen patrols, and all 3 generators are readable at a glance
    explored.fill(1);
    visible.fill(1);
    revealAnim.fill(1);
  }

  function solvedPuzzles() {
    let n = 0;
    for (const g of generators) if (g.stage >= 2) n++;
    return n;
  }

  updateFog(start.x, start.y, 1);

  return {
    W,
    H,
    size: W,
    isFinale: true,
    mechStage: 4,
    cells,
    idx,
    start,
    exit: { x: 9, y: 9 },
    gates,
    flipSwitches: [],
    lasers: [],
    mirrorPuzzles: [],
    lightPuzzles: [],
    corePuzzles: [],
    pylonPuzzles: [],
    boosts: [],
    conduits,
    items: [],
    containers: [],
    traps: [],
    stasisTraps: [],
    bunnyTraps: [],
    rhythmBoxes: [],
    signs: [],
    generators,
    boss,
    sniper,
    henchmen,
    refreshExitSigns: () => {},
    hasLineOfSight,
    bfsNextStep,
    explored,
    visible,
    revealAnim,
    updateFog,
    isSolidAtTile,
    isLaserActive: () => false,
    traceMirrorBeam: () => false,
    totalPuzzles: () => 3,
    solvedPuzzles
  };
}
