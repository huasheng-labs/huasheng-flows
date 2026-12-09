/* 从夯到拉排行榜画面（横屏 1920×1080 / 竖屏 1080×1920），在录制服务的浏览器里跑。
 *
 * 整片一个画面：左列档位、右侧白板、底部字幕条（竖屏另有顶部标题）。物品按时间轴：
 *   show  在板子中央弹出（大图，轻微浮动，可带名字）
 *   fly   从中央（没 show 的从画面顶上）飞向所在档位的空位
 *   land  落位：本行闪一下、档名跳一下、物品回弹
 * 同一行的物品数变多时整行等比缩小、重新排开。
 *
 * 画面是全片时间 T 的纯函数，可以任意 seek。HDBoard.create(parent, D, assets) 返回 render(T)；
 * 一个页面可以放多块板（截图页），共用加载好的字体和图。
 */
(function () {
  'use strict';

  const clamp01 = (v) => Math.min(1, Math.max(0, v));
  const lerp = (a, b, p) => a + (b - a) * p;
  const outCubic = (p) => 1 - Math.pow(1 - p, 3);
  const inOutCubic = (p) => (p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2);
  const outBack = (p, s = 1.9) => 1 + (s + 1) * Math.pow(p - 1, 3) + s * Math.pow(p - 1, 2);
  const prog = (T, st, dur) => clamp01((T - st) / Math.max(1e-6, dur));
  const px = (v) => v + 'px';
  const div = (parent, st, text) => {
    const e = document.createElement('div');
    Object.assign(e.style, st || {});
    if (text !== undefined) e.textContent = text;
    parent.appendChild(e);
    return e;
  };

  function create(parent, D, assets) {
    const A = D.anim;
    const W = D.W, H = D.H;
    const FL = `"HD Label", sans-serif`, FS = `"HD Sub", sans-serif`;
    // 竖屏底部 ~280px 会被平台的标题 / 按钮盖住，不放内容
    const PORTRAIT = H > W;
    const L = PORTRAIT
      ? {by: 300, bh: 1180, lw: 240, subH: 190, sub: 64, name: 54, stage: {w: 620, h: 540}, title: 84}
      : {by: 20, bh: 900, lw: 300, subH: H - 20 - 900 - 20, sub: 52, name: 46, stage: {w: 640, h: 560}, title: 0};
    const BX = 24, BY = L.by, BW = W - 48, BH = L.bh;
    const LW = L.lw;
    const LINE = 5;
    const SUB_Y = BY + BH + 10, SUB_H = L.subH;
    const n = D.tiers.length;
    const IW = BW - LINE * 2, IH = BH - LINE * 2;
    const RH = IH / n;
    const CX = BX + LINE + LW + (IW - LW) / 2, CY = BY + LINE + IH / 2;
    const STAGE_MAX = L.stage;
    const ROW_X0 = BX + LINE + LW + 26, ROW_X1 = BX + LINE + IW - 26;
    const GAP = 18;

    const root = div(parent, {position: 'absolute', left: 0, top: 0, width: px(W), height: px(H), background: '#fff', overflow: 'hidden'});
    const board = div(root, {position: 'absolute', left: px(BX), top: px(BY), width: px(BW), height: px(BH), background: '#fff', border: `${LINE}px solid #111`, boxSizing: 'border-box'});

    const fitLabel = (name) => {
      const len = [...name].reduce((s, c) => s + (c.charCodeAt(0) < 128 ? 0.62 : 1), 0);
      return Math.floor(Math.min(RH * 0.6, (LW - 34) / Math.max(1, len)));
    };
    const rows = D.tiers.map((t, i) => {
      const y = i * RH;
      const cell = div(board, {position: 'absolute', left: 0, top: px(y), width: px(LW - LINE), height: px(RH), background: t.color});
      const label = div(cell, {position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
        font: `${fitLabel(t.name)}px ${FL}`, color: t.text || '#111', letterSpacing: '-2px', whiteSpace: 'nowrap'}, t.name);
      const flash = div(board, {position: 'absolute', left: px(LW), top: px(y), width: px(IW - LW), height: px(RH), background: t.color, opacity: 0});
      if (i > 0) div(board, {position: 'absolute', left: 0, top: px(y - LINE / 2), width: '100%', height: px(LINE), background: '#111'});
      return {label, flash, y: BY + LINE + y + RH / 2};
    });
    div(board, {position: 'absolute', left: px(LW - LINE), top: 0, width: px(LINE), height: '100%', background: '#111'});

    const subBox = div(root, {position: 'absolute', left: px(BX), top: px(SUB_Y), width: px(BW), height: px(SUB_H), display: 'flex', alignItems: 'center', justifyContent: 'center',
      font: `${L.sub}px ${FS}`, color: '#111', whiteSpace: 'nowrap'});
    if (PORTRAIT && D.title) {
      const len = [...D.title].reduce((a, c) => a + (c.charCodeAt(0) < 128 ? 0.6 : 1), 0);
      const fs = Math.floor(Math.min(L.title, (BW - 40) / Math.max(1, len)));
      div(root, {position: 'absolute', left: px(BX), top: px(BY - 220), width: px(BW), height: px(200), display: 'flex', alignItems: 'center', justifyContent: 'center',
        font: `${fs}px ${FL}`, color: '#111', whiteSpace: 'nowrap'}, D.title);
    }
    const itemLayer = div(root, {position: 'absolute', left: 0, top: 0, width: px(W), height: px(H)});

    const items = D.items.map((it) => {
      const a = assets[it.id] || {url: '', w: 1, h: 1, cut: 'none'};
      const box = div(itemLayer, {position: 'absolute', left: 0, top: 0, transformOrigin: '50% 50%', display: 'none'});
      const img = document.createElement('img');
      img.src = a.url;
      img.style.display = 'block';
      img.style.width = '100%';
      img.style.height = '100%';
      // 卡片：抠不了的图；整片统一成卡片时（D.allCards）透明图也套卡片
      if (a.cut === 'none' || D.allCards) Object.assign(img.style, {border: '6px solid #fff', borderRadius: '14px', boxShadow: '0 4px 14px rgba(0,0,0,.35)', boxSizing: 'border-box', objectFit: a.cut === 'none' ? 'cover' : 'contain', background: '#fff'});
      box.appendChild(img);
      const name = D.showName && it.name
        ? div(itemLayer, {position: 'absolute', left: 0, top: 0, font: `${L.name}px ${FL}`, color: '#111', whiteSpace: 'nowrap', display: 'none',
            textShadow: '0 0 6px #fff,0 0 6px #fff,0 0 10px #fff', transform: 'translate(-50%,0)'}, it.name)
        : null;
      return Object.assign({}, it, {box, name, ar: a.w / Math.max(1, a.h)});
    });
    const byRow = D.tiers.map((_, r) => items.filter((it) => it.tier === r && it.fly !== undefined).sort((a, b) => a.fly - b.fly));
    byRow.forEach((list) => list.forEach((it, k) => (it.slot = k)));

    const fitBox = (it, maxW, maxH) => {
      const w = Math.min(maxW, maxH * it.ar);
      return {w, h: w / it.ar};
    };
    // 一行里前 m 个物品的排法：统一高度、宽度按各自宽高比（太宽的封顶 2.4 倍高），放不下整行等比缩小
    const ROW_H = RH * 0.84;
    const layout = (r, m, k) => {
      const list = byRow[r].slice(0, m);
      const ars = list.map((o) => Math.min(o.ar, 2.4));
      const need = ars.reduce((a, b) => a + b, 0) * ROW_H + GAP * (m - 1);
      const h = ROW_H * Math.min(1, (ROW_X1 - ROW_X0) / Math.max(1, need));
      let x = ROW_X0;
      for (let i = 0; i < k; i++) x += ars[i] * h + GAP;
      const b = fitBox(list[k], ars[k] * h, h);
      return {x: x + (ars[k] * h) / 2, y: rows[r].y, w: b.w, h: b.h};
    };
    const slotPose = (it, T) => {
      const list = byRow[it.tier];
      let m = 0, lastFly = -1e9;
      for (const o of list) if (o.fly <= T) { m++; lastFly = o.fly; }
      m = Math.max(m, it.slot + 1);
      const cur = layout(it.tier, m, it.slot);
      if (m > it.slot + 1) {
        const prev = layout(it.tier, m - 1, it.slot);
        const p = outCubic(prog(T, lastFly, A.reflow));
        return {x: lerp(prev.x, cur.x, p), y: cur.y, w: lerp(prev.w, cur.w, p), h: lerp(prev.h, cur.h, p)};
      }
      return cur;
    };
    // 中央亮相：同一时刻在台上的物品并排
    const stagePose = (it, T) => {
      const on = items.filter((o) => o.show !== undefined && o.show <= T && !(o.fly <= T));
      const i = Math.max(0, on.indexOf(it)), m = Math.max(1, on.length);
      const span = Math.min(BW - LW - 100, m * STAGE_MAX.w);
      const cw = span / m;
      const b = fitBox(it, Math.min(STAGE_MAX.w, cw - 30), STAGE_MAX.h / (m > 1 ? 1.3 : 1));
      const bob = Math.sin((T - it.show) * 2.4) * 8;
      return {x: CX - span / 2 + cw * (i + 0.5), y: CY - 30 + bob, w: b.w, h: b.h, rot: Math.sin((T - it.show) * 1.7) * 2};
    };

    const place = (it, x, y, w, h, scale, rot) => {
      const st = it.box.style;
      st.display = 'block';
      st.width = px(w);
      st.height = px(h);
      st.transform = `translate(${(x - w / 2).toFixed(2)}px,${(y - h / 2).toFixed(2)}px) scale(${scale.toFixed(4)}) rotate(${(rot || 0).toFixed(2)}deg)`;
    };

    const renderItem = (it, T) => {
      const hide = () => {
        it.box.style.display = 'none';
        if (it.name) it.name.style.display = 'none';
      };
      const start = it.show !== undefined ? it.show : it.fly;
      if (start === undefined || T < start) return hide();
      if (it.name) it.name.style.display = 'none';
      if (it.fly === undefined || T < it.fly) {
        const sp = stagePose(it, T);
        const p = prog(T, it.show, A.pop);
        place(it, sp.x, sp.y, sp.w, sp.h, Math.max(0, outBack(p)), sp.rot * p);
        if (it.name) {
          const ns = it.name.style;
          ns.display = 'block';
          ns.opacity = String(clamp01((T - it.show - 0.15) / 0.25));
          ns.left = px(sp.x);
          ns.top = px(Math.min(SUB_Y - 70, sp.y + sp.h / 2 + 10));
        }
        return;
      }
      const target = slotPose(it, T);
      if (T < it.land) {
        const from = it.show !== undefined ? stagePose(it, it.fly - 1e-3) : {x: target.x, y: -260, w: target.w * 1.4, h: target.h * 1.4, rot: 0};
        const p = inOutCubic(prog(T, it.fly, A.fly));
        const arc = it.show !== undefined ? -90 * Math.sin(Math.PI * p) : 0;
        place(it, lerp(from.x, target.x, p), lerp(from.y, target.y, p) + arc, lerp(from.w, target.w, p), lerp(from.h, target.h, p), 1, lerp(from.rot || 0, 0, p));
        return;
      }
      const q = prog(T, it.land, 0.32);
      const bounce = q < 1 ? 1 + 0.16 * Math.sin(Math.PI * q) * (1 - q) : 1;
      place(it, target.x, target.y, target.w, target.h, bounce, 0);
    };

    const renderRows = (T) => {
      D.tiers.forEach((_, r) => {
        let f = 0;
        for (const it of byRow[r]) if (it.land <= T) f = Math.max(f, 1 - prog(T, it.land, 0.55));
        rows[r].flash.style.opacity = String((f * 0.45).toFixed(3));
        rows[r].label.style.transform = `scale(${(1 + 0.12 * Math.sin(Math.PI * Math.min(1, 1 - f)) * f).toFixed(4)})`;
      });
    };

    const endTitle = D.endTitle ? div(root, {position: 'absolute', left: '8%', right: '8%', top: '3%', textAlign: 'center', font: `48px ${FL}`, color: '#fff', background: '#171717', borderRadius: '12px', display: 'none', zIndex: '5'}, D.endTitle.text) : null;
    let lastSub = null;
    const renderSub = (T) => {
      let txt = '';
      for (const s of D.subs) if (T >= s.s && T < s.e) { txt = s.t; break; }
      if (txt !== lastSub) {
        subBox.textContent = txt;
        lastSub = txt;
      }
    };

    return (T) => {
      if (endTitle) endTitle.style.display = T >= D.endTitle.start && T < D.endTitle.end ? 'block' : 'none';
      renderRows(T);
      for (const it of items) renderItem(it, T);
      renderSub(T);
    };
  }

  // 字体与物品图：字体走 FontFace（录制环境里 CSS @font-face 不可靠），图按分析时定下的抠图方式复现
  async function load(D) {
    const t0 = performance.now();
    const fonts = Promise.all(Object.entries(D.fonts).map(async ([family, url]) => {
      const buf = await (await fetch(url)).arrayBuffer();
      const f = new FontFace(family, buf);
      await f.load();
      document.fonts.add(f);
    }));
    const assets = {};
    const errors = [];
    await Promise.all([fonts.catch((e) => errors.push('font ' + e)), ...D.items.map(async (it) => {
      const r = await HDCut.process(it.src, it.cut);
      if (r.error) { errors.push(`${it.id} 图加载失败`); return; }
      if (r.mode !== it.cut) errors.push(`${it.id} 抠图方式变了：${it.cut} → ${r.mode}`);
      assets[it.id] = {url: await HDCut.toUrl(r), w: r.w, h: r.h, cut: r.mode};
    })]);
    await Promise.all(Object.values(assets).map((a) => {
      const im = new Image();
      im.src = a.url;
      return im.decode().catch(() => {});
    }));
    return {assets, errors, ms: Math.round(performance.now() - t0)};
  }

  window.HDBoard = {create, load};
})();
