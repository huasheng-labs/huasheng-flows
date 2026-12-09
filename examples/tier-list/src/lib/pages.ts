/** 交给录制服务（html_to_video）的页面：成片分段、画面截图页、物品图联系表与复选拼图。页面自足，图和字体按地址加载。 */

import BOARD_JS from '../web/board.js' with { type: 'text' }
import CUTOUT_JS from '../web/cutout.js' with { type: 'text' }
import { FONT_PLACEHOLDERS } from './fonts.ts'
import { ANIM, FPS } from './plan.ts'

/**
 * 页面里的字体：思源黑体 Heavy（档名、物品名、竖屏标题）/ Bold（字幕），随插件包发布。
 * 这里是占位地址，交给录制服务前由 captureSource 换成真实读取地址（见 fonts.ts）。
 */
export const FONTS = FONT_PLACEHOLDERS

/** 画面数据：board.js 的 D。items 带时间轴时刻、图地址和抠图方式。 */
export interface BoardData {
  W: number
  H: number
  tiers: Array<{ name: string; color: string; text: string }>
  items: Array<{ id: string; name: string; tier: number; show?: number; fly?: number; land?: number; src: string; cut: string }>
  subs: Array<{ s: number; e: number; t: string }>
  endTitle?: { text: string; start: number; end: number }
  showName: boolean
  allCards: boolean
  title: string
}

const safe = (s: string) => s.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--')
const json = (v: unknown) => safe(JSON.stringify(v))

function page(w: number, h: number, body: string, scripts: string[]): string {
  return `<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=${w}, height=${h}">
<style>html,body{margin:0;padding:0;width:${w}px;height:${h}px;overflow:hidden;background:#fff;font-family:sans-serif}</style></head>
<body>${body}
${scripts.map((s) => `<script>\n${safe(s)}\n</script>`).join('\n')}
</body></html>
`
}

const boardData = (D: BoardData) => ({ ...D, anim: ANIM, fonts: FONTS })

/** 联系表里每个物品最多真抠几张可抠的候选（按分数从高到低，抠成功就停）。 */
export const SHEET_TRIES = 3

/**
 * 真抠一批还没抠过的选用图（出片、自查前用）：不画东西，只用 console 回传每张的结果（HDLOG verify），
 * 录制服务录完就读，不截图、不上传。
 */
export function verifyPage(srcs: string[]): string {
  return page(320, 180, '', [
    CUTOUT_JS,
    `const S=${json(srcs)};const t0=performance.now();
Promise.all(S.map((u)=>HDCut.process(u))).then((rs)=>console.log('HDLOG verify '+JSON.stringify({at:Math.round(performance.now()),ms:Math.round(performance.now()-t0),res:rs.map((r)=>r.error?{error:r.error}:{mode:r.mode,why:r.why||'',fg:r.fg,w:r.w,h:r.h,score:r.score,untested:false})})));`,
  ])
}

/**
 * 成片的一段：字体和图加载好之后才开始走时间，加载好的那一刻（boot，视频秒）由 console 回传，成片从视频的 boot 秒处截取。
 * 录制服务第 k 帧时 performance.now() ≈ (k+1)/fps 秒（从导航起算），减一帧就是视频时间。
 */
export function chunkPage(D: BoardData, chunk: { t0: number; dur: number; total: number }): string {
  return page(D.W, D.H, '', [
    CUTOUT_JS,
    BOARD_JS,
    `const D=${json(boardData(D))};const C=${json(chunk)};
const clock=()=>performance.now()/1000-1/${FPS};
HDBoard.load(D).then(({assets,errors,ms})=>{
  const render=HDBoard.create(document.body,D,assets);
  render(C.t0);
  const boot=Math.ceil((clock()+0.05)*${FPS})/${FPS};
  console.log('HDLOG boot '+JSON.stringify({ms,at:Math.round(performance.now()),boot,errors}));
  const loop=()=>{render(Math.min(C.total,C.t0+Math.max(0,clock()-boot)));requestAnimationFrame(loop)};
  loop();
});`,
  ])
}

/** 项目封面页：一帧档位板（尺寸由 D 决定），t 秒时的画面；加载好后 console 回传 boot。 */
export function coverPage(D: BoardData, t: number): string {
  return page(D.W, D.H, '', [
    CUTOUT_JS,
    BOARD_JS,
    `const D=${json(boardData(D))};
HDBoard.load(D).then(({assets,errors,ms})=>{
  HDBoard.create(document.body,D,assets)(${json(t)});
  console.log('HDLOG boot '+JSON.stringify({ms,at:Math.round(performance.now()),errors}));
});`,
  ])
}

/** 画面截图页：多个时刻的画面缩小后排成网格，每格上方标出时刻和说明。返回页面与页面尺寸。 */
export function framesPage(D: BoardData, frames: Array<{ t: number; label: string }>): { html: string; w: number; h: number } {
  const scale = D.W > D.H ? 0.25 : 0.2
  const cw = Math.round(D.W * scale)
  const ch = Math.round(D.H * scale)
  const cols = D.W > D.H ? 4 : 6
  const head = 34
  const gap = 12
  const w = cols * (cw + gap) + gap
  const rows = Math.ceil(frames.length / cols)
  const h = rows * (ch + head + gap) + gap
  const cells = frames.map((f, i) => ({ ...f, x: gap + (i % cols) * (cw + gap), y: gap + Math.floor(i / cols) * (ch + head + gap) }))
  return {
    w,
    h,
    html: page(w, h, '', [
      CUTOUT_JS,
      BOARD_JS,
      `const D=${json(boardData(D))};const F=${json({ cells, cw, ch, head, scale })};
HDBoard.load(D).then(({assets,errors,ms})=>{
  for(const c of F.cells){
    const cap=document.createElement('div');cap.textContent=c.label;
    Object.assign(cap.style,{position:'absolute',left:c.x+'px',top:c.y+'px',width:F.cw+'px',height:F.head+'px',font:'bold 20px sans-serif',lineHeight:F.head+'px',whiteSpace:'nowrap',overflow:'hidden'});
    document.body.appendChild(cap);
    const box=document.createElement('div');
    Object.assign(box.style,{position:'absolute',left:c.x+'px',top:(c.y+F.head)+'px',width:F.cw+'px',height:F.ch+'px',overflow:'hidden',outline:'2px solid #999'});
    const inner=document.createElement('div');
    Object.assign(inner.style,{position:'absolute',left:0,top:0,width:D.W+'px',height:D.H+'px',transform:'scale('+F.scale+')',transformOrigin:'0 0'});
    box.appendChild(inner);document.body.appendChild(box);
    HDBoard.create(inner,D,assets)(c.t);
  }
  console.log('HDLOG boot '+JSON.stringify({ms,at:Math.round(performance.now()),errors}));
});`,
    ]),
  }
}

export interface SheetItem {
  id: string
  name: string
  tier: string
  cands: string[]
  /** 已有分析结果时按它复现（不传就自动判断）。 */
  modes?: string[]
  /** 已有分析结果：每张候选的类型、原因、分数、是否还没真抠过。给了就只处理 pick 那张，其余照抄标签、显示原图。 */
  info?: CandInfo[]
  /** 红框标出的那张；不传就选分数最高的。 */
  pick?: number
}

export interface CandInfo {
  mode?: string
  why?: string
  score?: number
  untested?: boolean
  error?: string
}

export interface CandResult {
  mode?: 'alpha' | 'flat' | 'none'
  /** 只判断出可抠（flat），还没真抠过：分数是按「抠得好」估的，出片前要真抠一次（verifyPicks）。 */
  untested?: boolean
  why?: string
  fg?: number
  w?: number
  h?: number
  score?: number
  error?: string
}

/**
 * 物品图联系表：每个物品一行（物品名 + 全部候选，棋盘格底看透明），红框是选中的那张，每张下面写「#序号 抠图方式 分数」。
 * 页面同时把每张候选的抠图结果用 console 回传（HDLOG items）。
 */
export function itemsSheetPage(items: SheetItem[]): { html: string; w: number; h: number } {
  const cell = 150
  const lab = 210
  const rowH = cell + 30
  const cols = Math.max(1, ...items.map((it) => it.cands.length))
  const w = lab + cols * (cell + 8) + 8
  const h = Math.max(1, items.length) * rowH + 12
  return {
    w,
    h,
    html: page(w, h, '', [
      CUTOUT_JS,
      `const S=${json({ items, cell, lab, rowH, tries: SHEET_TRIES })};
const checker='repeating-conic-gradient(#ddd 0 25%,#fff 0 50%) 0 0/15px 15px';
const el=(st,text)=>{const e=document.createElement('div');Object.assign(e.style,{position:'absolute'},st);if(text!==undefined)e.textContent=text;document.body.appendChild(e);return e};
const tag=(r)=>r.error?'加载失败':(r.untested&&r.mode==='flat'?'可抠(未试)':(r.why?'none←'+r.why:r.mode));
const out=(r)=>r.error?{error:r.error}:{mode:r.mode,why:r.why||'',fg:r.fg,w:r.w,h:r.h,score:r.score,untested:!!r.untested};
const t0=performance.now();
let done=0;
// 图床（*.hdslb.com/bfs）的 512px 候选换成 256px 小图，格子里够用，下载和解码快得多
const thumb=(u)=>{if(u.slice(0,8)!=='https://'||u.indexOf('hdslb.com/bfs/')<0)return u;const k=u.lastIndexOf('@');return (k>u.lastIndexOf('/')?u.slice(0,k):u)+'@256w_256h.webp'};
// 新候选：每张缩小后只判断类型；按分数从高到低真处理透明图 / 可抠的图，成功就选它，最多试 S.tries 张；都不行选分数最高的卡片
async function fresh(it){
  const res=await Promise.all(it.cands.map((u)=>HDCut.process(u,undefined,true)));
  const order=res.map((_,i)=>i).filter((i)=>!res[i].error).sort((a,b)=>res[b].score-res[a].score);
  let pick=-1,tried=0;
  for(const i of order){
    if(!res[i].untested||tried>=S.tries)continue;
    tried++;
    res[i]=await HDCut.process(it.cands[i]);
    if(res[i].mode!=='none'){pick=i;break}
  }
  if(pick<0){const ok=order.filter((i)=>!res[i].untested);pick=ok.length?ok.sort((a,b)=>res[b].score-res[a].score)[0]:0}
  return {res,pick,live:res.map(()=>true),send:res.map(out)};
}
// 分析过的：只处理选中的那张（还没真抠过就真抠），其余照抄标签、显示原图
async function again(it){
  const pick=it.pick??0;
  const res=it.info.map((x)=>Object.assign({},x));
  const live=res.map(()=>false);
  const st=it.info[pick]||{};
  if(!st.error){res[pick]=await HDCut.process(it.cands[pick],st.untested?undefined:st.mode);live[pick]=true}
  const send=res.map(()=>({}));
  if(live[pick])send[pick]=out(res[pick]);
  return {res,pick,live,send};
}
Promise.all(S.items.map(async(it,row)=>{
  const {res,pick,live,send}=it.info?await again(it):await fresh(it);
  const y=8+row*S.rowH;
  el({left:'8px',top:(y+30)+'px',width:(S.lab-16)+'px',font:'bold 18px sans-serif',lineHeight:'24px',whiteSpace:'pre-wrap'},it.id+'\\n'+it.name+'\\n→ '+it.tier);
  await Promise.all(res.map(async(r,i)=>{
    const x=S.lab+i*(S.cell+8);
    const box=el({left:x+'px',top:y+'px',width:S.cell+'px',height:S.cell+'px',background:checker,display:'flex',alignItems:'center',justifyContent:'center',outline:i===pick?'4px solid #e0201b':'none'});
    if(!r.error){
      const im=document.createElement('img');
      // 没真处理过的候选只显示小图（格子只有 150px），也不等它解码：页面准备好只等选中的那张
      im.src=live[i]?await HDCut.toUrl(r):thumb(it.cands[i]);
      Object.assign(im.style,{maxWidth:(S.cell-10)+'px',maxHeight:(S.cell-10)+'px'});box.appendChild(im);
      if(i===pick)await im.decode().catch(()=>{});
    }
    el({left:x+'px',top:(y+S.cell+4)+'px',width:S.cell+'px',font:'13px sans-serif',color:'#333',whiteSpace:'nowrap',overflow:'hidden'},'#'+i+' '+tag(r)+(r.error||r.score===undefined?'':' '+r.score));
  }));
  console.log('HDLOG prog '+JSON.stringify({done:++done,total:S.items.length,ms:Math.round(performance.now()-t0)}));
  return [it.id,{pick,cands:send}];
})).then((rows)=>console.log('HDLOG items '+JSON.stringify({ms:Math.round(performance.now()-t0),at:Math.round(performance.now()),items:Object.fromEntries(rows)})));`,
    ]),
  }
}

/**
 * 全部物品候选总拼图：每行一个物品，当前选用的排第一格（粗红框 + 「选用 #n」），其余按原序号排列。
 * 供出片前发给用户做固定确认；用户回复「物品名 + 序号」换图，或回「确认」进入出片。
 */
export function candsAllPage(items: SheetItem[]): { html: string; w: number; h: number } {
  const cell = 200
  const lab = 240
  const pad = 10
  const headH = 54
  const foot = 30
  const rowH = cell + foot + pad
  const cols = Math.max(1, ...items.map((it) => it.cands.length))
  const w = lab + cols * (cell + pad) + pad
  const h = headH + items.length * rowH + pad
  return {
    w,
    h,
    html: page(w, h, '', [
      CUTOUT_JS,
      `const S=${json({ items, cell, lab, pad, headH, foot, rowH, cols })};
const checker='repeating-conic-gradient(#ddd 0 25%,#fff 0 50%) 0 0/15px 15px';
const el=(st,text)=>{const e=document.createElement('div');Object.assign(e.style,{position:'absolute'},st);if(text!==undefined)e.textContent=text;document.body.appendChild(e);return e};
el({left:S.pad+'px',top:'14px',font:'bold 24px sans-serif',whiteSpace:'nowrap'},'全部候选配图 — 当前选用在每行第一格；回复「物品名 + 序号」换图，或回「确认」进入出片');
let done=0;
S.items.forEach((it,row)=>{
  const y=S.headH+row*S.rowH;
  el({left:S.pad+'px',top:(y+8)+'px',width:(S.lab-S.pad*2)+'px',font:'bold 17px sans-serif',lineHeight:'22px',whiteSpace:'pre-wrap'},it.id+'\\n'+it.name+'\\n→ '+it.tier);
  const order=[it.pick,...(it.cands.map((_,i)=>i).filter(i=>i!==it.pick))].slice(0,S.cols);
  // 只处理选用的那张（第一格）；其余照抄分析标签、显示原图
  Promise.all(order.map(async(idx,c)=>{
    const st=(it.info&&it.info[idx])||{};
    const r=c===0?(st.error?{error:st.error}:await HDCut.process(it.cands[idx],st.untested?undefined:st.mode)):Object.assign({raw:it.cands[idx]},st);
    const x=S.lab+c*(S.cell+S.pad)+S.pad;
    const chosen=c===0;
    const box=el({left:x+'px',top:y+'px',width:S.cell+'px',height:S.cell+'px',background:checker,display:'flex',alignItems:'center',justifyContent:'center',outline:chosen?'5px solid #e0201b':'1px solid #ccc',boxSizing:'border-box'});
    if(!r.error){const im=document.createElement('img');im.src=r.raw?r.raw:await HDCut.toUrl(r);Object.assign(im.style,{maxWidth:(S.cell-12)+'px',maxHeight:(S.cell-12)+'px'});box.appendChild(im);await im.decode().catch(()=>{})}
    el({left:(x+6)+'px',top:(y+6)+'px',padding:'2px 8px',background:chosen?'#e0201b':'#333',color:'#fff',borderRadius:'6px',font:'bold '+(chosen?'16':'14')+'px sans-serif',lineHeight:'22px',whiteSpace:'nowrap'},chosen?'选用 #'+idx:'#'+idx);
    const names={alpha:'透明图',flat:'已抠图',none:'卡片'};
    el({left:x+'px',top:(y+S.cell+4)+'px',width:S.cell+'px',font:'13px sans-serif',color:'#555',whiteSpace:'nowrap',overflow:'hidden'},r.error?'加载失败':(r.untested&&r.mode==='flat'?'可抠(未试)':(r.why?'卡片('+r.why+')':names[r.mode])));
  })).then(()=>{if(++done===S.items.length)console.log('HDLOG cands_all '+JSON.stringify({at:Math.round(performance.now())}))});
});`,
    ]),
  }
}

/** 给用户复选的大图拼图：每张左上角是大号序号（就是 hd_pick 用的序号），当前选中的描红框。 */
export function candsPage(item: SheetItem & { title: string }, show: number[]): { html: string; w: number; h: number } {
  const cell = 360
  const pad = 16
  const headH = 64
  const foot = 34
  const cols = Math.min(4, show.length)
  const rows = Math.ceil(show.length / cols)
  const w = Math.max(pad + cols * (cell + pad), 900)
  const h = headH + rows * (cell + foot + pad) + pad
  return {
    w,
    h,
    html: page(w, h, '', [
      CUTOUT_JS,
      `const S=${json({ item, show, cell, pad, headH, foot, cols })};
const checker='repeating-conic-gradient(#e2e2e2 0 25%,#fff 0 50%) 0 0/24px 24px';
const el=(st,text)=>{const e=document.createElement('div');Object.assign(e.style,{position:'absolute'},st);if(text!==undefined)e.textContent=text;document.body.appendChild(e);return e};
el({left:S.pad+'px',top:'14px',font:'bold 30px sans-serif',whiteSpace:'nowrap'},S.item.title);
const names={alpha:'透明图',flat:'已抠图',none:'卡片'};
Promise.all(S.show.map(async(i,k)=>{
  const r=await HDCut.process(S.item.cands[i],S.item.modes?S.item.modes[i]:undefined);
  const x=S.pad+(k%S.cols)*(S.cell+S.pad),y=S.headH+Math.floor(k/S.cols)*(S.cell+S.foot+S.pad);
  const box=el({left:x+'px',top:y+'px',width:S.cell+'px',height:S.cell+'px',background:checker,display:'flex',alignItems:'center',justifyContent:'center',outline:i===S.item.pick?'6px solid #e0201b':'none'});
  if(!r.error){const im=document.createElement('img');im.src=await HDCut.toUrl(r);Object.assign(im.style,{maxWidth:(S.cell-12)+'px',maxHeight:(S.cell-12)+'px'});box.appendChild(im);await im.decode().catch(()=>{})}
  el({left:(x+8)+'px',top:(y+8)+'px',width:'76px',height:'56px',background:'#111',color:'#fff',borderRadius:'10px',font:'bold 44px sans-serif',lineHeight:'56px',textAlign:'center'},String(i));
  el({left:x+'px',top:(y+S.cell+6)+'px',font:'18px sans-serif',color:'#333',whiteSpace:'nowrap'},(r.error?'加载失败':(r.why?'卡片（'+r.why+'）':names[r.mode]))+(i===S.item.pick?'  ← 当前':''));
})).then(()=>console.log('HDLOG cands '+JSON.stringify({at:Math.round(performance.now())})));`,
    ]),
  }
}
