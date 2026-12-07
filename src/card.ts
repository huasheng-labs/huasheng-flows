import { MCP_APP_RUNTIME } from './runtime.ts'

interface VoiceCardConfig {
  hasPreview: boolean
  /** 有就显示语速滑杆 */
  speed?: { min: number; max: number; step: number }
  /** 有就显示音量滑杆（0~1） */
  volume?: boolean
  /** 有就显示收藏按钮 */
  hasFavorite?: boolean
}

export function createVoicePickerHtml(config: VoiceCardConfig): string {
  const serialized = JSON.stringify(config).replace(/</g, '\\u003c')
  return /* html */ `<!doctype html>
<html><head><meta charset="utf-8"><meta name="referrer" content="no-referrer"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>选择口播音色</title>
<style>
:root{--text:#fff;--text-2:rgba(255,255,255,.8);--dim:rgba(255,255,255,.6);--dim-2:rgba(255,255,255,.4);--line:rgba(255,255,255,.08);--line-2:rgba(255,255,255,.12);--fill:rgba(255,255,255,.03);--fill-2:rgba(255,255,255,.08);--fill-3:rgba(255,255,255,.1);--surface:#333;--danger:#ff7657;--btn:#ffffffe5;--btn-hover:#ffffffb2;--ok:#09AD71;--warn:#F39121}
*{box-sizing:border-box}html,body{margin:0;background:transparent}body{font:14px/1.5 -apple-system,BlinkMacSystemFont,"PingFang SC","Microsoft YaHei",sans-serif;color:var(--text);font-variant-numeric:tabular-nums;display:flex;flex-direction:column;min-width:0}
[hidden]{display:none!important}
html,body{overflow:hidden}
html.mode-full,html.mode-full body{height:100%;overflow:hidden}
.avatar{width:64px;height:64px;flex:none;border-radius:6px;object-fit:cover;background:var(--fill-2)}
.avatar.img-pending{animation:cover-pulse 1.2s ease-in-out infinite}
@keyframes cover-pulse{0%,100%{background-color:rgba(255,255,255,.05)}50%{background-color:rgba(255,255,255,.14)}}
@media(prefers-reduced-motion:reduce){.avatar.img-pending{animation:none}}
.avatar-fallback{display:flex;align-items:center;justify-content:center;background:var(--fill-2);color:var(--dim-2);font-size:18px}
.card{position:relative;width:100%;display:flex;flex-direction:column;gap:12px;padding:12px;background:rgba(255,255,255,.08);border-radius:12px}
.toast{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);max-width:86%;padding:8px 14px;border-radius:8px;background:rgba(0,0,0,.82);color:rgba(255,255,255,.75);font-size:13px;line-height:20px;text-align:center;pointer-events:none;z-index:5}
.mini-tabs{display:flex;gap:8px;height:32px;width:100%;padding:2px;border-radius:8px;background:rgba(255,255,255,.05)}
.mini-tab{flex:1;min-width:0;height:28px;padding:0;border:1px solid transparent;border-radius:6px;background:transparent;color:rgba(255,255,255,.7);font:inherit;font-size:14px;line-height:20px;font-weight:400;text-align:center;cursor:pointer;transition:background .15s,border-color .15s,color .15s}
.mini-tab:hover{color:rgba(255,255,255,.88)}
.mini-tab.on{border-color:rgba(255,255,255,.1);background:rgba(255,255,255,.05);color:rgba(255,255,255,.88);font-weight:600}
.mini-panel{display:flex;flex-direction:column;gap:12px}
.mini-panel > .mini-foot{margin-top:auto}
#miniAdjust .adjust{padding:2px 4px}
.mini-foot{display:flex;align-items:center;gap:8px}
.mini-more,.mini-preview{flex:1;height:36px;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0;border:1px solid var(--line-2);border-radius:6px;background:var(--fill-2);color:var(--text-2);font:inherit;font-size:13px;line-height:20px;white-space:nowrap;cursor:pointer;transition:background .15s,color .15s}
.mini-more:hover,.mini-preview:hover{background:var(--fill-3);color:var(--text)}
.mini-more:disabled,.mini-preview:disabled{cursor:default;color:var(--dim-2);background:var(--fill)}
.mini-preview .play-ico{width:14px;height:14px}
.mini-confirm{flex:1;height:36px;padding:0;border:0;border-radius:6px;background:var(--btn);color:#000;font:inherit;font-size:13px;line-height:20px;font-weight:500;white-space:nowrap;cursor:pointer;transition:background .15s}
.mini-confirm:hover{background:var(--btn-hover)}
.mini-confirm:disabled{background:rgba(255,255,255,.3);color:rgba(0,0,0,.4);cursor:default}
.rec{display:flex;flex-direction:column;gap:12px}
.rec-row{display:flex;align-items:center;gap:12px;width:100%;padding:0;border:1px solid transparent;border-radius:8px;background:transparent;color:inherit;text-align:left;cursor:pointer;transition:background .15s,border-color .15s}
.rec-avatar{width:56px;height:56px}
.rec-copy{min-width:0;flex:1;display:flex;flex-direction:column;gap:2px}
.rec-name{font-size:14px;line-height:20px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rec-sub{font-size:12px;line-height:18px;color:var(--dim-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.rec-tags{display:flex;gap:4px;min-width:0;overflow:hidden;margin-top:2px}
.rec-tag{flex:none;max-width:110px;padding:0 4px;border-radius:4px;background:var(--fill-2);font-size:10px;line-height:16px;color:rgba(255,255,255,.6);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.rec-preview{display:none;align-items:center;justify-content:center;width:28px;height:28px;flex:none;padding:0;border:0;background:transparent;color:var(--text-2);cursor:pointer;transition:color .15s}
.rec-row:hover .rec-preview,.rec-row:focus-within .rec-preview,.rec-preview.is-loading,.rec-preview.is-playing{display:inline-flex}
.rec-preview:hover{color:var(--text)}
.rec-preview:disabled{cursor:default;color:var(--dim-2)}
.rec-preview .play-ico{width:18px;height:18px}
@media(hover:none){.rec-preview{display:inline-flex}}
.rec-check{display:flex;align-items:center;justify-content:center;width:20px;height:20px;flex:none;margin-right:4px;border:1.5px solid rgba(255,255,255,.5);border-radius:50%;color:#000;transition:background .15s,border-color .15s}
.rec-check svg{display:block;width:12px;height:12px;opacity:0;transition:opacity .15s}
.rec-row.sel .rec-check{border-color:#fff;background:#fff}
.rec-row.sel .rec-check svg{opacity:1}
.rec-row.dim{opacity:.4;cursor:default}
.rec-row.used{opacity:.7;cursor:default}
.sk-row{display:flex;align-items:center;gap:12px;padding:0}
.sk-av{width:56px;height:56px;flex:none;border-radius:6px;background:rgba(255,255,255,.08);animation:cover-pulse 1.2s ease-in-out infinite}
.sk-lines{flex:1;display:flex;flex-direction:column;gap:6px}
.sk-line{height:10px;border-radius:4px;background:rgba(255,255,255,.08);animation:cover-pulse 1.2s ease-in-out infinite}
.sk-line.short{width:44%}
.empty,.loading{padding:20px 12px;text-align:center;color:var(--dim-2);font-size:12px;line-height:18px}
.page{width:100%;flex:1;min-height:0;display:flex;padding:0;overflow:hidden}
.page-head{display:flex;align-items:center;justify-content:space-between;gap:16px;flex:none}
.tabs{display:flex;align-items:center;gap:8px}
.tab{height:28px;padding:0 10px;border:0;border-radius:6px;background:transparent;color:var(--dim-2);font:inherit;font-size:16px;line-height:22px;font-weight:500;cursor:pointer;transition:background .15s,color .15s}
.tab:hover{color:var(--text-2)}
.tab.on{background:var(--fill-2);color:var(--text)}
.page-main{width:100%;flex:1;min-height:0;display:flex;gap:0}
.browse{flex:1;min-width:0;min-height:0;max-width:1000px;margin:0 auto;container-type:inline-size;display:flex;flex-direction:column;gap:12px;padding:24px 24px 0}
.filters{display:flex;flex-wrap:wrap;gap:4px;flex:none}
.chip{flex:none;height:28px;padding:0 10px;border:1px solid transparent;border-radius:6px;background:transparent;color:var(--dim-2);font:inherit;font-size:13px;line-height:20px;white-space:nowrap;cursor:pointer}
.chip:hover{color:var(--text-2)}
.chip.on{border-color:var(--line-2);background:var(--fill-2);color:var(--text-2)}
.grid{flex:1;min-height:0;display:grid;grid-template-columns:repeat(5,minmax(0,1fr));align-content:start;gap:12px;padding:0 8px 0 0;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.18) transparent}
.grid::-webkit-scrollbar{width:8px;height:8px}
.grid::-webkit-scrollbar-track{background:transparent}
.grid::-webkit-scrollbar-thumb{background:rgba(255,255,255,.18);border-radius:4px;border:2px solid transparent;background-clip:content-box}
.grid::-webkit-scrollbar-thumb:hover{background:rgba(255,255,255,.3);background-clip:content-box}
@container (max-width: 767px){.grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
@container (max-width: 611px){.grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@container (max-width: 455px){.grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
@container (max-width: 299px){.grid{grid-template-columns:repeat(1,minmax(0,1fr))}}
.voice-card{position:relative;display:flex;flex-direction:column;gap:8px;width:100%;padding:8px;border:1px solid transparent;border-radius:12px;background:var(--fill);color:inherit;text-align:left;cursor:pointer;transition:background .15s,border-color .15s}
.voice-card:hover{background:var(--fill-2)}
.grid.locked .voice-card:hover{background:var(--fill);cursor:default}
.voice-card.sel{border-color:rgba(255,255,255,.5);background:var(--fill-2)}
.voice-cover{display:block;width:100%;aspect-ratio:1;border-radius:8px;overflow:hidden;background:var(--fill-2)}
.voice-cover .avatar{width:100%;height:100%;border-radius:0}
.voice-meta{display:flex;flex-direction:column;gap:2px;min-width:0}
.voice-name{font-size:13px;line-height:20px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.voice-sub{font-size:12px;line-height:18px;color:var(--dim-2);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.detail{width:320px;flex:none;min-height:0;display:flex;flex-direction:column;padding:0;border-left:1px solid var(--line);background:rgba(255,255,255,.03)}
.detail-head-wrap{flex:none;min-width:0;display:flex;align-items:center;gap:12px;padding:40px 24px 24px}
.detail-scroll{flex:1;min-height:0;display:flex;flex-direction:column;gap:10px;padding:0 24px 24px;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.18) transparent}
.detail-scroll::-webkit-scrollbar{width:8px}
.detail-scroll::-webkit-scrollbar-track{background:transparent}
.detail-scroll::-webkit-scrollbar-thumb{background:rgba(255,255,255,.18);border-radius:4px;border:2px solid transparent;background-clip:content-box}
.detail-head{display:flex;align-items:center;gap:12px;width:100%;min-width:0}
.detail-divider{flex:none;height:1px;background:rgba(255,255,255,.08);margin:4px 0}
.detail-reason{font-size:13px;line-height:20px;color:var(--text-2);padding:0 0 8px}
.detail-avatar{width:72px;height:72px;flex:none;border-radius:10px;object-fit:cover;background:var(--fill-2)}
.detail-info{min-width:0;flex:1;display:flex;flex-direction:column;align-items:flex-start;gap:6px}
.detail-name{font-size:16px;line-height:22px;font-weight:500;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:100%}
.tags{display:flex;flex-wrap:wrap;gap:6px}
.tag{padding:0 4px;font-size:12px;line-height:18px;border-radius:4px;background:var(--fill-2);color:rgba(255,255,255,.7);white-space:nowrap}
.detail-sub{font-size:12px;line-height:18px;color:var(--dim-2);max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.detail-empty{display:flex;flex:1;align-items:center;justify-content:center;color:var(--dim-2);font-size:12px}
.model-row{display:flex;align-items:center;justify-content:space-between;height:36px;position:relative}
.model-label{font-size:14px;line-height:21px;color:var(--dim)}
.model-select{width:168px;height:28px;padding:4px 8px;border:0;border-radius:6px;background:var(--fill-2);color:rgba(255,255,255,.7);font:inherit;font-size:13px;line-height:20px;display:flex;align-items:center;gap:6px;cursor:pointer}
.model-select:hover{background:rgba(255,255,255,.12)}
.model-value{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;text-align:left}
.chevron{display:inline-block;width:7px;height:7px;border-right:1.5px solid currentColor;border-bottom:1.5px solid currentColor;transform:rotate(45deg);margin-top:-4px;flex:none}
.model-menu{position:absolute;right:0;top:36px;width:158px;padding:4px;background:var(--surface);border:1px solid var(--line-2);border-radius:8px;z-index:10;display:flex;flex-direction:column}
.model-item{height:32px;width:100%;display:flex;align-items:center;border:0;border-radius:6px;padding:0 8px;background:none;color:rgba(255,255,255,.7);font:inherit;font-size:13px;line-height:20px;text-align:left;cursor:pointer}
.model-item:hover{background:var(--fill-3)}
.model-item.on{color:#fff;font-weight:500;background:var(--fill-3)}
.adjust{display:flex;flex-direction:column;gap:6px;padding:2px 0}
.adjust-head{display:flex;align-items:center;justify-content:space-between;gap:12px}
.adjust-label{font-size:13px;line-height:20px;color:rgba(255,255,255,.7)}
.adjust-value{font-size:13px;line-height:20px;color:rgba(255,255,255,.5);white-space:nowrap;cursor:default;user-select:none}
.adjust-slider{position:relative;display:flex;align-items:center;height:24px}
.adjust-slider::before{content:'';position:absolute;left:0;right:0;top:50%;margin-top:-3px;height:6px;border-radius:4px;background:rgba(255,255,255,.12)}
.adjust-fill{position:absolute;left:0;top:50%;margin-top:-3px;height:6px;border-radius:4px;background:#fff;pointer-events:none}
.adjust-thumb{position:absolute;top:50%;z-index:2;width:8px;height:16px;margin:-8px 0 0 -4px;border-radius:999px;background:#fff;pointer-events:none}
.adjust-range{position:relative;z-index:1;width:100%;height:24px;margin:0;padding:0;border:0;outline:0;background:transparent;-webkit-appearance:none;appearance:none;cursor:pointer}
.adjust-range:focus{outline:0}
.adjust-range::-webkit-slider-runnable-track{height:6px;border:0;background:transparent}
.adjust-range::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;width:8px;height:16px;margin-top:-5px;border:0;border-radius:999px;background:transparent;box-shadow:none;opacity:0}
.adjust-range::-moz-range-track{height:6px;border:0;background:transparent}
.adjust-range::-moz-range-thumb{width:8px;height:16px;border:0;border-radius:999px;background:transparent;box-shadow:none;opacity:0}
.adjust-range:disabled{cursor:default;opacity:.5}
.detail-foot{flex:none;padding:24px}
.detail-foot.status-foot{padding:0;border-top:0}
.detail-actions{display:flex;align-items:center;gap:12px}
.status.in-detail{margin:0;width:100%;border-radius:0;padding:16px 24px}
.status .status-preview{flex:none;margin-left:auto;width:auto;height:28px;padding:0 10px;gap:4px;font-size:12px;line-height:18px}
.status .status-preview .play-ico{width:12px;height:12px}
.detail-preview{display:inline-flex;align-items:center;justify-content:center;gap:6px;width:88px;height:40px;flex:none;padding:0 10px;border:1px solid var(--line-2);border-radius:6px;background:var(--fill-2);color:rgba(255,255,255,.7);font:inherit;font-size:14px;line-height:21px;white-space:nowrap;cursor:pointer;transition:background .15s,color .15s}
.detail-preview:hover{background:rgba(255,255,255,.12)}
.detail-preview:disabled{cursor:default;color:rgba(255,255,255,.4)}
.detail-fav{display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;flex:none;padding:0;border:1px solid var(--line-2);border-radius:6px;background:var(--fill-2);color:rgba(255,255,255,.6);cursor:pointer;transition:background .15s,color .15s}
.detail-fav:hover{background:rgba(255,255,255,.12);color:var(--text)}
.detail-fav.on{color:#fff}
.detail-fav:disabled{cursor:default;color:rgba(255,255,255,.3)}
.fav-ico{display:block;width:20px;height:20px}
.detail-confirm{flex:1;height:40px;border:0;border-radius:6px;background:var(--btn);color:#000;font:inherit;font-size:14px;line-height:21px;font-weight:500;cursor:pointer;transition:background .15s}
.detail-confirm:hover{background:var(--btn-hover)}
.detail-confirm:disabled{background:rgba(255,255,255,.3);color:rgba(0,0,0,.4);cursor:default}
.detail-foot.done-foot{padding:24px}
.detail-foot.done-foot .detail-confirm{width:100%;height:48px}
.detail-confirm-done,.detail-confirm-done:disabled{background:rgba(255,255,255,.08);color:rgba(255,255,255,.35);font-weight:400;cursor:default}
.play-ico{display:block;width:16px;height:16px;flex:none}
.rhythm{display:inline-flex;align-items:flex-end;gap:2px;height:12px}
.rhythm i{display:block;width:2px;background:currentColor;border-radius:1px;transform-origin:bottom;animation:rhythm .9s ease-in-out infinite}
.rhythm i:nth-child(1){height:6px}
.rhythm i:nth-child(2){height:11px;animation-duration:1.1s;animation-delay:.15s}
.rhythm i:nth-child(3){height:8px;animation-duration:.8s;animation-delay:.3s}
@keyframes rhythm{0%,100%{transform:scaleY(.35)}50%{transform:scaleY(1)}}
@media(prefers-reduced-motion:reduce){.rhythm i{animation:none}}
.spinner{width:12px;height:12px;border:1.5px solid rgba(255,255,255,.3);border-top-color:currentColor;border-radius:50%;animation:spin .8s linear infinite}
@keyframes spin{to{transform:rotate(360deg)}}
.error{color:var(--danger);font-size:12px;line-height:18px;padding:0 12px}
.error:not(:empty){padding-bottom:8px}
html.mode-full .error{padding:0 24px}
html.mode-full .error:not(:empty){padding-bottom:12px}
.status{display:flex;flex-wrap:wrap;align-items:center;column-gap:6px;margin:0 12px 12px;padding:8px 12px;border-radius:8px;background:var(--fill-2);font-size:12px;line-height:18px;color:var(--text-2)}
html.mode-full .status{margin:0 24px 16px}
.status:empty{display:none}
.status .mark{flex:none;width:12px;text-align:center;color:var(--dim)}
.status.ok .mark{color:var(--ok)}.status.warn .mark{color:var(--warn)}
.status .label{flex:none;color:var(--dim)}
.status .value{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:var(--text);font-weight:500}
.status .note{flex-basis:100%;color:var(--dim)}
.status .mark~.note{padding-left:18px}
:focus-visible{outline:2px solid rgba(255,255,255,.7);outline-offset:2px}
@media(max-width:720px){
  .browse{padding:16px}
  .page-main{flex-direction:column;overflow-y:auto;overscroll-behavior:contain}
  .grid{max-height:300px;flex:none}
  .detail{width:auto;padding:0;border-left:0;border-top:1px solid var(--line)}
  .detail-head-wrap{padding:16px}
  .detail-scroll{padding:0 16px 16px;overflow:visible}
  .detail-foot{padding:16px}
  .detail-foot.done-foot{padding:16px}
  .status.in-detail{padding:16px}
}
</style></head><body>
<main class="card" id="card" hidden><div class="mini-tabs" id="miniTabs"><button class="mini-tab on" id="miniTabVoice" type="button" data-mini-tab="voice">口播音色</button><button class="mini-tab" id="miniTabSettings" type="button" data-mini-tab="settings">口播设置</button></div><div class="mini-panel" id="miniVoice"><div class="rec" id="recommend"></div><div class="mini-foot"><button class="mini-more" id="more" type="button">更多音色</button><button class="mini-confirm" id="confirmVoiceBtn" type="button">确认</button></div></div><div class="mini-panel" id="miniSettings" hidden><div id="miniAdjust"></div><div class="mini-foot"><button class="mini-preview" id="previewSettingsBtn" type="button"><span id="previewSettingsIcon"><svg class="play-ico" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M13.1698 6.21226C14.4354 6.98566 14.4354 8.82377 13.1698 9.59715L5.86614 14.0606C4.54445 14.8682 2.84839 13.917 2.84839 12.3681V3.44136C2.84839 1.8924 4.54445 0.941196 5.86614 1.7489L13.1698 6.21226Z" fill="currentColor"/></svg></span><span id="previewSettingsText">试听</span></button><button class="mini-confirm" id="confirmSettingsBtn" type="button">确认</button></div></div><div class="toast" id="toast" hidden></div></main>
<main class="page" id="full" hidden><div class="page-main"><section class="browse"><div class="page-head"><div class="tabs"><button class="tab on" id="tab0" type="button">公共音色</button><button class="tab" id="tab1" type="button">我的克隆</button></div></div><div class="filters" id="filters" hidden></div><div class="grid" id="grid"></div></section><aside class="detail" id="detail"></aside></div></main>
<div class="error" id="error" role="alert"></div><div class="status" id="status" role="status"></div><audio id="audio" preload="auto"></audio>
<script>${MCP_APP_RUNTIME}
;(function(){
  var C=${serialized}, A=window.McpApp, voices=[[],[]], loaded=[false,false], loading=[false,false], failed=[false,false], tab=0, selected=null, initial={}, requestId='', done=false, locked='', readonly=false, confirmedHere=false, connected=false, hostCanMessage=true, statusAt=0, statusBusy=false, mode='inline', availableModes=null, saving=false, picked=false, pinned=[false,false], categories=[], filter=[], filterTouched=false, listKey='', previewKey='', previewState='idle', previewToken=0, previewUrls={}, modelOpen=false, modelIndex=null, projectRef=null, statusInfo=null, speed=1, speedPicked=false, volume=1, volumePicked=false, miniTab='voice', favoriteKey='', favoriteState='idle', favoriteCache={}, voicePanelHeight=0
  var cardEl=document.getElementById('card'), fullEl=document.getElementById('full'), recommend=document.getElementById('recommend'), moreBtn=document.getElementById('more'), toastEl=document.getElementById('toast'), toastTimer=0, grid=document.getElementById('grid'), filters=document.getElementById('filters'), detail=document.getElementById('detail'), errorEl=document.getElementById('error'), statusEl=document.getElementById('status'), audio=document.getElementById('audio'), miniTabs=document.getElementById('miniTabs'), miniTabVoice=document.getElementById('miniTabVoice'), miniTabSettings=document.getElementById('miniTabSettings'), miniVoice=document.getElementById('miniVoice'), miniSettings=document.getElementById('miniSettings'), miniAdjust=document.getElementById('miniAdjust'), confirmVoiceBtn=document.getElementById('confirmVoiceBtn'), confirmSettingsBtn=document.getElementById('confirmSettingsBtn'), previewSettingsBtn=document.getElementById('previewSettingsBtn'), previewSettingsText=document.getElementById('previewSettingsText'), previewSettingsIcon=document.getElementById('previewSettingsIcon')
  var S=C.speed, V=C.volume
  function fmtSpeed(value){var text=String(Math.round(Number(value)*100)/100);return text.indexOf('.')<0?text+'.0':text}
  function fmtVolume(value){return Math.round(Number(value)*100)+'%'}
  function clampSpeed(value){var n=Number(value);if(!S||!(n>0))return 1;return Math.min(S.max,Math.max(S.min,Math.round(n*100)/100))}
  function clampVolume(value){var n=Number(value);if(!isFinite(n))return 1;return Math.min(1,Math.max(0,Math.round(n*100)/100))}
  function speedPct(){return S?Math.max(0,Math.min(100,(speed-S.min)/(S.max-S.min)*100)):0}
  function volumePct(){return volume*100}
  function trackPos(pct){return 'calc(4px + (100% - 8px) * '+(pct/100)+')'}
  function speedSuffix(value){return S&&value!==undefined&&Number(value)!==1?' · '+fmtSpeed(value)+'x':''}
  function volumeSuffix(value){return V&&value!==undefined&&Number(value)!==1?' · 音量 '+fmtVolume(value):''}
  function adjustHtml(locked){
    var out=''
    if(V)out+='<div class="adjust"><div class="adjust-head"><span class="adjust-label">音量</span><span class="adjust-value" data-adjust-value="volume" title="双击恢复原音量">'+Math.round(volume*100)+'</span></div><div class="adjust-slider"><span class="adjust-fill" data-adjust-fill="volume" style="width:'+trackPos(volumePct())+'"></span><span class="adjust-thumb" data-adjust-thumb="volume" style="left:'+trackPos(volumePct())+'"></span><input class="adjust-range" type="range" data-adjust="volume" min="0" max="1" step="0.01" value="'+volume+'" aria-label="音量"'+(locked?' disabled':'')+'></div></div>'
    if(S)out+='<div class="adjust"><div class="adjust-head"><span class="adjust-label">语速</span><span class="adjust-value" data-adjust-value="speed" title="双击恢复原速">'+fmtSpeed(speed)+'x</span></div><div class="adjust-slider"><span class="adjust-fill" data-adjust-fill="speed" style="width:'+trackPos(speedPct())+'"></span><span class="adjust-thumb" data-adjust-thumb="speed" style="left:'+trackPos(speedPct())+'"></span><input class="adjust-range" type="range" data-adjust="speed" min="'+S.min+'" max="'+S.max+'" step="'+S.step+'" value="'+speed+'" aria-label="语速"'+(locked?' disabled':'')+'></div></div>'
    return out
  }
  function paintAdjust(){
    if(!document||!document.querySelectorAll)return
    var ranges=document.querySelectorAll('[data-adjust]'),i
    for(i=0;i<ranges.length;i++){
      var kind=ranges[i].getAttribute('data-adjust')
      if(kind==='speed')ranges[i].value=String(speed)
      else if(kind==='volume')ranges[i].value=String(volume)
    }
    var fills=document.querySelectorAll('[data-adjust-fill]')
    for(i=0;i<fills.length;i++){
      var fill=fills[i].getAttribute('data-adjust-fill')
      fills[i].style.width=trackPos(fill==='speed'?speedPct():volumePct())
    }
    var thumbs=document.querySelectorAll('[data-adjust-thumb]')
    for(i=0;i<thumbs.length;i++){
      var thumb=thumbs[i].getAttribute('data-adjust-thumb')
      thumbs[i].style.left=trackPos(thumb==='speed'?speedPct():volumePct())
    }
    var values=document.querySelectorAll('[data-adjust-value]')
    for(i=0;i<values.length;i++){
      var which=values[i].getAttribute('data-adjust-value')
      values[i].textContent=which==='speed'?fmtSpeed(speed)+'x':String(Math.round(volume*100))
    }
  }
  /** 改语速后旧试听音频作废；音量只改播放增益，不打断试听。 */
  function setSpeed(value){var next=clampSpeed(value);if(next!==speed){speed=next;stopPreview()}paintAdjust()}
  function setVolume(value){var next=clampVolume(value);if(next!==volume){volume=next;if(audio)audio.volume=next}paintAdjust()}
  function applyAdjust(ref){
    if(!ref)return
    if(!speedPicked&&S&&ref.speed!==undefined&&initial.selected_speed===undefined)speed=clampSpeed(ref.speed)
    if(!volumePicked&&V&&ref.volume!==undefined&&initial.selected_volume===undefined)volume=clampVolume(ref.volume)
  }
  function isLocked(){return done||readonly}
  /** 失效/已更换的卡片仍可浏览和试听，只是不能再确认。 */
  function canBrowse(){return !readonly&&(!done||locked==='expired'||locked==='replaced')}
  function isFull(){return mode==='fullscreen'}
  function q(id){return document.getElementById(id)}
  function showToast(text){
    if(!text||!toastEl)return
    toastEl.textContent=text
    toastEl.hidden=false
    if(toastTimer)clearTimeout(toastTimer)
    toastTimer=setTimeout(function(){toastEl.hidden=true;toastTimer=0},2200)
  }
  function setError(message){
    // inline 用居中 toast，完整面板仍用底部错误行
    if(message&&!isFull()){errorEl.textContent='';showToast(message);return}
    errorEl.textContent=message||''
  }
  function statusHtml(info){
    return (info.mark?'<span class="mark">'+info.mark+'</span>':'')+(info.label?'<span class="label">'+A.esc(info.label)+'</span>':'')+(info.value?'<span class="value">'+A.esc(info.value)+'</span>':'')+(info.note?'<span class="note">'+A.esc(info.note)+'</span>':'')
  }
  function setStatus(info){
    statusInfo=info||null
    if(!statusInfo){statusEl.innerHTML='';statusEl.className='status'}
    else{statusEl.className='status'+(info.kind?' '+info.kind:'');statusEl.innerHTML=statusHtml(info)}
    // 不再额外展示状态气泡，锁定视觉和底部按钮本身表达状态
    statusEl.hidden=true
    if(isFull()&&detail)renderDetail()
  }
  /** 只把 http: 升级为 https:，不改写域名；封面加载失败时由 bindImages 换成中性占位。 */
  function trimHttp(url){return String(url||'').replace(/^http:/i,'https:')}
  function voiceAt(type,index){return voices[type]&&voices[type][index]}
  /** agent 指定推荐时，同一音色选它推荐的那个合成版本。 */
  function recommendedEngine(type,index){
    var voice=voiceAt(type,index),want=Array.isArray(initial.recommended)?initial.recommended:[]
    if(!voice)return -1
    for(var i=0;i<want.length;i++){
      var item=want[i]
      if(!item||Number(item.voice_type||0)!==Number(type))continue
      for(var e=0;e<voice.engines.length;e++)if(Number(voice.engines[e].voice_id)===Number(item.voice_id))return e
    }
    return -1
  }
  function engineIndexFor(type,index){
    if(selected&&selected.type===type&&selected.voice===index)return selected.engine
    var voice=voiceAt(type,index)
    if(voice){
      var ref=(projectRef&&Number(projectRef.voice_type)===Number(type))?projectRef.voice_id:(Number(initial.selected_voice_type||0)===Number(type)?initial.selected_voice_id:undefined)
      if(ref!==undefined){
        var at=voice.engines.findIndex(function(engine){return Number(engine.voice_id)===Number(ref)})
        if(at>=0)return at
      }
    }
    var rec=recommendedEngine(type,index)
    if(rec>=0)return rec
    return 0
  }
  function current(){if(!selected)return null;var voice=voiceAt(selected.type,selected.voice);var engine=voice&&voice.engines[selected.engine];return voice&&engine?{voice:voice,engine:engine}:null}
  function canPreview(engine){return C.hasPreview||Boolean(engine&&engine.preview_url)}
  /** 头像只按展示尺寸取图（hdslb 图床支持 @Ww_Hh_1c），避免大图慢慢解码扫出来。 */
  function sizedCover(url,width){
    var src=trimHttp(url)
    if(!src)return src
    var q=src.indexOf('?'),base=q>=0?src.slice(0,q):src,suffix=q>=0?src.slice(q):''
    var rest=base.indexOf('https://')===0?base.slice(8):(base.indexOf('//')===0?base.slice(2):'')
    if(!rest)return src
    var slash=rest.indexOf('/')
    if(slash<0)return src
    var host=rest.slice(0,slash),path=rest.slice(slash+1)
    var hosts=['i0.hdslb.com','i1.hdslb.com','i2.hdslb.com','s0.hdslb.com','s1.hdslb.com','s2.hdslb.com']
    if(hosts.indexOf(host)<0)return src
    if(path.indexOf('bfs/')!==0&&path.indexOf('group1/')!==0)return src
    if(base.indexOf('@')>=0)return src
    return base+'@'+width+'w_'+width+'h_1c'+base.slice(base.lastIndexOf('.'))+suffix
  }
  function avatar(voice,className,size,eager){
    var cls=(className||'avatar')
    if(voice&&voice.cover)return '<img class="'+cls+' img-pending" src="'+A.esc(sizedCover(voice.cover,size||128))+'" alt="" decoding="async" loading="'+(eager?'eager':'lazy')+'">'
    return '<div class="'+cls+' avatar-fallback"></div>'
  }
  function fallbackImage(image){var fallback=document.createElement('div');fallback.className=image.className.replace(' img-pending','')+' avatar-fallback';image.replaceWith(fallback)}
  function coverLoaded(event){var image=event.target;if(image&&image.tagName==='IMG')image.classList.remove('img-pending')}
  function bindImages(root){
    if(!root)return
    root.addEventListener('load',coverLoaded,true)
    root.addEventListener('error',function(event){var image=event.target;if(image&&image.tagName==='IMG')fallbackImage(image)},true)
  }
  function subline(voice){return voice.caption||(voice.tags||[]).join(' · ')||voice.category||'标准音色'}
  function collectCategories(rows){var seen={},out=[];rows.forEach(function(voice){var name=voice.category;if(name&&!seen[name]){seen[name]=true;out.push(name)}});return out}
  function categoriesOf(type){return type===0?categories:[]}
  function applyInitialFilter(){if(filterTouched)return;var want=Array.isArray(initial.categories)?initial.categories:[],have=categoriesOf(0);filter=want.filter(function(name){return have.indexOf(name)>=0});listKey=''}
  function visibleIndexes(type){
    var rows=voices[type]||[],out=[],cur=currentVoiceIndex(type)
    for(var i=0;i<rows.length;i++){
      // 当前音色始终保留，方便打开面板后看到并在它基础上改音量/语速
      if(type===0&&filter.length&&filter.indexOf(rows[i].category)<0&&i!==cur)continue
      out.push(i)
    }
    return out
  }
  function initialType(){return Number(initial.selected_voice_type)===1?1:0}
  function isCurrentIndex(type,index){
    var voice=voiceAt(type,index)
    if(!voice||!projectRef||Number(projectRef.voice_type)!==Number(type))return false
    for(var i=0;i<voice.engines.length;i++)if(Number(voice.engines[i].voice_id)===Number(projectRef.voice_id))return true
    return false
  }
  function currentVoiceIndex(type){
    if(!projectRef||Number(projectRef.voice_type)!==Number(type))return -1
    var rows=voices[type]||[]
    for(var i=0;i<rows.length;i++){
      var engines=rows[i].engines||[]
      for(var e=0;e<engines.length;e++)if(Number(engines[e].voice_id)===Number(projectRef.voice_id))return i
    }
    return -1
  }
  /** 打开页面时默认选中项目当前音色；用户自己点过之后不再覆盖。 */
  /** 优先选中项目当前音色；项目里没选过时默认选中当前列表第一个，避免一进来就是禁用态。 */
  function selectCurrent(fallbackType,force){
    if(picked)return
    if(selected&&!force)return
    var type=projectRef?(Number(projectRef.voice_type)===1?1:0):(fallbackType===undefined?tab:fallbackType)
    if(!loaded[type])return
    var index=projectRef&&Number(projectRef.voice_type)===Number(type)?currentVoiceIndex(type):-1
    if(index<0){
      var visible=visibleIndexes(type)
      if(visible.length)index=visible[0]
    }
    if(index<0)return
    tab=type
    if(projectRef)applyAdjust(projectRef)
    selected={type:type,voice:index,engine:engineIndexFor(type,index)}
  }
  function sameRef(type,engine){
    return projectRef&&Number(projectRef.voice_type)===Number(type)&&engine&&Number(projectRef.voice_id)===Number(engine.voice_id)
  }
  /** 音色、语速、音量都和项目一致时，确认按钮没有可提交的改动。 */
  function sameSettings(type,engine){
    if(!sameRef(type,engine))return false
    if(S&&(speed??1)!==(projectRef.speed??1))return false
    if(V&&volume!==(projectRef.volume??1))return false
    return true
  }
  function renderPreviewButton(engine,key){
    var state=previewKey===key?previewState:'idle'
    if(state==='loading')return '<span class="spinner"></span>'
    if(state==='playing')return '<span class="rhythm"><i></i><i></i><i></i></span>'
    return '<svg class="play-ico" viewBox="0 0 16 16" fill="none" aria-hidden="true"><path fill-rule="evenodd" clip-rule="evenodd" d="M13.1698 6.21226C14.4354 6.98566 14.4354 8.82377 13.1698 9.59715L5.86614 14.0606C4.54445 14.8682 2.84839 13.917 2.84839 12.3681V3.44136C2.84839 1.8924 4.54445 0.941196 5.86614 1.7489L13.1698 6.21226Z" fill="currentColor"/></svg>'
  }
  function inlineType(){return projectRef?(Number(projectRef.voice_type)===1?1:0):initialType()}
  /** agent 在 show_voice_picker 里传的推荐理由，按音色 id 匹配。 */
  function reasonFor(type,index){
    var voice=voiceAt(type,index),want=Array.isArray(initial.recommended)?initial.recommended:[]
    if(!voice)return ''
    for(var i=0;i<want.length;i++){
      var item=want[i]
      if(!item||Number(item.voice_type||0)!==Number(type))continue
      for(var e=0;e<voice.engines.length;e++){
        if(Number(voice.engines[e].voice_id)===Number(item.voice_id))return item.reason?String(item.reason):''
      }
    }
    return ''
  }
  /** inline 列表：项目当前音色第一，其次 agent 推荐（带理由），最后按列表补齐到 3 个。 */
  function inlineItems(){
    var out=[],seen={},primary=inlineType()
    function add(type,index,reason){var key=type+':'+index;if(seen[key])return;seen[key]=true;out.push({type:type,index:index,reason:reason||''})}
    if(projectRef){var cur=currentVoiceIndex(primary);if(cur>=0)add(primary,cur,reasonFor(primary,cur))}
    ;(Array.isArray(initial.recommended)?initial.recommended:[]).forEach(function(item){
      if(!item||out.length>=3)return
      var type=Number(item.voice_type||0)===1?1:0,rows=voices[type]||[]
      for(var i=0;i<rows.length;i++){
        var has=(rows[i].engines||[]).some(function(engine){return Number(engine.voice_id)===Number(item.voice_id)})
        if(has){add(type,i,item.reason?String(item.reason):'');return}
      }
    })
    var all=visibleIndexes(primary)
    for(var i=0;i<all.length&&out.length<3;i++)add(primary,all[i],reasonFor(primary,all[i]))
    return out
  }
  function selectInlineItem(item){
    if(!item)return
    selected={type:item.type,voice:item.index,engine:engineIndexFor(item.type,item.index)}
  }
  function inlinePreviewKey(type,index){
    var voice=voiceAt(type,index)
    var engine=voice&&voice.engines[engineIndexFor(type,index)]
    return engine?type+':'+engine.voice_id+(S?':'+speed:''):''
  }
  function renderInlineTabs(){
    if(miniTabVoice)miniTabVoice.classList.toggle('on',miniTab==='voice')
    if(miniTabSettings)miniTabSettings.classList.toggle('on',miniTab==='settings')
    if(miniVoice)miniVoice.hidden=miniTab!=='voice'
    if(miniSettings)miniSettings.hidden=miniTab!=='settings'
  }
  function updateInlineButtons(){
    var value=current(),lockedNow=isLocked()||saving
    var same=value?sameSettings(value.voice.voice_type,value.engine):false
    var canConfirm=Boolean(value)&&canBrowse()&&!lockedNow&&!same
    var text=saving?'保存中…':'确认'
    if(confirmVoiceBtn){confirmVoiceBtn.disabled=!canConfirm;confirmVoiceBtn.textContent=text}
    if(confirmSettingsBtn){confirmSettingsBtn.disabled=!canConfirm;confirmSettingsBtn.textContent=text}
    if(previewSettingsBtn){
      var key=value?inlinePreviewKey(value.voice.voice_type,selected.voice):''
      var state=key&&previewKey===key?previewState:'idle'
      previewSettingsBtn.disabled=!value||!canBrowse()||!canPreview(value.engine)||state==='loading'||saving
      if(previewSettingsText)previewSettingsText.textContent=state==='loading'?'加载中':state==='playing'?'试听中':'试听'
      if(previewSettingsIcon&&value)previewSettingsIcon.innerHTML=renderPreviewButton(value.engine,key)
    }
  }
  function renderInline(){
    cardEl.hidden=false;fullEl.hidden=true;statusEl.hidden=true;errorEl.textContent='';document.documentElement.classList.remove('mode-full')
    var type=inlineType()
    var needed=[type]
    ;(Array.isArray(initial.recommended)?initial.recommended:[]).forEach(function(item){
      var itemType=item&&Number(item.voice_type||0)===1?1:0
      if(needed.indexOf(itemType)<0)needed.push(itemType)
    })
    needed.forEach(function(itemType){if(!loaded[itemType]&&!loading[itemType]&&!failed[itemType])load(itemType)})
    var items=inlineItems()
    if(!picked&&projectRef)selectCurrent(inlineType())
    if(!picked&&!selected&&items.length)selectInlineItem(items[0])
    if(!loaded[type]&&!failed[type]){
      recommend.innerHTML='<div class="sk-row"><span class="sk-av"></span><span class="sk-lines"><span class="sk-line"></span><span class="sk-line short"></span></span></div>'.repeat(3)
    }else if(!items.length){
      recommend.innerHTML='<div class="empty">'+(failed[type]?'音色加载失败':'暂无可用音色')+'</div>'
    }else{
      recommend.innerHTML=items.map(function(item){
        var itemType=item.type,index=item.index
        var voice=voiceAt(itemType,index)
        if(!voice)return ''
        var engineIndex=engineIndexFor(itemType,index),engine=voice.engines[engineIndex],key=itemType+':'+(engine?engine.voice_id:'')+(S?':'+speed:'')
        var state=previewKey===key?previewState:'idle'
        var sel=selected&&selected.type===itemType&&selected.voice===index
        var previewHidden=!canPreview(engine)||!canBrowse()
        var reason=item.reason||''
        var tags=(voice.tags||[]).slice(0,2).map(function(tag){return '<span class="rec-tag">'+A.esc(tag)+'</span>'}).join('')
        var rowClass='rec-row'+(sel?' sel':'')+(done&&!sel?' dim':'')
        var preview=previewHidden?'':'<button class="rec-preview'+(state!=='idle'?' is-'+state:'')+'" type="button" data-action="preview" aria-label="试听"'+(state==='loading'?' disabled':'')+'>'+renderPreviewButton(engine,key)+'</button>'
        return '<div class="'+rowClass+'" data-type="'+itemType+'" data-voice="'+index+'">'+avatar(voice,'avatar rec-avatar',112,true)+'<div class="rec-copy"><div class="rec-name">'+A.esc(voice.name||'未知音色')+'</div><div class="rec-sub'+(reason?' reason':'')+'">'+A.esc(reason||subline(voice))+'</div>'+(tags?'<div class="rec-tags">'+tags+'</div>':'')+'</div>'+preview+'<span class="rec-check" aria-hidden="true"><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.2 8.4l3.1 3.1 6.5-6.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg></span></div>'
      }).join('')
    }
    if(miniAdjust)miniAdjust.innerHTML=adjustHtml(isLocked()||saving)
    if(moreBtn)moreBtn.disabled=Boolean(availableModes&&availableModes.indexOf('fullscreen')<0)
    // 口播设置至少和口播音色一样高，切换 tab 时卡片高度不跳动；设置内容更高时自然撑开
    if(miniVoice&&miniVoice.offsetHeight!==undefined){
      var wasHidden=miniVoice.hidden
      miniVoice.hidden=false
      if(miniVoice.offsetHeight)voicePanelHeight=miniVoice.offsetHeight
      miniVoice.hidden=wasHidden
    }
    if(miniSettings&&miniSettings.style)miniSettings.style.minHeight=voicePanelHeight?voicePanelHeight+'px':''
    renderInlineTabs()
    updateInlineButtons()
    fitTags()
  }
  function renderTabs(){
    var tab0=q('tab0'),tab1=q('tab1')
    if(tab0)tab0.classList.toggle('on',tab===0)
    if(tab1)tab1.classList.toggle('on',tab===1)
  }
  function renderFilters(){
    var names=categoriesOf(tab)
    filters.hidden=tab!==0||!names.length
    if(filters.hidden){filters.innerHTML='';return}
    filters.innerHTML='<button type="button" class="chip'+(filter.length?'':' on')+'" data-cat="">全部</button>'+names.map(function(name){return '<button type="button" class="chip'+(filter.indexOf(name)>=0?' on':'')+'" data-cat="'+A.esc(name)+'">'+A.esc(name)+'</button>'}).join('')
  }
  function renderGrid(){
    grid.className='grid'+(done&&(!locked||locked==='confirmed')?' locked':'')
    if(!loaded[tab]){
      grid.innerHTML=loading[tab]?'<div class="loading">加载中…</div>':''
      return
    }
    var indexes=visibleIndexes(tab),rows=voices[tab]
    if(!indexes.length){grid.innerHTML='<div class="empty">'+(rows.length?'这个分类暂无音色':'暂无可用音色')+'</div>';return}
    grid.innerHTML=indexes.map(function(index){
      var voice=rows[index],sel=selected&&selected.type===tab&&selected.voice===index
      return '<button type="button" class="voice-card'+(sel?' sel':'')+'" data-voice="'+index+'"><span class="voice-cover">'+avatar(voice,'avatar',360)+'</span><span class="voice-meta"><span class="voice-name">'+A.esc(voice.name||'未知音色')+'</span><span class="voice-sub">'+A.esc(subline(voice))+'</span></span></button>'
    }).join('')
  }
  /** 项目当前音色（用于锁定后的“已选音色 X”文案）。 */
  function currentLabel(){
    if(!projectRef)return ''
    var rows=voices[Number(projectRef.voice_type)===1?1:0]||[]
    for(var i=0;i<rows.length;i++){
      var engines=rows[i].engines||[]
      for(var e=0;e<engines.length;e++)if(Number(engines[e].voice_id)===Number(projectRef.voice_id))return rows[i].name+(engines[e].model_name?' · '+engines[e].model_name:'')
    }
    return ''
  }
  function renderDetail(){
    var value=done?null:current()
    if(value&&Number(value.voice.voice_type)!==tab)value=null
    if(!value){
      if(done){var label=currentLabel();detail.innerHTML='<div class="detail-empty">已选音色'+(label?' '+A.esc(label):'')+'</div>'}
      else detail.innerHTML='<div class="detail-empty">选择一个音色查看详情</div>'
      return
    }
    var voice=value.voice,engine=value.engine,key=voice.voice_type+':'+engine.voice_id+(S?':'+speed:'')
    var state=previewKey===key?previewState:'idle'
    var lockedNow=isLocked()||saving
    var using=sameSettings(voice.voice_type,engine)
    var engines=voice.engines||[]
    var menu=engines.length?'<div class="model-row"><span class="model-label">模型</span><button class="model-select" type="button" data-action="model"'+(lockedNow?' disabled':'')+'><span class="model-value">'+A.esc(engine.model_name||'标准版')+'</span><span class="chevron"></span></button><div class="model-menu"'+(modelOpen?'':' hidden')+'>'+engines.map(function(item,index){return '<button type="button" class="model-item'+(selected&&index===selected.engine?' on':'')+'" data-action="engine" data-engine="'+index+'">'+A.esc(item.model_name||'标准版')+'</button>'}).join('')+'</div></div>':''
    var adjust=adjustHtml(lockedNow)
    var reason=reasonFor(voice.voice_type,selected.voice)
    var reasonBlock=reason?'<div class="detail-reason">推荐理由：'+A.esc(reason)+'</div>':''
    var fav=C.hasFavorite?'<button class="detail-fav'+(favoriteState==='on'?' on':'')+'" type="button" data-action="favorite" aria-label="'+(favoriteState==='on'?'取消收藏':'收藏')+'" aria-pressed="'+(favoriteState==='on')+'"><svg class="fav-ico" viewBox="0 0 20 20" aria-hidden="true"><path d="M10 2.6l2.2 4.5 5 .7-3.6 3.5.9 5-4.5-2.4-4.5 2.4.9-5L2.8 7.8l5-.7z" fill="'+(favoriteState==='on'?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/></svg></button>':''
    // 锁定后底部只留一个置灰的「当前口播：X」按钮
    var foot=done?'':'<div class="detail-foot"><div class="detail-actions">'+fav+'<button class="detail-preview'+(state!=='idle'?' is-'+state:'')+'" type="button" data-action="preview"'+(lockedNow||state==='loading'||!canPreview(engine)?' disabled':'')+(canPreview(engine)?'':' hidden')+'>'+renderPreviewButton(engine,key)+(state==='loading'?'加载中':state==='playing'?'试听中':'试听')+'</button><button class="detail-confirm" type="button" data-action="confirm"'+(lockedNow||using?' disabled':'')+'>'+(saving?'保存中…':'确认')+'</button></div></div>'
    detail.innerHTML='<div class="detail-head-wrap"><div class="detail-head">'+avatar(voice,'detail-avatar',144,true)+'<div class="detail-info"><div class="detail-name">'+A.esc(voice.name||'未知音色')+'</div>'+(voice.tags&&voice.tags.length?'<div class="tags">'+voice.tags.map(function(tag){return '<span class="tag">'+A.esc(tag)+'</span>'}).join('')+'</div>':'')+'<div class="detail-sub">'+A.esc(subline(voice))+'</div></div></div></div><div class="detail-scroll">'+reasonBlock+menu+'<div class="detail-divider"></div>'+adjust+'</div>'+foot
    ensureFavorite()
  }
  function ensureFavorite(){
    if(!C.hasFavorite||done)return
    var value=current();if(!value)return
    var key=value.voice.voice_type+':'+value.engine.voice_id
    if(favoriteKey===key)return
    favoriteKey=key
    var cached=favoriteCache[key]
    if(cached!==undefined){favoriteState=cached?'on':'off';renderDetail();return}
    favoriteState='idle'
    A.callTool('voice_picker_favorite',{voice_id:value.engine.voice_id,voice_type:value.voice.voice_type}).then(function(result){
      var on=Boolean(result&&result.favorite)
      favoriteCache[key]=on
      if(favoriteKey===key){favoriteState=on?'on':'off';renderDetail()}
    }).catch(function(){if(favoriteKey===key)favoriteState='off'})
  }
  function toggleFavorite(){
    if(!C.hasFavorite||!selected||isLocked()||saving)return
    var value=current();if(!value)return
    var next=favoriteState!=='on'
    var key=value.voice.voice_type+':'+value.engine.voice_id
    favoriteKey=key;favoriteState=next?'on':'off';favoriteCache[key]=next
    renderDetail()
    A.callTool('voice_picker_favorite',{voice_id:value.engine.voice_id,voice_type:value.voice.voice_type,favorite:next}).then(function(result){
      if(result&&typeof result.favorite==='boolean'){
        favoriteCache[key]=result.favorite
        if(favoriteKey===key){favoriteState=result.favorite?'on':'off';renderDetail()}
      }
    }).catch(function(){
      favoriteCache[key]=!next
      if(favoriteKey===key){favoriteState=next?'off':'on';renderDetail()}
      setError('收藏失败，请重试')
    })
  }
  function renderFull(){
    cardEl.hidden=true;fullEl.hidden=false;statusEl.hidden=true;document.documentElement.classList.add('mode-full')
    selectCurrent(tab)
    renderTabs();renderFilters();renderGrid();renderDetail()
    if(!picked&&selected)scrollSelected()
  }
  /** 自动选中当前音色后把它滚到可见区域（不改变列表顺序）。 */
  function scrollSelected(){
    if(!grid||!grid.querySelector)return
    var card=grid.querySelector('.voice-card.sel')
    if(card&&card.scrollIntoView)card.scrollIntoView({block:'nearest'})
  }
  function render(){
    if(isFull())renderFull();else renderInline()
  }
  function selectInitial(type){
    // 当前音色留在原始位置，用“使用中”标记即可；不置顶、不预选
    if(picked)return
    if(initial.selected_voice_type!==undefined&&Number(initial.selected_voice_type||0)===type)tab=type
  }
  function load(type){
    if(loaded[type]){render();return}
    if(loading[type])return
    loading[type]=true
    if(mode==='full')render()
    A.callTool('voice_picker_list',{voice_type:type}).then(function(result){
      loading[type]=false;failed[type]=false
      voices[type]=result.voices||[]
      if(type===0)categories=collectCategories(voices[0])
      loaded[type]=true;listKey=''
      selectInitial(type)
      if(type===0)applyInitialFilter()
      render()
    }).catch(function(err){
      loading[type]=false;failed[type]=true
      setError('加载失败：'+(err&&err.message||'请稍后重试'))
      if(!current()&&mode!=='full')recommend.innerHTML='<div class="empty">音色加载失败</div>'
      render()
    })
  }
  function pick(type,index,engineIndex){
    if(!canBrowse())return
    picked=true
    selected={type:type,voice:index,engine:engineIndex||0}
    tab=type;modelOpen=false
    stopPreview()
    render()
  }
  function stopPreview(){
    previewToken++
    if(audio){audio.pause();audio.removeAttribute('src')}
    previewKey='';previewState='idle'
  }
  function playUrl(url,token,key,rate){
    previewKey=key
    if(audio){audio.volume=volume;audio.playbackRate=rate||1}
    audio.src=trimHttp(url)
    return audio.play().then(function(){
      if(token!==previewToken)return
      previewState='playing';render()
    }).catch(function(){
      if(token!==previewToken)return
      previewState='idle';render();setError('播放失败，请再点一次试听')
    })
  }
  function preview(type,index,engineIndex){
    if(!canBrowse()||saving)return
    var voice=voiceAt(type,index);if(!voice)return
    var engine=voice.engines[engineIndex||0];if(!engine||!canPreview(engine))return
    var key=type+':'+engine.voice_id+(S?':'+speed:'')
    if(previewKey===key&&previewState==='playing'){stopPreview();render();return}
    if(previewKey===key&&previewState==='loading')return
    setError('')
    var token=++previewToken
    previewKey=key;previewState='loading'
    // 没有服务端试听时，现成样音按语速用浏览器变速近似；有服务端试听时由服务端按语速合成
    var ready=null,rate=1
    if(!C.hasPreview&&engine.preview_url){ready=engine.preview_url;rate=S?speed:1}
    else if(speed===1&&engine.preview_url)ready=engine.preview_url
    else ready=previewUrls[key]
    render()
    if(ready)return playUrl(ready,token,key,rate)
    var args={voice_id:engine.voice_id,voice_type:voice.voice_type}
    if(S)args.speed=speed
    A.callTool('voice_picker_preview',args).then(function(result){
      if(!result||!result.url)throw new Error('试听音频暂不可用')
      previewUrls[key]=result.url
      if(token!==previewToken)return
      return playUrl(result.url,token,key,rate)
    }).catch(function(err){
      if(token!==previewToken)return
      previewState='idle';render();setError(err&&err.message||'试听失败')
    })
  }
  function notifySummary(name,summary){
    var manual='请在对话中发送“继续”，让 AI 接着做'
    if(!summary){setStatus({kind:'ok',mark:'✓',label:'已保存',value:name,note:manual});showToast('已保存，请发送“继续”');return}
    if(!hostCanMessage){setStatus({kind:'ok',mark:'✓',label:'已保存',value:name,note:'当前环境不支持自动通知，'+manual});showToast('已保存，请发送“继续”');return}
    setStatus({label:'已保存',value:name,note:'正在通知 AI…'})
    A.request('ui/message',{role:'user',content:[{type:'text',text:summary}]},15000).then(function(){
      setStatus({kind:'ok',mark:'✓',label:'已保存',value:name,note:'已通知 AI 继续'});showToast('已保存')
    }).catch(function(err){
      setStatus({kind:'warn',mark:'⚠',label:'已保存',value:name,note:'没能通知 AI（'+(err&&err.message||'宿主未响应')+'），'+manual});showToast('已保存，通知 AI 失败，请发送“继续”')
    })
  }
  function confirmVoice(){
    var value=current()
    if(!value||!requestId||isLocked()||saving)return
    setError('');setStatus(null);saving=true;render()
    var args={request_id:requestId,voice_id:value.engine.voice_id,voice_type:value.voice.voice_type}
    if(S)args.speed=speed
    if(V)args.volume=volume
    A.callTool('voice_picker_confirm',args).then(function(result){
      done=true;confirmedHere=true;saving=false
      projectRef={voice_id:value.engine.voice_id,voice_type:value.voice.voice_type,...(S?{speed:speed}:{}),...(V?{volume:volume}:{})}
      stopPreview();render()
      var name=value.voice.name+(value.engine.model_name?' · '+value.engine.model_name:'')+speedSuffix(S?speed:undefined)+volumeSuffix(V?volume:undefined)
      notifySummary(name,result&&result.summary)
      if(isFull())setTimeout(function(){A.request('ui/request-display-mode',{mode:'inline'},5000).catch(function(){})},900)
    }).catch(function(err){
      saving=false
      var message=err&&err.message||''
      // 卡片在点确认前已经失效/被新卡替换：静默锁定，不再抛红字
      if(message.indexOf('已失效')>=0){showToast('这张口播卡已失效，请让 agent 重新发起');lock({state:'expired'});return}
      if(message.indexOf('最新的卡片')>=0){showToast('口播已在新的卡片里确认');lock({state:'replaced'});return}
      render();setError(message||'确认失败');checkStatus(true)
    })
  }
  function voiceLabel(ref){return (ref.name||('音色 '+ref.voice_id))+(ref.model_name?' · '+ref.model_name:'')+speedSuffix(ref.speed)+volumeSuffix(ref.volume)}
  function showVoice(ref,force){
    if(force)picked=false
    if(picked)return
    initial.selected_voice_id=ref.voice_id;initial.selected_voice_type=ref.voice_type
    var type=Number(ref.voice_type)===1?1:0
    tab=type;listKey=''
    if(loaded[type]){selectInitial(type);render()}else load(type)
  }
  function lock(st){
    locked=st.state;done=true;saving=false;stopPreview()
    var cur=st.current,label=cur?voiceLabel(cur):''
    if(cur){selected=null;showVoice(cur,true)}
    if(st.state==='confirmed')setStatus(label?{kind:'ok',mark:'✓',label:'当前口播',value:label}:{kind:'ok',mark:'✓',label:'已确认'})
    else if(st.state==='replaced')setStatus(label?{mark:'→',label:'已更换为',value:label}:{mark:'→',label:'已打开新的口播卡',note:'请在最新的卡片里选择'})
    else setStatus(label?{label:'当前口播',value:label,note:'这张卡片已失效',hideInline:true}:{label:'这张卡片已失效',note:'需要更换请让 AI 重新打开口播卡',hideInline:true})
    render()
  }
  function applyStatus(st){
    if(!st||!st.state)return
    if(st.current)projectRef={voice_id:st.current.voice_id,voice_type:st.current.voice_type,...(st.current.speed!==undefined?{speed:st.current.speed}:{}),...(st.current.volume!==undefined?{volume:st.current.volume}:{})}
    if(st.state==='active'){if(st.current&&!done){applyAdjust(st.current);selectCurrent(tab,true);showVoice(st.current,false)};return}
    if(confirmedHere&&st.state==='confirmed')return
    lock(st)
  }
  function checkStatus(force){
    if(!requestId||!connected||statusBusy||done)return
    var now=Date.now();if(!force&&now-statusAt<3000)return
    statusAt=now;statusBusy=true
    A.callTool('voice_picker_status',{request_id:requestId}).then(function(st){statusBusy=false;applyStatus(st)}).catch(function(){statusBusy=false})
  }
  function switchTab(type){if(tab===type)return;tab=type;modelOpen=false;stopPreview();load(type)}
  function openFull(){
    if(availableModes&&availableModes.indexOf('fullscreen')<0){setError('当前环境不支持打开完整音色列表');return}
    setError('')
    A.request('ui/request-display-mode',{mode:'fullscreen'},15000).then(function(result){
      if(!result||result.mode!=='fullscreen')setError('当前环境不支持打开完整音色列表')
    }).catch(function(err){setError('打开音色列表失败：'+(err&&err.message||'宿主未响应'))})
  }
  function onRecClick(event){
    var row=event.target&&event.target.closest?event.target.closest('[data-type][data-voice]'):null
    if(!row)return
    var type=Number(row.getAttribute('data-type')),index=Number(row.getAttribute('data-voice'))
    var button=event.target.closest('[data-action]')
    var action=button&&button.getAttribute('data-action')
    if(action==='preview'){preview(type,index,engineIndexFor(type,index));return}
    if(action==='confirm'){pick(type,index,engineIndexFor(type,index));confirmVoice();return}
    pick(type,index,engineIndexFor(type,index))
  }
  /** 宽度不够时从最后一个开始隐藏 tag，避免压到右侧按钮。 */
  function fitTags(){
    if(cardEl&&cardEl.hidden)return
    if(!recommend||typeof recommend.querySelectorAll!=='function')return
    var rows=recommend.querySelectorAll('.rec-row')
    for(var r=0;r<rows.length;r++){
      var copy=rows[r].querySelector('.rec-copy')
      if(!copy)continue
      var tags=copy.querySelector('.rec-tags')
      if(!tags)continue
      tags.hidden=false
      var chips=tags.querySelectorAll('.rec-tag'),limit=copy.clientWidth,widths=[],total=0,i
      if(!limit)continue
      for(i=0;i<chips.length;i++){chips[i].hidden=false;widths[i]=chips[i].offsetWidth;total+=widths[i]+4}
      for(i=chips.length-1;i>=0&&total>limit;i--){chips[i].hidden=true;total-=widths[i]+4}
      var any=false
      for(i=0;i<chips.length;i++)if(!chips[i].hidden)any=true
      tags.hidden=!any
    }
  }
  recommend.addEventListener('click',onRecClick)
  moreBtn.addEventListener('click',openFull)
  grid.addEventListener('click',function(event){
    if(!canBrowse())return
    var card=event.target&&event.target.closest?event.target.closest('[data-voice]'):null;if(!card)return
    var index=Number(card.getAttribute('data-voice'))
    pick(tab,index,engineIndexFor(tab,index))
  })
  filters.addEventListener('click',function(event){
    if(!canBrowse())return
    var chip=event.target&&event.target.closest?event.target.closest('[data-cat]'):null;if(!chip)return
    var name=chip.getAttribute('data-cat');filterTouched=true
    // 分类是单选：再点同一个回到「全部」，点其他分类直接替换
    if(!name)filter=[]
    else filter=(filter.length===1&&filter[0]===name)?[]:[name]
    render()
  })
  detail.addEventListener('click',function(event){
    var button=event.target&&event.target.closest?event.target.closest('[data-action]'):null;if(!button)return
    var action=button.getAttribute('data-action')
    if(action==='model'){if(!canBrowse())return;modelOpen=!modelOpen;renderDetail();return}
    if(action==='engine'){if(!canBrowse()||!selected)return;selected.engine=Number(button.getAttribute('data-engine'));modelOpen=false;stopPreview();render();return}
    if(action==='favorite'){toggleFavorite();return}
    if(action==='preview'){var value=current();if(value)preview(value.voice.voice_type,selected.voice,selected.engine);return}
    if(action==='confirm'){confirmVoice();return}
  })
  function bindAdjust(root,rerender){
    if(!root||!root.addEventListener)return
    root.addEventListener('input',function(event){
      if(!canBrowse()||saving)return
      var input=event.target&&event.target.closest?event.target.closest('[data-adjust]'):null;if(!input)return
      var kind=input.getAttribute('data-adjust')
      if(kind==='speed'){speedPicked=true;setSpeed(input.value)}
      else if(kind==='volume'){volumePicked=true;setVolume(input.value)}
      if(!isFull())updateInlineButtons()
    })
    root.addEventListener('change',function(event){
      var input=event.target&&event.target.closest?event.target.closest('[data-adjust]'):null
      if(input)rerender()
    })
    root.addEventListener('dblclick',function(event){
      if(!canBrowse()||saving)return
      var value=event.target&&event.target.closest?event.target.closest('[data-adjust-value]'):null;if(!value)return
      var kind=value.getAttribute('data-adjust-value')
      if(kind==='speed'){speedPicked=true;setSpeed(1)}
      else if(kind==='volume'){volumePicked=true;setVolume(1)}
      rerender()
    })
  }
  bindAdjust(detail,function(){if(isFull())renderDetail()})
  bindAdjust(miniAdjust,function(){if(!isFull())renderInline()})
  if(confirmVoiceBtn)confirmVoiceBtn.addEventListener('click',function(){confirmVoice()})
  if(confirmSettingsBtn)confirmSettingsBtn.addEventListener('click',function(){confirmVoice()})
  if(previewSettingsBtn)previewSettingsBtn.addEventListener('click',function(){
    var value=current();if(value)preview(value.voice.voice_type,selected.voice,selected.engine)
  })
  if(miniTabVoice)miniTabVoice.addEventListener('click',function(){miniTab='voice';renderInline()})
  if(miniTabSettings)miniTabSettings.addEventListener('click',function(){miniTab='settings';renderInline()})
  q('tab0').addEventListener('click',function(){switchTab(0)})
  q('tab1').addEventListener('click',function(){switchTab(1)})
  audio.addEventListener('ended',function(){previewState='idle';render()})
  if(cardEl&&cardEl.addEventListener){
    cardEl.addEventListener('pointerenter',function(){checkStatus(false)})
    // hover 时试听按钮才占位，宽度变化后重新分配标签
    cardEl.addEventListener('mouseover',function(){fitTags()})
    cardEl.addEventListener('mouseout',function(){fitTags()})
  }
  if(fullEl&&fullEl.addEventListener)fullEl.addEventListener('pointerenter',function(){checkStatus(false)})
  if(window.addEventListener)window.addEventListener('focus',function(){checkStatus(false)})
  if(document.addEventListener)document.addEventListener('visibilitychange',function(){if(!document.hidden)checkStatus(false)})
  bindImages(cardEl);bindImages(fullEl)
  if(typeof ResizeObserver!=='undefined'){new ResizeObserver(fitTags).observe(recommend)}
  function applyHostContext(ctx){
    if(!ctx)return
    if(ctx.availableDisplayModes)availableModes=ctx.availableDisplayModes
    if(ctx.interactionMode)readonly=ctx.interactionMode==='readonly'
    if(ctx.displayMode){
      mode=ctx.displayMode
      if(mode==='fullscreen'&&!loaded[tab])load(tab)
    }
    render()
  }
  A.boot('voice-picker',{
    'ui/notifications/tool-input':function(params){
      initial=params.arguments||{}
      if(!picked)tab=initialType()
      if(initial.selected_voice_id!==undefined){
        projectRef={voice_id:initial.selected_voice_id,voice_type:Number(initial.selected_voice_type||0),...(initial.selected_speed!==undefined?{speed:initial.selected_speed}:{}),...(initial.selected_volume!==undefined?{volume:initial.selected_volume}:{})}
        // 项目当前音色比默认选中的第一个更优先
        if(!picked)selected=null
      }
      if(S&&initial.selected_speed!==undefined&&!speedPicked)speed=clampSpeed(initial.selected_speed)
      if(V&&initial.selected_volume!==undefined&&!volumePicked)volume=clampVolume(initial.selected_volume)
      if(connected){if(loaded[tab]){selectInitial(tab);if(loaded[0])applyInitialFilter();render()}else load(tab)}
    },
    'ui/notifications/tool-result':function(params){
      var data=params.structuredContent||{}
      if(data.request_id)requestId=String(data.request_id)
      // 服务端随结果带回项目当前音色：一打开就按当前音色/语速/音量选中，不等 status 回包
      if(data.current&&data.current.voice_id!==undefined){
        projectRef={voice_id:data.current.voice_id,voice_type:data.current.voice_type,...(data.current.speed!==undefined?{speed:data.current.speed}:{}),...(data.current.volume!==undefined?{volume:data.current.volume}:{})}
        if(!picked)selected=null
        if(S&&data.current.speed!==undefined&&!speedPicked&&initial.selected_speed===undefined)speed=clampSpeed(data.current.speed)
        if(V&&data.current.volume!==undefined&&!volumePicked&&initial.selected_volume===undefined)volume=clampVolume(data.current.volume)
      }
      render();checkStatus(true)
    },
    'ui/notifications/tool-cancelled':function(){done=true;render()},
    'ui/notifications/host-context-changed':function(ctx){applyHostContext(ctx)},
    'ui/initialized':function(result){
      var caps=result&&result.hostCapabilities
      if(caps&&typeof caps==='object'&&!caps.message)hostCanMessage=false
      connected=true
      applyHostContext(result&&result.hostContext)
      load(0);load(1)
      checkStatus(true)
    },
    'ui/boot-error':function(err){setError('卡片连接失败：'+(err&&err.message||'请刷新后重试'))}
  })
})()</script></body></html>`
}
