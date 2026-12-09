import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { projectDir } from './project.ts'

/**
 * 快报默认可用的音色：全部是 MiniMax 引擎的公共音色（voice_type 0），播报质量最好。
 * 没有先后顺序，agent 按这一期的板块和气质挑。用户在对话里点名要别的音色时才用名单外的。
 */
export const NEWS_VOICES = [
  { voice_id: 6036549, name: '快嘴御姐', style: '清脆明亮节奏紧凑' },
  { voice_id: 6036731, name: '花快嘴', style: '响亮高亢临场感强' },
  { voice_id: 5866404, name: '斯文男声', style: '温暖明亮磁性立体' },
  { voice_id: 5866608, name: '深情男主', style: '温和饱满沉稳冷静' },
  { voice_id: 5866487, name: '财经主播', style: '明亮浑厚专业严谨' },
  { voice_id: 6036821, name: '花广角', style: '明亮浑厚客观大气' },
  { voice_id: 6036820, name: '花观澜', style: '自信干练句句有力' },
  { voice_id: 6036544, name: '播音主持', style: '中低浑厚沉着专业' },
  { voice_id: 6036543, name: '标准旁白', style: '清晰平稳从容百搭' },
] as const

export const isNewsVoice = (v: { voice_id: number; voice_type: number }) => v.voice_type === 0 && NEWS_VOICES.some((x) => x.voice_id === v.voice_id)

export const newsVoiceList = () => NEWS_VOICES.map((v) => `${v.name}（${v.voice_id}，${v.style}）`).join('、')

// 用户在对话里说过的话（hook 每轮记一次），用来核对「用户点名了这个音色」是不是真的

const SAID_FILE = () => join(projectDir, 'user-said.json')

/**
 * 网站上的默认音色。建项目时平台总会带上一个音色：是这个就当用户没选，用快报的名单；
 * 不是它，就是用户在入口的音色选择里特意选的，以用户为准。
 */
export const SITE_DEFAULT_VOICE = 6036542

const CHOSEN_FILE = () => join(projectDir, 'chosen-voice.json')

/** 从平台的提醒里取用户建项目时选的音色（不是网站默认的才算）。 */
function rememberChosenVoice(prompt: string): void {
  const m = prompt.match(/用户创建项目时选择的配音音色：voice_id=(\d+)，voice_type=([01])|The narration voice the user chose when creating the project: voice_id=(\d+), voice_type=([01])/)
  if (!m) return
  const voice_id = Number(m[1] ?? m[3]), voice_type = Number(m[2] ?? m[4])
  if (voice_id === SITE_DEFAULT_VOICE && voice_type === 0) return
  writeFileSync(CHOSEN_FILE(), JSON.stringify({ voice_id, voice_type }))
}

/** 用户在建项目时特意选的音色；没选（用的网站默认）时为空。 */
export function chosenVoice(): { voice_id: number; voice_type: number } | undefined {
  try { return existsSync(CHOSEN_FILE()) ? JSON.parse(readFileSync(CHOSEN_FILE(), 'utf8')) : undefined } catch { return undefined }
}

export const isChosenVoice = (v: { voice_id: number; voice_type: number }) => {
  const c = chosenVoice()
  return !!c && c.voice_id === v.voice_id && c.voice_type === v.voice_type
}

export function rememberUserSaid(prompt: string): void {
  rememberChosenVoice(prompt)
  // 平台加的提醒（建项目时的默认音色等）和隐藏上下文不算用户说的话
  const text = prompt.replace(/<agent_context[\s\S]*?<\/agent_context>|<system-reminder>[\s\S]*?<\/system-reminder>/g, '').trim().slice(0, 2000)
  if (!text) return
  const said = userSaid()
  said.push(text)
  writeFileSync(SAID_FILE(), JSON.stringify(said.slice(-30)))
}

export function userSaid(): string[] {
  try { return existsSync(SAID_FILE()) ? (JSON.parse(readFileSync(SAID_FILE(), 'utf8')) as string[]) : [] } catch { return [] }
}

/** 用户的原话里出现过这个音色名，才算点名。 */
export const userNamedVoice = (name: string) => userSaid().some((t) => t.includes(name.trim()))
