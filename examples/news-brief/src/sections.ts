/**
 * 快报的板块。前三个是主推（时政、财经、科技），其余是也能做的。
 * 每个板块的固定文案都在这里：卡片标题、默认封面标题、署名拼标题用的词、片尾那句话，
 * 以及默认按天还是按周收新闻（window）：每天新闻多的按天，科学、航天这类一周才有几件大事的按周。
 * 加板块只改这张表和 agents/director.md 里这个板块的规则。
 */
export const SECTIONS = {
  tech: { word: '科技', column: '科技圈资讯快报', line: 'AI 和科技', featured: true, window: 'day' },
  politics: { word: '时政', column: '全球时政资讯快报', line: '全球时政', featured: true, window: 'day' },
  finance: { word: '财经', column: '全球财经资讯快报', line: '全球财经', featured: true, window: 'day' },
  game: { word: '游戏', column: '游戏圈资讯快报', line: '游戏圈新鲜事', featured: false, window: 'day' },
  auto: { word: '汽车', column: '汽车圈资讯快报', line: '汽车圈新鲜事', featured: false, window: 'day' },
  science: { word: '科学', column: '科学资讯快报', line: '科学新发现', featured: false, window: 'week' },
  space: { word: '航天', column: '航天资讯快报', line: '航天新进展', featured: false, window: 'week' },
  film: { word: '影视', column: '影视资讯快报', line: '影视新动态', featured: false, window: 'day' },
  anime: { word: '动漫', column: '动漫资讯快报', line: '动漫新动态', featured: false, window: 'day' },
} as const

export type Section = keyof typeof SECTIONS
export const SECTION_KEYS = Object.keys(SECTIONS) as [Section, ...Section[]]

/** 板块的名字（「科技」「游戏」）：卡片标题、署名拼封面标题都用它。 */
export const sectionWord = (s: Section) => SECTIONS[s].word
/** 片尾「每天 5 条，<这句>」。 */
export const sectionLine = (s: Section) => SECTIONS[s].line
/** 默认封面标题，只看板块，不拿署名拼；有署名时 agent 或卡片再带上名字。 */
export const defaultColumn = (s: Section) => SECTIONS[s].column
/** 给工具说明用的板块清单。 */
export const sectionList = () => SECTION_KEYS.map((k) => `${k} ${SECTIONS[k].word}`).join('、')

/** 这一期收多久内的新闻：day 最近一两天，week 最近 7 天。 */
export type Window = 'day' | 'week'
export const WINDOW_WORD: Record<Window, { now: string; every: string }> = { day: { now: '今天', every: '每天' }, week: { now: '本周', every: '每周' } }
export const defaultWindow = (s: Section): Window => SECTIONS[s].window
