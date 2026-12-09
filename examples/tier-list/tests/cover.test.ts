import { expect, test } from 'bun:test'
import { COVER_SIZE, coverBoard, coverTime } from '../src/lib/cover.ts'
import { coverPage, type BoardData } from '../src/lib/pages.ts'

const portrait: BoardData = {
  W: 1080,
  H: 1920,
  tiers: [{ name: '夯', color: '#f00', text: '#111' }],
  items: [{ id: 'a', name: '西瓜', tier: 0, show: 1, fly: 2, land: 2.3, src: 'https://i0.hdslb.com/bfs/a.png', cut: 'alpha' }],
  subs: [{ s: 0, e: 3, t: '西瓜直接夯爆' }],
  endTitle: { text: '本期榜单', start: 8, end: 10 },
  showName: true,
  allCards: false,
  title: '夏天水果从夯到拉',
}

test('封面一律横版 16:9：片名放字幕条，不带字幕和片尾标题', () => {
  const b = coverBoard(portrait, '夏天水果从夯到拉')
  expect([b.W, b.H]).toEqual([COVER_SIZE.w, COVER_SIZE.h])
  expect(b.W / b.H).toBeCloseTo(16 / 9, 5)
  expect(b.subs).toEqual([{ s: 0, e: 1e9, t: '夏天水果从夯到拉' }])
  expect(b.endTitle).toBeUndefined()
  expect(b.items).toEqual(portrait.items)
  expect(coverBoard(portrait, '').subs).toEqual([])
})

test('截取时刻缺省片尾，用户给的时刻限制在片长以内', () => {
  expect(coverTime(30)).toBe(29.9)
  expect(coverTime(30, 12.5)).toBe(12.5)
  expect(coverTime(30, 99)).toBe(29.9)
  expect(coverTime(0.05)).toBe(0)
})

test('封面页面按画面确定：同样的画面 sha 不变，换时刻就变', () => {
  const b = coverBoard(portrait, '夏天水果从夯到拉')
  expect(coverPage(b, 10)).toBe(coverPage(b, 10))
  expect(coverPage(b, 10)).not.toBe(coverPage(b, 5))
  expect(coverPage(b, 10)).toContain('HDLOG boot')
})
