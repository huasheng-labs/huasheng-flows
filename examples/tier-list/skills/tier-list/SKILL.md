---
name: tier-list
description: 做「从夯到拉」排行榜视频时使用：script.md 与 plan.json 的格式、事件时刻规则、音效；搜图检查清单与查资料规则在附件里
---

# 从夯到拉：项目文件

项目目录里两份文件由你写，其余都由工具生成：

| 文件 | 谁写 | 内容 |
|---|---|---|
| `script.md` | 你 | 口播稿（逐字为准）和备注 |
| `plan.json` | 你 | 片名、画幅、音色、BGM、档位、物品、分镜 |
| `exec/research.md` | `hd_research` | 联网资料 |
| `exec/qa/items-<n>.png` | `hd_items` / `hd_pick` | 物品图联系表 |
| `exec/qa/cands_<id>.png` | `hd_cands` | 给用户复选的拼图 |
| `exec/qa/cands_all.png` | `hd_cands_all` | 全部物品候选总拼图（选图卡出不来时的备用） |
| `gen/pick-card.json` | `hd_pick_card` / 选图卡 | 选图卡的编号、配图指纹和用户的提交结果 |
| `exec/qa/frames-<n>.png` | `hd_preview` | 画面截图（自查用，不发用户） |

附件（用 Read 读）：

- `${CLAUDE_PLUGIN_ROOT}/skills/tier-list/references/items.md`：搜图词怎么写、联系表逐个检查清单、换图顺序。**跑 `hd_items` 前必读**
- `${CLAUDE_PLUGIN_ROOT}/skills/tier-list/references/research.md`：什么时候必须查资料、搜索词怎么写、资料怎么用。**题目涉及真人、活动、当年产品时必读**

## script.md

```markdown
# <片名>

## 口播稿
<完整口播稿，逐字为准；你代写的稿子要把这一节全文贴给用户确认后才能往下做>

## 备注
<查了哪些词、哪些对象资料不够>
```

## plan.json

```json
{
  "title": "夏天水果排行",
  "canvas": "landscape",
  "voice": {"voice_id": 100001, "voice_type": 0, "name": "<音色名>"},
  "bgm": {"bgm_id": 4036112030, "song": "对局里的高光时刻", "volume": 0.15},
  "tiers": [
    {"name": "夯", "color": "#D7322B"}, {"name": "顶尖", "color": "#EE7A31"}, {"name": "人上人", "color": "#FCE45C"},
    {"name": "NPC", "color": "#FBF3D6"}, {"name": "拉完了", "color": "#FFFFFF"}
  ],
  "show_name": true,
  "sfx": true,
  "items": [
    {"id": "xigua", "name": "西瓜", "tier": "夯", "query": "西瓜 免抠素材 png"}
  ],
  "shots": [
    {"id": "s01", "text": "今天给夏天的水果排个名。"},
    {"id": "s02", "text": "第一个，西瓜。冰镇西瓜一勺下去，这还有什么好说的，夯。",
     "events": [{"do": "show", "item": "xigua", "at": "西瓜"}, {"do": "place", "item": "xigua"}]}
  ]
}
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `title` | 是 | 片名。竖屏显示在画面顶部（`"show_title": false` 关掉），横屏不上屏 |
| `canvas` | 否 | `landscape` 横屏 1920×1080（缺省）/ `portrait` 竖屏 1080×1920。竖屏字幕每行 ≤ 14 字（横屏 22），底部约 280px 留给平台的标题和按钮 |
| `voice` | 配音前必填（`voiceover_url` 时不用） | 建项目时用户选的音色（首轮系统提醒里的 voice_id / voice_type），或用户在音色选择卡上确认后自动写入的：`voice_id` 是所选合成版本的 `engines[].voice_id`，`voice_type` 是该音色的 `voice_type`（0 公共 / 1 克隆），`name` 填音色名 |
| `voiceover_url` | 否 | 用户上传的口播音频地址（http(s)；本机文件先 `oss_upload_presign` 上传）。写了就用 `hd_asr` 转写、`hd_align` 对齐，不用 `hd_tts`。shots 文字必须和音频说的一致；转写认错的人名、品牌、档名在 shots 里改正（一字换一字），`hd_align` 按位置对上，不要改 `gen/asr.json`；`speak`、`hold` 不改音频，`hold` 照常加停顿 |
| `bgm` | 否 | `recommend_bgm` 返回的 `sid` 写成 `bgm_id`，曲名写 `song`；`volume` 缺省 0.15。不要 BGM 写 `null`。榜单片优先俏皮诙谐、轻快、纯音乐、存在感低或中的曲子 |
| `tiers` | 否 | 档位，从上到下，2~7 档，缺省是上面五档。`color` 写 `#RRGGBB`；深色底加 `"text": "#FFFFFF"` |
| `show_name` | 否 | 物品在中央亮相时下方显示名字，缺省 `true` |
| `sfx` | 否 | `false` 关掉全部音效 |
| `card_style` | 否 | `auto`（缺省）：抠不了背景的图显示成白边卡片，卡片过半时整片都用卡片；`all`：全部卡片；`mixed`：各按各的 |
| `items[]` | 是 | 要排的物品 |
| `target_seconds` | 否 | 用户给出的成片时长，以秒计。配音与录制工具返回实测差值。偏离明显时先按用户意见改稿，或记录用户接受的实测时长。 |
| `end_title` | 否 | 独立尾题，例如 `{"text":"本期榜单","seconds":4}`。显示在现有配音的最后四秒。 |
| `shots[]` | 是 | 口播按镜切开，每镜一次配音 |

### items[]

| 字段 | 说明 |
|---|---|
| `id` | 字母数字 `_` `-`，项目内唯一 |
| `name` | 物品名（亮相时显示） |
| `tier` | 落进哪一档，必须是 `tiers[].name` 之一 |
| `query` | 搜图词，按物品类别写（见 items.md 第一节），不要写评语 |
| `image` | 用户给的图：https 地址，或项目目录里的相对路径（≤ 400KB 的 png / jpg / webp）。写了就不搜图 |
| `sfx` | 可选。换掉这个物品的落位音效（音效 id 见下）；`null` = 落位不响 |
| `card` | 可选。`"text"`：用文字卡片（档位色底 + 物品名），不搜图。只在用户明确要文字卡片时写，写了可以不写 `query` |

用户没要文字卡片、但 `hd_items` 搜不到图（或候选全部加载失败）的物品，出片时也会退回文字卡片，`hd_items` 返回里标 `text_card: true`。能找到图就一定用图。

### shots[]

- `text` 拼起来必须和 `script.md` 的「## 口播稿」**逐字一致**（空白不算）。口播稿是唯一真源。
- 切镜：一个物品的点评一镜（「第 N 个，<物品>。<评语>，<档位>。」），开场和收尾各自一镜。一镜别超过约 60 字。
- `speak`：可选，配音读这个而不是 `text`（多音字、英文读法）。用了 `speak` 的镜，字的时刻按字数均分，`at` 的精度会差一点。
- `hold`：可选，本镜读完后多停几秒。

### events[]

| do | 意思 | at |
|---|---|---|
| `show` | 物品在中央弹出亮相 | 说到哪个词时弹出，缺省是本镜开头。一般写物品名 |
| `place` | 物品飞进它的档位 | 说到哪个词时落位。缺省：本镜 text 里**最后一次出现的档名**；档名不在本镜里，就在本镜最后一个字说完时落位。落位最晚到本镜最后一帧，不会落进下一镜 |

- 每个物品恰好一次 `place`；`show` 可省（省了就从画面顶上直接掉进档位，适合一句话连排好几个的快节奏段）。
- `at` 必须是本镜 `text` 里的原词。
- 档名在稿子里不是原样出现时（稿子说「顶级」而档名是「顶尖」），手动写 `at` 指到那个词。`at` 写档名或表态词本身，不写它前面的一串话（写「这个成绩」会比说「夯」早落位）。
- 时间：`show` 在 `at` 词发声前 0.08s；`place` 在 `at` 词发声前 0.25s 起飞、发声后 0.30s 落位，落位那一刻响音效。

## 音效

落位缺省是 `ui-pop-up-alert`（清脆 pop），最高档再叠 `taiko-hit`（太鼓），最低档叠 `record-scratch-stop`（唱片急停）；亮相是 `airy-short-whoosh`。物品的 `sfx` 只能写这四个 id 或 `null`。
