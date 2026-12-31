/**
 * Reports — an analysis tool for compiling results (saved queries,
 * analyses, quotes, memos) plus authored sections and free text into a
 * single ordered list, exported as a PDF using Magnolia's shared
 * template. Everything is regenerated from the live stores at export
 * time so the PDF never carries stale data.
 *
 * Phase 1: the tool shell — toolbar (draggable Section / Text), the
 * reorderable list with drop targets for every supported drag source,
 * per-analysis options, save / reopen, and PDF export of the non-
 * analysis content. Analysis-table generation lands in a later phase.
 */
import { useState, useMemo, useCallback, useRef, useLayoutEffect, useEffect } from 'react'
import type { AnalysisInitData, AnalysisToolType } from '../../models/types'
import { codeFrequencyColumns, wordFrequencyColumns, showsBars, showsCharts, showsCloud, showsGrid, showsTable, showsVisual } from './report-analysis'
import { percentOfConfig, type PercentOf } from './code-frequency-chart'
import {
  Icon,
  faNotebookTabs,
  faXmark,
  faHeading1,
  faHeading2,
  faFont,
  faBars,
  faMagnifyingGlass,
  faQuoteLeft,
  faStickyNote,
  faFileAlt,
  faMessageSquare,
  SURVEY_QUESTION_ICON,
  SURVEY_RESPONDENT_ICON
} from '../Icon'
import { TOOL_REGISTRY } from '../../utils/tool-registry'
import { PALETTE_ICON_CLASS } from '../../utils/icon-tint'
import { MarkdownEditor } from '../MarkdownEditor'
import { generateGuid } from '../../utils/guid'
import { EditableTitleSuffix } from '../EditableTitleSuffix'
import { renameSavedAnalysis } from '../../utils/rename-saved-analysis'
import { useToolDirtyState } from '../../hooks/use-tool-dirty-state'
import { useRegisterToolSave } from '../../hooks/use-register-tool-save'
import { useAnalysisTabsStore } from '../../stores/analysis-tabs-store'
import { useQueryStore } from '../../stores/query-store'
import { useProjectStore } from '../../stores/project-store'
import { useQuoteStore } from '../../stores/quote-store'
import { useMemoStore } from '../../stores/memo-store'
import { useDocumentStore } from '../../stores/document-store'
import {
  exportReportPdf,
  reportItemTypeLabel,
  resolveItemLabel,
  resolveItemSnippet,
  type ReportItem,
  type AnalysisItemOptions
} from './report-export'
import { useTranslation } from 'react-i18next'
import { keyActivate, dropZone } from '../../utils/key-activate'
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels'
import { ReportPreview } from './ReportPreview'

interface Props {
  data: AnalysisInitData
  savedConfig?: { title?: string; items?: ReportItem[]; guid: string; name: string }
  inTab?: {
    onClose: () => void
    onSaved: (savedGuid: string, name: string) => void
    onDirtyChange?: (dirty: boolean) => void
    tabId?: string
  }
}

const BLOCK_MIME = 'application/x-magnolia-report-block'
const REORDER_MIME = 'application/x-magnolia-report-reorder'

/** Which display options each analysis tool exposes (the toggles the
 *  tool itself shows). Drives the per-item options row. */
const ANALYSIS_CAPS: Record<string, { totalsOnly?: boolean; binary?: boolean; visual?: boolean; wordCloud?: boolean; grid?: boolean; uncoded?: boolean }> = {
  'codes-in-documents': { totalsOnly: true, binary: true, visual: true },
  'framework-matrix': {},
  'results-in-documents': { totalsOnly: true, binary: true, visual: true },
  'code-cooccurrences': { totalsOnly: true, binary: true, visual: true },
  'code-frequencies': { visual: true, grid: true },
  'code-orders': { uncoded: true },
  'word-frequencies': { wordCloud: true },
  'word-combinations': {},
  'relationship-map': {},
  'intercoder-agreement': {}
}

function itemIcon(item: ReportItem) {
  switch (item.kind) {
    case 'section':
      return item.level === 2 ? faHeading2 : faHeading1
    case 'text':
      return faFont
    case 'query':
      return faMagnifyingGlass
    case 'quote':
      return faQuoteLeft
    case 'memo':
      return faStickyNote
    case 'document':
      return faFileAlt
    case 'survey-question':
      return SURVEY_QUESTION_ICON
    case 'survey-respondent':
      return SURVEY_RESPONDENT_ICON
    case 'survey-cell':
      return faMessageSquare
    case 'analysis':
      return TOOL_REGISTRY[item.toolType]?.icon ?? faNotebookTabs
  }
}

/** Parse a drop onto the list into one or more new report items (or null
 *  for a reorder, handled by the caller). */
function parseDrop(e: React.DragEvent): ReportItem[] {
  const block = e.dataTransfer.getData(BLOCK_MIME)
  if (block) {
    const which = block === 'text' ? 'text' : 'section'
    return [
      which === 'text'
        ? { id: generateGuid(), kind: 'text', content: '' }
        : { id: generateGuid(), kind: 'section', title: '', level: 1 }
    ]
  }
  const docsRaw = e.dataTransfer.getData('application/x-magnolia-docs')
  if (docsRaw) {
    try {
      const guids = JSON.parse(docsRaw) as string[]
      if (Array.isArray(guids)) {
        return guids
          .filter((g) => typeof g === 'string' && g)
          .map((g) => ({ id: generateGuid(), kind: 'document', refGuid: g }))
      }
    } catch { /* ignore */ }
  }
  const queryRaw = e.dataTransfer.getData('application/x-magnolia-query')
  if (queryRaw) {
    try {
      const parsed = JSON.parse(queryRaw) as { guid: string } | { guid: string }[]
      const arr = Array.isArray(parsed) ? parsed : [parsed]
      return arr.filter((q) => q?.guid).map((q) => ({ id: generateGuid(), kind: 'query', refGuid: q.guid }))
    } catch { /* ignore */ }
  }
  const jsonRaw = e.dataTransfer.getData('application/json')
  if (jsonRaw) {
    try {
      const p = JSON.parse(jsonRaw) as { kind?: string; entityGuid?: string; toolType?: AnalysisToolType; surveyGuid?: string; questionId?: string }
      if (p.kind === 'analysis' && p.entityGuid && p.toolType) {
        return [{ id: generateGuid(), kind: 'analysis', refGuid: p.entityGuid, toolType: p.toolType, options: {} }]
      }
      if (p.kind === 'quote' && p.entityGuid) {
        return [{ id: generateGuid(), kind: 'quote', refGuid: p.entityGuid }]
      }
      if (p.kind === 'memo' && p.entityGuid) {
        return [{ id: generateGuid(), kind: 'memo', refGuid: p.entityGuid }]
      }
      // Survey question dragged from the Document Browser: entityGuid is
      // the question's stable id, surveyGuid its parent survey.
      if (p.kind === 'survey-question' && p.entityGuid && p.surveyGuid) {
        return [{ id: generateGuid(), kind: 'survey-question', surveyGuid: p.surveyGuid, questionId: p.entityGuid }]
      }
      // Survey respondent: entityGuid is the respondent's stable id.
      if (p.kind === 'survey-respondent' && p.entityGuid && p.surveyGuid) {
        return [{ id: generateGuid(), kind: 'survey-respondent', surveyGuid: p.surveyGuid, respondentId: p.entityGuid }]
      }
      // Survey cell (one respondent's answer to one question): entityGuid
      // is the respondent id, questionId the question.
      if (p.kind === 'survey-cell' && p.entityGuid && p.surveyGuid && p.questionId) {
        return [{ id: generateGuid(), kind: 'survey-cell', surveyGuid: p.surveyGuid, respondentId: p.entityGuid, questionId: p.questionId }]
      }
    } catch { /* ignore */ }
  }
  return []
}

/** True when a drag carries something this tool accepts. */
function isAcceptedDrag(e: React.DragEvent): boolean {
  const t = e.dataTransfer.types
  return (
    t.includes(BLOCK_MIME) ||
    t.includes(REORDER_MIME) ||
    t.includes('application/x-magnolia-docs') ||
    t.includes('application/x-magnolia-query') ||
    t.includes('application/json')
  )
}

/** True when the drag is an existing row being reordered (vs. an external
 *  item being added). */
function isReorderDrag(e: React.DragEvent): boolean {
  return e.dataTransfer.types.includes(REORDER_MIME)
}

/** Reordering an existing row is a 'move'; everything else is a 'copy'.
 *  The dropEffect MUST match the drag's effectAllowed or the browser
 *  rejects the drop (which is why reorder drops silently did nothing).
 *  Documents dragged from the Document Browser set effectAllowed='move',
 *  so they need a 'move' dropEffect too — a 'copy' would be rejected. */
function dropEffectFor(e: React.DragEvent): 'move' | 'copy' {
  if (isReorderDrag(e) || e.dataTransfer.types.includes('application/x-magnolia-docs')) return 'move'
  return 'copy'
}

export function Reports({ savedConfig, inTab }: Props) {
  const { t } = useTranslation()
  const [items, setItems] = useState<ReportItem[]>(savedConfig?.items ?? [])
  const [analysisGuid] = useState(savedConfig?.guid ?? generateGuid())
  // The report's title is the analysis name, edited inline in the header
  // (active on open for a new report). It doubles as the PDF's <h1>.
  const [analysisName, setAnalysisName] = useState(savedConfig?.name ?? savedConfig?.title ?? '')
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null)
  // The row currently being drag-reordered (dimmed as a placeholder while
  // a ghost of it follows the cursor). Ref mirror for use inside the drag
  // handlers, which fire before a state update would be visible.
  const [draggingId, setDraggingId] = useState<string | null>(null)
  const draggingIdRef = useRef<string | null>(null)
  // FLIP reordering animation: row element + last-known-position refs.
  const rowEls = useRef(new Map<string, HTMLDivElement>())
  const prevTops = useRef(new Map<string, number>())
  const prevOrderRef = useRef('')
  const isExisting = !!savedConfig?.guid
  // True once the report has been saved at least once, so an inline title
  // edit persists the rename instead of waiting for the first save.
  const savedRef = useRef(isExisting)
  // The latest committed title, read synchronously by Save / Export so a
  // just-typed name isn't missed by a stale render of analysisName.
  const nameRef = useRef(savedConfig?.name ?? savedConfig?.title ?? '')
  // Skip the persist-to-config effect on first mount, so merely opening a
  // report doesn't dirty the project.
  const persistMountRef = useRef(true)

  // Live store reads so item cards always show current names.
  const savedQueries = useQueryStore((s) => s.savedQueries)
  const savedAnalyses = useProjectStore((s) => s.savedAnalyses)
  const quotes = useQuoteStore((s) => s.quotes)
  const memos = useMemoStore((s) => s.memos)
  const sources = useDocumentStore((s) => s.sources)
  // Subscribe so labels recompute when the referenced entities change.
  void savedQueries; void savedAnalyses; void quotes; void memos; void sources

  const currentConfig = useMemo(() => ({ items }), [items])
  const [initialBaseline] = useState(() => ({ items: savedConfig?.items ?? [] }))
  const { dirty, baseline, setBaseline } = useToolDirtyState(currentConfig, initialBaseline, inTab)

  const insertItemsAt = useCallback((index: number, newItems: ReportItem[]) => {
    if (newItems.length === 0) return
    setItems((prev) => {
      const next = [...prev]
      next.splice(Math.max(0, Math.min(index, next.length)), 0, ...newItems)
      return next
    })
  }, [])

  // Live reorder while dragging a row handle: drop the dragged item where
  // the pointer sits (by the other rows' vertical midpoints) so the list
  // reflows under the cursor. No-ops when the order is unchanged so we
  // don't thrash renders mid-drag.
  const liveReorder = useCallback((dragId: string, clientY: number) => {
    setItems((prev) => {
      const dragged = prev.find((it) => it.id === dragId)
      if (!dragged) return prev
      const others = prev.filter((it) => it.id !== dragId)
      let insertBefore = others.length
      for (let i = 0; i < others.length; i++) {
        const el = rowEls.current.get(others[i].id)
        if (!el) continue
        const rect = el.getBoundingClientRect()
        if (clientY < rect.top + rect.height / 2) { insertBefore = i; break }
      }
      const next = [...others.slice(0, insertBefore), dragged, ...others.slice(insertBefore)]
      if (next.every((it, i) => it.id === prev[i].id)) return prev
      return next
    })
  }, [])

  const endReorder = useCallback(() => {
    draggingIdRef.current = null
    setDraggingId(null)
  }, [])

  const handleDropAt = useCallback((index: number, e: React.DragEvent) => {
    e.preventDefault()
    // Stop the drop from also bubbling to the list container's onDrop,
    // which would insert the item a second time.
    e.stopPropagation()
    setDragOverIdx(null)
    if (e.dataTransfer.types.includes(REORDER_MIME)) {
      // A row reorder is finalised live during dragover; just end it.
      endReorder()
      return
    }
    insertItemsAt(index, parseDrop(e))
  }, [insertItemsAt, endReorder])

  const removeItem = useCallback((id: string) => {
    setItems((prev) => prev.filter((it) => it.id !== id))
  }, [])

  const updateItem = useCallback((id: string, patch: Partial<ReportItem>) => {
    setItems((prev) => prev.map((it) => (it.id === id ? ({ ...it, ...patch } as ReportItem) : it)))
  }, [])

  const setAnalysisOption = useCallback((id: string, key: keyof AnalysisItemOptions, value: AnalysisItemOptions[keyof AnalysisItemOptions]) => {
    setItems((prev) =>
      prev.map((it) =>
        it.id === id && it.kind === 'analysis'
          ? { ...it, options: { ...it.options, [key]: value } }
          : it
      )
    )
  }, [])

  // Persist the report to the project's saved-analyses list (an upsert by
  // guid). Shared by the explicit Save button and the debounced auto-save
  // below; setBaseline resets the dirty flag (and clears the tab's
  // unsaved-changes marker via the dirty-state hook's onDirtyChange).
  const persistSaved = useCallback((name: string) => {
    window.api.sendAnalysisAction('save-analysis', {
      guid: analysisGuid,
      toolType: 'reports',
      name,
      config: { items }
    })
    setBaseline({ items })
  }, [analysisGuid, items, setBaseline])

  const handleSave = useCallback((name: string) => {
    setAnalysisName(name)
    nameRef.current = name
    savedRef.current = true
    persistSaved(name)
    if (inTab) inTab.onSaved(analysisGuid, name)
    else setTimeout(() => window.close(), 200)
  }, [analysisGuid, inTab, persistSaved])

  // Commit an inline title edit: always track the new name; persist the
  // rename only once the report has been saved (before that the name is
  // just carried into the first save).
  const commitTitle = useCallback((newName: string) => {
    const name = newName.trim()
    if (!name) return
    nameRef.current = name
    setAnalysisName(name)
    // Reflect the title in the tab header immediately, like the other
    // tools do on rename. Set it directly (not via onSaved) so it doesn't
    // clear the unsaved-changes flag for an unsaved report.
    if (inTab?.tabId) useAnalysisTabsStore.getState().setTitle(inTab.tabId, name)
    if (savedRef.current) renameSavedAnalysis(analysisGuid, name)
  }, [analysisGuid, inTab])

  const handleDiscard = useCallback(() => {
    setItems(baseline.items)
  }, [baseline])

  useRegisterToolSave(inTab?.tabId, () => {
    handleSave(nameRef.current.trim() || t('reports.untitledReport'))
    return true
  })

  const [exporting, setExporting] = useState(false)
  // The preview beside the builder: on unless it was last hidden.
  const [showPreview, setShowPreview] = useState(() => {
    try { return localStorage.getItem('magnolia-report-preview') !== 'off' } catch { return true }
  })
  const togglePreview = useCallback(() => {
    setShowPreview((on) => {
      try { localStorage.setItem('magnolia-report-preview', on ? 'off' : 'on') } catch { /* not kept */ }
      return !on
    })
  }, [])
  const handleExport = useCallback(async () => {
    setExporting(true)
    try {
      await exportReportPdf(nameRef.current || analysisName, items)
    } finally {
      setExporting(false)
    }
  }, [analysisName, items])

  // FLIP: when the item order changes, slide each row from its previous
  // position to its new one. Fires only on reorder (not on content edits),
  // so typing in a Text block never triggers an animation.
  useLayoutEffect(() => {
    const order = items.map((i) => i.id).join(',')
    const orderChanged = prevOrderRef.current !== '' && order !== prevOrderRef.current
    const newTops = new Map<string, number>()
    rowEls.current.forEach((el, id) => newTops.set(id, el.offsetTop))
    if (orderChanged) {
      newTops.forEach((newTop, id) => {
        // The dragged row is represented by the cursor ghost; let it snap
        // to its slot rather than sliding under the pointer.
        if (id === draggingIdRef.current) return
        const prev = prevTops.current.get(id)
        const el = rowEls.current.get(id)
        if (prev != null && el && prev !== newTop) {
          el.style.transition = 'none'
          el.style.transform = `translateY(${prev - newTop}px)`
          requestAnimationFrame(() => {
            el.style.transition = 'transform 0.22s ease'
            el.style.transform = ''
          })
        }
      })
    }
    prevTops.current = newTops
    prevOrderRef.current = order
  }, [items])

  // Persist the working report (title + items) to the per-tab config so it
  // survives tab switches / remounts and project reopen — even before the
  // report is saved. Skips the first mount so opening a report doesn't
  // dirty the project. InlineAnalysisTab ignores config when deriving its
  // analysis data, so these writes stay cheap.
  useEffect(() => {
    if (persistMountRef.current) { persistMountRef.current = false; return }
    const tabId = inTab?.tabId
    if (!tabId) return
    useAnalysisTabsStore.getState().setConfig(tabId, { title: analysisName, items })
  }, [analysisName, items, inTab?.tabId])

  // Auto-save: once a report exists in the saved-analyses list, persist
  // edits back to it on a short debounce so changes stick without an
  // explicit Save — matching the rest of the app. A saved report reopens
  // from that list (not the per-tab config), so this is what keeps an
  // edited report from reverting on reopen. A brand-new report still
  // needs its first manual Save (which names it); until then the per-tab
  // config above guards the in-progress work. Title-only edits are
  // persisted separately by commitTitle, so they're not tracked here.
  useEffect(() => {
    if (!dirty || !savedRef.current) return
    const timer = setTimeout(() => persistSaved(nameRef.current.trim() || analysisName.trim() || t('reports.untitledReport')), 800)
    return () => clearTimeout(timer)
  }, [dirty, analysisName, persistSaved, t])

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Title row + actions */}
      <div style={{ padding: '14px 20px 6px', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 8 }}>
        <h2 style={{ margin: 0, fontSize: 18, fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-secondary)' }}>
          <Icon icon={faNotebookTabs} className="analysis-header-icon" style={{ fontSize: 16 }} />
          {t('reports.reportLabel')}
          <EditableTitleSuffix
            name={analysisName}
            onRename={commitTitle}
            autoEdit={!isExisting}
            placeholder={t('reports.untitledPlaceholder')}
          />
        </h2>
        <div style={{ flex: 1 }} />
        <button className="secondary" style={{ fontSize: 11, padding: '4px 14px' }} onClick={() => (inTab ? inTab.onClose() : window.close())}>
          {t('common.close')}
        </button>
        {isExisting && dirty && (
          <button className="secondary" style={{ fontSize: 11, padding: '4px 14px' }} onClick={handleDiscard}>
            {t('common.discardChanges')}
          </button>
        )}
        <button className="secondary" style={{ fontSize: 11, padding: '4px 14px' }} aria-pressed={showPreview} onClick={togglePreview}>
          {showPreview ? t('reports.hidePreview') : t('reports.showPreview')}
        </button>
        <button className="secondary" style={{ fontSize: 11, padding: '4px 14px' }} disabled={exporting} onClick={handleExport}>
          {exporting ? t('reports.exporting') : t('common.exportPdf')}
        </button>
        {isExisting ? (
          <button style={{ fontSize: 11, padding: '4px 14px' }} disabled={!dirty} onClick={() => handleSave(nameRef.current.trim() || t('reports.untitledReport'))}>
            {dirty ? t('reports.update') : t('analysis.saved')}
          </button>
        ) : (
          <button style={{ fontSize: 11, padding: '4px 14px' }} onClick={() => handleSave(nameRef.current.trim() || t('reports.untitledReport'))}>
            {t('reports.save')}
          </button>
        )}
        <div style={{ width: 36, flexShrink: 0 }} />
      </div>

      {/* The builder on the left, the report as it will be exported on the
          right (GitHub #38); the divider between them can be dragged. */}
      <PanelGroup direction="horizontal" autoSaveId="magnolia-report-split" style={{ flex: 1, minHeight: 0, '--report-bar-height': '36px' } as React.CSSProperties}>
      {/* The whole width while the preview is hidden: a group's sizes must
          add up to 100. */}
      <Panel id="builder" order={1} defaultSize={showPreview ? 50 : 100} minSize={25}>
      <div style={{ height: '100%', display: 'flex', flexDirection: 'column', minWidth: 0 }}>
      {/* Tool toolbar: draggable Section / Text blocks. */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '0 20px', height: 'var(--report-bar-height)', boxSizing: 'border-box', borderBottom: '1px solid var(--border-color)', background: 'var(--bg-panel)', flexShrink: 0 }}>
        <span style={{ fontSize: 11, color: 'var(--text-muted)', marginInlineEnd: 4 }}>{t('reports.dragToAdd')}</span>
        <PaletteChip block="section" icon={faHeading1} label={t('reports.section')} />
        <PaletteChip block="text" icon={faFont} label={t('reports.text')} />
      </div>

      {/* The report list */}
      <div
        style={{ flex: 1, overflow: 'auto', padding: '14px 20px' }}
        onDragOver={(e) => {
          if (!isAcceptedDrag(e)) return
          e.preventDefault()
          e.dataTransfer.dropEffect = dropEffectFor(e)
          if (isReorderDrag(e) && draggingIdRef.current) liveReorder(draggingIdRef.current, e.clientY)
        }}
        {...dropZone(t('reports.canvasHint'))}
        onDrop={(e) => handleDropAt(items.length, e)}
      >
        {items.length === 0 ? (
          <div style={{ padding: 30, textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--font-size-sm)', border: '2px dashed var(--border-color)', borderRadius: 'var(--radius-md)' }}>
            {t('reports.canvasHint')}
          </div>
        ) : (
          <div>
            {items.map((item, idx) => (
              <div
                key={item.id}
                ref={(el) => { if (el) rowEls.current.set(item.id, el); else rowEls.current.delete(item.id) }}
                // While a row reorder is in flight, make the OTHER rows
                // ignore pointer events so dragover falls through to the
                // list container (live reorder) instead of their editable
                // fields showing a text caret as if the item could be
                // dropped inside them. The dragged row itself must keep
                // pointer events — disabling them on the drag source
                // cancels the native drag.
                style={{ opacity: draggingId === item.id ? 0.4 : 1, pointerEvents: draggingId && draggingId !== item.id ? 'none' : undefined }}
              >
                {/* Drop indicator before this row. */}
                <div
                  onDragOver={(e) => { if (isAcceptedDrag(e)) { e.preventDefault(); e.dataTransfer.dropEffect = dropEffectFor(e); if (!isReorderDrag(e)) setDragOverIdx(idx) } }}
                  onDragLeave={() => setDragOverIdx((c) => (c === idx ? null : c))}
                  onDrop={(e) => handleDropAt(idx, e)}
                  style={{ height: 8, borderRadius: 2, background: dragOverIdx === idx ? 'var(--accent)' : 'transparent' }}
                />
                <ReportRow
                  item={item}
                  label={resolveItemLabel(item)}
                  onRemove={() => removeItem(item.id)}
                  onUpdate={(patch) => updateItem(item.id, patch)}
                  onSetOption={(key, value) => setAnalysisOption(item.id, key, value)}
                  onReorderStart={(e) => {
                    e.dataTransfer.setData(REORDER_MIME, item.id)
                    e.dataTransfer.effectAllowed = 'move'
                    const rowEl = rowEls.current.get(item.id)
                    if (rowEl) {
                      const rect = rowEl.getBoundingClientRect()
                      e.dataTransfer.setDragImage(rowEl, e.clientX - rect.left, e.clientY - rect.top)
                    }
                    draggingIdRef.current = item.id
                    setDraggingId(item.id)
                  }}
                  onReorderEnd={endReorder}
                />
              </div>
            ))}
          </div>
        )}
      </div>
      </div>
      </Panel>
      {showPreview && (
        <>
          <PanelResizeHandle style={{ width: 1, background: 'var(--border-color)', cursor: 'col-resize' }} />
          <Panel id="preview" order={2} defaultSize={50} minSize={25}>
            <ReportPreview title={analysisName} items={items} />
          </Panel>
        </>
      )}
      </PanelGroup>

    </div>
  )
}

function PaletteChip({ block, icon, label }: { block: 'section' | 'text'; icon: typeof faHeading1; label: string }) {
  const { t } = useTranslation()
  return (
    <div
      draggable
      onDragStart={(e) => {
        e.dataTransfer.setData(BLOCK_MIME, block)
        e.dataTransfer.effectAllowed = 'copy'
      }}
      title={t('reports.dragOntoList', { block: label })}
      style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)', background: 'var(--bg-tertiary)', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', padding: '3px 10px', cursor: 'grab' }}
    >
      <Icon icon={icon} className={PALETTE_ICON_CLASS} style={{ fontSize: 11, color: 'var(--text-muted)' }} />
      {label}
    </div>
  )
}

type SetOption = <K extends keyof AnalysisItemOptions>(key: K, value: AnalysisItemOptions[K]) => void

function ReportRow({
  item,
  label,
  onRemove,
  onUpdate,
  onSetOption,
  onReorderStart,
  onReorderEnd
}: {
  item: ReportItem
  label: string
  onRemove: () => void
  onUpdate: (patch: Partial<ReportItem>) => void
  onSetOption: SetOption
  onReorderStart: (e: React.DragEvent) => void
  onReorderEnd: () => void
}) {
  const { t } = useTranslation()
  const caps = item.kind === 'analysis' ? ANALYSIS_CAPS[item.toolType] ?? {} : {}
  return (
    <div style={{ border: '1px solid var(--border-color)', borderRadius: 'var(--radius-md)', background: 'var(--bg-secondary)', marginBottom: 2, padding: '8px 10px' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <span
          draggable
          onDragStart={onReorderStart}
          onDragEnd={onReorderEnd}
          title={t('analysis.dragToReorder')}
          style={{ cursor: 'grab', color: 'var(--text-muted)', flexShrink: 0, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', padding: '6px 7px', margin: '-4px -3px', borderRadius: 'var(--radius-sm)' }}
        >
          <Icon icon={faBars} style={{ fontSize: 16 }} />
        </span>
        <Icon icon={itemIcon(item)} className={PALETTE_ICON_CLASS} style={{ fontSize: 12, color: 'var(--text-muted)', flexShrink: 0 }} />
        <span style={{ fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.04em', color: 'var(--text-muted)', flexShrink: 0 }}>{reportItemTypeLabel(item)}</span>
        <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 500, color: 'var(--text-primary)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
          {item.kind !== 'section' && item.kind !== 'text' ? label : ''}
        </span>
        <span {...keyActivate({ label: t('common.remove') })} onClick={onRemove} title={t('common.remove')} style={{ cursor: 'pointer', color: 'var(--text-muted)', flexShrink: 0, display: 'inline-flex' }}>
          <Icon icon={faXmark} style={{ fontSize: 12 }} />
        </span>
      </div>

      {/* Quote / memo / document: a preview of the content. */}
      {(item.kind === 'quote' || item.kind === 'memo' || item.kind === 'document') && (() => {
        const snippet = resolveItemSnippet(item)
        if (!snippet) return null
        return (
          <div style={{ marginTop: 6, paddingInlineStart: 28, fontSize: 11, color: 'var(--text-muted)', whiteSpace: 'pre-wrap', display: '-webkit-box', WebkitLineClamp: 3, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
            {item.kind === 'quote' ? `“${snippet}”` : snippet}
          </div>
        )
      })()}

      {/* Section: editable heading text + H1 / H2 level. */}
      {item.kind === 'section' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 8 }}>
          <div style={{ display: 'inline-flex', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', overflow: 'hidden', flexShrink: 0 }}>
            {([[1, t('reports.section')], [2, t('reports.subsection')]] as const).map(([lvl, label]) => {
              const active = (item.level ?? 1) === lvl
              return (
                <button
                  key={lvl}
                  onClick={() => onUpdate({ level: lvl })}
                  title={t('reports.headingLevel', { label, level: lvl })}
                  style={{ fontSize: 11, fontWeight: 600, padding: '5px 10px', border: 'none', cursor: 'pointer', background: active ? 'var(--accent)' : 'var(--bg-tertiary)', color: active ? '#fff' : 'var(--text-secondary)' }}
                >
                  {label}
                </button>
              )
            })}
          </div>
          <input
            type="text"
            value={item.title}
            placeholder={t('reports.sectionHeading')}
            onChange={(e) => onUpdate({ title: e.target.value })}
            style={{ flex: 1, minWidth: 0, fontSize: 14, fontWeight: 600, padding: '5px 8px', border: '1px solid var(--border-color)', borderRadius: 'var(--radius-sm)', background: 'var(--bg-input)', color: 'var(--text-primary)' }}
          />
        </div>
      )}

      {/* Text: inline rich-text editor (stored as markdown; no headings). */}
      {item.kind === 'text' && (
        <div style={{ marginTop: 8 }}>
          <MarkdownEditor value={item.content} onChange={(md) => onUpdate({ content: md })} style={{ minHeight: 90 }} headings={false} label={t('reports.text')} />
        </div>
      )}

      {/* Query: its map too. */}
      {item.kind === 'query' && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 8, paddingInlineStart: 28, flexWrap: 'wrap' }}>
          <OptionToggle label={t('reports.includeMap')} checked={!!item.map} onChange={(v) => onUpdate({ map: v })} />
        </div>
      )}

      {/* Analysis: display options. */}
      {item.kind === 'analysis' && (caps.totalsOnly || caps.binary || caps.visual || caps.wordCloud || caps.grid || caps.uncoded) && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginTop: 8, paddingInlineStart: 28, flexWrap: 'wrap' }}>
          {(caps.wordCloud || caps.grid) && <TableOption item={item} onSetOption={onSetOption} />}
          {caps.totalsOnly && (
            <OptionToggle label={t('reports.totalsOnly')} checked={!!item.options.totalsOnly} onChange={(v) => onSetOption('totalsOnly', v)} />
          )}
          {caps.binary && (
            <OptionToggle label={t('reports.binary')} checked={!!item.options.binary} onChange={(v) => onSetOption('binary', v)} />
          )}
          {caps.visual && (
            <VisualOption item={item} onSetOption={onSetOption} />
          )}
          {caps.uncoded && <UncodedOption item={item} onSetOption={onSetOption} />}
          {(caps.grid || caps.wordCloud) && <ChartOptions item={item} onSetOption={onSetOption} />}
        </div>
      )}
    </div>
  )
}

/** Code Orders: whether to leave out the uncoded segments. */
function UncodedOption({ item, onSetOption }: { item: Extract<ReportItem, { kind: 'analysis' }>; onSetOption: SetOption }) {
  const { t } = useTranslation()
  const config = useProjectStore((s) => s.savedAnalyses?.find((a) => a.guid === item.refGuid)?.config) as { excludeUncoded?: boolean } | undefined
  return <OptionToggle label={t('codeOrders.excludeUncoded')} checked={item.options.excludeUncoded ?? !!config?.excludeUncoded} onChange={(v) => onSetOption('excludeUncoded', v)} />
}

/** Whether the table is drawn as boxes. */
function VisualOption({ item, onSetOption }: { item: Extract<ReportItem, { kind: 'analysis' }>; onSetOption: SetOption }) {
  const { t } = useTranslation()
  const config = useProjectStore((s) => s.savedAnalyses?.find((a) => a.guid === item.refGuid)?.config)
  return <OptionToggle label={t('reports.visual')} checked={showsVisual(config, item.options)} onChange={(v) => onSetOption('visual', v)} />
}

/** Whether to include the table with the charts. With none, it always is. */
function TableOption({ item, onSetOption }: { item: Extract<ReportItem, { kind: 'analysis' }>; onSetOption: SetOption }) {
  const { t } = useTranslation()
  const config = useProjectStore((s) => s.savedAnalyses?.find((a) => a.guid === item.refGuid)?.config)
  return (
    <OptionToggle
      label={t('reports.table')}
      checked={showsTable(config, item.options)}
      disabled={!showsCharts(config, item.options)}
      onChange={(v) => onSetOption('table', v)}
    />
  )
}

/** Code and Word Frequencies' charts, what they show (All, or one of the
 *  table's documents or groups), and what Code Frequencies' 100% is. */
function ChartOptions({ item, onSetOption }: { item: Extract<ReportItem, { kind: 'analysis' }>; onSetOption: SetOption }) {
  const { t } = useTranslation()
  const config = useProjectStore((s) => s.savedAnalyses?.find((a) => a.guid === item.refGuid)?.config)
  const sources = useDocumentStore((s) => s.sources)
  const ofWords = item.toolType === 'word-frequencies'
  const grid = !ofWords && showsGrid(config, item.options)
  const cloud = ofWords && showsCloud(config, item.options)
  const bars = showsBars(config, item.options)
  const shown = grid || bars || cloud
  const columns = useMemo(() => {
    void sources
    if (!shown || !config) return []
    return ofWords ? wordFrequencyColumns(config) : codeFrequencyColumns(config)
  }, [shown, ofWords, config, sources])
  const bands: { band: string | null; columns: typeof columns }[] = []
  for (const c of columns) {
    if (bands.length && bands[bands.length - 1].band === c.band) bands[bands.length - 1].columns.push(c)
    else bands.push({ band: c.band, columns: [c] })
  }
  return (
    <>
      <OptionToggle label={t('reports.barChart')} checked={bars} onChange={(v) => onSetOption('barChart', v)} />
      {ofWords
        ? <OptionToggle label={t('reports.wordCloud')} checked={cloud} onChange={(v) => onSetOption('wordCloud', v)} />
        : <OptionToggle label={t('codeFreq.grid')} checked={grid} onChange={(v) => onSetOption('grid', v)} />}
      {bars && !ofWords && (
        <OptionToggle
          label={t('codeFreq.nestSubcodes')}
          checked={item.options.nestSubcodes ?? !!(config as { nestSubcodes?: boolean } | undefined)?.nestSubcodes}
          onChange={(v) => onSetOption('nestSubcodes', v)}
        />
      )}
      {shown && (
        <select
          aria-label={t('codeFreq.chart')}
          value={columns.some((c) => c.id === item.options.chartColumn) ? item.options.chartColumn : ''}
          onChange={(e) => onSetOption('chartColumn', e.target.value || undefined)}
          style={{ fontSize: 11, maxWidth: 240 }}
        >
          <option value="">{t('codeFreq.gridAll')}</option>
          {bands.map((b, i) => {
            const options = b.columns.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)
            return b.band === null ? options : <optgroup key={i} label={b.band}>{options}</optgroup>
          })}
        </select>
      )}
      {shown && !ofWords && (
        <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-secondary)' }}>
          {t('codeFreq.percentOf')}
          <select
            value={item.options.percentOf ?? percentOfConfig(config as { percentOf?: PercentOf } | undefined, true)}
            onChange={(e) => onSetOption('percentOf', e.target.value as PercentOf)}
            style={{ fontSize: 11 }}
          >
            <option value="coding">{t('codeFreq.codings')}</option>
            <option value="document">{t('codeFreq.documentLength')}</option>
          </select>
        </label>
      )}
    </>
  )
}

function OptionToggle({ label, checked, disabled, onChange }: { label: string; checked: boolean; disabled?: boolean; onChange: (v: boolean) => void }) {
  return (
    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 11, color: 'var(--text-secondary)', cursor: disabled ? 'default' : 'pointer', opacity: disabled ? 0.6 : 1 }}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
      {label}
    </label>
  )
}
