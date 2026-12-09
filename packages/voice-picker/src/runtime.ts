/** MCP Apps 页面内联运行时。不得依赖外链脚本。 */
export const MCP_APP_RUNTIME = String.raw`(function () {
  var seq = 0, pending = {}, handlers = {}
  function send(message) {
    var data = { jsonrpc: '2.0' }
    for (var key in message) data[key] = message[key]
    window.parent.postMessage(data, '*')
  }
  function request(method, params, timeout) {
    return new Promise(function (resolve, reject) {
      var id = ++seq, wait = timeout || 60000
      var timer = setTimeout(function () {
        if (!pending[id]) return
        delete pending[id]
        reject(new Error('宿主未在 ' + Math.round(wait / 1000) + ' 秒内响应 ' + method))
      }, wait)
      pending[id] = {
        resolve: function (value) { clearTimeout(timer); resolve(value) },
        reject: function (error) { clearTimeout(timer); reject(error) }
      }
      send({ id: id, method: method, params: params || {} })
    })
  }
  function callTool(name, args) {
    return request('tools/call', { name: name, arguments: args || {} }).then(function (result) {
      if (result && result.isError) {
        throw new Error((result.content || []).map(function (item) { return item.text || '' }).join('') || '工具调用失败')
      }
      return (result && result.structuredContent) || {}
    })
  }
  function message(text) {
    return request('ui/message', { role: 'user', content: [{ type: 'text', text: text }] })
  }
  function esc(value) {
    return String(value === null || value === undefined ? '' : value).replace(/[&<>"]/g, function (char) {
      return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[char]
    })
  }
  window.addEventListener('message', function (event) {
    if (event.source !== window.parent) return
    var data = event.data
    if (!data || data.jsonrpc !== '2.0') return
    if (data.id !== undefined && pending[data.id]) {
      var item = pending[data.id]
      delete pending[data.id]
      if (data.error) item.reject(new Error(data.error.message || '宿主调用失败'))
      else item.resolve(data.result)
      return
    }
    if (data.method && handlers[data.method]) handlers[data.method](data.params || {})
  })
  function fit() {
    var last = 0, frame = 0
    function measure() {
      var height = Math.ceil(document.body.getBoundingClientRect().height)
      if (Math.abs(height - last) > 1) {
        last = height
        send({ method: 'ui/notifications/size-changed', params: { height: height } })
      }
    }
    if (typeof ResizeObserver !== 'undefined') {
      new ResizeObserver(function () {
        cancelAnimationFrame(frame)
        frame = requestAnimationFrame(measure)
      }).observe(document.body)
    }
    measure()
  }
  function boot(name, nextHandlers) {
    handlers = nextHandlers || {}
    return request('ui/initialize', {
      protocolVersion: '2026-01-26',
      appInfo: { name: name, version: '2.5.3' },
      appCapabilities: {}
    }, 15000).then(function (result) {
      send({ method: 'ui/notifications/initialized' })
      fit()
      if (handlers['ui/initialized']) handlers['ui/initialized'](result || {})
      return result
    }).catch(function (error) {
      if (handlers['ui/boot-error']) handlers['ui/boot-error'](error)
      return null
    })
  }
  window.McpApp = { send: send, request: request, callTool: callTool, message: message, esc: esc, boot: boot }
})();`
