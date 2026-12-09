/* 选图卡页面脚本（MCP Apps，JSON-RPC over postMessage）。数据来自 hd_pick_card 的 structuredContent；
 * 卡片挂载时不调工具，用户指向 / 聚焦卡片时才查一次状态，过期或已提交的卡片锁住。
 * 本文件以文本内联进 src/lib/pick-card.ts 的 CARD_HTML（不要写关闭 script 的标签和 HTML 注释开头）。 */
(function () {
  var seq = 0
  var pending = new Map()
  var DATA = null
  var chosen = {}
  // 画幅和配图一起确认：缺省是出卡片时 plan 里的画幅
  var canvas = 'landscape'
  var CANVAS_NAME = { landscape: '横屏', portrait: '竖屏' }
  var notes = {}
  // 「都不行」：这一行不选任何图，只交一句重搜要求
  var none = {}
  var locked = true
  var settled = false
  var lastSync = 0
  var MODES = []
  var MODE = 'inline'
  // 平台在编辑页可能不允许卡片全屏（回 inline）：这时在卡片内展开，记一下是本地展开的
  var localFull = false
  var $ = function (id) { return document.getElementById(id) }
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c] }) }
  var send = function (msg) { window.parent.postMessage(Object.assign({ jsonrpc: '2.0' }, msg), '*') }
  var request = function (method, params) {
    return new Promise(function (resolve, reject) {
      var id = ++seq
      pending.set(id, { resolve: resolve, reject: reject })
      send({ id: id, method: method, params: params })
    })
  }
  var callTool = function (name, args) {
    return request('tools/call', { name: name, arguments: args }).then(function (r) {
      if (r && r.isError) throw new Error((r.content || []).map(function (c) { return c.text || '' }).join(''))
      return (r && r.structuredContent) || {}
    })
  }
  var MODE_NAME = { alpha: '透明图', flat: '已抠图', none: '卡片' }
  var capOf = function (c) {
    if (c.error) return '加载失败'
    if (!c.mode) return '未分析'
    if (c.untested && c.mode === 'flat') return '可抠(未试)'
    return MODE_NAME[c.mode] + (c.why ? '·' + c.why : '')
  }
  var setHint = function (text, error) { $('hint').textContent = text; $('hint').className = error ? 'hint error' : 'hint' }
  var changedItems = function () {
    return DATA.items.filter(function (it) { return !it.text_card && !none[it.id] && chosen[it.id] !== it.pick })
  }
  var noteItems = function () {
    return DATA.items.filter(function (it) { return none[it.id] })
  }
  var hasPick = function (it) {
    return it.cands.some(function (c) { return c.i === chosen[it.id] && !c.error })
  }
  var missingPicks = function () {
    return DATA.items.filter(function (it) { return !it.text_card && !none[it.id] && !hasPick(it) })
  }
  var emptyNotes = function () {
    return noteItems().filter(function (it) { return !(notes[it.id] || '').trim() })
  }
  var readyHint = function () {
    if (missingPicks().length) return '原选配图加载失败，请另选一张或点「都不行」'
    var ch = changedItems().length, nt = noteItems().length
    var miss = emptyNotes().length
    if (!ch && !nt) return '没问题就直接确认'
    return (ch ? '换了 ' + ch + ' 个物品' : '') + (ch && nt ? '，' : '') + (nt ? nt + ' 个物品要重搜' : '') + (miss ? '（还有 ' + miss + ' 个没写想要什么图）' : '')
  }
  var paintCanvas = function () {
    Array.prototype.forEach.call(document.querySelectorAll('.canvas .seg'), function (el) {
      var on = el.dataset.canvas === canvas
      el.classList.toggle('on', on)
      el.setAttribute('aria-checked', on ? 'true' : 'false')
      el.disabled = locked
    })
  }
  Array.prototype.forEach.call(document.querySelectorAll('.canvas .seg'), function (el) {
    el.onclick = function () {
      if (locked || !DATA) return
      canvas = el.dataset.canvas
      paintCanvas()
    }
  })
  var setLocked = function (v, hint, error) {
    locked = v
    paintCanvas()
    $('go').disabled = v || !DATA
    $('card').classList.toggle('locked', v)
    Array.prototype.forEach.call(document.querySelectorAll('.note input, .nobtn'), function (el) { el.disabled = v })
    if (hint !== undefined) setHint(hint, error)
  }
  var paintRow = function (it) {
    var row = document.querySelector('.row[data-item="' + it.id + '"]')
    if (!row) return
    var off = !!none[it.id]
    row.classList.toggle('none', off)
    row.classList.toggle('changed', off || chosen[it.id] !== it.pick)
    Array.prototype.forEach.call(row.querySelectorAll('.cand'), function (b) { b.classList.toggle('sel', !off && !b.disabled && Number(b.dataset.i) === chosen[it.id]) })
    var nb = row.querySelector('.nobtn')
    if (nb) { nb.classList.toggle('on', off); nb.textContent = off ? '取消都不行' : '都不行' }
    var box = row.querySelector('.note')
    if (box) box.classList.toggle('open', off)
    var st = row.querySelector('.state')
    if (st) {
      var moved = chosen[it.id] !== it.pick
      st.textContent = off ? '都不行，要重搜' : !hasPick(it) ? '需要重新选图' : moved ? '改选 #' + it.pick + ' → #' + chosen[it.id] : '选用 #' + chosen[it.id]
      st.className = off ? 'state none' : moved ? 'state on' : 'state'
    }
  }
  var render = function () {
    $('title').textContent = DATA.title || ''
    var n = DATA.items.filter(function (it) { return !it.text_card }).length
    $('sub').textContent = DATA.items.length + ' 个物品' + (n < DATA.items.length ? ' · ' + (DATA.items.length - n) + ' 个文字卡片' : '')
    $('rows').innerHTML = DATA.items.map(function (it) {
      var tier = '<span class="tier" style="background:' + esc(it.color) + ';color:' + esc(it.text) + '">' + esc(it.tier) + '</span>'
      if (it.text_card) {
        return '<div class="row" data-item="' + esc(it.id) + '"><div class="meta"><div class="name">' + esc(it.name) + '</div>' + tier + '</div>' +
          '<div class="grid"><span class="textcard">没有可用的图，出片时用文字卡片（档位色底 + 物品名）。要换图请在对话里把图发给助手。</span></div></div>'
      }
      var cands = it.cands.map(function (c) {
        var chk = c.mode === 'alpha' || c.mode === 'flat'
        return '<button class="cand' + (c.error ? ' bad' : '') + '" data-item="' + esc(it.id) + '" data-i="' + c.i + '"' + (c.error ? ' disabled' : '') +
          ' title="' + esc('#' + c.i + ' ' + capOf(c) + (c.title ? '\n' + c.title : '')) + '">' +
          '<div class="pic' + (chk ? ' chk' : '') + '"><img loading="lazy" referrerpolicy="no-referrer" src="' + esc(c.src) + '" alt=""></div>' +
          '<span class="no">#' + c.i + '</span>' + (c.error ? '' : '<span class="zoom" role="button" aria-label="看大图" data-item="' + esc(it.id) + '" data-i="' + c.i + '">🔍</span>') +
          '<div class="cap">' + esc(capOf(c)) + '</div></button>'
      }).join('')
      return '<div class="row" data-item="' + esc(it.id) + '"><div class="meta"><div class="name">' + esc(it.name) + '</div>' + tier +
        '<div class="state"></div><button class="mini nobtn" data-item="' + esc(it.id) + '">都不行</button></div>' +
        '<div class="grid">' + cands + '<div class="note" data-item="' + esc(it.id) + '"><input maxlength="120" data-item="' + esc(it.id) + '" placeholder="想要什么样的图？比如：要带剧名的竖版海报"></div></div></div>'
    }).join('') || '<div class="empty">没有物品</div>'
    Array.prototype.forEach.call(document.querySelectorAll('.cand img'), function (img) {
      var fail = function () {
        var b = img.closest('.cand')
        if (!b) return
        var it = DATA.items.find(function (row) { return row.id === b.dataset.item })
        var c = it && it.cands.find(function (entry) { return entry.i === Number(b.dataset.i) })
        if (!c) return
        c.error = true
        b.disabled = true
        b.classList.add('bad')
        img.parentNode.textContent = '图片加载不出来'
        paintRow(it)
        if (!locked) setHint(readyHint())
      }
      img.onerror = fail
      if (img.complete && !img.naturalWidth) fail()
    })
    DATA.items.forEach(paintRow)
  }
  $('rows').addEventListener('click', function (e) {
    if (!DATA) return
    // 看大图是只读操作：确认后（卡片锁定）也能看；换选、「都不行」只在没锁定时可用
    var z = e.target.closest('.zoom')
    if (z) { e.stopPropagation(); openLb(z.dataset.item, Number(z.dataset.i)); return }
    if (locked) return
    var nb = e.target.closest('.nobtn')
    if (nb) {
      var id = nb.dataset.item
      none[id] = !none[id]
      var it0 = DATA.items.find(function (x) { return x.id === id })
      if (it0) paintRow(it0)
      if (none[id]) { var inp = document.querySelector('.note[data-item="' + id + '"] input'); if (inp) inp.focus() }
      setHint(readyHint())
      return
    }
    var b = e.target.closest('.cand')
    if (!b || b.disabled) return
    choose(b.dataset.item, Number(b.dataset.i))
  })
  // 选一张图：这一行退出「都不行」，写过的要求一起清掉
  var choose = function (id, i) {
    var item = DATA.items.find(function (row) { return row.id === id })
    if (!item || !item.cands.some(function (c) { return c.i === i && !c.error })) return
    chosen[id] = i
    if (none[id]) {
      none[id] = false
      notes[id] = ''
      var inp = document.querySelector('.note[data-item="' + id + '"] input')
      if (inp) inp.value = ''
    }
    var it = DATA.items.find(function (x) { return x.id === id })
    if (it) paintRow(it)
    setHint(readyHint())
  }
  $('rows').addEventListener('input', function (e) {
    var t = e.target
    if (!t.dataset || !t.dataset.item) return
    notes[t.dataset.item] = t.value
    var it = DATA.items.find(function (x) { return x.id === t.dataset.item })
    if (it) paintRow(it)
    setHint(readyHint())
  })
  // 退出全屏：先本地收起（平台不认也一定收起来），再请求平台切回内联
  var exitFull = function () {
    localFull = false
    if (MODE !== 'fullscreen') return
    MODE = 'inline'
    showFull()
    request('ui/request-display-mode', { mode: 'inline' }).then(function (r) {
      if (r && r.mode) { MODE = r.mode; showFull() }
    }).catch(function () {})
  }
  var DECIDED = { confirmed: '已确认配图', revise: '已提交，等助手重搜' }
  var syncState = function () {
    return callTool('hd_card_state', { card_id: DATA.card_id }).then(function (st) {
      settled = !st.current || !!st.decision || !!st.stale
      // 只锁定、不强制收起：鼠标移到卡片上会触发这里，自动收起会让人刚点开就被关掉。
      // 收起由用户点「退出全屏」或 Esc，提交成功时另外自动收起。
      // 卡片重新挂载（刷新、切到编辑页）时数据还是出卡片那一刻的：按这张卡提交时的选择重画。
      // 每张卡显示自己当时确认的内容；旧卡和新卡不一样是正常的（之后又改过）
      if (st.picks) DATA.items.forEach(function (it) {
        if (st.picks[it.id] === undefined) return
        it.pick = st.picks[it.id]
        chosen[it.id] = st.picks[it.id]
        none[it.id] = false
      })
      if (st.canvas) canvas = st.canvas === 'portrait' ? 'portrait' : 'landscape'
      if (st.picks || st.canvas) DATA.items.forEach(paintRow)
      if (!st.current) return setLocked(true, st.decision ? DECIDED[st.decision] + '（之后又出了新的选图卡，以最新那张为准）' : '已有更新的选图卡，请在最新那张上操作')
      if (st.decision) return setLocked(true, DECIDED[st.decision])
      if (st.stale) return setLocked(true, '配图在对话里改过了，请让助手重新出选图卡', true)
      if (locked) setLocked(false, readyHint())
    })
  }
  var refresh = function () {
    if (!DATA || settled || Date.now() - lastSync < 2000) return
    lastSync = Date.now()
    syncState().catch(function () {})
  }
  $('card').addEventListener('pointerenter', refresh)
  document.addEventListener('focusin', refresh)
  $('go').onclick = function () {
    if (locked || !DATA) return
    if (missingPicks().length) return setHint(readyHint(), true)
    var miss = emptyNotes()
    if (miss.length) {
      setHint('「' + miss.map(function (it) { return it.name }).join('、') + '」点了都不行，写一句想要什么图再提交', true)
      var inp = document.querySelector('.note[data-item="' + miss[0].id + '"] input')
      if (inp) inp.focus()
      return
    }
    // 都不行的物品不报选了哪张，选用保持不变，等重搜
    var picks = DATA.items.filter(function (it) { return !it.text_card && !none[it.id] }).map(function (it) { return { item: it.id, index: chosen[it.id] } })
    var ns = noteItems().map(function (it) { return { item: it.id, text: notes[it.id].trim() } })
    setLocked(true, '提交中…')
    callTool('hd_card_apply', { card_id: DATA.card_id, sha: DATA.sha, picks: picks, notes: ns, canvas: canvas }).then(function (r) {
      settled = true
      var name = function (id) { var it = DATA.items.find(function (x) { return x.id === id }); return it ? it.name : id }
      var changes = r.changes || []
      var lines = []
      if (changes.length) lines.push('换了 ' + changes.length + ' 张：' + changes.map(function (c) { return c.name + ' #' + c.from + '→#' + c.to }).join('、'))
      var text
      var size = CANVAS_NAME[canvas] + (r.canvas ? '（刚换的）' : '')
      if (ns.length) {
        lines.push('这些物品都不满意，请按我的要求改搜图词，只重搜这几个物品，再出一次选图卡：')
        ns.forEach(function (n) { lines.push('· ' + name(n.item) + '：' + n.text) })
        text = '配图卡已提交，画幅' + size + '。' + lines.join('\n')
      } else {
        text = '配图已确认' + (changes.length ? '，' + lines[0] : '，没有改动') + '，画幅' + size + '。请先自查画面，再出片。'
      }
      setHint(DECIDED[ns.length ? 'revise' : 'confirmed'])
      DATA.items.forEach(function (it) { if (!it.text_card && !none[it.id]) it.pick = chosen[it.id] })
      DATA.items.forEach(paintRow)
      exitFull()
      request('ui/message', { role: 'user', content: [{ type: 'text', text: text }] }).catch(function () {
        setHint(DECIDED[ns.length ? 'revise' : 'confirmed'] + '（消息没发出去，请在对话里告诉助手「配图已确认」）', true)
      })
    }).catch(function (e) {
      setHint(e.message || '提交失败', true)
      syncState().catch(function () { setLocked(false) })
    })
  }
  // 看大图：卡片里的浮层，原图地址；← → 切同一物品的候选，「选这张」等于点图
  var LB = null
  var lbList = function (it) { return it.cands.filter(function (c) { return !c.error }) }
  var paintLb = function () {
    var it = DATA.items.find(function (x) { return x.id === LB.item })
    var list = lbList(it)
    var k = list.findIndex(function (c) { return c.i === LB.i })
    if (k < 0) k = 0
    var c = list[k]
    if (!c) { closeLb(); return }
    LB.i = c.i
    $('lb-title').textContent = it.name + ' · ' + it.tier + ' · #' + c.i + ' ' + capOf(c)
    $('lb-meta').textContent = (k + 1) + ' / ' + list.length + (c.title ? ' · ' + c.title : '')
    var stage = $('lb-stage')
    stage.className = 'lb-stage' + (c.mode === 'alpha' || c.mode === 'flat' ? ' chk' : '')
    stage.innerHTML = '<img referrerpolicy="no-referrer" alt="" src="' + esc(c.url || c.src) + '">'
    var img = stage.querySelector('img')
    img.onerror = function () { if (img.src !== c.src) img.src = c.src; else stage.innerHTML = '<span class="textcard">原图加载不出来</span>' }
    var cur = !none[it.id] && chosen[it.id] === c.i
    $('lb-pick').textContent = cur ? '当前选用' : '选这张'
    $('lb-pick').disabled = locked || cur
    $('lb-prev').disabled = $('lb-next').disabled = list.length < 2
  }
  // 内联时浮层盖住候选区（用户正在看的位置），至少 460px 高；候选区更矮时临时撑高卡片
  var placeLb = function () {
    var lb = $('lb'), card = $('card'), rows = $('rows')
    if (MODE === 'fullscreen') { lb.style.top = ''; lb.style.height = ''; card.style.minHeight = ''; return }
    var top = rows.offsetTop
    var h = Math.max(460, rows.clientHeight)
    lb.style.top = top + 'px'
    lb.style.height = h + 'px'
    card.style.minHeight = (top + h + 16) + 'px'
  }
  var openLb = function (item, i) {
    LB = { item: item, i: i }
    placeLb()
    $('lb').classList.add('open')
    paintLb()
    $('lb-close').focus()
  }
  var closeLb = function () { LB = null; $('lb').classList.remove('open'); $('card').style.minHeight = '' }
  var stepLb = function (d) {
    var it = DATA.items.find(function (x) { return x.id === LB.item })
    var list = lbList(it)
    var k = list.findIndex(function (c) { return c.i === LB.i })
    LB.i = list[(k + d + list.length) % list.length].i
    paintLb()
  }
  $('lb-close').onclick = closeLb
  $('lb-prev').onclick = function () { stepLb(-1) }
  $('lb-next').onclick = function () { stepLb(1) }
  $('lb-pick').onclick = function () { if (!locked && LB) { choose(LB.item, LB.i); paintLb() } }
  $('lb-full').onclick = function () { $('full').onclick() }
  $('lb').addEventListener('click', function (e) { if (e.target === $('lb') || e.target === $('lb-stage')) closeLb() })
  document.addEventListener('keydown', function (e) {
    if (!LB) { if (e.key === 'Escape' && MODE === 'fullscreen') exitFull(); return }
    if (e.key === 'Escape') closeLb()
    else if (e.key === 'ArrowLeft') stepLb(-1)
    else if (e.key === 'ArrowRight') stepLb(1)
  })
  var showFull = function () {
    var can = MODES.indexOf('fullscreen') >= 0
    $('full').style.display = can ? '' : 'none'
    $('full').textContent = MODE === 'fullscreen' ? '退出全屏' : '全屏'
    $('lb-full').style.display = can && MODE !== 'fullscreen' ? '' : 'none'
    if (LB) placeLb()
    $('card').classList.toggle('full', MODE === 'fullscreen')
  }
  $('full').onclick = function () {
    var target = MODE === 'fullscreen' ? 'inline' : 'fullscreen'
    localFull = target === 'fullscreen'
    MODE = target
    showFull()
    request('ui/request-display-mode', { mode: target }).then(function (r) {
      if (!r || !r.mode) return
      // 平台真的切到了全屏：之后进出全屏都听平台的（用户可能用平台自己的关闭按钮退出）
      if (r.mode === target) { MODE = target; localFull = false }
      else if (target === 'inline') { localFull = false; MODE = r.mode }
      // 请求全屏但平台回 inline：保持本地展开（localFull 仍为 true）
      showFull()
    }).catch(function () {})
  }
  new ResizeObserver(function () { send({ method: 'ui/notifications/size-changed', params: { height: document.documentElement.scrollHeight } }) }).observe(document.body)
  window.addEventListener('message', function (e) {
    if (e.source !== window.parent) return
    var m = e.data
    if (!m || m.jsonrpc !== '2.0') return
    if (m.id !== undefined && pending.has(m.id)) {
      var p = pending.get(m.id)
      pending.delete(m.id)
      if (m.error) p.reject(new Error(m.error.message)); else p.resolve(m.result)
    } else if (m.method === 'ui/notifications/tool-result') {
      var r = m.params || {}
      if (r.isError) {
        $('sub').textContent = '出卡片失败'
        return setHint(((r.content || [])[0] || {}).text || '出卡片失败', true)
      }
      var sc = r.structuredContent || {}
      if (!Array.isArray(sc.items)) return
      DATA = sc
      canvas = sc.canvas === 'portrait' ? 'portrait' : 'landscape'
      chosen = {}
      none = {}
      notes = {}
      DATA.items.forEach(function (it) { chosen[it.id] = it.pick })
      render()
      setLocked(false, readyHint())
    } else if (m.method === 'ui/notifications/tool-cancelled') {
      $('sub').textContent = '已取消'
    } else if (m.method === 'ui/notifications/host-context-changed') {
      var c = m.params || {}
      // 只有平台不肯全屏、卡片自己在本地展开时才保持展开；其余以平台报的模式为准，按钮文字跟着变
      if (c.displayMode) { MODE = localFull && c.displayMode !== 'fullscreen' ? 'fullscreen' : c.displayMode; if (c.displayMode === 'fullscreen') localFull = false; showFull() }
    }
  })
  request('ui/initialize', {
    protocolVersion: '2026-01-26',
    appInfo: { name: 'tier-list-pick-card', version: '1' },
    appCapabilities: { availableDisplayModes: ['inline', 'fullscreen'] },
  }).then(function (r) {
    var c = (r && r.hostContext) || {}
    MODE = c.displayMode || MODE
    MODES = c.availableDisplayModes || []
    showFull()
    send({ method: 'ui/notifications/initialized' })
  }).catch(function () {})
})()
