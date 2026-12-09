import { expect, test } from 'bun:test'
import { join } from 'node:path'
import { alignShots, type AsrResult } from '../src/lib/align.ts'
import { projectDir as dir } from '../src/lib/files.ts'
import { genWriteBlocked } from '../src/lib/guard.ts'
import { DEFAULT_TIERS, type Plan } from '../src/lib/plan.ts'
import { buildTimeline, type ShotAudio } from '../src/lib/timing.ts'

/** 一个字一个词的转写：text 里每个字依次占 step 毫秒，字之间可以插停顿（gaps：在第几个字前停多少毫秒）。 */
function asr(text: string, step = 200, gaps: Record<number, number> = {}): AsrResult {
  let t = 0
  const words = [...text].map((c, i) => {
    t += gaps[i] ?? 0
    const w = { text: c, start_time: t, end_time: t + step }
    t += step
    return w
  })
  return { text, utterances: [{ text, start_time: 0, end_time: t, words }], audio_duration_ms: t + 300 }
}

/** 对齐结果换成时间轴的输入（和 hd_align 存进 gen/align.json 的一样）。 */
const toAudio = (a: ReturnType<typeof alignShots>): Record<string, ShotAudio> =>
  Object.fromEntries(a.shots.map((s) => [s.id, { sha: 'x', url: 'https://boss.hdslb.com/v.m4a', ms: s.ms, cues: s.cues, offset: s.offset, chars: s.chars, speechEnd: s.speechEnd }]))

const base = (shots: Plan['shots'], items: Plan['items']): Plan => ({ title: 't', voiceover_url: 'https://boss.hdslb.com/v.m4a', tiers: DEFAULT_TIERS, items, shots })

test('对齐：稿子改正的转写错字按位置对上，继承那个字的时刻', () => {
  // 音频说「这个成绩夯」，转写听成「这个成绩哈」，稿子已经改回「夯」
  const r = asr('先说西瓜这个成绩哈')
  const shots = [{ id: 's01', text: '先说西瓜，这个成绩夯。' }]
  const a = alignShots(shots, r)
  const hit = [...shots[0]!.text].indexOf('夯')
  expect(a.shots[0]!.chars[hit]).toBe(8 * 200 - Math.round(a.shots[0]!.offset * 1000))
  expect(a.diffs).toEqual([{ shot: 's01', script: '夯', heard: '哈', at: 1.6 }])
  expect(a.warnings).toEqual([])
})

test('对齐：转写多出的杂字跳过，后面的字不错位', () => {
  const r = asr('今天AAG排个名西瓜夯')
  const a = alignShots([{ id: 's01', text: '今天排个名，西瓜夯。' }], r)
  const text = [...'今天排个名，西瓜夯。']
  const start = Math.round(a.shots[0]!.offset * 1000)
  expect(a.shots[0]!.chars[text.indexOf('排')]).toBe(5 * 200 - start)
  expect(a.shots[0]!.chars[text.indexOf('夯')]).toBe(10 * 200 - start)
})

test('落位：说到档名后落位；本镜没说档名时在最后一个字说完时落位，不落进下一镜', () => {
  // 两镜之间停 600ms；s01 没说档名，s02 说了「夯」
  const r = asr('西瓜冰镇一勺下去榴莲夯', 200, { 8: 600 })
  const shots = [
    { id: 's01', text: '西瓜，冰镇一勺下去。', events: [{ do: 'show' as const, item: 'xigua', at: '西瓜' }, { do: 'place' as const, item: 'xigua' }] },
    { id: 's02', text: '榴莲，夯。', events: [{ do: 'show' as const, item: 'liulian', at: '榴莲' }, { do: 'place' as const, item: 'liulian' }] },
  ]
  const items = [{ id: 'xigua', name: '西瓜', tier: '人上人', query: 'x' }, { id: 'liulian', name: '榴莲', tier: '夯', query: 'x' }]
  const a = alignShots(shots, r)
  const tl = buildTimeline(base(shots, items), toAudio(a), 'k', 0)
  const [s01, s02] = tl.shots
  const xigua = tl.items.find((it) => it.id === 'xigua')!
  const liulian = tl.items.find((it) => it.id === 'liulian')!
  // 西瓜：最后一个字「去」说完（第 8 个字结束 = 1600ms）就落位，在本镜之内
  expect(xigua.land).toBeCloseTo(s01!.start + a.shots[0]!.speechEnd / 1000, 2)
  expect(xigua.land!).toBeLessThan(s02!.start)
  expect(tl.warnings.some((w) => w.includes('s01') && w.includes('说完时落位'))).toBe(true)
  // 榴莲：说到「夯」后 0.3 秒落位
  const hang = s02!.start + a.shots[1]!.chars[[...'榴莲，夯。'].indexOf('夯')]! / 1000
  expect(liulian.land).toBeCloseTo(hang + 0.3, 2)
})

test('对齐：落位词落在一长串对不上的字里时标为不可靠', () => {
  const r = asr('西瓜我给你打个人上人')
  const a = alignShots([{ id: 's01', text: '西瓜，我给它封顶了档位。' }], r)
  expect(a.warnings.length).toBeGreaterThan(0)
  expect(a.shots[0]!.weak.some(Boolean)).toBe(true)
})

test('gen/ 写保护：拦写入，放行读取和其他目录', () => {
  expect(genWriteBlocked({ path: join(dir, 'gen/asr.json') })).toBeTruthy()
  expect(genWriteBlocked({ path: 'gen/align.json' })).toBeTruthy()
  expect(genWriteBlocked({ path: join(dir, 'plan.json') })).toBeUndefined()
  expect(genWriteBlocked({ command: 'echo test > gen/hook-test.txt' })).toBeTruthy()
  expect(genWriteBlocked({ command: 'mv gen/asr.json gen/asr.json.bak' })).toBeTruthy()
  expect(genWriteBlocked({ command: `python3 -c "import json;json.dump({}, open('gen/asr.json','w'))"` })).toBeTruthy()
  expect(genWriteBlocked({ command: 'cat gen/asr.json' })).toBeUndefined()
  expect(genWriteBlocked({ command: 'cp gen/asr.json /tmp/x.json' })).toBeUndefined()
})
