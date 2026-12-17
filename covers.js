/* ============================================================
   covers.js — 专辑数据 + 程序生成的封面 / 配色
   ============================================================ */
(function () {
  'use strict';
  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

  /* ---------- colour helpers ---------- */
  function hexToRgb(h) {
    h = h.replace('#', '');
    if (h.length === 3) h = h.split('').map(c => c + c).join('');
    const n = parseInt(h, 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  }
  function rgbToHex(rgb) {
    return '#' + rgb.map(v => clamp(Math.round(v), 0, 255).toString(16).padStart(2, '0')).join('');
  }
  function mix(a, b, t) {
    const A = hexToRgb(a), B = hexToRgb(b);
    return rgbToHex(A.map((v, i) => v + (B[i] - v) * t));
  }
  function shade(c, amt) { return amt >= 0 ? mix(c, '#ffffff', amt) : mix(c, '#000000', -amt); }
  function withAlpha(hex, a) {
    const [r, g, b] = hexToRgb(hex);
    return `rgba(${r},${g},${b},${a})`;
  }
  function rng(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s + 0x6D2B79F5) >>> 0;
      let t = s;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) {
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }

  /* ---------- canvas helpers ---------- */
  const F_SANS = '"Avenir Next", "Helvetica Neue", "PingFang SC", Arial, sans-serif';
  const F_COND = '"Avenir Next Condensed", "Helvetica Neue", "Arial Narrow", Arial, sans-serif';
  const F_SERIF = '"Didot", "Bodoni 72", "New York", Georgia, "Times New Roman", serif';

  function lg(g, x0, y0, x1, y1, stops) {
    const gr = g.createLinearGradient(x0, y0, x1, y1);
    stops.forEach(s => gr.addColorStop(s[0], s[1]));
    return gr;
  }
  function rg(g, x0, y0, r0, x1, y1, r1, stops) {
    const gr = g.createRadialGradient(x0, y0, r0, x1, y1, r1);
    stops.forEach(s => gr.addColorStop(s[0], s[1]));
    return gr;
  }
  function circle(g, x, y, r) { g.beginPath(); g.arc(x, y, r, 0, TAU); }
  function rr(g, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    g.beginPath();
    g.moveTo(x + r, y);
    g.arcTo(x + w, y, x + w, y + h, r);
    g.arcTo(x + w, y + h, x, y + h, r);
    g.arcTo(x, y + h, x, y, r);
    g.arcTo(x, y, x + w, y, r);
    g.closePath();
  }
  function blob(g, x, y, r, color, a) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, withAlpha(color, a));
    gr.addColorStop(0.55, withAlpha(color, a * 0.55));
    gr.addColorStop(1, withAlpha(color, 0));
    g.fillStyle = gr;
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  function ellipseSoft(g, x, y, rx, ry, rot, color, a) {
    g.save();
    g.translate(x, y); g.rotate(rot); g.scale(1, ry / rx);
    const gr = g.createRadialGradient(0, 0, 0, 0, 0, rx);
    gr.addColorStop(0, withAlpha(color, a));
    gr.addColorStop(0.6, withAlpha(color, a * 0.6));
    gr.addColorStop(1, withAlpha(color, 0));
    g.fillStyle = gr;
    g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.fill();
    g.restore();
  }
  function txt(g, str, x, y, o) {
    o = o || {};
    const size = o.size || 40, weight = o.weight || 600, font = o.font || F_SANS;
    const color = o.color || '#fff', align = o.align || 'left';
    const alpha = o.alpha == null ? 1 : o.alpha, spaced = o.spaced || 0;
    const style = o.style || 'normal', baseline = o.baseline || 'alphabetic';
    g.save();
    g.globalAlpha = alpha;
    g.fillStyle = color;
    g.font = `${style} ${weight} ${size}px ${font}`;
    g.textBaseline = baseline;
    if (!spaced) {
      g.textAlign = align;
      g.fillText(str, x, y);
    } else {
      let total = 0; const ws = [];
      for (const ch of str) { const w = g.measureText(ch).width; ws.push(w); total += w + spaced; }
      total -= spaced;
      let cx = align === 'center' ? x - total / 2 : align === 'right' ? x - total : x;
      g.textAlign = 'left';
      let i = 0;
      for (const ch of str) { g.fillText(ch, cx, y); cx += ws[i++] + spaced; }
    }
    g.restore();
  }
  function grain(g, S, amt, rnd) {
    const img = g.getImageData(0, 0, S, S), d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      const n = (rnd() * 2 - 1) * 255 * amt;
      d[i] = clamp(d[i] + n, 0, 255);
      d[i + 1] = clamp(d[i + 1] + n, 0, 255);
      d[i + 2] = clamp(d[i + 2] + n, 0, 255);
    }
    g.putImageData(img, 0, 0);
  }
  function vignette(g, S, strength) {
    const gr = g.createRadialGradient(S / 2, S / 2, S * 0.32, S / 2, S / 2, S * 0.74);
    gr.addColorStop(0, 'rgba(0,0,0,0)');
    gr.addColorStop(1, `rgba(0,0,0,${strength})`);
    g.fillStyle = gr;
    g.fillRect(0, 0, S, S);
  }

  /* ============================================================
     COVERS
     ============================================================ */
  function artBubble(g, S) {
    g.fillStyle = lg(g, 0, 0, S * 0.3, S, [[0, '#cdebf4'], [0.48, '#7fbad9'], [1, '#2b6a99']]);
    g.fillRect(0, 0, S, S);
    // horizon
    g.fillStyle = 'rgba(255,255,255,.12)';
    g.beginPath(); g.ellipse(S * 0.5, S * 0.9, S * 0.7, S * 0.17, 0, 0, TAU); g.fill();
    // big bubble
    blob(g, S * 0.67, S * 0.4, S * 0.31, '#ffffff', 0.6);
    g.strokeStyle = 'rgba(255,255,255,.62)'; g.lineWidth = S * 0.0045;
    circle(g, S * 0.67, S * 0.4, S * 0.285); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.3)'; g.lineWidth = S * 0.012;
    g.beginPath(); g.arc(S * 0.67, S * 0.4, S * 0.245, Math.PI * 0.95, Math.PI * 1.45); g.stroke();
    // small bubbles
    blob(g, S * 0.23, S * 0.64, S * 0.115, '#eaf9ff', 0.55);
    g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = S * 0.003;
    circle(g, S * 0.23, S * 0.64, S * 0.105); g.stroke();
    blob(g, S * 0.86, S * 0.64, S * 0.04, '#ffffff', 0.6);
    blob(g, S * 0.8, S * 0.75, S * 0.02, '#ffffff', 0.5);
    // type
    txt(g, 'BUBBLE', S * 0.075, S * 0.15, { size: S * 0.098, weight: 500, spaced: S * 0.013, color: '#0b2c45' });
    txt(g, 'REACH', S * 0.075, S * 0.232, { size: S * 0.098, weight: 500, spaced: S * 0.013, color: '#0b2c45' });
    txt(g, 'LUNA MARS', S * 0.078, S * 0.305, { size: S * 0.026, weight: 700, spaced: S * 0.008, color: 'rgba(11,44,69,.72)' });
    txt(g, '01', S * 0.925, S * 0.94, { size: S * 0.05, weight: 500, color: '#fff', alpha: 0.75, align: 'right', font: F_SERIF });
  }

  function artCrimson(g, S) {
    g.fillStyle = rg(g, S * 0.5, S * 0.42, 0, S * 0.5, S * 0.48, S * 0.75, [[0, '#6a1114'], [0.42, '#36080c'], [0.8, '#160306'], [1, '#080103']]);
    g.fillRect(0, 0, S, S);
    blob(g, S * 0.5, S * 0.42, S * 0.4, '#ff4a2a', 0.72);
    blob(g, S * 0.5, S * 0.42, S * 0.2, '#ffb27a', 0.55);
    // arch
    g.fillStyle = '#080103';
    g.beginPath();
    g.moveTo(S * 0.36, S * 0.88); g.lineTo(S * 0.36, S * 0.66);
    g.bezierCurveTo(S * 0.36, S * 0.47, S * 0.64, S * 0.47, S * 0.64, S * 0.66);
    g.lineTo(S * 0.64, S * 0.88); g.closePath(); g.fill();
    g.strokeStyle = 'rgba(255,110,70,.35)'; g.lineWidth = S * 0.003;
    g.beginPath(); g.moveTo(S * 0.36, S * 0.88); g.lineTo(S * 0.36, S * 0.66);
    g.bezierCurveTo(S * 0.36, S * 0.47, S * 0.64, S * 0.47, S * 0.64, S * 0.66);
    g.lineTo(S * 0.64, S * 0.88); g.stroke();
    // type
    txt(g, 'NYX COLLECTIVE', S * 0.078, S * 0.12, { size: S * 0.026, weight: 700, spaced: S * 0.008, color: 'rgba(255,222,205,.78)' });
    txt(g, 'CRIMSON', S * 0.075, S * 0.225, { size: S * 0.105, weight: 700, font: F_COND, spaced: S * 0.016, color: '#f7e7dc' });
    txt(g, 'ROOM', S * 0.075, S * 0.305, { size: S * 0.105, weight: 700, font: F_COND, spaced: S * 0.016, color: '#f7e7dc' });
    txt(g, '02', S * 0.925, S * 0.94, { size: S * 0.05, weight: 500, color: '#f7e7dc', alpha: 0.7, align: 'right', font: F_SERIF });
  }

  function artGaze(g, S) {
    g.fillStyle = '#ede3d1'; g.fillRect(0, 0, S, S);
    // subtle paper warmth
    blob(g, S * 0.2, S * 0.85, S * 0.5, '#f7e7c8', 0.55);
    // eye shape
    const eye = new Path2D();
    eye.moveTo(S * 0.1, S * 0.47);
    eye.bezierCurveTo(S * 0.28, S * 0.2, S * 0.72, S * 0.2, S * 0.9, S * 0.47);
    eye.bezierCurveTo(S * 0.72, S * 0.72, S * 0.28, S * 0.72, S * 0.1, S * 0.47);
    eye.closePath();
    g.save(); g.clip(eye);
    g.fillStyle = '#faf4e8'; g.fillRect(0, 0, S, S);
    // iris
    g.fillStyle = rg(g, S * 0.46, S * 0.42, 0, S * 0.5, S * 0.47, S * 0.25, [[0, '#4a3520'], [0.45, '#241a10'], [1, '#0a0806']]);
    circle(g, S * 0.5, S * 0.47, S * 0.235); g.fill();
    g.strokeStyle = 'rgba(255,235,200,.22)'; g.lineWidth = S * 0.004;
    circle(g, S * 0.5, S * 0.47, S * 0.18); g.stroke();
    circle(g, S * 0.5, S * 0.47, S * 0.135); g.stroke();
    g.fillStyle = '#050403';
    circle(g, S * 0.5, S * 0.47, S * 0.075); g.fill();
    blob(g, S * 0.44, S * 0.4, S * 0.055, '#ffffff', 0.9);
    blob(g, S * 0.57, S * 0.56, S * 0.022, '#ffffff', 0.5);
    g.restore();
    g.strokeStyle = '#12100c'; g.lineWidth = S * 0.009;
    g.stroke(eye);
    // lashes / lines
    g.strokeStyle = 'rgba(18,16,12,.5)'; g.lineWidth = S * 0.003;
    g.beginPath(); g.moveTo(S * 0.1, S * 0.47); g.lineTo(S * 0.04, S * 0.44); g.stroke();
    g.beginPath(); g.moveTo(S * 0.9, S * 0.47); g.lineTo(S * 0.96, S * 0.44); g.stroke();
    // type
    txt(g, 'GAZE', S * 0.075, S * 0.155, { size: S * 0.14, weight: 500, font: F_SERIF, spaced: S * 0.004, color: '#12100c' });
    txt(g, 'Pt. 2', S * 0.235, S * 0.225, { size: S * 0.07, weight: 400, font: F_SERIF, style: 'italic', color: '#12100c' });
    txt(g, 'MARINA VOSS', S * 0.075, S * 0.93, { size: S * 0.026, weight: 700, spaced: S * 0.008, color: 'rgba(18,16,12,.72)' });
    txt(g, '03', S * 0.925, S * 0.93, { size: S * 0.05, weight: 500, color: '#12100c', alpha: 0.8, align: 'right', font: F_SERIF });
  }

  function artBlush(g, S) {
    g.fillStyle = lg(g, S * 0.1, 0, S * 0.9, S, [[0, '#fbe2dc'], [0.45, '#f1a9bb'], [1, '#c4608d']]);
    g.fillRect(0, 0, S, S);
    const cx = S * 0.63, cy = S * 0.45;
    const petals = [[0, 0, 0.30], [1.05, 0.9, 0.24], [2.1, 0.85, 0.26], [3.14, 1, 0.27], [4.2, 0.9, 0.24], [5.25, 0.95, 0.25]];
    petals.forEach((p, i) => {
      const ang = p[0], dist = S * 0.15 * p[1];
      ellipseSoft(g, cx + Math.cos(ang) * dist, cy + Math.sin(ang) * dist, S * p[2] * 0.72, S * p[2] * 0.5, ang + 0.4, i % 2 ? '#ffe9ee' : '#fff4f4', 0.66);
    });
    blob(g, cx, cy, S * 0.09, '#8f2f5e', 0.55);
    blob(g, cx - S * 0.03, cy - S * 0.03, S * 0.04, '#ffe9c9', 0.9);
    blob(g, S * 0.14, S * 0.78, S * 0.22, '#ffd9de', 0.4);
    // type
    txt(g, 'WINTER BLOOM', S * 0.078, S * 0.115, { size: S * 0.026, weight: 700, spaced: S * 0.009, color: 'rgba(77,23,51,.78)' });
    txt(g, 'Blush', S * 0.07, S * 0.82, { size: S * 0.115, weight: 500, font: F_SERIF, style: 'italic', color: '#4d1733' });
    txt(g, 'Hideaway', S * 0.07, S * 0.925, { size: S * 0.115, weight: 500, font: F_SERIF, style: 'italic', color: '#4d1733' });
    txt(g, '04', S * 0.925, S * 0.93, { size: S * 0.05, weight: 500, color: '#4d1733', alpha: 0.7, align: 'right', font: F_SERIF });
  }

  function artPocket(g, S) {
    g.fillStyle = lg(g, S * 0.1, 0, S * 0.8, S, [[0, '#e9f2df'], [0.5, '#b9d3b0'], [1, '#7aa48c']]);
    g.fillRect(0, 0, S, S);
    const leaves = [[0.3, 0.72, -0.75, 0.24, '#2f5d4a', 0.88], [0.48, 0.6, -0.55, 0.22, '#3f7357', 0.85], [0.68, 0.46, -0.42, 0.21, '#2f5d4a', 0.82], [0.22, 0.46, 0.5, 0.16, '#4f8a6e', 0.8], [0.8, 0.68, 0.55, 0.17, '#3f7357', 0.78]];
    leaves.forEach(l => {
      ellipseSoft(g, S * l[0], S * l[1], S * l[3], S * l[3] * 0.46, l[2], l[4], l[5]);
      g.save(); g.translate(S * l[0], S * l[1]); g.rotate(l[2]);
      g.strokeStyle = 'rgba(255,255,255,.28)'; g.lineWidth = S * 0.003;
      g.beginPath(); g.moveTo(-S * l[3] * 0.8, 0); g.lineTo(S * l[3] * 0.8, 0); g.stroke();
      g.restore();
    });
    // daisies
    [[0.66, 0.24], [0.56, 0.33], [0.74, 0.33]].forEach(d => {
      for (let k = 0; k < 6; k++) {
        const a = k / 6 * TAU;
        blob(g, S * d[0] + Math.cos(a) * S * 0.022, S * d[1] + Math.sin(a) * S * 0.022, S * 0.02, '#ffffff', 0.9);
      }
      blob(g, S * d[0], S * d[1], S * 0.014, '#f2c94c', 1);
    });
    txt(g, 'pocket', S * 0.075, S * 0.17, { size: S * 0.105, weight: 500, font: F_SERIF, style: 'italic', color: '#1d3f33' });
    txt(g, 'blooms', S * 0.075, S * 0.27, { size: S * 0.105, weight: 500, font: F_SERIF, style: 'italic', color: '#1d3f33' });
    txt(g, 'meadowline', S * 0.078, S * 0.93, { size: S * 0.03, weight: 600, spaced: S * 0.004, color: 'rgba(29,63,51,.78)' });
    txt(g, '05', S * 0.925, S * 0.93, { size: S * 0.05, weight: 500, color: '#1d3f33', alpha: 0.65, align: 'right', font: F_SERIF });
  }

  function artHearts(g, S) {
    g.fillStyle = lg(g, S * 0.15, 0, S * 0.85, S, [[0, '#ecfa97'], [0.5, '#bceb59'], [1, '#7bc633']]);
    g.fillRect(0, 0, S, S);
    // glass panes
    g.save(); g.translate(S * 0.5, S * 0.42); g.rotate(-0.16);
    g.fillStyle = 'rgba(255,255,255,.26)'; rr(g, -S * 0.28, -S * 0.17, S * 0.56, S * 0.34, S * 0.05); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.78)'; g.lineWidth = S * 0.007; rr(g, -S * 0.28, -S * 0.17, S * 0.56, S * 0.34, S * 0.05); g.stroke();
    g.strokeStyle = 'rgba(255,255,255,.45)'; g.lineWidth = S * 0.004;
    g.beginPath(); g.moveTo(-S * 0.22, -S * 0.1); g.lineTo(S * 0.1, -S * 0.1); g.stroke();
    g.fillStyle = 'rgba(255,255,255,.16)'; rr(g, -S * 0.21, -S * 0.04, S * 0.42, S * 0.15, S * 0.03); g.fill();
    g.restore();
    g.save(); g.translate(S * 0.6, S * 0.33); g.rotate(0.12);
    g.fillStyle = 'rgba(255,255,255,.2)'; rr(g, -S * 0.12, -S * 0.12, S * 0.24, S * 0.24, S * 0.04); g.fill();
    g.strokeStyle = 'rgba(255,255,255,.65)'; g.lineWidth = S * 0.005; rr(g, -S * 0.12, -S * 0.12, S * 0.24, S * 0.24, S * 0.04); g.stroke();
    g.restore();
    // heart
    g.save(); g.translate(S * 0.7, S * 0.55); g.rotate(0.2);
    g.fillStyle = '#ff4d86';
    g.beginPath();
    g.moveTo(0, S * 0.075);
    g.bezierCurveTo(-S * 0.13, -S * 0.02, -S * 0.07, -S * 0.095, 0, -S * 0.035);
    g.bezierCurveTo(S * 0.07, -S * 0.095, S * 0.13, -S * 0.02, 0, S * 0.075);
    g.fill();
    blob(g, -S * 0.03, -S * 0.03, S * 0.025, '#ffffff', 0.8);
    g.restore();
    txt(g, 'NEON FLORA', S * 0.078, S * 0.12, { size: S * 0.026, weight: 700, spaced: S * 0.009, color: 'rgba(16,38,14,.78)' });
    txt(g, 'HEARTS', S * 0.073, S * 0.82, { size: S * 0.1, weight: 800, spaced: S * 0.01, color: '#10260e' });
    txt(g, 'IN GLASS', S * 0.073, S * 0.915, { size: S * 0.1, weight: 800, spaced: S * 0.01, color: '#10260e' });
    txt(g, '06', S * 0.925, S * 0.93, { size: S * 0.05, weight: 500, color: '#10260e', alpha: 0.7, align: 'right', font: F_SERIF });
  }

  function artOrange(g, S) {
    g.fillStyle = lg(g, 0, 0, S, S, [[0, '#ffa62b'], [0.5, '#ff6a1f'], [1, '#ef3e2b']]);
    g.fillRect(0, 0, S, S);
    // ribbons
    function ribbon(color, w, alpha, y0, c1x, c1y, c2x, c2y, y1) {
      g.save(); g.globalAlpha = alpha; g.strokeStyle = color; g.lineWidth = S * w; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-S * 0.08, S * y0);
      g.bezierCurveTo(S * c1x, S * c1y, S * c2x, S * c2y, S * 1.08, S * y1); g.stroke();
      g.restore();
    }
    ribbon('#ffe2b8', 0.065, 0.9, 0.16, 0.3, 0.56, 0.56, -0.05, 0.46);
    ribbon('#ff3d8a', 0.058, 0.86, 0.52, 0.26, 0.94, 0.6, 0.32, 0.86);
    ribbon('#7c5cf6', 0.042, 0.82, 0.76, 0.3, 0.4, 0.64, 1.0, 0.58);
    ribbon('#2a1305', 0.008, 0.55, 0.36, 0.34, 0.78, 0.62, 0.2, 0.66);
    ribbon('#2a1305', 0.006, 0.45, 0.66, 0.24, 0.86, 0.7, 0.5, 0.78);
    txt(g, 'SOFIA MARQUEZ', S * 0.078, S * 0.115, { size: S * 0.026, weight: 700, spaced: S * 0.008, color: 'rgba(36,16,4,.82)' });
    txt(g, 'ORANGE SKY', S * 0.072, S * 0.815, { size: S * 0.1, weight: 700, font: F_COND, spaced: S * 0.014, color: '#241004' });
    txt(g, 'DANCE', S * 0.072, S * 0.92, { size: S * 0.1, weight: 700, font: F_COND, spaced: S * 0.014, color: '#241004' });
    txt(g, '07', S * 0.925, S * 0.14, { size: S * 0.05, weight: 500, color: '#241004', alpha: 0.7, align: 'right', font: F_SERIF });
  }

  function artGolden(g, S) {
    g.fillStyle = rg(g, S * 0.55, S * 0.4, S * 0.05, S * 0.5, S * 0.5, S * 0.8, [[0, '#fbcf77'], [0.35, '#cf8a33'], [0.72, '#6d4118'], [1, '#2a1808']]);
    g.fillRect(0, 0, S, S);
    // abstract profile shapes
    ellipseSoft(g, S * 0.55, S * 0.46, S * 0.3, S * 0.36, 0, '#fff3d6', 0.62);
    g.save();
    g.fillStyle = 'rgba(127,143,60,.66)';
    g.beginPath(); g.ellipse(S * 0.42, S * 0.38, S * 0.13, S * 0.2, -0.5, 0, TAU); g.fill();
    g.fillStyle = 'rgba(255,240,205,.72)';
    g.beginPath(); g.ellipse(S * 0.61, S * 0.35, S * 0.11, S * 0.16, 0.55, 0, TAU); g.fill();
    g.fillStyle = 'rgba(74,46,16,.55)';
    g.beginPath(); g.ellipse(S * 0.53, S * 0.58, S * 0.17, S * 0.11, 0.1, 0, TAU); g.fill();
    g.restore();
    g.strokeStyle = 'rgba(255,225,160,.55)'; g.lineWidth = S * 0.003;
    for (let k = 0; k < 3; k++) { g.beginPath(); g.arc(S * 0.55, S * 0.46, S * (0.2 + k * 0.05), -0.9, 0.5); g.stroke(); }
    blob(g, S * 0.75, S * 0.24, S * 0.1, '#ffe9b8', 0.5);
    txt(g, 'AURORA VALE', S * 0.078, S * 0.115, { size: S * 0.026, weight: 700, spaced: S * 0.008, color: 'rgba(255,240,214,.86)' });
    txt(g, 'Golden', S * 0.07, S * 0.82, { size: S * 0.115, weight: 500, font: F_SERIF, style: 'italic', color: '#fff6e6' });
    txt(g, 'Gaze', S * 0.07, S * 0.925, { size: S * 0.115, weight: 500, font: F_SERIF, style: 'italic', color: '#fff6e6' });
    txt(g, '08', S * 0.925, S * 0.93, { size: S * 0.05, weight: 500, color: '#fff6e6', alpha: 0.75, align: 'right', font: F_SERIF });
  }

  function artVelvet(g, S) {
    g.fillStyle = lg(g, 0, 0, 0, S, [[0, '#1d082f'], [0.5, '#431058'], [1, '#7c1f7e']]);
    g.fillRect(0, 0, S, S);
    blob(g, S * 0.2, S * 0.2, S * 0.35, '#8a2d95', 0.35);
    // stars
    const rnd = rng(99);
    for (let i = 0; i < 26; i++) {
      const x = rnd() * S, y = rnd() * S * 0.5;
      blob(g, x, y, S * (0.004 + rnd() * 0.006), '#ffffff', 0.5 + rnd() * 0.4);
    }
    // sunset arches
    const cols = ['#ffd166', '#ff9f5a', '#ff6f91', '#ff5da2', '#d95fd0', '#a45cf0'];
    for (let k = 0; k < cols.length; k++) {
      g.strokeStyle = cols[k]; g.lineWidth = S * 0.022; g.globalAlpha = 0.92;
      g.beginPath(); g.arc(S * 0.5, S * 0.9, S * (0.1 + k * 0.058), Math.PI, TAU); g.stroke();
    }
    g.globalAlpha = 1;
    blob(g, S * 0.5, S * 0.86, S * 0.09, '#ffd166', 0.95);
    // water lines
    g.fillStyle = 'rgba(29,8,47,.55)'; g.fillRect(0, S * 0.9, S, S * 0.1);
    g.strokeStyle = 'rgba(255,220,240,.3)'; g.lineWidth = S * 0.003;
    for (let i = 0; i < 5; i++) { g.beginPath(); g.moveTo(S * (0.18 + i * 0.03), S * (0.915 + i * 0.015)); g.lineTo(S * (0.82 - i * 0.03), S * (0.915 + i * 0.015)); g.stroke(); }
    txt(g, 'Velvet', S * 0.072, S * 0.15, { size: S * 0.13, weight: 500, font: F_SERIF, color: '#fff4fb' });
    txt(g, 'Nights', S * 0.072, S * 0.255, { size: S * 0.13, weight: 500, font: F_SERIF, style: 'italic', color: '#fff4fb' });
    txt(g, 'LUNA RHODES', S * 0.078, S * 0.965, { size: S * 0.024, weight: 700, spaced: S * 0.008, color: 'rgba(255,240,250,.86)' });
    txt(g, '09', S * 0.925, S * 0.13, { size: S * 0.05, weight: 500, color: '#fff4fb', alpha: 0.75, align: 'right', font: F_SERIF });
  }

  function artSoft(g, S) {
    g.fillStyle = '#f1ede2'; g.fillRect(0, 0, S, S);
    // grid lines
    g.strokeStyle = 'rgba(16,16,18,.16)'; g.lineWidth = S * 0.0025;
    for (let i = 1; i < 5; i++) { g.beginPath(); g.moveTo(0, S * i / 5); g.lineTo(S, S * i / 5); g.stroke(); }
    g.beginPath(); g.moveTo(S * 0.5, 0); g.lineTo(S * 0.5, S); g.stroke();
    // shapes
    g.fillStyle = '#2b5cff';
    circle(g, S * 0.68, S * 0.36, S * 0.21); g.fill();
    g.strokeStyle = '#2b5cff'; g.lineWidth = S * 0.055; g.lineCap = 'butt';
    g.beginPath(); g.arc(S * 0.3, S * 0.64, S * 0.15, Math.PI * 0.1, Math.PI * 0.95); g.stroke();
    g.fillStyle = '#ff4d2e'; circle(g, S * 0.25, S * 0.25, S * 0.028); g.fill();
    g.fillStyle = '#101012'; rr(g, S * 0.62, S * 0.63, S * 0.26, S * 0.03, S * 0.015); g.fill();
    rr(g, S * 0.62, S * 0.69, S * 0.17, S * 0.03, S * 0.015); g.fill();
    txt(g, 'PAPER ARCADE', S * 0.078, S * 0.115, { size: S * 0.026, weight: 700, spaced: S * 0.009, color: 'rgba(16,16,18,.78)' });
    txt(g, 'SOFT', S * 0.072, S * 0.83, { size: S * 0.12, weight: 700, font: F_COND, spaced: S * 0.008, color: '#101012' });
    txt(g, 'MACHINE', S * 0.072, S * 0.935, { size: S * 0.12, weight: 700, font: F_COND, spaced: S * 0.008, color: '#101012' });
    txt(g, '10', S * 0.925, S * 0.14, { size: S * 0.05, weight: 500, color: '#101012', alpha: 0.7, align: 'right', font: F_SERIF });
  }

  /* ---------- playlists ---------- */
  function artNight(g, S) {
    g.fillStyle = lg(g, 0, 0, S, S, [[0, '#0a1238'], [0.55, '#281a6b'], [1, '#130f33']]);
    g.fillRect(0, 0, S, S);
    blob(g, S * 0.72, S * 0.26, S * 0.16, '#f6f0d8', 0.95);
    blob(g, S * 0.765, S * 0.235, S * 0.14, '#1a1650', 1);
    // road
    g.strokeStyle = 'rgba(255,210,120,.85)'; g.lineWidth = S * 0.012; g.setLineDash([S * 0.05, S * 0.04]);
    g.beginPath(); g.moveTo(S * 0.5, S * 0.56); g.quadraticCurveTo(S * 0.42, S * 0.76, S * 0.18, S); g.stroke();
    g.beginPath(); g.moveTo(S * 0.5, S * 0.56); g.quadraticCurveTo(S * 0.6, S * 0.78, S * 0.84, S); g.stroke();
    g.setLineDash([]);
    blob(g, S * 0.5, S * 0.56, S * 0.09, '#ffb86b', 0.5);
    txt(g, 'PLAYLIST', S * 0.078, S * 0.115, { size: S * 0.024, weight: 700, spaced: S * 0.01, color: 'rgba(255,255,255,.7)' });
    txt(g, 'Late Night', S * 0.072, S * 0.82, { size: S * 0.1, weight: 700, color: '#fff' });
    txt(g, 'Drive', S * 0.072, S * 0.92, { size: S * 0.1, weight: 700, color: '#fff' });
  }
  function artMorning(g, S) {
    g.fillStyle = lg(g, 0, 0, 0, S, [[0, '#fff3dc'], [0.55, '#ffd2a1'], [1, '#ff9c7c']]);
    g.fillRect(0, 0, S, S);
    blob(g, S * 0.5, S * 0.62, S * 0.27, '#fff8e6', 0.95);
    g.strokeStyle = 'rgba(160,84,50,.35)'; g.lineWidth = S * 0.004;
    for (let i = 0; i < 4; i++) { g.beginPath(); g.moveTo(0, S * (0.74 + i * 0.055)); g.lineTo(S, S * (0.74 + i * 0.055)); g.stroke(); }
    txt(g, 'PLAYLIST', S * 0.078, S * 0.115, { size: S * 0.024, weight: 700, spaced: S * 0.01, color: 'rgba(92,44,20,.72)' });
    txt(g, 'Morning', S * 0.072, S * 0.3, { size: S * 0.115, weight: 500, font: F_SERIF, color: '#5a2a12' });
    txt(g, 'Light', S * 0.072, S * 0.405, { size: S * 0.115, weight: 500, font: F_SERIF, style: 'italic', color: '#5a2a12' });
  }
  function artFocus(g, S) {
    g.fillStyle = rg(g, S * 0.5, S * 0.5, 0, S * 0.5, S * 0.5, S * 0.78, [[0, '#0f4f52'], [0.55, '#082a30'], [1, '#041a1f']]);
    g.fillRect(0, 0, S, S);
    for (let k = 0; k < 6; k++) {
      g.strokeStyle = `rgba(120,220,210,${0.4 - k * 0.055})`; g.lineWidth = S * 0.003;
      circle(g, S * 0.5, S * 0.5, S * (0.1 + k * 0.065)); g.stroke();
    }
    blob(g, S * 0.5, S * 0.5, S * 0.07, '#8ff0df', 0.8);
    txt(g, 'PLAYLIST', S * 0.078, S * 0.115, { size: S * 0.024, weight: 700, spaced: S * 0.01, color: 'rgba(180,240,230,.7)' });
    txt(g, 'DEEP FOCUS', S * 0.072, S * 0.9, { size: S * 0.075, weight: 700, spaced: S * 0.016, color: '#d9fff8' });
  }
  function artCity(g, S) {
    g.fillStyle = lg(g, 0, 0, 0, S, [[0, '#ff8a72'], [0.45, '#ffd36b'], [0.58, '#3fb8b0'], [1, '#0d6e7a']]);
    g.fillRect(0, 0, S, S);
    blob(g, S * 0.5, S * 0.52, S * 0.22, '#fff4cf', 0.95);
    g.strokeStyle = 'rgba(255,255,255,.55)'; g.lineWidth = S * 0.006;
    for (let i = 0; i < 5; i++) {
      g.beginPath(); g.moveTo(-S * 0.05, S * (0.64 + i * 0.06));
      g.bezierCurveTo(S * 0.3, S * (0.6 + i * 0.06), S * 0.65, S * (0.7 + i * 0.06), S * 1.05, S * (0.62 + i * 0.06)); g.stroke();
    }
    txt(g, 'PLAYLIST', S * 0.078, S * 0.115, { size: S * 0.024, weight: 700, spaced: S * 0.01, color: 'rgba(60,20,10,.72)' });
    txt(g, 'City Pop', S * 0.072, S * 0.29, { size: S * 0.125, weight: 500, font: F_SERIF, style: 'italic', color: '#4a1408' });
  }

  /* ============================================================
     DATA
     ============================================================ */
  const ALBUMS = [
    {
      id: 'bubble', title: 'Bubble Reach', artist: 'LUNA MARS', accent: '#2f7fa8',
      amb: ['#061420', '#2f83b4', '#0b2c42'],
      vinyl: { base: '#7cc0dd', g1: '#d3f2fc', g2: '#2c6e9e', spark: '#f4fcff' },
      tracks: [['Seaside Drive', 214], ['Low Tide', 188], ['Glass Hours', 236], ['Blue Static', 199], ['Afterimage', 173]],
      art: artBubble
    },
    {
      id: 'crimson', title: 'Crimson Room', artist: 'NYX COLLECTIVE', accent: '#b3261e',
      amb: ['#150305', '#7a1418', '#2a0508'],
      vinyl: { base: '#a32328', g1: '#ff6a45', g2: '#3a070c', spark: '#ffd8bd' },
      tracks: [['Crimson Room', 224], ['Slow Ember', 205], ['Velvet Static', 178], ['Midnight Oil', 242], ['Burn Soft', 191]],
      art: artCrimson
    },
    {
      id: 'gaze', title: 'GAZE Pt. 2', artist: 'Marina Voss', accent: '#8a5a1f',
      amb: ['#1b130a', '#b98a43', '#3d2a12'],
      vinyl: { base: '#d9c7a3', g1: '#f7f0e0', g2: '#7c6a48', spark: '#ffffff' },
      tracks: [['Gaze', 201], ['Undertow', 234], ['Paper Moon', 186], ['Second Look', 219], ['Slow Blink', 168]],
      art: artGaze
    },
    {
      id: 'blush', title: 'Blush Hideaway', artist: 'WINTER BLOOM', accent: '#b0436e',
      amb: ['#2a0f1c', '#d46a94', '#4a1830'],
      vinyl: { base: '#e79ab4', g1: '#ffe0e8', g2: '#9c4a78', spark: '#fff4f7' },
      tracks: [['Blush Hideaway', 226], ['Petal Static', 194], ['Warm Front', 213], ['Tender', 175], ['Hush', 240]],
      art: artBlush
    },
    {
      id: 'pocket', title: 'Pocket Blooms', artist: 'meadowline', accent: '#3c7557',
      amb: ['#0d1a12', '#5a9367', '#1a3324'],
      vinyl: { base: '#a4c79a', g1: '#e0f2d5', g2: '#3f6e52', spark: '#f4ffe9' },
      tracks: [['Pocket Blooms', 182], ['Fern', 204], ['Daylight', 171], ['Moss', 228], ['Garden Tape', 195]],
      art: artPocket
    },
    {
      id: 'hearts', title: 'Hearts in Glass', artist: 'NEON FLORA', accent: '#4f7f12',
      amb: ['#141d06', '#8fc93a', '#2a3d0c'],
      vinyl: { base: '#c4ec57', g1: '#f2ffb0', g2: '#7fb52a', spark: '#ffffff' },
      tracks: [['Hearts in Glass', 208], ['Neon Flora', 187], ['Refract', 231], ['Sugar Glass', 164], ['Prism', 199]],
      art: artHearts
    },
    {
      id: 'orange', title: 'Orange Sky Dance', artist: 'Sofia Marquez', accent: '#c94a12',
      amb: ['#241004', '#f07022', '#5a1c0a'],
      vinyl: { base: '#ff7d22', g1: '#ffd166', g2: '#d63a5e', spark: '#fff2dd' },
      tracks: [['Orange Sky Dance', 219], ['Heatwave', 196], ['Marigold', 178], ['Dusk Runner', 241], ['Sundown', 183]],
      art: artOrange
    },
    {
      id: 'golden', title: 'Golden Gaze', artist: 'Aurora Vale', accent: '#9a6a1c',
      amb: ['#1f1406', '#d2902f', '#4a2e10'],
      vinyl: { base: '#d89a3d', g1: '#ffe3a3', g2: '#7a5620', spark: '#fff5dd' },
      tracks: [['Golden Gaze', 233], ['Honey', 190], ['Slow Gold', 212], ['Aurora', 247], ['Amber', 177]],
      art: artGolden
    },
    {
      id: 'velvet', title: 'Velvet Nights', artist: 'LUNA RHODES', accent: '#8a2d95',
      amb: ['#160a26', '#8a2d95', '#2c1247'],
      vinyl: { base: '#7d2e94', g1: '#e07ae0', g2: '#34104a', spark: '#ffe8ff' },
      tracks: [['Velvet Nights', 211], ['Plush', 185], ['After Hours', 226], ['Neon Rain', 198], ['Midnight Blue', 172]],
      art: artVelvet
    },
    {
      id: 'soft', title: 'Soft Machine', artist: 'PAPER ARCADE', accent: '#2b5cff',
      amb: ['#0d1024', '#3358e0', '#1a2350'],
      vinyl: { base: '#3a63ff', g1: '#a9bdff', g2: '#16247a', spark: '#ffffff' },
      tracks: [['Soft Machine', 204], ['Arcade', 179], ['Paper Cut', 221], ['Low Battery', 167], ['Blue Screen', 193]],
      art: artSoft
    }
  ];

  const PLAYLISTS = [
    {
      id: 'night', title: 'Late Night Drive', artist: '12 首 · 48 分钟', accent: '#6a5cff',
      amb: ['#080b24', '#3a3aa0', '#141033'],
      vinyl: { base: '#5a5ce0', g1: '#c6c8ff', g2: '#1d1b55', spark: '#ffffff' },
      tracks: [['Night Highway', 212], ['Neon Signs', 198], ['2 A.M.', 226], ['Tail Lights', 184], ['Homebound', 205]],
      art: artNight
    },
    {
      id: 'morning', title: 'Morning Light', artist: '9 首 · 32 分钟', accent: '#c96a3a',
      amb: ['#2a1a0e', '#f0a35a', '#5a3418'],
      vinyl: { base: '#ffb37a', g1: '#ffe9cd', g2: '#c96a3a', spark: '#ffffff' },
      tracks: [['First Light', 182], ['Coffee Steam', 174], ['Warm Toast', 199], ['Window Seat', 208], ['Slow Sunday', 221]],
      art: artMorning
    },
    {
      id: 'focus', title: 'Deep Focus', artist: '15 首 · 1 小时', accent: '#1f8a8a',
      amb: ['#04181a', '#1d7a7a', '#0a2e30'],
      vinyl: { base: '#3aa8a8', g1: '#b8fff4', g2: '#0d4a4a', spark: '#e8fffb' },
      tracks: [['Quiet Engine', 231], ['Long Form', 246], ['Still Water', 218], ['Deep Teal', 238], ['Return', 209]],
      art: artFocus
    },
    {
      id: 'city', title: 'City Pop', artist: '11 首 · 40 分钟', accent: '#d95a45',
      amb: ['#231008', '#f0684f', '#0e3a3c'],
      vinyl: { base: '#ff8672', g1: '#ffe3c2', g2: '#c0402c', spark: '#fff2e2' },
      tracks: [['Plastic Love', 204], ['Sunset Boulevard', 192], ['Telephone', 215], ['Marina', 187], ['Friday Night', 223]],
      art: artCity
    }
  ];

  /* ---------- build covers ---------- */
  function makeCover(item) {
    const S = 600;
    const c = document.createElement('canvas');
    c.width = c.height = S;
    const g = c.getContext('2d');
    item.art(g, S);
    grain(g, S, 0.045, rng(hashStr(item.id)));
    vignette(g, S, 0.2);
    item.coverURL = c.toDataURL('image/jpeg', 0.92);
    const img = new Image();
    img.src = item.coverURL;
    item.img = img;
  }
  ALBUMS.forEach(makeCover);
  PLAYLISTS.forEach(makeCover);

  /* ---------- ambient backgrounds ---------- */
  function ambientCSS(item) {
    const a = item.amb;
    return `
      radial-gradient(120% 72% at 50% 12%, ${withAlpha(a[1], 0.92)} 0%, ${withAlpha(a[1], 0)} 62%),
      radial-gradient(120% 78% at 50% 102%, ${withAlpha(a[2], 0.85)} 0%, ${withAlpha(a[2], 0)} 62%),
      linear-gradient(180deg, ${a[0]} 0%, ${shade(a[0], -0.35)} 100%)`;
  }

  window.MDV = {
    TAU, clamp, mix, shade, withAlpha, rng, hashStr,
    ALBUMS, PLAYLISTS, ambientCSS
  };
})();
