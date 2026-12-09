"use strict";
// Main game loop: 60s strategic exploration heist, hidden 3-tier procedural dungeons,
// 6 puzzle mechanisms, backpack item destruction VFX, and dual-platform controls (no dash).

const W = 420, H = 740;
const VIEW_PC = { x: 10, y: 68, w: 400, h: 452 };
const VIEW_MOBILE = { x: 6, y: 66, w: 408, h: 668 };
const RUN_TIME = 60; // 1-minute strategic heist

let mode = "intro"; // "intro" | "home" | "run" | "end" | "finale" | "ending" | "finaleEnd"
let panel = "";    // "" | "bag" | "help" | "shop" | "codex"
let liveOverlay = ""; // "" | "map" | "help"
let runResult = { itemCount: 0, score: 0 };
let maze, pack, player, cam, shake;
let dungeonReady = false;
let homeExitAnim = 0;
let finaleUnlocked = false;
let finaleBestTime = 0;
let finaleStartTime = 0;
let finaleStartBeat = 0;
let finaleElapsed = 0;
let finaleWon = false;
let finaleFailReason = "";
let finaleIsNewBest = false;
let finaleBrief = null;
let finaleShields = 0;
let finaleShieldFlash = 0;
let deadline = 0, left = RUN_TIME, best = 0, careerScore = 0, won = false;
let last = 0, zoom = 1, ox = 0, oy = 0, scaleDpr = 1;
let muted = false;
let buttons = [];
let message = "", messageUntil = 0;
let popups = [], particles = [], packEffects = [];
let searchChain = 0, goldStreak = 0, lastSearchTime = -99, goldFlash = 0, lootVfx = [];
let lastProcessedBeat = -1;
let stasisTimer = 0, flowClock = 0, bunnyTimer = 0, bunnyQueuedDir = null;
let rhythmGame = null;
let activeContainer = null;
let puzzlesSolved = 0;
const isDesktopDefault = typeof window !== "undefined" && window.matchMedia && window.matchMedia("(hover: hover) and (pointer: fine)").matches;
const useMobileRendering = !isDesktopDefault || Boolean(window.springLanePlatform);
let inputMode = isDesktopDefault ? "pc" : "touch";

const keys = new Set();
const pointers = new Map();
let joyPointerId = null;
const JOY_CENTER = { x: 73, y: 631, r: 52 };
const MAP_HUD = { x: 142, y: 564, size: 134 };
const joy = {
  active: false,
  floating: false,
  originX: JOY_CENTER.x,
  originY: JOY_CENTER.y,
  vx: 0,
  vy: 0,
  knobX: JOY_CENTER.x,
  knobY: JOY_CENTER.y,
  downX: 0,
  downY: 0,
  moved: false
};
const isMobileHud = () => inputMode === "touch";
const getView = () => (isMobileHud() && (mode === "run" || mode === "finale" || mode === "home" || mode === "intro") ? VIEW_MOBILE : VIEW_PC);
function getHomeCamOffsetY() {
  const view = getView();
  return (view.y + view.h * 0.5 - 188) / TILE;
}
let bagPointerId = null;
let mouseScreen = { x: -999, y: -999, inside: false };
let mouseWorld = { x: -999, y: -999 };
let nearestTarget = null;
let hoverTarget = null;

const CODEX_ORDER = treasures
  .map((spec, id) => ({ id, rarity: spec.rarity, value: spec.maxValue || spec.value }))
  .sort((a, b) => a.rarity - b.rarity || a.value - b.value || a.id - b.id)
  .map((x) => x.id);
let codexSelected = CODEX_ORDER[0];

const PACK_MIGRATION = { boot: "slim", hourglass: "strip", twin: "triangle", wide: "circle", king: "hex" };
function migratePackId(id) {
  const mapped = PACK_MIGRATION[id] || id;
  return PACK_SHAPES.some((s) => s.id === mapped) ? mapped : "slim";
}

const hostedDungeon = window.springLanePlatform;
let pendingFeedLoot = null;
let pausedAt = null, pausedSeconds = 0;
const now = () => (pausedAt ?? performance.now() / 1000) - pausedSeconds;
const getMetaStorage = () => hostedDungeon?.storage ?? window.localStorage;
let bankPoints = 0;
let runsPlayed = 0;
let ownedPacks = ["slim"];
let equippedPack = "slim";
let codex = {};
function loadMeta() {
  try { best = Number(getMetaStorage().getItem("springLaneBest")) || 0; } catch {}
  try { careerScore = Number(getMetaStorage().getItem("springLaneCareerScore")) || 0; } catch {}
  try {
    const bp = getMetaStorage().getItem("springLaneBankPoints");
    bankPoints = bp !== null ? Math.max(0, Number(bp) || 0) : careerScore;
    runsPlayed = Math.max(0, Number(getMetaStorage().getItem("springLaneRunsPlayed")) || 0);
    const op = JSON.parse(getMetaStorage().getItem("springLaneOwnedPacks") || "null");
    if (Array.isArray(op) && op.length) ownedPacks = Array.from(new Set(["slim", ...op.map(migratePackId)]));
    const eq = migratePackId(getMetaStorage().getItem("springLaneEquippedPack"));
    if (eq && ownedPacks.includes(eq)) equippedPack = eq;
    const cx = JSON.parse(getMetaStorage().getItem("springLaneCodex") || "null");
    if (cx && typeof cx === "object") codex = cx;
    finaleUnlocked = getMetaStorage().getItem("springLaneFinaleUnlocked") === "1";
    finaleBestTime = Math.max(0, Number(getMetaStorage().getItem("springLaneFinaleBestTime")) || 0);
  } catch {}
}

loadMeta();

function saveMeta() {
  try {
    getMetaStorage().setItem("springLaneBankPoints", String(bankPoints));
    getMetaStorage().setItem("springLaneRunsPlayed", String(runsPlayed));
    getMetaStorage().setItem("springLaneOwnedPacks", JSON.stringify(ownedPacks));
    getMetaStorage().setItem("springLaneEquippedPack", equippedPack);
    getMetaStorage().setItem("springLaneCodex", JSON.stringify(codex));
    getMetaStorage().setItem("springLaneFinaleUnlocked", finaleUnlocked ? "1" : "0");
    getMetaStorage().setItem("springLaneFinaleBestTime", String(finaleBestTime));
  } catch {}
}

function recordCodex(kind, val = 0, incCount = true) {
  const key = String(kind);
  const prev = codex[key] || { count: 0, maxVal: 0 };
  codex[key] = {
    count: prev.count + (incCount ? 1 : 0),
    maxVal: Math.max(prev.maxVal || 0, val || treasures[kind]?.value || 0)
  };
  saveMeta();
}

function collectToPack(kind) {
  if (!pack.add(kind)) return false;
  recordCodex(kind, treasures[kind].value, true);
  return true;
}

function reset() {
  music.clearCue();
  const discoveredCount = Object.keys(codex).filter((k) => codex[k]?.count > 0).length;
  maze = newMaze(careerScore, { runsPlayed, discoveredCount });
  pack = new ToyPack(equippedPack);
  player = {
    x: maze.start.x,
    y: maze.start.y,
    yaw: Math.PI,
    walkPhase: 0,
    speed: 0,
    swing: 0,
    hurt: 0,
    invuln: 0,
    kx: 0,
    ky: 0,
    boostTimer: 0,
    hop: null,
    hopZ: 0
  };
  cam = {
    x: player.x,
    y: player.y + (mode === "home" || mode === "intro" ? getHomeCamOffsetY() : 0)
  };
  shake = { x: 0, y: 0, mag: 0 };
  popups = [];
  particles = [];
  packEffects = [];
  searchChain = 0;
  goldStreak = 0;
  lastSearchTime = -99;
  goldFlash = 0;
  lootVfx = [];
  lastProcessedBeat = -1;
  stasisTimer = 0;
  flowClock = 0;
  bunnyTimer = 0;
  bunnyQueuedDir = null;
  rhythmGame = null;
  activeContainer = null;
  puzzlesSolved = 0;
  message = "";
  messageUntil = 0;
  nearestTarget = null;
  hoverTarget = null;
  dungeonReady = true;
  homeExitAnim = 0;
  resetJoy();
}

function resetJoy() {
  joyPointerId = null;
  joy.active = false;
  joy.floating = false;
  joy.originX = JOY_CENTER.x;
  joy.originY = JOY_CENTER.y;
  joy.vx = 0;
  joy.vy = 0;
  joy.knobX = JOY_CENTER.x;
  joy.knobY = JOY_CENTER.y;
  joy.moved = false;
}

function begin() {
  const fromHome = mode === "home" && dungeonReady && Boolean(maze);
  if (fromHome) {
    music.clearCue();
    if (!pack || pack.shape.id !== equippedPack || pack.items.length > 0) {
      pack = new ToyPack(equippedPack);
    }
    shake = { x: 0, y: 0, mag: 0 };
    popups = [];
    particles = [];
    packEffects = [];
    searchChain = 0;
    goldStreak = 0;
    lastSearchTime = -99;
    goldFlash = 0;
    lootVfx = [];
    stasisTimer = 0;
    bunnyTimer = 0;
    bunnyQueuedDir = null;
    rhythmGame = null;
    activeContainer = null;
    puzzlesSolved = 0;
    message = "";
    messageUntil = 0;
    nearestTarget = null;
    hoverTarget = null;
    resetJoy();
    homeExitAnim = 1.0;
  } else {
    reset();
    cam.x = player.x;
    cam.y = player.y;
    homeExitAnim = 0;
  }
  dungeonReady = false;
  mode = "run";
  panel = "";
  liveOverlay = "";
  left = RUN_TIME;
  deadline = now() + RUN_TIME;
  if (pendingFeedLoot !== null && collectToPack(pendingFeedLoot)) pendingFeedLoot = null;
  music.start("run");
  lastProcessedBeat = music.beatIndex();
  say("1 分钟搜宝计时开始！沿着地面箭头寻找撤离电梯");
  spawnPopup(player.x, player.y - 0.5, "GO!!", GOLD, INK, true, 16);
}

function startIntro() {
  mode = "intro";
  panel = "";
  if (!dungeonReady || !maze) reset();
  else {
    cam.x = player.x;
    cam.y = player.y + getHomeCamOffsetY();
  }
  intro.start();
  music.start("intro");
}

function skipIntro() {
  if (mode !== "intro") return;
  mode = "home";
  panel = "";
  music.setMode("menu");
}

function beginFinale() {
  music.clearCue();
  maze = createFinaleMaze();
  if (!pack) pack = new ToyPack(equippedPack);
  player = {
    x: maze.start.x,
    y: maze.start.y,
    yaw: Math.PI,
    walkPhase: 0,
    speed: 0,
    swing: 0,
    hurt: 0,
    invuln: 0,
    kx: 0,
    ky: 0,
    boostTimer: 0,
    hop: null,
    hopZ: 0
  };
  cam = { x: maze.boss.x, y: maze.boss.y };
  shake = { x: 0, y: 0, mag: 0 };
  popups = [];
  particles = [];
  packEffects = [];
  rhythmGame = null;
  activeContainer = null;
  puzzlesSolved = 0;
  nearestTarget = null;
  hoverTarget = null;
  stasisTimer = 0;
  bunnyTimer = 0;
  bunnyQueuedDir = null;
  homeExitAnim = 0;
  dungeonReady = false;
  resetJoy();

  mode = "finale";
  panel = "";
  liveOverlay = "";
  left = RUN_TIME;
  finaleStartTime = now();
  deadline = finaleStartTime + RUN_TIME;
  finaleBrief = { t: 0, dur: 10.8, firedReload: false, firedAim: false, firedGen: false, firedAlert: false };
  finaleShields = 0;
  finaleShieldFlash = 0;
  music.start("finale");
  finaleStartBeat = music.beatIndex();
  lastProcessedBeat = finaleStartBeat;
}

function endFinaleBrief(snapCam = false) {
  if (!finaleBrief) return;
  finaleBrief = null;
  finaleShields = 0;
  finaleShieldFlash = 0;
  resetJoy();
  left = RUN_TIME;
  finaleStartTime = now();
  deadline = finaleStartTime + RUN_TIME;
  finaleStartBeat = music.beatIndex();
  lastProcessedBeat = finaleStartBeat;
  if (maze) {
    maze.sniper.phase = "reload";
    maze.sniper.beatInCycle = 0;
    maze.sniper.aimX = player.x;
    maze.sniper.aimY = player.y;
    if (snapCam) {
      cam.x = player.x;
      cam.y = player.y;
    }
  }
  spawnPopup(player.x, player.y - 0.5, "GO!!", GOLD, INK, true, 16);
}

function finishFinale(ok, reason = "") {
  if (mode !== "finale") return;
  finaleWon = ok;
  finaleFailReason = reason;
  finaleElapsed = Math.max(0.1, Math.min(RUN_TIME, now() - finaleStartTime));
  resetJoy();
  music.clearCue();
  panel = "";
  if (ok) {
    finaleIsNewBest = finaleBestTime <= 0 || finaleElapsed < finaleBestTime;
    if (finaleIsNewBest) {
      finaleBestTime = Number(finaleElapsed.toFixed(2));
      saveMeta();
    }
    const collected = Object.keys(codex)
      .filter((k) => codex[k]?.count > 0)
      .map((k) => Number(k));
    mode = "ending";
    ending.start(collected);
    music.start("ending");
  } else {
    finaleIsNewBest = false;
    mode = "finaleEnd";
    music.setMode("menu");
    music.hit("lose");
  }
}

function skipEnding() {
  if (mode !== "ending") return;
  ending.skip({
    onFinish: () => {
      mode = "finaleEnd";
      music.setMode("menu");
    }
  });
}

function finish(ok) {
  if (mode !== "run") return;
  won = ok;
  runResult = { itemCount: pack.items.length, score: ok ? pack.score : 0 };
  mode = "end";
  panel = "";
  rhythmGame = null;
  activeContainer = null;
  pack.release();
  resetJoy();
  music.clearCue();
  music.setMode("menu");
  music.hit(ok ? "win" : "lose");
  runsPlayed++;
  if (ok) {
    careerScore += runResult.score;
    bankPoints += runResult.score;
    for (const b of pack.items) recordCodex(b.kind, pack.itemValue(b), false);
    try { getMetaStorage().setItem("springLaneCareerScore", String(careerScore)); } catch {}
    if (runResult.score > best) {
      best = runResult.score;
      try { getMetaStorage().setItem("springLaneBest", String(best)); } catch {}
    }
  }
  saveMeta();
}

function say(s, dur = 2.3) {
  message = s;
  messageUntil = now() + dur;
}

function addShake(mag) {
  shake.mag = Math.max(shake.mag, mag);
}

function spawnPopup(x, y, text, bg = GOLD, color = INK, burst = false, size = 14) {
  const w = Math.max(66, text.length * (size * 0.85) + 22);
  popups.push({
    x, y, text, bg, color, burst, size, w,
    tilt: (Math.random() - 0.5) * 0.24,
    life: 1.05,
    maxLife: 1.05
  });
}

function spawnBurst(x, y, color, count = 10, starShape = true) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.5;
    const spd = 1.2 + Math.random() * 2.6;
    particles.push({
      x, y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      r: 3.5 + Math.random() * 3.5,
      color,
      star: starShape && i % 2 === 0,
      life: 0.35 + Math.random() * 0.25,
      maxLife: 0.6
    });
  }
}

function spawnPackDestroyVfx(info) {
  spawnPackShards(info.x, info.y, info.color, ORANGE, 14, "已销毁!", PINK, CREAM);
}

function spawnLootRevealVfx(cx, cy, rarity, streak) {
  if (rarity === 3) {
    lootVfx.push({ kind: "ring", x: cx, y: cy, color: GOLD, maxR: 88, life: 0.55, maxLife: 0.55 });
    for (let i = 0; i < 18; i++) {
      const a = (i / 18) * Math.PI * 2 + Math.random() * 0.35;
      const spd = 75 + Math.random() * 145;
      lootVfx.push({
        kind: "star",
        x: cx,
        y: cy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 20,
        r: 5 + Math.random() * 4.5,
        color: i % 3 === 0 ? CREAM : i % 3 === 1 ? GOLD : ORANGE,
        life: 0.65,
        maxLife: 0.65
      });
    }
    lootVfx.push({
      kind: "banner",
      x: cx,
      y: cy - 10,
      text: streak >= 2 ? "★ 连金 ×" + streak + "!!" : "★ 传说出金!!",
      bg: GOLD,
      color: INK,
      life: 1.05,
      maxLife: 1.05
    });
  } else if (rarity === 2) {
    lootVfx.push({ kind: "ring", x: cx, y: cy, color: "#d373ff", maxR: 62, life: 0.42, maxLife: 0.42 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2 + Math.random() * 0.35;
      const spd = 55 + Math.random() * 95;
      lootVfx.push({
        kind: "star",
        x: cx,
        y: cy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 12,
        r: 4 + Math.random() * 3,
        color: i % 3 === 0 ? GOLD : i % 2 ? "#d373ff" : CYAN,
        life: 0.5,
        maxLife: 0.5
      });
    }
    if (streak >= 2) {
      lootVfx.push({
        kind: "banner",
        x: cx,
        y: cy - 8,
        text: "⚡ 史诗珍品!",
        bg: "#d373ff",
        color: INK,
        life: 0.8,
        maxLife: 0.8
      });
    }
  } else if (streak >= 3) {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.random() * 0.4;
      const spd = 45 + Math.random() * 65;
      lootVfx.push({
        kind: "star",
        x: cx,
        y: cy,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd - 10,
        r: 3.5 + Math.random() * 2.5,
        color: i % 2 ? CYAN : CREAM,
        life: 0.42,
        maxLife: 0.42
      });
    }
  }
}

function getBagTransform() {
  if (panel === "loot") return { cx: 107, cy: 332, scale: 0.50 };
  return { cx: 210, cy: 414, scale: 0.96 };
}

function toBagCoords(p) {
  const tr = getBagTransform();
  return {
    x: 210 + (p.x - tr.cx) / tr.scale,
    y: 365 + (p.y - tr.cy) / tr.scale
  };
}

function isPointInBagTray(p) {
  const bp = toBagCoords(p);
  if (pack.containsPoint(bp.x, bp.y)) return true;
  const c = pack.shape.cavity;
  if (bp.x >= c.minX - 28 && bp.x <= c.maxX + 28 && bp.y >= c.minY - 28 && bp.y <= c.maxY + 28) return true;
  for (const b of pack.items) {
    const dx = Math.max(b.bounds.min.x - bp.x, 0, bp.x - b.bounds.max.x);
    const dy = Math.max(b.bounds.min.y - bp.y, 0, bp.y - b.bounds.max.y);
    if (Math.hypot(dx, dy) <= 40) return true;
  }
  return false;
}

function beginNextContainerSlot(ctr) {
  if (!ctr) return;
  const searching = ctr.slots.find((s) => s.state === "searching");
  if (searching) return;
  const nextHidden = ctr.slots.find((s) => s.state === "hidden");
  if (!nextHidden) return;
  const spec = treasures[nextHidden.item];
  nextHidden.state = "searching";
  nextHidden.durationBeats = spec.searchBeats;
  nextHidden.startBeat = music.beatPos();
  nextHidden.progress = 0;
  lastSearchTime = now();
  music.startSearchCue(spec.rarity, Math.ceil(nextHidden.startBeat * 4) / 4, spec.searchBeats, searchChain, goldStreak);
}

function openContainer(ctr) {
  if (rhythmGame) return;
  pack.release();
  resetJoy();
  activeContainer = ctr;
  panel = "loot";
  lastSearchTime = now();
  beginNextContainerSlot(ctr);
}

function closeLootPanel() {
  pack.release();
  if (activeContainer) {
    for (const s of activeContainer.slots) {
      if (s.state === "searching") {
        s.state = "hidden";
        s.progress = 0;
      }
    }
  }
  activeContainer = null;
  panel = "";
  music.clearCue();
}

function takeContainerSlot(slot) {
  if (!slot || slot.state !== "revealed") return false;
  if (collectToPack(slot.item)) {
    slot.state = "taken";
    music.hit("pickup");
    say("已装入 " + treasures[slot.item].name);
    return true;
  }
  music.hit("miss");
  say("空间不足！请在左侧拖动整理或销毁旧玩具");
  return false;
}

function takeAllRevealed(ctr) {
  if (!ctr) return;
  let took = 0, full = false;
  for (const s of ctr.slots) {
    if (s.state === "revealed") {
      if (collectToPack(s.item)) {
        s.state = "taken";
        took++;
      } else {
        full = true;
      }
    }
  }
  if (took > 0) music.hit("pickup");
  if (full) {
    music.hit("miss");
    say("背包空间不足！请在左侧拖动或销毁腾位");
  } else if (took > 0) {
    say("已收走 " + took + " 件战利品");
  }
  const anyLeft = ctr.slots.some((s) => s.state !== "taken");
  if (!anyLeft) closeLootPanel();
}

function toggleLiveOverlay(v) {
  if (panel || (mode === "finale" && finaleBrief)) return;
  liveOverlay = liveOverlay === v ? "" : v;
}

function togglePanel(v) {
  if (rhythmGame) return;
  if (panel === "loot") {
    closeLootPanel();
    if (!v || v === "loot") return;
  }
  pack.release();
  resetJoy();
  panel = panel === v ? "" : v;
}

function grantPuzzleReward(tx, ty, itemKind, bonusSec, popText, color) {
  puzzlesSolved++;
  deadline += bonusSec;
  music.hit("vault");
  addShake(8);
  spawnBurst(tx + 0.5, ty + 0.5, color, 20, true);
  if (collectToPack(itemKind)) {
    spawnPopup(tx + 0.5, ty + 0.1, popText + " +" + bonusSec + "s", color, INK, true, 15);
    say("机关破解！获得 " + treasures[itemKind].name + " 并奖励 +" + bonusSec + " 秒！");
  } else {
    maze.items.push({ id: "pz_" + Date.now(), type: "loot", x: tx, y: ty, item: itemKind, taken: false });
    spawnPopup(tx + 0.5, ty + 0.1, popText + " 宝物掉落!", color, INK, true, 13);
    say("背包满了！奖励宝物掉在宝箱旁，+" + bonusSec + " 秒");
  }
}

function getInteractables() {
  const list = [];

  if (maze.isFinale && maze.generators) {
    for (const gen of maze.generators) {
      if (gen.stage >= 2) continue;
      list.push({
        kind: "generator",
        obj: gen,
        wx: gen.x + 0.5,
        wy: gen.y + 0.5,
        reach: 1.45,
        cta: "修机",
        title: gen.code + " 电机",
        hint: ""
      });
    }
    return list;
  }

  for (const ctr of maze.containers) {
    if (!maze.explored[maze.idx(ctr.x, ctr.y)]) continue;
    const anyLeft = ctr.slots.some((s) => s.state !== "taken");
    if (!anyLeft) continue;
    const hasHidden = ctr.slots.some((s) => s.state === "hidden");
    list.push({
      kind: "container", obj: ctr, wx: ctr.x + 0.5, wy: ctr.y + 0.5, reach: 1.25,
      cta: hasHidden ? "搜索" : "查看",
      title: ctr.name + " (" + ctr.slots.filter((s) => s.state !== "taken").length + "件)",
      hint: hasHidden ? "按下搜索容器战利品，随鼓点逐件摸金" : "还有已发现的战利品尚未装包"
    });
  }

  for (const it of maze.items) {
    if (it.taken || !maze.explored[maze.idx(it.x, it.y)]) continue;
    const spec = treasures[it.item];
    list.push({
      kind: "item", obj: it, wx: it.x + 0.5, wy: it.y + 0.5, reach: 1.15,
      cta: "拾取", title: spec.name + " +" + spec.value, hint: "装进物理玩具箱，撤离计分"
    });
  }

  for (const sw of maze.flipSwitches) {
    if (!maze.explored[maze.idx(sw.x, sw.y)]) continue;
    list.push({
      kind: "flip", obj: sw, wx: sw.x + 0.5, wy: sw.y + 0.5, reach: 1.25,
      cta: "切轨", title: "双态切轨拉杆",
      hint: sw.state === 0 ? "当前：青门开 · 切换为橙门开" : "当前：橙门开 · 切换为青门开"
    });
  }

  for (const mp of maze.mirrorPuzzles) {
    if (mp.solved) continue;
    for (const m of mp.mirrors) {
      if (!maze.explored[maze.idx(m.x, m.y)]) continue;
      list.push({
        kind: "mirror", obj: { mp, m }, wx: m.x + 0.5, wy: m.y + 0.5, reach: 1.22,
        cta: "转镜", title: "45° 棱镜折射台", hint: "旋转镜面将青色激光引导至 ◎ 接收器"
      });
    }
  }

  for (const lp of maze.lightPuzzles) {
    if (lp.solved) continue;
    for (const nd of lp.nodes) {
      if (!maze.explored[maze.idx(nd.x, nd.y)]) continue;
      list.push({
        kind: "lightNode", obj: { lp, nd }, wx: nd.x + 0.5, wy: nd.y + 0.5, reach: 1.22,
        cta: "踩亮", title: "联动电路节点", hint: "点亮全部 3 个青色节点开启宝箱 (+6秒)"
      });
    }
  }

  for (const cp of maze.corePuzzles) {
    if (cp.solved || !maze.explored[maze.idx(cp.x, cp.y)]) continue;
    list.push({
      kind: "core", obj: cp, wx: cp.rx, wy: cp.ry, reach: 1.25,
      cta: "推动", title: "能量核心块", hint: "推入 ⚡槽 解锁宝箱并奖励 +7 秒"
    });
  }

  for (const con of maze.pylonPuzzles) {
    if (con.solved) continue;
    if (maze.explored[maze.idx(con.x, con.y)]) {
      list.push({
        kind: "console", obj: con, wx: con.x + 0.5, wy: con.y + 0.5, reach: 1.25,
        cta: "演奏", title: "三音柱指挥台",
        hint: con.revealed ? "按上方顺序依次敲击 3 根音柱" : "查看并试听 3 音柱共振顺序"
      });
    }
    for (const py of con.pylons) {
      if (!maze.explored[maze.idx(py.x, py.y)]) continue;
      list.push({
        kind: "pylon", obj: { con, py }, wx: py.x + 0.5, wy: py.y + 0.5, reach: 1.25,
        cta: "敲击", title: py.name + " " + py.symbol, hint: "按指挥台序列敲击音柱完成共振"
      });
    }
  }

  for (const rb of maze.rhythmBoxes) {
    if (rb.opened || !maze.explored[maze.idx(rb.x, rb.y)]) continue;
    list.push({
      kind: "rbox", obj: rb, wx: rb.x + 0.5, wy: rb.y + 0.5, reach: 1.25,
      cta: "解谜", title: rb.label, hint: "节拍缩圈校准！PERFECT 奖励 +6 秒"
    });
  }

  if (maze.explored[maze.idx(maze.exit.x, maze.exit.y)]) {
    list.push({
      kind: "exit", obj: maze.exit, wx: maze.exit.x + 0.5, wy: maze.exit.y + 0.5, reach: 1.32,
      cta: "撤离", title: "撤离电梯", hint: "立即撤离带出当前 " + pack.score + " 分！"
    });
  }

  return list;
}

function updateTargets() {
  const list = getInteractables();
  let bestT = null, bestD = Infinity;
  let hov = null, hovD = 0.85;
  for (const t of list) {
    const d = Math.hypot(t.wx - player.x, t.wy - player.y);
    if (d <= t.reach && d < bestD) {
      bestD = d;
      bestT = t;
    }
    if (mouseScreen.inside) {
      const md = Math.hypot(t.wx - mouseWorld.x, t.wy - mouseWorld.y);
      if (md < hovD) {
        hovD = md;
        hov = t;
      }
    }
  }
  nearestTarget = bestT;
  hoverTarget = hov;
}

function startConsoleDemo(con) {
  con.revealed = true;
  con.demoIndex = -1;
  music.playPylonSequence(con.seq, (stepIdx, pid) => {
    if (con.solved) {
      con.demoIndex = -1;
      return;
    }
    con.demoIndex = stepIdx;
    if (stepIdx >= 0 && con.pylons[pid]) {
      con.pylons[pid].pulse = 1.0;
    }
  });
  say("随节拍记好 3 音柱顺序，依次敲击！");
}

function hitRhythmRing() {
  if (!rhythmGame) return;
  const beatErr = Math.abs(music.beatPos() - rhythmGame.targetBeat);
  const rb = rhythmGame.box;
  rhythmGame = null;
  music.clearCue();
  player.swing = 1.0;

  if (beatErr <= 0.20) {
    rb.opened = true;
    deadline += 6;
    music.hit("perfect");
    addShake(7);
    spawnBurst(rb.x + 0.5, rb.y + 0.5, GOLD, 16, true);
    if (collectToPack(rb.reward)) {
      spawnPopup(rb.x + 0.5, rb.y + 0.1, "PERFECT!! +6s", GOLD, INK, true, 15);
      say("完美踩拍！获得 " + treasures[rb.reward].name + " 并奖励 +6 秒！");
    } else {
      maze.items.push({ id: "drop_" + Date.now(), type: "loot", x: rb.x, y: rb.y, item: rb.reward, taken: false });
      spawnPopup(rb.x + 0.5, rb.y + 0.1, "PERFECT! 掉在地上", GOLD, INK, true, 13);
      say("背包满了！宝物已掉在脚边，销毁旧物后再拾取");
    }
  } else if (beatErr <= 0.35) {
    rb.opened = true;
    music.hit("pickup");
    addShake(4);
    spawnBurst(rb.x + 0.5, rb.y + 0.5, CYAN, 12, true);
    if (collectToPack(rb.reward)) {
      spawnPopup(rb.x + 0.5, rb.y + 0.1, "GOOD! GET!", CYAN, INK, true, 14);
      say("节拍开启成功！获得 " + treasures[rb.reward].name);
    } else {
      maze.items.push({ id: "drop_" + Date.now(), type: "loot", x: rb.x, y: rb.y, item: rb.reward, taken: false });
      spawnPopup(rb.x + 0.5, rb.y + 0.1, "GOOD! 背包满", CYAN, INK, false, 12);
      say("背包空间不足，宝物掉在脚边");
    }
  } else {
    deadline = Math.max(now() + 0.1, deadline - 3);
    player.hurt = 0.5;
    music.hit("miss");
    addShake(6);
    spawnBurst(rb.x + 0.5, rb.y + 0.5, PINK, 10, false);
    spawnPopup(rb.x + 0.5, rb.y + 0.1, "MISS! -3s", PINK, CREAM, true, 14);
    say("节拍偏了！损失 3 秒，可再次尝试");
  }
}

function hitFinaleGenerator(gen) {
  if (!gen || gen.stage >= 2) return;
  const bp = music.beatPos();
  const nb = Math.round(bp);
  const err = Math.abs(bp - nb);
  const validBeat = ((nb % gen.period) + gen.period) % gen.period === 0;
  if (validBeat && err <= 0.28 && nb !== gen.lastHitBeat) {
    gen.hits++;
    gen.lastHitBeat = nb;
    gen.sparkTimer = 0.35;
    music.hitFinale("genHit", gen.hits);
    spawnBurst(gen.x + 0.5, gen.y + 0.5, gen.color, 10, true);
    if (gen.stage === 0 && gen.hits >= gen.stage1Hits) {
      gen.stage = 1;
      finaleShields++;
      finaleShieldFlash = 0.72;
      music.hitFinale("shieldUp");
      addShake(4);
      spawnBurst(player.x, player.y, CYAN, 14, true);
      spawnPopup(player.x, player.y - 0.5, "🛡 防护 +1!", CYAN, INK, true, 14);
    } else if (gen.hits >= gen.stage2Hits) {
      gen.stage = 2;
      puzzlesSolved = maze.solvedPuzzles();
      music.hit("vault");
      addShake(6);
      spawnBurst(gen.x + 0.5, gen.y + 0.5, GOLD, 18, true);
      if (puzzlesSolved >= 3) {
        const door = maze.gates.find((gt) => gt.id === "bossDoor");
        if (door) door.open = true;
        music.hit("door");
        spawnPopup(gen.x + 0.5, gen.y - 0.1, "🔥 大门已开!", GOLD, INK, true, 15);
      } else {
        spawnPopup(gen.x + 0.5, gen.y, "✓ 已解锁 " + puzzlesSolved + "/3", GOLD, INK, true, 13);
      }
    }
  } else {
    gen.backfireTimer = 0.55;
    addShake(5);
    music.hitFinale("genBackfire");
    spawnBurst(gen.x + 0.5, gen.y + 0.5, PINK, 14, true);
    spawnPopup(gen.x + 0.5, gen.y, "💥 炸机!", PINK, CREAM, true, 13);
    // Alert nearest non-stunned henchman to investigate this generator!
    let bestH = null, bestD = Infinity;
    for (const h of maze.henchmen) {
      if (h.stunBeats > 0) continue;
      const d = Math.hypot(h.x - (gen.x + 0.5), h.y - (gen.y + 0.5));
      if (d < bestD) { bestD = d; bestH = h; }
    }
    if (bestH) {
      bestH.state = "investigate";
      bestH.targetX = gen.x;
      bestH.targetY = gen.y;
      bestH.loseBeats = 12;
      bestH.alertTimer = 1.4;
      music.hitFinale("henchAlert");
    }
  }
}

function interact(explicitTarget = null) {
  if ((mode !== "run" && mode !== "finale") || panel) return;
  if (rhythmGame) {
    hitRhythmRing();
    return;
  }

  const target = explicitTarget || nearestTarget;
  player.swing = 1.0;

  if (!target) {
    music.hit("step");
    return;
  }

  player.yaw = Math.atan2(target.wx - player.x, target.wy - player.y);

  if (target.kind === "generator") {
    hitFinaleGenerator(target.obj);
  } else if (target.kind === "container") {
    openContainer(target.obj);
  } else if (target.kind === "item") {
    const it = target.obj;
    if (collectToPack(it.item)) {
      it.taken = true;
      music.hit("pickup");
      spawnBurst(it.x + 0.5, it.y + 0.5, GOLD, 10, true);
      spawnPopup(it.x + 0.5, it.y + 0.2, "GET! +" + treasures[it.item].value, GOLD, INK, true, 13);
      say("已装入 " + treasures[it.item].name);
    } else {
      music.hit("miss");
      spawnPopup(player.x, player.y - 0.5, "背包满啦!", ORANGE, CREAM, false, 13);
      say("背包空间不足！打开「背包」拖动整理或销毁旧物");
    }
  } else if (target.kind === "flip") {
    const sw = target.obj;
    sw.state = sw.state === 0 ? 1 : 0;
    for (const gt of maze.gates) {
      if (gt.kind === "flip") gt.open = gt.channel === sw.state;
    }
    maze.refreshExitSigns();
    music.hit("switch");
    addShake(4);
    spawnBurst(sw.x + 0.5, sw.y + 0.5, sw.state === 0 ? CYAN : ORANGE, 12, true);
    spawnPopup(sw.x + 0.5, sw.y + 0.1, sw.state === 0 ? "青门开!" : "橙门开!", sw.state === 0 ? CYAN : ORANGE, INK, true, 14);
    say(sw.state === 0 ? "青色切轨门已开启，橙门关闭" : "橙色切轨门已开启，青门关闭");
  } else if (target.kind === "mirror") {
    const { mp, m } = target.obj;
    m.type = m.type === 0 ? 1 : 0;
    const hit = maze.traceMirrorBeam(mp);
    music.hit("mirror", m.type);
    spawnBurst(m.x + 0.5, m.y + 0.5, CYAN, 8, true);
    if (hit && !mp.solved) {
      mp.solved = true;
      grantPuzzleReward(mp.chest.x, mp.chest.y, mp.reward, 7, "光路接通!", GOLD);
    } else {
      spawnPopup(m.x + 0.5, m.y + 0.1, m.type === 0 ? "镜面 /" : "镜面 \\", CYAN, INK, false, 12);
    }
  } else if (target.kind === "lightNode") {
    const { lp, nd } = target.obj;
    for (const tid of nd.links) {
      lp.nodes[tid].on = !lp.nodes[tid].on;
    }
    music.hit("pad", nd.idx);
    spawnBurst(nd.x + 0.5, nd.y + 0.5, CYAN, 8, false);
    if (lp.nodes.every((n) => n.on) && !lp.solved) {
      lp.solved = true;
      grantPuzzleReward(lp.chest.x, lp.chest.y, lp.reward, 6, "电路全亮!", CYAN);
    } else {
      const litCount = lp.nodes.filter((n) => n.on).length;
      spawnPopup(nd.x + 0.5, nd.y + 0.1, litCount + "/3 ON", CYAN, INK, false, 12);
    }
  } else if (target.kind === "core") {
    const c = target.obj;
    const oldX = c.x, oldY = c.y;
    const dxRaw = c.x + 0.5 - player.x;
    const dyRaw = c.y + 0.5 - player.y;
    const dx = Math.abs(dxRaw) >= Math.abs(dyRaw) ? Math.sign(dxRaw) : 0;
    const dy = dx === 0 ? Math.sign(dyRaw) : 0;
    const nx = c.x + dx, ny = c.y + dy;

    if (!maze.isSolidAtTile(nx, ny, true)) {
      c.x = nx;
      c.y = ny;
      music.hit("push");
      addShake(3.5);
      spawnBurst(c.x + 0.5, c.y + 0.5, GOLD, 8, false);
      spawnPopup(c.x + 0.5, c.y + 0.1, "CLANK!", GOLD, INK, false, 12);
    } else {
      const pxTile = c.x - dx, pyTile = c.y - dy;
      const backX = pxTile - dx, backY = pyTile - dy;
      if (!maze.isSolidAtTile(pxTile, pyTile, true) && !maze.isSolidAtTile(backX, backY, true)) {
        c.x = pxTile;
        c.y = pyTile;
        player.x = backX + 0.5;
        player.y = backY + 0.5;
        music.hit("switch");
        spawnPopup(c.x + 0.5, c.y + 0.1, "磁力拉回!", CYAN, INK, false, 12);
      } else {
        music.hit("miss");
        spawnPopup(c.x + 0.5, c.y + 0.1, "推不动!", ORANGE, CREAM, false, 12);
      }
    }

    if (c.x === c.socketX && c.y === c.socketY) {
      c.solved = true;
      grantPuzzleReward(c.chest.x, c.chest.y, c.reward, 7, "⚡ 供电完成!", GOLD);
    }
    if (c.x !== oldX || c.y !== oldY) maze.refreshExitSigns();
  } else if (target.kind === "console") {
    startConsoleDemo(target.obj);
  } else if (target.kind === "pylon") {
    const { con, py } = target.obj;
    if (!con.revealed) con.revealed = true;
    py.pulse = 1.0;
    music.duckMelody(1.25);
    music.hit("pylon", py.id);
    spawnBurst(py.x + 0.5, py.y + 0.5, py.color, 10, true);

    if (con.seq[con.step] === py.id) {
      py.lit = true;
      con.step++;
      if (con.step >= 3) {
        con.solved = true;
        grantPuzzleReward(con.x, con.y, con.reward, 8, "SYNC!!", PINK);
      } else {
        spawnPopup(py.x + 0.5, py.y + 0.1, "SYNC " + con.step + "/3!", py.color, INK, true, 13);
      }
    } else {
      con.step = 0;
      con.pylons.forEach((p) => (p.lit = false));
      music.hit("miss");
      addShake(4);
      spawnPopup(py.x + 0.5, py.y + 0.1, "顺序错了!", ORANGE, CREAM, false, 13);
      say("顺序不对！对照指挥台上方显示的符号顺序");
    }
  } else if (target.kind === "rbox") {
    const startBeat = Math.ceil(music.beatPos() + 0.12);
    const targetBeat = startBeat + 3;
    rhythmGame = {
      box: target.obj,
      startBeat,
      targetBeat,
      elapsedBeats: -0.1,
      steppedProgress: 0
    };
    music.startRhythmCue(startBeat, 3);
    say("听着鼓点 1 - 2 - 3，第 4 拍按下！");
  } else if (target.kind === "exit") {
    spawnPopup(maze.exit.x + 0.5, maze.exit.y, "EVAC!!", CYAN, INK, true, 16);
    finish(true);
  }
}

function getCardinalInputDir() {
  let mx = 0, my = 0;
  if (keys.has("w") || keys.has("arrowup")) my -= 1;
  if (keys.has("s") || keys.has("arrowdown")) my += 1;
  if (keys.has("a") || keys.has("arrowleft")) mx -= 1;
  if (keys.has("d") || keys.has("arrowright")) mx += 1;
  if (joy.active) {
    mx += joy.vx;
    my += joy.vy;
  }
  if (Math.hypot(mx, my) <= 0.22) return null;
  if (Math.abs(mx) >= Math.abs(my)) return { dx: Math.sign(mx), dy: 0 };
  return { dx: 0, dy: Math.sign(my) };
}

function movePlayer(dx, dy) {
  const rad = 0.27;
  function collides(x, y) {
    const minX = Math.floor(x - rad), maxX = Math.floor(x + rad);
    const minY = Math.floor(y - rad), maxY = Math.floor(y + rad);
    for (let ty = minY; ty <= maxY; ty++) {
      for (let tx = minX; tx <= maxX; tx++) {
        if (!maze.isSolidAtTile(tx, ty)) continue;
        const nearX = Math.max(tx, Math.min(x, tx + 1));
        const nearY = Math.max(ty, Math.min(y, ty + 1));
        const d2 = (x - nearX) * (x - nearX) + (y - nearY) * (y - nearY);
        if (d2 < rad * rad) return true;
      }
    }
    return false;
  }

  if (dx !== 0) {
    if (!collides(player.x + dx, player.y)) {
      player.x += dx;
    } else {
      const fracY = player.y - Math.floor(player.y);
      if (fracY < 0.35 && !collides(player.x + dx, player.y + 0.08)) player.y += 0.05;
      else if (fracY > 0.65 && !collides(player.x + dx, player.y - 0.08)) player.y -= 0.05;
    }
  }
  if (dy !== 0) {
    if (!collides(player.x, player.y + dy)) {
      player.y += dy;
    } else {
      const fracX = player.x - Math.floor(player.x);
      if (fracX < 0.35 && !collides(player.x + 0.08, player.y + dy)) player.x += 0.05;
      else if (fracX > 0.65 && !collides(player.x - 0.08, player.y + dy)) player.x -= 0.05;
    }
  }
}

function button(x, y, w, h, title, fill, fn, sz = 15, sub = "") {
  box(x + 3, y + 4, w, h, INK, 10);
  box(x, y, w, h, fill, 10, INK, 2.6);
  g.fillStyle = "rgba(255,255,255,0.28)";
  g.fillRect(x + 8, y + 3, w - 16, 4);
  if (sub) {
    label(title, x + w * 0.5, y + h * 0.41, sz, INK, "center", 950);
    label(sub, x + w * 0.5, y + h * 0.74, 10.5, "#253454", "center", 800);
  } else {
    label(title, x + w * 0.5, y + h * 0.52, sz, INK, "center", 950);
  }
  buttons.push({ x, y, w, h, fn });
}

function exploredRatio() {
  let totalFloor = 0, seenFloor = 0;
  for (let i = 0; i < maze.cells.length; i++) {
    if (maze.cells[i] !== 0) {
      totalFloor++;
      if (maze.explored[i]) seenFloor++;
    }
  }
  return totalFloor ? Math.round((seenFloor / totalFloor) * 100) : 0;
}

function drawHeader(pulse, hype = { level: 0, energy: 0 }) {
  box(0, 0, W, 64, "#151d33");
  g.fillStyle = halftonePattern;
  g.fillRect(0, 0, W, 64);
  box(0, 61, W, 3, INK);

  g.save();
  g.translate(15, 22);
  g.transform(1, -0.04, -0.18, 1, 0, 0);
  g.textAlign = "left";
  g.textBaseline = "middle";
  g.lineJoin = "round";
  g.font = 'italic 900 17px "Arial Black","Impact","Trebuchet MS",system-ui,sans-serif';
  g.lineWidth = 4;
  g.strokeStyle = "#080c18";
  g.strokeText("Hi-Fi", 0, 0);
  g.fillStyle = PINK;
  g.fillText("Hi-Fi", 0, 0);
  const hiW = g.measureText("Hi-Fi").width;
  g.font = 'italic 900 13.5px "Arial Black","Impact","Trebuchet MS",system-ui,sans-serif';
  g.strokeText(" Dungeon", hiW + 1, 1);
  g.fillStyle = CREAM;
  g.fillText(" Dungeon", hiW + 1, 1);
  g.restore();
  label(mode === "finale" ? "⚡ " + puzzlesSolved + "/3   🛡 " + finaleShields : "谜题  " + puzzlesSolved + " / " + maze.totalPuzzles(), 16, 46, 12, GOLD, "left");
  const secs = Math.max(0, Math.ceil(mode === "home" || mode === "intro" ? RUN_TIME : left));
  const snPhase = mode === "finale" && maze?.sniper ? maze.sniper.phase : "";
  const hypeColor = mode === "finale"
    ? (snPhase === "lock" ? PINK : snPhase === "aim" ? GOLD : CYAN)
    : mode === "run" && stasisTimer > 0
      ? "#94a8ff"
      : hype.level >= 3 ? (pulse > 0.45 ? GOLD : PINK) : hype.level === 2 ? GOLD : hype.level === 1 ? "#58f5dc" : CYAN;
  const clockColor = (mode === "run" || mode === "finale") && secs <= 15 ? ORANGE : hypeColor;
  box(138, 8, 134, 47, INK, 10, clockColor, (hype.level >= 2 || snPhase === "lock") ? 2.4 : 2);
  dot(152, 31, 2.8 + pulse * (2 + hype.energy * 1.2), clockColor);
  label(Math.floor(secs / 60) + ":" + String(secs % 60).padStart(2, "0"), 209, 30, 27, CREAM);
  if (mode === "run") {
    const pipColors = [CYAN, GOLD, PINK];
    for (let i = 0; i < 3; i++) {
      const lit = hype.level > i;
      dot(195 + i * 10, 50, lit ? 2.2 + pulse * 0.8 : 1.8, lit ? pipColors[i] : "#2b3b5e");
    }
    button(294, 8, 50, 44, "?", CREAM, () => togglePanel("help"), 18);
    button(353, 8, 52, 44, muted ? "静音" : "有声", muted ? "#92a4bc" : CYAN, () => { muted = music.toggle(); }, 13);
  } else if (mode === "finale") {
    button(294, 8, 50, 44, "?", CREAM, () => toggleLiveOverlay("help"), 18);
    button(353, 8, 52, 44, muted ? "静音" : "有声", muted ? "#92a4bc" : CYAN, () => { muted = music.toggle(); }, 13);
  } else if (mode === "home") {
    button(312, 10, 94, 42, "🎬 片头", GOLD, startIntro, 13);
  }
}

function drawExplorationMap(x, y, size) {
  const unit = size / maze.W;
  box(x, y, size, size, "#11192a", 4);
  for (let ty = 0; ty < maze.H; ty++) {
    for (let tx = 0; tx < maze.W; tx++) {
      const i = maze.idx(tx, ty);
      if (!maze.explored[i]) continue;
      g.fillStyle = maze.cells[i] === 0 ? "#34435e" : maze.visible[i] ? "#eee1bf" : "#9dadae";
      const x0 = Math.round(tx * unit), y0 = Math.round(ty * unit);
      g.fillRect(x + x0, y + y0, Math.round((tx + 1) * unit) - x0, Math.round((ty + 1) * unit) - y0);
    }
  }
  if (maze.isFinale && maze.generators) {
    for (const gen of maze.generators) {
      if (maze.explored[maze.idx(gen.x, gen.y)]) {
        dot(x + (gen.x + 0.5) * unit, y + (gen.y + 0.5) * unit, Math.max(2.3, unit * 0.34), gen.stage >= 2 ? CYAN : gen.color, INK, 1);
      }
    }
    for (const h of maze.henchmen) {
      if (maze.visible[maze.idx(h.tx, h.ty)]) {
        dot(x + h.x * unit, y + h.y * unit, Math.max(2.2, unit * 0.32), h.stunBeats > 0 ? GOLD : PINK, INK, 1);
      }
    }
    if (maze.explored[maze.idx(9, 9)]) {
      const ex = x + 9.5 * unit, ey = y + 9.5 * unit;
      const r = Math.max(3.2, unit * 0.56);
      poly([[ex, ey - r], [ex + r, ey], [ex, ey + r], [ex - r, ey]], puzzlesSolved >= 3 ? GOLD : ORANGE, INK, 1);
    }
  } else {
    for (const ctr of maze.containers) {
      if (ctr.slots.some((s) => s.state !== "taken") && maze.explored[maze.idx(ctr.x, ctr.y)]) {
        dot(x + (ctr.x + 0.5) * unit, y + (ctr.y + 0.5) * unit, Math.max(1.8, unit * 0.28), GOLD, INK, 0.8);
      }
    }
    for (const it of maze.items) {
      if (!it.taken && maze.explored[maze.idx(it.x, it.y)]) {
        dot(x + (it.x + 0.5) * unit, y + (it.y + 0.5) * unit, Math.max(1.6, unit * 0.24), GOLD, INK, 0.8);
      }
    }
    if (maze.explored[maze.idx(maze.exit.x, maze.exit.y)]) {
      const ex = x + (maze.exit.x + 0.5) * unit, ey = y + (maze.exit.y + 0.5) * unit;
      const r = Math.max(3.1, unit * 0.6);
      poly([[ex, ey - r], [ex + r, ey], [ex, ey + r], [ex - r, ey]], CYAN, INK, 1);
    }
  }
  g.save();
  g.translate(x + player.x * unit, y + player.y * unit);
  g.rotate(Math.PI - player.yaw);
  const r = Math.max(4.2, unit * 0.58);
  poly([[0, -r], [r * 0.76, r], [0, r * 0.5], [-r * 0.76, r]], PINK, INK, 1.3);
  g.restore();
}

function spawnPackShards(x, y, c1, c2, count = 8, text = "", bg = PINK, color = CREAM) {
  for (let i = 0; i < count; i++) {
    const a = (i / count) * Math.PI * 2 + Math.random() * 0.4;
    const spd = 75 + Math.random() * 120;
    packEffects.push({
      kind: "shard",
      x,
      y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd - 28,
      r: 3.6 + Math.random() * 3.5,
      color: i % 2 ? c1 : c2,
      life: 0.45,
      maxLife: 0.45
    });
  }
  if (text) {
    packEffects.push({
      kind: "label",
      x,
      y: y - 8,
      text,
      bg,
      color,
      rx: Math.max(30, text.length * 9 + 12),
      ry: 17,
      size: 12,
      life: 0.65,
      maxLife: 0.65
    });
  }
}

function drawViewportHud(pulse = 0) {
  const view = getView();
  const mobile = isMobileHud();
  if (mode === "run" && !panel && pack.items.length) {
    const pills = [];
    for (const b of pack.items) {
      const spec = treasures[b.kind];
      if (!spec || !spec.trait) continue;
      if (spec.trait === "bomb") {
        const rem = 4 - ((b.beatAge || 0) % 4);
        const hot = rem === 1;
        pills.push({ text: "💣 " + rem + "拍", bg: hot ? ORANGE : "#1c2642", border: ORANGE, col: hot ? INK : CREAM, pulse: hot });
      } else if (spec.trait === "grow") {
        pills.push({ text: "💎 " + pack.itemValue(b) + "分", bg: "#1c2642", border: GOLD, col: GOLD, pulse: (b.flash || 0) > 0.2 });
      } else if (spec.trait === "boost") {
        pills.push({ text: "⚡ 加速", bg: "#1c2642", border: CYAN, col: CYAN, pulse: player.boostTimer > 0 });
      } else if (spec.trait === "hop") {
        pills.push({ text: "🐸 乱跳", bg: "#1c2642", border: "#5df29a", col: "#5df29a", pulse: (b.flash || 0) > 0.2 });
      } else if (spec.trait === "clock") {
        const rem = 8 - ((b.beatAge || 0) % 8);
        pills.push({ text: "⏱ " + rem + "拍+1s", bg: "#1c2642", border: GOLD, col: GOLD, pulse: (b.flash || 0) > 0.2 });
      }
      if (pills.length >= 3) break;
    }
    const pw = mobile ? 86 : 90;
    const step = mobile ? 90 : 96;
    pills.forEach((p, idx) => {
      const px = view.x + (mobile ? 8 : 10) + idx * step;
      const py = view.y + 10 - (p.pulse ? pulse * 2.2 : 0);
      box(px, py, pw, 24, p.bg, 7, p.border, p.pulse ? 2.4 : 1.8);
      label(p.text, px + pw * 0.5, py + 12.5, mobile ? 10.5 : 11, p.col);
    });
  }

  if (mode === "run" && !panel && stasisTimer > 0) {
    const sx = mobile ? 308 : view.x + view.w - 102;
    const sy = (mobile ? 196 : view.y + 10) - pulse * 2;
    box(sx, sy, 92, 24, "#242454", 7, "#94a8ff", 2.2);
    label("⏳ 凝滞 " + stasisTimer.toFixed(1) + "s", sx + 46, sy + 12.5, 10.5, "#e3ebff");
  }
  if (mode === "run" && !panel && bunnyTimer > 0) {
    const bx = mobile ? 308 : view.x + view.w - 102;
    const by = (mobile ? (stasisTimer > 0 ? 224 : 196) : view.y + (stasisTimer > 0 ? 38 : 10)) - pulse * 2;
    box(bx, by, 92, 24, "#4a1d42", 7, PINK, 2.2);
    label("🐰 兔跳 " + bunnyTimer.toFixed(1) + "s", bx + 46, by + 12.5, 10.5, CREAM);
  }

  const activeMsg = message && now() < messageUntil ? message : null;
  if (activeMsg) {
    const mw = mobile ? 296 : view.w - 28;
    const mx = mobile ? view.x + 8 : view.x + 14;
    const my = view.y + view.h - (mobile ? 46 : 42);
    box(mx, my, mw, 34, INK, 8, GOLD, 2.2);
    label(activeMsg, mx + mw * 0.5, my + 17, mobile ? 11 : 12, CREAM);
  } else if (nearestTarget && !rhythmGame && nearestTarget.kind !== "generator") {
    const tw = mobile ? 296 : view.w - 28;
    const tx = mobile ? view.x + 8 : view.x + 14;
    const ty = view.y + view.h - (mobile ? 54 : 50);
    box(tx, ty, tw, 44, "rgba(18,23,40,0.92)", 9, CYAN, 2.2);
    label(nearestTarget.title, tx + 12, ty + 15, 13, GOLD, "left");
    label(nearestTarget.hint, tx + 12, ty + 31, 10.5, CREAM, "left", 700);
  }
}

function drawMobileControls(pulse, hype = { level: 0, energy: 0 }) {
  // Top-right semi-transparent floating minimap
  const msize = !panel && liveOverlay === "map" ? 166 : 92;
  const mx = 401 - msize, my = 94;
  box(mx - 7, my - 22, msize + 14, msize + 28, "rgba(18, 25, 44, 0.78)", 10, INK, 2.2);
  label(msize > 92 ? "收起地图" : "探路图", mx - 1, my - 11, 11, CREAM, "left");
  label(exploredRatio() + "%", mx + msize + 1, my - 11, 10.5, CYAN, "right");
  drawExplorationMap(mx, my, msize);
  buttons.push({ x: mx - 7, y: my - 22, w: msize + 14, h: msize > 92 ? 22 : msize + 28, fn: () => toggleLiveOverlay("map") });

  // Right-side translucent floating Backpack (run) OR Finale Generator Status (finale)
  const bx = 318, by = 502, bw = 90, bh = 78;
  box(bx + 2, by + 3, bw, bh, "rgba(18, 23, 40, 0.42)", 20);
  if (mode === "finale") {
    const sn = maze.sniper;
    const lockCol = sn.phase === "lock" ? "rgba(255, 60, 131, 0.88)" : "rgba(28, 38, 66, 0.82)";
    box(bx, by, bw, bh, lockCol, 20, sn.phase === "lock" ? GOLD : CYAN, 2.6);
    label("⚡ " + puzzlesSolved + "/3", bx + bw * 0.5, by + 29, 17, sn.phase === "lock" ? CREAM : GOLD, "center", 950);
    label(sn.phase === "lock" ? "快躲!" : sn.phase === "aim" ? "瞄准" : "上弹", bx + bw * 0.5, by + 56, 10.5, CREAM, "center", 850);
  } else {
    box(bx, by, bw, bh, "rgba(255, 216, 61, 0.78)", 20, "rgba(18, 23, 40, 0.88)", 2.6);
    if (hype.level >= 2 && pulse > 0.08) {
      g.save();
      g.globalAlpha = 0.4 + pulse * 0.5;
      box(bx - 2, by - 2, bw + 4, bh + 4, "transparent", 22, hype.level >= 3 ? PINK : GOLD, 2.6 + pulse * 1.4);
      g.restore();
    }
    label("🎒 背包", bx + bw * 0.5, by + 29, 16, INK, "center", 950);
    label(pack.items.length + "件·" + pack.score + "分", bx + bw * 0.5, by + 56, 10.5, "#253454", "center", 850);
    buttons.push({ x: bx, y: by, w: bw, h: bh, fn: () => togglePanel("bag") });
  }

  // Right-side large translucent circular Interact button
  const hasAct = Boolean(rhythmGame || nearestTarget);
  const actLabel = rhythmGame ? "♪ 校准!" : nearestTarget ? nearestTarget.cta : "交互";
  const actFill = rhythmGame
    ? "rgba(255, 60, 131, 0.86)"
    : nearestTarget
      ? (pulse > 0.5 ? "rgba(255, 216, 61, 0.88)" : "rgba(255, 94, 58, 0.86)")
      : "rgba(38, 54, 92, 0.56)";
  const ix = 362, iy = 640 - (hasAct ? pulse * 3 : 0), ir = 46;
  dot(ix + 2, iy + 3, ir + 1, "rgba(18, 23, 40, 0.42)");
  dot(ix, iy, ir, actFill, hasAct ? INK : "rgba(255, 246, 219, 0.45)", 2.8);
  label(actLabel, ix, iy - 6, hasAct ? 22 : 19, hasAct ? INK : CREAM, "center", 950);
  label(rhythmGame ? "跟拍点击" : nearestTarget ? "点按交互" : "搜刮 · 解谜", ix, iy + 18, 10, hasAct ? "#253454" : "rgba(255, 246, 219, 0.72)", "center", 800);
  buttons.push({ x: ix - ir, y: iy - ir, w: ir * 2, h: ir * 2, fn: () => interact() });

  // Floating anywhere-drag joystick visual when active
  if (joy.active && joy.floating) {
    dot(joy.originX, joy.originY, 48, "rgba(24, 36, 64, 0.36)", "rgba(255, 246, 219, 0.48)", 2.2);
    dot(joy.knobX + 1, joy.knobY + 2, 22, "rgba(18, 23, 40, 0.36)");
    dot(joy.knobX, joy.knobY, 22, "rgba(43, 228, 199, 0.78)", INK, 2.4);
    dot(joy.knobX - 4, joy.knobY - 4, 5.5, "rgba(255, 255, 255, 0.48)");
  } else if (!(message && now() < messageUntil) && !(nearestTarget && !rhythmGame)) {
    label("按住任意处拖动移动", 16, 718, 10.5, "rgba(255, 246, 219, 0.55)", "left", 700, "rgba(18, 23, 40, 0.72)", 2.5);
  }
}

function drawControls(pulse, hype = { level: 0, energy: 0 }) {
  if (isMobileHud()) {
    drawMobileControls(pulse, hype);
    return;
  }
  box(0, 524, W, H - 524, "#1a243d");
  g.fillStyle = halftonePattern;
  g.fillRect(0, 524, W, H - 524);
  box(0, 524, W, 4, INK);

  // LEFT: Virtual Comic Joystick
  const jx = JOY_CENTER.x, jy = JOY_CENTER.y, jr = JOY_CENTER.r;
  dot(jx + 3, jy + 4, jr + 4, INK);
  dot(jx, jy, jr + 2, "#243459", INK, 3);
  dot(jx, jy, jr - 10, "#192540", "#344c7a", 2);
  label("▲", jx, jy - jr + 13, 10, "#6482b3");
  label("▼", jx, jy + jr - 13, 10, "#6482b3");
  label("◀", jx - jr + 13, jy, 10, "#6482b3");
  label("▶", jx + jr - 13, jy, 10, "#6482b3");

  dot(joy.knobX + 2, joy.knobY + 3, 25, INK);
  dot(joy.knobX, joy.knobY, 24, joy.active ? CYAN : ORANGE, INK, 2.8);
  dot(joy.knobX - 5, joy.knobY - 5, 6, "rgba(255,255,255,0.45)");
  label(inputMode === "pc" ? "WASD / 摇杆" : "滑动摇杆移动", jx, 712, 11, "#9cb3d6", "center", 800);

  const { x, y, size } = MAP_HUD;
  box(x - 6, y - 27, size + 12, size + 57, "#283853", 9, INK, 2.6);
  label("探路图", x, y - 13, 13, CREAM, "left");
  label(exploredRatio() + "%", x + size, y - 13, 12, CYAN, "right");
  drawExplorationMap(x, y, size);
  label("▲ 你", x + 4, y + size + 14, 10.5, PINK, "left");
  label(mode === "finale" ? "◆ Boss" : "◆ 梯", x + 44, y + size + 14, 10.5, CYAN, "left");
  label(mode === "finale" ? "● 机" : "● 宝", x + 95, y + size + 14, 10.5, GOLD, "left");
  buttons.push({ x, y, w: size, h: size, fn: () => toggleLiveOverlay("map") });
  if (mode === "finale") {
    const sn = maze.sniper;
    const isLock = sn.phase === "lock";
    const statusCol = isLock ? PINK : sn.phase === "aim" ? GOLD : CYAN;
    box(293, 541, 112, 57, "#202c4d", 10, statusCol, 2.4);
    label("电机 " + puzzlesSolved + "/3", 349, 560, 15, GOLD);
    label(isLock ? "快躲!" : sn.phase === "aim" ? "瞄准" : "上弹", 349, 582, 10.5, isLock ? PINK : CREAM);
  } else {
    button(293, 541, 112, 57, "背包", GOLD, () => togglePanel("bag"), 17, pack.items.length + " 件 · " + pack.score + " 分");
    if (inputMode === "pc") {
      box(373, 535, 34, 19, INK, 5);
      box(371, 533, 34, 17, "#243459", 5, CREAM, 1.6);
      label("Tab", 388, 542, 9.5, GOLD, "center", 900);
    }
    if (hype.level >= 2 && pulse > 0.08) {
      g.save();
      g.globalAlpha = 0.35 + pulse * 0.55;
      box(291, 539, 116, 61, "transparent", 12, hype.level >= 3 ? PINK : GOLD, 2.6 + pulse * 1.4);
      g.restore();
    }
  }

  const hasAct = Boolean(rhythmGame || nearestTarget);
  const actLabel = rhythmGame ? "♪ 校准!" : nearestTarget ? nearestTarget.cta : "交互";
  const actFill = rhythmGame ? PINK : nearestTarget ? (pulse > 0.5 ? GOLD : ORANGE) : "#5a749e";
  const bounceY = hasAct ? -pulse * 3.5 : 0;
  button(
    293,
    614 + bounceY,
    112,
    102,
    actLabel,
    actFill,
    () => interact(),
    hasAct ? 25 : 21,
    inputMode === "pc" ? "[E] / 点击交互" : "拾取 · 解谜机关"
  );
}

function drawJuicyWord(text, baseX, baseY, size, topCol, botCol, t, pulse, tilt = -0.055, phase = 0) {
  const font = 'italic 900 ' + size + 'px "Arial Black","Impact","Trebuchet MS","PingFang SC","Microsoft YaHei",sans-serif';
  g.save();
  g.font = font;
  g.textAlign = "left";
  g.textBaseline = "middle";
  g.lineJoin = "round";

  let cursor = baseX;
  const sqX = 1 + pulse * 0.045;
  const sqY = 1 - pulse * 0.03;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const cw = g.measureText(ch).width;
    const cx = cursor + cw * 0.5;
    const bob = Math.sin(t * 5.4 + i * 0.85 + phase) * (1.8 + pulse * 2.4);
    const charTilt = tilt + (i % 2 ? 0.032 : -0.032) + Math.cos(t * 3.6 + i + phase) * 0.015;
    const cy = baseY + (cursor - baseX) * Math.sin(tilt) * 0.45 + bob;

    g.save();
    g.translate(cx, cy);
    g.rotate(charTilt);
    g.transform(1, 0, -0.22, 1, 0, 0);
    g.scale(sqX, sqY);

    // Chunky 3D comic ink extrusion
    g.fillStyle = INK;
    g.fillText(ch, -cw * 0.5 + 3.5, 4.5);
    g.fillText(ch, -cw * 0.5 + 2, 2.5);

    // Bold outer ink contour
    g.lineWidth = Math.max(5.5, size * 0.19);
    g.strokeStyle = INK;
    g.strokeText(ch, -cw * 0.5, 0);

    // Glossy comic gradient fill
    const grad = g.createLinearGradient(0, -size * 0.52, 0, size * 0.5);
    grad.addColorStop(0, topCol);
    grad.addColorStop(0.55, botCol);
    grad.addColorStop(1, botCol);
    g.fillStyle = grad;
    g.fillText(ch, -cw * 0.5, 0);

    // Crisp upper highlight glint
    g.fillStyle = "rgba(255,255,255,0.42)";
    g.beginPath();
    g.ellipse(-cw * 0.12, -size * 0.24, Math.max(2, cw * 0.18), Math.max(1.4, size * 0.065), -0.3, 0, Math.PI * 2);
    g.fill();

    g.restore();
    cursor += cw * 0.94;
  }
  g.restore();
  return cursor;
}

function drawHome(t, pulse = 0, reveal = 1, interactive = true) {
  const view = getView();
  const r = Math.max(0, Math.min(1, reveal));
  box(view.x, view.y, view.w, view.h, `rgba(12, 17, 32, ${(0.14 * r).toFixed(3)})`, 12);
  if (r <= 0.02) return;
  const savedBtnCount = buttons.length;

  g.save();
  g.globalAlpha = Math.min(1, r * 1.15);
  const cardScale = 0.86 + 0.14 * r;
  g.translate(206, 390 + (1 - r) * 18);
  g.scale(cardScale, cardScale);
  g.translate(-206, -390);

  box(26, 286, 368, 220, INK, 16);
  box(22, 280, 368, 220, CREAM, 16, INK, 3.2);

  // Subtle comic burst accent behind the title
  g.save();
  g.globalAlpha *= 0.22 + pulse * 0.14;
  comicBurst(146, 344, 108, 44, 12, CYAN, "transparent", 0);
  g.restore();

  // Juicy stylized slanted title: Hi-Fi Dungeon
  const hiEnd = drawJuicyWord("Hi-Fi", 40, 322, 43, "#ff7eb3", PINK, t, pulse, -0.065, 0);
  drawJuicyWord("Dungeon", 52, 368, 35, "#fff39c", GOLD, t, pulse, -0.04, 1.4);

  // Dancing beat stars & musical note around the logo
  star(hiEnd + 16, 310 - pulse * 3, 7 + pulse * 2, GOLD, INK, 1.6);
  label("♪", hiEnd + 28, 326 + Math.sin(t * 6) * 2.5, 16, CYAN, "center", 950, INK, 2.5);
  star(40, 365, 5.5 + pulse * 1.4, CYAN, INK, 1.4);

  g.save();
  g.translate(42, 403);
  g.transform(1, 0, -0.14, 1, 0, 0);
  label("1 分钟快节奏解密搜宝", 0, 0, 14.5, "#23576b", "left", 900);
  g.restore();

  toy(2, 328, 336 + Math.sin(t * 3.2) * 4.5, -0.45, 0.90);
  toy(6, 340, 396, t * 0.7, 0.70);

  box(38, 422, 336, 3, INK);
  label("破解谜题赢加时，搜刮玩具并在 1 分钟内撤离！", 206, 446, 13, INK);
  const curBag = PACK_SHAPES.find((s) => s.id === equippedPack) || PACK_SHAPES[0];
  label("当前背包：" + curBag.name + " · " + curBag.capTag, 206, 472, 11.5, "#3a5678", "center", 800);
  g.restore();

  g.save();
  g.globalAlpha = Math.min(1, r * 1.15);
  g.translate(0, (1 - r) * 220);
  box(0, 524, W, H - 524, "#1a243d");
  g.fillStyle = halftonePattern;
  g.fillRect(0, 524, W, H - 524);
  box(0, 524, W, 4, INK);

  const discovered = Object.keys(codex).filter((k) => codex[k]?.count > 0).length;
  button(24, 536, 372, 56, "进入地牢  ▶", ORANGE, begin, 23);
  button(24, 602, 178, 46, "背包工坊", GOLD, () => { panel = "shop"; }, 15, "积分 " + bankPoints);
  button(218, 602, 178, 46, "宝物图鉴", CYAN, () => { panel = "codex"; }, 15, discovered + "/" + treasures.length + " 种");
  button(24, 656, 178, 38, muted ? "音乐 · 关" : "音乐 · 开", "#98e8dc", () => { muted = music.toggle(); }, 13.5);
  button(218, 656, 178, 38, "玩法与操作", "#ffe588", () => { panel = "help"; }, 13.5);
  label("最高带出：" + best + " 分  ·  可用积分：" + bankPoints, W * 0.5, 718, 13, CREAM, "center", 900);
  g.restore();
  if (!interactive) buttons.length = savedBtnCount;
}

function drawMiniPackShape(shape, x, y, w, h) {
  box(x, y, w, h, "#131b30", 8, INK, 2);
  const c = shape.cavity;
  const cw = c.maxX - c.minX, ch = c.maxY - c.minY;
  const pad = 8;
  const sc = Math.min((w - pad * 2) / cw, (h - pad * 2) / ch);
  const ox = x + (w - cw * sc) * 0.5 - c.minX * sc;
  const oy = y + (h - ch * sc) * 0.5 - c.minY * sc;
  g.save();
  g.lineJoin = "round";
  g.beginPath();
  if (shape.circle) {
    g.arc(ox + shape.circle.cx * sc, oy + shape.circle.cy * sc, shape.circle.r * sc, 0, Math.PI * 2);
  } else {
    shape.poly.forEach(([px, py], i) => (i ? g.lineTo(ox + px * sc, oy + py * sc) : g.moveTo(ox + px * sc, oy + py * sc)));
    g.closePath();
  }
  g.fillStyle = "#1a2944";
  g.fill();
  g.strokeStyle = INK;
  g.lineWidth = 6.2;
  g.stroke();
  g.strokeStyle = shape.accent;
  g.lineWidth = 3.6;
  g.stroke();
  g.restore();
}

function traceShapePath(shape) {
  g.beginPath();
  if (shape.circle) {
    g.arc(shape.circle.cx, shape.circle.cy, shape.circle.r, 0, Math.PI * 2);
  } else {
    shape.poly.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
    g.closePath();
  }
}

function drawBackpackTray(cx, cy, scale) {
  g.save();
  g.translate(cx, cy);
  g.scale(scale, scale);
  g.translate(-210, -365);

  // Overhead Comic Trash Can Zone (y: 158..218, generous clearance above shaking box!)
  const trashHot = pack.hoverTrash;
  box(PACK_TRASH.x, PACK_TRASH.y, PACK_TRASH.w, PACK_TRASH.h, trashHot ? "#ff3c83" : "#1c2642", 12, trashHot ? GOLD : "#4e6799", trashHot ? 3.2 : 2.2);
  g.save();
  g.setLineDash([7, 6]);
  g.strokeStyle = trashHot ? CREAM : "rgba(255, 246, 219, 0.25)";
  g.lineWidth = 2;
  g.strokeRect(84, 164, 252, 48);
  g.restore();

  // Mini comic trash bin icon on left of bin zone
  g.save();
  g.translate(114, 189);
  box(-12, -8, 24, 22, trashHot ? CREAM : "#6882b0", 4, INK, 2.2);
  for (const lx of [-5, 0, 5]) box(lx - 1.2, -3, 2.4, 12, INK, 1);
  g.save();
  g.translate(0, -10);
  if (trashHot) g.rotate(-0.42);
  box(-15, -4, 30, 6, trashHot ? GOLD : "#8ca6d4", 3, INK, 2);
  box(-5, -8, 10, 4, trashHot ? GOLD : "#8ca6d4", 2, INK, 1.8);
  g.restore();
  g.restore();

  label(trashHot ? "松手销毁!" : "▲ 拖到此处销毁", trashHot ? 266 : 232, 188, trashHot ? 17 : 15, trashHot ? CREAM : "#b4c8eb");

  // Sealed Dynamic Polygon/Circle Physics Backpack Shell (moves & tilts cleanly around shellOrigin!)
  const sx = pack.shellOrigin ? pack.shellOrigin.x : 210;
  const sy = pack.shellOrigin ? pack.shellOrigin.y : 365;
  g.save();
  g.translate(sx + (pack.shakeX || 0), sy + (pack.shakeY || 0));
  g.rotate(pack.rotation);
  g.translate(-sx, -sy);
  g.lineJoin = "round";

  traceShapePath(pack.shape);
  g.strokeStyle = INK;
  g.lineWidth = 28;
  g.stroke();

  traceShapePath(pack.shape);
  g.strokeStyle = pack.shape.accent;
  g.lineWidth = 21;
  g.stroke();

  traceShapePath(pack.shape);
  g.fillStyle = "#1a2944";
  g.fill();
  g.save();
  g.clip();
  g.fillStyle = halftonePattern;
  g.fillRect(0, 0, W, H);
  g.restore();

  traceShapePath(pack.shape);
  g.strokeStyle = INK;
  g.lineWidth = 3.2;
  g.stroke();
  g.restore();

  pack.items.forEach((b) => {
    if (trashHot && b === pack.selected) return; // drawn lifted above over trash can
    const spec = treasures[b.kind];
    const fx = {
      flash: b.flash || 0,
      ratio: spec.maxValue ? (pack.itemValue(b) - spec.value) / Math.max(1, spec.maxValue - spec.value) : 0
    };
    toy(b.kind, b.position.x, b.position.y, b.angle, 1, fx);
    if (b === pack.selected && pack.target) {
      dot(b.position.x, b.position.y, 28, "transparent", CYAN, 2.4);
    }
    if (spec.trait === "grow") {
      box(b.position.x - 19, b.position.y + 8, 38, 16, INK, 5, GOLD, 1.4);
      label(pack.itemValue(b) + "分", b.position.x, b.position.y + 16, 9.5, GOLD);
    }
    if (b === pack.selected) star(b.position.x, b.position.y - 4, 6, "#ffffff", INK, 1.5);
  });
  if (!pack.items.length) {
    const narrow = pack.shape.cavity.maxX - pack.shape.cavity.minX < 170;
    label(narrow ? "空袋 · 快去摸金" : "空玩具箱 · 快去摸金", 210, 365, narrow ? 12 : 16, "#8ca6c9");
  }

  // Lifted ghost preview + tether when dragging an item up into the Trash Can!
  if (trashHot && pack.selected && pack.dragPos) {
    const tx = Math.max(146, Math.min(200, pack.dragPos.x));
    const ty = Math.max(174, Math.min(204, pack.dragPos.y));
    g.save();
    g.setLineDash([5, 5]);
    g.strokeStyle = GOLD;
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(pack.selected.position.x, pack.selected.position.y);
    g.lineTo(tx, ty);
    g.stroke();
    g.restore();
    toy(pack.selected.kind, tx, ty, -0.15, 0.82);
  }

  for (const ef of packEffects) {
    const k = ef.life / ef.maxLife;
    g.save();
    g.globalAlpha = Math.min(1, k * 2);
    if (ef.kind === "shard") {
      star(ef.x, ef.y, ef.r * k, ef.color, INK, 1.4);
    } else {
      comicBurst(ef.x, ef.y, ef.rx || 44, ef.ry || 20, 8, ef.bg || PINK, INK, 2.2);
      label(ef.text, ef.x, ef.y + 1, ef.size || 13, ef.color || CREAM);
    }
    g.restore();
  }
  g.restore();
}

const GOLD_SIGNAL_BEAT = Math.max(...treasures.filter((spec) => spec.rarity < 3).map((spec) => spec.searchBeats));

function drawOverlay() {
  buttons = [];
  if (panel === "loot" && activeContainer) {
    const pulse = mode === "run" ? music.pulse() : 0.4;
    const bp = music.beatPos();
    const hype = mode === "run" ? music.getHype() : { level: 0, energy: 0 };
    box(10, 78, 408, 652, INK, 16);
    box(6, 74, 408, 652, CREAM, 16, INK, 3.2);
    if (goldFlash > 0) {
      box(2, 70, 416, 660, "transparent", 18, "rgba(255, 216, 61, " + (goldFlash * 0.78).toFixed(3) + ")", 5 + pulse * 3);
    }

    // Top bar: Left backpack score, Right container name
    box(16, 86, 160, 34, GOLD, 8, INK, 2.2);
    label("🎒 背包 · " + pack.score + "分", 96, 103, 13.5, INK);
    label(activeContainer.name, 400, 103, 18, INK, "right", 950);

    // LEFT COLUMN: Live Interactive Physics Backpack + Overhead Trash Can
    box(12, 130, 190, 510, "#f4e8c4", 12, INK, 2.2);
    label("左侧：随身玩具箱", 107, 148, 12.5, "#3a546e");
    drawBackpackTray(107, 332, 0.50);

    const chosen = pack.selected ? treasures[pack.selected.kind] : null;
    const chosenVal = pack.selected ? pack.itemValue(pack.selected) : 0;
    const chosenText = chosen
      ? chosen.name + " · " + chosenVal + "分" + (chosen.traitDesc ? " (" + chosen.traitDesc + ")" : "")
      : "点玩具可拖到上方销毁";
    label(chosenText, 107, 444, chosen && chosen.traitDesc ? 9.8 : 11, INK);
    button(20, 466, 174, 58, "晃动整理", GOLD, () => pack.shake(), 16);

    // Live beat-sync search status indicator under left column
    const curSearching = activeContainer.slots.find((s) => s.state === "searching");
    if (curSearching) {
      const elapsedB = (curSearching.progress || 0) * curSearching.durationBeats;
      const isHotGold = elapsedB >= GOLD_SIGNAL_BEAT;
      const toneHint = isHotGold && goldStreak >= 1
        ? "★ 连金共鸣!! ×" + (goldStreak + 1)
        : isHotGold
          ? "⚡ 传说金色信号!!"
          : searchChain >= 2
            ? "♪ 连续摸金 ×" + searchChain + " · 升温"
            : elapsedB >= 2.0
              ? "♪ 稀有波动..."
              : "♪ 摸索信号中";
      const subHint = goldStreak >= 1
        ? "连金热度 ×" + goldStreak + " · 越搜越燃"
        : searchChain >= 1
          ? "连搜 ×" + searchChain + " · 旋律层层叠加"
          : "转得越久越珍贵";
      box(20, 538, 174, 88, "#1c2642", 10, isHotGold ? GOLD : (searchChain >= 2 ? PINK : CYAN), isHotGold ? 2.4 + pulse * 1.2 : 2);
      label(toneHint, 107, 568, 11.5, isHotGold ? GOLD : CREAM);
      label(subHint, 107, 598, 10, goldStreak >= 1 ? "#ffe07d" : "#9ab3d6");
    } else {
      box(20, 538, 174, 88, "#243559", 10, goldStreak >= 1 ? GOLD : INK, 2);
      label(goldStreak >= 1 ? "★ 金色共鸣 ×" + goldStreak : "搜索完毕", 107, 568, 12.5, goldStreak >= 1 ? GOLD : CYAN);
      label("点右侧大卡片装包", 107, 598, 10.5, CREAM);
    }

    // RIGHT COLUMN: Big Touch-Friendly Container Slots
    box(208, 130, 198, 510, "#1a243d", 12, hype.level >= 3 && pulse > 0.3 ? GOLD : INK, 2.4);
    label("右侧：" + activeContainer.name, 307, 148, 12.5, CREAM);

    activeContainer.slots.forEach((slot, idx) => {
      const sx = 216, sy = 166 + idx * 154, sw = 182, sh = 142;
      const spec = treasures[slot.item];

      if (slot.state === "hidden") {
        box(sx, sy, sw, sh, "#222e4f", 12, "#415685", 2);
        g.save();
        g.setLineDash([5, 5]);
        g.strokeStyle = "rgba(255, 246, 219, 0.24)";
        g.lineWidth = 2;
        g.strokeRect(sx + 12, sy + 20, 58, 58);
        g.restore();
        box(sx + 18, sy + 26, 46, 46, "rgba(18, 23, 40, 0.55)", 8);
        label("?", sx + 41, sy + 50, 24, "#6c84b3");
        label("未知物品", sx + 124, sy + 44, 13, "#8aa2cf");
        label("排队搜索中...", sx + 124, sy + 70, 10.5, "#5e75a1");
      } else if (slot.state === "searching") {
        const prog = slot.progress || 0;
        const elapsedB = prog * slot.durationBeats;
        const hotSearch = elapsedB >= GOLD_SIGNAL_BEAT;
        const ringColor = hotSearch ? GOLD : elapsedB >= 2.0 ? "#d373ff" : CYAN;
        box(sx, sy, sw, sh, "#253459", 12, ringColor, hotSearch ? 2.6 + pulse * 0.9 : 2.6);

        box(sx + 14, sy + 30, 66, 66, "rgba(14, 19, 36, 0.72)", 12, hotSearch ? GOLD : "#3b5080", 1.8);
        const rcx = sx + 47, rcy = sy + 63;

        if (hotSearch) {
          g.save();
          g.globalAlpha = 0.35 + pulse * 0.5;
          dot(rcx, rcy, 30 + pulse * 5, "transparent", GOLD, 2.2);
          for (let k = 0; k < 4; k++) {
            const sa = bp * Math.PI * 0.75 + (k * Math.PI) * 0.5;
            star(rcx + Math.cos(sa) * (32 + pulse * 3), rcy + Math.sin(sa) * (32 + pulse * 3), 3.4 + pulse * 1.4, GOLD, INK, 1);
          }
          g.restore();
        }

        g.save();
        g.translate(rcx, rcy);
        g.rotate(bp * Math.PI * 1.25 + pulse * 0.35);
        g.setLineDash([7, 5]);
        g.strokeStyle = "rgba(255, 246, 219, 0.45)";
        g.lineWidth = 2.4;
        g.beginPath();
        g.arc(0, 0, 22, 0, Math.PI * 2);
        g.stroke();
        g.setLineDash([]);
        poly([[0, -7], [7, 0], [0, 7], [-7, 0]], ringColor, INK, 1.5);
        g.restore();

        g.save();
        g.lineCap = "round";
        g.strokeStyle = INK;
        g.lineWidth = 7;
        g.beginPath();
        g.arc(rcx, rcy, 27, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * prog);
        g.stroke();
        g.strokeStyle = ringColor;
        g.lineWidth = 4;
        g.stroke();
        g.restore();

        label("搜索中...", sx + 128, sy + 46, 13.5, CREAM);
        label(Math.round(prog * 100) + "%", sx + 128, sy + 74, 16, ringColor);
      } else if (slot.state === "revealed") {
        const popScale = slot.revealPop > 0 ? 1 + Math.sin(slot.revealPop * Math.PI) * 0.08 : 1;
        const cx = sx + sw * 0.5, cy = sy + sh * 0.5;
        g.save();
        g.translate(cx, cy);
        g.scale(popScale, popScale);
        g.translate(-cx, -cy);
        if (spec.rarity === 3) {
          box(sx, sy, sw, sh, "#3b2d14", 12, GOLD, 2.8 + pulse * 1.4);
          box(sx + 3, sy + 3, sw - 6, sh - 6, "transparent", 10, CREAM, 1.2);
          star(sx + sw - 13, sy + 16, 4.4 + pulse * 1.8, GOLD, INK, 1.2);
          star(sx + 14, sy + sh - 14, 3.8 + pulse * 1.5, CREAM, INK, 1.1);
        } else {
          box(sx, sy, sw, sh, "#2a3b61", 12, spec.rarityColor, 2.8);
        }
        box(sx + 10, sy + 10, 44, 20, spec.rarityColor, 5, INK, 1.5);
        label(spec.rarityLabel, sx + 32, sy + 20, 10, INK);

        toy(slot.item, sx + 42, sy + 72, 0, 0.58);
        if (spec.traitDesc) {
          label(spec.name, sx + 124, sy + 24, 13, CREAM);
          const valLabel = spec.maxValue ? spec.value + "→" + spec.maxValue + " 分" : "+" + spec.value + " 分";
          label(valLabel, sx + 124, sy + 46, 13.5, GOLD);
          label(spec.traitDesc, sx + 124, sy + 67, 10, spec.rarity >= 2 ? GOLD : CYAN);
          box(sx + 74, sy + 92, 98, 34, spec.rarity === 3 ? GOLD : CYAN, 8, INK, 2);
          label("点按装包", sx + 123, sy + 109, 12, INK);
        } else {
          label(spec.name, sx + 124, sy + 30, 14, CREAM);
          label("+" + spec.value + " 分", sx + 124, sy + 58, 15, GOLD);
          box(sx + 74, sy + 92, 98, 34, spec.rarity === 3 ? GOLD : CYAN, 8, INK, 2);
          label("点按装包", sx + 123, sy + 109, 12, INK);
        }
        g.restore();
        buttons.push({ x: sx, y: sy, w: sw, h: sh, fn: () => takeContainerSlot(slot) });
      } else {
        box(sx, sy, sw, sh, "#161f33", 12, "#2f4169", 1.8);
        label("已装入背包 ✓", sx + sw * 0.5, sy + sh * 0.5, 13, "#728bb8");
      }
    });

    for (const vf of lootVfx) {
      const k = Math.max(0, vf.life / vf.maxLife);
      g.save();
      g.globalAlpha = Math.min(1, k * 2.2);
      if (vf.kind === "ring") {
        const rr = 14 + (1 - k) * vf.maxR;
        dot(vf.x, vf.y, rr, "transparent", vf.color, 3.6 * k + 1);
      } else if (vf.kind === "star") {
        star(vf.x, vf.y, vf.r * k, vf.color, INK, 1.3);
      } else if (vf.kind === "banner") {
        const sc = k > 0.78 ? 1 + (1 - k) * 1.4 : 1;
        g.translate(vf.x, vf.y);
        g.scale(sc, sc);
        comicBurst(0, 0, 62, 22, 9, vf.bg, INK, 2.4);
        label(vf.text, 0, 1, 13, vf.color);
      }
      g.restore();
    }

    // Large Bottom Action Bar
    const hasRevealed = activeContainer.slots.some((s) => s.state === "revealed");
    const takeLabel = hasRevealed ? (inputMode === "pc" ? "全部拿走 [E]" : "全部拿走") : "等待搜出...";
    const closeLabel = inputMode === "pc" ? "合上 [Esc]" : "合上";
    button(14, 652, 242, 62, takeLabel, hasRevealed ? GOLD : "#8d9bb3", () => takeAllRevealed(activeContainer), 17);
    button(266, 652, 140, 62, closeLabel, CYAN, closeLootPanel, 17);
    return;
  }

  if (panel === "bag") {
    box(16, 80, 396, 648, INK, 16);
    box(12, 76, 396, 648, CREAM, 16, INK, 3.2);
    label(pack.shape.name, 28, 112, 24, INK, "left");
    box(282, 96, 110, 34, GOLD, 8, INK, 2.2);
    label(pack.score + " 分", 337, 113, 16, INK);
    label("直接按住玩具拖入上方垃圾桶销毁", 210, 152, 12.5, "#3a546e");

    drawBackpackTray(210, 414, 0.96);

    const chosen = pack.selected ? treasures[pack.selected.kind] : null;
    const chosenVal = pack.selected ? pack.itemValue(pack.selected) : 0;
    label(
      chosen
        ? chosen.name + " · " + chosenVal + " 分" + (chosen.traitDesc ? " · " + chosen.traitDesc : " (选中)")
        : "点「晃动整理」或拖到上方垃圾桶销毁",
      210,
      598,
      12.5,
      INK
    );
    button(28, 634, 174, 62, "晃动整理", GOLD, () => pack.shake(), 17);
    button(218, 634, 174, 62, inputMode === "pc" ? "合上 [Tab]" : "合上", CYAN, () => togglePanel("bag"), 17);
    return;
  }

  if (panel === "shop") {
    box(22, 82, 382, 586, INK, 16);
    box(16, 76, 382, 586, CREAM, 16, INK, 3.2);
    label("背包工坊", 34, 102, 22, INK, "left");
    box(262, 87, 120, 28, GOLD, 8, INK, 2.2);
    label("积分 " + bankPoints, 322, 101, 13, INK);

    PACK_SHAPES.forEach((sh, i) => {
      const cy = 124 + i * 66;
      const owned = ownedPacks.includes(sh.id);
      const active = equippedPack === sh.id;
      const canBuy = bankPoints >= sh.cost;
      box(28, cy, 358, 60, active ? "#fff6d1" : "#f4e8c4", 10, active ? ORANGE : INK, active ? 2.6 : 2);
      drawMiniPackShape(sh, 35, cy + 6, 52, 48);
      label(sh.name, 96, cy + 18, 13.5, INK, "left");
      label(sh.capTag, 190, cy + 18, 10.5, "#2b5b6b", "left");
      label(sh.desc, 96, cy + 40, 9.8, "#3a546e", "left", 750);

      const bText = active ? "使用中" : owned ? "装备" : sh.cost + "分";
      const bFill = active ? CYAN : owned ? GOLD : canBuy ? ORANGE : "#9aa8bf";
      button(296, cy + 10, 82, 40, bText, bFill, () => {
        if (active) return;
        if (owned) {
          equippedPack = sh.id;
          pack = new ToyPack(equippedPack);
          saveMeta();
          music.hit("switch");
          return;
        }
        if (bankPoints >= sh.cost) {
          bankPoints -= sh.cost;
          ownedPacks.push(sh.id);
          equippedPack = sh.id;
          pack = new ToyPack(equippedPack);
          saveMeta();
          music.hit("vault");
        } else {
          music.hit("miss");
        }
      }, 12.5);
    });

    // 6th Finale Unlock Card (Requires all 5 packs + 3000 pts)
    const fy = 458;
    const allBagsOwned = PACK_SHAPES.every((sh) => ownedPacks.includes(sh.id));
    const canUnlockFinale = allBagsOwned && bankPoints >= 3000;
    box(28, fy, 358, 92, finaleUnlocked ? "#24193d" : "#1c2642", 12, finaleUnlocked ? GOLD : PINK, 2.8);
    box(36, fy + 10, 56, 72, "#131b30", 8, finaleUnlocked ? GOLD : CYAN, 1.8);
    label("🤖", 64, fy + 38, 26, GOLD);
    label("终极", 64, fy + 66, 9.5, CYAN);
    label("🔥 终极结局 · 复仇废铁王", 100, fy + 22, 13.5, GOLD, "left");
    label(
      finaleUnlocked
        ? (finaleBestTime > 0 ? "已解锁 · 最快通关：" + finaleBestTime.toFixed(2) + " 秒" : "已解锁 · 60s 潜行修机反杀老大！")
        : "需先解锁全部 " + ownedPacks.length + "/5 背包 + 3000 分",
      100,
      fy + 46,
      10.2,
      finaleUnlocked ? CYAN : CREAM,
      "left",
      800
    );
    label("无搜索 · 修机开捷径 · 躲狙破门暴揍老大", 100, fy + 68, 9.6, "#a6bddb", "left", 750);

    const fBtnTxt = finaleUnlocked ? "挑战结局" : !allBagsOwned ? "背包 " + ownedPacks.length + "/5" : "3000解锁";
    const fBtnCol = finaleUnlocked ? ORANGE : canUnlockFinale ? GOLD : "#7382a3";
    button(288, fy + 22, 90, 48, fBtnTxt, fBtnCol, () => {
      if (finaleUnlocked) {
        beginFinale();
        return;
      }
      if (!allBagsOwned || bankPoints < 3000) {
        music.hit("miss");
        return;
      }
      bankPoints -= 3000;
      finaleUnlocked = true;
      saveMeta();
      music.hit("vault");
    }, 12);

    button(76, 594, 262, 52, "合上", CYAN, () => { panel = ""; }, 16);
    return;
  }

  box(22, 116, 382, 514, INK, 16);
  box(16, 110, 382, 514, CREAM, 16, INK, 3.2);

  if (panel === "codex") {
    const discovered = Object.keys(codex).filter((k) => codex[k]?.count > 0).length;
    label("宝物图鉴", 34, 138, 22, INK, "left");
    box(262, 122, 120, 30, CYAN, 8, INK, 2.2);
    label("收集 " + discovered + "/" + treasures.length, 322, 137, 13, INK);

    CODEX_ORDER.forEach((id, slotIdx) => {
      const spec = treasures[id];
      const col = slotIdx % 4;
      const row = Math.floor(slotIdx / 4);
      const cx = 28 + col * 91;
      const cy = 164 + row * 64;
      const entry = codex[String(id)];
      const seen = Boolean(entry && entry.count > 0);
      const sel = codexSelected === id;
      box(cx, cy, 84, 58, seen ? "#222e4f" : "#182038", 8, sel ? GOLD : (seen ? spec.rarityColor : "#3a4a70"), sel ? 2.8 : 1.8);
      dot(cx + 9, cy + 9, 2.8, spec.rarityColor);
      if (seen) {
        toy(id, cx + 42, cy + 23, 0, 0.36);
        label(spec.name, cx + 42, cy + 48, 9.2, CREAM);
      } else {
        label("?", cx + 42, cy + 22, 20, "#5c729c");
        label("未发现", cx + 42, cy + 46, 9.2, "#6c84b3");
      }
      buttons.push({ x: cx, y: cy, w: 84, h: 58, fn: () => { codexSelected = id; } });
    });

    const spec = treasures[codexSelected] || treasures[0];
    const entry = codex[String(codexSelected)];
    const seen = Boolean(entry && entry.count > 0);
    box(28, 364, 358, 172, "#1c2642", 12, seen ? spec.rarityColor : "#465a85", 2.6);
    if (seen) {
      box(40, 380, 92, 110, "#141c33", 10, spec.rarityColor, 1.8);
      toy(codexSelected, 86, 435, 0, 0.72);
      box(144, 380, 44, 20, spec.rarityColor, 5, INK, 1.5);
      label(spec.rarityLabel, 166, 390, 10, INK);
      label(spec.name, 196, 390, 16, CREAM, "left");
      const valText = spec.maxValue ? spec.value + " → " + spec.maxValue + " 分" : spec.value + " 分";
      label("价值：" + valText, 144, 422, 13, GOLD, "left");
      label(spec.traitDesc ? "特性：" + spec.traitDesc : "常规高分战利品，安心带出", 144, 448, 11.5, CYAN, "left", 800);
      label("累计带出/收集：" + entry.count + " 次 · 最高 " + (entry.maxVal || spec.value) + " 分", 144, 476, 10.5, "#b4c8eb", "left");
      label("搜寻节拍：" + spec.searchBeats + " 拍", 144, 502, 10.5, "#8aa2cf", "left");
    } else {
      dot(86, 435, 34, "#141c33", "#415685", 2);
      label("?", 86, 437, 32, "#6c84b3");
      label("未发现的宝物 #" + (CODEX_ORDER.indexOf(codexSelected) + 1), 144, 404, 15, CREAM, "left");
      label("稀有度：" + spec.rarityLabel, 144, 432, 12, spec.rarityColor, "left");
      label("前往地牢容器与机关宝箱中搜寻解锁！", 144, 462, 11, "#9ab3d6", "left");
    }

    button(76, 550, 262, 52, "合上", CYAN, () => { panel = ""; }, 16);
    return;
  }

  if (panel === "help") {
    box(36, 128, 126, 26, PINK, 6, INK, 2);
    label("HOW TO PLAY", 99, 141, 11, CREAM);
    label("操作与解密指南", 210, 180, 26, INK);
    const tips = [
      "📱 手机：任意处按住拖动移动，右上地图，右侧悬浮交互/背包",
      "💻 电脑：WASD 移动，E 交互，Tab/B 背包，M 地图",
      "📦 容器摸金：左背包右容器，随鼓点转动搜出战利品",
      "✨ 特效宝物：炸弹每4拍炸飞、水晶随拍涨分、金钟续命",
      "🔦 棱镜激光：旋转 45° 镜面，将青光导进 ◎ 接收器",
      "💡 电路与音柱：点亮3节点/推电块/按序敲击三音柱",
      "🗑 背包整理：晃动整理腾位，向上拖进垃圾桶销毁"
    ];
    tips.forEach((s, i) => {
      box(32, 214 + i * 44, 350, 36, i % 2 ? "#f4e8c4" : "#fffbf0", 8, INK, 1.8);
      label(s, 42, 232 + i * 44, 11.8, INK, "left", 800);
    });
    button(76, 544, 262, 54, "知道了，出发！", CYAN, () => { panel = ""; }, 17);
    return;
  }
}

function drawResult() {
  if (mode === "finaleEnd") {
    box(0, 64, W, H - 64, "rgba(12, 17, 32, 0.78)");
    box(26, 134, 374, 372, INK, 16);
    box(20, 128, 374, 372, CREAM, 16, INK, 3.2);

    comicBurst(207, 192, 58, 36, 10, finaleWon ? GOLD : PINK, INK, 2.6);
    label(finaleWon ? "🤖" : "💥", 207, 194, 32, INK);

    label(finaleWon ? "终极通关!!" : "挑战失败!", 207, 258, 33, INK, "center", 980);
    label(
      finaleWon ? "垃圾拼装机甲暴揍老大大获全胜！" : (finaleFailReason || "就差一点！小心红光狙击与跟班"),
      207,
      294,
      13.5,
      finaleWon ? "#2b5b6b" : PINK
    );

    box(44, 316, 326, 110, INK, 10);
    if (finaleWon) {
      label("本次耗时：" + finaleElapsed.toFixed(2) + " 秒" + (finaleIsNewBest ? " ★ 新纪录!" : ""), 207, 344, 18, GOLD);
      label("最快耗时：" + finaleBestTime.toFixed(2) + " 秒", 207, 374, 15, CYAN);
      label("捡垃圾总积分：" + careerScore + " 分", 207, 404, 15, CREAM);
    } else {
      label("电机进度：" + puzzlesSolved + " / 3", 207, 356, 24, GOLD);
      label("捡垃圾总积分：" + careerScore + " 分", 207, 396, 14, CYAN);
    }

    label("善用护盾与节奏闪避，冲击更快纪录！", 207, 466, 11, "#3b6b64");

    button(30, 524, 360, 54, "重新进行这一关  ▶", ORANGE, beginFinale, 20);
    if (finaleWon) {
      button(30, 588, 174, 46, "重看结局动画", GOLD, () => {
        const collected = Object.keys(codex).filter((k) => codex[k]?.count > 0).map(Number);
        mode = "ending";
        ending.start(collected);
        music.start("ending");
      }, 14);
      button(216, 588, 174, 46, "回去捡垃圾", CYAN, () => { mode = "home"; left = RUN_TIME; reset(); music.setMode("menu"); }, 14);
    } else {
      button(30, 588, 360, 48, "回去继续地牢捡垃圾", CYAN, () => { mode = "home"; left = RUN_TIME; reset(); music.setMode("menu"); }, 16);
    }
    return;
  }

  box(0, 64, W, H - 64, "rgba(12, 17, 32, 0.72)");
  box(26, 152, 374, 344, INK, 16);
  box(20, 146, 374, 344, CREAM, 16, INK, 3.2);

  comicBurst(207, 214, 52, 36, 10, won ? GOLD : PINK, INK, 2.6);
  toy(won ? 5 : 0, 207, 214, won ? 0 : -0.25, 0.85);

  label(won ? "撤离成功!!" : "时间到了!", 207, 286, 34, INK, "center", 980);
  label(won ? runResult.itemCount + " 件宝物成功带出地牢" : "本局宝物遗憾遗落在地牢中", 207, 324, 15, "#36546c");

  box(44, 348, 326, 66, INK, 10);
  label(runResult.score + " 分", 207, 382, 34, won ? CYAN : ORANGE, "center", 980);

  label("解开谜题：" + puzzlesSolved + "/" + maze.totalPuzzles() + "   ·   探索度：" + exploredRatio() + "%", 207, 440, 13, INK);
  label(won ? "获得 +" + runResult.score + " 积分 · 可用积分：" + bankPoints : "最高带出：" + best + " 分 · 可用积分：" + bankPoints, 207, 466, 12, "#3b6b64");

  button(30, 526, 360, 56, "再探一次  ▶", ORANGE, begin, 22);
  button(30, 594, 174, 46, "背包工坊", GOLD, () => { panel = "shop"; }, 15, "积分 " + bankPoints);
  button(216, 594, 174, 46, "宝物图鉴", CYAN, () => { panel = "codex"; }, 15);
  button(96, 650, 228, 42, "回到标题页", CREAM, () => { mode = "home"; left = RUN_TIME; reset(); music.setMode("menu"); }, 15);
}

function resize() {
  scaleDpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = window.innerWidth, h = window.innerHeight;
  if (!hostedDungeon) {
    // Limit fill rate on high-density WebViews, including tablets in landscape.
    if (useMobileRendering && w > 0 && h > 0) {
      scaleDpr = Math.min(scaleDpr, 1.25, Math.sqrt(600000 / (w * h)));
    }
    const width = Math.round(w * scaleDpr);
    const height = Math.round(h * scaleDpr);
    if (canvas.width !== width) canvas.width = width;
    if (canvas.height !== height) canvas.height = height;
  }
  const bounds = hostedDungeon?.bounds ?? { x: 0, y: 0, w, h };
  zoom = Math.min(bounds.w / W, bounds.h / H);
  ox = bounds.x + (bounds.w - W * zoom) * 0.5;
  oy = bounds.y + (bounds.h - H * zoom) * 0.5;
}

let viewportPattern;
function getViewportPattern() {
  if (viewportPattern) return viewportPattern;
  const tile = document.createElement("canvas");
  tile.width = tile.height = 26;
  const ctx = tile.getContext("2d");
  ctx.fillStyle = "#0e1424";
  ctx.fillRect(0, 0, 26, 26);
  ctx.fillStyle = "#18233d";
  ctx.fillRect(10, 10, 2.5, 2.5);
  viewportPattern = g.createPattern(tile, "repeat");
  return viewportPattern;
}

function draw() {
  const t = now();
  const pulse = music.pulse();
  const beatIdx = music.beatIndex();
  const beatFrac = music.beatFrac();
  const hype = mode === "run" ? music.getHype() : { level: 0, energy: 0 };

  g.setTransform(scaleDpr, 0, 0, scaleDpr, 0, 0);
  g.fillStyle = getViewportPattern() || "#0e1424";
  g.fillRect(0, 0, innerWidth, innerHeight);

  g.translate(ox, oy);
  g.scale(zoom, zoom);
  g.save();
  g.beginPath();
  g.rect(0, 0, W, H);
  g.clip();
  buttons = [];

  box(0, 0, W, H, "#121a2e");
  if (mode === "intro" && !intro.isTransitioning()) {
    intro.draw(g, W, H, pulse, music.isLocked());
    buttons.push({ x: 320, y: 12, w: 86, h: 32, fn: skipIntro });
    g.restore();
    return;
  }
  if (mode === "ending") {
    ending.draw(g, W, H, pulse);
    buttons.push({ x: 320, y: 12, w: 86, h: 32, fn: skipEnding });
    g.restore();
    return;
  }

  const reveal = mode === "intro" ? intro.homeReveal() : 1;
  if (reveal > 0.02) {
    g.save();
    if (reveal < 1) {
      g.globalAlpha = reveal;
      g.translate(0, -64 * (1 - reveal));
    }
    drawHeader(pulse, hype);
    g.restore();
  }

  let bunnyTarget = null;
  if (mode === "run" && !panel && !rhythmGame && bunnyTimer > 0) {
    const d = getCardinalInputDir() || bunnyQueuedDir;
    if (d) {
      const tx = Math.floor(player.hop ? player.hop.toX : player.x) + d.dx;
      const ty = Math.floor(player.hop ? player.hop.toY : player.y) + d.dy;
      bunnyTarget = { x: tx, y: ty, blocked: maze.isSolidAtTile(tx, ty) };
    }
  }

  const view = getView();
  box(view.x - 3, view.y - 3, view.w + 6, view.h + 6, INK, 14);
  const briefState = mode === "finale" && finaleBrief ? getFinaleBriefView() : null;
  renderDungeon({
    mobileRendering: useMobileRendering,
    view,
    maze,
    player,
    cam,
    shake,
    pulse,
    beatIdx,
    beatFrac,
    beatPos: music.beatPos(),
    hype,
    stasis: mode === "run" ? Math.min(1, stasisTimer / 1.0) : 0,
    bunny: mode === "run" ? Math.min(1, bunnyTimer / 1.0) : 0,
    bunnyTarget,
    flowClock,
    clock: t,
    nearestTarget: (mode === "run" || (mode === "finale" && !finaleBrief)) && !panel ? nearestTarget : null,
    hoverTarget: (mode === "run" || (mode === "finale" && !finaleBrief)) && !panel ? hoverTarget : null,
    nearGenerator: mode === "finale" && !finaleBrief && !panel && nearestTarget?.kind === "generator" ? nearestTarget.obj : null,
    briefFocus: briefState ? briefState.focus : null,
    briefGen: briefState ? briefState.gen : null,
    finaleShields: mode === "finale" ? finaleShields : 0,
    finaleShieldFlash: mode === "finale" ? finaleShieldFlash : 0,
    rhythmGame,
    popups,
    particles,
    bagCount: pack.items.length
  });

  if (mode === "intro") {
    intro.drawTransitionOverlay(g, W, H, pulse);
    drawHome(t, pulse, reveal, false);
  } else if (mode === "home") {
    drawHome(t, pulse, 1, true);
  } else if (mode === "run" || mode === "finale") {
    if (mode === "finale" && finaleBrief) {
      drawFinaleBriefOverlay(pulse);
    } else {
      drawLiveOverlay();
      const enterAlpha = homeExitAnim > 0 ? Math.min(1, (1 - homeExitAnim) * 1.35) : 1;
      if (enterAlpha < 1) {
        g.save();
        g.globalAlpha = enterAlpha;
        drawViewportHud(pulse);
        drawControls(pulse, hype);
        g.restore();
      } else {
        drawViewportHud(pulse);
        drawControls(pulse, hype);
      }
      if (homeExitAnim > 0.01) {
        drawHome(t, pulse, homeExitAnim, false);
      }
    }
  } else {
    drawResult();
  }

  if (panel) {
    box(0, 64, W, H - 64, "rgba(12, 17, 32, 0.82)");
    buttons = buttons.filter((b) => b.y < 64);
    drawOverlay();
  }
  g.restore();
}

function getFinaleBriefView() {
  if (!finaleBrief || !maze) return null;
  const bt = finaleBrief.t;
  if (bt < 3.4) {
    return {
      focus: { x: maze.boss.x, y: maze.boss.y, color: PINK, text: "老大" },
      gen: null
    };
  }
  if (bt < 6.8) {
    const gen = maze.generators[0];
    return {
      focus: { x: gen.x + 0.5, y: gen.y + 0.5, color: CYAN, text: "电机" },
      gen
    };
  }
  const h0 = maze.henchmen[0];
  if (bt < 10.0) {
    return {
      focus: { x: h0.x, y: h0.y, color: GOLD, text: "小弟" },
      gen: null
    };
  }
  return {
    focus: { x: player.x, y: player.y, color: CYAN, text: "出发!" },
    gen: null
  };
}

const FINALE_TIPS = [
  {
    badge: "1 / 3",
    badgeCol: PINK,
    title: "老大狙击",
    line1: "准星追踪后锁红 1 拍开火",
    line2: "看到地面红框立刻移开！"
  },
  {
    badge: "2 / 3",
    badgeCol: CYAN,
    title: "修好 3 台电机",
    line1: "靠近电机按提示条踩拍交互",
    line2: "修一半得 1 层防护，修满解锁大门"
  },
  {
    badge: "3 / 3",
    badgeCol: GOLD,
    title: "躲避小弟追击",
    line1: "小弟随拍追击，有防护可震飞或挡狙",
    line2: "3 台全修完，冲进中控室击败老大！"
  }
];

function drawLiveOverlay() {
  if (panel) return;
  if (liveOverlay === "map" && !isMobileHud()) {
    box(222, 76, 182, 203, "rgba(18, 25, 44, 0.86)", 10, CYAN, 2);
    drawExplorationMap(230, 106, 166);
    button(230, 80, 166, 22, "收起地图 [M]", CYAN, () => toggleLiveOverlay("map"), 11);
  } else if (liveOverlay === "help" && mode === "finale") {
    box(12, 76, 282, 196, "rgba(18, 25, 44, 0.94)", 10, CYAN, 2);
    FINALE_TIPS.forEach((tip, i) => {
      const y = 94 + i * 58;
      label(tip.title, 22, y, 12, tip.badgeCol, "left");
      label(tip.line1, 22, y + 17, 10.5, CREAM, "left");
      label(tip.line2, 22, y + 33, 10.5, CREAM, "left");
    });
  }
}

function drawFinaleBriefOverlay(pulse) {
  const bt = finaleBrief.t;
  const seg = bt < 3.4 ? 0 : bt < 6.8 ? 1 : 2;
  const cards = FINALE_TIPS[seg];

  box(0, 524, W, H - 524, "#151d33");
  g.fillStyle = halftonePattern;
  g.fillRect(0, 524, W, H - 524);
  box(0, 524, W, 4, INK);

  const pct = Math.max(0, Math.min(1, bt / finaleBrief.dur));
  box(22, 536, W - 44, 8, "#0f1528", 4);
  if (pct > 0) box(22, 536, (W - 44) * pct, 8, cards.badgeCol, 4);

  box(22, 552, 376, 114, "#1e2947", 12, cards.badgeCol, 2.6);
  box(32, 562, 92, 22, cards.badgeCol, 6, INK, 1.8);
  label(cards.badge, 78, 573, 10.5, INK);
  label(cards.title, 134, 573, 13, GOLD, "left");
  label(cards.line1, 32, 608, 11.2, CREAM, "left", 800);
  label(cards.line2, 32, 636, 10.8, "#b7cef2", "left", 800);

  button(22, 676, 376, 48, "跳过说明 · 立刻开跑 ⏭", GOLD, () => endFinaleBrief(true), 16 - pulse * 0);
}

function updateFinaleBrief(dt, t) {
  const b = finaleBrief;
  b.t += dt;
  left = RUN_TIME;

  for (const gen of maze.generators) gen.sparkTimer = Math.max(0, gen.sparkTimer - dt);
  maze.boss.shellTimer = Math.max(0, maze.boss.shellTimer - dt);
  for (const h of maze.henchmen) {
    if (h.hop) {
      h.hop.t = Math.min(1, h.hop.t + dt / Math.max(0.06, h.hop.dur));
      const e = 1 - (1 - h.hop.t) * (1 - h.hop.t);
      h.x = h.hop.fromX + (h.hop.toX - h.hop.fromX) * e;
      h.y = h.hop.fromY + (h.hop.toY - h.hop.fromY) * e;
      h.hopZ = Math.sin(h.hop.t * Math.PI) * h.hop.peak;
      if (h.hop.t >= 1) { h.hop = null; h.hopZ = 0; }
    } else {
      h.hopZ = 0;
    }
  }

  if (!b.firedReload && b.t >= 0.35) {
    b.firedReload = true;
    maze.sniper.phase = "reload";
    maze.boss.shellTimer = 0.45;
    music.hitFinale("sniperReload");
  }
  if (!b.firedAim && b.t >= 1.4) {
    b.firedAim = true;
    maze.sniper.phase = "aim";
    maze.sniper.beatInCycle = 3;
    maze.sniper.aimX = player.x;
    maze.sniper.aimY = player.y;
    music.hitFinale("sniperAim", 2);
  }
  if (!b.firedGen && b.t >= 4.05) {
    b.firedGen = true;
    const gen = maze.generators[0];
    gen.sparkTimer = 0.5;
    music.hitFinale("genHit", 4);
    spawnBurst(gen.x + 0.5, gen.y + 0.5, gen.color, 12, true);
  }
  if (!b.firedAlert && b.t >= 7.35) {
    b.firedAlert = true;
    music.hitFinale("henchAlert");
  }

  const curBeat = music.beatIndex();
  if (curBeat > lastProcessedBeat) {
    lastProcessedBeat = curBeat;
    const rel = curBeat - finaleStartBeat;
    if (b.t >= 1.4 && b.t < 3.4) {
      maze.sniper.beatInCycle = Math.min(5, 2 + (rel % 4));
      maze.sniper.aimX = maze.boss.x + Math.sin(b.t * 3.5) * 2.4;
      maze.sniper.aimY = maze.boss.y + 3.2;
    } else if (b.t >= 3.4) {
      maze.sniper.phase = "reload";
    }
    if (rel % 2 === 0) {
      for (const h of maze.henchmen) {
        const gx = h.nextX, gy = h.nextY;
        if (gx !== h.tx || gy !== h.ty) {
          h.hop = { fromX: h.x, fromY: h.y, toX: gx + 0.5, toY: gy + 0.5, t: 0, dur: 0.22, peak: 0.85 };
          h.tx = gx;
          h.ty = gy;
        }
        const wp = h.patrol[h.patrolIdx % h.patrol.length];
        if (h.tx === wp[0] && h.ty === wp[1]) {
          h.patrolIdx = (h.patrolIdx + 1) % h.patrol.length;
        }
        const nwp = h.patrol[h.patrolIdx % h.patrol.length];
        const nxt = maze.bfsNextStep(h.tx, h.ty, nwp[0], nwp[1]);
        h.nextX = nxt.x;
        h.nextY = nxt.y;
      }
    }
  }

  let tx = maze.boss.x, ty = maze.boss.y;
  if (b.t < 3.4) {
    tx = maze.boss.x; ty = maze.boss.y;
    maze.boss.yaw = Math.sin(b.t * 3.2) * 0.6;
  } else if (b.t < 6.8) {
    tx = maze.generators[0].x + 0.5; ty = maze.generators[0].y + 0.5;
  } else if (b.t < 10.0) {
    tx = maze.henchmen[0].x; ty = maze.henchmen[0].y;
  } else {
    tx = player.x; ty = player.y;
  }
  const kCam = 1 - Math.exp(-6.5 * dt);
  cam.x += (tx - cam.x) * kCam;
  cam.y += (ty - cam.y) * kCam;

  for (let i = popups.length - 1; i >= 0; i--) {
    popups[i].life -= dt;
    if (popups[i].life <= 0) popups.splice(i, 1);
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.life -= dt;
    if (pt.life <= 0) particles.splice(i, 1);
  }

  if (b.t >= b.dur) endFinaleBrief(false);
}

function blastHenchmanAway(h) {
  let bx = h.tx, by = h.ty;
  for (let step = 0; step < 3; step++) {
    let bestX = bx, bestY = by;
    let bestD = Math.hypot(bx + 0.5 - player.x, by + 0.5 - player.y);
    for (const [ox, oy] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) {
      const nx = bx + ox, ny = by + oy;
      if (maze.isSolidAtTile(nx, ny)) continue;
      if (nx >= 7 && nx <= 11 && ny >= 8 && ny <= 10) continue;
      const d = Math.hypot(nx + 0.5 - player.x, ny + 0.5 - player.y);
      if (d > bestD + 0.05) {
        bestD = d;
        bestX = nx;
        bestY = ny;
      }
    }
    if (bestX === bx && bestY === by) break;
    bx = bestX;
    by = bestY;
  }
  h.hop = { fromX: h.x, fromY: h.y, toX: bx + 0.5, toY: by + 0.5, t: 0, dur: 0.28, peak: 1.35 };
  h.tx = bx;
  h.ty = by;
  h.nextX = bx;
  h.nextY = by;
  h.stunBeats = 6;
  h.state = "patrol";
  h.loseBeats = 0;
}

function updateFinaleEntities(dt, t) {
  finaleShieldFlash = Math.max(0, finaleShieldFlash - dt * 2.4);
  for (const gen of maze.generators) {
    gen.sparkTimer = Math.max(0, gen.sparkTimer - dt);
    gen.backfireTimer = Math.max(0, gen.backfireTimer - dt);
  }
  maze.boss.recoil = Math.max(0, maze.boss.recoil - dt * 3.5);
  maze.boss.shellTimer = Math.max(0, maze.boss.shellTimer - dt);
  maze.sniper.fireFlash = Math.max(0, maze.sniper.fireFlash - dt * 2.5);

  if (maze.sniper.phase === "aim") {
    const kAim = 1 - Math.exp(-9.5 * dt);
    maze.sniper.aimX += (player.x - maze.sniper.aimX) * kAim;
    maze.sniper.aimY += (player.y - maze.sniper.aimY) * kAim;
  }
  maze.boss.yaw = Math.atan2(maze.sniper.aimY - maze.boss.y, maze.sniper.aimX - maze.boss.x);

  for (const h of maze.henchmen) {
    h.alertTimer = Math.max(0, h.alertTimer - dt);
    if (h.hop) {
      h.hop.t = Math.min(1, h.hop.t + dt / Math.max(0.06, h.hop.dur));
      const e = 1 - (1 - h.hop.t) * (1 - h.hop.t);
      h.x = h.hop.fromX + (h.hop.toX - h.hop.fromX) * e;
      h.y = h.hop.fromY + (h.hop.toY - h.hop.fromY) * e;
      h.hopZ = Math.sin(h.hop.t * Math.PI) * h.hop.peak;
      if (h.hop.t >= 1) {
        h.hop = null;
        h.hopZ = 0;
      }
    } else {
      h.hopZ = 0;
    }
    if (player.invuln <= 0 && h.stunBeats <= 0 && Math.hypot(player.x - h.x, player.y - h.y) < 0.48) {
      if (finaleShields > 0) {
        finaleShields--;
        finaleShieldFlash = 1.0;
        player.invuln = 1.35;
        player.hurt = 0.35;
        blastHenchmanAway(h);
        music.hitFinale("shieldBreak");
        addShake(8.5);
        spawnBurst(player.x, player.y, CYAN, 18, true);
        spawnBurst(h.x, h.y, GOLD, 14, true);
        spawnPopup(player.x, player.y - 0.55, "🛡 震飞小弟!", CYAN, INK, true, 14);
      } else {
        finishFinale(false, "被小弟抓住了！");
        return true;
      }
    }
  }

  if (puzzlesSolved >= 3 && player.x >= 7.7 && player.x <= 11.3 && player.y >= 7.7 && player.y <= 11.3) {
    finishFinale(true);
    return true;
  }
  return false;
}

function stepFinaleBeat(curBeat) {
  const relBeat = Math.max(0, curBeat - finaleStartBeat);
  const cyc = relBeat % 8;
  const sn = maze.sniper;
  sn.beatInCycle = cyc;

  // 1. Boss Sniper 8-beat loop: 0-1 Reload -> 2-5 Track Aim -> 6 Red-Lock -> 7 Fire!
  if (cyc === 0 || cyc === 1) {
    sn.phase = "reload";
    if (cyc === 0) {
      maze.boss.shellTimer = 0.45;
      music.hitFinale("sniperReload");
    }
  } else if (cyc >= 2 && cyc <= 5) {
    sn.phase = "aim";
    music.hitFinale("sniperAim", cyc - 2);
  } else if (cyc === 6) {
    sn.phase = "lock";
    sn.lockX = Math.floor(player.x);
    sn.lockY = Math.floor(player.y);
    sn.aimX = sn.lockX + 0.5;
    sn.aimY = sn.lockY + 0.5;
    music.hitFinale("sniperLock");
  } else {
    sn.phase = "fire";
    sn.shotCount++;
    maze.boss.recoil = 1.0;
    sn.fireFlash = 0.45;
    sn.tracerFrom = [maze.boss.x, maze.boss.y];
    sn.tracerTo = [sn.lockX + 0.5, sn.lockY + 0.5];
    addShake(7.5);
    music.hitFinale("sniperFire");
    spawnBurst(sn.lockX + 0.5, sn.lockY + 0.5, GOLD, 16, true);

    if (Math.floor(player.x) === sn.lockX && Math.floor(player.y) === sn.lockY) {
      if (player.invuln > 0) {
        // Brief post-shield invulnerability frames
      } else if (finaleShields > 0) {
        finaleShields--;
        finaleShieldFlash = 1.0;
        player.invuln = 1.1;
        player.hurt = 0.35;
        music.hitFinale("shieldBreak");
        addShake(9);
        spawnBurst(player.x, player.y, CYAN, 20, true);
        spawnPopup(player.x, player.y - 0.55, "🛡 抵挡狙击!", CYAN, INK, true, 14);
      } else {
        finishFinale(false, "被老大的狙击击中了！");
        return true;
      }
    }
    sn.dodgedCount++;

    for (const h of maze.henchmen) {
      const hitTile = h.tx === sn.lockX && h.ty === sn.lockY;
      const hitPos = Math.hypot(h.x - (sn.lockX + 0.5), h.y - (sn.lockY + 0.5)) < 0.72;
      if (hitTile || hitPos) {
        h.stunBeats = 10;
        h.hop = null;
        h.hopZ = 0;
        h.state = "patrol";
        h.nextX = h.tx;
        h.nextY = h.ty;
        music.hitFinale("henchStun");
        addShake(5);
        spawnBurst(h.x, h.y, GOLD, 16, true);
      }
    }
  }

  // 2. 2 Henchmen AI: spots on every beat, hops 1 tile every 2 beats
  const ptx = Math.floor(player.x), pty = Math.floor(player.y);
  for (const h of maze.henchmen) {
    if (h.stunBeats > 0) {
      h.stunBeats--;
      continue;
    }
    const dPlayer = Math.hypot(player.x - h.x, player.y - h.y);
    const sees = dPlayer < 5.2 || maze.hasLineOfSight(h.x, h.y, player.x, player.y, 9.8);
    if (sees) {
      if (h.state !== "chase") {
        music.hitFinale("henchAlert");
      }
      h.state = "chase";
      h.targetX = ptx;
      h.targetY = pty;
      h.loseBeats = 14;
    } else if (h.state === "chase" || h.state === "investigate") {
      h.loseBeats--;
      if (h.loseBeats <= 0) h.state = "patrol";
    }

    if (relBeat % 2 === 0) {
      const gx = h.nextX, gy = h.nextY;
      if (gx !== h.tx || gy !== h.ty) {
        h.hop = { fromX: h.x, fromY: h.y, toX: gx + 0.5, toY: gy + 0.5, t: 0, dur: 0.22, peak: 0.85 };
        h.tx = gx;
        h.ty = gy;
        if (Math.hypot(player.x - h.x, player.y - h.y) < 5.5) music.hit("step");
      }
      if (h.state === "chase" || h.state === "investigate") {
        const nxt = maze.bfsNextStep(h.tx, h.ty, h.targetX, h.targetY);
        h.nextX = nxt.x;
        h.nextY = nxt.y;
        if (h.state === "investigate" && h.tx === h.targetX && h.ty === h.targetY) {
          h.state = "patrol";
        }
      } else {
        const wp = h.patrol[h.patrolIdx % h.patrol.length];
        if (h.tx === wp[0] && h.ty === wp[1]) {
          h.patrolIdx = (h.patrolIdx + 1) % h.patrol.length;
        }
        const nwp = h.patrol[h.patrolIdx % h.patrol.length];
        const nxt = maze.bfsNextStep(h.tx, h.ty, nwp[0], nwp[1]);
        h.nextX = nxt.x;
        h.nextY = nxt.y;
      }
    }
  }
  return false;
}

function update(dt) {
  const t = now();
  stasisTimer = mode === "run" ? Math.max(0, stasisTimer - dt) : 0;
  bunnyTimer = mode === "run" ? Math.max(0, bunnyTimer - dt) : 0;
  music.setTempoScale(mode === "run" && stasisTimer > 0 ? 0.56 : 1.0);
  const musicScoreArg = mode === "ending" ? ending.getTime() : mode === "finale" ? puzzlesSolved : mode === "run" ? pack.score : 0;
  music.update(mode === "run" || mode === "finale" ? left : RUN_TIME, RUN_TIME, dt, musicScoreArg);
  flowClock += dt * music.getTempoScale();
  if (mode === "intro") {
    intro.update(dt, {
      onMusicDrop: () => music.setMode("introBuild"),
      onFinish: () => { mode = "home"; },
      onSfx: (name) => music.hit(name)
    });
    player.yaw = Math.sin(t * 1.15) * 1.1;
    player.speed = 0;
    cam.x = player.x;
    cam.y = player.y + getHomeCamOffsetY();
    return;
  }
  if (mode === "ending") {
    ending.update(dt, {
      onSfx: (name, p) => music.hitFinale(name, p),
      onFinish: () => {
        mode = "finaleEnd";
        music.setMode("menu");
      }
    });
    return;
  }
  if (mode === "home") {
    player.yaw = Math.sin(t * 1.15) * 1.1;
    player.speed = 0;
    cam.x = player.x;
    cam.y = player.y + getHomeCamOffsetY();
    return;
  }
  if (mode !== "run" && mode !== "finale") return;
  if (mode === "finale" && finaleBrief) {
    updateFinaleBrief(dt, t);
    return;
  }
  if (homeExitAnim > 0) homeExitAnim = Math.max(0, homeExitAnim - dt * 3.1);

  left = Math.max(0, deadline - t);
  if (left <= 0) {
    if (mode === "finale") finishFinale(false, "60 秒时间耗尽！");
    else finish(false);
    return;
  }

  const curBeat = music.beatIndex();
  if (curBeat > lastProcessedBeat) {
    lastProcessedBeat = curBeat;
    if (mode === "finale") {
      if (stepFinaleBeat(curBeat)) return;
    } else {
      const beatEvents = pack.onBeat(curBeat);
      for (const ev of beatEvents) {
        if (ev.type === "bomb") {
          if (!panel && !rhythmGame) {
            const a = player.yaw + Math.PI * (0.45 + Math.random() * 1.1);
            player.kx = Math.max(-7.8, Math.min(7.8, (player.kx || 0) + Math.cos(a) * 5.2));
            player.ky = Math.max(-7.8, Math.min(7.8, (player.ky || 0) + Math.sin(a) * 5.2));
            addShake(6.5);
            music.hit("boom");
            spawnBurst(player.x, player.y, ORANGE, 14, true);
            spawnPopup(player.x, player.y - 0.55, "BOOM!!", ORANGE, INK, true, 15);
          } else {
            spawnPackShards(ev.body.position.x, ev.body.position.y, ORANGE, GOLD, 10, "BOOM!", ORANGE, INK);
            if (pack.audible) music.hit("boom");
          }
        } else if (ev.type === "grow") {
          recordCodex(ev.body.kind, ev.value, false);
          if (panel === "bag" || panel === "loot") {
            spawnPackShards(ev.body.position.x, ev.body.position.y - 10, GOLD, CYAN, 4, "+" + ev.delta, GOLD, INK);
            music.hit("growTick", 0, ev.maxed ? 1 : 0);
          } else {
            spawnBurst(player.x, player.y, GOLD, 4, true);
            if (ev.maxed) {
              spawnPopup(player.x, player.y - 0.55, "水晶满级 " + ev.value + "!", GOLD, INK, true, 13);
            } else if (curBeat % 4 === 0) {
              spawnPopup(player.x, player.y - 0.45, "+" + ev.delta + "分", GOLD, INK, false, 11);
            }
          }
        } else if (ev.type === "boost") {
          player.boostTimer = Math.max(player.boostTimer || 0, 0.58);
          if (!panel && !rhythmGame) {
            spawnBurst(player.x, player.y, CYAN, 4, true);
          }
        } else if (ev.type === "hop") {
          if (panel === "bag" || panel === "loot") {
            spawnPackShards(ev.body.position.x, ev.body.position.y, "#5df29a", GOLD, 5, "BOING!", "#5df29a", INK);
            music.hit("boing");
          }
        } else if (ev.type === "clock") {
          deadline += ev.bonusSec;
          music.hit("clockTick");
          if (!panel) {
            spawnBurst(player.x, player.y, GOLD, 10, true);
            spawnPopup(player.x, player.y - 0.6, "♪ +" + ev.bonusSec + "s!", GOLD, INK, true, 13);
          } else {
            spawnPackShards(ev.body.position.x, ev.body.position.y - 10, GOLD, CREAM, 6, "+" + ev.bonusSec + "s!", GOLD, INK);
          }
        }
      }

      if (bunnyTimer > 0 && !panel && !rhythmGame) {
        const dir = getCardinalInputDir() || bunnyQueuedDir;
        bunnyQueuedDir = null;
        const curX = player.hop ? player.hop.toX : player.x;
        const curY = player.hop ? player.hop.toY : player.y;
        const tx = Math.floor(curX), ty = Math.floor(curY);
        const hopDur = Math.max(0.14, Math.min(0.28, (60 / Math.max(50, music.getBpm())) * 0.38));
        if (dir) {
          player.yaw = Math.atan2(dir.dx, dir.dy);
          const nx = tx + dir.dx, ny = ty + dir.dy;
          if (!maze.isSolidAtTile(nx, ny)) {
            player.hop = { fromX: player.x, fromY: player.y, toX: nx + 0.5, toY: ny + 0.5, t: 0, dur: hopDur, peak: 1.0 };
            music.hit("boing");
            spawnBurst(player.x, player.y, "#5df29a", 5, false);
          } else {
            player.hop = { fromX: player.x, fromY: player.y, toX: tx + 0.5, toY: ty + 0.5, t: 0, dur: hopDur * 0.85, peak: 0.55 };
            music.hit("step");
          }
        } else {
          player.hop = { fromX: player.x, fromY: player.y, toX: tx + 0.5, toY: ty + 0.5, t: 0, dur: hopDur * 0.85, peak: 0.45 };
        }
      }
    }
  }
  if (player.hop) {
    const hop = player.hop;
    hop.t = Math.min(1, hop.t + dt / Math.max(0.05, hop.dur));
    const e = 1 - (1 - hop.t) * (1 - hop.t);
    player.x = hop.fromX + (hop.toX - hop.fromX) * e;
    player.y = hop.fromY + (hop.toY - hop.fromY) * e;
    player.hopZ = Math.sin(hop.t * Math.PI) * hop.peak;
    if (hop.t >= 1) {
      player.hop = null;
      player.hopZ = 0;
    }
  } else {
    player.hopZ = 0;
  }
  pack.audible = panel === "bag" || panel === "loot";
  pack.update(dt);
  goldFlash = Math.max(0, goldFlash - dt * 1.65);
  if (panel !== "loot" && (searchChain > 0 || goldStreak > 0) && t - lastSearchTime > 8.5) {
    searchChain = 0;
    goldStreak = 0;
  }

  for (let i = lootVfx.length - 1; i >= 0; i--) {
    const vf = lootVfx[i];
    vf.life -= dt;
    if (vf.kind === "star") {
      vf.x += vf.vx * dt;
      vf.y += vf.vy * dt;
      vf.vy += 260 * dt;
    } else if (vf.kind === "banner") {
      vf.y -= 18 * dt;
    }
    if (vf.life <= 0) lootVfx.splice(i, 1);
  }

  if (panel === "loot" && activeContainer) {
    for (const s of activeContainer.slots) {
      s.revealPop = Math.max(0, (s.revealPop || 0) - dt * 2.8);
    }
    const bp = music.beatPos();
    const cur = activeContainer.slots.find((s) => s.state === "searching");
    if (cur) {
      cur.progress = Math.max(0, Math.min(1, (bp - cur.startBeat) / cur.durationBeats));
      if (cur.progress >= 1) {
        const spec = treasures[cur.item];
        cur.state = "revealed";
        cur.revealPop = 1.0;
        searchChain++;
        lastSearchTime = t;
        const sIdx = activeContainer.slots.indexOf(cur);
        const cx = 305, cy = 192 + sIdx * 114 + 52;
        goldStreak = spec.rarity === 3 ? goldStreak + 1 : 0;
        if (spec.rarity === 3) {
          goldFlash = 1.0;
          addShake(6 + Math.min(5, goldStreak * 2));
          music.hit("reveal", 3, goldStreak - 1);
          spawnLootRevealVfx(cx, cy, 3, goldStreak);
          say(goldStreak >= 2 ? "★ 连续出金 ×" + goldStreak + "!! 旋律火力全开!" : "★ 搜出传说金品 " + spec.name + "!!");
        } else if (spec.rarity === 2) {
          music.hit("reveal", 2, goldStreak > 0 || searchChain >= 2 ? 1 : 0);
          spawnLootRevealVfx(cx, cy, 2, searchChain);
        } else {
          music.hit("reveal", spec.rarity, searchChain >= 2 ? 1 : 0);
          if (searchChain >= 3) spawnLootRevealVfx(cx, cy, spec.rarity, searchChain);
        }
        beginNextContainerSlot(activeContainer);
      }
    } else {
      beginNextContainerSlot(activeContainer);
    }
  }

  for (let i = packEffects.length - 1; i >= 0; i--) {
    const ef = packEffects[i];
    ef.life -= dt;
    if (ef.kind === "shard") {
      ef.x += ef.vx * dt;
      ef.y += ef.vy * dt;
      ef.vy += 320 * dt;
    } else {
      ef.y -= 22 * dt;
    }
    if (ef.life <= 0) packEffects.splice(i, 1);
  }

  player.swing = Math.max(0, player.swing - dt * 4.5);
  player.hurt = Math.max(0, player.hurt - dt);
  player.invuln = Math.max(0, player.invuln - dt);

  for (const gt of maze.gates) {
    const target = gt.open ? 1 : 0;
    gt.anim += (target - gt.anim) * (1 - Math.exp(-12 * dt));
  }
  for (const sw of maze.flipSwitches) {
    sw.anim += (sw.state - sw.anim) * (1 - Math.exp(-15 * dt));
  }
  for (const cp of maze.corePuzzles) {
    cp.rx += (cp.x + 0.5 - cp.rx) * (1 - Math.exp(-16 * dt));
    cp.ry += (cp.y + 0.5 - cp.ry) * (1 - Math.exp(-16 * dt));
  }
  for (const con of maze.pylonPuzzles) {
    for (const py of con.pylons) py.pulse = Math.max(0, py.pulse - dt * 2.4);
  }

  if (rhythmGame) {
    const bp = music.beatPos();
    const elapsed = bp - rhythmGame.startBeat;
    rhythmGame.elapsedBeats = elapsed;
    if (elapsed <= 0) {
      rhythmGame.steppedProgress = 0;
    } else {
      const clamped = Math.min(3.36, elapsed);
      const whole = Math.floor(clamped);
      const frac = clamped - whole;
      // Non-linear beat-synced curve: holds/coils on each beat, then snaps inward onto the next guide ring on the beat!
      const steppedBeats = whole + Math.pow(frac, 3.6);
      rhythmGame.steppedProgress = steppedBeats / 3;
    }
    if (bp > rhythmGame.targetBeat + 0.36) {
      hitRhythmRing();
    }
  }

  if (!panel && !rhythmGame) {
    let mx = 0, my = 0;
    if (keys.has("w") || keys.has("arrowup")) my -= 1;
    if (keys.has("s") || keys.has("arrowdown")) my += 1;
    if (keys.has("a") || keys.has("arrowleft")) mx -= 1;
    if (keys.has("d") || keys.has("arrowright")) mx += 1;
    if (joy.active) {
      mx += joy.vx;
      my += joy.vy;
    }
    const mag = Math.hypot(mx, my);
    if (mag > 1) { mx /= mag; my /= mag; }

    player.boostTimer = Math.max(0, (player.boostTimer || 0) - dt);
    if (bunnyTimer > 0) {
      player.speed *= Math.exp(-14 * dt);
      const aimDir = getCardinalInputDir() || bunnyQueuedDir;
      if (aimDir) {
        const targetYaw = Math.atan2(aimDir.dx, aimDir.dy);
        let diff = targetYaw - player.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        player.yaw += diff * (1 - Math.exp(-16 * dt));
      }
    } else {
      const speedTiles = 4.35 * (player.boostTimer > 0 ? 1.35 : 1) * (stasisTimer > 0 ? 0.78 : 1);
      const moveMag = Math.hypot(mx, my);
      if (moveMag > 0.04) {
        movePlayer(mx * speedTiles * dt, my * speedTiles * dt);
        const targetYaw = Math.atan2(mx, my);
        let diff = targetYaw - player.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        player.yaw += diff * (1 - Math.exp(-18 * dt));
        player.speed = Math.min(1, moveMag);
        player.walkPhase += dt * (13 * player.speed) * music.getTempoScale();
      } else {
        player.speed *= Math.exp(-12 * dt);
        if (inputMode === "pc" && mouseScreen.inside) {
          const targetYaw = Math.atan2(mouseWorld.x - player.x, mouseWorld.y - player.y);
          let diff = targetYaw - player.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          player.yaw += diff * (1 - Math.exp(-8 * dt));
        }
      }

      if (Math.hypot(player.kx || 0, player.ky || 0) > 0.08) {
        movePlayer(player.kx * dt, player.ky * dt);
        const kd = Math.exp(-8.5 * dt);
        player.kx *= kd;
        player.ky *= kd;
      } else {
        player.kx = 0;
        player.ky = 0;
      }
    }

    const ptx = Math.floor(player.x), pty = Math.floor(player.y);
    const beatIdx = music.beatIndex();
    if (player.invuln <= 0) {
      for (const ls of maze.lasers) {
        if (ls.x === ptx && ls.y === pty && maze.isLaserActive(ls, beatIdx)) {
          deadline = Math.max(t + 0.1, deadline - 4);
          player.hurt = 0.55;
          player.invuln = 1.15;
          music.hit("zap");
          addShake(8);
          const bx = player.x - (ls.x + 0.5);
          const by = player.y - (ls.y + 0.5);
          const bl = Math.hypot(bx, by) || 1;
          movePlayer((bx / bl) * 0.45, (by / bl) * 0.45);
          spawnBurst(player.x, player.y, PINK, 14, true);
          spawnPopup(player.x, player.y - 0.4, "ZAP! -4s", PINK, CREAM, true, 15);
          say("被节拍激光电到了！等激光熄灭两拍再通过");
          break;
        }
      }
    }

    let hitTrap = false;
    for (const tr of (maze.traps || maze.stasisTraps || [])) {
      tr.cooldown = Math.max(0, tr.cooldown - dt);
      if (!hitTrap && tr.cooldown <= 0 && Math.hypot(player.x - (tr.x + 0.5), player.y - (tr.y + 0.5)) < 0.44) {
        hitTrap = true;
        tr.cooldown = 8.0;
        if (tr.kind === "bunny") {
          bunnyTimer = 7.0;
          bunnyQueuedDir = null;
          player.kx = 0;
          player.ky = 0;
          player.hop = { fromX: player.x, fromY: player.y, toX: tr.x + 0.5, toY: tr.y + 0.5, t: 0, dur: 0.16, peak: 0.75 };
          music.hit("bunnyTrap");
          addShake(4.5);
          spawnBurst(tr.x + 0.5, tr.y + 0.5, PINK, 14, true);
          spawnPopup(player.x, player.y - 0.55, "🐰 兔子跳 7s!", PINK, CREAM, true, 15);
          say("踩中兔子跳陷阱！7 秒内只能随节拍一格一格跳动");
        } else {
          stasisTimer = 6.0;
          music.setTempoScale(0.56);
          music.hit("stasis");
          addShake(5.5);
          spawnBurst(tr.x + 0.5, tr.y + 0.5, "#8ca4ff", 16, true);
          spawnPopup(player.x, player.y - 0.55, "⏳ 凝滞减速!", "#8ca4ff", INK, true, 15);
          say("踩中凝滞陷阱！全场节拍与 BGM 减速 6 秒");
        }
      }
    }
  }

  if (mode === "finale") {
    if (updateFinaleEntities(dt, t)) return;
  }

  maze.updateFog(player.x, player.y, dt);

  const lookX = Math.sin(player.yaw) * 0.3 * player.speed;
  const lookY = Math.cos(player.yaw) * 0.3 * player.speed;
  const kCam = 1 - Math.exp(-8.5 * dt);
  cam.x += (player.x + lookX - cam.x) * kCam;
  cam.y += (player.y + lookY - cam.y) * kCam;

  if (shake.mag > 0.1) {
    shake.x = (Math.random() - 0.5) * shake.mag * 2;
    shake.y = (Math.random() - 0.5) * shake.mag * 2;
    shake.mag *= Math.exp(-14 * dt);
  } else {
    shake.x = shake.y = shake.mag = 0;
  }

  if (mouseScreen.inside) {
    const view = getView();
    const camPx = cam.x * TILE - view.w * 0.5 - view.x;
    const camPy = cam.y * TILE - view.h * 0.5 - view.y;
    mouseWorld.x = (mouseScreen.x + camPx) / TILE;
    mouseWorld.y = (mouseScreen.y + camPy) / TILE;
  }
  updateTargets();

  for (let i = popups.length - 1; i >= 0; i--) {
    popups[i].life -= dt;
    if (popups[i].life <= 0) popups.splice(i, 1);
  }
  for (let i = particles.length - 1; i >= 0; i--) {
    const pt = particles[i];
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vx *= Math.exp(-4 * dt);
    pt.vy *= Math.exp(-4 * dt);
    pt.life -= dt;
    if (pt.life <= 0) particles.splice(i, 1);
  }
}

let nextMobileFrame = 0;
function frame(frameTime) {
  requestAnimationFrame(frame);
  if (useMobileRendering) {
    if (frameTime + 0.5 < nextMobileFrame) return;
    nextMobileFrame = Math.max(frameTime, nextMobileFrame + 1000 / 60);
  }
  const t = now();
  const dt = Math.min(0.08, Math.max(0, t - last));
  last = t;
  update(dt);
  draw();
}

function toLogical(e) {
  if (Number.isFinite(e.canvasX) && Number.isFinite(e.canvasY)) {
    return { x: (e.canvasX / scaleDpr - ox) / zoom, y: (e.canvasY / scaleDpr - oy) / zoom };
  }
  const rect = canvas.getBoundingClientRect();
  return {
    x: (e.clientX - rect.left - ox) / zoom,
    y: (e.clientY - rect.top - oy) / zoom
  };
}

function findButtonAt(p, slop = 0) {
  for (let i = buttons.length - 1; i >= 0; i--) {
    const b = buttons[i];
    if (p.x >= b.x - slop && p.y >= b.y - slop && p.x <= b.x + b.w + slop && p.y <= b.y + b.h + slop) {
      return b;
    }
  }
  return null;
}

function handleWorldTap(p, view) {
  const camPx = cam.x * TILE - view.w * 0.5 - view.x;
  const camPy = cam.y * TILE - view.h * 0.5 - view.y;
  const wx = (p.x + camPx) / TILE;
  const wy = (p.y + camPy) / TILE;
  const clicked = getInteractables().find(
    (t) => Math.hypot(t.wx - wx, t.wy - wy) < 0.85 && Math.hypot(t.wx - player.x, t.wy - player.y) <= t.reach + 0.35
  );
  if (clicked) {
    interact(clicked);
  } else if (nearestTarget && Math.hypot(nearestTarget.wx - wx, nearestTarget.wy - wy) < 1.2) {
    interact(nearestTarget);
  } else {
    player.yaw = Math.atan2(wx - player.x, wy - player.y);
    player.swing = 0.85;
    music.hit("step");
  }
}

function updateJoyFromPoint(p) {
  const ox0 = joy.floating ? joy.originX : JOY_CENTER.x;
  const oy0 = joy.floating ? joy.originY : JOY_CENTER.y;
  const dx = p.x - ox0;
  const dy = p.y - oy0;
  const dist = Math.hypot(dx, dy);
  const maxR = joy.floating ? 46 : JOY_CENTER.r - 6;
  const clamped = Math.min(dist, maxR);
  const ang = Math.atan2(dy, dx);
  joy.knobX = ox0 + Math.cos(ang) * clamped;
  joy.knobY = oy0 + Math.sin(ang) * clamped;
  if (dist > 8) joy.moved = true;
  if (dist > 6) {
    joy.vx = (Math.cos(ang) * clamped) / maxR;
    joy.vy = (Math.sin(ang) * clamped) / maxR;
  } else {
    joy.vx = 0;
    joy.vy = 0;
  }
}

canvas.addEventListener("pointerdown", (e) => {
  if (hostedDungeon && pausedAt !== null) return;
  music.unlock();
  if (hostedDungeon || e.pointerType === "touch") inputMode = "touch";
  else if (e.pointerType === "mouse") inputMode = "pc";

  if (e.pointerId != null) {
    try { canvas.setPointerCapture?.(e.pointerId); } catch {}
  }
  const p = toLogical(e);

  if (mode === "run" && now() >= deadline) {
    finish(false);
    return;
  }
  if (mode === "finale" && now() >= deadline) {
    finishFinale(false, "60 秒时间耗尽！");
    return;
  }

  const downSlop = e.pointerType === "touch" ? 8 : 2;
  const btn = findButtonAt(p, downSlop);
  if (btn) {
    pointers.set(e.pointerId, { type: "btn", btn });
    return;
  }

  if (mode === "intro" || mode === "ending") return;
  if (mode === "finale" && finaleBrief) return;

  if ((panel === "bag" || panel === "loot") && isPointInBagTray(p)) {
    const bp = toBagCoords(p);
    bagPointerId = e.pointerId;
    const touchRadius = e.pointerType === "touch" ? 36 : 16;
    pack.grab(bp.x, bp.y, touchRadius);
    pointers.set(e.pointerId, { type: "bag" });
    return;
  }

  const isActiveRun = mode === "run" || mode === "finale";
  const view = getView();
  if (isActiveRun && !panel && isMobileHud()) {
    if (p.x >= view.x && p.x <= view.x + view.w && p.y >= view.y && p.y <= view.y + view.h) {
      if (rhythmGame) {
        hitRhythmRing();
        return;
      }
      if (joyPointerId === null) {
        joyPointerId = e.pointerId;
        joy.active = true;
        joy.floating = true;
        joy.originX = p.x;
        joy.originY = p.y;
        joy.knobX = p.x;
        joy.knobY = p.y;
        joy.downX = p.x;
        joy.downY = p.y;
        joy.moved = false;
        joy.vx = 0;
        joy.vy = 0;
        pointers.set(e.pointerId, { type: "joy" });
        return;
      }
    }
  }

  if (isActiveRun && !panel && !isMobileHud() && joyPointerId === null && p.x < MAP_HUD.x - 8 && p.y > 524) {
    joyPointerId = e.pointerId;
    joy.active = true;
    joy.floating = false;
    joy.originX = JOY_CENTER.x;
    joy.originY = JOY_CENTER.y;
    updateJoyFromPoint(p);
    pointers.set(e.pointerId, { type: "joy" });
    return;
  }

  if (isActiveRun && !panel && p.x >= view.x && p.x <= view.x + view.w && p.y >= view.y && p.y <= view.y + view.h) {
    if (rhythmGame) {
      hitRhythmRing();
      return;
    }
    handleWorldTap(p, view);
  }
});

canvas.addEventListener("pointermove", (e) => {
  if (hostedDungeon && pausedAt !== null) return;
  const p = toLogical(e);
  if (!hostedDungeon && e.pointerType === "mouse") {
    const view = getView();
    inputMode = "pc";
    mouseScreen.x = p.x;
    mouseScreen.y = p.y;
    mouseScreen.inside = p.x >= view.x && p.x <= view.x + view.w && p.y >= view.y && p.y <= view.y + view.h;
  }
  if (e.pointerId === joyPointerId) {
    updateJoyFromPoint(p);
  } else if (e.pointerId === bagPointerId && (panel === "bag" || panel === "loot")) {
    const bp = toBagCoords(p);
    pack.move(bp.x, bp.y);
  }
});

function handlePointerEnd(e) {
  if (hostedDungeon && pausedAt !== null) return;
  const info = pointers.get(e.pointerId);
  pointers.delete(e.pointerId);

  if (e.pointerId === joyPointerId) {
    const wasQuickTap = joy.floating && !joy.moved && e.type === "pointerup" && (mode === "run" || mode === "finale") && !panel;
    const tapPt = { x: joy.downX, y: joy.downY };
    resetJoy();
    if (wasQuickTap) handleWorldTap(tapPt, getView());
  }
  if (e.pointerId === bagPointerId) {
    bagPointerId = null;
    if (e.type === "pointerup" && pack.target) {
      const bp = toBagCoords(toLogical(e));
      pack.move(bp.x, bp.y);
    }
    if (e.type === "pointerup" && pack.hoverTrash) {
      const dead = pack.discard();
      if (dead) {
        music.hit("shred");
        const tr = getBagTransform();
        spawnPackDestroyVfx({ x: tr.cx, y: tr.cy + (188 - 365) * tr.scale, color: dead.color, name: dead.name });
        say("已销毁 " + dead.name);
      }
    } else {
      pack.release();
    }
  }
  if (info && info.type === "btn" && e.type === "pointerup") {
    const p = toLogical(e);
    const b = info.btn;
    const upSlop = e.pointerType === "touch" ? 16 : 6;
    if (p.x >= b.x - upSlop && p.y >= b.y - upSlop && p.x <= b.x + b.w + upSlop && p.y <= b.y + b.h + upSlop) {
      b.fn();
    }
  }
}

canvas.addEventListener("pointerup", handlePointerEnd);
canvas.addEventListener("pointercancel", handlePointerEnd);
canvas.addEventListener("pointerleave", () => { mouseScreen.inside = false; });

if (!hostedDungeon) window.addEventListener("keydown", (e) => {
  music.unlock();
  inputMode = "pc";
  const key = e.key.toLowerCase();
  if (["w", "a", "s", "d", "arrowup", "arrowdown", "arrowleft", "arrowright", " ", "tab"].includes(key)) {
    e.preventDefault();
  }
  keys.add(key);

  if (e.repeat) return;
  if (mode === "run" && !panel && !rhythmGame && bunnyTimer > 0) {
    if (key === "w" || key === "arrowup") bunnyQueuedDir = { dx: 0, dy: -1 };
    else if (key === "s" || key === "arrowdown") bunnyQueuedDir = { dx: 0, dy: 1 };
    else if (key === "a" || key === "arrowleft") bunnyQueuedDir = { dx: -1, dy: 0 };
    else if (key === "d" || key === "arrowright") bunnyQueuedDir = { dx: 1, dy: 0 };
  }
  if (mode === "intro") {
    if (key === "escape") skipIntro();
    return;
  }
  if (mode === "ending") {
    if (key === "escape") skipEnding();
    return;
  }
  if (mode === "home" || mode === "end") {
    if (panel) {
      if (key === "escape") panel = "";
    } else if (mode === "home" && (key === "enter" || key === " ")) {
      begin();
    }
    return;
  }
  if (mode !== "run" && mode !== "finale") return;
  if (mode === "finale" && finaleBrief) {
    if (key === " " || key === "enter" || key === "e" || key === "escape") endFinaleBrief(true);
    return;
  }
  if (now() >= deadline) {
    if (mode === "finale") finishFinale(false, "60 秒时间耗尽！");
    else finish(false);
    return;
  }

  if (mode === "run" && (key === "b" || key === "tab")) togglePanel("bag");
  else if (key === "m") toggleLiveOverlay("map");
  else if (key === "escape") {
    if (panel === "loot") closeLootPanel();
    else {
      pack.release();
      if (panel) panel = "";
      else liveOverlay = "";
    }
  } else if (panel === "loot" && (key === "e" || key === " ")) {
    takeAllRevealed(activeContainer);
  } else if (!panel) {
    if (key === "e" || key === " ") interact();
  }
});

window.addEventListener("keyup", (e) => {
  keys.delete(e.key.toLowerCase());
});

window.addEventListener("blur", () => {
  keys.clear();
  resetJoy();
});

if (hostedDungeon) {
  pausedAt = performance.now() / 1000;
  let initialized = false;
  hostedDungeon.game = {
    loadMeta,
    playOpenCue(perfect) { music.hit(perfect ? "perfect" : "pickup"); },
    drawFeedToy(kind, x, y, angle, scale) { toy(kind, x, y, angle, scale); },
    layout: resize,
    mount() {
      if (pausedAt !== null) pausedSeconds += performance.now() / 1000 - pausedAt;
      pausedAt = null;
      if (!initialized) {
        initialized = true;
        inputMode = "touch";
        startIntro();
      }
      resize();
      music.unlock();
    },
    queueFeedLoot(kind) {
      pendingFeedLoot = kind;
    },
    pause() {
      if (pausedAt === null) pausedAt = performance.now() / 1000;
      keys.clear();
      pointers.clear();
      bagPointerId = null;
      resetJoy();
      pack?.release();
      music.suspend();
    },
    render: draw,
    update
  };
} else {
  reset();
  resize();
  intro.start();
  music.start("intro");
  const unlockAudioOnGesture = () => music.unlock();
  window.addEventListener("pointerdown", unlockAudioOnGesture, { capture: true, passive: true });
  window.addEventListener("touchstart", unlockAudioOnGesture, { capture: true, passive: true });
  window.addEventListener("keydown", unlockAudioOnGesture, { capture: true, passive: true });
  last = now();
  canvas.tabIndex = 0;
  canvas.focus?.();
  window.addEventListener("resize", resize);
  requestAnimationFrame(frame);
}
