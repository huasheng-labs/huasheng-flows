# Make transcripts seekable and avoid duplicate subtitles

[简体中文](subtitles.md) · **English**

Start with one set of cue times. Choose where captions are drawn, then check both preview and export.

## Subtitles: two separate things

Captions in the video and the transcript on the left are independent:

| Field | Affects | Does not affect | Required? |
|---|---|---|---|
| `timeline.subtitles` | Video: burned into the preview and export | The transcript list on the left | Optional. The platform can burn captions for you; you decide whether to use it |
| `presentation.scripts` | Transcript list on the left (read-only, click to seek) | Video: not shown in preview or export | Optional, but recommended |

Pick one of three patterns:

**Pattern 1: Captions already in frames**

Your html clips have text, or you burned captions into the video yourself. Do NOT set `timeline.subtitles`, or the video gets two layers of captions. Still set `presentation.scripts` for the transcript.

**Pattern 2: Let the platform burn captions**

Set both `timeline.subtitles` (srt/vtt/ass file) and `presentation.scripts`, generated from the same timed sentences. Update both together when the user changes text.

This 7.2-second snapshot uses one video clip and two transcript cues. Replace the sample addresses with a video of at least 7.2 seconds and its matching SRT file. Use URLs the platform can read. When editing an existing project, increment its current `revision`.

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
        { "start": 0, "end": 3.5, "text": "First sentence." },
        { "start": 3.5, "end": 7.2, "text": "Second sentence." }
      ]
    }
  }
}
```

**Pattern 3: No captions in the video**

Leave out `timeline.subtitles`. `presentation.scripts` is still useful as a transcript.

**Check** that selecting the second sentence seeks to its scene and the export shows only one caption layer. Edit a line and verify timing again. [Snapshot guide](snapshot.en.md)
