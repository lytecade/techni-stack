// ============================================================
// Techni Stack — Arcade Tower Stack Game
// Pure HTML5 Canvas, no external libraries
// ============================================================

(function () {
  "use strict";

  // ---- Sweetie 16 Color Palette (strict) ----
  const C = {
    BLACK:      "#1a1c2c",
    PLUM:       "#5d275d",
    RED:        "#b13e53",
    ORANGE:     "#ef7d57",
    YELLOW:     "#ffcd75",
    LIME:       "#a7f070",
    GREEN:      "#38b764",
    DTEAL:      "#257179",
    INDIGO:     "#29366f",
    BLUE:       "#3b5dc9",
    LIGHTBLUE:  "#41a6f6",
    CYAN:       "#73eff7",
    WHITE:      "#f4f4f4",
    GRAY:       "#94b0c2",
    SLATE:      "#566c86",
    NAVY:       "#333c57",
  };

  // Block colors cycle (Sweetie 16 vibrant subset)
  const BLOCK_COLORS = [
    C.LIGHTBLUE, C.CYAN, C.LIME, C.GREEN, C.YELLOW,
    C.ORANGE, C.RED, C.BLUE, C.DTEAL, C.GRAY,
  ];

  // Hue-shifted 3-tone slab shading ramps strictly from Sweetie 16
  const BLOCK_RAMPS = {
    [C.LIGHTBLUE]: { hi: C.CYAN,      shade: C.BLUE   },
    [C.CYAN]:      { hi: C.WHITE,     shade: C.LIGHTBLUE },
    [C.LIME]:      { hi: C.WHITE,     shade: C.GREEN  },
    [C.GREEN]:     { hi: C.LIME,      shade: C.DTEAL  },
    [C.YELLOW]:    { hi: C.WHITE,     shade: C.ORANGE },
    [C.ORANGE]:    { hi: C.YELLOW,    shade: C.RED    },
    [C.RED]:       { hi: C.ORANGE,    shade: C.PLUM   },
    [C.BLUE]:      { hi: C.LIGHTBLUE, shade: C.INDIGO },
    [C.DTEAL]:     { hi: C.GREEN,     shade: C.BLACK  },
    [C.GRAY]:      { hi: C.WHITE,     shade: C.SLATE  },
  };

  // ---- Game Constants ----
  const BLOCK_HEIGHT_RATIO = 0.0525;  // block height as fraction of reference scale S
  const INITIAL_WIDTH_RATIO = 0.55;    // starting block width fraction of S
  const BASE_SPEED = 3.36;              // base horizontal speed at 720p
  const SPEED_INCREMENT = 0.12;        // speed increase per block
  const MAX_SPEED = 9;
  const PARTICLE_COUNT = 18;           // particles per slice
  const MAX_PARTICLES = 180;           // particle cap for performance
  const PERFECT_THRESHOLD = 0.015;     // tolerance fraction of S for "perfect" stack
  const GLOW_PULSE_MIN = 0.6;
  const GLOW_PULSE_MAX = 1.0;

  // ---- Safe Storage Helpers ----
  function storageGet(key, fallback) {
    try {
      const val = window.localStorage.getItem(key);
      return val !== null ? val : fallback;
    } catch (_e) {
      return fallback;
    }
  }

  function storageSet(key, value) {
    try {
      window.localStorage.setItem(key, String(value));
    } catch (_e) {
      // Ignore storage quota/security errors
    }
  }

  // ---- Custom Web Audio SFX Engine ----
  const sfx = (function () {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    let ctx = null;
    let masterGain = null;
    let compressor = null;
    let noiseBuffer = null;
    let muted = storageGet("technistack_muted", "0") === "1";
    const stats = {
      lastEvent: null,
      totalEvents: 0,
      counts: {
        start: 0,
        restart: 0,
        stack: 0,
        slice: 0,
        perfect: 0,
        newHighScore: 0,
        gameOver: 0,
        muteToggle: 0,
      },
    };

    const PENTATONIC = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25, 783.99, 880.00];

    function record(eventName) {
      stats.lastEvent = eventName;
      stats.totalEvents++;
      if (stats.counts[eventName] !== undefined) {
        stats.counts[eventName]++;
      }
    }

    function ensureContext() {
      if (!AudioCtx) return null;
      if (!ctx) {
        try {
          ctx = new AudioCtx();
          compressor = ctx.createDynamicsCompressor();
          compressor.threshold.value = -14;
          compressor.knee.value = 18;
          compressor.ratio.value = 6;
          compressor.attack.value = 0.003;
          compressor.release.value = 0.12;

          masterGain = ctx.createGain();
          masterGain.gain.value = muted ? 0 : 0.42;
          masterGain.connect(compressor);
          compressor.connect(ctx.destination);

          // Reusable 0.3s white noise buffer
          const len = Math.max(1, Math.floor(ctx.sampleRate * 0.3));
          noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
          const data = noiseBuffer.getChannelData(0);
          for (let i = 0; i < len; i++) {
            data[i] = Math.random() * 2 - 1;
          }
        } catch (_e) {
          return null;
        }
      }
      return ctx;
    }

    function unlock() {
      const ac = ensureContext();
      if (!ac) return;
      if (ac.state === "suspended") {
        try {
          const p = ac.resume();
          if (p && typeof p.catch === "function") p.catch(function () {});
        } catch (_e) {}
      }
    }

    function tone(freq, type, startOffset, dur, peakGain, endFreq) {
      if (muted) return;
      const ac = ensureContext();
      if (!ac || !masterGain) return;
      const now = ac.currentTime + startOffset;
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(Math.max(20, freq), now);
      if (endFreq !== undefined) {
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + dur);
      }
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(Math.max(0.0002, peakGain), now + 0.008);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + dur);
      osc.connect(gain);
      gain.connect(masterGain);
      osc.start(now);
      osc.stop(now + dur + 0.02);
    }

    function playStart() {
      unlock();
      record("start");
      tone(220, "triangle", 0, 0.09, 0.35, 330);
      tone(330, "square", 0.055, 0.11, 0.16, 440);
      tone(523.25, "sine", 0.11, 0.18, 0.25, 659.25);
    }

    function playRestart() {
      unlock();
      record("restart");
      tone(196, "sawtooth", 0, 0.07, 0.16, 392);
      tone(392, "triangle", 0.045, 0.12, 0.28, 523.25);
      tone(659.25, "sine", 0.09, 0.16, 0.22);
    }

    function playStack(blockScore) {
      unlock();
      record("stack");
      const note = PENTATONIC[Math.max(0, blockScore - 1) % PENTATONIC.length];
      const octaveBoost = blockScore > 20 ? 1.5 : 1;
      // Sub thud
      tone(115, "sine", 0, 0.09, 0.42, 46);
      // Ascending C-major pentatonic chime
      tone(note * octaveBoost, "triangle", 0, 0.14, 0.26);
    }

    function playSlice(sliceRatio) {
      unlock();
      record("slice");
      if (muted) return;
      const ac = ensureContext();
      if (!ac || !masterGain || !noiseBuffer) return;
      const r = clamp(sliceRatio || 0.2, 0.05, 1);
      const now = ac.currentTime;

      // Bandpass filtered noise burst scaled by sliceRatio
      const src = ac.createBufferSource();
      src.buffer = noiseBuffer;
      const filter = ac.createBiquadFilter();
      filter.type = "bandpass";
      filter.frequency.setValueAtTime(900 + r * 2400, now);
      filter.frequency.exponentialRampToValueAtTime(280 + r * 600, now + 0.12 + r * 0.08);
      filter.Q.value = 3.2;

      const gain = ac.createGain();
      gain.gain.setValueAtTime(0.0001, now);
      gain.gain.linearRampToValueAtTime(0.18 + r * 0.2, now + 0.006);
      gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.12 + r * 0.1);

      src.connect(filter);
      filter.connect(gain);
      gain.connect(masterGain);
      src.start(now);
      src.stop(now + 0.28);

      // Laser shear sweep
      tone(1400 + r * 900, "sawtooth", 0, 0.07 + r * 0.06, 0.09 + r * 0.06, 260);
    }

    function playPerfect(comboCount) {
      unlock();
      record("perfect");
      const semis = Math.min(Math.max(0, comboCount - 1), 12);
      const ratio = Math.pow(2, semis / 12);
      const base = 523.25 * ratio;
      // Ascending crystalline shimmer chord
      tone(base, "sine", 0, 0.24, 0.26);
      tone(base * 1.25, "triangle", 0.035, 0.24, 0.18);
      tone(base * 1.5, "sine", 0.07, 0.28, 0.2);
      tone(base * 2, "sine", 0.105, 0.32, 0.14);
    }

    function playNewHighScore() {
      unlock();
      record("newHighScore");
      const delay = 0.09;
      tone(523.25, "triangle", delay, 0.16, 0.28);
      tone(659.25, "triangle", delay + 0.08, 0.16, 0.28);
      tone(783.99, "triangle", delay + 0.16, 0.18, 0.3);
      tone(1046.5, "sine", delay + 0.24, 0.34, 0.32);
    }

    function playGameOver() {
      unlock();
      record("gameOver");
      // Descending cyberpunk sawtooth power-down
      tone(320, "sawtooth", 0, 0.48, 0.2, 52);
      tone(160, "triangle", 0, 0.52, 0.26, 40);
      // Minor triad echo
      tone(220.0, "sine", 0.22, 0.38, 0.16);
      tone(261.63, "sine", 0.28, 0.38, 0.14);
      tone(329.63, "sine", 0.34, 0.42, 0.12);
    }

    function toggleMute() {
      unlock();
      muted = !muted;
      storageSet("technistack_muted", muted ? "1" : "0");
      if (masterGain && ctx) {
        masterGain.gain.setValueAtTime(muted ? 0 : 0.42, ctx.currentTime);
      }
      record("muteToggle");
      if (!muted) {
        tone(660, "triangle", 0, 0.08, 0.22, 880);
      }
      return muted;
    }

    function isMuted() {
      return muted;
    }

    function getStats() {
      return {
        ctxState: ctx ? ctx.state : "uninitialized",
        muted: muted,
        lastEvent: stats.lastEvent,
        totalEvents: stats.totalEvents,
        counts: Object.assign({}, stats.counts),
      };
    }

    return {
      unlock: unlock,
      playStart: playStart,
      playRestart: playRestart,
      playStack: playStack,
      playSlice: playSlice,
      playPerfect: playPerfect,
      playNewHighScore: playNewHighScore,
      playGameOver: playGameOver,
      toggleMute: toggleMute,
      isMuted: isMuted,
      getStats: getStats,
    };
  })();

  // ---- Game States ----
  const STATE = { TITLE: 0, PLAYING: 1, GAME_OVER: 2 };

  // ---- Game State ----
  let state = STATE.TITLE;
  let blocks = [];          // stacked blocks: {x, y, w, h, normW, normOffset, color, glow}
  let activeBlock = null;   // the currently moving block
  let particles = [];       // {x, y, vx, vy, life, color, size}
  let score = 0;
  let highScore = Math.max(0, parseInt(storageGet("technistack_high", "0"), 10) || 0);
  let hadPrevHighScore = false;
  let isNewHighScore = false;
  let combo = 0;            // consecutive "perfect" stacks
  let cameraY = 0;          // vertical camera offset (eased)
  let targetCameraY = 0;    // target vertical camera offset
  let shakeAmount = 0;      // screen shake
  let perfectFlash = 0;     // perfect stack flash timer
  let titlePulse = 0;       // title animation timer
  let gameOverTimer = 0;    // time since game over for animation
  let playStartTimer = 0;   // grace timer preventing double-tap instant drop
  let fallingBlock = null;  // the block that fell (for game-over anim)
  let lastTimestamp = 0;
  let lastTouchTime = -1000;

  // ---- Canvas & Viewport Setup ----
  const canvas = document.getElementById("game");
  const ctx = canvas.getContext("2d");

  let W = 0;                // logical viewport width
  let H = 0;                // logical viewport height
  let S = 0;                // reference scale factor: min(W, H)
  let DPR = Math.min(window.devicePixelRatio || 1, 2);

  // ---- Utility ----
  function lerp(a, b, t) { return a + (b - a) * t; }
  function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
  function rand(lo, hi) { return lo + Math.random() * (hi - lo); }

  // ---- Responsive Dimensions & Play Corridor ----
  function blockH(s = S) { return s * BLOCK_HEIGHT_RATIO; }
  function initialW(s = S) { return s * INITIAL_WIDTH_RATIO; }
  function getBaseY(h = H, s = S) {
    return h - blockH(s) - s * 0.08;
  }
  function getTargetActiveY(h = H, s = S) {
    return h * 0.5 - blockH(s) * 0.5;
  }
  function getScrollThreshold(h = H, s = S) {
    const bh = blockH(s);
    return (getBaseY(h, s) - getTargetActiveY(h, s)) / bh;
  }
  function getCameraY(blockCount = blocks.length, h = H, s = S) {
    const bh = blockH(s);
    return Math.max(0, (blockCount - getScrollThreshold(h, s)) * bh);
  }
  function playLeft() { return (W - S) / 2; }
  function playRight() { return (W + S) / 2; }
  function currentSpeed() {
    return clamp(BASE_SPEED + score * SPEED_INCREMENT, BASE_SPEED, MAX_SPEED) * (S / 720);
  }

  function resize() {
    const oldW = W;
    const oldH = H;
    const oldS = S;
    const oldDPR = DPR;

    DPR = Math.min(window.devicePixelRatio || 1, 2);
    const vp = window.visualViewport;
    W = Math.max(1, Math.round(vp ? vp.width : window.innerWidth));
    H = Math.max(1, Math.round(vp ? vp.height : window.innerHeight));
    S = Math.min(W, H);

    if (oldS > 0 && W === oldW && H === oldH && DPR === oldDPR) {
      return;
    }

    canvas.width  = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    canvas.style.width  = W + "px";
    canvas.style.height = H + "px";
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);

    if (oldS > 0) {
      const scale = S / oldS;
      const oldBaseY = getBaseY(oldH, oldS);
      const newBaseY = getBaseY(H, S);
      const bh = blockH();

      for (let i = 0; i < blocks.length; i++) {
        const b = blocks[i];
        if (b.normW === undefined) {
          b.normW = b.w / oldS;
          b.normOffset = ((b.x + b.w / 2) - oldW / 2) / oldS;
        }
        b.w = b.normW * S;
        b.h = bh;
        b.x = W / 2 + b.normOffset * S - b.w / 2;
        b.y = newBaseY - i * bh;
      }

      targetCameraY = getCameraY(blocks.length, H, S);
      cameraY = targetCameraY;

      if (activeBlock) {
        if (activeBlock.normW === undefined) {
          activeBlock.normW = activeBlock.w / oldS;
          activeBlock.normOffset = ((activeBlock.x + activeBlock.w / 2) - oldW / 2) / oldS;
        }
        activeBlock.w = activeBlock.normW * S;
        activeBlock.h = bh;
        activeBlock.y = newBaseY - blocks.length * bh;
        activeBlock.x = W / 2 + activeBlock.normOffset * S - activeBlock.w / 2;
        activeBlock.speed = currentSpeed();

        const pastEdge = activeBlock.w * 0.3;
        if (activeBlock.x < playLeft() - activeBlock.w - pastEdge ||
            activeBlock.x > playRight() + pastEdge) {
          activeBlock.x = clamp(activeBlock.x, playLeft() - activeBlock.w, playRight());
        }
        activeBlock.normOffset = ((activeBlock.x + activeBlock.w / 2) - W / 2) / S;
      }

      if (fallingBlock) {
        fallingBlock.x = W / 2 + (fallingBlock.x - oldW / 2) * scale;
        fallingBlock.y = newBaseY + (fallingBlock.y - oldBaseY) * scale;
        fallingBlock.w *= scale;
        fallingBlock.h = bh;
        fallingBlock.vy *= scale;
      }

      for (let i = 0; i < particles.length; i++) {
        const p = particles[i];
        p.x = W / 2 + (p.x - oldW / 2) * scale;
        p.y = newBaseY + (p.y - oldBaseY) * scale;
        p.vx *= scale;
        p.vy *= scale;
        p.size *= scale;
      }
    }

    render();
  }

  window.addEventListener("resize", resize);
  window.addEventListener("orientationchange", resize);
  if (window.visualViewport) {
    window.visualViewport.addEventListener("resize", resize);
  }
  resize();

  // ---- Mute Button Geometry ----
  function getMuteBtnRect() {
    const size = clamp(S * 0.068, 28, 44);
    const pad = Math.max(10, S * 0.022);
    return { x: pad, y: pad, w: size, h: size };
  }

  function isPointInMuteBtn(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    const x = clientX - rect.left;
    const y = clientY - rect.top;
    const b = getMuteBtnRect();
    const hitPad = 6;
    return (
      x >= b.x - hitPad &&
      x <= b.x + b.w + hitPad &&
      y >= b.y - hitPad &&
      y <= b.y + b.h + hitPad
    );
  }

  // ---- Particle System ----
  function pushParticle(p) {
    if (particles.length >= MAX_PARTICLES) {
      particles.shift();
    }
    particles.push(p);
  }

  function spawnParticles(x, y, w, h, color, dir) {
    const scale = S / 720;
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      pushParticle({
        x: x + rand(-w * 0.1, w * 1.1),
        y: y + rand(0, h),
        vx: (dir > 0 ? rand(1, 5) : rand(-5, -1)) * scale,
        vy: rand(-3, -0.5) * scale,
        life: 1,
        decay: rand(0.015, 0.04),
        color: color,
        size: Math.max(1, rand(2, 6) * scale),
      });
    }
    // Sparkle particles
    for (let i = 0; i < 8; i++) {
      pushParticle({
        x: x + rand(0, w),
        y: y + rand(0, h),
        vx: rand(-3, 3) * scale,
        vy: rand(-4, -1) * scale,
        life: 1,
        decay: rand(0.02, 0.05),
        color: C.WHITE,
        size: Math.max(1, rand(1, 3) * scale),
      });
    }
  }

  function updateParticles(dt) {
    const gravScale = S / 720;
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt * 60;
      p.y += p.vy * dt * 60;
      p.vy += 0.12 * gravScale * dt * 60; // gravity
      p.life -= p.decay * dt * 60;
      if (p.life <= 0) particles.splice(i, 1);
    }
  }

  // ---- Input Handling ----
  function handleInput() {
    if (state === STATE.TITLE) {
      sfx.playStart();
      startGame();
    } else if (state === STATE.PLAYING) {
      dropBlock();
    } else if (state === STATE.GAME_OVER && gameOverTimer > 0.8) {
      sfx.playRestart();
      startGame();
    }
  }

  document.addEventListener("keydown", function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    sfx.unlock();

    if (e.code === "KeyM") {
      if (!e.repeat) {
        e.preventDefault();
        sfx.toggleMute();
      }
      return;
    }

    if (e.code === "Space" || e.code === "Enter" || e.code === "NumpadEnter") {
      e.preventDefault();
      if (!e.repeat) {
        handleInput();
      }
    }
  });

  canvas.addEventListener("mousedown", function (e) {
    if (e.button !== 0) return;
    if (performance.now() - lastTouchTime < 500) return;
    e.preventDefault();
    sfx.unlock();
    if (isPointInMuteBtn(e.clientX, e.clientY)) {
      sfx.toggleMute();
      return;
    }
    handleInput();
  });
  canvas.addEventListener("touchstart", function (e) {
    lastTouchTime = performance.now();
    if (e.touches.length > 1) return;
    e.preventDefault();
    sfx.unlock();
    const touch = e.touches[0];
    if (touch && isPointInMuteBtn(touch.clientX, touch.clientY)) {
      sfx.toggleMute();
      return;
    }
    handleInput();
  }, { passive: false });

  // ---- Game Start / Reset ----
  function startGame() {
    state = STATE.PLAYING;
    blocks = [];
    particles = [];
    score = 0;
    hadPrevHighScore = highScore > 0;
    isNewHighScore = false;
    combo = 0;
    cameraY = 0;
    targetCameraY = 0;
    shakeAmount = 0;
    perfectFlash = 0;
    gameOverTimer = 0;
    playStartTimer = 0;
    fallingBlock = null;

    // Place the base block centered at the bottom
    const bh = blockH();
    const bw = initialW();
    const baseY = getBaseY();

    blocks.push({
      x: (W - bw) / 2,
      y: baseY,
      w: bw,
      h: bh,
      normW: INITIAL_WIDTH_RATIO,
      normOffset: 0,
      color: BLOCK_COLORS[0],
      glow: 0.8,
    });

    // Create the first moving block
    spawnActiveBlock(1);
  }

  function spawnActiveBlock(index) {
    const bh = blockH();
    const prev = blocks[blocks.length - 1];
    activeBlock = {
      x: 0,
      y: prev.y - bh,
      w: prev.w,
      h: bh,
      normW: prev.normW,
      normOffset: 0,
      color: BLOCK_COLORS[index % BLOCK_COLORS.length],
      dir: index % 2 === 1 ? 1 : -1,  // alternate direction
      speed: currentSpeed(),
    };
    // Start from the edge of the centered play corridor based on direction
    activeBlock.x = activeBlock.dir > 0 ? playLeft() - activeBlock.w : playRight();
    activeBlock.normOffset = ((activeBlock.x + activeBlock.w / 2) - W / 2) / S;
  }

  // ---- Drop Block Logic ----
  function dropBlock() {
    if (!activeBlock || playStartTimer < 0.15) return;

    const ab = activeBlock;
    const prev = blocks[blocks.length - 1];

    // Calculate overlap
    const overlapLeft  = Math.max(ab.x, prev.x);
    const overlapRight = Math.min(ab.x + ab.w, prev.x + prev.w);
    const overlapWidth = overlapRight - overlapLeft;

    const minBlockWidth = Math.max(2, S * 0.005);
    if (overlapWidth < minBlockWidth) {
      // Missed! Game over.
      fallingBlock = {
        x: ab.x, y: ab.y, w: ab.w, h: ab.h,
        color: ab.color, vy: 0, rot: 0,
      };
      activeBlock = null;
      state = STATE.GAME_OVER;
      gameOverTimer = 0;
      shakeAmount = 8;
      sfx.playGameOver();
      return;
    }

    // Check for "perfect" stack (very close alignment, capped proportionally)
    const misalign = Math.abs(ab.x - prev.x);
    const perfectTolerance = Math.min(PERFECT_THRESHOLD * S, prev.w * 0.25);
    const isPerfect = misalign <= perfectTolerance;

    // Create the placed block from the overlap region
    const placed = {
      x: overlapLeft,
      y: ab.y,
      w: overlapWidth,
      h: ab.h,
      normW: 0,
      normOffset: 0,
      color: ab.color,
      glow: isPerfect ? 1.2 : 0.8,
    };
    blocks.push(placed);
    score++;
    if (score > highScore) {
      highScore = score;
      if (hadPrevHighScore && !isNewHighScore) {
        sfx.playNewHighScore();
      }
      isNewHighScore = true;
      storageSet("technistack_high", highScore);
    }

    if (isPerfect) {
      combo++;
      perfectFlash = 1;
      // Restore width on perfect stack!
      placed.w = prev.w;
      placed.x = prev.x;
      shakeAmount = 2;
      sfx.playPerfect(combo);

      // Perfect bonus particles
      const scale = S / 720;
      for (let i = 0; i < 20; i++) {
        pushParticle({
          x: placed.x + rand(0, placed.w),
          y: placed.y + rand(0, placed.h),
          vx: rand(-4, 4) * scale,
          vy: rand(-5, -1) * scale,
          life: 1,
          decay: rand(0.01, 0.03),
          color: C.YELLOW,
          size: Math.max(1, rand(2, 5) * scale),
        });
      }
    } else {
      combo = 0;
      shakeAmount = 3;

      const sliceWidth = Math.max(0, ab.w - overlapWidth);
      const sliceRatio = ab.w > 0 ? clamp(sliceWidth / ab.w, 0, 1) : 0;
      sfx.playStack(score);
      sfx.playSlice(sliceRatio);

      // Spawn particles from the sliced-off portion (guarded with > 0.5 px epsilon)
      if (prev.x - ab.x > 0.5) {
        // Left slice
        spawnParticles(ab.x, ab.y, prev.x - ab.x, ab.h, ab.color, -1);
      }
      if ((ab.x + ab.w) - (prev.x + prev.w) > 0.5) {
        // Right slice
        const sliceX = prev.x + prev.w;
        spawnParticles(sliceX, ab.y, (ab.x + ab.w) - sliceX, ab.h, ab.color, 1);
      }
    }
    placed.normW = placed.w / S;
    placed.normOffset = ((placed.x + placed.w / 2) - W / 2) / S;

    // Scroll camera smoothly: keep active block vertically centered once tower reaches screen center
    targetCameraY = getCameraY(blocks.length, H, S);

    // Spawn next active block
    spawnActiveBlock(blocks.length);
  }

  // ---- Update ----
  function update(dt) {
    titlePulse += dt * 3;
    shakeAmount *= Math.pow(0.01, dt);
    if (shakeAmount < 0.1) shakeAmount = 0;

    // Framerate-independent camera easing
    cameraY = lerp(cameraY, targetCameraY, 1 - Math.exp(-10 * dt));
    if (Math.abs(targetCameraY - cameraY) < 0.05) {
      cameraY = targetCameraY;
    }

    if (state === STATE.PLAYING && activeBlock) {
      playStartTimer += dt;
      activeBlock.x += activeBlock.dir * activeBlock.speed * dt * 60;

      // Bounce off play corridor edges and reflect overshoot
      const pastEdge = activeBlock.w * 0.3;
      const maxX = playRight() + pastEdge;
      const minX = playLeft() - activeBlock.w - pastEdge;
      if (activeBlock.dir > 0 && activeBlock.x > maxX) {
        activeBlock.x = maxX - (activeBlock.x - maxX);
        activeBlock.dir = -1;
      } else if (activeBlock.dir < 0 && activeBlock.x < minX) {
        activeBlock.x = minX + (minX - activeBlock.x);
        activeBlock.dir = 1;
      }
      activeBlock.normOffset = ((activeBlock.x + activeBlock.w / 2) - W / 2) / S;
    }

    if (state === STATE.GAME_OVER) {
      gameOverTimer += dt;
      if (fallingBlock) {
        fallingBlock.vy += 0.4 * (S / 720) * dt * 60;
        fallingBlock.y += fallingBlock.vy * dt * 60;
        fallingBlock.rot += 0.03 * dt * 60;
        if (gameOverTimer >= 2 || fallingBlock.y + cameraY > H + fallingBlock.h * 2) {
          fallingBlock = null;
        }
      }
    }

    if (perfectFlash > 0) {
      perfectFlash -= dt * 2;
      if (perfectFlash < 0) perfectFlash = 0;
    }

    updateParticles(dt);
  }

  // ---- Drawing Helpers ----
  function drawRect(x, y, w, h, fill, stroke, glowColor, glowSize) {
    if (w <= 0 || h <= 0) return;
    ctx.save();
    if (glowColor && glowSize) {
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = glowSize;
    }
    ctx.fillStyle = fill;
    ctx.fillRect(x, y, w, h);

    ctx.shadowBlur = 0;
    const borderW = clamp(S * 0.003, 1.5, 3);
    const inset = borderW;

    if (stroke && w > borderW && h > borderW) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = borderW;
      ctx.strokeRect(
        x + borderW * 0.5,
        y + borderW * 0.5,
        w - borderW,
        h - borderW
      );
    }

    if (w > inset * 2 && h > inset * 2) {
      const innerW = w - inset * 2;
      const ramp = BLOCK_RAMPS[fill];
      if (ramp) {
        // Hue-shifted Sweetie 16 3-tone bevels
        ctx.fillStyle = ramp.hi;
        ctx.fillRect(x + inset, y + inset, innerW, Math.max(1, (h - inset * 2) * 0.24));
        const shadeH = Math.max(1, (h - inset * 2) * 0.24);
        ctx.fillStyle = ramp.shade;
        ctx.fillRect(x + inset, y + h - inset - shadeH, innerW, shadeH);
      }
    }
    ctx.restore();
  }

  function drawGrid() {
    ctx.save();
    ctx.globalAlpha = 0.09;
    ctx.strokeStyle = C.LIGHTBLUE;
    ctx.lineWidth = 1;
    const gridSize = S * 0.04;
    const offsetY = cameraY % gridSize;
    for (let y = -gridSize + offsetY; y < H + gridSize; y += gridSize) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    const offsetX = (W / 2) % gridSize;
    for (let x = offsetX; x < W + gridSize; x += gridSize) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawScanlines() {
    ctx.save();
    ctx.globalAlpha = 0.06;
    ctx.fillStyle = C.NAVY;
    for (let y = 0; y < H; y += 3) {
      ctx.fillRect(0, y, W, 1);
    }
    ctx.restore();
  }

  function drawVignette() {
    ctx.save();
    const grad = ctx.createRadialGradient(
      W / 2, H / 2, S * 0.25,
      W / 2, H / 2, Math.max(W, H) * 0.75
    );
    grad.addColorStop(0, "rgba(26,28,44,0)");
    grad.addColorStop(1, "rgba(26,28,44,0.55)");
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  function drawParticles() {
    for (const p of particles) {
      ctx.save();
      ctx.globalAlpha = p.life;
      ctx.fillStyle = p.color;
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 4;
      ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      ctx.restore();
    }
  }

  function drawScore() {
    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "top";

    // Score number
    ctx.fillStyle = C.WHITE;
    ctx.shadowColor = C.CYAN;
    ctx.shadowBlur = 10;
    ctx.font = `bold ${S * 0.06}px 'Courier New', monospace`;
    ctx.fillText(score, W / 2, H * 0.02);

    // Combo indicator
    if (combo > 1) {
      ctx.shadowColor = C.YELLOW;
      ctx.shadowBlur = 15;
      ctx.fillStyle = C.YELLOW;
      ctx.font = `bold ${S * 0.03}px 'Courier New', monospace`;
      ctx.fillText(`PERFECT x${combo}`, W / 2, H * 0.02 + S * 0.07);
    }

    // High score
    ctx.shadowBlur = 0;
    ctx.fillStyle = C.GRAY;
    ctx.font = `${S * 0.025}px 'Courier New', monospace`;
    ctx.textAlign = "right";
    ctx.fillText("HI " + highScore, W - S * 0.03, H * 0.02);

    ctx.restore();
  }

  function drawMuteButton() {
    const b = getMuteBtnRect();
    const muted = sfx.isMuted();
    const cx = b.x + b.w / 2;
    const cy = b.y + b.h / 2;
    const r = b.w * 0.24;

    ctx.save();
    // Button panel
    ctx.fillStyle = "rgba(51, 60, 87, 0.78)";
    ctx.strokeStyle = muted ? C.SLATE : C.LIGHTBLUE;
    ctx.lineWidth = 1.5;
    if (!muted) {
      ctx.shadowColor = C.CYAN;
      ctx.shadowBlur = 8;
    }
    ctx.fillRect(b.x, b.y, b.w, b.h);
    ctx.strokeRect(b.x, b.y, b.w, b.h);

    // Speaker icon
    ctx.shadowBlur = 0;
    ctx.fillStyle = muted ? C.GRAY : C.CYAN;
    ctx.beginPath();
    ctx.moveTo(cx - r * 1.15, cy - r * 0.42);
    ctx.lineTo(cx - r * 0.55, cy - r * 0.42);
    ctx.lineTo(cx + r * 0.05, cy - r * 0.95);
    ctx.lineTo(cx + r * 0.05, cy + r * 0.95);
    ctx.lineTo(cx - r * 0.55, cy + r * 0.42);
    ctx.lineTo(cx - r * 1.15, cy + r * 0.42);
    ctx.closePath();
    ctx.fill();

    ctx.lineCap = "round";
    ctx.lineWidth = Math.max(1.5, b.w * 0.055);
    if (muted) {
      ctx.strokeStyle = C.RED;
      ctx.beginPath();
      ctx.moveTo(cx + r * 0.4, cy - r * 0.48);
      ctx.lineTo(cx + r * 1.15, cy + r * 0.48);
      ctx.moveTo(cx + r * 1.15, cy - r * 0.48);
      ctx.lineTo(cx + r * 0.4, cy + r * 0.48);
      ctx.stroke();
    } else {
      ctx.strokeStyle = C.CYAN;
      ctx.beginPath();
      ctx.arc(cx + r * 0.12, cy, r * 0.55, -Math.PI * 0.35, Math.PI * 0.35);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(cx + r * 0.12, cy, r * 0.98, -Math.PI * 0.35, Math.PI * 0.35);
      ctx.stroke();
    }
    ctx.restore();
  }

  // ---- Title Screen ----
  function drawTitle() {
    const pulse = Math.sin(titlePulse) * 0.5 + 0.5;
    const lineSpan = Math.min(W * 0.8, S * 0.9);

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Decorative lines
    ctx.strokeStyle = C.LIGHTBLUE;
    ctx.globalAlpha = 0.3 + pulse * 0.2;
    ctx.lineWidth = 1;
    for (let i = 0; i < 5; i++) {
      const y = H * 0.15 + i * H * 0.03;
      ctx.beginPath();
      ctx.moveTo(W / 2 - lineSpan / 2, y);
      ctx.lineTo(W / 2 + lineSpan / 2, y);
      ctx.stroke();
    }

    // Title
    ctx.globalAlpha = 1;
    ctx.shadowColor = C.CYAN;
    ctx.shadowBlur = 20 + pulse * 15;
    ctx.fillStyle = C.WHITE;
    ctx.font = `bold ${S * 0.12}px 'Courier New', monospace`;
    ctx.fillText("TECHNI", W / 2, H * 0.35);
    ctx.fillStyle = C.CYAN;
    ctx.shadowColor = C.LIGHTBLUE;
    ctx.fillText("STACK", W / 2, H * 0.47);

    // Subtitle
    ctx.shadowBlur = 8;
    ctx.shadowColor = C.LIGHTBLUE;
    ctx.fillStyle = C.LIGHTBLUE;
    ctx.font = `${S * 0.03}px 'Courier New', monospace`;
    ctx.fillText("/// BUILD THE TOWER ///", W / 2, H * 0.58);

    // Prompt
    ctx.shadowBlur = 0;
    ctx.globalAlpha = 0.5 + pulse * 0.5;
    ctx.fillStyle = C.WHITE;
    ctx.font = `${S * 0.035}px 'Courier New', monospace`;
    ctx.fillText("[ PRESS SPACE / TAP TO START ]", W / 2, H * 0.72);

    // High score on title
    if (highScore > 0) {
      ctx.globalAlpha = 0.6;
      ctx.fillStyle = C.GRAY;
      ctx.font = `${S * 0.025}px 'Courier New', monospace`;
      ctx.fillText("HIGH SCORE: " + highScore, W / 2, H * 0.82);
    }

    // Controls hint
    ctx.globalAlpha = 0.3;
    ctx.fillStyle = C.GRAY;
    ctx.font = `${S * 0.02}px 'Courier New', monospace`;
    ctx.fillText("SPACE / ENTER / TAP to drop blocks", W / 2, H * 0.90);

    ctx.restore();
  }

  // ---- Game Over Screen ----
  function drawGameOver() {
    const fadeIn = clamp(gameOverTimer, 0, 1);

    ctx.save();
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Dim overlay
    ctx.globalAlpha = fadeIn * 0.65;
    ctx.fillStyle = C.BLACK;
    ctx.fillRect(0, 0, W, H);

    ctx.globalAlpha = fadeIn;

    // GAME OVER text
    ctx.shadowColor = C.RED;
    ctx.shadowBlur = 25;
    ctx.fillStyle = C.RED;
    ctx.font = `bold ${S * 0.1}px 'Courier New', monospace`;
    ctx.fillText("GAME OVER", W / 2, H * 0.3);

    // Score
    ctx.shadowColor = C.CYAN;
    ctx.shadowBlur = 12;
    ctx.fillStyle = C.WHITE;
    ctx.font = `bold ${S * 0.06}px 'Courier New', monospace`;
    ctx.fillText("SCORE: " + score, W / 2, H * 0.45);

    // High score
    ctx.shadowColor = C.YELLOW;
    ctx.shadowBlur = isNewHighScore ? 20 : 8;
    ctx.fillStyle = isNewHighScore ? C.YELLOW : C.GRAY;
    ctx.font = `${S * 0.035}px 'Courier New', monospace`;
    if (isNewHighScore) {
      ctx.fillText("★ NEW HIGH SCORE ★", W / 2, H * 0.55);
    }
    ctx.fillText("HIGH SCORE: " + highScore, W / 2, H * 0.62);

    // New game prompt
    if (gameOverTimer > 0.8) {
      const pulse = Math.sin(titlePulse * 2) * 0.5 + 0.5;
      ctx.globalAlpha = fadeIn * (0.4 + pulse * 0.6);
      ctx.shadowBlur = 0;
      ctx.fillStyle = C.WHITE;
      ctx.font = `${S * 0.03}px 'Courier New', monospace`;
      ctx.fillText("[ PRESS TO PLAY AGAIN ]", W / 2, H * 0.78);
    }

    ctx.restore();
  }

  // ---- Main Render ----
  function render() {
    ctx.clearRect(0, 0, W, H);

    // Background
    ctx.fillStyle = C.BLACK;
    ctx.fillRect(0, 0, W, H);

    drawGrid();

    ctx.save();
    // Screen shake
    if (shakeAmount > 0) {
      ctx.translate(
        (Math.random() - 0.5) * shakeAmount * 2,
        (Math.random() - 0.5) * shakeAmount * 2
      );
    }

    // Camera transform
    ctx.save();
    ctx.translate(0, cameraY);

    // Draw stacked blocks (cull off-screen blocks)
    const time = performance.now() / 1000;
    const edgeLineW = clamp(S * 0.0018, 1, 2);
    const edgeGlow = clamp(S * 0.008, 4, 10);
    for (let i = 0; i < blocks.length; i++) {
      const b = blocks[i];
      const screenY = b.y + cameraY;
      if (screenY > H + b.h || screenY + b.h < -b.h) continue;

      const glow = b.glow * (0.7 + Math.sin(time * 2 + i * 0.5) * 0.3) * S * 0.005;
      drawRect(b.x, b.y, b.w, b.h, b.color, C.WHITE, b.color, clamp(glow, 4, 20));

      // Edge glow line
      ctx.save();
      ctx.globalAlpha = 0.4;
      ctx.strokeStyle = C.CYAN;
      ctx.lineWidth = edgeLineW;
      ctx.shadowColor = C.CYAN;
      ctx.shadowBlur = edgeGlow;
      ctx.beginPath();
      ctx.moveTo(b.x, b.y);
      ctx.lineTo(b.x + b.w, b.y);
      ctx.stroke();
      ctx.restore();
    }

    // Draw active block
    if (activeBlock) {
      const ab = activeBlock;
      const glowPulse = GLOW_PULSE_MIN + (Math.sin(time * 4) * 0.5 + 0.5) * (GLOW_PULSE_MAX - GLOW_PULSE_MIN);
      drawRect(
        ab.x, ab.y, ab.w, ab.h,
        ab.color, C.WHITE, ab.color,
        glowPulse * S * 0.006
      );

      // Direction indicator arrows
      ctx.save();
      ctx.globalAlpha = 0.3;
      ctx.fillStyle = C.CYAN;
      const arrowY = ab.y - S * 0.02;
      const arrowSize = S * 0.015;
      for (let i = 0; i < 3; i++) {
        const ax = ab.x + ab.w / 2 + (i - 1) * arrowSize * 3 - arrowSize * 0.5;
        ctx.beginPath();
        if (ab.dir > 0) {
          ctx.moveTo(ax, arrowY);
          ctx.lineTo(ax + arrowSize, arrowY + arrowSize / 2);
          ctx.lineTo(ax, arrowY + arrowSize);
        } else {
          ctx.moveTo(ax + arrowSize, arrowY);
          ctx.lineTo(ax, arrowY + arrowSize / 2);
          ctx.lineTo(ax + arrowSize, arrowY + arrowSize);
        }
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Falling block (game over animation)
    if (fallingBlock) {
      ctx.save();
      const fb = fallingBlock;
      ctx.translate(fb.x + fb.w / 2, fb.y + fb.h / 2);
      ctx.rotate(fb.rot);
      ctx.globalAlpha = clamp(1 - gameOverTimer * 0.5, 0, 1);
      drawRect(-fb.w / 2, -fb.h / 2, fb.w, fb.h, fb.color, C.RED, C.RED, 15);
      ctx.restore();
    }

    // Particles (in camera space)
    drawParticles();

    ctx.restore(); // end camera transform

    // Perfect flash overlay (full viewport regardless of cameraY)
    if (perfectFlash > 0) {
      ctx.save();
      ctx.globalAlpha = perfectFlash * 0.15;
      ctx.fillStyle = C.YELLOW;
      ctx.fillRect(-50, -50, W + 100, H + 100);
      ctx.restore();
    }

    // Border decoration (cyberpunk frame)
    ctx.strokeStyle = C.LIGHTBLUE;
    ctx.globalAlpha = 0.2;
    ctx.lineWidth = 2;
    const margin = S * 0.01;
    const cornerLen = S * 0.04;
    // Top-left
    ctx.beginPath();
    ctx.moveTo(margin, margin + cornerLen);
    ctx.lineTo(margin, margin);
    ctx.lineTo(margin + cornerLen, margin);
    ctx.stroke();
    // Top-right
    ctx.beginPath();
    ctx.moveTo(W - margin - cornerLen, margin);
    ctx.lineTo(W - margin, margin);
    ctx.lineTo(W - margin, margin + cornerLen);
    ctx.stroke();
    // Bottom-left
    ctx.beginPath();
    ctx.moveTo(margin, H - margin - cornerLen);
    ctx.lineTo(margin, H - margin);
    ctx.lineTo(margin + cornerLen, H - margin);
    ctx.stroke();
    // Bottom-right
    ctx.beginPath();
    ctx.moveTo(W - margin - cornerLen, H - margin);
    ctx.lineTo(W - margin, H - margin);
    ctx.lineTo(W - margin, H - margin - cornerLen);
    ctx.stroke();

    ctx.restore(); // end shake transform

    drawVignette();
    drawScanlines();

    // UI overlays (no camera, no shake)
    if (state === STATE.TITLE) {
      drawTitle();
    } else if (state === STATE.PLAYING) {
      drawScore();
    } else if (state === STATE.GAME_OVER) {
      drawScore();
      drawGameOver();
    }
    drawMuteButton();
  }

  // ---- Read-only Telemetry Hook ----
  window.__TECHNI_STACK__ = {
    getState: function () {
      const prev = blocks.length > 0 ? blocks[blocks.length - 1] : null;
      return {
        state: state,
        stateName: state === STATE.TITLE ? "TITLE" : state === STATE.PLAYING ? "PLAYING" : "GAME_OVER",
        score: score,
        highScore: highScore,
        isNewHighScore: isNewHighScore,
        combo: combo,
        blocksCount: blocks.length,
        activeBlock: activeBlock ? {
          x: activeBlock.x,
          y: activeBlock.y,
          w: activeBlock.w,
          h: activeBlock.h,
          dir: activeBlock.dir,
          speed: activeBlock.speed,
        } : null,
        prevBlock: prev ? {
          x: prev.x,
          y: prev.y,
          w: prev.w,
          h: prev.h,
        } : null,
        cameraY: cameraY,
        targetCameraY: targetCameraY,
        gameOverTimer: gameOverTimer,
        playStartTimer: playStartTimer,
        particlesCount: particles.length,
        muteBtnRect: getMuteBtnRect(),
        audio: sfx.getStats(),
      };
    },
  };

  // ---- Game Loop ----
  function gameLoop(timestamp) {
    const dt = lastTimestamp ? Math.max(0, Math.min((timestamp - lastTimestamp) / 1000, 0.05)) : 1 / 60;
    lastTimestamp = timestamp;

    update(dt);
    render();

    requestAnimationFrame(gameLoop);
  }

  requestAnimationFrame(gameLoop);

})();
