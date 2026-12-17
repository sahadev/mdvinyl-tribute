/* ============================================================
   app.js — 谜底黑胶 · 真机质感还原 v2
   素材与参数提取自 Android 2.6.8（预渲染贴图 / 20s 每圈 / 唱针角度分区）
   ============================================================ */
(function () {
  'use strict';
  const { TAU, clamp, mix, shade, ALBUMS } = window.MDV;
  const $ = s => document.querySelector(s);
  const $$ = (s, root) => Array.from((root || document).querySelectorAll(s));
  const rad = d => d * Math.PI / 180;

  /* ---------- logical geometry (400 × 880) ---------- */
  const W = 400, H = 880;
  const DISC = { cx: 118, cy: 303, r: 234.5, labelR: 107 };
  const PIVOT = { x: 337.7, y: 108.2 };
  const ARM = {
    REST: -4.0, MIN: -8.0, OUT: 8.6, START: 14.1, END: 33.4, SPAN: 19.3,
    imgW: 154.4, imgH: 515.2, ax: 77.8, ay: 42.3,
    tipLocal: { x: 2.0, y: 408.0 }, hitLocal: { x: 6.8, y: 391.6 }
  };
  const ROT_PERIOD = 20; // seconds per revolution (real app: tween 20000ms linear)

  /* ---------- dom ---------- */
  const app = $('#app');
  const stage = $('#stage');
  const scene = $('#scene');
  const discCv = $('#disc');
  const dctx = discCv.getContext('2d');
  const armImg = $('#armImg');
  const baseImg = $('#baseImg');
  const armHit = $('#armHit');
  const dragTip = $('#dragTip');
  const bgBlur = $('#bgBlur');
  const trTitle = $('#trTitle');
  const trArtist = $('#trArtist');
  const trackInfo = $('#trackInfo');
  const btnPlay = $('#btnPlay');
  const playLabel = $('#playLabel');
  const appClasses = app.classList;

  /* ---------- state ---------- */
  const state = {
    albumPos: 0, ti: 0,
    playing: true,
    progress: 0.03,
    rot: -32,
    armAngle: 14.1,
    dragging: false,
    theme: 'black',
    style: 'splash',
    soundOn: true,
    busy: false,
    bitmap: null,
    sleeveOpen: false,
  };

  const curAlbum = () => ALBUMS[state.albumPos];
  const curTrack = () => {
    const ts = curAlbum().tracks;
    return ts[clamp(state.ti, 0, ts.length - 1)];
  };
  const fmt = s => { s = Math.max(0, Math.floor(s)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

  /* ============================================================
     ASSETS
     ============================================================ */
  const ASSET_FILES = [
    'record_classic.webp',
    'record_base.webp',
    'marble.webp',
    'pattern_splat.webp',
    'pattern_burst.webp',
    'noise.png',
    'arm_black.png', 'arm_white.png', 'arm_pureblack.png',
    'base_black.webp', 'base_white.webp', 'base_orange.webp',
    'base_pureblack.webp', 'base_glass.png',
    'grain.webp', 'spindle.png'
  ];
  const IM = {};
  function okImg(name) { const im = IM[name]; return !!(im && im.complete && im.naturalWidth > 0); }
  function drawImg(g, name) {
    if (!okImg(name)) return;
    const args = Array.prototype.slice.call(arguments, 2);
    g.drawImage.apply(g, [IM[name]].concat(args));
  }
  function loadAssets() {
    return new Promise(resolve => {
      let left = ASSET_FILES.length;
      if (!left) return resolve();
      const done = () => { if (--left === 0) resolve(); };
      ASSET_FILES.forEach(f => {
        const im = new Image();
        let tries = 0;
        const load = () => { tries++; im.src = 'assets/' + f + (tries > 1 ? '?r=' + tries : ''); };
        im.onload = done;
        im.onerror = () => { if (tries < 3) setTimeout(load, 300 * tries); else done(); };
        load();
        IM[f] = im;
      });
    });
  }

  /* ============================================================
     COLOUR HELPERS
     ============================================================ */
  function hexToRgb(h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function palOf(a) {
    const v = a.vinyl;
    return {
      light: mix(v.g1, '#ffffff', 0.28),
      mid: v.base,
      dark: mix(v.g2, '#000000', 0.22)
    };
  }
  function tintCanvas(img, color, size) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    if (!(img && img.complete && img.naturalWidth)) return c;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0, size, size);
    x.globalCompositeOperation = 'source-in';
    x.fillStyle = color; x.fillRect(0, 0, size, size);
    return c;
  }
  function luminanceCanvas(img, color, size, gain, lift) {
    const c = document.createElement('canvas'); c.width = c.height = size;
    if (!(img && img.complete && img.naturalWidth)) return c;
    const x = c.getContext('2d');
    x.drawImage(img, 0, 0, size, size);
    const d = x.getImageData(0, 0, size, size), p = d.data;
    const [r, g, b] = hexToRgb(color);
    for (let i = 0; i < p.length; i += 4) {
      const lum = (p[i] * 0.299 + p[i + 1] * 0.587 + p[i + 2] * 0.114) / 255;
      const a = clamp((lum - lift) * (gain == null ? 1 : gain), 0, 1);
      p[i] = r; p[i + 1] = g; p[i + 2] = b;
      p[i + 3] = Math.round(p[i + 3] * a);
    }
    x.putImageData(d, 0, 0);
    return c;
  }
  function sheen(g, S) {
    g.save();
    g.globalCompositeOperation = 'overlay';
    const gr = g.createLinearGradient(0, 0, S, S);
    gr.addColorStop(0, 'rgba(255,255,255,.16)');
    gr.addColorStop(.32, 'rgba(255,255,255,.03)');
    gr.addColorStop(.6, 'rgba(255,255,255,0)');
    gr.addColorStop(.85, 'rgba(255,255,255,.07)');
    gr.addColorStop(1, 'rgba(255,255,255,.13)');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    g.restore();
  }

  /* ============================================================
     DISC COMPOSER (textures -> one bitmap, rotates as rigid body)
     ============================================================ */
  function buildDiscBitmap(a, style, S) {
    S = S || 1024;
    const R = S / 2, pal = palOf(a);
    const c = document.createElement('canvas'); c.width = c.height = S;
    const g = c.getContext('2d');
    g.save();
    g.beginPath(); g.arc(R, R, R - 3, 0, TAU); g.clip();

    if (style === 'classic') {
      g.fillStyle = '#000'; g.fillRect(0, 0, S, S);
      drawImg(g, 'record_classic.webp', 0, 0, S, S);
    } else if (style === 'splash') {
      const bg = g.createLinearGradient(0, 0, S * 0.6, S);
      bg.addColorStop(0, mix(pal.light, '#ffffff', 0.3));
      bg.addColorStop(0.5, pal.light);
      bg.addColorStop(1, mix(pal.light, pal.dark, 0.12));
      g.fillStyle = bg; g.fillRect(0, 0, S, S);
      // dark splatter
      const p1 = tintCanvas(IM['pattern_splat.webp'], pal.dark, S);
      g.globalAlpha = 0.93; g.drawImage(p1, 0, 0); g.globalAlpha = 1;
      // light radial streaks
      const p2 = tintCanvas(IM['pattern_burst.webp'], '#ffffff', S);
      g.globalAlpha = 0.55; g.drawImage(p2, 0, 0); g.globalAlpha = 1;
      // grooves / shading
      g.save();
      g.globalCompositeOperation = 'soft-light';
      g.globalAlpha = 0.85;
      drawImg(g, 'record_base.webp', 0, 0, S, S);
      g.restore();
      // subtle face grain
      g.save(); g.globalAlpha = 0.5;
      drawImg(g, 'noise.png', 0, 0, S, S);
      g.restore();
      sheen(g, S);
    } else if (style === 'transparent') {
      const bg = g.createLinearGradient(0, 0, S, S);
      bg.addColorStop(0, mix(pal.mid, '#ffffff', 0.22));
      bg.addColorStop(0.5, pal.mid);
      bg.addColorStop(1, mix(pal.mid, pal.dark, 0.36));
      g.fillStyle = bg; g.fillRect(0, 0, S, S);
      g.save();
      g.globalCompositeOperation = 'overlay';
      g.globalAlpha = 0.78;
      drawImg(g, 'record_base.webp', 0, 0, S, S);
      g.restore();
      // coloured translucent streaks
      const p2 = tintCanvas(IM['pattern_burst.webp'], mix(pal.light, '#ffffff', 0.4), S);
      g.globalAlpha = 0.16; g.drawImage(p2, 0, 0); g.globalAlpha = 1;
      sheen(g, S);
    } else { // marble
      const bg = g.createLinearGradient(0, 0, S, S);
      bg.addColorStop(0, mix(pal.mid, pal.dark, 0.42));
      bg.addColorStop(0.55, mix(pal.mid, pal.dark, 0.62));
      bg.addColorStop(1, mix(pal.dark, '#000000', 0.28));
      g.fillStyle = bg; g.fillRect(0, 0, S, S);
      const baseT = tintCanvas(IM['record_base.webp'], mix(pal.mid, pal.light, 0.35), S);
      g.globalAlpha = 0.62; g.drawImage(baseT, 0, 0); g.globalAlpha = 1;
      const wisp = luminanceCanvas(IM['marble.webp'], mix(pal.light, '#ffffff', 0.42), S, 3.4, 0.42);
      g.globalAlpha = 0.82; g.drawImage(wisp, 0, 0); g.globalAlpha = 1;
      sheen(g, S);
    }

    g.restore(); // clip

    // subtle outer edge
    g.save();
    g.beginPath(); g.arc(R, R, R - 3.5, 0, TAU);
    g.strokeStyle = 'rgba(0,0,0,.28)'; g.lineWidth = Math.max(1, S * 0.003); g.stroke();
    g.restore();

    // ---- label: album cover in centre ----
    const lr = (DISC.labelR / DISC.r) * R;
    g.save();
    g.beginPath(); g.arc(R, R, lr, 0, TAU); g.clip();
    const img = a.img;
    if (img && img.complete && img.naturalWidth) g.drawImage(img, R - lr, R - lr, lr * 2, lr * 2);
    else { g.fillStyle = pal.mid; g.fillRect(R - lr, R - lr, lr * 2, lr * 2); }
    g.restore();
    // label edge ring
    g.save();
    g.beginPath(); g.arc(R, R, lr, 0, TAU);
    g.lineWidth = Math.max(1.2, S * 0.0022); g.strokeStyle = 'rgba(0,0,0,.26)'; g.stroke();
    g.beginPath(); g.arc(R, R, lr - S * 0.004, 0, TAU);
    g.lineWidth = Math.max(0.8, S * 0.0014); g.strokeStyle = 'rgba(255,255,255,.10)'; g.stroke();
    g.restore();

    // spindle
    if (okImg('spindle.png')) {
      const sw = S * 0.062;
      g.drawImage(IM['spindle.png'], R - sw / 2, R - sw / 2, sw, sw);
    }
    return c;
  }

  let discBitmap = null;
  function rebuildDisc() {
    try {
      discBitmap = buildDiscBitmap(curAlbum(), state.style, 1024);
    } catch (e) {
      if (window.console) console.warn('[disc]', e);
    }
    renderDisc();
  }
  function renderDisc() {
    if (!discBitmap) return;
    dctx.setTransform(1, 0, 0, 1, 0, 0);
    dctx.clearRect(0, 0, 1024, 1024);
    dctx.save();
    dctx.translate(512, 512);
    dctx.rotate(rad(state.rot));
    dctx.drawImage(discBitmap, -512, -512);
    dctx.restore();
  }

  /* ============================================================
     ARM
     ============================================================ */
  function rotVec(v, deg) {
    const r = rad(deg), c = Math.cos(r), s = Math.sin(r);
    return { x: v.x * c - v.y * s, y: v.x * s + v.y * c };
  }
  function armPoint(local, deg) {
    const p = rotVec(local, deg);
    return { x: PIVOT.x + p.x, y: PIVOT.y + p.y };
  }
  function applyArm() {
    armImg.style.transform = 'rotate(' + state.armAngle.toFixed(3) + 'deg)';
    const hp = armPoint(ARM.hitLocal, state.armAngle);
    armHit.style.left = hp.x.toFixed(1) + 'px';
    armHit.style.top = hp.y.toFixed(1) + 'px';
    if (state.dragging) {
      const tp = armPoint(ARM.tipLocal, state.armAngle);
      dragTip.style.left = clamp(tp.x, 64, 336).toFixed(1) + 'px';
      dragTip.style.top = clamp(tp.y - 12, 80, 820).toFixed(1) + 'px';
    }
  }

  /* ============================================================
     AUDIO (procedural crackle / thud / click)
     ============================================================ */
  const Sound = {
    ctx: null, master: null, crackleGain: null, muted: false,
    init() {
      if (this.ctx) return;
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try {
        const c = this.ctx = new AC();
        this.master = c.createGain();
        this.master.gain.value = state.soundOn ? 0.9 : 0;
        this.master.connect(c.destination);
        const len = c.sampleRate * 3 | 0;
        const buf = c.createBuffer(1, len, c.sampleRate);
        const d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) {
          let v = (Math.random() * 2 - 1) * 0.012;
          if (Math.random() < 0.0005) {
            const amp = 0.3 + Math.random() * 0.7, w = 4 + Math.floor(Math.random() * 26);
            for (let j = 0; j < w && i + j < len; j++) v += amp * Math.exp(-j / 5) * (Math.random() * 2 - 1);
          }
          d[i] = v;
        }
        const src = c.createBufferSource(); src.buffer = buf; src.loop = true;
        const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 700;
        const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 6200;
        const g = c.createGain(); g.gain.value = 0;
        src.connect(hp); hp.connect(lp); lp.connect(g); g.connect(this.master);
        src.start();
        this.crackleGain = g;
      } catch (e) { this.ctx = null; }
    },
    resume() { this.init(); if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume(); },
    setCrackle(on) {
      if (!this.crackleGain || !this.ctx) return;
      this.crackleGain.gain.setTargetAtTime(on && state.soundOn ? 0.22 : 0, this.ctx.currentTime, 0.12);
    },
    burst(dur, vol, freq, type) {
      if (!this.ctx || !state.soundOn) return;
      const c = this.ctx, n = Math.max(1, c.sampleRate * dur | 0);
      const b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
      const s = c.createBufferSource(); s.buffer = b;
      const f = c.createBiquadFilter(); f.type = type || 'bandpass'; f.frequency.value = freq || 1200; f.Q.value = 0.9;
      const g = c.createGain(); g.gain.value = vol;
      s.connect(f); f.connect(g); g.connect(this.master); s.start();
    },
    tone(f0, f1, dur, vol, type) {
      if (!this.ctx || !state.soundOn) return;
      const c = this.ctx, t = c.currentTime;
      const o = c.createOscillator(); o.type = type || 'sine';
      o.frequency.setValueAtTime(f0, t);
      if (f1) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      const g = c.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(vol, t + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.05);
    },
    thud() { this.tone(82, 46, 0.3, 0.45, 'sine'); this.tone(128, 60, 0.12, 0.2, 'triangle'); this.burst(0.09, 0.28, 900, 'lowpass'); },
    lift() { this.burst(0.05, 0.16, 2200); this.tone(190, 120, 0.07, 0.07, 'triangle'); },
    tick() { this.burst(0.02, 0.22, 2600); this.tone(1100, 850, 0.024, 0.05, 'square'); }
  };
  function haptic(ms) { if (navigator.vibrate) { try { navigator.vibrate(ms); } catch (_) { } } }

  /* ============================================================
     UI SYNC
     ============================================================ */
  function updateTrackUI(animate) {
    const a = curAlbum(), t = curTrack();
    trTitle.textContent = t[0];
    trArtist.textContent = a.artist;
    if (animate) {
      trackInfo.classList.remove('swap'); void trackInfo.offsetWidth; trackInfo.classList.add('swap');
    }
    // cover var for blur theme & theme swatch
    app.style.setProperty('--cover', 'url("' + a.coverURL + '")');
    bgBlur.style.backgroundImage = 'url("' + a.coverURL + '")';
    if (state.sleeveOpen) renderSleeveTracks();
  }
  function syncPlayUI() {
    btnPlay.classList.toggle('playing', state.playing);
    playLabel.textContent = state.playing ? 'PAUSE' : 'PLAY';
  }
  function setPlaying(on, opts) {
    opts = opts || {};
    if (state.playing === on) { syncPlayUI(); return; }
    state.playing = on;
    if (on) {
      Sound.resume();
      Sound.setCrackle(true);
      if (!opts.silent) Sound.thud();
    } else {
      Sound.setCrackle(false);
      if (!opts.silent) Sound.lift();
    }
    syncPlayUI();
  }

  /* ============================================================
     TRACK CHANGES
     ============================================================ */
  function changeTrack(dir) {
    let ai = state.albumPos, ti = state.ti + dir;
    const n = ALBUMS.length;
    if (ti < 0) { ai = (ai - 1 + n) % n; ti = ALBUMS[ai].tracks.length - 1; }
    else if (ti >= ALBUMS[ai].tracks.length) { ai = (ai + 1) % n; ti = 0; }
    const albumChanged = ai !== state.albumPos;
    state.albumPos = ai; state.ti = ti;
    state.progress = 0;
    if (albumChanged) rebuildDisc();
    updateTrackUI(true);
  }
  function selectTrack(i) {
    const changed = i !== state.ti;
    state.ti = clamp(i, 0, curAlbum().tracks.length - 1);
    state.progress = 0;
    setPlaying(true, { silent: false });
    Sound.thud();
    updateTrackUI(true);
    if (!changed) rebuildDisc();
  }

  function anim(el, kf, opts) {
    try {
      const a = el.animate(kf, opts);
      return a.finished.catch(() => { });
    } catch (e) { return Promise.resolve(); }
  }
  async function swipeCommit(dir, fromDx) {
    if (state.busy) return;
    state.busy = true;
    scene.style.transform = '';
    scene.style.opacity = '';
    const out = dir > 0 ? -150 : 150;
    await anim(scene, [
      { transform: 'translateX(' + fromDx + 'px)', opacity: 1 },
      { transform: 'translateX(' + out + 'px)', opacity: 0 }
    ], { duration: 190, easing: 'cubic-bezier(.4,0,1,1)' });
    changeTrack(dir);
    const inn = dir > 0 ? 140 : -140;
    scene.style.transform = 'translateX(' + inn + 'px)'; scene.style.opacity = '0';
    await anim(scene, [
      { transform: 'translateX(' + inn + 'px)', opacity: 0 },
      { transform: 'translateX(0)', opacity: 1 }
    ], { duration: 380, easing: 'cubic-bezier(.2,.8,.2,1)' });
    scene.style.transform = ''; scene.style.opacity = '';
    state.busy = false;
  }

  /* ============================================================
     TONEARM INTERACTION  (real geometry & zones)
     ============================================================ */
  function toLogical(e) {
    const r = stage.getBoundingClientRect();
    const k = r.width / W;
    return { x: (e.clientX - r.left) / k, y: (e.clientY - r.top) / k };
  }
  function zoneOf(ang) {
    if (ang >= ARM.END - 0.02) return 'end';
    if (ang >= ARM.START) return 'rec';
    if (ang >= ARM.OUT) return 'zone';
    return 'off';
  }
  let drag = null;

  armHit.addEventListener('pointerdown', e => {
    if (state.busy) return;
    e.preventDefault(); e.stopPropagation();
    Sound.resume();
    drag = { id: e.pointerId, wasPlaying: state.playing, zone: zoneOf(state.armAngle), ang: state.armAngle };
    state.dragging = true;
    app.classList.add('dragging');
    appClasses.remove('hint-on');
    try { armHit.setPointerCapture(e.pointerId); } catch (_) { }
    haptic(10);
    dragTip.classList.add('on');
    updateDragTip();
    Sound.setCrackle(false);
  });
  armHit.addEventListener('pointermove', e => {
    if (!drag || e.pointerId !== drag.id) return;
    const p = toLogical(e);
    let ang = Math.atan2(PIVOT.x - p.x, Math.max(2, p.y - PIVOT.y)) * 180 / Math.PI;
    ang = clamp(ang, ARM.MIN, ARM.END);
    const z = zoneOf(ang);
    if (z !== drag.zone) {
      if (z === 'zone') { haptic(8); Sound.tick(); }
      else if (z === 'end') { haptic(14); }
      drag.zone = z;
    }
    drag.ang = ang;
    state.armAngle = ang;
    updateDragTip(ang);
  });
  function updateDragTip(ang) {
    if (ang == null) ang = state.armAngle;
    const t = curTrack();
    const p = ang >= ARM.START ? clamp((ang - ARM.START) / ARM.SPAN, 0, 1) : 0;
    dragTip.textContent = fmt(p * t[1]) + ' / ' + fmt(t[1]);
    // preview rotation of label not changed while dragging (real app seeks after drop)
  }
  function endDrag(e) {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    const d = drag; drag = null;
    state.dragging = false;
    app.classList.remove('dragging');
    dragTip.classList.remove('on');
    haptic(10);
    const ang = state.armAngle;
    const was = d.wasPlaying;
    if (ang >= ARM.START) {
      state.progress = clamp((ang - ARM.START) / ARM.SPAN, 0, 1);
      if (was) {
        // was already playing: seek only (music keeps going)
        Sound.setCrackle(true);
        state.playing = true; syncPlayUI();
      } else {
        state.playing = false; setPlaying(true, {});
      }
    } else if (ang >= ARM.OUT) {
      state.progress = 0;
      if (was) { state.playing = false; setPlaying(true, { silent: true }); Sound.tick(); }
      else { state.playing = false; setPlaying(true, {}); }
    } else {
      // dropped outside the record → pause (lift the needle back to rest)
      if (was) { state.playing = true; setPlaying(false, {}); }
      else { state.playing = false; syncPlayUI(); }
    }
  }
  armHit.addEventListener('pointerup', endDrag);
  armHit.addEventListener('pointercancel', endDrag);

  /* ============================================================
     SWIPE / TAP ON SCENE
     ============================================================ */
  let sw = null;
  scene.addEventListener('pointerdown', e => {
    if (state.busy || state.dragging) return;
    Sound.resume();
    sw = { id: e.pointerId, x: e.clientX, y: e.clientY, dx: 0, dy: 0 };
    try { scene.setPointerCapture(e.pointerId); } catch (_) { }
  });
  scene.addEventListener('pointermove', e => {
    if (!sw || sw.id !== e.pointerId) return;
    const k = (stage.getBoundingClientRect().width || W) / W;
    sw.dx = (e.clientX - sw.x) / k;
    sw.dy = (e.clientY - sw.y) / k;
    if (!state.busy && Math.abs(sw.dx) > 10 && Math.abs(sw.dx) > Math.abs(sw.dy) * 1.35) {
      scene.style.transform = 'translateX(' + (sw.dx * 0.5).toFixed(1) + 'px)';
    }
  });
  function endSwipe(e) {
    if (!sw || (e && e.pointerId !== sw.id)) return;
    const s = sw; sw = null;
    scene.style.transform = '';
    if (state.busy) return;
    if (Math.abs(s.dx) > 54 && Math.abs(s.dx) > Math.abs(s.dy) * 1.2) {
      haptic(12);
      swipeCommit(s.dx < 0 ? 1 : -1, s.dx * 0.5);
      return;
    }
    if (Math.abs(s.dx) < 8 && Math.abs(s.dy) < 8) {
      const p = toLogical(e);
      if (Math.hypot(p.x - DISC.cx, p.y - DISC.cy) < DISC.labelR + 8) openSleeve();
    }
  }
  scene.addEventListener('pointerup', endSwipe);
  scene.addEventListener('pointercancel', endSwipe);

  /* ============================================================
     CONTROLS / TOP BUTTONS
     ============================================================ */
  btnPlay.addEventListener('click', () => {
    Sound.resume();
    haptic(10);
    if (state.playing) setPlaying(false, {});
    else { setPlaying(true, {}); }
  });
  $('#btnPrev').addEventListener('click', () => {
    Sound.resume();
    haptic(10);
    swipeCommit(-1, 0);
  });
  $('#btnNext').addEventListener('click', () => {
    Sound.resume();
    haptic(10);
    swipeCommit(1, 0);
  });

  /* ============================================================
     SHEETS: style / theme / sleeve
     ============================================================ */
  const sheetBackdrop = $('#sheetBackdrop');
  const styleSheet = $('#styleSheet');
  const themeSheet = $('#themeSheet');
  const sleeveSheet = $('#sleeveSheet');
  let openSheetEl = null;

  function anySheetOpen() { return !!openSheetEl; }
  function openSheet(el) {
    if (openSheetEl && openSheetEl !== el) openSheetEl.classList.remove('on');
    openSheetEl = el;
    el.classList.add('on');
    sheetBackdrop.classList.add('on');
    state.sleeveOpen = el === sleeveSheet;
  }
  function closeSheets() {
    if (openSheetEl) openSheetEl.classList.remove('on');
    openSheetEl = null;
    sheetBackdrop.classList.remove('on');
    state.sleeveOpen = false;
  }
  sheetBackdrop.addEventListener('click', closeSheets);

  /* ---- styles ---- */
  const STYLES = [
    { id: 'classic', name: '经典黑胶' },
    { id: 'transparent', name: '彩胶' },
    { id: 'splash', name: '泼溅' },
    { id: 'marble', name: '大理石' }
  ];
  const styleList = $('#styleList');
  function openStyleSheet() {
    const a = curAlbum();
    styleList.innerHTML = '';
    STYLES.forEach(s => {
      const b = document.createElement('button');
      b.className = 'style-card' + (state.style === s.id ? ' active' : '');
      b.dataset.style = s.id;
      const th = document.createElement('span'); th.className = 'thumb';
      const cv = buildDiscBitmap(a, s.id, 220);
      th.appendChild(cv);
      const nm = document.createElement('span'); nm.textContent = s.name;
      b.appendChild(th); b.appendChild(nm);
      styleList.appendChild(b);
    });
    openSheet(styleSheet);
  }
  styleList.addEventListener('click', e => {
    const b = e.target.closest('.style-card');
    if (!b) return;
    const id = b.dataset.style;
    if (id === state.style) return;
    state.style = id;
    app.dataset.style = id;
    rebuildDisc();
    $$('.style-card', styleList).forEach(x => x.classList.toggle('active', x === b));
    haptic(10);
  });
  $('#btnStyle').addEventListener('click', () => {
    Sound.resume();
    if (openSheetEl === styleSheet) { closeSheets(); return; }
    openStyleSheet();
  });

  /* ---- themes ---- */
  const THEMES = [
    { id: 'white', name: '纯白', arm: 'arm_white.png', base: 'base_white.webp' },
    { id: 'orange', name: '橙', arm: 'arm_white.png', base: 'base_orange.webp' },
    { id: 'black', name: '经典黑', arm: 'arm_black.png', base: 'base_black.webp' },
    { id: 'blur', name: '模糊', arm: 'arm_white.png', base: 'base_glass.png' },
    { id: 'pureblack', name: '纯黑', arm: 'arm_pureblack.png', base: 'base_pureblack.webp' }
  ];
  const themeList = $('#themeList');
  function buildThemeList() {
    themeList.innerHTML = THEMES.map(t =>
      `<button class="theme-card ${state.theme === t.id ? 'active' : ''}" data-tid="${t.id}"><span class="sw sw-${t.id}"></span><span>${t.name}</span></button>`).join('');
  }
  function setTheme(id, opts) {
    state.theme = id;
    app.dataset.theme = id;
    const t = THEMES.find(x => x.id === id) || THEMES[2];
    armImg.src = 'assets/' + t.arm;
    baseImg.src = 'assets/' + t.base;
    $$('.theme-card', themeList).forEach(x => x.classList.toggle('active', x.dataset.tid === id));
    if (!opts || !opts.silent) haptic(10);
  }
  themeList.addEventListener('click', e => {
    const b = e.target.closest('.theme-card');
    if (!b) return;
    if (b.dataset.tid === state.theme) return;
    setTheme(b.dataset.tid);
  });
  $('#btnTheme').addEventListener('click', () => {
    Sound.resume();
    if (openSheetEl === themeSheet) { closeSheets(); return; }
    buildThemeList();
    openSheet(themeSheet);
  });

  /* ---- sleeve (inner) ---- */
  const sleeveTracks = $('#sleeveTracks');
  function openSleeve() {
    renderSleeve();
    openSheet(sleeveSheet);
  }
  function renderSleeve() {
    const a = curAlbum();
    $('#sleeveCover').src = a.coverURL;
    $('#sleeveTitle').textContent = a.title;
    $('#sleeveArtist').textContent = a.artist;
    $('#artistName').textContent = a.artist;
    $('#artistAva').textContent = (a.artist || 'M').trim()[0].toUpperCase();
    sleeveSheet.style.setProperty('--acc', a.accent);
    renderSleeveTracks();
  }
  function renderSleeveTracks() {
    const a = curAlbum();
    sleeveTracks.innerHTML = a.tracks.map((t, i) => `
      <button class="tr-row ${i === state.ti ? 'active' : ''}" data-tr="${i}">
        <span class="tr-num">${String(i + 1).padStart(2, '0')}</span>
        <span class="tr-title">${t[0]}</span>
        <span class="tr-eq"><i></i><i></i><i></i></span>
        <span class="tr-dur">${fmt(t[1])}</span>
      </button>`).join('');
  }
  sleeveTracks.addEventListener('click', e => {
    const row = e.target.closest('.tr-row');
    if (!row) return;
    const i = +row.dataset.tr;
    closeSheets();
    selectTrack(i);
  });
  $('#sleeveClose').addEventListener('click', closeSheets);
  $('#sleeveArtistRow').addEventListener('click', () => toast('艺人页 · 原型未展开'));

  /* ---- toast ---- */
  let toastTimer = null;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg; el.classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('on'), 1700);
  }

  /* ============================================================
     FIT / LOOP / INIT
     ============================================================ */
  function fit() {
    const s = Math.min(innerWidth / W, innerHeight / H);
    app.style.setProperty('--s', Math.max(0.25, s).toFixed(4));
  }
  addEventListener('resize', fit);

  let last = performance.now();
  function frame(now) {
    let dt = (now - last) / 1000; last = now;
    if (dt > 0.05) dt = 0.05;
    if (dt < 0) dt = 0.016;

    /* playback progress + slow rotation */
    if (state.playing && !state.busy) {
      const dur = curTrack()[1];
      state.progress += dt / dur;
      state.rot += dt * (360 / ROT_PERIOD);
      if (state.progress >= 1) {
        state.progress = 0;
        changeTrack(1);
      }
    }

    /* arm follow */
    if (!state.dragging) {
      const target = state.playing ? ARM.START + state.progress * ARM.SPAN : ARM.REST;
      const k = Math.min(1, dt * 13);
      state.armAngle += (target - state.armAngle) * k;
      if (Math.abs(target - state.armAngle) < 0.01) state.armAngle = target;
    }

    applyArm();
    renderDisc();
    requestAnimationFrame(frame);
  }

  async function init() {
    fit();
    await loadAssets();
    window.__V = state;
    appClasses.add('hint-on');
    try {
      setTheme('black', { silent: true });
      buildThemeList();
      updateTrackUI(false);
      syncPlayUI();
      rebuildDisc();
      state.armAngle = ARM.START + state.progress * ARM.SPAN;
      applyArm();
    } catch (e) {
      if (window.console) console.warn('[init]', e);
    }
    requestAnimationFrame(t => { last = t; requestAnimationFrame(frame); });
  }
  init();
})();
