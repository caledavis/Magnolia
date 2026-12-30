import { useState, useRef, useCallback, useEffect, useMemo } from 'react'
import { Icon, faXmark } from '../Icon'
import { PaletteGroup, PaletteDivider, PaletteButton } from '../NodePalette'
import { addsToSelection, modKey } from '../../utils/platform'
import {
  resolveDocGraph,
  resolveDocScopes,
  wholeSurveys,
  withoutDoc,
  withoutSurveyPart,
  withSurveyPart,
  type SurveyScopeKind,
  type DocGraphData,
  type DNode,
  type DConn,
  type SetOp,
  type DNodeKind,
  type DocCategory,
  type DocumentFilterState,
  dateSpan,
  newestFirst,
  DEFAULT_RADIUS_KM,
  type GeoMode
} from '../../utils/document-graph'
import { GeoMap } from '../Geo/GeoMap'
import { PlaceSearch } from '../Geo/PlaceSearch'
import type { SurveyEntityRef } from '../../models/types'
import { SurveyScopeLine, chosenIds, combineScopes, ownChoices, mayBeSurveyEntityDrag, parseSurveyEntityDrop, withSurveyEntity, withSurveyIds } from './SurveyScope'
import { useTranslation } from 'react-i18next'
import { t, compareText, formatNumber } from '../../i18n'
import { isLetterKey } from '../../utils/keys'
import { isNotebook } from '../../utils/notes'
import { dropZone } from '../../utils/key-activate'

/** A document category's name (docSelector.category.<category>). */
const categoryLabel = (category: DocCategory): string => t(`docSelector.category.${category}`)

/* ═══════════════════════════════════════════════════
   Exported interfaces (backward-compatible)
   ═══════════════════════════════════════════════════ */

export interface DocumentSelectorSource {
  guid: string
  name: string
  /** Used so the Type filter can scope to surveys (which have no
   *  identifying file extension). */
  sourceType?: string
  /** For Location boxes. */
  location?: import('../../models/types').GeoLocation
}

export interface DocumentSelectorTag {
  guid: string
  name: string
  categoryGuid?: string
  value?: string
}

export interface DocumentSelectorCategory {
  guid: string
  name: string
  type?: 'text' | 'date' | 'numeric' | 'list'
  listOptions?: string[]
}

export interface DocumentSelectorFolder {
  guid: string
  name: string
  parentGuid: string | null
  /** A notebook dropped on the canvas brings its notes. */
  kind?: 'notebook'
}

// DocumentFilterState and emptyDocumentFilter live in ../../utils/document-graph
// (no React, so tests and reports can use them); re-exported here.
export { emptyDocumentFilter, type DocumentFilterState } from '../../utils/document-graph'

/* ═══════════════════════════════════════════════════
   Node graph types
   ═══════════════════════════════════════════════════ */

// DNodeKind, SetOp, DNode, DConn now live in ../../utils/document-graph
// (imported above) so the query engine can resolve the same graph.

type DragState =
  | null
  | { t: 'node'; id: string; ox: number; oy: number }
  | { t: 'wire'; fromId: string }
  | { t: 'marquee'; sx: number; sy: number; cx: number; cy: number }

/* ═══════════════════════════════════════════════════
   Module-level context for nodeH (set by DocumentSelector component)
   ═══════════════════════════════════════════════════ */
let _ctxTags: DocumentSelectorTag[] = []
let _ctxCategories: DocumentSelectorCategory[] = []
/** Each note's notebook. */
let _ctxNotebookOf = new Map<string, DocumentSelectorFolder>()

/* ═══════════════════════════════════════════════════
   Constants
   ═══════════════════════════════════════════════════ */

const DOCS_W = 150
const TAG_W = 160
const TYPE_W = 120
const FOLDER_W = 160
const LOCATION_W = 200
/** A Location box's map preview. */
const GEO_MAP_H = 96
const ALL_W = 110
const OP_W = 110
const RESULT_W = 100
const PORT_R = 6
const SLOT_H = 22
const HDR_H = 24
const DOC_LINE_H = 16
const MAX_VISIBLE_DOCS = 4
const DROP_ZONE_H = 22
const RESULT_H = 36
const LABEL_H = 20
const ADD_BTN_H = 20
const CANVAS_H = 300

const KIND_COLOR: Record<DNodeKind, string> = {
  docs: '#3b82f6',
  tag: '#8b5cf6',
  type: '#f59e0b',
  folder: '#0ea5e9',
  location: '#e11d48',
  allDocs: '#10b981',
  setOp: '#6366f1',
  result: '#8b5cf6'
}

const kindLabel = (kind: DNodeKind): string => t(`docSelector.kind.${kind}`)

const SET_OP_COLOR: Record<SetOp, string> = {
  union: '#10b981',
  intersect: '#6366f1',
  subtract: '#f43f5e'
}

const setOpTooltip = (op: SetOp): string => t(`docSelector.op.${op}`)

const kindTooltip = (kind: DNodeKind): string => t(`docSelector.tip.${kind}`)

/** A Location box's name: what it matches. */
function locationNodeName(n: DNode): string {
  const mode = n.geoMode ?? 'inside'
  if (mode === 'has') return t('geo.node.has')
  if (mode === 'none') return t('geo.node.none')
  if (!n.geoPlace) return kindLabel('location')
  const place = n.geoPlace.name.split(',')[0]
  return mode === 'within'
    ? t('geo.node.withinName', { km: formatNumber(n.geoRadiusKm ?? DEFAULT_RADIUS_KM), place })
    : t('geo.node.insideName', { place })
}

/* ═══════════════════════════════════════════════════
   Helpers
   ═══════════════════════════════════════════════════ */

let _uid = 1
const uid = () => `dn${_uid++}`

function advanceUidPast(nodes: DNode[], conns: DConn[]): void {
  let max = 0
  for (const n of nodes) {
    const m = n.id.match(/^dn(\d+)$/)
    if (m) max = Math.max(max, parseInt(m[1], 10))
  }
  for (const c of conns) {
    const m = c.id.match(/^dn(\d+)$/)
    if (m) max = Math.max(max, parseInt(m[1], 10))
  }
  if (max >= _uid) _uid = max + 1
}

/**
 * Draw a graph for a filter saved without one, so it selects what it did.
 * What a flat filter means depends on where it was saved:
 * - 'intersect', a query's (one made by clicking a number in an analysis,
 *   or saved before graphs): the query engine applies its parts together,
 *   its documents AND any of its tags AND any of its folders AND not its
 *   excluded tags. Each part is a group (several tags or folders joined by
 *   union; all documents less the excluded tags), and the groups are
 *   intersected.
 * - 'union', an analysis tool's (saved before graphs): its documents,
 *   tags and folders add up (see resolveFilteredSources), less the
 *   excluded tags.
 */
export function graphFromFilter(
  filter: DocumentFilterState,
  tags: DocumentSelectorTag[],
  combine: 'intersect' | 'union' = 'intersect'
): { nodes: DNode[]; conns: DConn[] } | null {
  const sourceGuids = filter.sourceGuids ?? []
  const tagGuids = filter.tagGuids ?? []
  const excludeGuids = filter.tagExcludeGuids ?? []
  const folderGuids = filter.folderGuids ?? []
  if (sourceGuids.length === 0 && tagGuids.length === 0 && excludeGuids.length === 0 && folderGuids.length === 0) return null

  const nodes: DNode[] = []
  const conns: DConn[] = []
  const COL_SOURCES = 30   // leaves: documents, tags, folders, all documents
  const COL_GROUP = 240    // union of several tags or folders; the subtraction
  const COL_SUBTRACT = 420 // the subtraction, after a union of excluded tags
  const COL_COMBINE = 580  // intersect of the groups
  const ROW_GAP = 90
  let row = 0
  const leaf = (node: Omit<DNode, 'id' | 'x' | 'y'>): DNode => {
    const n: DNode = { ...node, id: uid(), x: COL_SOURCES, y: 30 + row++ * ROW_GAP } as DNode
    nodes.push(n)
    return n
  }
  const tagLeaf = (tagGuid: string): DNode => {
    const tag = tags.find((t) => t.guid === tagGuid)
    return leaf({ kind: 'tag', tagCategoryGuid: tag?.categoryGuid, tagGuid, tagName: tag?.value || tag?.name || t('common.tag') })
  }
  const op = (inputs: DNode[], setOp: SetOp, x: number): DNode => {
    const ys = inputs.map((n) => n.y)
    const n: DNode = { id: uid(), kind: 'setOp', x, y: (Math.min(...ys) + Math.max(...ys)) / 2, setOps: Array(inputs.length - 1).fill(setOp) }
    nodes.push(n)
    inputs.forEach((input, i) => conns.push({ id: uid(), from: input.id, to: n.id, toPort: i }))
    return n
  }
  /** One node standing for several: the node itself, or their union. */
  const anyOf = (leaves: DNode[]): DNode => (leaves.length === 1 ? leaves[0] : op(leaves, 'union', COL_GROUP))

  let last: DNode
  if (combine === 'intersect') {
    const groups: DNode[] = []
    if (sourceGuids.length > 0) groups.push(leaf({ kind: 'docs', docGuids: [...sourceGuids] }))
    if (tagGuids.length > 0) groups.push(anyOf(tagGuids.map(tagLeaf)))
    if (folderGuids.length > 0) groups.push(anyOf(folderGuids.map((folderGuid) => leaf({ kind: 'folder', folderGuid }))))
    if (excludeGuids.length > 0) {
      const all = leaf({ kind: 'allDocs' })
      const excluded = excludeGuids.map(tagLeaf)
      groups.push(op([all, anyOf(excluded)], 'subtract', excluded.length > 1 ? COL_SUBTRACT : COL_GROUP))
    }
    last = groups.length === 1 ? groups[0] : op(groups, 'intersect', COL_COMBINE)
  } else {
    const included: DNode[] = []
    if (sourceGuids.length > 0) included.push(leaf({ kind: 'docs', docGuids: [...sourceGuids] }))
    included.push(...tagGuids.map(tagLeaf))
    included.push(...folderGuids.map((folderGuid) => leaf({ kind: 'folder', folderGuid })))
    if (excludeGuids.length === 0) {
      last = anyOf(included)
    } else {
      const from = included.length > 0 ? anyOf(included) : leaf({ kind: 'allDocs' })
      const excluded = excludeGuids.map(tagLeaf)
      const minus = excluded.length === 1 ? excluded[0] : op(excluded, 'union', COL_GROUP)
      last = op([from, minus], 'subtract', included.length > 1 || excluded.length > 1 ? COL_SUBTRACT : COL_GROUP)
    }
  }
  const resultX = Math.max(COL_SUBTRACT, last.x + nodeW(last) + 120)
  nodes.push({ id: 'result', kind: 'result', x: resultX, y: last.y })
  conns.push({ id: uid(), from: last.id, to: 'result', toPort: 0 })
  return { nodes, conns }
}

/**
 * Clamp pan so content always stays substantially visible.
 * At least half the viewport (or half the content, whichever is smaller)
 * must overlap with the content bounding box.
 */
function clampPan<N extends { x: number; y: number }>(
  nx: number, ny: number,
  nodes: N[],
  el: HTMLElement,
  getW: (n: N) => number,
  getH: (n: N) => number
): { x: number; y: number } {
  if (nodes.length === 0) return { x: nx, y: ny }
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
  for (const n of nodes) {
    minX = Math.min(minX, n.x)
    minY = Math.min(minY, n.y)
    maxX = Math.max(maxX, n.x + getW(n))
    maxY = Math.max(maxY, n.y + getH(n))
  }
  const pad = 60
  minX -= pad; minY -= pad; maxX += pad; maxY += pad
  const cw = el.clientWidth
  const ch = el.clientHeight
  // Content in screen-space: [minX + pan.x .. maxX + pan.x]
  // Require: maxX + pan.x >= cw * 0.25  (content right edge can't go too far left)
  //          minX + pan.x <= cw * 0.75  (content left edge can't go too far right)
  const clampedX = Math.max(cw * 0.25 - maxX, Math.min(cw * 0.75 - minX, nx))
  const clampedY = Math.max(ch * 0.25 - maxY, Math.min(ch * 0.75 - minY, ny))
  return { x: clampedX, y: clampedY }
}

function nodeW(n: DNode): number {
  switch (n.kind) {
    case 'docs': return DOCS_W
    case 'tag': return TAG_W
    case 'type': return TYPE_W
    case 'folder': return FOLDER_W
    case 'location': return LOCATION_W
    case 'allDocs': return ALL_W
    case 'setOp': return OP_W
    case 'result': return RESULT_W
    default: return OP_W
  }
}

/** A line of a Documents box: a document; a notebook, with those of its
 *  notes that are in the box beneath it; or beneath its survey, a question
 *  or respondent it's limited to. */
interface BoxLine {
  guid: string
  kind: 'document' | 'notebook' | 'note' | SurveyScopeKind
  /** The question's or respondent's. */
  id?: string
}
function boxLines(n: DNode): BoxLine[] {
  const guids = n.docGuids ?? []
  const listed = new Set<string>()
  return guids.flatMap((guid): BoxLine[] => {
    const notebook = _ctxNotebookOf.get(guid)
    if (notebook) {
      if (listed.has(notebook.guid)) return []
      listed.add(notebook.guid)
      return [
        { guid: notebook.guid, kind: 'notebook' },
        ...guids.filter((g) => _ctxNotebookOf.get(g) === notebook).map((g): BoxLine => ({ guid: g, kind: 'note' }))
      ]
    }
    return [
      { guid, kind: 'document' },
      ...(['questions', 'respondents'] as const).flatMap((kind) => (n.surveyParts?.[guid]?.[kind] ?? []).map((id): BoxLine => ({ guid, kind, id })))
    ]
  })
}
const isNested = (line: BoxLine): boolean => line.kind !== 'document' && line.kind !== 'notebook'

function docsNodeH(n: DNode): number {
  const count = boxLines(n).length
  const lines = Math.min(count, MAX_VISIBLE_DOCS)
  const moreH = count > MAX_VISIBLE_DOCS ? 14 : 0
  return HDR_H + lines * DOC_LINE_H + moreH + DROP_ZONE_H
}

function setOpSlotCount(n: DNode): number {
  return (n.setOps?.length ?? 1) + 1
}

function inputSlots(n: DNode): number {
  if (n.kind === 'docs' || n.kind === 'tag' || n.kind === 'type' || n.kind === 'folder' || n.kind === 'location' || n.kind === 'allDocs') return 0
  if (n.kind === 'result') return 1
  if (n.kind === 'setOp') return setOpSlotCount(n)
  return 0
}

function tagNodeH(n: DNode): number {
  let h = HDR_H + 4 // header + container bottom padding
  h += 22 // category select (~20px + 2px breathing room)

  // Determine whether the mode picker is visible, matching the render logic
  const tags = _ctxTags
  const categories = _ctxCategories
  let showModePicker = false
  const uncatTags = tags.filter((t) => !t.categoryGuid)
  const effectiveCatGuid = n.tagCategoryGuid
    || (uncatTags.length === 0 && categories.length > 0 ? categories[0].guid : undefined)
  if (effectiveCatGuid) {
    const catTags = tags.filter((t) => t.categoryGuid === effectiveCatGuid)
    const cat = categories.find((c) => c.guid === effectiveCatGuid)
    const allValues = catTags.map((t) => t.value).filter(Boolean) as string[]
    const isDateCat = cat?.type === 'date' || (allValues.length > 0 && allValues.every((v) => !isNaN(new Date(v.split('/').reverse().join('-')).getTime())))
    const isNumCat = cat?.type === 'numeric' || (!isDateCat && allValues.length > 0 && allValues.every((v) => !isNaN(parseFloat(v))))
    showModePicker = (isDateCat || isNumCat) && catTags.length > (isDateCat ? 0 : 1)
  } else if (n.betweenMode !== undefined) {
    // Fallback: use betweenMode as a hint
    showModePicker = true
  }

  if (showModePicker) h += 22 // marginTop 3 + mode button row (~16px + 3px)
  h += 24 // marginTop 3 + value 1 select (~20px)
  if (n.betweenMode === 'between' || n.betweenMode === 'not-between') {
    h += 16 // "and" label (marginTop 2 + lineHeight 12)
    h += 24 // marginTop 2 + value 2 select (~20px)
  }
  return h
}

/** A Location box: its mode; for Inside and Within, the search, then the
 *  place and its map once one is chosen, and Within's distance. */
function locationNodeH(n: DNode): number {
  const mode = n.geoMode ?? 'inside'
  let h = HDR_H + 22 // header, mode menu (and the bottom padding)
  if (mode === 'inside' || mode === 'within') {
    h += 20 // search box
    if (n.geoPlace) h += 16 + GEO_MAP_H + 2 // its name, its map
    if (mode === 'within') h += 20 // distance
  }
  return h
}

function nodeH(n: DNode): number {
  if (n.kind === 'docs') return docsNodeH(n)
  if (n.kind === 'tag') return tagNodeH(n)
  if (n.kind === 'type') return HDR_H + 26
  if (n.kind === 'folder') return HDR_H + 26
  if (n.kind === 'location') return locationNodeH(n)
  if (n.kind === 'allDocs') return 34
  if (n.kind === 'result') return RESULT_H
  if (n.kind === 'setOp') {
    const slots = setOpSlotCount(n)
    const ops = slots - 1
    return HDR_H + slots * SLOT_H + ops * LABEL_H + ADD_BTN_H + 6
  }
  return HDR_H
}

function outPortXY(n: DNode): [number, number] {
  return [n.x + nodeW(n), n.y + nodeH(n) / 2]
}

function inPortXY(n: DNode, i: number): [number, number] {
  if (n.kind === 'result') return [n.x, n.y + nodeH(n) / 2]
  if (n.kind === 'setOp') {
    return [n.x, n.y + HDR_H + i * (SLOT_H + LABEL_H) + SLOT_H / 2]
  }
  return [n.x, n.y + HDR_H + i * SLOT_H + SLOT_H / 2]
}

function bezPath(x1: number, y1: number, x2: number, y2: number): string {
  const d = Math.max(Math.abs(x2 - x1) * 0.4, 40)
  return `M${x1},${y1} C${x1 + d},${y1} ${x2 - d},${y2} ${x2},${y2}`
}

function wouldCycle(fromId: string, toId: string, cc: DConn[]): boolean {
  const visited = new Set<string>()
  const q = [toId]
  while (q.length) {
    const cur = q.pop()!
    if (cur === fromId) return true
    if (visited.has(cur)) continue
    visited.add(cur)
    for (const c of cc) if (c.from === cur) q.push(c.to)
  }
  return false
}

/* ═══════════════════════════════════════════════════
   Component
   ═══════════════════════════════════════════════════ */

/**
 * Collect the tag guids referenced by tag nodes feeding the Result,
 * split into include vs exclude by graph polarity. The graph already
 * flattens to a document set (resolveGraph); these tag guids are emitted
 * alongside so downstream can apply cell-precise survey scoping (a tag
 * node that pulled a survey in via a respondent then narrows to that
 * respondent's cells). Polarity starts at 'include' from the Result and
 * flips through each 'subtract' input of a setOp.
 */
function collectFilterTags(nodes: DNode[], conns: DConn[]): { include: string[]; exclude: string[] } {
  const include = new Set<string>()
  const exclude = new Set<string>()
  const res = nodes.find((n) => n.kind === 'result')
  const inp = res ? conns.find((c) => c.to === res.id) : undefined
  if (!inp) return { include: [], exclude: [] }
  const visited = new Set<string>()
  const walk = (id: string, polarity: 'inc' | 'exc'): void => {
    if (visited.has(id)) return
    visited.add(id)
    const n = nodes.find((nd) => nd.id === id)
    if (!n) return
    if (n.kind === 'tag') {
      const target = polarity === 'inc' ? include : exclude
      if (n.tagGuid) target.add(n.tagGuid)
      if (n.tagGuid2) target.add(n.tagGuid2)
      return
    }
    if (n.kind === 'setOp') {
      const ops = n.setOps ?? ['union']
      const ins = conns.filter((c) => c.to === id).sort((a, b) => a.toPort - b.toPort)
      ins.forEach((c, idx) => {
        let p = polarity
        if (idx >= 1 && (ops[idx - 1] ?? 'union') === 'subtract') {
          p = polarity === 'inc' ? 'exc' : 'inc'
        }
        walk(c.from, p)
      })
    }
    // docs / type / folder / allDocs aren't tags — ignored here.
  }
  walk(inp.from, 'inc')
  return { include: [...include], exclude: [...exclude] }
}

/** Items for the scope breakdown list, capping long lists with a
 *  trailing "+N more" so a big respondent group doesn't flood the panel. */
function scopeListItems(items: string[], max = 50): string[] {
  if (items.length <= max) return items
  return [...items.slice(0, max), t('docSelector.more', { count: items.length - max })]
}

interface Props {
  /** What a filter saved without a graph means (see graphFromFilter):
   *  a query's parts apply together; an analysis tool's add up. */
  flatFilter: 'intersect' | 'union'
  sources: DocumentSelectorSource[]
  tags: DocumentSelectorTag[]
  categories: DocumentSelectorCategory[]
  folders: DocumentSelectorFolder[]
  /** Map of source guid → folder guid. Required for the Folder input
   *  to resolve which documents live inside the chosen folder. */
  sourceFolder?: Record<string, string>
  tagMembers?: Record<string, string[]>
  /** Survey respondent/question tag membership (tag guid → entity refs).
   *  Lets a tag node pull in surveys tagged only via a respondent or
   *  question, so cell-precise scoping survives downstream. */
  respondentTagMembers?: Record<string, import('../../models/types').SurveyEntityRef[]>
  questionTagMembers?: Record<string, import('../../models/types').SurveyEntityRef[]>
  /** Per survey source: respondent id → name, question id → text. Lets
   *  the Selected Documents list name the respondents/questions a tag
   *  filter targets inside a survey. */
  surveyEntityLabels?: Record<string, { respondents: Record<string, string>; questions: Record<string, string> }>
  filter: DocumentFilterState
  onChange: (filter: DocumentFilterState) => void
}

/** Documents being dragged, or a folder that may be a notebook (which one
 *  can only be read on drop). */
const isDocsDrag = (e: React.DragEvent): boolean =>
  ['application/x-magnolia-docs', 'application/x-magnolia-doc', 'application/x-magnolia-doc-reorder', 'application/x-magnolia-folder']
    .some((type) => e.dataTransfer.types.includes(type))

/** One object, so the graph's data isn't new on every render. */
const NO_LABELS: NonNullable<Props['surveyEntityLabels']> = {}

export function DocumentSelector({
  sources, tags, categories, folders, sourceFolder = {}, tagMembers = {},
  respondentTagMembers = {}, questionTagMembers = {}, surveyEntityLabels = NO_LABELS, filter, onChange, flatFilter
}: Props) {
  const { t } = useTranslation()
  const canvasRef = useRef<HTMLDivElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  // A box's menu (right-click or Shift+F10): connect, disconnect, delete.
  const [nodeMenu, setNodeMenu] = useState<{ id: string; x: number; y: number } | null>(null)
  /** A box's name, as it reads on the canvas (menus, screen readers). */
  const nodeName = (n: DNode): string => {
    if (n.kind === 'docs') return t('queryDesc.docs', { count: n.docGuids?.length || 0 })
    if (n.kind === 'tag') return n.tagName || t('common.tag')
    if (n.kind === 'type') return n.typeExt ? categoryLabel(n.typeExt as DocCategory) : kindLabel('type')
    if (n.kind === 'folder') return folders.find((f) => f.guid === n.folderGuid)?.name || kindLabel('folder')
    if (n.kind === 'location') return locationNodeName(n)
    if (n.kind === 'setOp') {
      const op = n.setOps?.find((o) => o != null)
      return op ? `${kindLabel('setOp')} — ${setOpTooltip(op)}` : kindLabel('setOp')
    }
    return kindLabel(n.kind)
  }
  const wireRef = useRef<SVGPathElement>(null)
  const notebookOf = useMemo(() => {
    const notebooks = new Map(folders.filter(isNotebook).map((f) => [f.guid, f]))
    return new Map(Object.entries(sourceFolder).flatMap(([guid, folder]) => {
      const notebook = notebooks.get(folder)
      return notebook ? [[guid, notebook] as const] : []
    }))
  }, [folders, sourceFolder])
  // Update module-level context so nodeH can compute accurate tag node heights
  _ctxTags = tags
  _ctxCategories = categories
  _ctxNotebookOf = notebookOf

  // Bundle the data the shared resolver needs, rebuilt when any input
  // changes. Used by both resolve sites below (and the same shape the query
  // store builds when it re-resolves a saved filter live).
  const docGraphData = useMemo<DocGraphData>(
    () => ({ sources, tags, tagMembers, folders, sourceFolder, respondentTagMembers, questionTagMembers, surveyEntities: surveyEntityLabels }),
    [sources, tags, tagMembers, folders, sourceFolder, respondentTagMembers, questionTagMembers, surveyEntityLabels]
  )

  // Initialize graph from saved filter, synthesize from arrays, or default
  const computedGraph = useRef((() => {
    if (filter.graph) {
      advanceUidPast(filter.graph.nodes, filter.graph.conns)
      return filter.graph
    }
    // Synthesize graph from flat sourceGuids/tagGuids when no graph is persisted
    const synth = graphFromFilter(filter, tags, flatFilter)
    if (synth) {
      advanceUidPast(synth.nodes, synth.conns)
      return synth
    }
    return null
  })())

  const defaultGraph = useRef<{ nodes: DNode[]; conns: DConn[] } | null>(null)
  const [nodes, setNodes] = useState<DNode[]>(
    () => {
      if (computedGraph.current?.nodes) return computedGraph.current.nodes as DNode[]
      const allDocsId = uid()
      const ns: DNode[] = [
        { id: allDocsId, kind: 'allDocs', x: 120, y: 130 } as DNode,
        { id: 'result', kind: 'result', x: 520, y: 130 } as DNode
      ]
      const cs: DConn[] = [
        { id: uid(), from: allDocsId, to: 'result', toPort: 0 }
      ]
      defaultGraph.current = { nodes: ns, conns: cs }
      return ns
    }
  )
  const [conns, setConns] = useState<DConn[]>(
    () => {
      if (computedGraph.current?.conns) return computedGraph.current.conns as DConn[]
      return defaultGraph.current?.conns ?? []
    }
  )
  // What the boxes limit surveys to, and the checklists' own choices.
  const boxScopes = useMemo(() => resolveDocScopes(nodes, conns, docGraphData), [nodes, conns, docGraphData])
  const [questionScope, setQuestionScope] = useState<SurveyEntityRef[]>(() => ownChoices(filter.questionScope ?? [], boxScopes.questions))
  const [respondentScope, setRespondentScope] = useState<SurveyEntityRef[]>(() => ownChoices(filter.respondentScope ?? [], boxScopes.respondents))
  const [selNodes, setSelNodes] = useState<Set<string>>(new Set())
  const [selConn, setSelConn] = useState<string | null>(null)
  const [marqueeRect, setMarqueeRect] = useState<{ x: number; y: number; w: number; h: number } | null>(null)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const panRef = useRef(pan)
  panRef.current = pan

  const dragRef = useRef<DragState>(null)
  const nodesRef = useRef(nodes)
  nodesRef.current = nodes
  const connsRef = useRef(conns)
  connsRef.current = conns

  /* --- canvas coords (adjusted for pan) --- */
  const cpos = useCallback(
    (e: MouseEvent | React.MouseEvent): [number, number] => {
      const r = canvasRef.current?.getBoundingClientRect()
      return r ? [e.clientX - r.left - panRef.current.x, e.clientY - r.top - panRef.current.y] : [0, 0]
    },
    []
  )

  /* --- drag helpers --- */
  const setDrag = useCallback((d: DragState) => {
    dragRef.current = d
    if (wireRef.current) {
      wireRef.current.style.display = d?.t === 'wire' ? '' : 'none'
    }
    if (d?.t !== 'marquee') setMarqueeRect(null)
  }, [])

  const updateWire = useCallback(
    (mx: number, my: number) => {
      const d = dragRef.current
      if (!d || d.t !== 'wire' || !wireRef.current) return
      const fn = nodesRef.current.find((n) => n.id === d.fromId)
      if (!fn) return
      const [x1, y1] = outPortXY(fn)
      wireRef.current.setAttribute('d', bezPath(x1, y1, mx, my))
      wireRef.current.style.display = ''
    },
    []
  )

  /* --- add nodes --- */
  const addNode = useCallback((kind: DNodeKind, extra?: Partial<DNode>) => {
    setNodes((p) => [
      ...p,
      {
        id: uid(),
        kind,
        x: -panRef.current.x + 40 + Math.random() * 80,
        y: -panRef.current.y + 30 + ((p.length * 50) % 240),
        ...(kind === 'setOp' ? { setOps: [undefined] } : {}),
        ...extra
      }
    ])
  }, [])

  /* --- delete --- */
  const doDelete = useCallback(() => {
    if (selConn) {
      setConns((p) => p.filter((c) => c.id !== selConn))
      setSelConn(null)
    } else if (selNodes.size > 0) {
      const toDelete = new Set(selNodes)
      toDelete.delete('result')
      if (toDelete.size === 0) return
      setConns((p) => p.filter((c) => !toDelete.has(c.from) && !toDelete.has(c.to)))
      setNodes((p) => p.filter((n) => !toDelete.has(n.id)))
      setSelNodes(new Set())
    }
  }, [selNodes, selConn])

  /* --- copy/paste --- */
  const doCopy = useCallback(() => {
    if (selNodes.size === 0) return
    const copyNodes = nodesRef.current.filter((n) => selNodes.has(n.id) && n.kind !== 'result')
    if (copyNodes.length === 0) return
    const copyNodeIds = new Set(copyNodes.map((n) => n.id))
    const copyConns = connsRef.current.filter((c) => copyNodeIds.has(c.from) && copyNodeIds.has(c.to))
    const payload = JSON.stringify({ _magnoliaDocNodes: true, nodes: copyNodes, conns: copyConns })
    navigator.clipboard.writeText(payload).catch(() => {})
  }, [selNodes])

  const doPaste = useCallback(() => {
    navigator.clipboard.readText().then((text) => {
      try {
        const data = JSON.parse(text)
        if (!data._magnoliaDocNodes || !Array.isArray(data.nodes)) return
        const pastedNodes = data.nodes as DNode[]
        const pastedConns = data.conns as DConn[]
        if (pastedNodes.length === 0) return
        const idMap = new Map<string, string>()
        for (const n of pastedNodes) idMap.set(n.id, uid())
        const newNodes = pastedNodes.map((n) => ({ ...n, id: idMap.get(n.id)!, x: n.x + 30, y: n.y + 30 }))
        const newConns = pastedConns
          .filter((c) => idMap.has(c.from) && idMap.has(c.to))
          .map((c) => ({ ...c, id: uid(), from: idMap.get(c.from)!, to: idMap.get(c.to)! }))
        setNodes((p) => [...p, ...newNodes])
        setConns((p) => [...p, ...newConns])
        setSelNodes(new Set(newNodes.map((n) => n.id)))
      } catch { /* ignore */ }
    }).catch(() => {})
  }, [])

  useEffect(() => {
    const h = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName
      // Don't swallow Delete/Backspace from any editable element — incl.
      // contentEditable (TipTap rich-text editors), or this window-level
      // handler steals the key from those editors app-wide.
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || (e.target as HTMLElement).isContentEditable) return
      // Only while the keyboard is in the selector (not in a pane beside it).
      const active = document.activeElement
      if (active && active !== document.body && !rootRef.current?.contains(active)) return
      if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); doDelete() }
      if ((e.metaKey || e.ctrlKey) && isLetterKey(e, 'c')) doCopy()
      if ((e.metaKey || e.ctrlKey) && isLetterKey(e, 'v')) doPaste()
      if ((e.metaKey || e.ctrlKey) && isLetterKey(e, 'a')) {
        e.preventDefault()
        setSelNodes(new Set(nodesRef.current.map((n) => n.id)))
      }
    }
    window.addEventListener('keydown', h)
    return () => window.removeEventListener('keydown', h)
  }, [doDelete, doCopy, doPaste])

  /* --- wheel to pan (clamped so content stays visible) --- */
  useEffect(() => {
    const el = canvasRef.current
    if (!el) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      setPan((p) => {
        const next = clampPan(p.x - e.deltaX, p.y - e.deltaY, nodesRef.current, el, nodeW, nodeH)
        return next
      })
    }
    el.addEventListener('wheel', onWheel, { passive: false })
    return () => el.removeEventListener('wheel', onWheel)
  }, [])

  const handleCentre = useCallback(() => {
    const ns = nodesRef.current
    const el = canvasRef.current
    if (ns.length === 0 || !el) { setPan({ x: 0, y: 0 }); return }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity
    for (const n of ns) {
      minX = Math.min(minX, n.x)
      minY = Math.min(minY, n.y)
      maxX = Math.max(maxX, n.x + nodeW(n))
      maxY = Math.max(maxY, n.y + nodeH(n))
    }
    const cx = (minX + maxX) / 2
    const cy = (minY + maxY) / 2
    setPan({ x: el.clientWidth / 2 - cx, y: el.clientHeight / 2 - cy })
  }, [])

  // Auto-centre on mount so a loaded selector graph (e.g. one
  // resolved from a saved document filter) appears centred in the
  // canvas instead of stuck in the top-left corner.
  useEffect(() => {
    handleCentre()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  /* --- notify parent --- */
  // The parent's onChange, latest: the effect below reports a new filter
  // when the graph or its data changes, not whenever the parent re-renders
  // with a fresh callback.
  const onChangeRef = useRef(onChange)
  useEffect(() => { onChangeRef.current = onChange })

  useEffect(() => {
    const resolved = resolveDocGraph(nodes, conns, docGraphData)
    // Emit the tag guids the graph used (include/exclude) alongside the
    // resolved document set, so downstream can apply cell-precise survey
    // scoping. sourceGuids already includes surveys pulled in by a
    // respondent/question tag (walkNode), and tagGuids narrows them to
    // the matching cells.
    const { include, exclude } = collectFilterTags(nodes, conns)
    // Choices for a survey that has left the selection are dropped. Empty
    // scopes are left out, so a filter saved before they existed still
    // compares equal (dirty tracking compares JSON).
    const selected = new Set(resolved)
    const inSelection = (scope: SurveyEntityRef[]) => {
      const kept = scope.filter((r) => selected.has(r.sourceGuid))
      return kept.length > 0 ? kept : undefined
    }
    const newFilter: DocumentFilterState = {
      sourceGuids: resolved,
      tagGuids: include,
      tagExcludeGuids: exclude,
      folderGuids: [],
      typeInclude: [],
      typeExclude: [],
      graph: { nodes, conns },
      questionScope: inSelection(combineScopes(boxScopes.questions, questionScope)),
      respondentScope: inSelection(combineScopes(boxScopes.respondents, respondentScope))
    }
    onChangeRef.current(newFilter)
  }, [nodes, conns, docGraphData, boxScopes, questionScope, respondentScope])

  /* --- survey questions & respondents --- */
  const setSurveyScope = useCallback((kind: 'questions' | 'respondents', surveyGuid: string, ids: string[]) => {
    const set = kind === 'questions' ? setQuestionScope : setRespondentScope
    set((p) => withSurveyIds(p, surveyGuid, ids))
  }, [])

  /** Put a question or respondent in a Documents box: one that's there, or
   *  a new one. */
  const addSurveyPart = useCallback((kind: SurveyScopeKind, ref: SurveyEntityRef, to: { nodeId: string } | { x: number; y: number }) => {
    if ('nodeId' in to) setNodes((p) => p.map((n) => (n.id === to.nodeId ? withSurveyPart(n, kind, ref) : n)))
    else setNodes((p) => [...p, withSurveyPart({ id: uid(), kind: 'docs', ...to, docGuids: [] }, kind, ref)])
    // Ticked too, if its survey has only some ticked.
    const set = kind === 'questions' ? setQuestionScope : setRespondentScope
    set((p) => (chosenIds(p, ref.sourceGuid).size > 0 ? withSurveyEntity(p, ref) : p))
  }, [])

  // A question or respondent dropped beside the canvas is chosen for its
  // survey, as in its checklist, or put in the box that limits it. If the
  // survey isn't selected, it gets a box.
  const handleSurveyEntityDrop = (e: React.DragEvent) => {
    const dropped = parseSurveyEntityDrop(e)
    if (!dropped) return
    e.preventDefault()
    const { kind, ref } = dropped
    const box = nodes.find((n) => n.surveyParts?.[ref.sourceGuid])
    if (box) addSurveyPart(kind, ref, { nodeId: box.id })
    else if (!resolvedGuids.includes(ref.sourceGuid)) addSurveyPart(kind, ref, { x: 60 - pan.x, y: 40 - pan.y })
    else (kind === 'questions' ? setQuestionScope : setRespondentScope)((p) => withSurveyEntity(p, ref))
  }

  /* --- document-level mouse handlers --- */
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const d = dragRef.current
      if (!d) return
      const [mx, my] = cpos(e)

      if (d.t === 'node') {
        if (selNodes.size > 1 && selNodes.has(d.id)) {
          const dn = nodesRef.current.find((n) => n.id === d.id)!
          const dx = mx - d.ox - dn.x
          const dy = my - d.oy - dn.y
          setNodes((p) => p.map((n) => selNodes.has(n.id) ? { ...n, x: n.x + dx, y: n.y + dy } : n))
        } else {
          setNodes((p) => p.map((n) => n.id === d.id ? { ...n, x: mx - d.ox, y: my - d.oy } : n))
        }
      } else if (d.t === 'wire') {
        updateWire(mx, my)
      } else if (d.t === 'marquee') {
        dragRef.current = { ...d, cx: mx, cy: my }
        const x1 = Math.min(d.sx, mx), y1 = Math.min(d.sy, my)
        const x2 = Math.max(d.sx, mx), y2 = Math.max(d.sy, my)
        setMarqueeRect({ x: x1, y: y1, w: x2 - x1, h: y2 - y1 })
        // Live-preview selection
        const hit = new Set<string>()
        for (const n of nodesRef.current) {
          if (n.x < x2 && n.x + nodeW(n) > x1 && n.y < y2 && n.y + nodeH(n) > y1) hit.add(n.id)
        }
        setSelNodes(hit)
      }
    }

    const onUp = (e: MouseEvent) => {
      const d = dragRef.current
      if (!d) return

      if (d.t === 'wire') {
        const [mx, my] = cpos(e)
        for (const n of nodesRef.current) {
          if (n.kind === 'docs' || n.kind === 'tag' || n.kind === 'type' || n.kind === 'folder' || n.kind === 'location' || n.kind === 'allDocs' || n.id === d.fromId) continue
          const ic = inputSlots(n)
          for (let i = 0; i < ic; i++) {
            const [px, py] = inPortXY(n, i)
            if (Math.hypot(mx - px, my - py) < 18) {
              if (wouldCycle(d.fromId, n.id, connsRef.current)) break
              const cleaned = connsRef.current.filter((c) => !(c.to === n.id && c.toPort === i))
              setConns([...cleaned, { id: uid(), from: d.fromId, to: n.id, toPort: i }])
              setDrag(null)
              return
            }
          }
        }
      } else if (d.t === 'marquee') {
        const x1 = Math.min(d.sx, d.cx), y1 = Math.min(d.sy, d.cy)
        const x2 = Math.max(d.sx, d.cx), y2 = Math.max(d.sy, d.cy)
        const hit = new Set<string>()
        for (const n of nodesRef.current) {
          if (n.x < x2 && n.x + nodeW(n) > x1 && n.y < y2 && n.y + nodeH(n) > y1) hit.add(n.id)
        }
        if (addsToSelection(e)) {
          setSelNodes((prev) => { const next = new Set(prev); for (const id of hit) next.add(id); return next })
        } else {
          setSelNodes(hit)
        }
        setMarqueeRect(null)
      }
      setDrag(null)
    }

    document.addEventListener('mousemove', onMove)
    document.addEventListener('mouseup', onUp)
    return () => { document.removeEventListener('mousemove', onMove); document.removeEventListener('mouseup', onUp) }
  }, [cpos, selNodes, setDrag, updateWire])

  /* --- port mousedown --- */
  const portDown = useCallback((e: React.MouseEvent, nodeId: string, side: 'out' | 'in', idx: number) => {
    e.stopPropagation()
    e.preventDefault()
    const [mx, my] = cpos(e)
    if (side === 'in') {
      const existing = connsRef.current.find((c) => c.to === nodeId && c.toPort === idx)
      if (existing) {
        setConns((p) => p.filter((c) => c.id !== existing.id))
        setDrag({ t: 'wire', fromId: existing.from })
        updateWire(mx, my)
      }
      return
    }
    setDrag({ t: 'wire', fromId: nodeId })
    updateWire(mx, my)
  }, [cpos, setDrag, updateWire])

  /* --- node mousedown --- */
  const nodeDown = useCallback((e: React.MouseEvent, nodeId: string) => {
    e.stopPropagation()
    const [mx, my] = cpos(e)
    const n = nodesRef.current.find((nd) => nd.id === nodeId)
    if (!n) return
    setSelConn(null)

    if (addsToSelection(e)) {
      setSelNodes((prev) => {
        const next = new Set(prev)
        if (next.has(nodeId)) next.delete(nodeId); else next.add(nodeId)
        return next
      })
      return
    }

    if (!selNodes.has(nodeId)) setSelNodes(new Set([nodeId]))

    // Right third → wire
    const localX = mx - n.x
    if (localX > nodeW(n) * 0.65 && n.kind !== 'result') {
      setDrag({ t: 'wire', fromId: nodeId })
      updateWire(mx, my)
      return
    }

    setDrag({ t: 'node', id: nodeId, ox: mx - n.x, oy: my - n.y })
  }, [cpos, selNodes, setDrag, updateWire])

  /* --- connection click --- */
  const connClick = useCallback((e: React.MouseEvent, connId: string) => {
    e.stopPropagation()
    setConns((p) => p.filter((c) => c.id !== connId))
    setSelConn(null)
  }, [])

  /* --- canvas click / mousedown --- */
  const canvasClick = useCallback(() => { setSelNodes(new Set()); setSelConn(null) }, [])
  const canvasMouseDown = useCallback((e: React.MouseEvent) => {
    // Nodes call e.stopPropagation(), so any click reaching here is on the background.
    const [mx, my] = cpos(e)
    setDrag({ t: 'marquee', sx: mx, sy: my, cx: mx, cy: my })
    dragRef.current = { t: 'marquee', sx: mx, sy: my, cx: mx, cy: my }
  }, [cpos, setDrag])

  /* --- HTML5 drag-and-drop: accept docs, tags, and toolbar nodes --- */
  const handleDragOver = useCallback((e: React.DragEvent) => {
    if (
      isDocsDrag(e) ||
      e.dataTransfer.types.includes('application/x-magnolia-tag') ||
      e.dataTransfer.types.includes('application/x-magnolia-ds-node')
    ) {
      e.preventDefault()
      e.dataTransfer.dropEffect = 'copy'
    }
  }, [])

  /** The documents dropped: those dragged, or a notebook's notes. */
  const droppedDocs = useCallback((e: React.DragEvent): string[] => {
    const folderGuid = e.dataTransfer.getData('application/x-magnolia-folder')
    if (folderGuid) {
      if (!isNotebook(folders.find((f) => f.guid === folderGuid))) return []
      // Newest first, as the notebook lists them: a note's name starts with
      // its date and time.
      return sources.filter((s) => sourceFolder[s.guid] === folderGuid)
        .sort((a, b) => compareText(b.name, a.name)).map((s) => s.guid)
    }
    const multi = e.dataTransfer.getData('application/x-magnolia-docs')
    const single = e.dataTransfer.getData('application/x-magnolia-doc-reorder') || e.dataTransfer.getData('application/x-magnolia-doc')
    try {
      if (multi) return JSON.parse(multi)
      if (single) return [single.startsWith('{') ? JSON.parse(single).guid : single]
    } catch { /* ignore */ }
    return []
  }, [folders, sources, sourceFolder])

  const handleDrop = useCallback((e: React.DragEvent) => {
    const [mx, my] = cpos(e)

    // Drop a survey question or respondent → create docs node
    const entity = parseSurveyEntityDrop(e)
    if (entity) {
      e.preventDefault()
      e.stopPropagation()
      addSurveyPart(entity.kind, entity.ref, { x: mx - DOCS_W / 2, y: my - 20 })
      return
    }

    // Drop documents, or a notebook → create docs node
    if (isDocsDrag(e)) {
      e.preventDefault()
      const guids = droppedDocs(e)
      if (guids.length > 0) {
        setNodes((p) => [...p, { id: uid(), kind: 'docs', x: mx - DOCS_W / 2, y: my - 20, docGuids: guids }])
      }
      return
    }

    // Drop tag → create tag node
    const tagData = e.dataTransfer.getData('application/x-magnolia-tag')
    if (tagData) {
      e.preventDefault()
      try {
        const tagGuids: string[] = JSON.parse(tagData)
        tagGuids.forEach((guid, i) => {
          const tag = tags.find((t) => t.guid === guid)
          // Auto-detect if this tag's category is date/number
          let autoMode: 'is' | undefined = undefined
          if (tag?.categoryGuid) {
            const tagCat = categories.find((c) => c.guid === tag.categoryGuid)
            const tagCatTags = tags.filter((t) => t.categoryGuid === tag.categoryGuid)
            const vals = tagCatTags.map((t) => t.value).filter(Boolean) as string[]
            const isD = tagCat?.type === 'date' || (vals.length > 0 && vals.every((v) => !isNaN(new Date(v.split('/').reverse().join('-')).getTime())))
            const isN = tagCat?.type === 'numeric' || (!isD && vals.length > 0 && vals.every((v) => !isNaN(parseFloat(v))))
            if ((isD || isN) && tagCatTags.length > (isD ? 0 : 1)) autoMode = 'is'
          }
          setNodes((p) => [
            ...p,
            {
              id: uid(),
              kind: 'tag',
              x: mx - TAG_W / 2,
              y: my - 20 + i * 60,
              tagCategoryGuid: tag?.categoryGuid,
              tagGuid: guid,
              tagName: tag?.value || tag?.name || t('common.tag'),
              betweenMode: autoMode
            }
          ])
        })
      } catch { /* ignore */ }
      return
    }

    // Drop toolbar node
    const dsNodeData = e.dataTransfer.getData('application/x-magnolia-ds-node')
    if (dsNodeData) {
      e.preventDefault()
      try {
        const data = JSON.parse(dsNodeData) as { kind: DNodeKind }
        const w = nodeW({ kind: data.kind } as DNode)
        setNodes((p) => [
          ...p,
          {
            id: uid(),
            kind: data.kind,
            x: mx - w / 2,
            y: my - 20,
            ...(data.kind === 'docs' ? { docGuids: [] } : {}),
            ...(data.kind === 'setOp' ? { setOps: [undefined] } : {})
          }
        ])
      } catch { /* ignore */ }
    }
  }, [addSurveyPart, categories, cpos, droppedDocs, t, tags])

  /* --- source name lookup --- */
  const sourceMap = useMemo(() => {
    const m = new Map<string, string>()
    for (const s of sources) m.set(s.guid, s.name)
    return m
  }, [sources])

  /* --- folder dropdown options: depth-first traversal so children sit
   *     directly below their parent, with two non-breaking spaces of
   *     leading indent per level.   because <option> collapses
   *     regular leading whitespace in most browsers. --- */
  const folderOptions = useMemo(() => {
    const out: { guid: string; label: string }[] = []
    const byParent = new Map<string | null, typeof folders>()
    for (const f of folders) {
      const key = f.parentGuid ?? null
      if (!byParent.has(key)) byParent.set(key, [])
      byParent.get(key)!.push(f)
    }
    // Stable per-level sort by name so siblings are alphabetical.
    for (const list of byParent.values()) {
      list.sort((a, b) => compareText(a.name, b.name))
    }
    const walk = (parent: string | null, depth: number): void => {
      const children = byParent.get(parent) ?? []
      for (const f of children) {
        out.push({ guid: f.guid, label: '  '.repeat(depth) + f.name })
        walk(f.guid, depth + 1)
      }
    }
    walk(null, 0)
    return out
  }, [folders])

  /* --- resolved count for status --- */
  const resolvedGuids = useMemo(
    () => resolveDocGraph(nodes, conns, docGraphData),
    [nodes, conns, docGraphData]
  )

  // Per survey source, which respondent/question tags are narrowing it —
  // so the Selected Documents list can show what the query actually
  // targets inside a survey. A survey tagged at the whole-document level
  // is NOT narrowed (all its cells are in scope), so it's omitted here.
  const surveyScopeByGuid = useMemo(() => {
    const { include, exclude } = collectFilterTags(nodes, conns)
    const result = new Map<string, { respondents: string[]; questions: string[] }>()
    if (include.length === 0) return result
    // A whole-survey tag puts all cells in scope, so it's not "narrowed".
    const wholeTagged = new Set<string>()
    for (const tg of include) for (const sg of (tagMembers[tg] || [])) wholeTagged.add(sg)
    // Collect in-scope respondent/question ids per survey from the
    // include tags, then drop excluded ones.
    const respIds = new Map<string, Set<string>>()
    const questIds = new Map<string, Set<string>>()
    const addId = (m: Map<string, Set<string>>, sg: string, id: string) => {
      let s = m.get(sg); if (!s) { s = new Set(); m.set(sg, s) } s.add(id)
    }
    for (const tg of include) {
      for (const r of (respondentTagMembers[tg] || [])) if (!wholeTagged.has(r.sourceGuid)) addId(respIds, r.sourceGuid, r.id)
      for (const q of (questionTagMembers[tg] || [])) if (!wholeTagged.has(q.sourceGuid)) addId(questIds, q.sourceGuid, q.id)
    }
    for (const tg of exclude) {
      for (const r of (respondentTagMembers[tg] || [])) respIds.get(r.sourceGuid)?.delete(r.id)
      for (const q of (questionTagMembers[tg] || [])) questIds.get(q.sourceGuid)?.delete(q.id)
    }
    const sortNames = (a: string[]) => a.sort(compareText)
    const sgs = new Set<string>([...respIds.keys(), ...questIds.keys()])
    for (const sg of sgs) {
      const labels = surveyEntityLabels[sg] || { respondents: {}, questions: {} }
      const rNames = [...(respIds.get(sg) || [])].map((id) => labels.respondents[id] || t('docSelector.respondent'))
      const qNames = [...(questIds.get(sg) || [])].map((id) => labels.questions[id] || t('docSelector.question'))
      result.set(sg, { respondents: sortNames(rNames), questions: sortNames(qNames) })
    }
    return result
  }, [nodes, conns, tagMembers, respondentTagMembers, questionTagMembers, surveyEntityLabels, t])

  /** The questions and respondents the boxes limit each survey to. */
  const boxLimits = useMemo(() => {
    const bySurvey = (refs: SurveyEntityRef[]) => new Map([...new Set(refs.map((r) => r.sourceGuid))].map((g) => [g, chosenIds(refs, g)]))
    return { questions: bySurvey(boxScopes.questions), respondents: bySurvey(boxScopes.respondents) }
  }, [boxScopes])

  /* --- a box's menu --- */
  useEffect(() => {
    if (!nodeMenu) return
    const close = (e: MouseEvent) => {
      if (!(e.target as Element | null)?.closest?.('.context-menu')) setNodeMenu(null)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [nodeMenu])
  const menuNode = nodeMenu ? nodes.find((n) => n.id === nodeMenu.id) : undefined

  /* --- a Documents box's documents --- */
  const removeLine = (nodeId: string, { guid, kind, id }: BoxLine) => {
    setNodes((p) => p.map((nd) => {
      if (nd.id !== nodeId) return nd
      if ((kind === 'questions' || kind === 'respondents') && id) return withoutSurveyPart(nd, kind, { sourceGuid: guid, id })
      // A notebook goes with its notes.
      if (kind === 'notebook') return { ...nd, docGuids: (nd.docGuids ?? []).filter((g) => notebookOf.get(g)?.guid !== guid) }
      return withoutDoc(nd, guid)
    }))
  }
  const lineName = ({ guid, kind, id = '' }: BoxLine): string => {
    if (kind === 'notebook') return folders.find((f) => f.guid === guid)?.name || kindLabel('folder')
    if (kind === 'document' || kind === 'note') return sourceMap.get(guid) || t('docSelector.deletedDocument')
    const labels = surveyEntityLabels[guid]?.[kind] ?? {}
    if (kind === 'respondents') return labels[id] || t('docSelector.respondent')
    // "Q2: Its text", numbered as in the survey.
    const number = Object.keys(labels).indexOf(id) + 1
    return number > 0 ? `${t('survey.questionShort', { number })}: ${labels[id]}` : t('docSelector.question')
  }
  /** Documents dropped (or pasted, from the keyboard) anywhere on the box. */
  const dropDocsOnNode = (e: React.DragEvent, nodeId: string) => {
    const entity = parseSurveyEntityDrop(e)
    if (entity) {
      e.preventDefault()
      e.stopPropagation()
      addSurveyPart(entity.kind, entity.ref, { nodeId })
      return
    }
    if (!isDocsDrag(e)) return
    e.preventDefault()
    e.stopPropagation()
    const guids = droppedDocs(e)
    if (guids.length === 0) return
    setNodes((p) => p.map((nd) => {
      if (nd.id !== nodeId) return nd
      const existing = new Set(nd.docGuids || [])
      // A survey dropped itself is there whole.
      return wholeSurveys({ ...nd, docGuids: [...(nd.docGuids || []), ...guids.filter((g) => !existing.has(g))] }, guids)
    }))
  }

  /* ═══ Render ═══ */

  return (
    <div
      ref={rootRef}
      onDragOver={(e) => {
        if (mayBeSurveyEntityDrag(e)) {
          e.preventDefault()
          e.dataTransfer.dropEffect = 'copy'
        }
      }}
      onDrop={handleSurveyEntityDrop}
    >
      {/* ── Toolbar ── two labeled groups (Input / Logical) using the
          shared PaletteGroup + PaletteButton + PaletteDivider helpers
          so the look matches the Content Query palette exactly. */}
      <div style={{ display: 'flex', gap: 14, marginBottom: 8, alignItems: 'flex-start', flexWrap: 'wrap' }}>
        <PaletteGroup label={t('queryBuilder.paletteInput')}>
          <PaletteButton
            kind="docs"
            label={kindLabel('docs')}
            color={KIND_COLOR.docs}
            tooltip={kindTooltip('docs')}
            dragMimeType="application/x-magnolia-ds-node"
            onClick={() => addNode('docs', { docGuids: [] })}
          />
          <PaletteButton
            kind="tag"
            label={kindLabel('tag')}
            color={KIND_COLOR.tag}
            tooltip={kindTooltip('tag')}
            dragMimeType="application/x-magnolia-ds-node"
            onClick={() => addNode('tag')}
          />
          <PaletteButton
            kind="type"
            label={kindLabel('type')}
            color={KIND_COLOR.type}
            tooltip={kindTooltip('type')}
            dragMimeType="application/x-magnolia-ds-node"
            onClick={() => addNode('type')}
          />
          <PaletteButton
            kind="folder"
            label={kindLabel('folder')}
            color={KIND_COLOR.folder}
            tooltip={kindTooltip('folder')}
            dragMimeType="application/x-magnolia-ds-node"
            onClick={() => addNode('folder')}
          />
          <PaletteButton
            kind="location"
            label={kindLabel('location')}
            color={KIND_COLOR.location}
            tooltip={kindTooltip('location')}
            dragMimeType="application/x-magnolia-ds-node"
            onClick={() => addNode('location')}
          />
          <PaletteButton
            kind="allDocs"
            label={kindLabel('allDocs')}
            color={KIND_COLOR.allDocs}
            tooltip={kindTooltip('allDocs')}
            dragMimeType="application/x-magnolia-ds-node"
            onClick={() => addNode('allDocs')}
          />
        </PaletteGroup>

        <PaletteDivider />

        <PaletteGroup label={kindLabel('setOp')}>
          <PaletteButton
            kind="setOp"
            label={kindLabel('setOp')}
            color={KIND_COLOR.setOp}
            tooltip={kindTooltip('setOp')}
            dragMimeType="application/x-magnolia-ds-node"
            onClick={() => addNode('setOp', { setOps: [undefined] })}
          />
        </PaletteGroup>
      </div>

      {/* ── Canvas + Selected Documents ── */}
      <div style={{ display: 'flex', gap: 10 }}>
      <div
        ref={canvasRef}
        {...dropZone(t('docSelector.canvas'))}
        onClick={canvasClick}
        onMouseDown={canvasMouseDown}
        onDragOver={handleDragOver}
        onDrop={handleDrop}
        style={{
          position: 'relative',
          flex: 1,
          minWidth: 0,
          height: CANVAS_H,
          border: '1px solid var(--border-color)',
          borderRadius: 'var(--radius-md)',
          overflow: 'hidden',
          background: 'var(--canvas-bg)',
          cursor: 'default',
          userSelect: 'none'
        }}
      >
        {/* Pan wrapper */}
        <div style={{ position: 'absolute', inset: 0, transform: `translate(${pan.x}px, ${pan.y}px)` }}>
        {/* Grid dots */}
        <svg style={{ position: 'absolute', left: -pan.x, top: -pan.y, width: 4000, height: 4000, pointerEvents: 'none' }}>
          <defs>
            <pattern id="dsgrid" width="20" height="20" patternUnits="userSpaceOnUse" x={pan.x % 20} y={pan.y % 20}>
              <circle cx="10" cy="10" r="0.8" fill="var(--text-muted)" opacity="0.15" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#dsgrid)" />
        </svg>

        {/* Connections SVG */}
        <svg style={{ position: 'absolute', inset: 0, width: 4000, height: 4000, pointerEvents: 'none' }}>
          {conns.map((conn) => {
            const fn = nodes.find((n) => n.id === conn.from)
            const tn = nodes.find((n) => n.id === conn.to)
            if (!fn || !tn) return null
            const [x1, y1] = outPortXY(fn)
            const [x2, y2] = inPortXY(tn, conn.toPort)
            const selected = selConn === conn.id
            return (
              <g key={conn.id}>
                <path
                  d={bezPath(x1, y1, x2, y2)}
                  fill="none" stroke="transparent" strokeWidth={14}
                  style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
                  onClick={(e) => connClick(e, conn.id)}
                />
                <path
                  d={bezPath(x1, y1, x2, y2)}
                  fill="none"
                  stroke={selected ? 'var(--accent-primary)' : 'var(--text-secondary)'}
                  strokeWidth={selected ? 2.5 : 2}
                  opacity={selected ? 1 : 0.5}
                  style={{ pointerEvents: 'none' }}
                />
              </g>
            )
          })}
        </svg>

        {/* Nodes */}
        {nodes.map((node) => {
          const h = nodeH(node)
          const w = nodeW(node)
          const selected = selNodes.has(node.id)
          const firstOp = node.kind === 'setOp' ? node.setOps?.find((o) => o != null) : undefined
          const color =
            node.kind === 'setOp' && firstOp
              ? SET_OP_COLOR[firstOp]
              : KIND_COLOR[node.kind]
          const inConns = conns.filter((c) => c.to === node.id)
          const connectedIn = new Set(inConns.map((c) => c.toPort))
          const hasOut = conns.some((c) => c.from === node.id)

          const portLabel = (port: number): string | null => {
            const conn = inConns.find((c) => c.toPort === port)
            if (!conn) return null
            const src = nodes.find((n) => n.id === conn.from)
            if (!src) return null
            if (src.kind === 'docs') return t('queryDesc.docs', { count: src.docGuids?.length || 0 })
            if (src.kind === 'tag') return src.tagName || t('common.tag')
            if (src.kind === 'type') return src.typeExt ? categoryLabel(src.typeExt as DocCategory) : kindLabel('type')
            if (src.kind === 'folder') {
              const fname = folders.find((f) => f.guid === src.folderGuid)?.name
              return fname || kindLabel('folder')
            }
            if (src.kind === 'location') return locationNodeName(src)
            if (src.kind === 'allDocs') return t('docSelector.allDocsPort')
            if (src.kind === 'setOp') return t('docSelector.setInput')
            return t('queryBuilder.input')
          }

          return (
            <div
              key={node.id}
              title={kindTooltip(node.kind)}
              // From the keyboard: Tab reaches it, the arrows move it (Shift:
              // further), Delete deletes it, Shift+F10 connects it.
              tabIndex={0}
              role="group"
              data-selector-node={node.id}
              aria-label={nodeName(node)}
              aria-description={[
                inConns.length ? t('queryBuilder.takes', { names: inConns.map((c) => nodes.find((n) => n.id === c.from)).filter(Boolean).map((n) => nodeName(n!)).join(', ') }) : '',
                conns.some((c) => c.from === node.id) ? t('queryBuilder.goesTo', { names: conns.filter((c) => c.from === node.id).map((c) => nodes.find((n) => n.id === c.to)).filter(Boolean).map((n) => nodeName(n!)).join(', ') }) : '',
                t('queryBuilder.boxKeysHint')
              ].filter(Boolean).join(' ')}
              onFocus={(e) => {
                // Keyboard focus selects it (a click selects as it always has).
                if (e.target !== e.currentTarget || !e.currentTarget.matches(':focus-visible')) return
                if (!selNodes.has(node.id)) setSelNodes(new Set([node.id]))
              }}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget) return
                const d = ({ ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] } as Record<string, number[]>)[e.key]
                if (!d) return
                e.preventDefault()
                const step = e.shiftKey ? 50 : 10
                setNodes((p) => p.map((n) => (n.id === node.id ? { ...n, x: Math.max(0, n.x + d[0] * step), y: Math.max(0, n.y + d[1] * step) } : n)))
              }}
              onContextMenu={(e) => {
                e.preventDefault()
                e.stopPropagation()
                setSelNodes(new Set([node.id]))
                setNodeMenu({ id: node.id, x: e.clientX, y: e.clientY })
              }}
              onMouseDown={(e) => nodeDown(e, node.id)}
              onDragOver={node.kind === 'docs' ? (e) => { if (isDocsDrag(e)) { e.preventDefault(); e.stopPropagation() } } : undefined}
              onDrop={node.kind === 'docs' ? (e) => dropDocsOnNode(e, node.id) : undefined}
              onClick={(e) => e.stopPropagation()}
              style={{
                position: 'absolute',
                left: node.x,
                top: node.y,
                width: w,
                height: h,
                borderRadius: 'var(--radius-sm)',
                borderTop: `3px solid ${color}`,
                borderInlineEnd: `1.5px solid ${selected ? color : 'var(--border-color)'}`,
                borderBottom: `1.5px solid ${selected ? color : 'var(--border-color)'}`,
                borderInlineStart: `1.5px solid ${selected ? color : 'var(--border-color)'}`,
                background: 'var(--bg-panel)',
                boxShadow: selected
                  ? `0 0 0 2px ${color}44, 0 2px 8px rgba(0,0,0,0.15)`
                  : '0 1px 4px rgba(0,0,0,0.08)',
                cursor: 'grab',
                fontSize: 11,
                zIndex: selected ? 5 : 2
              }}
            >
              {/* Header */}
              <div style={{
                padding: node.kind === 'allDocs' || node.kind === 'result' ? '7px 8px' : '3px 6px',
                fontWeight: 600,
                color: 'var(--text-primary)',
                fontSize: node.kind === 'allDocs' ? 11 : 10,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                pointerEvents: 'none',
                display: 'flex',
                alignItems: 'center',
                gap: 4
              }}>
                {node.kind === 'result' && <span style={{ color: KIND_COLOR.result }}>&#9654;</span>}
                {kindLabel(node.kind)}
              </div>

              {/* Docs node: list + drop zone */}
              {node.kind === 'docs' && (
                <div style={{ pointerEvents: 'auto' }}>
                  {boxLines(node).slice(0, MAX_VISIBLE_DOCS).map((line) => (
                    <div key={`${line.guid}:${line.kind}:${line.id}`} data-box-line={line.kind} title={lineName(line)} style={{
                      height: DOC_LINE_H, lineHeight: `${DOC_LINE_H}px`,
                      padding: '0 6px', paddingInlineStart: isNested(line) ? 16 : 6, fontSize: 9,
                      color: isNested(line) ? 'var(--text-secondary)' : undefined,
                      whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                      display: 'flex', alignItems: 'center', justifyContent: 'space-between'
                    }}>
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {lineName(line)}
                      </span>
                      <button
                        type="button"
                        aria-label={t('docSelector.removeDoc', { name: lineName(line) })}
                        title={t('docSelector.removeDoc', { name: lineName(line) })}
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => {
                          e.stopPropagation()
                          removeLine(node.id, line)
                        }}
                        style={{ background: 'transparent', border: 'none', padding: 0, font: 'inherit', fontSize: 9, color: 'var(--text-muted)', cursor: 'pointer', flexShrink: 0, marginInlineStart: 2 }}
                      >
                        <Icon icon={faXmark} />
                      </button>
                    </div>
                  ))}
                  {boxLines(node).length > MAX_VISIBLE_DOCS && (
                    <div style={{ fontSize: 8, color: 'var(--text-muted)', padding: '0 6px', height: 14, lineHeight: '14px' }}>
                      {t('docSelector.more', { count: boxLines(node).length - MAX_VISIBLE_DOCS })}
                    </div>
                  )}
                  <div
                    onMouseDown={(e) => e.stopPropagation()}
                    style={{
                      height: DROP_ZONE_H, lineHeight: `${DROP_ZONE_H}px`,
                      textAlign: 'center', fontSize: 8, color: 'var(--text-muted)',
                      borderTop: '1px dashed var(--border-color)', margin: '0 4px'
                    }}
                  >
                    {(node.docGuids?.length || 0) === 0 ? t('docSelector.dropDocsHere') : t('docSelector.dropMore')}
                  </div>
                </div>
              )}

              {/* Tag node: category → mode → value(s) */}
              {node.kind === 'tag' && (() => {
                const uncatTags = tags.filter((t) => !t.categoryGuid)
                // Derive effective category: use node's value, or auto-select the first
                // category when there are no uncategorised tags (prevents empty value list
                // when the dropdown visually shows a category but state hasn't been set)
                const effectiveCatGuid = node.tagCategoryGuid
                  || (uncatTags.length === 0 && categories.length > 0 ? categories[0].guid : undefined)
                const unsortedCatTags = effectiveCatGuid
                  ? tags.filter((t) => t.categoryGuid === effectiveCatGuid)
                  : []
                const cat = effectiveCatGuid ? categories.find((c) => c.guid === effectiveCatGuid) : null
                // Determine if all values in this category are numeric or dates
                const allValues = unsortedCatTags.map((t) => t.value).filter(Boolean) as string[]
                const isDateCat = cat?.type === 'date' || (allValues.length > 0 && allValues.every((v) => !isNaN(new Date(v.split('/').reverse().join('-')).getTime())))
                // Dates are listed newest first.
                const catTags = isDateCat
                  ? [...unsortedCatTags].sort((a, b) => newestFirst(a.value || a.name, b.value || b.name))
                  : unsortedCatTags
                const valueTags = effectiveCatGuid ? catTags : uncatTags
                const isNumCat = cat?.type === 'numeric' || (!isDateCat && allValues.length > 0 && allValues.every((v) => !isNaN(parseFloat(v))))
                const showModePicker = effectiveCatGuid && (isDateCat || isNumCat) && catTags.length > (isDateCat ? 0 : 1)
                const mode = node.betweenMode || 'is'
                const dateRange = isDateCat && (mode === 'between' || mode === 'not-between')
                // A range's ends: as typed, else the dates picked before typing existed.
                const tagValue = (g?: string) => (g ? tags.find((tg) => tg.guid === g)?.value ?? '' : '')
                const rangeFrom = node.rangeFrom ?? tagValue(node.tagGuid)
                const rangeTo = node.rangeTo ?? tagValue(node.tagGuid2)
                const dateOptions = [...new Set(catTags.map((tg) => tg.value).filter((v): v is string => !!v && !!dateSpan(v)))]
                const setRange = (end: 'from' | 'to', value: string) => {
                  const from = end === 'from' ? value : rangeFrom
                  const to = end === 'to' ? value : rangeTo
                  setNodes((p) => p.map((nd) =>
                    nd.id === node.id ? {
                      ...nd,
                      rangeFrom: from,
                      rangeTo: to,
                      tagGuid: undefined,
                      tagGuid2: undefined,
                      tagName: `${from.trim() || '…'} – ${to.trim() || '…'}`,
                      tagCategoryGuid: nd.tagCategoryGuid || effectiveCatGuid
                    } : nd
                  ))
                }
                // A date in three boxes. The value is kept the way date tags
                // write it: dd/mm/yyyy, mm/yyyy or yyyy.
                const dateParts = (v: string): [string, string, string] => {
                  const p = v.trim().split('/')
                  return p.length >= 3 ? [p[0], p[1], p[2]] : p.length === 2 ? ['', p[0], p[1]] : ['', '', p[0]]
                }
                const joinDate = ([d, m, y]: [string, string, string]) => (d ? `${d}/${m}/${y}` : m ? `${m}/${y}` : y)
                const rangeField = (end: 'from' | 'to') => {
                  const value = end === 'from' ? rangeFrom : rangeTo
                  const parts = dateParts(value)
                  // Red once the year is in and it still isn't a date.
                  const bad = parts[2].length === 4 && !dateSpan(value)
                  const box = (i: 0 | 1 | 2) => (
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={i === 2 ? 4 : 2}
                      value={parts[i]}
                      placeholder={t(i === 0 ? 'docSelector.dayShort' : i === 1 ? 'docSelector.monthShort' : 'docSelector.yearShort')}
                      aria-label={t(i === 0 ? 'docSelector.day' : i === 1 ? 'docSelector.month' : 'docSelector.year')}
                      title={bad ? t('docSelector.notADate') : undefined}
                      aria-invalid={bad || undefined}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '')
                        const next: [string, string, string] = [...parts]
                        next[i] = digits
                        setRange(end, joinDate(next))
                        // On to the next box once this one is full.
                        if (i < 2 && digits.length === 2) (e.target.nextElementSibling as HTMLInputElement | null)?.focus()
                      }}
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      style={{
                        ...selectStyle, height: 18, boxSizing: 'border-box', textAlign: 'center', padding: '2px 1px',
                        ...(i === 2 ? { flex: 1, minWidth: 0 } : { width: 28, flex: 'none' }),
                        ...(bad ? { borderColor: '#f43f5e' } : {})
                      }}
                    />
                  )
                  return (
                    <div style={{ display: 'flex', gap: 2, marginTop: end === 'from' ? 3 : 2 }}>
                      {box(0)}
                      {box(1)}
                      {box(2)}
                      <select
                        value=""
                        aria-label={t('docSelector.pickDate')}
                        title={t('docSelector.pickDate')}
                        disabled={dateOptions.length === 0}
                        onChange={(e) => { if (e.target.value) setRange(end, e.target.value) }}
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        style={{ ...selectStyle, width: 22, flex: 'none', padding: '2px 0' }}
                      >
                        <option value="" disabled>{t('docSelector.pickDate')}</option>
                        {dateOptions.map((v) => <option key={v} value={v}>{v}</option>)}
                      </select>
                    </div>
                  )
                }
                const selectStyle: React.CSSProperties = {
                  width: '100%', fontSize: 9, padding: '2px 4px',
                  border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-primary)', color: 'var(--text-primary)', outline: 'none'
                }
                const modeBtn = (m: 'is' | 'between' | 'not-between', label: string, activeColor: string) => (
                  <button
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation()
                      setNodes((p) => p.map((nd) =>
                        nd.id === node.id ? {
                          ...nd,
                          betweenMode: m,
                          tagGuid2: m === 'is' ? undefined : nd.tagGuid2
                        } : nd
                      ))
                    }}
                    style={{
                      flex: 1, fontSize: 7, padding: '1px 2px', cursor: 'pointer',
                      border: `1px solid ${mode === m ? activeColor : 'var(--border-color)'}`,
                      borderRadius: 'var(--radius-sm)',
                      background: mode === m ? activeColor + '20' : 'var(--bg-primary)',
                      color: mode === m ? activeColor : 'var(--text-secondary)',
                      fontWeight: mode === m ? 700 : 400
                    }}
                  >
                    {label}
                  </button>
                )
                return (
                  <div style={{ padding: '0 6px 4px', pointerEvents: 'auto' }}>
                    {/* 1. Category */}
                    <select
                      aria-label={t('docSelector.categoryLabel')}
                      value={effectiveCatGuid || '__uncat__'}
                      onChange={(e) => {
                        const val = e.target.value
                        const catGuid = val === '__uncat__' ? undefined : val
                        // Auto-detect if the new category is date/number
                        let newMode: 'is' | undefined = undefined
                        if (catGuid) {
                          const newCat = categories.find((c) => c.guid === catGuid)
                          const newCatTags = tags.filter((t) => t.categoryGuid === catGuid)
                          const vals = newCatTags.map((t) => t.value).filter(Boolean) as string[]
                          const isD = newCat?.type === 'date' || (vals.length > 0 && vals.every((v) => !isNaN(new Date(v.split('/').reverse().join('-')).getTime())))
                          const isN = newCat?.type === 'numeric' || (!isD && vals.length > 0 && vals.every((v) => !isNaN(parseFloat(v))))
                          if ((isD || isN) && newCatTags.length > (isD ? 0 : 1)) newMode = 'is'
                        }
                        setNodes((p) => p.map((nd) =>
                          nd.id === node.id ? {
                            ...nd,
                            tagCategoryGuid: catGuid,
                            tagGuid: undefined,
                            tagName: undefined,
                            tagGuid2: undefined,
                            rangeFrom: undefined,
                            rangeTo: undefined,
                            betweenMode: newMode
                          } : nd
                        ))
                      }}
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      style={selectStyle}
                    >
                      {categories.length > 0 && (
                        <option value="" disabled>{t('docSelector.selectCategory')}</option>
                      )}
                      {categories.map((c) => (
                        <option key={c.guid} value={c.guid}>{c.name}</option>
                      ))}
                      {uncatTags.length > 0 && (
                        <option value="__uncat__">{t('docSelector.uncategorised')}</option>
                      )}
                    </select>

                    {/* 2. Mode: Is / Between / Not Between (only for date/number categories) */}
                    {showModePicker && (
                      <div style={{ display: 'flex', gap: 2, marginTop: 3 }}>
                        {modeBtn('is', t('docSelector.mode.is'), '#6366f1')}
                        {modeBtn('between', t('docSelector.mode.between'), '#6366f1')}
                        {modeBtn('not-between', t('docSelector.mode.notBetween'), '#f43f5e')}
                      </div>
                    )}

                    {/* 3–4. A date range: typed, or picked from the category's dates */}
                    {dateRange && (
                      <>
                        {rangeField('from')}
                        <div style={{ textAlign: 'center', fontSize: 8, color: 'var(--text-muted)', fontStyle: 'italic', marginTop: 2, lineHeight: '12px' }}>{t('docSelector.and')}</div>
                        {rangeField('to')}
                      </>
                    )}

                    {/* 3. Value 1 */}
                    {!dateRange && <select
                      aria-label={t('docSelector.valueLabel')}
                      value={node.tagGuid || ''}
                      onChange={(e) => {
                        const val = e.target.value
                        const tag = valueTags.find((t) => t.guid === val)
                        setNodes((p) => p.map((nd) =>
                          nd.id === node.id ? {
                            ...nd,
                            tagGuid: val || undefined,
                            tagName: tag?.value || tag?.name || t('common.tag'),
                            // Sync the effective category onto the node state
                            tagCategoryGuid: nd.tagCategoryGuid || effectiveCatGuid
                          } : nd
                        ))
                      }}
                      onMouseDown={(e) => e.stopPropagation()}
                      onClick={(e) => e.stopPropagation()}
                      style={{ ...selectStyle, marginTop: 3 }}
                    >
                      <option value="">{t('docSelector.selectValue')}</option>
                      {valueTags.map((t) => (
                        <option key={t.guid} value={t.guid}>{t.value || t.name}</option>
                      ))}
                    </select>}

                    {/* 4. "and" + Value 2 (only for between / not-between) */}
                    {!dateRange && (mode === 'between' || mode === 'not-between') && (
                      <>
                      <div style={{ textAlign: 'center', fontSize: 8, color: 'var(--text-muted)', fontStyle: 'italic', marginTop: 2, lineHeight: '12px' }}>{t('docSelector.and')}</div>
                      <select
                        aria-label={t('docSelector.value2Label')}
                        value={node.tagGuid2 || ''}
                        onChange={(e) => {
                          setNodes((p) => p.map((nd) =>
                            nd.id === node.id ? { ...nd, tagGuid2: e.target.value || undefined } : nd
                          ))
                        }}
                        onMouseDown={(e) => e.stopPropagation()}
                        onClick={(e) => e.stopPropagation()}
                        style={{ ...selectStyle, marginTop: 2 }}
                      >
                        <option value="">{t('docSelector.selectValue2')}</option>
                        {catTags.filter((t) => t.guid !== node.tagGuid).map((t) => (
                          <option key={t.guid} value={t.guid}>{t.value || t.name}</option>
                        ))}
                      </select>
                      </>
                    )}
                  </div>
                )
              })()}

              {/* Type node: dropdown */}
              {node.kind === 'type' && (
                <div style={{ padding: '0 6px 4px', pointerEvents: 'auto' }}>
                  <select
                    aria-label={t('docSelector.typeLabel')}
                    value={node.typeExt || ''}
                    onChange={(e) => {
                      setNodes((p) => p.map((nd) =>
                        nd.id === node.id ? { ...nd, typeExt: e.target.value || undefined } : nd
                      ))
                    }}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      width: '100%', fontSize: 9, padding: '2px 4px',
                      border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-primary)', color: 'var(--text-primary)', outline: 'none'
                    }}
                  >
                    <option value="">{t('docSelector.selectType')}</option>
                    <option value="video">{categoryLabel('video')}</option>
                    <option value="audio">{categoryLabel('audio')}</option>
                    <option value="document">{categoryLabel('document')}</option>
                    <option value="image">{categoryLabel('image')}</option>
                    <option value="survey">{categoryLabel('survey')}</option>
                    <option value="note">{categoryLabel('note')}</option>
                  </select>
                </div>
              )}

              {node.kind === 'folder' && (
                <div style={{ padding: '0 6px 4px', pointerEvents: 'auto' }}>
                  <select
                    aria-label={t('docSelector.folderLabel')}
                    value={node.folderGuid || ''}
                    onChange={(e) => {
                      setNodes((p) => p.map((nd) =>
                        nd.id === node.id ? { ...nd, folderGuid: e.target.value || undefined } : nd
                      ))
                    }}
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      width: '100%', fontSize: 9, padding: '2px 4px',
                      border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-primary)', color: 'var(--text-primary)', outline: 'none'
                    }}
                  >
                    <option value="">{t('docSelector.selectFolder')}</option>
                    {folderOptions.map((f) => (
                      <option key={f.guid} value={f.guid}>{f.label}</option>
                    ))}
                  </select>
                </div>
              )}

              {node.kind === 'location' && (() => {
                const mode = node.geoMode ?? 'inside'
                const update = (patch: Partial<DNode>): void =>
                  setNodes((p) => p.map((nd) => (nd.id === node.id ? { ...nd, ...patch } : nd)))
                const fieldStyle: React.CSSProperties = {
                  width: '100%', fontSize: 9, padding: '2px 4px',
                  border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-primary)', color: 'var(--text-primary)', outline: 'none'
                }
                return (
                  <div style={{ padding: '0 6px 4px', pointerEvents: 'auto' }} onMouseDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
                    <select
                      aria-label={t('geo.node.modeLabel')}
                      value={mode}
                      onChange={(e) => update({ geoMode: e.target.value as GeoMode })}
                      style={fieldStyle}
                    >
                      <option value="inside">{t('geo.node.inside')}</option>
                      <option value="within">{t('geo.node.within')}</option>
                      <option value="has">{t('geo.node.has')}</option>
                      <option value="none">{t('geo.node.none')}</option>
                    </select>
                    {(mode === 'inside' || mode === 'within') && (
                      <>
                        <div style={{ marginTop: 3 }}>
                          <PlaceSearch compact onChoose={(place) => update({ geoPlace: place })} />
                        </div>
                        {node.geoPlace && (
                          <>
                            <div title={node.geoPlace.name} style={{ fontSize: 9, lineHeight: '14px', marginTop: 2, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', color: 'var(--text-primary)' }}>
                              {node.geoPlace.name}
                            </div>
                            <div style={{ marginTop: 2 }}>
                              <GeoMap
                                location={node.geoPlace}
                                radiusKm={mode === 'within' ? node.geoRadiusKm ?? DEFAULT_RADIUS_KM : undefined}
                                height={GEO_MAP_H}
                                label={t('geo.node.preview', { name: node.geoPlace.name })}
                              />
                            </div>
                          </>
                        )}
                        {mode === 'within' && (
                          <label style={{ display: 'flex', alignItems: 'center', gap: 4, marginTop: 3, fontSize: 9, color: 'var(--text-secondary)' }}>
                            {t('geo.node.distance')}
                            <DistanceInput
                              km={node.geoRadiusKm ?? DEFAULT_RADIUS_KM}
                              onChange={(v) => update({ geoRadiusKm: v })}
                              style={{ ...fieldStyle, width: 60 }}
                            />
                            {t('geo.node.km')}
                          </label>
                        )}
                      </>
                    )}
                  </div>
                )
              })()}

              {/* SetOp node: variable slots with operator dropdowns */}
              {node.kind === 'setOp' && (() => {
                const ops = node.setOps ?? [undefined]
                const slots = ops.length + 1
                const items: React.ReactNode[] = []
                for (let i = 0; i < slots; i++) {
                  const name = portLabel(i)
                  items.push(
                    <div
                      key={`slot-${i}`}
                      style={{
                        height: SLOT_H, lineHeight: `${SLOT_H}px`,
                        paddingInlineStart: PORT_R + 6, fontSize: 9,
                        color: name ? 'var(--text-primary)' : 'var(--text-secondary)',
                        fontWeight: name ? 600 : 400,
                        whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis',
                        pointerEvents: 'none'
                      }}
                    >
                      {name || t('queryBuilder.inputN', { n: i + 1 })}
                    </div>
                  )
                  if (i < ops.length) {
                    const opIdx = i
                    const op = ops[opIdx]
                    items.push(
                      <div key={`op-${i}`} style={{ height: LABEL_H, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 2 }}>
                        <select
                          aria-label={t('queryBuilder.operatorLabel')}
                          value={op || ''}
                          title={op ? setOpTooltip(op) : t('queryBuilder.selectOperator')}
                          onChange={(e) => {
                            const val = e.target.value as SetOp | ''
                            setNodes((p) => p.map((nd) => {
                              if (nd.id !== node.id) return nd
                              const newOps = [...(nd.setOps ?? [undefined])]
                              newOps[opIdx] = val ? (val as SetOp) : undefined
                              return { ...nd, setOps: newOps }
                            }))
                          }}
                          onMouseDown={(e) => e.stopPropagation()}
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            fontSize: 8, fontWeight: 700,
                            color: op ? SET_OP_COLOR[op] : 'var(--text-secondary)',
                            background: 'var(--bg-primary)',
                            border: `1px solid ${op ? SET_OP_COLOR[op] + '66' : 'var(--border-color)'}`,
                            borderRadius: 'var(--radius-sm)',
                            padding: '0 2px', cursor: 'pointer',
                            textAlign: 'center', letterSpacing: 0.5, fontStyle: 'italic', outline: 'none'
                          }}
                        >
                          <option value="" disabled>{t('queryBuilder.operatorPlaceholder')}</option>
                          <option value="union">{t('docSelector.opOption.union')}</option>
                          <option value="intersect">{t('docSelector.opOption.intersect')}</option>
                          <option value="subtract">{t('docSelector.opOption.subtract')}</option>
                        </select>
                        {ops.length > 1 && (
                          <button
                            type="button"
                            aria-label={t('queryBuilder.removeInputN', { n: (opIdx === 0 ? 0 : opIdx + 1) + 1 })}
                            title={t('queryBuilder.removeInput')}
                            onMouseDown={(e) => e.stopPropagation()}
                            onClick={(e) => {
                              e.stopPropagation()
                              const removedPort = opIdx === 0 ? 0 : opIdx + 1
                              setNodes((p) => p.map((nd) => {
                                if (nd.id !== node.id) return nd
                                const newOps = [...(nd.setOps ?? [undefined])]
                                newOps.splice(opIdx, 1)
                                return { ...nd, setOps: newOps }
                              }))
                              setConns((p) =>
                                p.filter((c) => !(c.to === node.id && c.toPort === removedPort))
                                  .map((c) => c.to === node.id && c.toPort > removedPort ? { ...c, toPort: c.toPort - 1 } : c)
                              )
                            }}
                            style={{ background: 'transparent', border: 'none', padding: 0, font: 'inherit', fontSize: 9, color: 'var(--text-muted)', cursor: 'pointer', lineHeight: 1, opacity: 0.6 }}
                          >
                            <Icon icon={faXmark} />
                          </button>
                        )}
                      </div>
                    )
                  }
                }
                items.push(
                  <div
                    key="add-btn"
                    onMouseDown={(e) => e.stopPropagation()}
                    onClick={(e) => {
                      e.stopPropagation()
                      setNodes((p) => p.map((nd) => {
                        if (nd.id !== node.id) return nd
                        return { ...nd, setOps: [...(nd.setOps ?? [undefined]), undefined] }
                      }))
                    }}
                    style={{
                      height: ADD_BTN_H, lineHeight: `${ADD_BTN_H}px`,
                      textAlign: 'center', fontSize: 8,
                      color: 'var(--accent-primary)', cursor: 'pointer', opacity: 0.7
                    }}
                  >
                    {t('queryBuilder.addInput')}
                  </div>
                )
                return <div>{items}</div>
              })()}

              {/* ── Ports ── */}

              {/* Output port (not on result) */}
              {node.kind !== 'result' && (
                <div
                  onMouseDown={(e) => portDown(e, node.id, 'out', 0)}
                  style={{
                    position: 'absolute',
                    left: w - PORT_R - 6, top: h / 2 - PORT_R - 6,
                    width: PORT_R * 2 + 12, height: PORT_R * 2 + 12,
                    cursor: 'crosshair', zIndex: 10,
                    display: 'flex', alignItems: 'center', justifyContent: 'center'
                  }}
                >
                  <div style={{
                    width: PORT_R * 2, height: PORT_R * 2, borderRadius: '50%',
                    background: hasOut ? 'var(--text-muted)' : 'var(--bg-tertiary)',
                    border: '1.5px solid var(--text-muted)'
                  }} />
                </div>
              )}

              {/* Input ports */}
              {(node.kind === 'setOp' || node.kind === 'result') &&
                Array.from({ length: inputSlots(node) }).map((_, i) => {
                  const [, portY] = inPortXY(node, i)
                  const topPx = portY - node.y - PORT_R - 6
                  return (
                    <div
                      key={i}
                      onMouseDown={(e) => portDown(e, node.id, 'in', i)}
                      style={{
                        position: 'absolute',
                        left: -PORT_R - 6, top: topPx,
                        width: PORT_R * 2 + 12, height: PORT_R * 2 + 12,
                        cursor: 'crosshair', zIndex: 10,
                        display: 'flex', alignItems: 'center', justifyContent: 'center'
                      }}
                    >
                      <div style={{
                        width: PORT_R * 2, height: PORT_R * 2, borderRadius: '50%',
                        background: connectedIn.has(i) ? 'var(--text-muted)' : 'var(--bg-tertiary)',
                        border: '1.5px solid var(--text-muted)'
                      }} />
                    </div>
                  )
                })}
            </div>
          )
        })}

        {/* Marquee */}
        {marqueeRect && (
          <div style={{
            position: 'absolute',
            left: marqueeRect.x + pan.x, top: marqueeRect.y + pan.y,
            width: marqueeRect.w, height: marqueeRect.h,
            border: '1.5px dashed var(--accent-primary)',
            background: 'rgba(99, 102, 241, 0.08)',
            borderRadius: 2, pointerEvents: 'none', zIndex: 60
          }} />
        )}

        {/* Temp wire */}
        <svg style={{ position: 'absolute', inset: 0, width: 4000, height: 4000, pointerEvents: 'none', zIndex: 50 }}>
          <path ref={wireRef} fill="none" stroke="#a78bfa" strokeWidth={3} strokeDasharray="8,5" style={{ display: 'none' }} />
        </svg>
        </div>{/* end pan wrapper */}

        {/* Re-centre button — always visible, so the user can snap back
            however far the canvas has been panned. */}
        <button
          onClick={(e) => { e.stopPropagation(); handleCentre() }}
          style={{
            position: 'absolute',
            top: 6,
            insetInlineEnd: 6,
            zIndex: 70,
            fontSize: 10,
            padding: '3px 8px',
            borderRadius: 'var(--radius-sm)',
            border: '1px solid var(--border-color)',
            background: 'var(--bg-panel)',
            color: 'var(--text-secondary)',
            cursor: 'pointer',
            opacity: 0.85
          }}
        >
          {t('queryBuilder.recentre')}
        </button>
      </div>

      {/* ── Selected Documents pane ── */}
      <div style={{
        width: 170,
        flexShrink: 0,
        height: CANVAS_H,
        border: '1px solid var(--border-color)',
        borderRadius: 'var(--radius-md)',
        display: 'flex',
        flexDirection: 'column'
      }}>
        <div style={{
          padding: '6px 8px',
          fontSize: 11,
          fontWeight: 600,
          borderBottom: '1px solid var(--border-color)',
          background: 'var(--bg-secondary)',
          borderRadius: 'var(--radius-md) var(--radius-md) 0 0'
        }}>
          {t('docSelector.selectedDocuments')}
        </div>
        <div style={{ flex: 1, overflowY: 'auto', padding: 4 }}>
          {resolvedGuids.length === 0 ? (
            <div className="empty-state" style={{ padding: '8px 6px', fontSize: 10, color: 'var(--text-muted)', fontStyle: 'italic' }}>
              {t('docSelector.noneSelected')}
            </div>
          ) : (
            <>
              {resolvedGuids.map((guid) => {
                const scope = surveyScopeByGuid.get(guid)
                const narrowed = scope && (scope.respondents.length > 0 || scope.questions.length > 0)
                return (
                  <div key={guid} style={{ padding: '2px 0' }}>
                    <div
                      style={{
                        padding: '0 6px',
                        fontSize: 10,
                        color: 'var(--text-primary)',
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}
                    >
                      {sourceMap.get(guid) || t('docSelector.deletedDocument')}
                    </div>
                    {surveyEntityLabels[guid] && (['questions', 'respondents'] as const).map((kind) => (
                      <SurveyScopeLine
                        key={kind}
                        kind={kind}
                        surveyName={sourceMap.get(guid) || t('docSelector.survey')}
                        labels={surveyEntityLabels[guid][kind]}
                        chosen={chosenIds(kind === 'questions' ? questionScope : respondentScope, guid)}
                        onChange={(ids) => setSurveyScope(kind, guid, ids)}
                        narrowedByTags={(scope?.[kind].length ?? 0) > 0}
                        within={boxLimits[kind].get(guid)}
                      />
                    ))}
                    {narrowed && (
                      <div style={{ padding: '1px 6px 0 16px', fontSize: 9, color: 'var(--text-muted)', lineHeight: 1.5, whiteSpace: 'normal' }}>
                        {scope!.respondents.length > 0 && (
                          <div>
                            <div style={{ fontWeight: 600 }}>{t('map.sectionRespondents', { count: scope!.respondents.length })}:</div>
                            {scopeListItems(scope!.respondents).map((label, i) => (
                              <div key={i} style={{ paddingInlineStart: 10, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>• {label}</div>
                            ))}
                          </div>
                        )}
                        {scope!.questions.length > 0 && (
                          <div style={{ marginTop: scope!.respondents.length > 0 ? 2 : 0 }}>
                            <div style={{ fontWeight: 600 }}>{t('map.sectionQuestions', { count: scope!.questions.length })}:</div>
                            {scopeListItems(scope!.questions).map((label, i) => (
                              <div key={i} style={{ paddingInlineStart: 10, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>• {label}</div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
              <div style={{ padding: '4px 6px', fontSize: 9, color: 'var(--text-muted)', borderTop: '1px solid var(--border-color)', marginTop: 4 }}>
                {t('results.documentCount', { count: resolvedGuids.length })}
              </div>
            </>
          )}
        </div>
      </div>
      </div>

      {/* ── Status bar ── */}
      <div style={{ marginTop: 6, fontSize: 10, color: 'var(--text-muted)' }}>
        {selNodes.size > 1
          ? t('queryBuilder.statusSelected', { count: selNodes.size, copy: modKey('C'), paste: modKey('V') })
          : t('docSelector.statusHint')}
      </div>
      {/* A box's menu: what its output can go to, its connections, delete. */}
      {nodeMenu && menuNode && (() => {
        const done = () => setNodeMenu(null)
        const targets = menuNode.kind === 'result' ? [] : nodes.filter((n) => n.id !== menuNode.id && inputSlots(n) > 0 && !wouldCycle(menuNode.id, n.id, conns))
        const linked = conns.filter((c) => c.from === menuNode.id || c.to === menuNode.id)
        return (
          <div className="context-menu" style={{ left: nodeMenu.x, top: nodeMenu.y, position: 'fixed', zIndex: 1000 }} onClick={(e) => e.stopPropagation()}>
            {targets.length > 0 && (
              <div style={{ padding: '4px 14px', fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>{t('queryBuilder.connectTo')}</div>
            )}
            {targets.flatMap((n) => {
              const slots = inputSlots(n)
              return Array.from({ length: slots }, (_, i) => {
                const taken = conns.find((c) => c.to === n.id && c.toPort === i)
                if (taken && taken.from === menuNode.id) return null
                const takenBy = taken ? nodes.find((x) => x.id === taken.from) : undefined
                return (
                  <div
                    key={n.id + ':' + i}
                    className="context-menu-item"
                    onClick={() => {
                      setConns((p) => [...p.filter((c) => !(c.to === n.id && c.toPort === i)), { id: uid(), from: menuNode.id, to: n.id, toPort: i }])
                      done()
                    }}
                  >
                    {nodeName(n)}{slots > 1 ? ` — ${t('queryBuilder.inputN', { n: i + 1 })}` : ''}
                    {takenBy ? ` (${t('queryBuilder.replaces', { name: nodeName(takenBy) })})` : ''}
                  </div>
                )
              })
            })}
            {menuNode.kind === 'docs' && (menuNode.docGuids?.length ?? 0) > 0 && (
              <>
                {targets.length > 0 && <div className="context-menu-separator" />}
                <div style={{ padding: '4px 14px', fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>{t('docSelector.documentsInBox')}</div>
                <div style={{ maxHeight: 240, overflowY: 'auto' }}>
                  {boxLines(menuNode).map((line) => (
                    <div key={`${line.guid}:${line.kind}:${line.id}`} className="context-menu-item" onClick={() => { removeLine(menuNode.id, line); done() }}>
                      {t('docSelector.removeDoc', { name: lineName(line) })}
                    </div>
                  ))}
                </div>
              </>
            )}
            {linked.length > 0 && <div className="context-menu-separator" />}
            {linked.map((c) => {
              const other = nodes.find((n) => n.id === (c.from === menuNode.id ? c.to : c.from))
              return (
                <div key={c.id} className="context-menu-item" onClick={() => { setConns((p) => p.filter((x) => x.id !== c.id)); done() }}>
                  {t('queryBuilder.disconnectFrom', { name: other ? nodeName(other) : '' })}
                </div>
              )
            })}
            {menuNode.kind !== 'result' && (
              <>
                <div className="context-menu-separator" />
                <div
                  className="context-menu-item"
                  style={{ color: 'var(--danger)' }}
                  onClick={() => {
                    setConns((p) => p.filter((c) => c.from !== menuNode.id && c.to !== menuNode.id))
                    setNodes((p) => p.filter((n) => n.id !== menuNode.id))
                    setSelNodes(new Set())
                    done()
                  }}
                >
                  {t('common.delete')}
                </div>
              </>
            )}
          </div>
        )
      })()}
    </div>
  )
}

/** The Within box's distance: typed freely (cleared, or "0." on the way to
 *  "0.5"); each number above zero is used as it's typed, and leaving the
 *  field puts back the one in use. */
function DistanceInput({ km, onChange, style }: { km: number; onChange: (v: number) => void; style: React.CSSProperties }): React.ReactElement {
  const [text, setText] = useState<string | null>(null)
  return (
    <input
      type="number"
      min={0.1}
      step="any"
      value={text ?? km}
      onChange={(e) => {
        setText(e.target.value)
        const v = parseFloat(e.target.value)
        if (Number.isFinite(v) && v > 0) onChange(v)
      }}
      onBlur={() => setText(null)}
      style={style}
    />
  )
}
