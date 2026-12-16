# Card and page design guide

[简体中文](card-design.md) · **English**

This guide applies to every MCP Apps card and page in a Flow, from approval cards in the conversation to full pages such as a production plan (`plan.html`). Apps can differ in features and interaction; this guide only constrains their look and how the same kind of action is presented, so that pages built by different people look like one product. For how a card connects to tools and keeps decisions, see [Let a user confirm a plan with a card](gui.en.md).

Most examples below come from the production plan, because it is the page type with the most content; judge other cards by the same rules.

Pick where to start:

- **Building a new page**: design the template by this guide and it is compliant from the start, with no cleanup afterwards.
- **Changing an existing page**: read section 3 first; it covers what you must not touch and has a brief you can send to a coding agent.

When building a new page, **Delegate to AI:** send this to your coding agent:

```text
Please build the interface of [which card or page] following https://github.com/huasheng-labs/huasheng-flows/blob/main/docs/guides/card-design.en.md: read all of "Hard rules" first; no emoji, black, white and grey only, no page background, no shadows or gradients, and no horizontal scrolling at 360px wide. Use the guide's tokens and steps for colour, type size, radii and spacing. When you hand it back, tell me which recommended practices you did not follow and why. Then run bun run typecheck in hs flow shell, stop dev and run hs flow pack; do not publish.
```

**Hands-on:** check the template against each hard rule in section 1 as you design it, take colours and type sizes straight from the tokens and steps in section 2, and look at the result in `hs flow dev` at 360px, 860px and a wide window.

This guide is a recommendation. No lint, build check or component library enforces it. The **hard rules** are requirements, and reviews of examples and shared components in this repository will point them out. The **recommended practices** are defaults; you may depart from them for a good reason, but say why in the README or the commit message.

---

## 1. Hard rules

1. **No emoji.** Not in titles, buttons, labels or hints. Only the monochrome functional symbols below are allowed, and only to show a state or an action, never as decoration in front of a heading:

   | Use | Symbols |
   |---|---|
   | State | `✓` done　`✗` failed or missing　`⚠` warning |
   | Action | `↺` reset or replay　`✎` edited　`✕` delete or close　`＋` add |
   | Pointing, expanding | `→` points to　`▸` collapsed　`▾` expanded |

   `⚠️` (followed by the variation selector U+FE0F) renders as a colour emoji; write `⚠` without the variation selector. The same applies to the other symbols.

2. **The interface is black, white and grey only.** Hierarchy comes from font size, weight and different opacities of white. Titles, numbers, buttons and selected states are not coloured.
3. **Colour only carries meaning.** Only these kinds of content may be coloured:
   - State: use `--danger`, `--warn`, `--ok`.
   - Category coding, such as asset or shot types in a timeline or a proportion bar: pick only from the category colours below. Category colours need a legend; a type name written next to the swatch counts.
   - Previews of the finished picture: palettes, sample frames, caption previews and template thumbnails show the video's own colours and are exempt.
   - Links: links in body text use `--link`, the only colour reserved for non-state text.
4. **No bars or colour blocks in front of headings.** No coloured left border on list items or slots either.
5. **No nested cards.** Never put a card inside a card or a table. To group further, use a subheading, spacing or row lines.
6. **Pages adapt to width.** At 360px wide the page has no horizontal scroll. Do not give content blocks a fixed width or `min-width`. Fixed-size picture previews scale down as a whole on narrow screens; see 2.3.
7. **No page background.** The page sets no `background` or background colour, so the platform container's colour shows through. Where something must cover the content below it, use an opaque overlay only; page-level bars are always laid out in flow, see 2.3. This assumes the page runs inside the platform container. Opened alone via `file://` or in a new window, white text lands on the browser's default white background and disappears; in that case the container injects the background colour, so do not hardcode one in the page.
8. **No shadows or gradients for layering.** Separate layers only with 1px borders and fills of different opacity. No `box-shadow`, no `text-shadow`, no gradient backgrounds or buttons. Effects inside a picture preview are exempt.

---

## 2. Recommended practices

### 1. Colour

Neutral and state colours follow the Huasheng platform design tokens. The category colours are defined by this guide, because the platform provides no category palette.

```css
/* No page background: the page sets no background; the platform container provides it */
--surface: #333333;                   /* bg-tertiary overlay colour, only for real floating layers */
--text: rgba(255,255,255,.88);        /* text-primary titles, body, key numbers */
--text-2: rgba(255,255,255,.70);      /* text-secondary secondary body */
--dim: rgba(255,255,255,.50);         /* text-tertiary notes, field names */
--line: rgba(255,255,255,.12);        /* border-faint section dividers */
--border: rgba(255,255,255,.08);      /* border-thin card borders, table row lines */
--fill: rgba(255,255,255,.03);        /* fill-thin card fill */
--fill-2: rgba(255,255,255,.05);      /* fill-faint tags, buttons, input fill */
--link: #788DC2;                      /* text-link links */

/* State colours */
--danger: #F34B21;                    /* danger-primary */
--warn: #F39121;                      /* warning-primary */
--ok: #09AD71;                        /* success-primary */

/* Category colours: use in order, at most 6 per page. Defined by this guide; the platform has no category palette */
--cat-1: #7fb0d9;  /* blue */
--cat-2: #a99ad6;  /* purple */
--cat-3: #6fb5a8;  /* teal */
--cat-4: #d48f8f;  /* pink */
--cat-5: #9aa3ae;  /* blue-grey */
--cat-6: #b5a37f;  /* sand */
```

The category colours avoid the warning colour. Do not use yellow or orange for a category, or it will read as a warning.

Interaction states:

| State | Appearance |
|---|---|
| Not selected | 1px `--border` border |
| Hover | Border becomes 30% white (`border-light`) |
| Selected | Border becomes 70% white (`border-focus`), or a 10% white fill (`fill-light`); no glow |
| Native browser controls (sliders, radios, checkboxes) | `accent-color: #d8d9de` |

### 2. Type scale

| Level | Size / weight | Colour |
|---|---|---|
| Page title (video title) | 28px / 700 | `--text` |
| Section heading | 21px / 700 | `--text` |
| Subheading | 16px / 600 | `--text` |
| Body | 14px / 400, line height 1.75 | `--text` / `--text-2` |
| Notes, field names, labels | 12–13px / 400 | `--dim` |

- Interface text, including text in tables and tags, is at least 12px. Text inside a fixed-size picture preview canvas is exempt.
- Each level is clearly larger than the next; do not rely on colour to separate levels.
- Put the note under a heading on its own line.
- **Page title.** In a production plan this level is the video title. The product name (such as “Production plan”) goes above it as a 13px `--dim` eyebrow, or is left out.

### 3. Layout and scrolling

- The content area is at most 1040px wide and centred. With `border-box`, include the side padding; the recommended form is:

  ```css
  :root { --content: 1040px; --pad-x: clamp(20px, 5vw, 64px); }
  .page {
    max-width: calc(var(--content) + 2 * var(--pad-x));
    padding: 0 var(--pad-x);
    margin: 0 auto;
  }
  ```

  Writing `max-width: 1040px; padding: 0 64px` directly shrinks the content to 912px, 128px short of the guide.
- Single column, top to bottom, by default.
- Lay things side by side only when both sides must line up: a timeline (several tracks share one time axis), a storyboard table (number, narration and picture of a shot aligned row by row), a field name and its value on one line. A long field note may wrap to the next line. The cases in parentheses are from the production plan; other apps apply the rule “both sides must line up”.
- Stack preview and controls vertically: preview on top, palettes, fonts and parameters below. Do not put the preview on the left and controls on the right. Empty space to the right of the preview on wide screens is normal; do not split into columns to fill it.
- Side-by-side content stacks vertically on narrow screens (below 860px).
- Below 600px, scale fixed-size picture previews down proportionally so they fit the screen width, with `transform: scale()` or `zoom`. Pictures already narrower than 360px need nothing.

**Lay bars out in flow; do not float them.** The page has no background (hard rule 7), so a background colour cannot separate a floating element from the content beneath. Top bars, bottom action bars and toolbars are always laid out above or below the content, never overlapping it, and only the content container scrolls:

```css
.app      { height: 100%; display: flex; flex-direction: column; }
.app-bar  { flex: none; }                                /* top bar, toolbar, in flow */
.app-body { flex: 1; min-height: 0; overflow-y: auto; }  /* the only scrolling area */
.app-foot { flex: none; }                                /* bottom action bar, in flow */
```

When the platform frame already provides a scrolling viewport, the page scrolls with the document flow and the bars stay in the flow too; do not use `position: fixed`. To keep an action button always reachable, put it in a bar above or below the content, not floating over the viewport.

### 4. Layers, radii and spacing

Separate layers only with borders and fills, never shadows or gradients. Cards, table containers, inputs, dropdowns and overlays all use a 1px `--border` border with a `--fill` or `--fill-2` fill; the border, not a drop shadow, separates content from the background.

There are only four corner radii; no other value appears on a page:

| Element | Radius |
|---|---|
| Buttons | 6px |
| Tags, badges | 4px |
| Cards, table containers, overlays | 12px |
| Inputs, dropdowns, swatches | 8px |

Spacing is in multiples of 4, usually 8 / 16 / 24 / 32 / 48 / 64. Between elements 8–16px, inside cards 20–24px, between sections 48–56px. Avoid ad hoc values such as 5px, 7px or 13px.

### 5. Grouping and cards

Separate sections with a 1px `--line` rule, with 48–56px above and 40–48px below. The first section under the page title has no rule.

Whether to use a card depends on the **type of content**, not on whether there is a subheading. The examples come from the production plan:

| Content | How to present it | Examples |
|---|---|---|
| Text, key-value information | No card; a subheading with a bulleted list | Video requirements, style notes |
| Graphics and numbers that must be read together | The whole group in **one** card, separated inside only by spacing | Pacing overview: timeline, statistics and proportion bar in one card |
| A set of similar objects to view one by one or compare | One small card per object | Dataset entries, chapter themes |
| Tables, control areas | A bordered container | Storyboard table, caption parameters |
| Picture previews | The picture's own frame is enough; no extra layer | Sample frames, font specimens, caption previews, template thumbnails |

When unsure, ask: without this card, would the reader lose track of where this content starts and ends? If not, drop the card.

More:

- **Tags and badges are not cards.** They are inline elements with a `--fill-2` fill, no border and a 4px radius, and may appear anywhere.
- **A set of objects inside a table cell** (such as asset slots or motion graphics candidates in a storyboard table) gets no cards; separate them with row lines or spacing. Template thumbnails keep their own frame.
- **Judge by content, not the old style.** A fill on a block in the original page, including inline fills set by scripts, is not a reason to make it a card.

Card style: `--fill` fill, 1px `--border` border, 12px radius, 20–24px padding. Table containers use the same border and radius with no fill.

### 6. Interaction

Apps differ widely in features, so only the look and feedback of the same kind of action are unified:

- **Buttons are black, white and grey only.** No coloured fills, gradients or shadows, and at most one primary action per page.
  - Secondary (default): transparent or `--fill-2` fill, 1px `--border` border, `--text-2` text. On hover the fill becomes `--fill`, the text `--text`, the border 30% white.
  - Primary: at most one per page, black text on white (`--text` as the fill, `#000` as the text). Do not use brand or state colours as button fills.
  - Destructive: looks like a secondary button; on hover the text becomes `--danger`. No red fill.
  - Disabled: `--dim` text, no fill, no border.
  - The lightest actions may be text-only buttons: `--dim` text that becomes `--text` on hover, no fill or border.
- **Editable text**: show a 1px dashed outline (30% white) on hover; click to edit, save on `⌘↵` or blur, cancel with `Esc`; confirm the save with a toast.
- **Read-only and editable**: when a page opens read-only, explain why at the top and tell the user how to open an editable version. Hide or grey out editing controls; never let a click do nothing.
- **Warnings and errors**: put them next to the item with the problem and say how to fix it.
- **Action buttons**: lay them out in a bar above or below the content, or at the end of the content. Do not use `position: fixed` or `sticky` to float them over content: the page has no background, so a floating bar covers what is beneath it. Leave scrolling to the content container; see 2.3.
- **Overlays** (dropdown menus, dialogs, toasts, enlarged previews): an opaque `--surface` fill with a 1px `--border` border; never a translucent fill. Use overlays only for layers that really sit on top of content; top bars, bottom action bars and toolbars are not overlays, see 2.3.

---

## 3. Changing an existing page

An existing page (such as `plan.html`) usually carries a lot of script and interaction, and rewriting its HTML structure easily breaks features.

**Delegate to AI:** send this to your coding agent:

```text
Please adjust the look of [page file] following section 3, "Changing an existing page", of https://github.com/huasheng-labs/huasheng-flows/blob/main/docs/guides/card-design.en.md: change only CSS and interface copy, append new styles at the end of the existing <style>, and leave the DOM structure and scripts alone; in size-sensitive areas change only colour, borders, radii and type size. Skip items that need script changes and list them in your delivery notes. Afterwards click through every interaction on the page and tell me which widths between 600 and 1440px you checked for horizontal overflow.
```

**Hands-on:** when you change one:

- Change only CSS and interface copy (for example removing emoji); leave the DOM structure and scripts alone.
- Add new styles at the end of the existing `<style>` and let them override.
- Interface colours and fills that scripts hardcode as inline styles may be overridden with `!important`. Styles and element sizes inside picture previews are the exception; see “Size-sensitive areas” below.
- When the DOM structure does not match the guide (for example the product name is the main title and the video title is a subtitle), use CSS to adjust size and order to get as close as you can.
- Some items need script changes, such as read-only detection or editing shortcuts. When you only change styles, skip these, list them in your delivery notes and leave them to the Flow's author.
- Afterwards, click through every interaction on the page: editing, switching, expanding, preview playback. Actions that call Flow tools (saving, regenerating) cannot be verified with the page opened alone locally; check that there are no JS errors and that the interface responds, then test them for real in `hs flow dev`.

**Size-sensitive areas**: in some areas `width`, `height` and `flex` are set by scripts or the parent container, and appended CSS overrides can hardly be guaranteed to work at every viewport. Three kinds are known:

- **Sizes written by scripts** (such as the width, height, background colour and radius of a motion graphics preview canvas): change only visual properties such as `border-color`. Do not override `width`, `height`, `background` or other properties the script also writes. An `!important` override cancels the script's assignment, and the preview stops following the motion graphics style.
- **Previews scaled with `transform: scale`** (a 1920px canvas shrunk into a small frame by a fixed factor, such as 0.27×): for narrow screens use `zoom` only on the outer container. Do not change the `transform` factor, or the geometry between canvas and captions breaks.
- **Children in a flex row** (`flex: 1` specimen blocks, value labels and sliders in a parameter row): their width is shared with siblings in the same row. After changing `width`, `min-width` or `flex`, the row can add up to more than its container. This overflow typically appears at medium widths of 600–700px: at 360px the row has already stacked and above 860px there is enough room, so tests at either end miss it.

For these three kinds, change only colours, borders, radii and font sizes, and leave layout properties to the original styles. If you really must change layout, check for horizontal overflow at several widths between 600 and 1440px, not just at 360px.
