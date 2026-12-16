# 检索、生成和上传素材

[English](media.en.md) · **简体中文**

先确定可以使用哪些素材。付费生成前取得授权并[检查余额](tools.md#先查余额)。

## 素材检索

**SDK 函数：** `materialSearch()`

**模型工具：** `material_search`

按画面描述检索视频素材。把配音时长（毫秒）传给 `duration_ms`，过滤掉明显过短的素材。`recall_material_source` 决定检索范围。

| 标志 | 检索什么 |
|---|---|
| `0`（默认） | 只检索云端素材（和 `search_footage` 一样） |
| `1` | 只检索用户自己上传的素材 |
| `2` | 检索用户素材和云端素材 |

用 `is_my_upload` 判断来源。云端素材会省略这个字段。

```ts
import { materialSearch } from 'huasheng-flow-sdk'

const result = await materialSearch({
  query: '城市夜景天际线',
  duration_ms: 3500,
  recall_material_source: 2,  // 两边都查
})

for (const clip of result.candidates) {
  const source = clip.is_my_upload ? 'user' : 'cloud'
  console.log(clip.clip_id, source, clip.duration_ms)
}
```

选中素材后，把 `clip.video_url` 写入画面节点的 `src`。如果 `candidates` 为空，换个说法描述画面，或放宽 `requirement` 再查。

## 图片和视频生成

**SDK 函数：** `imageGeneration()`、`videoGeneration()`

**模型工具：** `image_generation`、`video_generation`

以下示例使用 [SDK 0.6.28](https://github.com/huasheng-labs/huasheng-flows/blob/main/reference/sdk/0.6.28/index.d.ts#L984-L999) 的图片生成参数。运行会消耗积分。先按项目锁定的 SDK 核对可用的模型和宽高比。

```ts
import { imageGeneration } from 'huasheng-flow-sdk'

const { image_urls } = await imageGeneration({
  model: 'doubao-seedream-5-0-flash-260915',
  prompt: 'A lightning strike over a city',
  ratio: '16:9',
})
const imageUrl = image_urls[0]
if (!imageUrl) throw new Error('No image returned')
```

把 `imageUrl` 写入图片节点的 `src`。生成视频时，按 [视频生成参数](https://github.com/huasheng-labs/huasheng-flows/blob/main/reference/sdk/0.6.28/index.d.ts#L1000-L1036) 调用 `videoGeneration()`，把返回的 `video_url` 写入视频节点的 `src`。

## 上传本地文件

**SDK 函数：** `ossUploadPresign()`

**模型工具：** `oss_upload_presign`

给云端快照使用的本地文件要先上传。下面用当前项目目录里的小文件 `output.mp4` 演示。先申请签名，再用同一份文件内容和返回的请求头执行 PUT。

```ts
import { createHash } from 'node:crypto'
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { ossUploadPresign } from 'huasheng-flow-sdk'

const dir = process.env.CLAUDE_PROJECT_DIR
if (!dir) throw new Error('Missing CLAUDE_PROJECT_DIR')
const bytes = await readFile(join(dir, 'output.mp4'))
const signed = await ossUploadPresign({
  size: bytes.length,
  md5: createHash('md5').update(bytes).digest('hex'),
  file_name: 'output.mp4',
  content_type: 'video/mp4',
})
const response = await fetch(signed.upload_url, {
  method: 'PUT',
  headers: signed.headers,
  body: bytes,
  redirect: 'error',
})
if (!response.ok) throw new Error(`Upload failed: HTTP ${response.status}`)
const videoUrl = signed.url
```

上传成功后，把 `videoUrl` 写进项目文件和快照，在 `signed.expires_at`（Unix 秒）前提交。签名地址不要写进日志。本地 `hs flow dev` 预览也接受项目内的相对路径。

## 录制 HTML 动画

**命令：** `html-to-video`

在项目目录或用户目录中准备 `slides/index.html`，从 `slides` 的上级目录运行以下命令，录制 8 秒画面。在 `hs flow dev` 里会把站点打包上传，请先移走私有文件。

```bash
html-to-video ./slides --width 1920 --height 1080 --duration-ms 8000
```

从 stdout 读取一行 JSON，检查退出码和 `ok`。成功后把 `video_url`（WebM）写进 `video` 节点。加 `--out slides.webm` 可下载到本地，用 `--out slides.mp4` 则下载 `mp4_url` 对应的 HEVC 版本。

页面要在约 10 秒内加载完。站点内的图片、字体和脚本用相对路径，站点外的资源用允许跨域的永久 HTTPS 地址。完整选项见 `html-to-video --help`，录制代码可对照[示例工作流](https://github.com/huasheng-labs/huasheng-flows/tree/main/examples/)。

## 媒体地址规则

**原样使用平台工具返回的地址。** 在有效期内直接使用，保留查询参数，无需重新上传。

| 地址类型 | 有效期 | 怎么做 |
|---|---|---|
| 云端素材、生成的图片、HTML 录制结果 | 永久 | 直接用 |
| TTS `audio_url` | 7 天 | 过期前提交快照 |
| 检索到的本人素材（`is_my_upload: true`） | 24 小时 | 过期前提交快照 |
| 生成的视频 `video_url` | 约 2 小时 | 过期前提交快照 |
| 上传文件的读取地址 `url` | 到 `expires_at` | 上传成功后、过期前提交快照 |

平台会转存快照中渲染需要的临时资源，包括视频、音频、图片和字幕的 `src`。保存成功后，原地址过期不影响这一版。放在 `userData.htmlUrl` 的 HTML 不会转存。

如果插件或其他工具以后还要读取文件，在有效期内把文件保存在项目目录。再次使用已过期的地址可能导致快照被拒收。自己上传的文件需要重新上传才能取得新地址。详见[资源地址](https://github.com/huasheng-labs/huasheng-flows/blob/main/reference/sdk/0.6.28/PLUGIN-SPEC.md#资源地址)。

**绝不在代码里放 API 密钥或凭据。** 运行时给所有平台工具和 SDK 函数提供身份验证。

[返回工具指南](tools.md) · [把画面放进时间线](snapshot.md)
