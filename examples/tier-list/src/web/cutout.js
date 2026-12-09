/* 物品图抠图，在录制服务的浏览器里跑：hd_items 分析候选、录制时 board 处理选中的图都用这一份，结果一致。
 *   alpha  图本身带透明（≥ 5% 像素透明）→ 直接用，裁到主体
 *   flat   四周边框能用 ≤ 2 种颜色概括（纯色底、假透明棋盘格）→ 去掉和边框连通的同色像素，边缘羽化
 *   none   边框太杂（实拍、插画）或抠坏了 → 整张当卡片
 * 图床不给跨域读（canvas 被污染）时只能当卡片。 */
(function () {
  'use strict';
  const PROC_EDGE = 768;
  // 只判断类型时缩到这么大：看透明像素占比和边框颜色，不需要原图精度，解码和读像素快得多
  const QUICK_EDGE = 192;
  const OUT_EDGE = 512;

  // 4 连通标号：返回每个像素的块号（0 = 不在 mask 里）和各块面积（下标 = 块号）
  function label(mask, w, h) {
    const n = w * h;
    const lab = new Int32Array(n);
    const stack = new Int32Array(n);
    const sizes = [0];
    let k = 0;
    for (let i = 0; i < n; i++) {
      if (!mask[i] || lab[i]) continue;
      k++;
      let sp = 0;
      let cnt = 0;
      stack[sp++] = i;
      lab[i] = k;
      while (sp) {
        const p = stack[--sp];
        cnt++;
        const x = p % w;
        if (x > 0 && mask[p - 1] && !lab[p - 1]) { lab[p - 1] = k; stack[sp++] = p - 1; }
        if (x < w - 1 && mask[p + 1] && !lab[p + 1]) { lab[p + 1] = k; stack[sp++] = p + 1; }
        if (p >= w && mask[p - w] && !lab[p - w]) { lab[p - w] = k; stack[sp++] = p - w; }
        if (p < n - w && mask[p + w] && !lab[p + w]) { lab[p + w] = k; stack[sp++] = p + w; }
      }
      sizes.push(cnt);
    }
    return { lab, n: k, sizes };
  }

  const at = (m, w, h, x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : m[y * w + x]);
  function erode(m, w, h) {
    const o = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      o[i] = m[i] && at(m, w, h, x - 1, y) && at(m, w, h, x + 1, y) && at(m, w, h, x, y - 1) && at(m, w, h, x, y + 1) ? 1 : 0;
    }
    return o;
  }
  function dilate(m, w, h) {
    const o = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x;
      o[i] = m[i] || at(m, w, h, x - 1, y) || at(m, w, h, x + 1, y) || at(m, w, h, x, y - 1) || at(m, w, h, x, y + 1) ? 1 : 0;
    }
    return o;
  }
  // 和图片边缘连通的块号
  function edgeLabels(lab, w, h) {
    const s = new Set();
    for (let x = 0; x < w; x++) { s.add(lab[x]); s.add(lab[(h - 1) * w + x]); }
    for (let y = 0; y < h; y++) { s.add(lab[y * w]); s.add(lab[y * w + w - 1]); }
    s.delete(0);
    return s;
  }
  // 填洞：不和边缘连通的背景块并进前景
  function fillHoles(m, w, h) {
    const inv = new Uint8Array(w * h);
    for (let i = 0; i < inv.length; i++) inv[i] = m[i] ? 0 : 1;
    const { lab } = label(inv, w, h);
    const edge = edgeLabels(lab, w, h);
    const o = new Uint8Array(w * h);
    for (let i = 0; i < o.length; i++) o[i] = m[i] || !edge.has(lab[i]) ? 1 : 0;
    return o;
  }
  const maxOf = (a) => { let m = 0; for (let i = 1; i < a.length; i++) if (a[i] > m) m = a[i]; return m; };
  const mean = (m) => { let s = 0; for (let i = 0; i < m.length; i++) s += m[i]; return s / m.length; };

  const K = [0.0219, 0.2285, 0.4991, 0.2285, 0.0219]; // 高斯 σ≈0.8
  function blur(m, w, h) {
    const t = new Float32Array(w * h);
    const o = new Uint8ClampedArray(w * h);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let v = 0;
      for (let d = -2; d <= 2; d++) v += K[d + 2] * m[y * w + Math.min(w - 1, Math.max(0, x + d))];
      t[y * w + x] = v;
    }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      let v = 0;
      for (let d = -2; d <= 2; d++) v += K[d + 2] * t[Math.min(h - 1, Math.max(0, y + d)) * w + x];
      o[y * w + x] = Math.round(v * 255);
    }
    return o;
  }

  // 只判断类型（几毫秒）：透明像素够多是 alpha；四周边框能用 ≤ 2 种颜色概括是 flat（可抠）；否则 none。
  // 返回 {mode, fg}；flat 时带 top（边框的两种主色），给 cutout 接着抠
  function kind(d, w, h) {
    const n = w * h;
    let transp = 0;
    for (let i = 0; i < n; i++) if (d[i * 4 + 3] < 16) transp++;
    if (transp / n >= 0.05) return { mode: 'alpha', fg: 1 - transp / n };
    const k = Math.max(2, Math.floor(Math.min(w, h) / 60));
    const border = [];
    const push = (x, y) => border.push((y * w + x) * 4);
    for (let y = 0; y < k; y++) for (let x = 0; x < w; x++) push(x, y);
    for (let y = h - k; y < h; y++) for (let x = 0; x < w; x++) push(x, y);
    for (let y = 0; y < h; y++) for (let x = 0; x < k; x++) push(x, y);
    for (let y = 0; y < h; y++) for (let x = w - k; x < w; x++) push(x, y);
    const groups = new Map();
    for (const p of border) {
      const key = (d[p] >> 5) * 1024 + (d[p + 1] >> 5) * 32 + (d[p + 2] >> 5);
      let g = groups.get(key);
      if (!g) groups.set(key, (g = { n: 0, r: 0, g: 0, b: 0 }));
      g.n++; g.r += d[p]; g.g += d[p + 1]; g.b += d[p + 2];
    }
    const top = [...groups.entries()].sort((a, b) => b[1].n - a[1].n || a[0] - b[0]).slice(0, 2).map((e) => e[1]);
    const cover = top.reduce((s, g) => s + g.n, 0) / border.length;
    if (cover < 0.85) return { mode: 'none', fg: 1 };
    return { mode: 'flat', top };
  }

  // 抠掉纯色底（慢：要标号、腐蚀膨胀、去碎块、羽化）。top 是 kind 给的边框主色。返回 {mode: 'flat', fg, alpha}
  function cutout(d, w, h, top) {
    const n = w * h;
    const centers = top.map((g) => [g.r / g.n, g.g / g.n, g.b / g.n]);
    const bglike = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      let best = 1e9;
      for (const c of centers) {
        const v = Math.max(Math.abs(d[i * 4] - c[0]), Math.abs(d[i * 4 + 1] - c[1]), Math.abs(d[i * 4 + 2] - c[2]));
        if (v < best) best = v;
      }
      bglike[i] = best <= 28 ? 1 : 0;
    }
    const bl = label(bglike, w, h);
    const edge = edgeLabels(bl.lab, w, h);
    let fg = new Uint8Array(n);
    for (let i = 0; i < n; i++) fg[i] = edge.has(bl.lab[i]) ? 0 : 1;
    fg = dilate(erode(fg, w, h), w, h);
    if (mean(fg) < 0.6) fg = fillHoles(fg, w, h);
    const fl = label(fg, w, h);
    if (fl.n > 1) {
      const max = maxOf(fl.sizes);
      for (let i = 0; i < n; i++) if (fg[i] && fl.sizes[fl.lab[i]] < max * 0.03) fg[i] = 0;
    }
    return { mode: 'flat', fg: mean(fg), alpha: blur(fg, w, h) };
  }

  // 抠图体检：抠坏了返回原因（太小 / 太满 / 碎块 / 零散 / 贴边 / 镂空），合格返回空串
  function cutCheck(alpha, w, h) {
    const n = w * h;
    const a = new Uint8Array(n);
    let tot = 0;
    for (let i = 0; i < n; i++) if (alpha[i] > 16) { a[i] = 1; tot++; }
    const fg = tot / n;
    if (fg < 0.1) return '太小';
    if (fg > 0.92) return '太满';
    const { n: cnt, sizes } = label(a, w, h);
    if (cnt > 1) {
      const s = sizes.slice(1);
      const max = maxOf(sizes);
      if (s.filter((v) => v < max * 0.15).reduce((x, y) => x + y, 0) / tot > 0.08) return '碎块';
      if (cnt >= 5 && max / tot < 0.3) return '零散';
    }
    let l = 0, r = 0;
    for (let y = 0; y < h; y++) { l += a[y * w]; r += a[y * w + w - 1]; }
    if (Math.max(l, r) / h > 0.05) return '贴边';
    if ((mean(fillHoles(a, w, h)) * n - tot) / Math.max(1, tot) > 0.05) return '镂空';
    return '';
  }

  function bbox(alpha, w, h) {
    let x0 = w, y0 = h, x1 = -1, y1 = -1;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      if (alpha[y * w + x] > 16) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    }
    if (x1 < 0) return [0, 0, w, h];
    x1++; y1++;
    const pad = Math.floor(Math.max(x1 - x0, y1 - y0) * 0.04);
    return [Math.max(0, x0 - pad), Math.max(0, y0 - pad), Math.min(w, x1 + pad), Math.min(h, y1 + pad)];
  }

  function score(mode, fg, w, h) {
    let s = { alpha: 3, flat: 2, none: 0 }[mode];
    if (mode !== 'none') s += fg >= 0.12 && fg <= 0.85 ? 1 : -1;
    s -= Math.abs(w / Math.max(1, h) - 1) * 0.6;
    s += Math.min(w, h) >= 200 ? 0.5 : -0.5;
    return Math.round(s * 100) / 100;
  }

  function loadImg(url, cors) {
    return new Promise((resolve) => {
      const im = new Image();
      if (cors) im.crossOrigin = 'anonymous';
      im.onload = () => resolve(im);
      im.onerror = () => resolve(null);
      im.src = url;
    });
  }

  // 处理一张图：mode 不给就自动判断（分析候选），给了就按它做（录制时复现分析结果）。
  // quick：缩小后只判断类型。卡片（none）就是最终结果；透明图、可抠的图不处理，返回 untested: true 和估的分数，要用时再不带 quick 处理一次。
  // 返回 {mode, why, fg, w, h, score, untested?, canvas|null, img}；canvas 为 null 时直接用 img（卡片或没抠的原图）
  async function process(url, mode, quick) {
    let img = await loadImg(url, true);
    // 几十张图同时下载时偶尔会失败：先原样重试一次，再退到不跨域加载（那样只能当卡片）
    if (!img) img = await loadImg(url, true);
    let cors = true;
    if (!img) { cors = false; img = await loadImg(url, false); }
    if (!img) return { error: 'load' };
    const nw = img.naturalWidth, nh = img.naturalHeight;
    const sc = Math.min(1, PROC_EDGE / Math.max(nw, nh));
    const w = Math.max(1, Math.round(nw * sc)), h = Math.max(1, Math.round(nh * sc));
    const outDims = (cw, ch) => { const s = Math.min(1, OUT_EDGE / Math.max(cw, ch)); return [Math.round(cw * s), Math.round(ch * s)]; };
    const asCard = (why) => {
      const [ow, oh] = outDims(nw, nh);
      return { mode: 'none', why: why || '', fg: 1, w: ow, h: oh, score: score('none', 1, ow, oh), canvas: null, img };
    };
    if (!cors || mode === 'none') return asCard(cors ? '' : '不能跨域读');
    if (quick && !mode) {
      const qs = Math.min(1, QUICK_EDGE / Math.max(nw, nh));
      const qw = Math.max(1, Math.round(nw * qs)), qh = Math.max(1, Math.round(nh * qs));
      const qc = document.createElement('canvas');
      qc.width = qw; qc.height = qh;
      const qx = qc.getContext('2d', { willReadFrequently: true });
      qx.drawImage(img, 0, 0, qw, qh);
      let qd;
      try { qd = qx.getImageData(0, 0, qw, qh); } catch (e) { return asCard('不能跨域读'); }
      const qk = kind(qd.data, qw, qh);
      if (qk.mode === 'none') return asCard('');
      const [ow, oh] = outDims(nw, nh);
      return { mode: qk.mode, why: '', untested: true, w: ow, h: oh, score: score(qk.mode, qk.mode === 'alpha' ? qk.fg : 0.5, ow, oh), canvas: null, img };
    }
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.drawImage(img, 0, 0, w, h);
    let data;
    try { data = x.getImageData(0, 0, w, h); } catch (e) { return asCard('不能跨域读'); }
    const k = kind(data.data, w, h);
    if (mode && k.mode !== mode) return asCard('');
    if (k.mode === 'none') return asCard('');
    const r = k.mode === 'alpha' ? k : cutout(data.data, w, h, k.top);
    let alpha;
    if (r.mode === 'flat') {
      alpha = r.alpha;
      for (let i = 0; i < w * h; i++) data.data[i * 4 + 3] = alpha[i];
      x.putImageData(data, 0, 0);
      const why = cutCheck(alpha, w, h);
      if (why) return asCard(why);
    } else {
      alpha = new Uint8ClampedArray(w * h);
      for (let i = 0; i < w * h; i++) alpha[i] = data.data[i * 4 + 3];
    }
    const [bx0, by0, bx1, by1] = bbox(alpha, w, h);
    const [ow, oh] = outDims(bx1 - bx0, by1 - by0);
    const out = document.createElement('canvas');
    out.width = ow; out.height = oh;
    out.getContext('2d').drawImage(c, bx0, by0, bx1 - bx0, by1 - by0, 0, 0, ow, oh);
    return { mode: r.mode, why: '', fg: Math.round(r.fg * 1000) / 1000, w: ow, h: oh, score: score(r.mode, r.fg, ow, oh), canvas: out, img };
  }

  // 处理结果转成可以给 <img> 用的地址
  function toUrl(res) {
    if (!res.canvas) return Promise.resolve(res.img.src);
    return new Promise((resolve) => res.canvas.toBlob((b) => resolve(b ? URL.createObjectURL(b) : res.img.src), 'image/png'));
  }

  window.HDCut = { process, toUrl };
})();
