# 让文稿可跳转，避免字幕重叠

[English](subtitles.en.md) · **简体中文**

从同一份逐句时间戳生成文稿和画面字幕。先决定字幕由谁绘制，再检查预览和导出。

## 字幕：两件事是独立的

视频里的字幕和左侧文稿是独立的：

| 字段 | 影响哪里 | 不影响哪里 | 必填吗？ |
|---|---|---|---|
| `timeline.subtitles` | 视频：压进预览和导出里 | 左侧的文稿列表 | 可选。平台能帮你压字幕；你决定用不用 |
| `presentation.scripts` | 左侧文稿列表（只读，点一句跳转） | 视频：预览和导出里不显示 | 可选，但建议给 |

三种模式三选一：

**模式 1：字幕已经在画面里**

你的 html 分镜里有文字，或你自己把字幕烧进了视频。**不要设** `timeline.subtitles`，否则视频里出现两层字幕。照样设 `presentation.scripts`，给文稿列表。

**模式 2：让平台压字幕**

同时设 `timeline.subtitles`（srt/vtt/ass 文件）和 `presentation.scripts`，从同一份逐句时间戳生成。用户改字时一起改。

下面的快照包含一段 7.2 秒的视频和两句文稿。把两个示例地址换成平台可读取的视频和配套 SRT 文件地址，视频至少要有 7.2 秒。更新已有项目时，在当前 `revision` 基础上递增。

```json
{
  "revision": 1,
  "timeline": {
    "id": "main",
    "composition": { "size": [1920, 1080], "duration": 7.2 },
    "timelines": [
      { "nodes": [{ "type": "video", "src": "https://boss.hdslb.com/.../scene.mp4", "duration": 7.2 }] }
    ],
    "subtitles": [{ "src": "https://boss.hdslb.com/.../voice.srt" }]
  },
  "presentation": {
    "scripts": {
      "cues": [
        { "start": 0, "end": 3.5, "text": "第一句。" },
        { "start": 3.5, "end": 7.2, "text": "第二句。" }
      ]
    }
  }
}
```

**模式 3：成片不要字幕**

不设 `timeline.subtitles`。`presentation.scripts` 仍可以给，当文稿。

**验收**　点第二句应跳到对应画面，导出时字幕只出现一次。改一句旁白后再次核对时长和同步。[快照指南](snapshot.md)
