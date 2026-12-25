import type { Follow } from './follow'

type CellPicture = {
  node: HTMLElement
  text: string
  /** Cell bounds relative to the scroll container's top-left corner. */
  left: number
  right: number
  top: number
  opacity: number
  isRight: boolean
}

/** Snapshot of table geometry and cell state at a point in time (including mid-transition). */
type TablePicture<T> = {
  /** Outer frame height; `window` is the visible row viewport height (excluding footer). */
  height: number
  window: number
  head: T[]
  rows: T[][]
}

/** Captured table snapshot with cloned ghost elements for cells whose row or column disappears. */
export type Picture = TablePicture<CellPicture & { ghost: HTMLElement }>

/** Delay before row transitions start so the query text begins updating first (all durations in ms). */
const WAIT = 220
const LEAVE = 240
const MOVE = 560
const APPEAR = 300

/** Ease-in curve that starts slowly so the eye can track an individual row. */
const GLIDE = 'cubic-bezier(0.45, 0, 0.15, 1)'

/** Keeps horizontally sliding columns stacked above newly revealed columns. */
const ON_TOP = { zIndex: 1 }

type Parts = {
  frame: HTMLElement
  scroller: HTMLElement
  foot: HTMLElement
  head: HTMLTableRowElement
  /** First header cell, used to measure header height. */
  name: HTMLTableCellElement
  body: HTMLTableSectionElement
}

/** Queries the DOM elements required for FLIP animation, returning `null` to skip animation if any are missing. */
function partsOf(box: HTMLElement): Parts | null {
  const frame = box.querySelector<HTMLElement>('.sheet')
  const scroller = box.querySelector<HTMLElement>('.scroller')
  const foot = box.querySelector<HTMLElement>('.sheet-foot')
  const table = box.querySelector('table')
  const head = table?.tHead?.rows[0]
  const name = head?.cells[0]
  const body = table?.tBodies[0]

  if (!frame || !scroller || !foot || !head || !name || !body) return null

  return { frame, scroller, foot, head, name, body }
}

function measure({ frame, scroller, foot, head, body }: Parts): TablePicture<CellPicture> {
  const corner = scroller.getBoundingClientRect()

  const cells = (row: HTMLTableRowElement) =>
    [...row.cells].map((node): CellPicture => {
      const { left, right, top } = node.getBoundingClientRect()
      const style = getComputedStyle(node)

      return {
        node,
        text: node.textContent,
        left: left - corner.left,
        right: right - corner.left,
        top: top - corner.top,
        opacity: Number(style.opacity),
        isRight: style.textAlign === 'end',
      }
    })

  return {
    height: frame.offsetHeight,
    window: frame.clientHeight - foot.offsetHeight,
    head: cells(head),
    rows: [...body.rows].map(cells),
  }
}

const LOOK = [
  'padding',
  'border-top',
  'background-color',
  'color',
  'font-family',
  'font-size',
  'font-style',
  'font-weight',
  'line-height',
  'text-align',
  'white-space',
  'overflow-wrap',
] as const

function ghostOf({ node, text, left, top, opacity }: CellPicture): HTMLElement {
  const ghost = document.createElement('div')
  const style = getComputedStyle(node)
  for (const name of LOOK) ghost.style.setProperty(name, style.getPropertyValue(name))
  ghost.style.cssText += `position:absolute;left:${left}px;top:${top}px;width:${node.offsetWidth}px;height:${node.offsetHeight}px;opacity:${opacity}`
  ghost.textContent = text

  return ghost
}

/** Captures current table geometry and cell snapshots right before state updates, since React reuses row DOM nodes. */
export function takePicture(box: HTMLElement): Picture | null {
  const parts = partsOf(box)
  if (!parts) return null

  const now = measure(parts)
  const withGhost = (cell: CellPicture) => ({ ...cell, ghost: ghostOf(cell) })

  return { ...now, head: now.head.map(withGhost), rows: now.rows.map((row) => row.map(withGhost)) }
}

/**
 * Animates rows and columns from their previous snapshot into the new table layout, placing ghost clones of removed
 * cells on `layer`.
 *
 * - Persisting rows glide to their new positions, added rows fade in, and removed rows fade out.
 * - `GROUP BY` collapses grouped source rows into their summary row.
 * - Ungrouping fans rows back out from their summary row.
 */
export function moveRows(box: HTMLElement, layer: HTMLElement, before: Picture, plan: Follow): Animation[] {
  const parts = partsOf(box)
  if (!parts) return []

  const now = measure(parts)
  const running: Animation[] = []

  const animate = (node: Element, frames: Keyframe[], delay: number, duration: number, easing = GLIDE) =>
    running.push(node.animate(frames, { delay, duration, easing, fill: 'both' }))

  const isSame = (old: number, target: number) =>
    plan.origins[target]?.isSame === true && plan.origins[target].row === old

  const gathers = plan.targets.some((target, old) => target !== undefined && !isSame(old, target))
  const spreads = plan.origins.some((origin) => origin?.isSame === false)

  // When rows are both removed and retained, let removed rows begin fading before survivors shift.
  const makesRoom = plan.targets.includes(undefined) && plan.origins.some(Boolean)
  const start = WAIT + (makesRoom ? LEAVE * 0.7 : 0)

  const shift = (from: CellPicture, to: CellPicture) => (to.isRight ? from.right - to.right : from.left - to.left)

  /** Fade text color only so cell backgrounds stay solid and rows never show gaps. */
  const write = (node: Element) => animate(node, [{ color: 'transparent' }, {}], start + MOVE * 0.5, APPEAR, 'ease-out')

  if (before.height !== now.height) {
    animate(parts.frame, [{ height: `${before.height}px` }, { height: `${now.height}px` }], start, MOVE)
  }

  now.head.forEach((cell, c) => {
    const old = before.head[plan.columns[c] ?? -1]
    if (!old || gathers || spreads) return write(cell.node)

    const x = shift(old, cell)
    if (x) animate(cell.node, [{ transform: `translateX(${x}px)`, ...ON_TOP }, ON_TOP], start, MOVE)
  })

  now.rows.forEach((row, r) => {
    const origin = plan.origins[r]
    const old = origin && before.rows[origin.row]
    const first = old?.[0]

    row.forEach((cell, c) => {
      if (!old || !first) return animate(cell.node, [{ opacity: 0 }, {}], start + MOVE * 0.4, APPEAR, 'ease-out')
      if (gathers) return write(cell.node)

      const oldCell = old[plan.columns[c] ?? -1]
      const x = oldCell && !spreads ? shift(oldCell, cell) : 0
      const y = first.top - cell.top
      const { opacity } = first

      if (x || y || opacity < 1) {
        const place = x ? ON_TOP : {}
        animate(cell.node, [{ transform: `translate(${x}px, ${y}px)`, opacity, ...place }, place], start, MOVE)
      }

      if (!spreads && oldCell?.text !== cell.text) write(cell.node)
    })
  })

  // Clip row ghosts below the column header so header names remain above scrolling/moving rows.
  const view = document.createElement('div')
  view.style.clipPath = `inset(${parts.name.offsetHeight}px 0 0)`
  layer.replaceChildren(view)

  before.head.forEach(({ ghost }, c) => {
    if (!gathers && !spreads && plan.columns.includes(c)) return

    layer.append(ghost)
    animate(ghost, [{}, { opacity: 0 }], start, LEAVE, 'ease-in')
  })

  animate(view, [{ height: `${before.window}px` }, { height: `${now.window}px` }], start, MOVE)

  before.rows.forEach((row, r) => {
    const target = plan.targets[r]
    const next = target === undefined ? undefined : now.rows[target]
    const first = next?.[0]

    row.forEach((cell, c) => {
      const { ghost } = cell
      const nextCell = next?.[plan.columns.indexOf(c)]
      if (!gathers && !spreads && next && nextCell?.text === cell.text) return

      view.append(ghost)
      if (!first) return animate(ghost, [{}, { opacity: 0 }], WAIT, LEAVE, 'ease-in')
      if (spreads) return animate(ghost, [{}, { opacity: 0 }], start, MOVE * 0.5, 'ease-in')

      const x = nextCell && !gathers ? shift(nextCell, cell) : 0
      const y = first.top - cell.top
      const arrived = { transform: `translate(${x}px, ${y}px)`, opacity: 0 }
      animate(ghost, gathers ? [{}, { opacity: 1, offset: 0.85 }, arrived] : [{}, arrived], start, MOVE)
    })
  })

  return running
}
