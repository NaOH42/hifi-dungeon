"use strict";
// Procedural 32-bar, 4-section funk-rock rhythm engine + JSON/MIDI track loader + BGM stem-override cues.
const music = (() => {
  let ctx, bus, next = 0, tick = 0, bpm = 120, on = false, muted = false, lastRattle = -2;
  let beatAnchors = []; // [{ beat, time, nextTime }]
  let fallbackBeat = 0;
  let scoreHype = 0, hypeEnergy = 0;
  let tempoScale = 1.0, targetTempoScale = 1.0;
  let modeName = "menu";
  let buildTick = 0;
  let runStartTick = 0;
  let runBlend = 1;
  let activeCue = null; // { kind: "pylon" | "rhythm" | "search", startBeat, endBeat, seq?, countBeats?, onStep?, firedMask, chain?, goldStreak? }
  let duckMelodyUntilBeat = -1;
  let customTrack = null; // Optional { bpm, lengthBeats, events: [{ beat, instr, note, gain }] }
  const cache = new Map();

  // 4-bar chord progression (Em9 -> Cmaj7 -> Am9 -> B7#9) in MIDI roots
  const chordRoots = [40, 40, 36, 36, 33, 33, 35, 35];
  const chordStabs = [
    [64, 67, 71, 74], // Em9
    [64, 67, 71, 74],
    [60, 64, 67, 71], // Cmaj7
    [60, 64, 67, 71],
    [57, 60, 64, 67], // Am9
    [57, 60, 64, 67],
    [59, 63, 66, 74], // B7#9
    [59, 63, 66, 74]
  ];
  const melA = [0, 3, 7, 10, 12, 10, 7, 3];
  const melB = [12, 14, 15, 19, 15, 14, 12, 10];
  const melD = [12, 15, 19, 22, 24, 19, 15, 12];
  const stacNotes = [0, 3, 7, 10, 12, 15, 19, 15];
  // Flat, dry, mischievously quirky single-track sneaky cartoon bassoon/pizzicato loop (32 x 16th steps)
  const introLine = [
    52, null, null, 55, 58, null, 57, null,
    55, null, 54, null, 52, null, 47, null,
    52, null, 55, null, 59, null, 58, 57,
    55, null, 54, null, 52, null, null, 47
  ];
  // Pylon voices locked to E-minor pentatonic (E5, A5, D6)
  const PYLON_NOTES = [76, 81, 86];

  function init() {
    try {
      if (!ctx) {
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        bus = ctx.createGain();
        bus.gain.value = muted ? 0 : 0.62;
        const limiter = ctx.createDynamicsCompressor();
        limiter.threshold.value = -10;
        limiter.ratio.value = 6;
        bus.connect(limiter);
        limiter.connect(ctx.destination);
      }
      if (ctx.state === "suspended") ctx.resume().catch(() => {});
    } catch {}
  }

  function playFinaleSynth(type, param = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    if (type === "sniperReload") {
      // Snappy ~0.23s mechanical bolt action ("咔-哧!")
      play("mechClick", 96, t, 0.72);
      play("mechSlide", 84, t + 0.025, 0.55);
      play("mechClick", 103, t + 0.095, 0.88);
      play("mechClick", 88, t + 0.100, 0.65);
      play("hat", 0, t + 0.095, 0.34);
    } else if (type === "sniperAim") {
      const note = 84 + Math.min(4, param) * 2;
      play("chime", note, t, 0.24);
      play("tap", note + 4, t, 0.14);
    } else if (type === "sniperLock") {
      play("stac", 93, t, 0.42);
      play("stac", 98, t + 0.09, 0.44);
      play("zap", 74, t + 0.02, 0.22);
    } else if (type === "sniperFire") {
      play("kick", 0, t, 0.92);
      play("snare", 0, t, 0.78);
      play("zap", 48, t, 0.56);
      play("crash", 0, t + 0.01, 0.45);
    } else if (type === "henchAlert") {
      play("chime", 76, t, 0.36);
      play("chime", 88, t + 0.055, 0.44);
      play("brass", 64, t, 0.26);
    } else if (type === "henchStun") {
      play("tom", 52, t, 0.62);
      play("kick", 0, t, 0.50);
      [88, 83, 79, 74].forEach((n, i) => play("chime", n, t + 0.06 + i * 0.06, 0.28));
    } else if (type === "genHit") {
      const p = Math.min(8, Math.max(0, param));
      play("tap", 74 + p * 2, t, 0.36);
      play("pluck", 64 + p * 2, t + 0.02, 0.30);
      play("chime", 76 + p * 2, t + 0.03, 0.32);
    } else if (type === "genBackfire") {
      play("zap", 44, t, 0.62);
      play("snare", 0, t, 0.56);
      play("hat", 0, t + 0.05, 0.34);
      play("zap", 62, t + 0.09, 0.42);
      play("bass", 36, t, 0.58);
    } else if (type === "shieldUp") {
      play("pluck", 64, t, 0.34);
      [76, 83, 88, 95].forEach((n, i) => play("chime", n, t + i * 0.042, 0.34));
    } else if (type === "shieldBreak") {
      play("kick", 0, t, 0.88);
      play("snare", 0, t + 0.01, 0.62);
      play("zap", 76, t, 0.48);
      play("chime", 95, t + 0.03, 0.38);
      play("chime", 88, t + 0.08, 0.30);
    } else if (type === "mechaAssemble") {
      play("kick", 0, t, 0.72);
      play("tom", 46, t + 0.08, 0.58);
      [52, 59, 64, 71].forEach((n, i) => play("brass", n, t + 0.14 + i * 0.09, 0.26));
      play("crash", 0, t + 0.46, 0.38);
    } else if (type === "mechaPunch") {
      play("kick", 0, t, 0.90);
      play("snare", 0, t + 0.01, 0.72);
      play("brass", 52 + (param % 3) * 3, t, 0.34);
      play("crash", 0, t + 0.02, 0.34);
    }
  }

  function sample(name, note) {
    const key = name + "/" + note;
    if (cache.has(key)) return cache.get(key);
    const sr = 24000;
    const f = 440 * Math.pow(2, (note - 69) / 12);
    const isString = name === "bass" || name === "pluck" || name === "lead" || name === "chime" || name === "brass";
    const duration =
      name === "crash" ? 0.62 :
      name === "brass" ? 0.44 :
      isString ? 0.65 :
      name === "stac" ? 0.14 :
      name === "sneak" ? 0.20 :
      name === "kick" ? 0.34 :
      name === "tom" ? 0.26 :
      name === "snare" || name === "clap" ? 0.22 :
      name === "mechClick" ? 0.09 :
      name === "mechSlide" ? 0.11 :
      name === "zap" ? 0.28 : 0.16;

    const b = ctx.createBuffer(1, Math.ceil(duration * sr), sr);
    const a = b.getChannelData(0);
    const delay = new Float32Array(Math.max(2, Math.round(sr / Math.max(30, f) - 0.5)));
    for (let i = 0; i < delay.length; i++) delay[i] = Math.random() * 2 - 1;
    let prev = 0, lp = 0;

    for (let i = 0; i < a.length; i++) {
      const t = i / sr;
      const n = Math.random() * 2 - 1;
      let v = 0;

      if (isString) {
        const k = i % delay.length;
        const val = delay[k];
        delay[k] = 0.496 * (val + delay[(k + 1) % delay.length]);
        lp += 0.24 * (val - lp);
        if (name === "bass") {
          v = (Math.tanh(lp * 2.7) * 0.78 + Math.sin(t * f * 6.283) * 0.36) * Math.exp(-t * 4.8);
        } else if (name === "brass") {
          const saw = ((t * f) % 1) * 2 - 1;
          const saw2 = ((t * f * 1.005) % 1) * 2 - 1;
          const env = Math.min(1, t * 85) * Math.exp(-t * 5.6);
          v = Math.tanh((saw + saw2) * 0.65 + Math.sin(t * f * 6.283) * 0.35) * env;
        } else if (name === "chime") {
          v = (Math.sin(t * f * 6.283) * 0.72 + Math.sin(t * f * 12.566) * 0.28 + val * 0.24) * Math.exp(-t * 5.2);
        } else if (name === "lead") {
          v = (val * 0.68 + Math.tanh(Math.sin(t * f * 6.283) * 2.2) * 0.46) * Math.exp(-t * 5.0);
        } else {
          v = (val * 0.85 + Math.sin(t * f * 12.566) * 0.2) * Math.exp(-t * 11.5);
        }
        v *= Math.min(1, t * 420);
      } else if (name === "kick") {
        v = Math.sin(6.283 * (54 * t + 3.6 * (1 - Math.exp(-48 * t)))) * Math.exp(-11.5 * t) + n * 0.14 * Math.exp(-95 * t);
      } else if (name === "tom") {
        const tf = f * (1 + 0.55 * Math.exp(-26 * t));
        v = Math.sin(6.283 * tf * t) * Math.exp(-10.5 * t) + n * 0.08 * Math.exp(-60 * t);
      } else if (name === "snare") {
        v = (n * 0.78 + Math.sin(t * 1240) * 0.34) * Math.exp(-18 * t);
      } else if (name === "clap") {
        const burst = (t < 0.012 || (t > 0.022 && t < 0.036) || t > 0.044) ? 1 : 0.25;
        v = n * burst * 0.78 * Math.exp(-15 * t);
      } else if (name === "crash") {
        v = (n - prev * 0.6) * 0.65 * Math.exp(-5.5 * t) + Math.sin(t * 3400) * 0.08 * Math.exp(-14 * t);
      } else if (name === "hat") {
        v = (n - prev) * 0.48 * Math.exp(-48 * t);
      } else if (name === "zap") {
        const sweep = f * (1.2 - t * 2.2);
        v = (Math.sign(Math.sin(t * sweep * 6.283)) * 0.45 + n * 0.32) * Math.exp(-t * 10);
      } else if (name === "stac") {
        const env = Math.min(1, t * 520) * Math.exp(-t * 25);
        v = (Math.sin(t * f * 6.283) * 0.58 + Math.tanh(Math.sin(t * f * 6.283) * 2.6) * 0.28 + Math.sin(t * f * 12.566) * 0.20) * env;
      } else if (name === "sneak") {
        const env = Math.min(1, t * 280) * Math.exp(-t * 14);
        const tri = 1 - 4 * Math.abs(((t * f + 0.25) % 1) - 0.5);
        v = (tri * 0.68 + Math.sin(t * f * 18.85) * 0.28 + Math.sin(t * f * 6.283) * 0.24) * env;
      } else if (name === "mechClick") {
        const noise = (n - prev) * 0.65 * Math.exp(-85 * t);
        const ring = (Math.sin(t * f * 6.283) * 0.42 + Math.sin(t * f * 1.61 * 6.283) * 0.34 + Math.sin(t * f * 2.47 * 6.283) * 0.24) * Math.exp(-48 * t);
        v = noise + ring;
      } else if (name === "mechSlide") {
        v = (n - prev * 0.7) * 0.52 * Math.sin(t * 2800) * Math.exp(-26 * t) + Math.sin(t * f * 6.283) * 0.30 * Math.exp(-32 * t);
      } else {
        v = (Math.sin(t * f * 6.283) + 0.4 * Math.sin(t * f * 14.1) + 0.22 * Math.sin(t * f * 25.1)) * Math.exp(-30 * t);
      }
      prev = n;
      a[i] = v * Math.min(1, (duration - t) * 75);
    }
    cache.set(key, b);
    return b;
  }

  function play(name, n, when, gain) {
    if (!ctx || muted) return;
    const s = ctx.createBufferSource();
    const g = ctx.createGain();
    s.buffer = sample(name, n);
    if (s.playbackRate && tempoScale < 0.94) {
      s.playbackRate.value = Math.max(0.76, 0.76 + (tempoScale - 0.55) * 0.62);
    }
    g.gain.value = gain;
    s.connect(g);
    g.connect(bus);
    s.onended = () => { s.disconnect(); g.disconnect(); };
    s.start(when);
  }

  function getBeatPos() {
    if (!on) return (performance.now() / 1000) * 2.0;
    if (ctx && ctx.state === "running" && beatAnchors.length) {
      const t = ctx.currentTime;
      let anchor = beatAnchors[0];
      for (let i = beatAnchors.length - 1; i >= 0; i--) {
        if (beatAnchors[i].time <= t) {
          anchor = beatAnchors[i];
          break;
        }
      }
      const dur = Math.max(0.15, anchor.nextTime - anchor.time);
      return Math.max(0, anchor.beat + (t - anchor.time) / dur);
    }
    return fallbackBeat;
  }

  function isMelodyOverriddenAt(tickBeatPos) {
    if (tickBeatPos < duckMelodyUntilBeat) return true;
    if (activeCue && tickBeatPos >= activeCue.startBeat - 0.05 && tickBeatPos <= activeCue.endBeat) {
      return true;
    }
    return false;
  }

  function scheduleCueAtQuarterBeat(quarterBeat, when) {
    if (!activeCue) return;
    const rel = quarterBeat - activeCue.startBeat;
    if (activeCue.kind === "pylon") {
      if (rel >= 0 && rel < activeCue.seq.length) {
        const pid = activeCue.seq[rel];
        const note = PYLON_NOTES[pid % PYLON_NOTES.length];
        play("chime", note, when, 0.44);
        play("pluck", note - 12, when, 0.24);
      }
    } else if (activeCue.kind === "rhythm") {
      if (rel >= 0 && rel < activeCue.countBeats) {
        const ticks = [76, 79, 83]; // E5, G5, B5
        play("chime", ticks[rel % ticks.length], when, 0.32);
        play("tap", ticks[rel % ticks.length], when, 0.16);
      } else if (rel === activeCue.countBeats) {
        // Target HIT beat accent!
        play("chime", 88, when, 0.42);
        play("chime", 83, when, 0.28);
      }
    }
  }

  function scheduleIntroStep(tickIdx, when) {
    // Slower, quirky, drumless base stem built on the EXACT main-theme chords & melA!
    const s = tickIdx % 16;
    const bar = Math.floor(tickIdx / 16) % 8;
    const progIdx = (bar % 4) * 2 + (s >= 8 ? 1 : 0);
    const r = chordRoots[progIdx];
    const chord = chordStabs[progIdx];

    if (s === 0 || s === 8) play("sneak", r + 12, when, 0.34);
    else if (s === 14) play("sneak", r + 10, when, 0.22);

    if (s === 2 || s === 9) {
      chord.slice(0, 2).forEach((n, i) => play("pluck", n, when + i * 0.008, 0.11));
    }
    if ([0, 6, 11].includes(s)) {
      play("sneak", r + 24 + melA[(bar + (s === 6 ? 2 : s === 11 ? 4 : 0)) % melA.length], when, 0.16);
    }
  }

  function scheduleIntroBuildStep(tickIdx, bt, when) {
    // Preserves tickIdx chord/bar continuity while layering drums -> bass -> pluck -> lead smoothly!
    const s = tickIdx % 16;
    const bar = Math.floor(tickIdx / 16) % 8;
    const progIdx = (bar % 4) * 2 + (s >= 8 ? 1 : 0);
    const r = chordRoots[progIdx];
    const chord = chordStabs[progIdx];
    const stageBar = Math.floor(bt / 16);

    if (stageBar === 0) {
      // Bar 0: base motif continues + Kick heartbeat enters -> Hat joins halfway
      if (s === 0 || s === 4 || s === 8 || s === 12) {
        play("kick", 0, when, 0.40 + (bt / 15) * 0.16);
      }
      if (bt >= 8 && (s === 10 || s === 14)) {
        play("hat", 0, when + 0.008, 0.10);
      }
      if (s === 0 || s === 8) {
        play("sneak", r + 12, when, 0.24);
        play("bass", r, when, 0.24);
      }
      if (s === 2 || s === 9) {
        chord.slice(0, 2).forEach((n, i) => play("pluck", n, when + i * 0.008, 0.12));
      }
      return;
    }

    // Bar 1+: full Menu drum groove + warm Bassline + Plucks
    if (s === 0 || s === 10) play("kick", 0, when, 0.56);
    if (s === 4 || s === 12) play("snare", 0, when, 0.24);
    if (s % 4 === 2) play("hat", 0, when + 0.008, 0.13);
    if (s === 0 || s === 8) play("bass", r, when, stageBar === 1 ? 0.44 : 0.54);
    if (s === 2 || s === 9) {
      chord.slice(0, 2).forEach((n, i) => play("pluck", n, when + i * 0.008, 0.14));
    }

    if (stageBar >= 2) {
      // Bar 2: Lead motif wakes in + subtle snare pickup seamlessly into full Menu
      if ([0, 6, 11].includes(s)) {
        const gain = 0.08 + ((bt - 32) / 15) * 0.05;
        play("lead", r + 24 + melA[(bar + (s === 6 ? 2 : s === 11 ? 4 : 0)) % melA.length], when, gain);
      }
      if (s === 14) play("snare", 0, when, 0.20);
      if (s === 15) play("snare", 0, when, 0.28);
    }
  }

  function scheduleFinaleStep(tickIdx, when, left, intensity = 0) {
    // High-tension stealth-boss heist groove (Em -> F -> Dm -> B7#9) locked to exact 4/4 beats
    const s = tickIdx % 16;
    const bar = Math.floor(tickIdx / 16) % 8;
    const bossRoots = [40, 40, 41, 41, 38, 38, 35, 35];
    const bossChords = [
      [64, 67, 71, 76], // Em
      [64, 67, 71, 76],
      [65, 69, 72, 76], // Fmaj7
      [65, 69, 72, 76],
      [62, 65, 69, 74], // Dm
      [62, 65, 69, 74],
      [59, 63, 66, 74], // B7#9
      [59, 63, 66, 74]
    ];
    const progIdx = (bar % 4) * 2 + (s >= 8 ? 1 : 0);
    const r = bossRoots[progIdx];
    const chord = bossChords[progIdx];

    if (s === 0 || s === 6 || s === 10 || (intensity >= 2 && s === 14)) {
      play("kick", 0, when, 0.74);
    }
    if (s === 4 || s === 12) {
      play("snare", 0, when, 0.42);
      if (intensity >= 1) play("clap", 0, when + 0.004, 0.22);
    }
    if (s % 2 === 0 || (intensity >= 2 && s % 2 === 1)) {
      play("hat", 0, when + (s % 2 ? 0.008 : 0), s % 4 === 0 ? 0.18 : 0.10);
    }
    if ([0, 2, 4, 6, 8, 10, 12, 14].includes(s)) {
      const oct = s === 6 || s === 14 ? 12 : 0;
      play("bass", r + oct, when, s % 4 === 0 ? 0.72 : 0.44);
    }
    if (s === 0 || (intensity >= 1 && s === 6) || (intensity >= 3 && s === 10)) {
      chord.slice(0, 3).forEach((n, i) => play("brass", n, when + i * 0.006, 0.11 + intensity * 0.015));
    }
    if ([2, 9, 14].includes(s)) {
      play("pluck", chord[s === 2 ? 0 : s === 9 ? 2 : 1], when, 0.17);
    }
    if (intensity >= 1 && [3, 5, 11, 13, 15].includes(s)) {
      play("stac", chord[(bar + s) % chord.length] + 12, when, 0.14 + intensity * 0.015);
    }
    if (s === 0 && bar % 4 === 0 && intensity >= 2) {
      play("crash", 0, when, 0.20);
    }
  }

  function scheduleEndingStep(tickIdx, when, endT = 0) {
    // Seamless 120 BPM 5-cut Mecha Ending BGM continuing straight from Finale's live beat grid & E-minor key!
    const s = tickIdx % 16;
    const bar = Math.floor(tickIdx / 16) % 8;
    const progIdx = (bar % 4) * 2 + (s >= 8 ? 1 : 0);

    if (endT < 2.0) {
      // Cut 1 (0.0-2.0s): Continues Finale Boss groove directly into Control Room confrontation
      scheduleFinaleStep(tickIdx, when, 60, 2);
      return;
    }

    const r = chordRoots[progIdx];
    const chord = chordStabs[progIdx];

    if (endT < 4.4) {
      // Cut 2 (2.0-4.4s): Magnetic Overdrive Riser! 4-on-floor Kick + Snare roll + Rising E-minor arpeggio
      const kRamp = Math.min(1, (endT - 2.0) / 2.4);
      if (s % 4 === 0) play("kick", 0, when, 0.72 + 0.14 * kRamp);
      if (endT >= 3.5 ? true : s % 2 === 0) {
        play("snare", 0, when, 0.24 + 0.30 * kRamp);
      }
      if (s % 2 === 1) play("hat", 0, when, 0.14);
      if (s === 0 || s === 4 || s === 8 || s === 12) play("bass", r, when, 0.68);
      const climb = Math.floor(kRamp * 12);
      const arpNotes = [64, 67, 71, 76, 79, 83, 88, 91];
      const note = Math.min(102, arpNotes[s % arpNotes.length] + climb);
      play("pluck", note - 12, when, 0.20 + 0.06 * kRamp);
      if (s % 2 === 0) play("chime", note, when + 0.004, 0.18 + 0.10 * kRamp);
      if (endT >= 3.6 && s % 4 === 0) {
        chord.forEach((n, i) => play("brass", n, when + i * 0.005, 0.14));
      }
      return;
    }

    if (endT < 7.6) {
      // Cut 3 (4.4-7.6s): Heroic Scrap-Mecha Assembly Drop! Main-theme Em9->Cmaj7->Am9->B7#9 full fanfare
      if (s === 0 && bar % 2 === 0) play("crash", 0, when, 0.28);
      if (s === 0 || s === 6 || s === 10) play("kick", 0, when, 0.80);
      if (s === 4 || s === 12) {
        play("snare", 0, when, 0.44);
        play("clap", 0, when + 0.004, 0.26);
      }
      play("hat", 0, when + (s % 2 ? 0.008 : 0), s % 4 === 0 ? 0.20 : 0.11);
      if ([0, 3, 7, 10, 14].includes(s)) {
        play("bass", r + (s === 14 ? 12 : 0), when, 0.76);
      }
      if (s === 0 || s === 6 || s === 11) {
        chord.forEach((n, i) => play("brass", n, when + i * 0.006, 0.16));
      }
      if (s === 2 || s === 9 || s === 14) {
        chord.slice(0, 3).forEach((n, i) => play("pluck", n, when + i * 0.008, 0.18));
      }
      if ([0, 2, 6, 8, 11, 14].includes(s)) {
        const ln = r + 24 + melD[(bar + s) % melD.length];
        play("lead", ln, when, 0.22);
        if (s === 0 || s === 6) play("chime", Math.min(102, ln + 12), when + 0.005, 0.14);
      }
      return;
    }

    if (endT < 10.8) {
      // Cut 4 (7.6-10.8s): High-octane Anime Punch Beatdown Climax!
      if (s === 0 && bar % 2 === 0) play("crash", 0, when, 0.26);
      if ([0, 3, 6, 10, 14].includes(s)) play("kick", 0, when, 0.82);
      if (s === 4 || s === 12 || (endT >= 9.8 && s >= 12)) {
        play(s === 13 || s === 14 ? "tom" : "snare", s === 13 ? 54 : 49, when, 0.48);
        if (s === 4 || s === 12) play("clap", 0, when + 0.004, 0.28);
      }
      play("hat", 0, when + (s % 2 ? 0.008 : 0), 0.15);
      if ([0, 3, 7, 10, 14].includes(s)) play("bass", r + (s === 7 || s === 14 ? 12 : 0), when, 0.76);
      if (s === 0 || s === 4 || s === 8 || s === 12) {
        chord.forEach((n, i) => play("brass", n, when + i * 0.005, 0.15));
      }
      play("stac", Math.min(102, r + 24 + stacNotes[(bar + s) % stacNotes.length]), when, 0.16);
      if ([0, 6, 11].includes(s)) play("lead", r + 24 + melD[(bar + s) % melD.length], when, 0.20);
      return;
    }

    // Cut 5 (10.8-12.2s): Triumphant Outro tapering directly into exact Menu groove!
    if (s === 0 || s === 10) play("kick", 0, when, 0.58);
    if (s === 4 || s === 12) play("snare", 0, when, 0.25);
    if (s % 4 === 2) play("hat", 0, when + 0.008, 0.13);
    if (s === 0 || s === 8) play("bass", r, when, 0.56);
    if (s === 2 || s === 9) chord.slice(0, 2).forEach((n, i) => play("pluck", n, when + i * 0.008, 0.15));
    if ([0, 6, 11].includes(s)) {
      const ln = r + 24 + melA[(bar + (s === 6 ? 2 : s === 11 ? 4 : 0)) % melA.length];
      play("lead", ln, when, 0.14);
      play("chime", Math.min(100, ln + 12), when + 0.006, 0.16);
    }
  }

  function scheduleMenuStep(tickIdx, when) {
    const s = tickIdx % 16;
    const bar = Math.floor(tickIdx / 16) % 8;
    const progIdx = (bar % 4) * 2 + (s >= 8 ? 1 : 0);
    const r = chordRoots[progIdx];
    const chord = chordStabs[progIdx];

    if (s === 0 || s === 10) play("kick", 0, when, 0.56);
    if (s === 4 || s === 12) play("snare", 0, when, 0.24);
    if (s % 4 === 2) play("hat", 0, when + 0.008, 0.13);

    if (s === 0 || s === 8) play("bass", r, when, 0.54);

    if (s === 2 || s === 9) {
      chord.slice(0, 2).forEach((n, i) => play("pluck", n, when + i * 0.008, 0.14));
    }
    if ([0, 6, 11].includes(s)) {
      play("lead", r + 24 + melA[(bar + (s === 6 ? 2 : s === 11 ? 4 : 0)) % melA.length], when, 0.13);
    }
  }

  function scheduleProceduralStep(tickIdx, when, left, suppressMelody) {
    const s = tickIdx % 16;
    const globalBar = Math.floor(tickIdx / 16);
    const bar = Math.floor(Math.max(0, tickIdx - runStartTick) / 16) % 32;
    const section = Math.floor(bar / 8); // 0=A, 1=B, 2=C (Breakdown), 3=D (Chorus)
    const progIdx = (globalBar % 4) * 2 + (s >= 8 ? 1 : 0);
    const r = chordRoots[progIdx];
    const chord = chordStabs[progIdx];
    const isFillBar = bar % 8 === 7;
    const b = runBlend; // 0 = exact Menu groove, 1 = full Run Lv0 groove

    // Score-gated hype layers (strictly 0 when scoreHype === 0!)
    if (s === 0 && bar > 0 && ((scoreHype >= 1 && bar % 8 === 0) || (scoreHype >= 3 && bar % 4 === 0))) {
      play("crash", 0, when, 0.22);
    }

    if (isFillBar && s >= 12 && scoreHype >= 1) {
      if (s === 12) play("snare", 0, when, 0.46);
      if (s === 13) play("tom", 54, when, 0.44);
      if (s === 14) play("tom", 49, when, 0.46);
      if (s === 15) play("snare", 0, when, 0.52);
    } else if (section === 2) {
      if (s === 0 || s === 10) play("kick", 0, when, 0.56 + 0.22 * b);
      if (s === 8) {
        if (scoreHype >= 1) play("clap", 0, when, 0.40 + scoreHype * 0.02);
        else play("snare", 0, when, 0.24 + 0.10 * b);
      }
      if (s % 4 === 2 || (scoreHype >= 2 && s % 2 === 0)) play("hat", 0, when + 0.008, scoreHype >= 2 ? 0.16 : 0.13 + 0.04 * b);
    } else {
      if (s === 0 || s === 10 || (scoreHype >= 2 && s === 14)) {
        play("kick", 0, when, 0.56 + 0.22 * b);
      } else if (s === 6 && b > 0.15) {
        play("kick", 0, when, 0.78 * b);
      }
      if (s === 4 || s === 12) {
        play("snare", 0, when, 0.24 + 0.20 * b);
        if (scoreHype >= 1) play("clap", 0, when + 0.004, 0.22 + scoreHype * 0.03);
      }
      if (scoreHype >= 2) {
        play("hat", 0, when + (s % 2 ? 0.008 : 0), s % 4 === 0 ? 0.20 : 0.10);
      } else if (s % 4 === 2) {
        play("hat", 0, when + 0.008, 0.13 - 0.01 * b);
      } else if (s % 4 === 0 && b > 0.12) {
        play("hat", 0, when, 0.20 * b);
      } else if (left < 15 && s % 4 === 3) {
        play("hat", 0, when + 0.01, 0.12);
      }
    }

    // Bass ALWAYS plays uninterrupted (smoothly morphs from Menu 2-hit bass into Run syncopation!)
    if (section === 2) {
      if (s === 0 || s === 3 || s === 8 || s === 11) {
        play("bass", r + (s >= 8 && scoreHype >= 1 ? 12 : 0), when, 0.54 + 0.18 * b);
      }
    } else {
      if (s === 0) {
        play("bass", r, when, 0.54 + 0.22 * b);
      } else if (s === 8 && b < 0.85) {
        play("bass", r, when, 0.54 * (1 - b));
      } else if ([3, 7, 10, 14].includes(s) && b > 0.1) {
        const oct = (scoreHype >= 2 && s === 14) || (scoreHype >= 3 && s === 7)
          ? 12
          : (s === 7 ? 7 : s === 14 ? 10 : 0);
        play("bass", r + oct, when, 0.76 * b);
      }
    }

    // Upper melodic layers: cleanly replaced during puzzle stem-override cues!
    if (suppressMelody) return;

    if (section !== 2 && (s === 2 || s === 9)) {
      const pGain = 0.14 + 0.05 * b;
      play("pluck", chord[0], when, pGain);
      play("pluck", chord[1], when + 0.008, pGain);
      if (b > 0.2) play("pluck", chord[2], when + 0.016, 0.19 * b);
    } else if (section !== 2 && s === 14 && b > 0.2) {
      chord.slice(0, 3).forEach((n, i) => play("pluck", n, when + i * 0.008, 0.19 * b));
    } else if (section === 2 && s % 2 === 0) {
      play("pluck", chord[(s / 2) % chord.length] + 12, when, 0.2);
    }

    if (scoreHype >= 1 && s === 0) {
      play("chime", chord[3] + 12, when + 0.006, 0.10 + scoreHype * 0.02);
    }

    if (scoreHype >= 2 && (s === 0 || s === 6 || (scoreHype >= 3 && s === 11))) {
      const brassGain = scoreHype >= 3 ? 0.15 : 0.11;
      chord.forEach((n, i) => play("brass", n, when + i * 0.006, brassGain));
    }

    if (section === 0 && [0, 6, 11].includes(s)) {
      const ln = r + 24 + melA[((globalBar % 8) + (s === 6 ? 2 : s === 11 ? 4 : 0)) % melA.length];
      play("lead", ln, when, 0.13 + 0.04 * b);
      if (scoreHype >= 2) play("chime", Math.min(100, ln + 12), when + 0.006, 0.11);
    } else if (section === 1 && [0, 3, 6, 10, 14].includes(s)) {
      const ln = r + 24 + melB[(bar + s) % melB.length];
      play("lead", ln, when, 0.19);
      if (scoreHype >= 2 && (s === 0 || s === 6 || s === 11)) play("chime", Math.min(100, ln + 12), when + 0.006, 0.11);
    } else if (section === 2 && [4, 12].includes(s)) {
      play("lead", r + 24 + melA[(globalBar % 8) % melA.length], when, 0.16);
      if (scoreHype >= 1) play("chime", r + 36 + melA[(globalBar % 8) % melA.length], when, 0.20);
      if (scoreHype >= 3) play("chime", Math.min(102, chord[2] + 24), when + 0.008, 0.15);
    } else if (section === 3 && [0, 2, 6, 8, 11, 14].includes(s)) {
      const ln = r + 24 + melD[(bar + s) % melD.length];
      play("lead", ln, when, 0.21);
      if (scoreHype >= 2 && (s === 0 || s === 6 || s === 11)) play("chime", Math.min(100, ln + 12), when + 0.006, 0.11);
    }

    // Crisp short staccato melodic riffs unlocked at high hype tiers (Lv 2 & Lv 3)
    if (scoreHype >= 2 && section !== 2 && (s === 3 || s === 5 || s === 13 || s === 15)) {
      const ci = s === 3 ? 1 : s === 5 ? 2 : s === 13 ? 3 : 2;
      play("stac", Math.min(98, chord[ci] + 12), when, scoreHype >= 3 ? 0.18 : 0.15);
    }
    if (scoreHype >= 3) {
      if (section === 2) {
        if (s % 2 === 1) {
          play("stac", Math.min(100, chord[((s - 1) / 2) % chord.length] + 24), when, 0.15);
        }
      } else {
        if (bar % 2 === 1 && [1, 2, 7, 8, 9, 10, 11, 14].includes(s)) {
          play("stac", Math.min(102, r + 24 + stacNotes[(bar + s) % stacNotes.length]), when, 0.17);
        } else if (bar % 2 === 0 && (s === 1 || s === 7)) {
          play("stac", Math.min(100, chord[s === 1 ? 2 : 3] + 12), when, 0.16);
        }
        if (s === 15) {
          play("stac", Math.min(102, chord[3] + 24), when + 0.005, 0.16);
        }
      }
    }
  }

  function scheduleCustomTrackStep(tickIdx, when, suppressMelody) {
    const lenTicks = Math.max(16, Math.round((customTrack.lengthBeats || 16) * 4));
    const step = tickIdx % lenTicks;
    for (let i = 0; i < customTrack.events.length; i++) {
      const ev = customTrack.events[i];
      const evTick = Math.round(ev.beat * 4) % lenTicks;
      if (evTick === step) {
        const instr = ev.instr || "lead";
        const isRhythmCore = instr === "kick" || instr === "snare" || instr === "hat" || instr === "clap" || instr === "tom" || instr === "crash" || instr === "bass";
        if (suppressMelody && !isRhythmCore) continue;
        play(instr, ev.note ?? 60, when, ev.gain ?? 0.35);
      }
    }
  }

  function scheduleSearchStep(tickBeatPos, when) {
    if (!activeCue || activeCue.kind !== "search") return;
    if (tickBeatPos < activeCue.startBeat - 0.04 || tickBeatPos >= activeCue.endBeat - 0.04) return;
    const step16 = Math.max(0, Math.round((tickBeatPos - activeCue.startBeat) * 4));
    const r = activeCue.rarity;
    const chain = activeCue.chain || 0;
    const gs = activeCue.goldStreak || 0;
    const searchChords = [[64, 67, 71], [67, 71, 74], [69, 72, 76], [71, 74, 79]];
    const sc = searchChords[Math.floor(step16 / 4) % searchChords.length];
    let n = null;

    if (r === 0) {
      // Common (2 beats = 8 steps): crisp tick-tock search pulse
      const pat = [76, null, 79, null, 76, null, 83, null];
      n = pat[step16 % pat.length];
      if (n !== null) {
        play("tap", n, when, 0.20);
        play("pluck", n - 12, when, 0.16);
      }
    } else if (r === 1) {
      // Rare (3 beats = 12 steps): upbeat rising pentatonic groove
      const pat = [76, null, 79, 81, null, 83, 86, null, 83, 86, 88, null];
      n = pat[step16 % pat.length];
      if (n !== null) {
        play("pluck", n, when, 0.24);
        if (step16 % 4 === 0 || step16 >= 8) play("chime", n, when, 0.22);
      }
    } else if (r === 2) {
      // Epic (4 beats = 16 steps): shimmering arpeggio + warm fifths on downbeats
      const pat = [76, 79, 83, null, 81, 83, 86, null, 83, 86, 88, 91, 88, 86, 88, 91];
      n = pat[step16 % pat.length];
      if (step16 % 4 === 0) {
        play("pluck", sc[0], when, 0.18);
        play("pluck", sc[2], when + 0.008, 0.16);
      }
      if (n !== null) {
        play("chime", n, when, 0.26);
        if (step16 >= 8) play("lead", n - 12, when, 0.15);
      }
    } else {
      // Legendary (6 beats = 24 steps): mysterious shimmer -> soaring heroic buildup!
      const pat = [
        76, null, 79, 83, 76, 79, 83, 86,
        83, 86, 88, 91, 88, 91, 93, 95,
        91, 93, 95, 98, 95, 98, 100, 103
      ];
      n = pat[Math.min(pat.length - 1, step16)];
      if (step16 >= 8 && step16 % 4 === 0) {
        const swells = [
          [64, 67, 71, 76],
          [67, 71, 74, 79],
          [69, 72, 76, 81],
          [71, 74, 79, 83]
        ];
        const sw = swells[Math.min(swells.length - 1, Math.floor((step16 - 8) / 4))];
        sw.forEach((cn, i) => play("brass", cn, when + i * 0.006, 0.13 + Math.min(0.04, gs * 0.015)));
      }
      if (n !== null) {
        play("chime", n, when, step16 >= 16 ? 0.30 : 0.24);
        if (step16 >= 8) play("lead", n - 12, when, 0.20);
        else play("pluck", n - 12, when, 0.18);
        if (gs >= 1 && step16 >= 8) {
          play("chime", Math.min(105, n + 7), when + 0.012, 0.15);
          if (step16 >= 16) play("chime", Math.min(105, n + 12), when + 0.01, 0.17);
        }
        if (gs >= 1 && step16 >= 20) {
          play("pluck", Math.min(100, n - 5), when + 0.006, 0.15);
        }
      }
    }

    // Continuous search harmonic enrichment across slots / consecutive containers
    if (step16 % 4 === 0) {
      if (chain >= 1 && r < 2) {
        play("pluck", sc[0], when, 0.14);
        play("pluck", sc[2], when + 0.008, 0.14);
      }
      if (chain >= 2) {
        play("chime", Math.min(103, sc[2] + 12), when + 0.008, 0.14);
      }
      if (chain >= 3 && step16 % 8 === 0 && r < 3) {
        play("brass", sc[0], when, 0.10);
        play("brass", sc[2], when + 0.008, 0.10);
      }
    }
    if (step16 % 2 === 1 && n !== null && (chain >= 2 || gs >= 1)) {
      play("chime", Math.min(103, n + (gs >= 1 ? 12 : 7)), when + 0.01, 0.12 + Math.min(0.08, chain * 0.02));
    }
  }

  function syncCueCallbacks(bp) {
    if (!activeCue) return;
    if (activeCue.kind === "pylon") {
      for (let step = 0; step < activeCue.seq.length; step++) {
        if (!(activeCue.firedMask & (1 << step)) && bp >= activeCue.startBeat + step) {
          activeCue.firedMask |= (1 << step);
          if (activeCue.onStep) activeCue.onStep(step, activeCue.seq[step]);
        }
      }
      if (bp > activeCue.endBeat) {
        const cb = activeCue.onStep;
        activeCue = null;
        if (cb) cb(-1, -1);
      }
    } else if (activeCue.kind === "rhythm" || activeCue.kind === "search") {
      if (bp > activeCue.endBeat) {
        activeCue = null;
      }
    }
  }

  return {
    suspend() {
      ctx?.suspend?.()?.catch(() => {});
    },
    unlock() {
      init();
      if (on && ctx && !beatAnchors.length) {
        const q = Math.max(0, Math.floor(fallbackBeat));
        tick = q * 4;
        next = ctx.currentTime + 0.02;
        beatAnchors.push({ beat: q, time: next, nextTime: next + 60 / bpm });
      }
    },
    loadTrack(trackData) {
      if (trackData && Array.isArray(trackData.events)) {
        customTrack = trackData;
      } else {
        customTrack = null;
      }
    },
    start(nextMode = "run") {
      init();
      const prevMode = modeName;
      modeName = nextMode;
      buildTick = 0;
      scoreHype = 0;
      hypeEnergy = 0;
      tempoScale = 1.0;
      targetTempoScale = 1.0;
      activeCue = null;
      duckMelodyUntilBeat = -1;
      if (nextMode === "run") {
        // Anchor to current 4-bar chord phrase so chord & melA continue seamlessly without resetting!
        runStartTick = Math.floor(tick / 64) * 64;
        runBlend = on && (prevMode === "menu" || prevMode === "introBuild") ? 0 : 1;
      } else if (nextMode === "intro") {
        runBlend = 1;
        bpm = 88;
      }
      if (!on) {
        on = true;
        tick = 0;
        runStartTick = 0;
        runBlend = 1;
        beatAnchors = [];
        fallbackBeat = 0;
        bpm = nextMode === "intro" ? 88 : (customTrack?.bpm || 120);
        next = (ctx ? ctx.currentTime : 0) + 0.04;
        if (ctx) {
          beatAnchors.push({ beat: 0, time: next, nextTime: next + 60 / bpm });
        }
      }
    },
    setMode(nextMode) {
      this.start(nextMode);
    },
    getMode() { return modeName; },
    isLocked() { return !ctx || ctx.state !== "running"; },
    stop() {
      on = false;
      scoreHype = 0;
      hypeEnergy = 0;
      tempoScale = 1.0;
      targetTempoScale = 1.0;
      activeCue = null;
      duckMelodyUntilBeat = -1;
    },
    isMuted() { return muted; },
    toggle() {
      init();
      muted = !muted;
      if (bus) bus.gain.value = muted ? 0 : 0.62;
      return muted;
    },
    setTempoScale(sc = 1.0) {
      targetTempoScale = Math.max(0.45, Math.min(1.25, sc));
    },
    getTempoScale() { return tempoScale; },
    update(left = 60, total = 60, dt = 0.016, score = 0) {
      if (!on) return;
      const isIntro = modeName === "intro";
      const isBuild = modeName === "introBuild";
      const isMenu = modeName === "menu";
      const isFinale = modeName === "finale";
      const isEnding = modeName === "ending";
      if (isIntro || isBuild || isMenu || isEnding) {
        scoreHype = 0;
        hypeEnergy = 0;
        tempoScale = 1.0;
        targetTempoScale = 1.0;
      } else if (isFinale) {
        scoreHype = Math.max(0, Math.min(3, Math.floor(score)));
        hypeEnergy = scoreHype / 3;
        tempoScale = 1.0;
        targetTempoScale = 1.0;
      } else {
        scoreHype = score >= 1350 ? 3 : score >= 750 ? 2 : score >= 300 ? 1 : 0;
        const targetEnergy = Math.min(1, Math.max(scoreHype / 3, score / 1500));
        hypeEnergy += (targetEnergy - hypeEnergy) * (1 - Math.exp(-3.2 * Math.max(0.001, dt)));
        tempoScale += (targetTempoScale - tempoScale) * (1 - Math.exp(-9 * Math.max(0.001, dt)));
      }
      const urgency = isIntro || isBuild || isMenu || isEnding ? 0 : Math.max(0, 1 - left / Math.max(1, total));
      const finalRush = isIntro || isBuild || isMenu || isEnding ? 0 : Math.max(0, 1 - left / 15);
      const buildRamp = 88 + 32 * (1 - Math.pow(1 - Math.min(1, buildTick / 32), 2));
      const baseBpm = isIntro ? 88 : isBuild ? buildRamp : (isEnding || isFinale ? 120 : (customTrack?.bpm || 120));
      const targetBpm = isFinale
        ? (baseBpm + 4 * finalRush)
        : ((isIntro || isBuild || isMenu || isEnding) ? baseBpm : baseBpm + 7 * urgency + 7 * finalRush + 6 * hypeEnergy) * tempoScale;
      if (isIntro) {
        bpm = 88;
      } else if (!isBuild) {
        bpm += (targetBpm - bpm) * (1 - Math.exp(-4.5 * Math.max(0.001, dt)));
        if (Math.abs(targetBpm - bpm) < 0.05) bpm = targetBpm;
      }

      if (ctx && ctx.state === "running") {
        if (next < ctx.currentTime - 0.14) next = ctx.currentTime + 0.02;
        while (next < ctx.currentTime + 0.12) {
          if (modeName === "introBuild") {
            bpm = 88 + 32 * (1 - Math.pow(1 - Math.min(1, buildTick / 32), 2));
          }
          const s = tick % 16;
          const beat = 60 / bpm;
          if (s % 4 === 0) {
            const qBeat = Math.floor(tick / 4);
            beatAnchors.push({ beat: qBeat, time: next, nextTime: next + beat });
            if (beatAnchors.length > 6) beatAnchors.shift();
            if (!isIntro && modeName !== "introBuild" && modeName !== "menu") scheduleCueAtQuarterBeat(qBeat, next);
          }
          const tickBeatPos = tick / 4;
          const suppressMelody = !isIntro && modeName !== "introBuild" && modeName !== "menu" && isMelodyOverriddenAt(tickBeatPos);
          if (modeName === "intro") {
            scheduleIntroStep(tick, next);
          } else if (modeName === "introBuild") {
            scheduleIntroBuildStep(tick, buildTick, next);
            buildTick++;
            if (buildTick >= 48) {
              modeName = "menu";
            }
          } else if (modeName === "menu") {
            scheduleMenuStep(tick, next);
          } else if (modeName === "finale") {
            scheduleFinaleStep(tick, next, left, scoreHype);
          } else if (modeName === "ending") {
            scheduleEndingStep(tick, next, score);
          } else {
            if (suppressMelody && activeCue?.kind === "search") {
              scheduleSearchStep(tickBeatPos, next);
            }
            if (customTrack) {
              scheduleCustomTrackStep(tick, next, suppressMelody);
            } else {
              scheduleProceduralStep(tick, next, left, suppressMelody);
            }
            if (runBlend < 1) runBlend = Math.min(1, runBlend + 1 / 32);
          }
          tick++;
          next += beat / 4;
        }
        fallbackBeat = getBeatPos();
      } else {
        if (isBuild) bpm = buildRamp;
        const stepDelta = Math.max(0, dt) * (bpm / 60);
        fallbackBeat += stepDelta;
        if (modeName === "introBuild") {
          buildTick += stepDelta * 4;
          if (buildTick >= 48) modeName = "menu";
        } else if (modeName === "run" && runBlend < 1) {
          runBlend = Math.min(1, runBlend + (stepDelta * 4) / 32);
        }
      }

      syncCueCallbacks(getBeatPos());
    },
    getBpm() { return bpm; },
    getHype() { return { level: scoreHype, energy: hypeEnergy }; },
    beatPos() { return getBeatPos(); },
    beatFrac() {
      const bp = getBeatPos();
      return ((bp % 1) + 1) % 1;
    },
    beatIndex() {
      return Math.floor(getBeatPos());
    },
    pulse() {
      return Math.exp(-this.beatFrac() * 5.2);
    },
    playPylonSequence(seq, onStep) {
      const startBeat = Math.ceil(getBeatPos() + 0.12);
      activeCue = {
        kind: "pylon",
        seq: seq.slice(),
        startBeat,
        endBeat: startBeat + seq.length + 0.25,
        onStep,
        firedMask: 0
      };
      return startBeat;
    },
    startRhythmCue(startBeat, countBeats = 3) {
      activeCue = {
        kind: "rhythm",
        startBeat,
        countBeats,
        endBeat: startBeat + countBeats + 0.5
      };
    },
    startSearchCue(rarity, startBeat, durationBeats, chainLevel = 0, goldStreak = 0) {
      activeCue = {
        kind: "search",
        rarity,
        startBeat,
        endBeat: startBeat + durationBeats + 0.05,
        chain: Math.min(4, Math.max(0, chainLevel)),
        goldStreak: Math.min(4, Math.max(0, goldStreak))
      };
    },
    duckMelody(beats = 1.25) {
      duckMelodyUntilBeat = Math.max(duckMelodyUntilBeat, getBeatPos() + beats);
    },
    clearCue() {
      if (activeCue && activeCue.kind === "pylon" && activeCue.onStep) {
        activeCue.onStep(-1, -1);
      }
      activeCue = null;
    },
    hitFinale(type, param = 0) {
      init();
      playFinaleSynth(type, param);
    },
    hit(type, param = 0, extra = 0) {
      init();
      if (!ctx || muted) return;
      const t = ctx.currentTime;
      if (type === "rattle") {
        if (t - lastRattle < 0.13) return;
        lastRattle = t;
        play("tap", 69, t, 0.18);
        return;
      }
      if (type === "coin" || type === "pickup") {
        play("chime", 83, t, 0.28);
        play("chime", 88, t + 0.06, 0.24);
      } else if (type === "perfect") {
        [76, 79, 83, 88].forEach((n, i) => play("chime", n, t + i * 0.045, 0.28));
      } else if (type === "pylon") {
        const note = PYLON_NOTES[param % PYLON_NOTES.length];
        play("chime", note, t, 0.42);
        play("pluck", note - 12, t, 0.24);
      } else if (type === "mirror") {
        const notes = [83, 86, 88];
        play("chime", notes[param % 3], t, 0.26);
        play("tap", notes[param % 3], t + 0.02, 0.14);
      } else if (type === "pad") {
        const notes = [76, 79, 81, 83];
        play("pluck", notes[param % 4], t, 0.28);
        play("tap", notes[param % 4], t, 0.16);
      } else if (type === "shred") {
        play("snare", 0, t, 0.36);
        play("zap", 54, t + 0.03, 0.26);
        play("hat", 0, t + 0.08, 0.24);
      } else if (type === "boom") {
        play("kick", 0, t, 0.56);
        play("snare", 0, t + 0.015, 0.36);
        play("zap", 42, t + 0.02, 0.24);
      } else if (type === "growTick") {
        play("chime", extra ? 95 : 91, t, 0.14);
      } else if (type === "boing") {
        play("pluck", 64, t, 0.22);
        play("pluck", 76, t + 0.045, 0.20);
        play("tap", 79, t, 0.12);
      } else if (type === "clockTick") {
        play("chime", 83, t, 0.22);
        play("chime", 95, t + 0.05, 0.20);
      } else if (type === "stasis") {
        play("zap", 48, t, 0.28);
        [69, 64, 57, 52].forEach((n, i) => play("chime", n, t + i * 0.065, 0.24));
        play("bass", 40, t, 0.52);
      } else if (type === "bunnyTrap") {
        [67, 74, 79].forEach((n, i) => play("pluck", n, t + i * 0.045, 0.24));
        play("chime", 86, t + 0.12, 0.26);
      } else if (type === "switch") {
        play("tap", 76, t, 0.24);
        play("chime", 88, t + 0.05, 0.22);
      } else if (type === "push") {
        play("kick", 0, t, 0.42);
        play("tap", 55, t + 0.02, 0.22);
      } else if (type === "reveal") {
        if (param <= 0) {
          play("chime", 76, t, 0.28);
          if (extra >= 1) play("chime", 83, t + 0.04, 0.18);
        } else if (param === 1) {
          play("chime", 79, t, 0.30);
          play("chime", 88, t + 0.055, 0.28);
          if (extra >= 1) play("chime", 91, t + 0.10, 0.20);
        } else if (param === 2) {
          const notes = extra >= 1 ? [76, 83, 88, 95] : [76, 83, 88];
          notes.forEach((n, i) => play("chime", n, t + i * 0.045, 0.30));
          if (extra >= 1) {
            play("pluck", 64, t, 0.18);
            play("pluck", 71, t + 0.015, 0.18);
          }
        } else {
          const notes = extra >= 2
            ? [76, 79, 83, 88, 91, 95, 100, 103]
            : extra === 1
              ? [76, 79, 83, 88, 91, 95, 100]
              : [76, 79, 83, 88, 95];
          const stepDt = extra >= 2 ? 0.032 : extra === 1 ? 0.036 : 0.042;
          const chimeGain = extra >= 2 ? 0.36 : extra === 1 ? 0.35 : 0.34;
          notes.forEach((n, i) => play("chime", n, t + i * stepDt, chimeGain));
          const brassNotes = extra >= 2 ? [64, 67, 71, 76, 79] : extra === 1 ? [64, 67, 71, 76] : [64, 71, 76];
          brassNotes.forEach((n) => play("brass", n, t, extra >= 1 ? 0.15 : 0.16));
          play("crash", 0, t, extra >= 2 ? 0.20 : extra === 1 ? 0.18 : 0.15);
        }
      } else if (type === "door" || type === "vault") {
        [64, 67, 71, 76].forEach((n, i) => play("chime", n, t + i * 0.055, 0.32));
        play("brass", 64, t, 0.2);
      } else if (type === "zap" || type === "miss") {
        play("zap", 46, t, 0.36);
        play("snare", 0, t + 0.02, 0.3);
      } else if (type === "win") {
        [76, 79, 83, 88, 91].forEach((n, i) => play("chime", n, t + i * 0.07, 0.34));
      } else if (type === "lose") {
        [64, 62, 59, 52].forEach((n, i) => play("bass", n, t + i * 0.1, 0.42));
      } else if (type === "kickImpact") {
        play("kick", 0, t, 0.65);
        play("snare", 0, t + 0.015, 0.44);
        play("zap", 68, t + 0.03, 0.28);
      } else if (type === "thud") {
        play("kick", 0, t, 0.56);
        play("tom", 44, t + 0.02, 0.42);
      } else if (type === "scanWake") {
        [76, 83, 88, 95].forEach((n, i) => play("chime", n, t + i * 0.05, 0.28));
        play("pluck", 64, t, 0.24);
      } else {
        play("tap", 64, t, 0.15);
      }
    }
  };
})();
