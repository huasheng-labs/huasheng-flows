import { MTProject } from './mt-project';

/**
 * 项目快照 ProjectSnapshot：项目数据 server 的 `getSnapshot` 返回它，成片 `timeline` 的结构在同目录的 mt-project.ts。
 * `presentation`（编辑页的底部分段、左侧字幕，项目封面）只给前端展示，不进成片，不参与渲染与导出。
 */

/** 底部缩略图的分段。 */
interface Chapter {
    /** 分段的切分时间点（秒），升序，不含 0 和片尾；空数组表示整片一段。 */
    chapters: number[];
}
/** 左侧字幕列表，结构对齐 SRT：数组顺序即句序号。 */
interface Scripts {
    /** 按 start 升序、互不重叠。 */
    cues: ScriptsCue[];
}
interface ScriptsCue {
    start: number;
    end: number;
    text: string;
}
/**
 * 项目封面：项目列表与左侧栏显示它（不是 hs flow publish --cover 的技能封面）。
 * - 带了就换成这张；不带保留之前的封面（不算删除）；从来没带过时列表显示平台占位图。
 * - 平台采纳快照时下载并转存，临时地址也能用；只按地址（不含查询参数）判断是不是同一张，换封面要换新地址。
 * - JPEG / PNG / WebP，不超过 10MB；读不到或格式不对时整份快照不被采纳。建议 16:9、不小于 640×360，竖屏成片单独出横版封面。
 * - 地址规则同成片素材：平台存储或平台工具返回的地址；沙箱里的本地文件先用 oss_upload_presign 上传，写返回的 url。
 */
interface Cover {
    /** http / https 图片地址。 */
    url: string;
}
/** 项目当前的一版数据。 */
interface ProjectSnapshot {
    /** 单调递增，平台据此判断有没有更新。 */
    revision: number;
    /** 作品内容：用于预览与导出。 */
    timeline: MTProject;
    /** 展示辅助信息：编辑页的底部分段与左侧字幕、项目封面，与 timeline 同属这个 revision；不给就没有。时间都是 timeline 上的秒。 */
    presentation?: {
        chapter?: Chapter;
        scripts?: Scripts;
        /** 项目封面，规则见 Cover：不带时保留之前的封面。 */
        cover?: Cover;
    };
}

export type { Chapter, Cover, ProjectSnapshot, Scripts, ScriptsCue };
