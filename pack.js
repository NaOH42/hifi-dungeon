"use strict";
// Physics-based Toy Backpack powered by Matter.js (Hi-Fi comic treasure catalog).
const matterEngine = window.springLaneMatter ?? window.Matter;
const treasures = [
  { name: "发条电池", value: 40,  w: 66, h: 34, color: "#ffe14d", shape: "cell",    rarity: 0, rarityLabel: "普通", rarityColor: "#9eb8cc", searchBeats: 2 },
  { name: "弹珠星球", value: 65,  w: 48, h: 48, color: "#ff5c93", shape: "orb",     rarity: 0, rarityLabel: "普通", rarityColor: "#9eb8cc", searchBeats: 2 },
  { name: "弹簧火箭", value: 95,  w: 84, h: 42, color: "#ff5e3a", shape: "rocket",  rarity: 1, rarityLabel: "精良", rarityColor: "#2be4c7", searchBeats: 3 },
  { name: "薄荷磁带", value: 85,  w: 76, h: 48, color: "#2be4c7", shape: "tape",    rarity: 1, rarityLabel: "精良", rarityColor: "#2be4c7", searchBeats: 3 },
  { name: "迷你掌机", value: 120, w: 52, h: 74, color: "#7da2ff", shape: "console", rarity: 2, rarityLabel: "史诗", rarityColor: "#d373ff", searchBeats: 4 },
  { name: "金色扭蛋", value: 260, w: 74, h: 74, color: "#ffd83d", shape: "gold",    rarity: 3, rarityLabel: "传说", rarityColor: "#ffd83d", searchBeats: 6 },
  { name: "霓虹黑胶", value: 150, w: 64, h: 64, color: "#ff3c83", shape: "vinyl",   rarity: 2, rarityLabel: "史诗", rarityColor: "#d373ff", searchBeats: 4 },
  { name: "蹦迪炸弹", value: 210, w: 50, h: 50, color: "#2d3b66", shape: "bomb",    rarity: 2, rarityLabel: "史诗", rarityColor: "#d373ff", searchBeats: 4, trait: "bomb",  traitPeriod: 4, traitDesc: "每4拍炸飞位移" },
  { name: "蓄能水晶", value: 30, maxValue: 270, growStep: 8, w: 52, h: 52, color: "#2be4c7", shape: "crystal", rarity: 2, rarityLabel: "史诗", rarityColor: "#d373ff", searchBeats: 4, trait: "grow",  traitPeriod: 2, traitDesc: "每2拍闪光+8分" },
  { name: "疾风滑板", value: 115, w: 78, h: 34, color: "#2be4c7", shape: "board",   rarity: 1, rarityLabel: "精良", rarityColor: "#2be4c7", searchBeats: 3, trait: "boost", traitPeriod: 2, traitDesc: "每2拍节拍加速" },
  { name: "弹簧节拍蛙", value: 145, w: 52, h: 46, color: "#5df29a", shape: "frog",  rarity: 1, rarityLabel: "精良", rarityColor: "#2be4c7", searchBeats: 3, trait: "hop",   traitPeriod: 3, traitDesc: "每3拍箱内乱跳" },
  { name: "鎏金节拍钟", value: 240, w: 66, h: 66, color: "#ffd83d", shape: "clock", rarity: 3, rarityLabel: "传说", rarityColor: "#ffd83d", searchBeats: 6, trait: "clock", traitPeriod: 8, traitDesc: "每8拍续命+1s" }
];

function makeCirclePoly(cx, cy, r, sides = 18) {
  return Array.from({ length: sides }, (_, i) => {
    const a = (i / sides) * Math.PI * 2;
    return [Math.round(cx + Math.cos(a) * r), Math.round(cy + Math.sin(a) * r)];
  });
}

function polyBounds(poly) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const [x, y] of poly) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return { minX, maxX, minY, maxY };
}

function pointInPoly(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    const hit = (yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / ((yj - yi) || 1e-9) + xi;
    if (hit) inside = !inside;
  }
  return inside;
}

const PACK_SHAPES = [
  {
    id: "slim",
    name: "窄口竖袋",
    cost: 0,
    accent: "#ff5e3a",
    capTag: "初始窄袋",
    desc: "窄窄的小竖袋 · 只能竖着塞货",
    poly: [[146, 269], [274, 269], [260, 461], [160, 461]]
  },
  {
    id: "strip",
    name: "长条笔袋",
    cost: 280,
    accent: "#ff8f3a",
    capTag: "容量 +39%",
    desc: "细长条状笔袋 · 横排顺滑塞满",
    poly: [[56, 317], [364, 317], [374, 331], [374, 399], [364, 413], [56, 413], [46, 399], [46, 331]]
  },
  {
    id: "triangle",
    name: "三角斜挎包",
    cost: 650,
    accent: "#2be4c7",
    capTag: "容量 +57%",
    desc: "三角斜挎包 · 底宽顶尖靠重力堆叠",
    poly: [[210, 254], [372, 466], [48, 466]]
  },
  {
    id: "circle",
    name: "圆滚滚鼓包",
    cost: 1200,
    accent: "#5b9bff",
    capTag: "容量 +80%",
    desc: "大号圆鼓包 · 晃动旋转滚落整理",
    poly: makeCirclePoly(210, 365, 112, 18),
    circle: { cx: 210, cy: 365, r: 112 }
  },
  {
    id: "hex",
    name: "鎏金八边宝库",
    cost: 2000,
    accent: "#ffd83d",
    capTag: "容量 +183%",
    desc: "超大鎏金八边宝库 · 满载连金无压力",
    poly: [[102, 258], [318, 258], [374, 332], [374, 398], [318, 472], [102, 472], [46, 398], [46, 332]]
  }
];
for (const sh of PACK_SHAPES) sh.cavity = polyBounds(sh.poly);

const PACK_TRASH = { x: 78, y: 158, w: 264, h: 60 };

class ToyPack {
  constructor(shapeId = "slim") {
    const { Engine, Bodies, Body, Composite } = matterEngine;
    this.engine = Engine.create({ positionIterations: 8, velocityIterations: 6 });
    this.engine.gravity.y = 1.05;
    this.shape = PACK_SHAPES.find((s) => s.id === shapeId) || PACK_SHAPES[0];
    const poly = this.shape.poly;
    const wallT = 36;
    const partOpt = { friction: 0.42, restitution: 0.28 };
    const parts = [];
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const dx = b[0] - a[0], dy = b[1] - a[1];
      const len = Math.hypot(dx, dy);
      if (len < 1) continue;
      // Clockwise polygon in +Y-down screen coords: outward normal is (dy / len, -dx / len)
      const nx = dy / len, ny = -dx / len;
      const mx = (a[0] + b[0]) * 0.5 + nx * (wallT * 0.5);
      const my = (a[1] + b[1]) * 0.5 + ny * (wallT * 0.5);
      parts.push(Bodies.rectangle(mx, my, len + wallT * 1.4, wallT, {
        ...partOpt,
        angle: Math.atan2(dy, dx)
      }));
    }
    this.shell = Body.create({ parts, isStatic: true });
    this.shellOrigin = { x: this.shell.position.x, y: this.shell.position.y };
    Composite.add(this.engine.world, this.shell);
    this.items = [];
    this.rotation = 0;
    this.shakeX = 0;
    this.shakeY = 0;
    this.wave = 0;
    this.sign = 1;
    this.target = null;
    this.selected = null;
    this.dragPos = null;
    this.hoverTrash = false;
    this.acc = 0;
    this.audible = false;
    matterEngine.Events.on(this.engine, "collisionStart", (ev) => {
      const hit = ev.pairs.find((p) => p.bodyA.speed + p.bodyB.speed > 2.6);
      if (hit && this.audible) music.hit("rattle");
    });
  }

  add(kind) {
    const spec = treasures[kind];
    const c = this.shape.cavity;
    const poly = this.shape.poly;
    const opt = { density: 0.0015, friction: 0.42, frictionAir: 0.025, restitution: 0.17, slop: 0.65 };
    const round = spec.shape === "orb" || spec.shape === "gold" || spec.shape === "vinyl" || spec.shape === "bomb" || spec.shape === "clock";
    const body = round
      ? matterEngine.Bodies.circle(0, 0, spec.w * 0.47, opt)
      : matterEngine.Bodies.rectangle(0, 0, spec.w - 3, spec.h - 3, { ...opt, chamfer: { radius: 7 } });
    for (const angle of [0, Math.PI / 2]) {
      matterEngine.Body.setAngle(body, angle);
      for (let y = c.minY + 10; y <= c.maxY - 10; y += 8) {
        for (let x = c.minX + 12; x <= c.maxX - 12; x += 8) {
          if (!pointInPoly(x, y, poly)) continue;
          matterEngine.Body.setPosition(body, { x, y });
          if (body.bounds.min.y < c.minY + 2 || body.bounds.max.y > c.maxY - 2 || body.bounds.min.x < c.minX + 2 || body.bounds.max.x > c.maxX - 2) continue;
          if (matterEngine.Query.collides(body, [this.shell, ...this.items]).length) continue;
          body.kind = kind;
          body.curValue = spec.value;
          body.flash = 0;
          body.beatAge = 0;
          this.items.push(body);
          matterEngine.Composite.add(this.engine.world, body);
          return true;
        }
      }
    }
    return false;
  }

  containsPoint(x, y) {
    return pointInPoly(x, y, this.shape.poly);
  }

  itemValue(body) {
    if (!body) return 0;
    return typeof body.curValue === "number" ? body.curValue : treasures[body.kind].value;
  }

  grab(x, y, touchRadius = 16) {
    let body = matterEngine.Query.point(this.items, { x, y }).pop();
    const exact = Boolean(body);
    if (!body && touchRadius > 0) {
      let bestDist = touchRadius;
      let bestCenter = Infinity;
      for (const b of this.items) {
        const dx = Math.max(b.bounds.min.x - x, 0, x - b.bounds.max.x);
        const dy = Math.max(b.bounds.min.y - y, 0, y - b.bounds.max.y);
        const d = Math.hypot(dx, dy);
        const dc = Math.hypot(b.position.x - x, b.position.y - y);
        if (d < bestDist || (d === bestDist && dc < bestCenter)) {
          bestDist = d;
          bestCenter = dc;
          body = b;
        }
      }
    }
    if (!body) return false;
    this.release();
    this.selected = body;
    this.dragPos = { x, y };
    this.hoverTrash = false;
    const attach = exact
      ? { x: x - body.position.x, y: y - body.position.y }
      : { x: (x - body.position.x) * 0.25, y: (y - body.position.y) * 0.25 };
    this.target = matterEngine.Constraint.create({
      pointA: { x, y },
      bodyB: body,
      pointB: attach,
      length: 0,
      stiffness: exact ? 0.22 : 0.26,
      damping: 0.16
    });
    matterEngine.Composite.add(this.engine.world, this.target);
    return true;
  }

  move(x, y) {
    if (!this.target) return;
    const c = this.shape.cavity;
    const poly = this.shape.poly;
    this.dragPos = { x, y };
    const trash = PACK_TRASH;
    this.hoverTrash = x >= trash.x && x <= trash.x + trash.w && y >= trash.y && y <= trash.y + trash.h;
    let tx = Math.max(c.minX + 6, Math.min(c.maxX - 6, x));
    let ty = Math.max(c.minY + 6, Math.min(c.maxY - 6, y));
    if (!pointInPoly(tx, ty, poly)) {
      const cx = (c.minX + c.maxX) * 0.5, cy = (c.minY + c.maxY) * 0.5;
      for (let s = 1; s <= 12; s++) {
        const t = s / 12;
        const nx = tx + (cx - tx) * t;
        const ny = ty + (cy - ty) * t;
        if (pointInPoly(nx, ny, poly)) {
          tx = nx;
          ty = ny;
          break;
        }
      }
    }
    this.target.pointA = { x: tx, y: ty };
  }

  release() {
    if (this.target) matterEngine.Composite.remove(this.engine.world, this.target);
    this.target = null;
    this.dragPos = null;
    this.hoverTrash = false;
  }

  discard() {
    if (!this.selected) return null;
    const spec = treasures[this.selected.kind];
    const info = {
      x: this.selected.position.x,
      y: this.selected.position.y,
      color: spec.color,
      name: spec.name,
      value: this.itemValue(this.selected)
    };
    this.release();
    matterEngine.Composite.remove(this.engine.world, this.selected);
    this.items = this.items.filter((b) => b !== this.selected);
    this.selected = null;
    return info;
  }

  shake() {
    this.release();
    this.wave = 0.95;
    this.sign = this.sign === 1 ? -1 : 1;
    for (const body of this.items) {
      const vx = this.sign * (4.5 + Math.random() * 3.0);
      const vy = -(3.5 + Math.random() * 3.0);
      matterEngine.Body.setVelocity(body, { x: vx, y: vy });
      matterEngine.Body.setAngularVelocity(body, (Math.random() - 0.5) * 0.28);
    }
  }

  onBeat(beatIdx) {
    const events = [];
    let clockFired = false;
    for (const b of this.items) {
      const spec = treasures[b.kind];
      if (!spec || !spec.trait) continue;
      b.beatAge = (b.beatAge || 0) + 1;

      if (spec.trait === "bomb") {
        if (b.beatAge % 4 === 3) {
          b.flash = Math.max(b.flash || 0, 0.55);
        } else if (b.beatAge % 4 === 0) {
          b.flash = 1.0;
          for (const other of this.items) {
            if (other === b) continue;
            const dx = other.position.x - b.position.x;
            const dy = other.position.y - b.position.y;
            const d = Math.hypot(dx, dy) || 1;
            const mag = Math.min(5.5, 2.2 + 120 / Math.max(24, d));
            matterEngine.Body.setVelocity(other, {
              x: Math.max(-5.5, Math.min(5.5, (dx / d) * mag)),
              y: Math.max(-5.5, Math.min(5.5, (dy / d) * mag - 2.0))
            });
          }
          matterEngine.Body.setVelocity(b, {
            x: (Math.random() - 0.5) * 3.0,
            y: -2.8
          });
          events.push({ type: "bomb", body: b });
        }
      } else if (spec.trait === "grow") {
        if (b.beatAge % 2 === 0) {
          if (b.curValue < spec.maxValue) {
            b.curValue = Math.min(spec.maxValue, b.curValue + spec.growStep);
            b.flash = 1.0;
            events.push({ type: "grow", body: b, delta: spec.growStep, value: b.curValue, maxed: b.curValue >= spec.maxValue });
          } else if (b.beatAge % 4 === 0) {
            b.flash = 0.45;
          }
        }
      } else if (spec.trait === "boost") {
        if (b.beatAge % 2 === 0) {
          b.flash = 0.85;
          events.push({ type: "boost", body: b });
        }
      } else if (spec.trait === "hop") {
        if (b.beatAge % 3 === 0) {
          b.flash = 1.0;
          matterEngine.Body.setVelocity(b, {
            x: (Math.random() - 0.5) * 6.5,
            y: -(5.5 + Math.random() * 2.0)
          });
          matterEngine.Body.setAngularVelocity(b, (Math.random() - 0.5) * 0.35);
          events.push({ type: "hop", body: b });
        }
      } else if (spec.trait === "clock") {
        if (b.beatAge % 8 === 0) {
          b.flash = 1.0;
          if (!clockFired) {
            clockFired = true;
            events.push({ type: "clock", body: b, bonusSec: 1 });
          }
        }
      }
    }
    return events;
  }

  update(dt) {
    for (const b of this.items) {
      b.flash = Math.max(0, (b.flash || 0) - dt * 2.4);
    }
    this.acc += Math.min(dt, 0.08);
    while (this.acc >= 1 / 120) {
      this.acc -= 1 / 120;
      this.wave = Math.max(0, this.wave - 1 / 120);
      if (this.wave > 0) {
        const phase = 0.95 - this.wave;
        const tilt = Math.sin(phase * 18) * this.wave * 0.56 * this.sign;
        const sx = Math.sin(phase * 26) * this.wave * 15 * this.sign;
        const sy = Math.abs(Math.cos(phase * 22)) * -this.wave * 11;
        matterEngine.Body.setPosition(this.shell, { x: this.shellOrigin.x + sx, y: this.shellOrigin.y + sy });
        matterEngine.Body.setAngle(this.shell, tilt);
        this.rotation = tilt;
        this.shakeX = sx;
        this.shakeY = sy;
      } else if (this.rotation !== 0 || this.shakeX !== 0 || this.shakeY !== 0) {
        matterEngine.Body.setPosition(this.shell, { x: this.shellOrigin.x, y: this.shellOrigin.y });
        matterEngine.Body.setAngle(this.shell, 0);
        this.rotation = 0;
        this.shakeX = 0;
        this.shakeY = 0;
      }
      if (this.items.length > 0) matterEngine.Engine.update(this.engine, 1000 / 120);
    }
  }

  get score() {
    return this.items.reduce((s, b) => s + this.itemValue(b), 0);
  }
}
