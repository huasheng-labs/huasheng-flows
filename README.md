[English](README.en.md) · **简体中文**

# @huasheng-labs/voice-picker

花生工作流的标准音色选择卡（MCP Apps）。不同工作流可以复用同一套交互，完成公共/克隆音色浏览、合成版本切换、真实 TTS 试听和确认回写。

## 安装

```bash
bun add --lockfile-only @huasheng-labs/voice-picker@github:huasheng-labs/huasheng-flows#voice-picker-v2.5.3
```

本包不发布到 npm，按 git 标签安装。把标签换成你要的版本（`voice-picker-v<版本>`），有哪些版本见 [CHANGELOG](CHANGELOG.md)。命令只更新 `package.json` 和 `bun.lock`，之后重启 `hs flow dev`。

需要同时安装 peer 依赖 `@modelcontextprotocol/server`（>= 1.0.0）和 `zod`（>= 4.0.0）。包以 TypeScript 源码发布（`main` 指向 `src/index.ts`），适合 Bun 或支持 TS 的打包器直接引用。

## 接入步骤

1. 安装本包和 peer 依赖。
2. 在 MCP server 里调用 `registerVoicePicker(server, options)`，传入音色列表、试听和确认回调。
3. 远程封面的来源写进 `resourceDomains`，否则宿主的 CSP 会拦截图片。
4. 在 agent 指令里约定什么时候调用 `show_voice_picker`（见下方示例）。

```ts
import { registerVoicePicker } from '@huasheng-labs/voice-picker'

registerVoicePicker(server, {
  listPublicVoices: () => listVoices(0),
  listClonedVoices: () => listVoices(1),
  previewVoice: async ({ engine, voice }) => {
    const result = await tts({
      text: '输入文案，即刻成片，让每个观点，都被看见',
      voice_id: engine.voice_id,
      voice_type: voice.voice_type
    })
    return result.audio_url
  },
  onConfirm: async ({ engine, voice }) => {
    await saveVoice({
      voice_id: engine.voice_id,
      voice_type: voice.voice_type
    })
    return `已确认口播：${voice.name}`
  },
  // 可选：返回项目里当前保存的音色，旧卡片据此显示“口播已更换为 X”
  getCurrentVoice: () => readSavedVoice(),
  resourceDomains: ['https://boss.hdslb.com', 'https://i0.hdslb.com'],
  resourceUri: `ui://${pluginId}/voice-picker.html`
})
```

`listVoices`、`tts`、`saveVoice`、`readSavedVoice` 是调用方自己的函数，本包不调用任何平台工具。

在 agent 指令中约定：

```md
配音前调用 `show_voice_picker`，等待用户在卡片里试听并确认。项目已有音色时传 `selected_voice_id` 和 `selected_voice_type`；按题材挑了音色就传 `recommended`（带一句理由）；用户说过偏好的题材或声音类型时传 `categories`。
```

## 参数

| 参数 | 必填 | 说明 |
|---|---|---|
| `listPublicVoices` | 是 | 返回公共音色列表（`Voice[]`） |
| `listClonedVoices` | 是 | 返回克隆音色列表（`Voice[]`） |
| `onConfirm` | 是 | 确认后写回项目，返回会发回对话的简短摘要 |
| `previewVoice` | 否 | 返回试听音频地址；不传则卡片不显示试听按钮 |
| `speed` | 否 | `{ min, max, step? }`，传了才显示语速滑杆 |
| `volume` | 否 | 默认 `true`；渲染链路不应用音量时传 `false` 隐藏音量滑杆 |
| `favorite` | 否 | `{ get(selection), set(selection, favorite) }`，传了才显示收藏按钮 |
| `getCurrentVoice` | 否 | 返回项目当前音色（`VoiceRef`），用于历史卡片识别“已更换” |
| `resourceDomains` | 否 | 远程封面等静态资源的 CSP 来源 |
| `resourceUri` | 否 | 卡片资源 URI，默认 `ui://voice-picker/picker.html` |

类型定义见 [`src/types.ts`](src/types.ts)。

### 语速与音量

两者都是可选能力。卡片只负责取值、试听和回传，最终写入项目与渲染由工作流完成。

- **语速**：传 `speed: { min, max, step? }` 才显示滑杆，例如官方 `tts` 的 `0.8~1.8`、步长 `0.1`。开启即表示调用方会按新语速重新合成，并处理音频时长、字幕和分镜对齐的变化。`show_voice_picker` 多一个 `selected_speed`；试听时 `previewVoice` 收到的 `selection.speed` 是滑杆上的语速（原速为空，且只有原速才用 `preview_url` 样音）；确认时 `onConfirm` 收到同样的 `speed`。
- **音量**：默认显示，取值 `0~1`（滑杆数值显示 0~100，双击数值恢复原音量）。`show_voice_picker` 多一个 `selected_volume`；拖动时实时改试听播放音量，确认时 `onConfirm` 收到 `selection.volume`。调用方需要把它保存进项目，并在渲染时应用到口播音频节点的 `volume`；渲染链路不应用音量时传 `volume: false`，卡片就不显示这个滑杆。
- `getCurrentVoice` 返回的 `speed` / `volume` 用来让卡片显示项目当前设置，只改语速或音量时旧卡片也会显示「已更换为」。
- 不开语速时卡片没有语速滑杆，相关工具参数也不出现。`previewVoice` 省略、只有 `preview_url` 样音时，调了语速用浏览器变速播放样音近似。
- **收藏**：传 `favorite: { get(selection), set(selection, favorite) }` 时注册 `voice_picker_favorite`，完整面板底部出现收藏按钮。`get` 返回该音色是否已收藏，`set` 负责落库；不传则没有按钮。

### 卡片交互

点击“更多音色”后，卡片向宿主请求 `fullscreen`：规划阶段由宿主打开分栏，编辑器由宿主打开弹窗。完整面板里提供公共音色/我的克隆切换、分类筛选、音色网格和右侧详情（头像、标签、副标题、合成版本、音量、语速、收藏、试听、确认）。inline 卡片本身不滚动，只有完整面板的网格和详情滚动。左栏内容最大 1000px，在详情左侧区域内居中；右侧详情贴右边。宫格用容器宽度断点控制 5/4/3/2/1 列，每列等分撑满左栏（单卡约 144–220px），列表底部到面板边界自然裁切；左侧分栏分割线贯穿整块面板。

inline 卡片用「口播音色 / 口播设置」两个 tab 切换：音色页最多列三个音色（项目当前音色总在第一位并选中，其余为推荐），每行是 56×56 头像、音色名、副标题、标签、hover 出现且不占位的 18×18 试听图标和右侧 20×20 勾选圈，底部是「更多音色」和白色「确认」；设置页放音量和语速滑杆，底部是「试听」和白色「确认」。inline 卡片占满宿主给的宽度（建议宿主把上限设为 480px），自带 8% 白色背景和 12px 圆角。

传入 `selected_voice_id` 和 `selected_voice_type`，或 `voice_picker_status` 返回项目当前音色时，完整面板会自动选中该音色（列表保持原始顺序），右侧同时展示详情；inline 也把它放在第一位并选中。用户点选、试听都只切换高亮，不改变列表顺序。项目里还没选过音色时默认选中列表第一个。当前音色和音量/语速都没改动时确认按钮禁用；只改了音量或语速即可确认。如果是克隆音色，会自动切到“我的克隆”。

### 指定推荐音色

agent 按题材挑了音色时传 `recommended: [{ voice_id, voice_type?, reason? }]`（最多 3 个，`voice_id` 是合成版本 id），卡片上的推荐就是这几个，回复里说的和卡片上看到的对得上：

- 按顺序显示，不受分类筛选影响，可以混排克隆音色；项目当前音色仍排在第一位并选中，推荐音色排在它后面。`voice_id` 决定默认合成版本。
- `reason`（≤ 30 字）替换推荐行副标题，完整面板详情里显示「推荐理由：…」。
- `show_voice_picker` 按最新列表核对：返回文字写明「卡片推荐：A、B」，对不上的 `voice_id` 单独列出（卡片忽略它们）；列表拉不下来时不核对。
- 结果的 `structuredContent.current` 带项目当前音色（含语速），卡片一打开就用，不等 `voice_picker_status`。

`selected_voice_id` / `selected_voice_type` 只用来标项目**当前在用**的音色，不要拿它预选推荐音色，否则推荐的音色会被当成“使用中”、从推荐里拿掉。

### 历史卡片

只有最新一次 `show_voice_picker` 打开的卡片可以确认。历史卡片在打开、页面重新可见或鼠标移入时调用 `voice_picker_status`（3 秒内不重复），按结果锁定：

| 状态 | 卡片表现 |
|---|---|
| `active` | 可操作 |
| `confirmed` | 本卡确认的就是当前音色：右侧只显示「已选音色 X」，确认禁用 |
| `replaced` | 之后打开了新卡或又换过音色：右侧只显示「已选音色 X」 |
| `expired` | 本进程不认识这张卡（例如进程重启后）：有当前音色就展示，否则显示「已选音色」 |

锁定后确认禁用，但浏览、筛选、切换合成版本、试听仍可用（inline 行 hover 会出现试听）。提供 `getCurrentVoice` 时，“当前音色”以项目数据为准；不提供时只认本进程内卡片确认的结果。

### 按偏好筛选

公共音色带 `category`（官方 `list_voices` 已返回）时，列表上方显示分类筛选，单选：点其他分类直接替换，再点一次当前分类回到“全部”。`show_voice_picker` 传 `categories`（如 `["知识", "情感"]`）时卡片默认只显示这些分类；不传或传空数组时渲染全量列表。不存在的分类名会被忽略；项目当前音色即使不在所选分类里也会保留，方便在它基础上改音量或语速。

### 性能

- 点选音色只重渲染当前视图的高亮，不重新请求音色列表和封面；切换筛选或分类时才重新渲染网格。
- 封面使用 `loading="lazy"` 和异步解码；加载完成前用中性占位，失败后换成纯色占位。
- 试听地址在服务端按 `voice_type:voice_id` 去重缓存，并发或重复点击只调用一次 `previewVoice`，失败不缓存；卡片内对同一版本也会复用已取得的地址。
- `VoiceEngine.preview_url` 有值时直接播放该样音，不再现合成 TTS。官方 `list_voices` 目前不返回样音地址，所以试听首次仍要等一次 TTS 合成。

## 工具

| 工具 | 可见性 | 用途 |
|---|---|---|
| `show_voice_picker` | model | 发起选择，可带当前音色、推荐音色 `recommended`、分类偏好 `categories`，以及 `selected_speed` / `selected_volume`；每次生成一次性 `request_id` |
| `voice_picker_list` | app | 加载公共/克隆音色 |
| `voice_picker_preview` | app | 按当前音色、合成版本和语速生成或取得真实试听音频 |
| `voice_picker_status` | app | 查询本卡是否仍可操作，以及项目当前音色、语速和音量 |
| `voice_picker_favorite` | app | 读取或更新音色收藏（仅提供 `favorite` 时注册） |
| `voice_picker_confirm` | app | 服务端校验选项（含语速、音量）并写回项目 |

对模型可见的 `show_voice_picker` 注册时带中文展示名 `title`「选择音色」，宿主可以按它显示过程块。`voice_picker_*` 只在卡片内部使用，不设展示名。

确认成功后，卡片用 `ui/message` 把 `onConfirm` 返回的摘要发回对话，让 agent 继续后续步骤。服务端会按最新音色列表重新匹配 `voice_id`，不信任卡片传回的展示名称；成功确认后当前 `request_id` 立即失效，历史卡片不能重复写入项目。

## 宿主与 CSP

卡片使用标准 MCP Apps 握手（`ui/initialize`、尺寸上报、`ui/message`），兼容基于 `AppBridge` 的宿主。inline 卡片在宿主消息区域左对齐；完整面板沿用宿主的分栏/弹窗 surface。

`Voice.cover` 可传 data URI；使用远程封面时必须把来源写进 `resourceDomains`，例如 `https://boss.hdslb.com`、`https://i0.hdslb.com`。卡片只把 `http:` 地址升级为 `https:`，不改写域名。没有封面、来源未声明或远程封面加载失败时使用中性占位，不伪造音色头像。`i0`–`i2`、`s0`–`s2.hdslb.com` 上路径以 `bfs/` 或 `group1/` 开头的图片会按展示尺寸追加 `@Ww_Hh_1c` 参数取小图。

## 开发与测试

```bash
cd packages/voice-picker
bun install
bun run typecheck
bun test
```

测试覆盖注册的工具名与 schema、卡片握手、服务端校验，以及在模拟 DOM 中运行的卡片交互。版本记录见 [CHANGELOG.md](CHANGELOG.md)。
