# 检索、生成和上传素材

[English](media.en.md) · **简体中文**

先确定可以使用哪些素材。付费生成前取得授权并[检查余额](tools.md#先查余额)。

## 素材检索

**SDK 函数：** `materialSearch()`

**模型工具：** `material_search`

按画面描述检索素材。`recall_material_source` 标志控制检索范围：

| 标志 | 检索什么 |
|---|---|
| `0`（默认） | 只检索云端素材（和 `search_footage` 一样） |
| `1` | 只检索用户自己上传的素材 |
| `2` | 检索用户素材和云端素材 |

结果带 `is_my_upload` 来区分来源：

```ts
import { materialSearch } from 'huasheng-flow-sdk'

const result = await materialSearch({
  query: '城市夜景天际线',
  duration_ms: 3500,
  recall_material_source: 2,  // 两边都查
})

for (const clip of result.candidates) {
  // clip.video_url: 云端的是永久地址，is_my_upload 的是 24 小时临时地址
  // clip.is_my_upload: 用户素材为 true，云端素材为 false
  // clip.duration_ms, clip.cover_url, clip.description
}
```

**地址有效期：**
- 云端素材（`is_my_upload: false` 或没写）：永久地址
- 用户上传素材（`is_my_upload: true`）：临时地址，24 小时后过期

临时地址要在过期前提交进快照；平台会永久存储它们。

## 图片和视频生成

**SDK 函数：** `imageGeneration()`、`videoGeneration()`

**模型工具：** `image_generation`、`video_generation`

用提示词生成图片或视频。两者都返回能直接用的地址：

```ts
import { imageGeneration } from 'huasheng-flow-sdk'

const result = await imageGeneration({
  prompt: 'A lightning strike over a city',
  size: [1920, 1080],
})
// result.image_url
```

返回的地址遵循同样规则：在过期前写进快照，平台会存储。

## 上传本地文件

**SDK 函数：** `ossUploadPresign()`

**模型工具：** `oss_upload_presign`

沙箱里生成的文件（录制、合成）要上传后才能用进快照：

```ts
import { ossUploadPresign } from 'huasheng-flow-sdk'

const result = await ossUploadPresign({
  file_path: '/workspace/projects/2233/output.mp4',
})
// result.url: 永久地址
```

把返回的 `url` 写进项目文件和快照。本地路径只在 `hs flow dev` 预览里能用；云端项目需要上传后的地址。

## 录制 HTML 动画

**命令：** `html-to-video`

在沙箱里把 HTML 页面录成视频。用它做带文字、图形或脚本的动画分镜：

```bash
html-to-video ./slides --width 1920 --height 1080 --duration-ms 8000
```

命令往 stdout 输出 JSON，带 `video_url`（webm，带透明通道）。传 `--out <path>` 可以下载到本地。按成片尺寸录制页面；动画播放指定时长。

页面要在约 10 秒内加载完。相对路径能用（图片、字体、脚本）；目录成为站点根。录完后，用 `video` 节点把视频放进时间线。见 `html-to-video --help` 完整选项。[示例工作流](https://github.com/huasheng-labs/huasheng-flows/tree/main/examples/)都用这条命令录制画面，可以对照它们的录制代码。

## 媒体地址规则

**原样使用平台工具返回的地址。** 不要改、不要重新上传、不要去掉查询参数。

| 地址类型 | 有效期 | 怎么做 |
|---|---|---|
| 云端素材地址 | 永久 | 直接用 |
| TTS `audio_url` | 7 天 | 在过期前提交进快照；平台会存储 |
| 用户素材地址（`is_my_upload: true`） | 24 小时 | 在过期前提交进快照；平台会存储 |
| 生成的图片/视频 | 不定 | 在过期前提交进快照；平台会存储 |
| 上传的文件（`oss_upload_presign`） | 永久 | 直接用 |

平台收到带临时地址的快照时，会下载并转成永久存储。之后，项目文件能继续用原地址；平台知道它们映射到存储的文件。

如果插件自己过期后还需要文件内容，在有效期内下载到项目目录，或重新调工具拿新地址。

**绝不在代码里放 API 密钥或凭据。** 运行时给所有平台工具和 SDK 函数提供身份验证。

[返回工具指南](tools.md) · [把画面放进时间线](snapshot.md)
