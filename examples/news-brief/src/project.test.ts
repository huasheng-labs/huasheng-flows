import { describe, expect, test } from 'bun:test'
import { FlowCode, mediaUrl } from './project.ts'

describe('mediaUrl', () => {
  test('keeps https URLs from any host: the platform checks media hosts itself', () => {
    expect(mediaUrl('https://i0.hdslb.com/bfs/a.jpg')).toBe('https://i0.hdslb.com/bfs/a.jpg')
    expect(mediaUrl('https://media.example.com/clip.mp4?x=1')).toBe('https://media.example.com/clip.mp4?x=1')
  })

  test('upgrades http to https', () => {
    expect(mediaUrl('http://upos.example.com/v.mp4')).toBe('https://upos.example.com/v.mp4')
  })

  test('rejects relative paths and non-http schemes with BAD_MEDIA_URL', () => {
    for (const bad of ['clips/1.mp4', '/tmp/a.mp4', 'file:///tmp/a.mp4', 'data:video/mp4;base64,AA==']) {
      expect(() => mediaUrl(bad)).toThrow(expect.objectContaining({ code: FlowCode.BAD_MEDIA_URL }))
    }
  })
})
