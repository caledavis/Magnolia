import { useState, useCallback, useRef, useMemo, useEffect } from 'react'
import { Panel, PanelGroup, PanelResizeHandle } from 'react-resizable-panels'
import { useDocumentStore, surveyEntityKey, parseSurveyEntityKey, type DocumentFolder } from '../../stores/document-store'
import { useTagStore } from '../../stores/tag-store'
import { Icon, faFolder, faFolderPlus, faTag, faChevronDown, faChevronRight, faXmark, faUpRightFromSquare, faDownLeftAndUpRightToCenter, faPlus, faMagnifyingGlass, faNotebookPen, faLocationDot, SURVEY_ICON, SURVEY_RESPONDENT_ICON, SURVEY_QUESTION_ICON } from '../Icon'
import type { TextSource, TagCategory, TagCategoryType, SurveyFormatData, SurveyEntityRef, GeoLocation } from '../../models/types'
import { EditLocationDialog } from '../Geo/EditLocationDialog'
import { useEditLocationStore } from '../Geo/edit-location-store'
import { sourceTypeFromExtension } from '../../utils/format-registry'
import { useClampedMenuPosition } from '../../utils/use-clamped-menu-position'
import { useIconTint, iconTintKindForSourceType, PALETTE_ICON_CLASS } from '../../utils/icon-tint'
import { iconForSource, resolvedSourceType } from '../../utils/source-icon'
import { sortTagsForCategory, sortListOptions } from '../../utils/sort-tags'
import { useSurveyViewStore } from '../../stores/survey-view-store'
import { buildCellText } from '../../utils/survey/cell-text'
import { RESPONDENTS_GROUP_MIME } from '../Analysis/group-by'
import { useProjectStore, useCheckoutLockedBy, checkoutLockedTitle } from '../../stores/project-store'
import { isNotebook, noteData, sortNotes } from '../../utils/notes'
import { makeNotebookTabId } from '../../utils/tab-ids'
import { useTranslation } from 'react-i18next'
import { formatNumber } from '../../i18n'
import { NAME_SORTS, type NameSort } from '../../utils/pane-sort'
import { rowGuid, rowsByFolder, type PaneRow } from '../../utils/document-order'
import { SortMenuButton, SortMenuItems } from '../SortMenuButton'
import { Submenu } from '../Submenu'
import { useTreeKeyboard } from '../../utils/use-tree-keyboard'
import { keyActivate } from '../../utils/key-activate'

// Prefer the source's declared type (set on import for audio/video/image/
// pdf). Only fall back to sniffing the filename for sources whose type is
// unset or whose name carries a telling extension. Foreign QDPX imports
// (e.g. MAXQDA) name sources WITHOUT extensions — "New Recording 11",
// "magnoliasolid" — so a filename-only sniff mis-icons every media file as
// a generic document; trusting sourceType fixes that.

interface Props {
  /** Called when the user drags a CSV onto the document browser. The
   *  caller is responsible for parsing the CSV, queuing the survey-
   *  preview dialog, and (on confirm) adding the source to the right
   *  folder. We hand the raw bytes + suggested name + folder so the
   *  preview UI can stay in App.tsx alongside the queue state. */
  onSurveyImport?: (csv: string, suggestedName: string, folderGuid?: string) => void
  showManageDocTags?: boolean
  onCloseManageDocTags?: () => void
  onClose?: () => void
  onPopOut?: () => void
  isPoppedOut?: boolean
}

type TagDropTarget =
  | { kind: 'document'; guid: string }
  | { kind: 'respondent' | 'question'; sourceGuid: string; id: string }

/** Apply dropped tags to the right place: if the drop target is part of
 *  the current multi-selection, tag every selected document AND survey
 *  respondent/question; otherwise just the target. Reads store state
 *  directly so both the document and survey-row drop handlers share one
 *  implementation. */
function applyTagDropToSelection(tagGuids: string[], target: TagDropTarget): void {
  const tag = useTagStore.getState()
  const { selectedDocumentGuids, selectedSurveyEntities } = useDocumentStore.getState()
  const targetSelected =
    target.kind === 'document'
      ? selectedDocumentGuids.has(target.guid)
      : selectedSurveyEntities.has(
          surveyEntityKey(target.kind === 'respondent' ? 'resp' : 'quest', target.sourceGuid, target.id)
        )

  let entities: TagDropTarget[]
  if (targetSelected) {
    entities = []
    for (const g of selectedDocumentGuids) entities.push({ kind: 'document', guid: g })
    for (const key of selectedSurveyEntities) {
      const p = parseSurveyEntityKey(key)
      if (p) entities.push({ kind: p.kind === 'resp' ? 'respondent' : 'question', sourceGuid: p.sourceGuid, id: p.id })
    }
  } else {
    entities = [target]
  }

  for (const tg of tagGuids) {
    for (const e of entities) {
      if (e.kind === 'document') tag.assignTagToDocument(tg, e.guid)
      else if (e.kind === 'respondent') tag.assignTagToSurveyRespondent(tg, e.sourceGuid, e.id)
      else tag.assignTagToSurveyQuestion(tg, e.sourceGuid, e.id)
    }
  }
}

function FolderItem({
  folder,
  rows,
  selectedGuids,
  viewedGuid,
  depth,
  onSelectDocument,
  onViewDocument,
  onContextMenuDoc,
  onContextMenuFolder,
  onRenameDoc,
  onFileDrop,
  editingDocGuid,
  onStartEditingDoc,
  onStopEditingDoc,
  getTagsForDocument,
  onTagDrop,
  onTagCountClick,
  onReorderDoc,
  onViewSurveyChild,
  onContextMenuSurveyChild,
  selectedSurveyEntities,
  onToggleSurveyEntity,
  searchQuery,
  onNewNote

}: {
  folder: DocumentFolder
  /** What's listed directly inside each folder, in order. */
  rows: Map<string | null, PaneRow[]>
  selectedGuids: Set<string>
  viewedGuid: string | null
  depth: number
  onSelectDocument: (guid: string, e: React.MouseEvent) => void
  onViewDocument: (guid: string) => void
  onContextMenuDoc: (e: React.MouseEvent, guid: string) => void
  onContextMenuFolder: (e: React.MouseEvent, guid: string) => void
  onRenameDoc: (guid: string, name: string) => void
  onFileDrop: (filePaths: string[], folderGuid?: string) => void
  editingDocGuid: string | null
  onStartEditingDoc: (guid: string) => void
  onStopEditingDoc: () => void
  getTagsForDocument: (guid: string) => { guid: string; name: string }[]
  onTagDrop: (tagGuids: string[], sourceGuid: string) => void
  onTagCountClick: (target: TagDialogTarget, anchor: DOMRect) => void
  onReorderDoc: (draggedGuids: string[], siblingGuid: string, position: 'before' | 'after') => void
  onViewSurveyChild: (
    surveyGuid: string,
    kind: 'summary' | 'respondent' | 'question',
    childId?: string
  ) => void
  onContextMenuSurveyChild: (
    e: React.MouseEvent,
    sourceGuid: string,
    kind: 'respondent' | 'question',
    id: string,
    label: string
  ) => void
  selectedSurveyEntities: Set<string>
  onToggleSurveyEntity: (sourceGuid: string, kind: 'respondent' | 'question', id: string) => void
  /** Trimmed, lowercased active search filter ('' when no search is
   *  running). `rows` already arrive pre-filtered to
   *  what should be visible — this is only used to tell whether THIS
   *  folder is a genuine name match (full opacity) or shown purely as
   *  ancestor context for a match further down (dimmed), and to force
   *  the tree open so nested matches aren't hidden by a manual collapse. */
  searchQuery: string
  /** Create a note in this notebook. */
  onNewNote: (notebookGuid: string) => void

}) {
  const { t } = useTranslation()
  const tint = useIconTint()
  const [expanded, setExpanded] = useState(true)
  const [isDragOver, setIsDragOver] = useState(false)
  const rowRef = useRef<HTMLDivElement>(null)
  /** Dropping here would put it beside this folder, not in it. */
  const [dropPosition, setDropPosition] = useState<'before' | 'after' | null>(null)
  const searchActive = searchQuery.length > 0
  const isSearchMatch = !searchActive || folder.name.toLowerCase().includes(searchQuery)
  const effectiveExpanded = expanded || searchActive
  const dragCounterRef = useRef(0)
  const moveSourceToFolder = useDocumentStore((s) => s.moveSourceToFolder)
  const moveFolderToFolder = useDocumentStore((s) => s.moveFolderToFolder)

  const notebook = isNotebook(folder)
  const overviewOpen = notebook && viewedGuid === makeNotebookTabId(folder.guid)
  const children = rows.get(folder.guid) ?? []
  // A notebook takes notes only; a folder takes anything but notes (and
  // notebooks, which are folders). Drag data can't be read until drop,
  // so the store has the final say on documents — this only stops
  // a notebook from lighting up for folders and files.
  const acceptsDrag = (types: readonly string[]) =>
    types.includes('application/x-magnolia-doc-reorder') ||
    (!notebook && (types.includes('application/x-magnolia-folder') || types.includes('Files')))

  /** The top and bottom edges of the row are for dropping beside the folder.
   *  With its contents showing below, only the top one is: under its row is
   *  inside it. */
  const edgeAt = (e: React.DragEvent): 'before' | 'after' | null => {
    if (!isRowDrag(e.dataTransfer.types) || !rowRef.current) return null
    const rect = rowRef.current.getBoundingClientRect()
    const ratio = (e.clientY - rect.top) / rect.height
    if (ratio < 0.3) return 'before'
    return ratio > 0.7 && !(effectiveExpanded && children.length > 0) ? 'after' : null
  }

  return (
    <div>
      <div
        ref={rowRef}
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '3px 8px',
          paddingInlineStart: 8 + depth * 16,
          cursor: 'pointer',
          borderRadius: 'var(--radius-sm)',
          background: isDragOver && !dropPosition ? 'var(--accent)' : overviewOpen ? 'var(--selection-bg)' : 'transparent',
          fontSize: 'var(--font-size-sm)',
          fontWeight: overviewOpen ? 700 : 600,
          outline: isDragOver && !dropPosition ? '1px dashed var(--accent-hover)' : 'none',
          opacity: isSearchMatch ? 1 : 0.45,
          transition: 'background 0.1s'
        }}
        draggable
        onDragStart={(e) => {
          e.dataTransfer.setData('application/x-magnolia-folder', folder.guid)
          // Side-channel MIME carrying the folder name so analysis-window
          // chips can render it even when the analysis window's snapshot
          // of docStore.folders is stale (e.g. window was opened before
          // the folder was created). The original guid-only MIME stays
          // for legacy receivers (DocumentBrowser's own move targets).
          e.dataTransfer.setData('application/x-magnolia-folder-info', JSON.stringify({
            guid: folder.guid,
            name: folder.name
          }))
          // Relationship-map JSON payload — drop a folder onto a map and
          // it lands as a single chip-style element representing the
          // folder. Mirrors how categories drop as one node.
          e.dataTransfer.setData('application/json', JSON.stringify({
            kind: 'folder',
            entityGuid: folder.guid,
            label: folder.name
          }))
          // copyMove (not just move) so analysis tools that drop a folder
          // as a "Group by" entry can request dropEffect 'copy' without
          // the browser rejecting the drag. The DocumentBrowser's own
          // targets continue to use 'move' semantics for reparenting.
          e.dataTransfer.effectAllowed = 'copyMove'
        }}
        onDragEnter={(e) => {
          if (acceptsDrag(e.dataTransfer.types) || isRowDrag(e.dataTransfer.types)) {
            e.preventDefault()
            setDropPosition(edgeAt(e))
            dragCounterRef.current++
            setIsDragOver(true)
          }
        }}
        onDragOver={(e) => {
          const edge = edgeAt(e)
          // A notebook takes no folders, but one can go above or below it.
          const beside = isRowDrag(e.dataTransfer.types) && !acceptsDrag(e.dataTransfer.types)
          setDropPosition(edge ?? (beside ? 'before' : null))
          if (acceptsDrag(e.dataTransfer.types) || edge || beside) {
            e.preventDefault()
            e.dataTransfer.dropEffect = e.dataTransfer.types.includes('Files') ? 'copy' : 'move'
          }
        }}
        onDragLeave={() => {
          dragCounterRef.current--
          if (dragCounterRef.current <= 0) {
            dragCounterRef.current = 0
            setIsDragOver(false)
            setDropPosition(null)
          }
        }}
        onDrop={(e) => {
          e.preventDefault()
          e.stopPropagation()
          dragCounterRef.current = 0
          setIsDragOver(false)
          const beside = edgeAt(e) ?? (isRowDrag(e.dataTransfer.types) && !acceptsDrag(e.dataTransfer.types) ? 'before' : null)
          setDropPosition(null)
          const dragged = draggedRows(e.dataTransfer)
          // Notes can't leave notebooks: one dropped on a notebook's edge
          // goes into it.
          const isNote = (g: string) => useDocumentStore.getState().sources.find((s) => s.guid === g)?.sourceType === 'note'
          if (beside && !(notebook && dragged.some(isNote))) {
            onReorderDoc(dragged, folder.guid, beside)
            return
          }
          if (!acceptsDrag(e.dataTransfer.types)) return

          // Handle file drops from OS
          if (e.dataTransfer.files.length > 0) {
            const paths = Array.from(e.dataTransfer.files).map((f) => window.api.getPathForFile(f)).filter(Boolean)
            if (paths.length > 0) {
              onFileDrop(paths, folder.guid)
              setExpanded(true)
              return
            }
          }

          const docsData = e.dataTransfer.getData('application/x-magnolia-docs')
          const docGuid = e.dataTransfer.getData('application/x-magnolia-doc-reorder')
          const docGuids: string[] = docsData ? JSON.parse(docsData) : docGuid ? [docGuid] : []
          if (docGuids.length > 0) {
            for (const g of docGuids) moveSourceToFolder(g, folder.guid)
            setExpanded(true)
            return
          }
          const folderGuid = e.dataTransfer.getData('application/x-magnolia-folder')
          if (folderGuid && folderGuid !== folder.guid) {
            moveFolderToFolder(folderGuid, folder.guid)
            setExpanded(true)
          }
        }}
        // A notebook opens on its overview, as a survey opens on its
        // summary; its arrow folds it. A folder folds wherever it's clicked.
        onClick={() => {
          if (notebook) useDocumentStore.getState().openToolTab(makeNotebookTabId(folder.guid))
          else setExpanded(!expanded)
        }}
        onContextMenu={(e) => onContextMenuFolder(e, folder.guid)}
        data-notebook-guid={notebook ? folder.guid : undefined}
        data-folder-guid={folder.guid}
        role="treeitem"
        aria-level={depth + 1}
        aria-expanded={effectiveExpanded}
        aria-selected={overviewOpen}
        data-tree-enter="click"
      >
        <DropLine position={dropPosition} indent={8 + depth * 16} />
        {/* The fold control (for the keyboard, too: use-tree-keyboard). A
            folder folds wherever it's clicked, so its arrow passes the
            click on; a notebook's arrow folds it, its row opens it. */}
        <span
          data-tree-toggle
          style={{ display: 'contents' }}
          onClick={notebook ? (e: React.MouseEvent) => { e.stopPropagation(); setExpanded(!expanded) } : undefined}
        >
          <Icon
            icon={effectiveExpanded ? faChevronDown : faChevronRight}
            style={{ fontSize: 9, flexShrink: 0, width: 10, textAlign: 'center', opacity: 0.6 }}
          />
        </span>
        <Icon className={PALETTE_ICON_CLASS} icon={notebook ? faNotebookPen : faFolder} style={{ fontSize: 13, flexShrink: 0, width: 16, textAlign: 'center', opacity: 0.75, color: 'var(--text-muted)', ...tint('folder') }} />
        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {folder.name}
        </span>
        {notebook && (
          <button
            className="folder-row-add"
            title={t('documents.newNote')}
            aria-label={t('documents.newNoteIn', { folder: folder.name })}
            onClick={(e) => {
              e.stopPropagation()
              setExpanded(true)
              onNewNote(folder.guid)
            }}
          >
            <Icon icon={faPlus} />
          </button>
        )}
      </div>
      {effectiveExpanded && (
        <>
          {children.map(({ folder: child, source }) => {
            if (child) return (
            <FolderItem
              key={child.guid}
              folder={child}
              rows={rows}
              selectedGuids={selectedGuids}
              viewedGuid={viewedGuid}
              depth={depth + 1}
              onSelectDocument={onSelectDocument}
              onViewDocument={onViewDocument}
              onContextMenuDoc={onContextMenuDoc}
              onContextMenuFolder={onContextMenuFolder}
              onRenameDoc={onRenameDoc}
              onFileDrop={onFileDrop}
              editingDocGuid={editingDocGuid}
              onStartEditingDoc={onStartEditingDoc}
              onStopEditingDoc={onStopEditingDoc}
              getTagsForDocument={getTagsForDocument}
              onTagDrop={onTagDrop}
              onTagCountClick={onTagCountClick}
              onReorderDoc={onReorderDoc}
              onViewSurveyChild={onViewSurveyChild}
              onContextMenuSurveyChild={onContextMenuSurveyChild}
              selectedSurveyEntities={selectedSurveyEntities}
              onToggleSurveyEntity={onToggleSurveyEntity}
              searchQuery={searchQuery}
              onNewNote={onNewNote}
            />
            )
            return source.sourceType === 'survey' ? (
              <SurveyItem
                key={source.guid}
                source={source}
                selectedGuids={selectedGuids}
                viewedGuid={viewedGuid}
                depth={depth + 1}
                editing={editingDocGuid === source.guid}
                onSelectDocument={onSelectDocument}
                onContextMenu={onContextMenuDoc}
                onRename={onRenameDoc}
                onStopEditing={onStopEditingDoc}
                onViewSurveyChild={onViewSurveyChild}
                onContextMenuSurveyChild={onContextMenuSurveyChild}
                selectedSurveyEntities={selectedSurveyEntities}
                onToggleSurveyEntity={onToggleSurveyEntity}
                onTagCountClick={onTagCountClick}
                onReorder={onReorderDoc}
              />
            ) : (
              <DocItem
                key={source.guid}
                source={source}
                selectedGuids={selectedGuids}
                viewedGuid={viewedGuid}
                depth={depth + 1}
                editing={editingDocGuid === source.guid}
                onSelectDocument={onSelectDocument}
                onViewDocument={onViewDocument}
                onContextMenu={onContextMenuDoc}
                onRename={onRenameDoc}
                onStopEditing={onStopEditingDoc}
                getTagsForDocument={getTagsForDocument}
                onTagDrop={onTagDrop}
                onTagCountClick={onTagCountClick}
                onReorder={onReorderDoc}
              />
            )
          })}
        </>
      )}
    </div>
  )
}

/** A drag of documents or a folder within the pane. */
const isRowDrag = (types: readonly string[]) =>
  types.includes('application/x-magnolia-doc-reorder') || types.includes('application/x-magnolia-folder')

/** The guids of the documents, or the folder, being dropped. */
function draggedRows(data: DataTransfer): string[] {
  const docs = data.getData('application/x-magnolia-docs')
  if (docs) return JSON.parse(docs)
  const guid = data.getData('application/x-magnolia-doc-reorder') || data.getData('application/x-magnolia-folder')
  return guid ? [guid] : []
}

/** Which half of a row the pointer is in. */
function halfOf(e: React.DragEvent, row: HTMLElement): 'before' | 'after' {
  const rect = row.getBoundingClientRect()
  return (e.clientY - rect.top) / rect.height < 0.5 ? 'before' : 'after'
}

/** The line showing where a drop will go, along an edge of a row (which must
 *  be positioned). */
function DropLine({ position, indent }: { position: 'before' | 'after' | null; indent: number }) {
  if (!position) return null
  return (
    <div
      style={{
        position: 'absolute',
        insetInlineStart: indent,
        insetInlineEnd: 8,
        height: 2,
        background: 'var(--accent)',
        borderRadius: 1,
        ...(position === 'before' ? { top: 0 } : { bottom: 0 }),
        pointerEvents: 'none',
        zIndex: 10
      }}
    />
  )
}

function DocItem({
  source,
  selectedGuids,
  viewedGuid,
  depth,
  editing,
  onSelectDocument,
  onViewDocument,
  onContextMenu,
  onRename,
  onStopEditing,
  getTagsForDocument,
  onTagDrop,
  onTagCountClick,
  onReorder,

}: {
  source: TextSource
  selectedGuids: Set<string>
  viewedGuid: string | null
  depth: number
  editing: boolean
  onSelectDocument: (guid: string, e: React.MouseEvent) => void
  onViewDocument: (guid: string) => void
  onContextMenu: (e: React.MouseEvent, guid: string) => void
  onRename: (guid: string, name: string) => void
  onStopEditing: () => void
  getTagsForDocument: (guid: string) => { guid: string; name: string }[]
  onTagDrop: (tagGuids: string[], sourceGuid: string) => void
  onTagCountClick: (target: TagDialogTarget, anchor: DOMRect) => void
  onReorder: (draggedGuids: string[], siblingGuid: string, position: 'before' | 'after') => void

}) {
  const { t } = useTranslation()
  const tint = useIconTint()
  const docTags = getTagsForDocument(source.guid)
  const isSelected = selectedGuids.has(source.guid)
  const isViewed = viewedGuid === source.guid
  // Renaming a note edits its title; the timestamp prefix follows the
  // note's date and time.
  const editableName = source.sourceType === 'note' ? noteData(source).title : source.name
  const [editName, setEditName] = useState(editableName)
  const [isTagDragOver, setIsTagDragOver] = useState(false)
  const [dropPosition, setDropPosition] = useState<'before' | 'after' | null>(null)
  const tagDragCounter = useRef(0)
  const reorderDragCounter = useRef(0)
  // A notebook's notes are listed by date, and folders can't go in one.
  const acceptsRow = (types: readonly string[]) => source.sourceType !== 'note' && isRowDrag(types)
  const rowRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (editing) setEditName(editableName)
  }, [editing, editableName])

  return (
    <div
      ref={rowRef}
      draggable={!editing}
      onDragStart={(e) => {
        e.dataTransfer.setData('application/x-magnolia-doc-reorder', source.guid)
        // Also include all selected guids for multi-drag
        const guids = selectedGuids.has(source.guid) && selectedGuids.size > 1
          ? Array.from(selectedGuids)
          : [source.guid]
        e.dataTransfer.setData('application/x-magnolia-docs', JSON.stringify(guids))
        // Relationship-map JSON payload. Names for multi-drag come from
        // the doc-store so each dragged doc lands with its real label.
        const allSources = useDocumentStore.getState().sources
        const nameByGuid = new Map(allSources.map((s) => [s.guid, s.name]))
        const sourceTypeByGuid = new Map(
          allSources.map((s) => [s.guid, (s as { sourceType?: string }).sourceType])
        )
        if (guids.length === 1) {
          e.dataTransfer.setData('application/json', JSON.stringify({
            kind: 'document',
            entityGuid: source.guid,
            label: source.name,
            sourceType: (source as { sourceType?: string }).sourceType
          }))
        } else {
          e.dataTransfer.setData('application/json', JSON.stringify({
            kind: 'multi',
            items: guids.map((g) => ({
              kind: 'document',
              entityGuid: g,
              label: nameByGuid.get(g) ?? t('common.document'),
              sourceType: sourceTypeByGuid.get(g)
            }))
          }))
        }
        e.dataTransfer.effectAllowed = 'move'

        // Custom drag ghost for multi-drag
        if (guids.length > 1) {
          const ghost = document.createElement('div')
          ghost.textContent = `${guids.length} documents`
          ghost.style.cssText = 'position:fixed;left:-9999px;top:0;padding:4px 10px;border-radius:4px;background:var(--accent,#4a9eff);color:#fff;font-size:12px;font-weight:600;white-space:nowrap;'
          document.body.appendChild(ghost)
          e.dataTransfer.setDragImage(ghost, 0, 0)
          requestAnimationFrame(() => document.body.removeChild(ghost))
        }
      }}
      onDragEnter={(e) => {
        if (e.dataTransfer.types.includes('application/x-magnolia-tag')) {
          e.preventDefault()
          tagDragCounter.current++
          setIsTagDragOver(true)
        }
        if (acceptsRow(e.dataTransfer.types) || e.dataTransfer.types.includes('application/x-magnolia-doc-reorder')) {
          e.preventDefault()
          reorderDragCounter.current++
        }
      }}
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes('application/x-magnolia-tag')) {
          e.preventDefault()
          e.dataTransfer.dropEffect = 'copy'
        }
        if (acceptsRow(e.dataTransfer.types) || e.dataTransfer.types.includes('application/x-magnolia-doc-reorder')) {
          e.preventDefault()
          e.dataTransfer.dropEffect = 'move'
          if (rowRef.current) setDropPosition(halfOf(e, rowRef.current))
        }
      }}
      onDragLeave={() => {
        tagDragCounter.current--
        if (tagDragCounter.current <= 0) {
          tagDragCounter.current = 0
          setIsTagDragOver(false)
        }
        reorderDragCounter.current--
        if (reorderDragCounter.current <= 0) {
          reorderDragCounter.current = 0
          setDropPosition(null)
        }
      }}
      onDrop={(e) => {
        const tagData = e.dataTransfer.getData('application/x-magnolia-tag')
        if (tagData) {
          e.preventDefault()
          e.stopPropagation()
          tagDragCounter.current = 0
          setIsTagDragOver(false)
          const tagGuids = JSON.parse(tagData) as string[]
          onTagDrop(tagGuids, source.guid)
          return
        }
        const guids = draggedRows(e.dataTransfer)
        if (guids.length > 0) {
          e.preventDefault()
          e.stopPropagation()
          reorderDragCounter.current = 0
          const pos = dropPosition || 'after'
          setDropPosition(null)
          onReorder(guids, source.guid, pos)
        }
      }}
      style={{
        padding: '3px 8px',
        // When a document is inside a folder (depth > 0) bump the indent
        // by an extra 16 px so the doc icon sits under the folder name,
        // not aligned with the folder's chevron/icon column.
        paddingInlineStart: 8 + depth * 16 + (depth > 0 ? 16 : 0),
        cursor: 'pointer',
        borderRadius: 'var(--radius-sm)',
        background: isTagDragOver ? 'var(--accent)' : isSelected ? 'var(--selection-bg)' : 'transparent',
        color: isTagDragOver ? '#fff' : undefined,
        fontWeight: isViewed ? 700 : undefined,
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        overflow: 'hidden',
        minWidth: 0,
        position: 'relative'
      }}
      onClick={(e) => {
        if (!editing) onSelectDocument(source.guid, e)
      }}
      onDoubleClick={() => {
        if (!editing) onViewDocument(source.guid)
      }}
      onContextMenu={(e) => onContextMenu(e, source.guid)}
      data-document-guid={source.guid}
      role="treeitem"
      aria-level={depth + 1}
      aria-selected={isSelected}
      aria-current={isViewed ? 'page' : undefined}
    >
      <DropLine position={dropPosition} indent={8 + depth * 16 + (depth > 0 ? 16 : 0)} />
      <Icon className={PALETTE_ICON_CLASS} icon={iconForSource(source)} style={{ fontSize: 13, opacity: 0.75, flexShrink: 0, width: 16, textAlign: 'center', color: 'var(--text-muted)', ...tint(iconTintKindForSourceType(resolvedSourceType(source))) }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        {editing ? (
          <input
            type="text"
            value={editName}
            onChange={(e) => setEditName(e.target.value)}
            onBlur={() => {
              if (editName.trim()) onRename(source.guid, editName.trim())
              onStopEditing()
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                if (editName.trim()) onRename(source.guid, editName.trim())
                onStopEditing()
              } else if (e.key === 'Escape') {
                onStopEditing()
              }
            }}
            autoFocus
            onClick={(e) => e.stopPropagation()}
            style={{ width: '100%', padding: '1px 4px', fontSize: 'var(--font-size-sm)' }}
          />
        ) : (
          <NameWithTags
            name={source.name}
            tags={docTags}
            location={source.sourceType === 'survey' ? undefined : source.location}
            onLocationClick={() => useEditLocationStore.getState().open(source.guid)}
            onTagCountClick={(anchor) => onTagCountClick({ kind: 'document', sourceGuid: source.guid }, anchor)}
          />
        )}
      </div>
    </div>
  )
}

/** A name with a tag-count chip on the same line, so a tagged row is no
 *  taller than an untagged one. Used for documents, surveys, and survey
 *  respondents and questions alike. */
function NameWithTags({
  name,
  tags,
  location,
  onLocationClick,
  onTagCountClick
}: {
  name: string
  tags: { guid: string; name: string; value?: string }[]
  /** A document's location: a pin, named in its tooltip; clicking it
   *  opens Edit Location. */
  location?: GeoLocation
  onLocationClick?: () => void
  onTagCountClick: (anchor: DOMRect) => void
}) {
  const { t } = useTranslation()
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 0 }}>
      <div
        style={{
          flex: 1,
          minWidth: 0,
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          whiteSpace: 'nowrap',
          fontSize: 'var(--font-size-sm)'
        }}
      >
        {name}
      </div>
      {location && (
        <span
          className="location-pin"
          role="button"
          tabIndex={-1}
          title={t('geo.pinTitle', { name: location.name })}
          aria-label={t('geo.pinTitle', { name: location.name })}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => { e.stopPropagation(); onLocationClick?.() }}
          onDoubleClick={(e) => e.stopPropagation()}
          style={{ display: 'inline-flex', alignItems: 'center', color: 'var(--text-muted)', cursor: 'pointer', flexShrink: 0 }}
        >
          <Icon icon={faLocationDot} style={{ fontSize: 10 }} />
        </span>
      )}
      <TagCountChip tags={tags} onClick={onTagCountClick} />
    </div>
  )
}

/** How many tags something has. The tag names are in its tooltip;
 *  clicking it opens the tag menu. Nothing when there are no tags. */
function TagCountChip({ tags, onClick }: {
  tags: { guid: string; name: string; value?: string }[]
  onClick: (anchor: DOMRect) => void
}) {
  if (tags.length === 0) return null
  return (
    <span
      className="tag-count-chip"
      role="button"
      title={tags.map((t) => t.value || t.name).join(', ')}
      // Don't let the row treat the click as select / open / drag.
      onMouseDown={(e) => e.stopPropagation()}
      onClick={(e) => {
        e.stopPropagation()
        onClick(e.currentTarget.getBoundingClientRect())
      }}
      onDoubleClick={(e) => e.stopPropagation()}
    >
      <Icon icon={faTag} style={{ fontSize: 9 }} />
      {formatNumber(tags.length)}
    </span>
  )
}

/** The Documents / Tags split. With Tags collapsed the split goes away:
 *  Documents fills the pane and Tags shrinks to its header. Expanded,
 *  it's a resizable PanelGroup whose divider position is remembered
 *  (autoSaveId, per machine). Defined at module level so React keeps
 *  the subtree mounted across DocumentBrowser renders. */
function DocumentsTagsSplit({ collapsed, children }: { collapsed: boolean; children: React.ReactNode }) {
  return collapsed ? (
    <div style={{ flex: 1, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>{children}</div>
  ) : (
    <PanelGroup direction="vertical" autoSaveId="magnolia-documents-tags" style={{ flex: 1, overflow: 'hidden' }}>
      {children}
    </PanelGroup>
  )
}

function DocumentsTagsSection({ collapsed, which, children }: { collapsed: boolean; which: 'documents' | 'tags'; children: React.ReactNode }) {
  if (collapsed) {
    return <div style={which === 'documents' ? { flex: 1, minHeight: 0 } : { flexShrink: 0 }}>{children}</div>
  }
  return which === 'documents'
    ? <Panel id="documents" order={1} defaultSize={60} minSize={20}>{children}</Panel>
    : <Panel id="tags" order={2} defaultSize={40} minSize={15}>{children}</Panel>
}

const TAGS_COLLAPSED_KEY = 'magnolia.documentBrowser.tagsCollapsed'

function readTagsCollapsed(): boolean {
  try { return localStorage.getItem(TAGS_COLLAPSED_KEY) === '1' } catch { return false }
}

/**
 * Renders a survey source as a three-level tree:
 *
 *   ▾ 💬  Survey name           ← clicking this opens the summary view
 *     ▾  Respondents (N)
 *         · Respondent A         ← opens that respondent's projection
 *         · Respondent B
 *     ▾  Questions (M)
 *         · Q1 text
 *         · Q2 text
 *
 * Sub-item clicks all flow through `onViewSurveyChild` so the host
 * component (App.tsx) can route to the right tab + viewer. Stage 3
 * is just the visual tree; routing/rendering arrives in stage 4.
 */
function SurveyItem({
  source,
  viewedGuid,
  selectedGuids,
  depth,
  editing,
  onSelectDocument,
  onContextMenu,
  onRename,
  onStopEditing,
  onViewSurveyChild,
  onContextMenuSurveyChild,
  selectedSurveyEntities,
  onToggleSurveyEntity,
  onTagCountClick,
  onReorder
}: {
  source: TextSource
  viewedGuid: string | null
  selectedGuids: Set<string>
  depth: number
  editing: boolean
  onSelectDocument: (guid: string, e: React.MouseEvent) => void
  onContextMenu: (e: React.MouseEvent, guid: string) => void
  onRename: (guid: string, name: string) => void
  onStopEditing: () => void
  onViewSurveyChild: (
    surveyGuid: string,
    kind: 'summary' | 'respondent' | 'question',
    childId?: string
  ) => void
  onContextMenuSurveyChild: (
    e: React.MouseEvent,
    sourceGuid: string,
    kind: 'respondent' | 'question',
    id: string,
    label: string
  ) => void
  selectedSurveyEntities: Set<string>
  onToggleSurveyEntity: (sourceGuid: string, kind: 'respondent' | 'question', id: string) => void
  onTagCountClick: (target: TagDialogTarget, anchor: DOMRect) => void
  onReorder: (draggedGuids: string[], siblingGuid: string, position: 'before' | 'after') => void
}) {
  const { t } = useTranslation()
  const tint = useIconTint()
  const rowRef = useRef<HTMLDivElement>(null)
  const [dropPosition, setDropPosition] = useState<'before' | 'after' | null>(null)
  /** Below its own row's middle, respondents and questions included, is
   *  after the survey. */
  const dropAt = (e: React.DragEvent): 'before' | 'after' | null =>
    isRowDrag(e.dataTransfer.types) && rowRef.current ? halfOf(e, rowRef.current) : null
  const [respondentsOpen, setRespondentsOpen] = useState(false)
  const [questionsOpen, setQuestionsOpen] = useState(false)
  // Inline rename state for the survey root row, mirroring DocItem so
  // the context-menu "Rename" action works on surveys too.
  const [editName, setEditName] = useState(source.name)
  useEffect(() => {
    if (editing) setEditName(source.name)
  }, [editing, source.name])
  // Which respondents are currently expanded to show their answer cells.
  // Keyed by respondent id (already unique within a survey). Collapsed
  // by default so the survey tree doesn't explode in row count — most
  // users want to drag a respondent / question, not individual cells,
  // so the cells are an opt-in drill-down.
  const [expandedRespondents, setExpandedRespondents] = useState<Set<string>>(new Set())
  const toggleRespondent = useCallback((id: string) => {
    setExpandedRespondents((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }, [])
  // Which respondent/question row is currently a tag drop target (for
  // the drag-over highlight). Keyed by the leaf id.
  const [tagDropTargetId, setTagDropTargetId] = useState<string | null>(null)

  // Tags applied to this survey's respondents / questions, for the
  // chips rendered under each leaf row. Read straight from the store
  // (SurveyItem already taps stores directly).
  const allTags = useTagStore((s) => s.tags)

  // Accept a tag drag (application/x-magnolia-tag = JSON tag-guid[])
  // dropped onto a respondent / question row. If the row is part of the
  // current selection, the tag applies to the whole selection.
  const handleTagDropOnChild = (
    e: React.DragEvent,
    kind: 'respondent' | 'question',
    id: string
  ) => {
    const tagData = e.dataTransfer.getData('application/x-magnolia-tag')
    if (!tagData) return
    e.preventDefault()
    e.stopPropagation()
    setTagDropTargetId(null)
    const tagGuids = JSON.parse(tagData) as string[]
    applyTagDropToSelection(tagGuids, { kind, sourceGuid: source.guid, id })
  }

  /** Drag-over handlers for a leaf row — only react to tag drags. */
  const tagDropHandlers = (kind: 'respondent' | 'question', id: string) => ({
    onDragOver: (e: React.DragEvent) => {
      if (e.dataTransfer.types.includes('application/x-magnolia-tag')) {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'copy' as const
        setTagDropTargetId(id)
      }
    },
    onDragLeave: () => setTagDropTargetId((cur) => (cur === id ? null : cur)),
    onDrop: (e: React.DragEvent) => handleTagDropOnChild(e, kind, id)
  })
  const tagsForRespondent = (id: string) =>
    allTags.filter((t) =>
      (t.memberSurveyRespondents ?? []).some((m) => m.sourceGuid === source.guid && m.id === id)
    )
  const tagsForQuestion = (id: string) =>
    allTags.filter((t) =>
      (t.memberSurveyQuestions ?? []).some((m) => m.sourceGuid === source.guid && m.id === id)
    )

  const survey = (source.formatData as SurveyFormatData | undefined)?.survey
  const isSelected = selectedGuids.has(source.guid)
  const isViewed = viewedGuid === source.guid
  // Active sub-view (summary / respondent / question) for THIS
  // survey. Lets the leaf rows visually highlight the currently-
  // viewed respondent or question without needing extra props.
  const surveyView = useSurveyViewStore((s) => s.viewBySurveyGuid[source.guid])
  const activeMode = surveyView?.mode
  const activeChildId = surveyView?.childId
  // Scroll-target setter — used when a cell row is clicked so the
  // SurveyViewer scrolls the matching (respondentId, questionId)
  // cell into view alongside the standard "switch to respondent
  // view" navigation. Same mechanism the Relationship Map cell
  // double-click uses.
  const setScrollTarget = useSurveyViewStore((s) => s.setScrollTarget)
  // Highlight the survey root only when its summary view is active.
  // Sub-view modes light up the matching leaf instead.
  const rootIsActiveView = isViewed && (!surveyView || activeMode === 'summary')

  // Indentation rules mirror DocItem so survey roots align with peer
  // documents at the same depth. Children indent by 14 px per level
  // beneath the survey root.
  const baseIndent = 8 + depth * 16 + (depth > 0 ? 16 : 0)

  const rowStyle = (extraIndent: number, viewed: boolean): React.CSSProperties => ({
    padding: '3px 8px',
    paddingInlineStart: baseIndent + extraIndent,
    cursor: 'pointer',
    borderRadius: 'var(--radius-sm)',
    background: viewed ? 'var(--selection-bg)' : 'transparent',
    fontWeight: viewed ? 700 : undefined,
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    fontSize: 'var(--font-size-sm)',
    overflow: 'hidden',
    minWidth: 0
  })

  const surveyTags = allTags.filter((t) => t.memberSourceGuids.includes(source.guid))

  return (
    <div
      style={{ position: 'relative' }}
      onDragOver={(e) => {
        const at = dropAt(e)
        setDropPosition(at)
        if (!at) return
        e.preventDefault()
        e.stopPropagation()
        e.dataTransfer.dropEffect = 'move'
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDropPosition(null)
      }}
      onDrop={(e) => {
        const at = dropAt(e)
        setDropPosition(null)
        if (!at) return
        e.preventDefault()
        e.stopPropagation()
        onReorder(draggedRows(e.dataTransfer), source.guid, at)
      }}
    >
      <DropLine position={dropPosition} indent={8 + depth * 16 + (depth > 0 ? 16 : 0)} />
      {/* Survey root row — draggable like a DocItem so users can drop
          it into a folder (or reorder it among sibling sources). The
          drag payload mirrors DocItem's so existing folder / root
          drop targets accept surveys unchanged. */}
      <div
        ref={rowRef}
        draggable={!editing}
        data-document-guid={source.guid}
        onDragStart={(e) => {
          e.dataTransfer.setData('application/x-magnolia-doc-reorder', source.guid)
          const guids = selectedGuids.has(source.guid) && selectedGuids.size > 1
            ? Array.from(selectedGuids)
            : [source.guid]
          e.dataTransfer.setData('application/x-magnolia-docs', JSON.stringify(guids))
          const allSources = useDocumentStore.getState().sources
          const nameByGuid = new Map(allSources.map((s) => [s.guid, s.name]))
          const sourceTypeByGuid = new Map(
            allSources.map((s) => [s.guid, (s as { sourceType?: string }).sourceType])
          )
          if (guids.length === 1) {
            e.dataTransfer.setData('application/json', JSON.stringify({
              kind: 'document',
              entityGuid: source.guid,
              label: source.name,
              // Pass the source's type along so consumers (e.g. the
              // Relationship Map) can pick a type-specific icon —
              // SURVEY_ICON for surveys, etc. — mirroring how the
              // Document Browser itself glyphs each source kind.
              sourceType: (source as { sourceType?: string }).sourceType
            }))
          } else {
            e.dataTransfer.setData('application/json', JSON.stringify({
              kind: 'multi',
              items: guids.map((g) => ({
                kind: 'document',
                entityGuid: g,
                label: nameByGuid.get(g) ?? t('common.document'),
                sourceType: sourceTypeByGuid.get(g)
              }))
            }))
          }
          e.dataTransfer.effectAllowed = 'move'
        }}
        style={{
          ...rowStyle(0, isSelected || rootIsActiveView),
          background: (isSelected || rootIsActiveView) ? 'var(--selection-bg)' : 'transparent'
        }}
        onClick={(e) => {
          if (editing) return
          onSelectDocument(source.guid, e)
          onViewSurveyChild(source.guid, 'summary')
        }}
        onContextMenu={(e) => onContextMenu(e, source.guid)}
        role="treeitem"
        aria-level={depth + 1}
        aria-selected={isSelected || rootIsActiveView}
        data-tree-enter="click"
      >
        {/* No chevron on the survey root — surveys are always
            expanded, so the survey icon aligns with peer DocItems
            at the same depth. */}
        <Icon className={PALETTE_ICON_CLASS} icon={SURVEY_ICON} style={{ fontSize: 14, opacity: 0.85, flexShrink: 0, width: 16, color: 'var(--text-muted)', ...tint('survey') }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          {editing ? (
            <input
              type="text"
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              onBlur={() => {
                if (editName.trim()) onRename(source.guid, editName.trim())
                onStopEditing()
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  if (editName.trim()) onRename(source.guid, editName.trim())
                  onStopEditing()
                } else if (e.key === 'Escape') {
                  onStopEditing()
                }
              }}
              autoFocus
              onClick={(e) => e.stopPropagation()}
              style={{ width: '100%', padding: '1px 4px', fontSize: 'var(--font-size-sm)' }}
            />
          ) : (
            <NameWithTags
              name={source.name}
              tags={surveyTags}
              onTagCountClick={(anchor) => onTagCountClick({ kind: 'document', sourceGuid: source.guid }, anchor)}
            />
          )}
        </div>
      </div>

      {survey && (
        <>
          {/* Respondents category. Draggable onto an analysis tool's
              "Grouped by" box to cluster the survey's results by
              respondent (the RESPONDENTS_GROUP_MIME payload is the
              survey's guid). */}
          <div
            style={rowStyle(20, false)}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.effectAllowed = 'copy'
              e.dataTransfer.setData(RESPONDENTS_GROUP_MIME, source.guid)
              e.dataTransfer.setData('text/plain', t('survey.respondents'))
            }}
            onClick={() => setRespondentsOpen(!respondentsOpen)}
            role="treeitem"
            aria-level={depth + 2}
            aria-expanded={respondentsOpen}
            data-tree-enter="click"
            title={t('survey.respondentsDragTitle')}
          >
            <span style={{ width: 12, display: 'inline-flex', justifyContent: 'center', flexShrink: 0 }}>
              <Icon icon={respondentsOpen ? faChevronDown : faChevronRight} style={{ fontSize: 9, color: 'var(--text-muted)' }} />
            </span>
            <span style={{ flex: 1, color: 'var(--text-secondary)', fontWeight: 500 }}>
              {t('survey.respondents')}
            </span>
            <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
              {formatNumber(survey.respondents.length)}
            </span>
          </div>
          {respondentsOpen && survey.respondents.map((r) => {
            const active = isViewed && activeMode === 'respondent' && activeChildId === r.id
            const selected = selectedSurveyEntities.has(surveyEntityKey('resp', source.guid, r.id))
            const isExpanded = expandedRespondents.has(r.id)
            // Build the per-respondent cell list eagerly so we know
            // whether to show the chevron (no cells → no chevron). A
            // cell is one (respondent, question) pair where the
            // respondent gave a non-empty answer; buildCellText
            // normalises single-string vs multi-select answers down
            // to a single text snippet.
            const cells = survey.questions
              .map((q, qIdx) => {
                const text = buildCellText(r.answers[q.id])
                if (!text) return null
                return { q, qIdx, text }
              })
              .filter((c): c is { q: typeof survey.questions[number]; qIdx: number; text: string } => c !== null)
            return (
              <div key={r.id}>
                <div
                  draggable
                  onDragStart={(e) => {
                    // Payload format matches what the Relationship Map's
                    // drop handler reads (application/json with kind +
                    // surveyGuid + entityGuid).
                    e.dataTransfer.setData('application/json', JSON.stringify({
                      kind: 'survey-respondent',
                      entityGuid: r.id,
                      label: r.displayName,
                      surveyGuid: source.guid
                    }))
                    e.dataTransfer.effectAllowed = 'copy'
                  }}
                  style={{
                    ...rowStyle(40, active || selected),
                    ...(tagDropTargetId === r.id ? { background: 'var(--accent)', color: '#fff' } : {})
                  }}
                  onClick={(e) => {
                    e.stopPropagation()
                    if (e.metaKey || e.ctrlKey || e.altKey) onToggleSurveyEntity(source.guid, 'respondent', r.id)
                    else onViewSurveyChild(source.guid, 'respondent', r.id)
                  }}
                  onContextMenu={(e) => onContextMenuSurveyChild(e, source.guid, 'respondent', r.id, r.displayName)}
                  role="treeitem"
                  aria-level={depth + 3}
                  aria-selected={active || selected}
                  aria-expanded={cells.length > 0 ? isExpanded : undefined}
                  data-tree-enter="click"
                  {...tagDropHandlers('respondent', r.id)}
                  title={r.rawRespondentId ? t('survey.respondentId', { id: r.rawRespondentId }) : undefined}
                >
                  {/* Chevron — clicking it expands/collapses the cells
                      list. Stop propagation so the click doesn't fall
                      through to the row's onClick (which would switch
                      the survey view). When the respondent has no
                      answers, render an empty 12 px spacer instead so
                      the indentation still lines up with neighbours. */}
                  {cells.length > 0 ? (
                    <span
                      data-tree-toggle
                      onClick={(e) => {
                        e.stopPropagation()
                        toggleRespondent(r.id)
                      }}
                      style={{ width: 12, display: 'inline-flex', justifyContent: 'center', flexShrink: 0, cursor: 'pointer' }}
                    >
                      <Icon icon={isExpanded ? faChevronDown : faChevronRight} style={{ fontSize: 9, color: 'var(--text-muted)' }} />
                    </span>
                  ) : (
                    <span style={{ width: 12, flexShrink: 0 }} />
                  )}
                  <Icon className={PALETTE_ICON_CLASS} icon={SURVEY_RESPONDENT_ICON} style={{ fontSize: 13, color: 'var(--text-muted)', flexShrink: 0, width: 14, ...tint('respondent') }} />
                  <div style={{ flex: 1, minWidth: 0, color: 'var(--text-primary)' }}>
                    <NameWithTags
                      name={r.displayName}
                      tags={tagsForRespondent(r.id)}
                      onTagCountClick={(anchor) => onTagCountClick({ kind: 'respondent', sourceGuid: source.guid, id: r.id, label: r.displayName }, anchor)}
                    />
                  </div>
                </div>
                {/* Cell rows — one per non-empty answer. Each is its
                    own draggable source carrying a survey-cell payload
                    (entityGuid = respondent id, questionId identifies
                    the question, snippet carries the answer text).
                    Indented at 60 px to sit below the respondent. */}
                {isExpanded && cells.map(({ q, qIdx, text }) => {
                  const truncated = text.length > 80 ? text.slice(0, 80) + '…' : text
                  return (
                    <div
                      key={`${r.id}:${q.id}`}
                      draggable
                      onDragStart={(e) => {
                        e.dataTransfer.setData('application/json', JSON.stringify({
                          kind: 'survey-cell',
                          entityGuid: r.id,
                          questionId: q.id,
                          questionLabel: q.text,
                          label: r.displayName,
                          snippet: text,
                          surveyGuid: source.guid,
                          sourceGuid: source.guid
                        }))
                        e.dataTransfer.effectAllowed = 'copy'
                      }}
                      onClick={(e) => {
                        // Open the survey on the respondent's answers
                        // view, then set a scrollTarget so the
                        // SurveyViewer scrolls the specific cell into
                        // place under the sticky header. Same hook
                        // the Relationship Map's cell double-click
                        // uses — single behaviour, two entry points.
                        e.stopPropagation()
                        onViewSurveyChild(source.guid, 'respondent', r.id)
                        setScrollTarget({
                          surveyGuid: source.guid,
                          respondentId: r.id,
                          questionId: q.id
                        })
                      }}
                      style={{ ...rowStyle(60, false), cursor: 'pointer' }}
                      role="treeitem"
                      aria-level={depth + 4}
                      data-tree-enter="click"
                      title={`${q.text}\n\n${text}`}
                    >
                      <span style={{ flexShrink: 0, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums', marginInlineEnd: 4, minWidth: 14, fontSize: 10 }}>
                        {qIdx + 1}
                      </span>
                      <div style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', color: 'var(--text-secondary)', fontSize: 11 }}>
                        {truncated}
                      </div>
                    </div>
                  )
                })}
              </div>
            )
          })}

          {/* Questions category */}
          <div
            style={rowStyle(20, false)}
            onClick={() => setQuestionsOpen(!questionsOpen)}
            role="treeitem"
            aria-level={depth + 2}
            aria-expanded={questionsOpen}
            data-tree-enter="click"
          >
            <span style={{ width: 12, display: 'inline-flex', justifyContent: 'center', flexShrink: 0 }}>
              <Icon icon={questionsOpen ? faChevronDown : faChevronRight} style={{ fontSize: 9, color: 'var(--text-muted)' }} />
            </span>
            <span style={{ flex: 1, color: 'var(--text-secondary)', fontWeight: 500 }}>
              {t('survey.questions')}
            </span>
            <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
              {formatNumber(survey.questions.length)}
            </span>
          </div>
          {questionsOpen && survey.questions.map((q, i) => {
            const active = isViewed && activeMode === 'question' && activeChildId === q.id
            const selected = selectedSurveyEntities.has(surveyEntityKey('quest', source.guid, q.id))
            return (
              <div
                key={q.id}
                draggable
                onDragStart={(e) => {
                  // application/json payload mirrors the Relationship
                  // Map sidebar's question drag source, so dropping a
                  // question from the Document Browser onto the map
                  // creates a survey-question node identically.
                  e.dataTransfer.setData('application/json', JSON.stringify({
                    kind: 'survey-question',
                    entityGuid: q.id,
                    label: q.text,
                    surveyGuid: source.guid
                  }))
                  e.dataTransfer.effectAllowed = 'copy'
                }}
                style={{
                  ...rowStyle(40, active || selected),
                  ...(tagDropTargetId === q.id ? { background: 'var(--accent)', color: '#fff' } : {})
                }}
                onClick={(e) => {
                  e.stopPropagation()
                  if (e.metaKey || e.ctrlKey || e.altKey) onToggleSurveyEntity(source.guid, 'question', q.id)
                  else onViewSurveyChild(source.guid, 'question', q.id)
                }}
                onContextMenu={(e) => onContextMenuSurveyChild(e, source.guid, 'question', q.id, q.text)}
                role="treeitem"
                aria-level={depth + 3}
                aria-selected={active || selected}
                data-tree-enter="click"
                {...tagDropHandlers('question', q.id)}
                title={q.text}
              >
                <span style={{ width: 12, flexShrink: 0 }} />
                <Icon className={PALETTE_ICON_CLASS} icon={SURVEY_QUESTION_ICON} style={{ fontSize: 13, color: 'var(--text-muted)', flexShrink: 0, width: 14, ...tint('question') }} />
                <span style={{ flexShrink: 0, color: 'var(--text-muted)', fontVariantNumeric: 'tabular-nums', marginInlineEnd: 2, minWidth: 14 }}>
                  {i + 1}
                </span>
                <div style={{ flex: 1, minWidth: 0, color: 'var(--text-primary)' }}>
                  <NameWithTags
                    name={q.text}
                    tags={tagsForQuestion(q.id)}
                    onTagCountClick={(anchor) => onTagCountClick({ kind: 'question', sourceGuid: source.guid, id: q.id, label: q.text }, anchor)}
                  />
                </div>
              </div>
            )
          })}
        </>
      )}
    </div>
  )
}

function TagItem({
  tag,
  depth,
  isSelected,
  onDragStart,
  onClick,
  onDoubleClick,
  onContextMenu
}: {
  tag: import('../../models/types').QDASet
  depth: number
  isSelected?: boolean
  /** Dragging it (with the rest of the selection, if it's in it). */
  onDragStart: (e: React.DragEvent) => void
  onClick?: (e: React.MouseEvent) => void
  onDoubleClick?: (e: React.MouseEvent) => void
  onContextMenu: (e: React.MouseEvent) => void
}) {
  return (
    <div
      role="treeitem"
      aria-level={depth > 1 ? 2 : 1}
      aria-selected={!!isSelected}
      draggable
      onDragStart={onDragStart}
      style={{
        padding: '3px 8px',
        paddingInlineStart: 8 + depth * 16,
        // Shift-click range select would otherwise also extend a text
        // selection across the rows.
        userSelect: 'none',
        fontSize: 'var(--font-size-sm)',
        cursor: 'pointer',
        borderRadius: 'var(--radius-sm)',
        display: 'flex',
        alignItems: 'center',
        gap: 6,
        background: isSelected ? 'var(--selection-bg)' : undefined
      }}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onContextMenu={onContextMenu}
    >
      <span style={{ width: 12 }} />
      <span style={{
        flex: 1,
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        whiteSpace: 'nowrap',
        color: isSelected ? 'var(--text-primary)' : 'var(--text-primary)'
      }}>
        {tag.value || tag.name}
      </span>
      <span style={{ fontSize: 10, color: 'var(--text-muted)', flexShrink: 0 }}>
        {formatNumber(tag.memberSourceGuids.length)}
      </span>
    </div>
  )
}

/** A category's key in the Tags pane's selection (tags are by guid). */
const CAT_KEY = 'cat:'

function TagCategoryItem({
  category,
  tags,
  selectedTagGuids,
  isSelected,
  onCategoryClick,
  onDragStart,
  onTagClick,
  onTagDoubleClick,
  onContextMenu,
  dimmed,
  forceExpanded
}: {
  category: import('../../models/types').TagCategory
  tags: import('../../models/types').QDASet[]
  selectedTagGuids: Set<string>
  isSelected: boolean
  onCategoryClick: (e: React.MouseEvent) => void
  /** Dragging a row (`key`: a tag's guid, or CAT_KEY + this category's). */
  onDragStart: (e: React.DragEvent, key: string) => void
  onTagClick: (tagGuid: string, e: React.MouseEvent) => void
  onTagDoubleClick?: (tagGuid: string, e: React.MouseEvent) => void
  onContextMenu: (e: React.MouseEvent, tagGuid: string) => void
  /** True while a search is active and this category is shown only as
   *  ancestor context (its own name didn't match, one of its tags did). */
  dimmed?: boolean
  /** Force the category open regardless of its own collapse state, so a
   *  search match stays visible under a manually-collapsed category. */
  forceExpanded?: boolean
}) {
  const [expanded, setExpanded] = useState(true)
  const effectiveExpanded = expanded || !!forceExpanded

  return (
    <div>
      <div
        role="treeitem"
        aria-level={1}
        aria-expanded={effectiveExpanded}
        aria-selected={isSelected}
        draggable
        onDragStart={(e) => onDragStart(e, CAT_KEY + category.guid)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '3px 8px',
          paddingInlineStart: 24,
          cursor: 'pointer',
          fontSize: 'var(--font-size-sm)',
          fontWeight: 600,
          color: 'var(--text-secondary)',
          opacity: dimmed ? 0.45 : 1,
          // Shift-click range select would otherwise also extend a text
          // selection across the rows.
          userSelect: 'none',
          borderRadius: 'var(--radius-sm)',
          background: isSelected ? 'var(--selection-bg)' : undefined
        }}
        // A click selects it (as a code with subcodes); the chevron, or a
        // double-click, opens and closes it.
        onClick={onCategoryClick}
        onDoubleClick={() => setExpanded(!expanded)}
      >
        <span
          data-tree-toggle
          onClick={(e) => { e.stopPropagation(); setExpanded(!expanded) }}
          onDoubleClick={(e) => e.stopPropagation()}
          style={{ display: 'inline-flex', cursor: 'pointer' }}
        >
          <Icon icon={effectiveExpanded ? faChevronDown : faChevronRight} style={{ fontSize: 9, width: 12, textAlign: 'center', opacity: 0.6 }} />
        </span>
        <span style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
          {category.name}
        </span>
      </div>
      {effectiveExpanded && tags.map((tag) => (
        <TagItem
          key={tag.guid}
          tag={tag}
          depth={2}
          isSelected={selectedTagGuids.has(tag.guid)}
          onDragStart={(e) => onDragStart(e, tag.guid)}
          onClick={(e) => onTagClick(tag.guid, e)}
          onDoubleClick={onTagDoubleClick ? (e) => onTagDoubleClick(tag.guid, e) : undefined}
          onContextMenu={(e) => onContextMenu(e, tag.guid)}
        />
      ))}
    </div>
  )
}

/**
 * Apply Document Tags — shown per-document to toggle tag assignments.
 * Each category section is collapsible and the body scrolls to prevent overflow.
 */
/** What the Apply-Tags dialog is acting on. A whole document/survey is
 *  identified by its sourceGuid; a survey respondent/question also needs
 *  its sub-entity id (and a label for the dialog heading). */
type TagDialogTarget =
  | { kind: 'document'; sourceGuid: string }
  | { kind: 'respondent'; sourceGuid: string; id: string; label: string }
  | { kind: 'question'; sourceGuid: string; id: string; label: string }

function tagTargetKey(t: TagDialogTarget): string {
  return t.kind === 'document' ? `document:${t.sourceGuid}` : `${t.kind}:${t.sourceGuid}:${t.id}`
}

/** Whether a tag is applied to the document, respondent or question. */
function tagAppliesTo(
  tag: { memberSourceGuids: string[]; memberSurveyRespondents?: SurveyEntityRef[]; memberSurveyQuestions?: SurveyEntityRef[] },
  t: TagDialogTarget
): boolean {
  if (t.kind === 'respondent') return (tag.memberSurveyRespondents ?? []).some((m) => m.sourceGuid === t.sourceGuid && m.id === t.id)
  if (t.kind === 'question') return (tag.memberSurveyQuestions ?? []).some((m) => m.sourceGuid === t.sourceGuid && m.id === t.id)
  return tag.memberSourceGuids.includes(t.sourceGuid)
}

function ApplyDocumentTagsDialog({
  title,
  tags,
  categories,
  isAssigned,
  onAssign,
  onRemove,
  createTag,
  onOpenManage,
  onClose
}: {
  /** Full dialog heading, e.g. "Edit Tags". */
  title: string
  tags: import('../../models/types').QDASet[]
  categories: TagCategory[]
  isAssigned: (tag: import('../../models/types').QDASet) => boolean
  onAssign: (tagGuid: string) => void
  onRemove: (tagGuid: string) => void
  createTag: (name: string, categoryGuid?: string, value?: string) => string
  onOpenManage: () => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  // Collapse all sections by default
  const [collapsedSections, setCollapsedSections] = useState<Set<string>>(() => {
    const all = new Set<string>()
    all.add('__general')
    for (const cat of categories) all.add(cat.guid)
    return all
  })

  const toggleSection = (key: string) => {
    setCollapsedSections((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const uncategorised = sortTagsForCategory(tags.filter((t) => !t.categoryGuid), undefined)

  const renderTagCheckbox = (tag: import('../../models/types').QDASet, label: string) => {
    const assigned = isAssigned(tag)
    return (
      <label
        key={tag.guid}
        style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '3px 0', cursor: 'pointer' }}
      >
        <input
          type="checkbox"
          checked={assigned}
          onChange={() => assigned ? onRemove(tag.guid) : onAssign(tag.guid)}
        />
        {label}
      </label>
    )
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ minWidth: 420, maxWidth: 500 }}>
        <h2>{title}</h2>
        <div style={{ maxHeight: '50vh', overflowY: 'auto', marginBottom: 8 }}>
          {/* General (uncategorised) */}
          {uncategorised.length > 0 && (
            <div style={{ marginBottom: 8 }}>
              <div
                onClick={() => toggleSection('__general')}
                {...keyActivate({ expanded: !collapsedSections.has('__general') })}
                style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, marginBottom: 4, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, userSelect: 'none' }}
              >
                <Icon icon={collapsedSections.has('__general') ? faChevronRight : faChevronDown} style={{ fontSize: 8 }} />
                {t('tags.general')}
              </div>
              {!collapsedSections.has('__general') && uncategorised.map((tag) => renderTagCheckbox(tag, tag.name))}
            </div>
          )}

          {/* Categories */}
          {categories.map((cat) => {
            const catTags = sortTagsForCategory(tags.filter((t) => t.categoryGuid === cat.guid), cat)
            const isCollapsed = collapsedSections.has(cat.guid)

            return (
              <div key={cat.guid} style={{ marginBottom: 8 }}>
                <div
                  onClick={() => toggleSection(cat.guid)}
                  {...keyActivate({ expanded: !isCollapsed })}
                  style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, marginBottom: 4, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 4, userSelect: 'none' }}
                >
                  <Icon icon={isCollapsed ? faChevronRight : faChevronDown} style={{ fontSize: 8 }} />
                  {cat.name}
                  <span style={{ fontSize: 10, opacity: 0.6 }}>({cat.type})</span>
                </div>

                {!isCollapsed && cat.type === 'text' && (
                  <>
                    {catTags.map((tag) => renderTagCheckbox(tag, tag.value || tag.name))}
                    <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
                      <input
                        type="text"
                        placeholder={t('tags.addValue', { category: cat.name })}
                        style={{ flex: 1, fontSize: 11 }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            const val = (e.target as HTMLInputElement).value.trim()
                            if (val) {
                              const newGuid = createTag(`${cat.name}:${val}`, cat.guid, val)
                              onAssign(newGuid)
                              ;(e.target as HTMLInputElement).value = ''
                            }
                          }
                        }}
                      />
                    </div>
                  </>
                )}

                {!isCollapsed && cat.type === 'date' && (
                  <>
                    {catTags.map((tag) => renderTagCheckbox(tag, tag.value || tag.name))}
                    <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
                      <input
                        type="text"
                        placeholder={t('tags.datePlaceholder')}
                        style={{ flex: 1, fontSize: 11 }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            const val = (e.target as HTMLInputElement).value.trim()
                            if (val && !catTags.some((t) => t.value === val)) {
                              const newGuid = createTag(`${cat.name}:${val}`, cat.guid, val)
                              onAssign(newGuid)
                              ;(e.target as HTMLInputElement).value = ''
                            }
                          }
                        }}
                      />
                    </div>
                  </>
                )}

                {!isCollapsed && cat.type === 'numeric' && (
                  <>
                    {catTags.map((tag) => renderTagCheckbox(tag, tag.value || tag.name))}
                    <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
                      <input
                        type="number"
                        placeholder={t('tags.addValue', { category: cat.name })}
                        style={{ flex: 1, fontSize: 11 }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            const val = (e.target as HTMLInputElement).value.trim()
                            if (val && !isNaN(parseFloat(val)) && !catTags.some((t) => t.value === val)) {
                              const newGuid = createTag(`${cat.name}:${val}`, cat.guid, val)
                              onAssign(newGuid)
                              ;(e.target as HTMLInputElement).value = ''
                            }
                          }
                        }}
                      />
                    </div>
                  </>
                )}

                {!isCollapsed && cat.type === 'list' && (
                  <div style={{ maxHeight: 150, overflowY: 'auto', paddingInlineEnd: 4 }}>
                    {sortListOptions(cat.listOptions).map((opt) => {
                      const tag = catTags.find((t) => t.value === opt)
                      const assigned = tag ? isAssigned(tag) : false
                      return (
                        <label
                          key={opt}
                          style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '3px 0', cursor: 'pointer' }}
                        >
                          <input
                            type="checkbox"
                            checked={assigned}
                            onChange={() => {
                              if (tag) {
                                if (assigned) onRemove(tag.guid)
                                else onAssign(tag.guid)
                              } else {
                                const newGuid = createTag(`${cat.name}:${opt}`, cat.guid, opt)
                                onAssign(newGuid)
                              }
                            }}
                          />
                          {opt}
                        </label>
                      )
                    })}
                  </div>
                )}
              </div>
            )
          })}

          {tags.length === 0 && categories.length === 0 && (
            <div className="empty-state" style={{ color: 'var(--text-muted)', fontSize: 12 }}>
              {t('tags.emptyHelp', { menu: `${t('native.menu.documents')} > ${t('tags.manageTitle')}` })}
            </div>
          )}
        </div>

        <div className="modal-actions" style={{ justifyContent: 'space-between' }}>
          <button className="secondary" onClick={onOpenManage}>
            {t('tags.manageEllipsis')}
          </button>
          <button onClick={onClose}>{t('common.done')}</button>
        </div>
      </div>
    </div>
  )
}

/**
 * Manage Document Tags — create/delete/rename categories and tags.
 * Accessible from Documents menu, toolbar and from Apply Document Tags.
 *
 * Layout: an accordion of categories (each expandable to show its tags),
 * followed by a General (uncategorised) section, then an "Add Category" form.
 */
function ManageDocumentTagsDialog({
  categories,
  tags,
  createCategory,
  deleteCategory,
  renameCategory,
  createTag,
  deleteTag,
  renameTag,
  updateCategoryListOptions,
  onClose
}: {
  categories: TagCategory[]
  tags: import('../../models/types').QDASet[]
  createCategory: (name: string, type: TagCategoryType, listOptions?: string[]) => string
  deleteCategory: (guid: string) => void
  renameCategory: (guid: string, name: string) => void
  createTag: (name: string, categoryGuid?: string, value?: string) => string
  deleteTag: (guid: string) => void
  renameTag: (guid: string, name: string) => void
  updateCategoryListOptions: (guid: string, options: string[]) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  // Accordion state — which sections are expanded
  const [expanded, setExpanded] = useState<Set<string>>(() => {
    // Expand all by default so the user can immediately see everything
    const all = new Set<string>()
    for (const c of categories) all.add(c.guid)
    if (tags.some((t) => !t.categoryGuid)) all.add('__general')
    return all
  })

  // Sort-on-mount-only behaviour. We snapshot the sorted guid order per
  // category once when the dialog opens and reuse it for the lifetime
  // of the dialog so live edits (rename, add, delete) don't shuffle the
  // list under the user's cursor. New tags appended in this session
  // show up at the bottom of their category; the next time the user
  // re-opens the dialog, the snapshot is rebuilt and everything sorts
  // freshly.
  const initialOrderRef = useRef<Map<string, string[]> | null>(null)
  if (initialOrderRef.current === null) {
    const m = new Map<string, string[]>()
    for (const c of categories) {
      const ts = tags.filter((t) => t.categoryGuid === c.guid)
      m.set(c.guid, sortTagsForCategory(ts, c).map((t) => t.guid))
    }
    m.set('__general', sortTagsForCategory(tags.filter((t) => !t.categoryGuid), undefined).map((t) => t.guid))
    initialOrderRef.current = m
  }
  const orderTagsByInitial = (catTags: import('../../models/types').QDASet[], key: string): import('../../models/types').QDASet[] => {
    const order = initialOrderRef.current?.get(key) ?? []
    const used = new Set<string>()
    const ordered: import('../../models/types').QDASet[] = []
    for (const guid of order) {
      const t = catTags.find((x) => x.guid === guid)
      if (t) { ordered.push(t); used.add(guid) }
    }
    for (const t of catTags) if (!used.has(t.guid)) ordered.push(t)
    return ordered
  }
  const toggle = (key: string) =>
    setExpanded((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key); else next.add(key)
      return next
    })

  // Inline rename state
  const [renamingCat, setRenamingCat] = useState<string | null>(null)
  const [renameCatVal, setRenameCatVal] = useState('')
  const [renamingTag, setRenamingTag] = useState<string | null>(null)
  const [renameTagVal, setRenameTagVal] = useState('')

  // Inline "add value" state per category
  const [addValueText, setAddValueText] = useState<Record<string, string>>({})

  // New-category form
  const [newCatName, setNewCatName] = useState('')
  const [newCatType, setNewCatType] = useState<TagCategoryType>('text')
  const [newListOpts, setNewListOpts] = useState('')

  // Edit list options sub-dialog
  const [editingListCat, setEditingListCat] = useState<string | null>(null)
  const [editListOpts, setEditListOpts] = useState('')

  // New uncategorised tag
  const [newTagName, setNewTagName] = useState('')

  const sectionHeaderStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '7px 8px',
    cursor: 'pointer',
    userSelect: 'none',
    borderRadius: 'var(--radius-sm)',
    background: 'var(--bg-secondary)',
    marginBottom: 1
  }

  const tagRowStyle: React.CSSProperties = {
    display: 'flex',
    alignItems: 'center',
    gap: 6,
    padding: '4px 8px 4px 28px',
    fontSize: 'var(--font-size-sm)'
  }

  const typeLabel = (kind: string) => (
    <span style={{ fontSize: 10, color: 'var(--text-muted)', background: 'var(--bg-tertiary)', padding: '1px 6px', borderRadius: 3, flexShrink: 0 }}>
      {t(`tags.type.${kind}`)}
    </span>
  )

  const deleteX = (onClick: () => void) => (
    <span
      role="button"
      title={t('common.delete')}
      onClick={(e) => { e.stopPropagation(); onClick() }}
      style={{
        cursor: 'pointer',
        color: 'var(--text-muted)',
        fontSize: 14,
        lineHeight: 1,
        padding: '0 2px',
        flexShrink: 0,
        fontWeight: 400
      }}
      onMouseEnter={(e) => { e.currentTarget.style.color = 'var(--danger)' }}
      onMouseLeave={(e) => { e.currentTarget.style.color = 'var(--text-muted)' }}
    >
      <Icon icon={faXmark} />
    </span>
  )

  /** Render an individual tag row */
  const renderTagRow = (tag: import('../../models/types').QDASet) => {
    const label = tag.value || tag.name
    const isRenaming = renamingTag === tag.guid
    return (
      <div key={tag.guid} style={tagRowStyle}>
        {isRenaming ? (
          <input
            autoFocus
            type="text"
            value={renameTagVal}
            onChange={(e) => setRenameTagVal(e.target.value)}
            onBlur={() => {
              if (renameTagVal.trim() && renameTagVal.trim() !== label) {
                renameTag(tag.guid, renameTagVal.trim())
              }
              setRenamingTag(null)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
              else if (e.key === 'Escape') setRenamingTag(null)
            }}
            style={{ flex: 1, fontSize: 'var(--font-size-sm)' }}
            onClick={(e) => e.stopPropagation()}
          />
        ) : (
          <span
            style={{ flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', cursor: 'text' }}
            {...keyActivate()}
            onClick={(e) => { e.stopPropagation(); setRenamingTag(tag.guid); setRenameTagVal(label) }}
          >
            {label}
          </span>
        )}
        <span style={{ fontSize: 10, color: 'var(--text-muted)', flexShrink: 0 }}>
          {t('tags.docCount', { count: tag.memberSourceGuids.length })}
        </span>
        {deleteX(() => deleteTag(tag.guid))}
      </div>
    )
  }

  /** Render the inline "add value" input for a category */
  const renderAddValue = (cat: TagCategory) => {
    const val = addValueText[cat.guid] || ''
    const isDate = cat.type === 'date'
    const isNumeric = cat.type === 'numeric'
    const placeholder = isDate ? t('tags.addDateValue') : t('tags.addValue', { category: cat.name })
    return (
      <div style={{ ...tagRowStyle, gap: 4 }}>
        <input
          type={isNumeric ? 'number' : 'text'}
          placeholder={placeholder}
          value={val}
          onChange={(e) => setAddValueText((p) => ({ ...p, [cat.guid]: e.target.value }))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              const v = val.trim()
              if (!v) return
              if (isNumeric && isNaN(parseFloat(v))) return
              createTag(`${cat.name}:${v}`, cat.guid, v)
              setAddValueText((p) => ({ ...p, [cat.guid]: '' }))
            }
          }}
          style={{ flex: 1, fontSize: 11 }}
        />
        <button
          style={{ padding: '2px 8px', fontSize: 11 }}
          onClick={() => {
            const v = val.trim()
            if (!v) return
            if (isNumeric && isNaN(parseFloat(v))) return
            createTag(`${cat.name}:${v}`, cat.guid, v)
            setAddValueText((p) => ({ ...p, [cat.guid]: '' }))
          }}
        >
          {t('common.add')}
        </button>
      </div>
    )
  }

  const uncategorised = orderTagsByInitial(tags.filter((t) => !t.categoryGuid), '__general')

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ width: 520, maxWidth: '90vw' }}>
        <h2>{t('tags.manageTitle')}</h2>

        <div style={{ maxHeight: '60vh', overflowY: 'auto', marginBottom: 10 }}>
          {/* ── Category sections ── */}
          {categories.map((cat) => {
            const catTags = orderTagsByInitial(tags.filter((t) => t.categoryGuid === cat.guid), cat.guid)
            const isOpen = expanded.has(cat.guid)
            const isRenamingCat = renamingCat === cat.guid

            return (
              <div key={cat.guid} style={{ marginBottom: 2 }}>
                {/* Header row */}
                <div style={sectionHeaderStyle} onClick={() => toggle(cat.guid)}>
                  {/* The fold control for the keyboard (the row folds on a
                      click anywhere, the click passes on to it); the name
                      beside it renames. */}
                  <span style={{ display: 'inline-flex' }} {...keyActivate({ expanded: isOpen, label: cat.name })}>
                    <Icon
                      icon={isOpen ? faChevronDown : faChevronRight}
                      style={{ fontSize: 9, color: 'var(--text-muted)', width: 10, textAlign: 'center' }}
                    />
                  </span>
                  {isRenamingCat ? (
                    <input
                      autoFocus
                      type="text"
                      value={renameCatVal}
                      onChange={(e) => setRenameCatVal(e.target.value)}
                      onBlur={() => {
                        if (renameCatVal.trim() && renameCatVal.trim() !== cat.name) {
                          renameCategory(cat.guid, renameCatVal.trim())
                        }
                        setRenamingCat(null)
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
                        else if (e.key === 'Escape') setRenamingCat(null)
                      }}
                      style={{ flex: 1, fontSize: 'var(--font-size-sm)', fontWeight: 600 }}
                      onClick={(e) => e.stopPropagation()}
                    />
                  ) : (
                    <span
                      style={{ flex: 1, fontSize: 'var(--font-size-sm)', fontWeight: 600, cursor: 'text' }}
                      {...keyActivate()}
                      onClick={(e) => { e.stopPropagation(); setRenamingCat(cat.guid); setRenameCatVal(cat.name) }}
                    >
                      {cat.name}
                    </span>
                  )}
                  {typeLabel(cat.type)}
                  <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                    {t('tags.valueCount', { count: catTags.length })}
                  </span>
                  {cat.type === 'list' && (
                    <button
                      className="secondary"
                      style={{ padding: '1px 6px', fontSize: 10, flexShrink: 0 }}
                      onClick={(e) => {
                        e.stopPropagation()
                        setEditingListCat(cat.guid)
                        setEditListOpts((cat.listOptions || []).join('\n'))
                      }}
                    >
                      {t('tags.editOptions')}
                    </button>
                  )}
                  {deleteX(() => deleteCategory(cat.guid))}
                </div>

                {/* Expanded: tag list + add input */}
                {isOpen && (
                  <div style={{ marginBottom: 4 }}>
                    {catTags.length === 0 && (
                      <div style={{ ...tagRowStyle, color: 'var(--text-muted)', fontStyle: 'italic', fontSize: 11 }}>
                        {t('tags.noValues')}
                      </div>
                    )}
                    {catTags.map(renderTagRow)}
                    {cat.type !== 'list' && renderAddValue(cat)}
                  </div>
                )}
              </div>
            )
          })}

          {/* ── General (uncategorised) section ── */}
          {(uncategorised.length > 0 || categories.length === 0) && (
            <div style={{ marginBottom: 2 }}>
              <div style={sectionHeaderStyle} onClick={() => toggle('__general')} {...keyActivate({ expanded: expanded.has('__general') })}>
                <Icon
                  icon={expanded.has('__general') ? faChevronDown : faChevronRight}
                  style={{ fontSize: 9, color: 'var(--text-muted)', width: 10, textAlign: 'center' }}
                />
                <span style={{ flex: 1, fontSize: 'var(--font-size-sm)', fontWeight: 600 }}>
                  {t('tags.general')}
                </span>
                {typeLabel('uncategorised')}
                <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                  {t('tags.tagCount', { count: uncategorised.length })}
                </span>
              </div>
              {expanded.has('__general') && (
                <div style={{ marginBottom: 4 }}>
                  {uncategorised.length === 0 && (
                    <div className="empty-state" style={{ ...tagRowStyle, color: 'var(--text-muted)', fontStyle: 'italic', fontSize: 11 }}>
                      {t('tags.noTagsAddBelow')}
                    </div>
                  )}
                  {uncategorised.map(renderTagRow)}
                  <div style={{ ...tagRowStyle, gap: 4 }}>
                    <input
                      type="text"
                      value={newTagName}
                      onChange={(e) => setNewTagName(e.target.value)}
                      placeholder={t('tags.addTag')}
                      style={{ flex: 1, fontSize: 11 }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && newTagName.trim()) {
                          createTag(newTagName.trim())
                          setNewTagName('')
                        }
                      }}
                    />
                    <button
                      style={{ padding: '2px 8px', fontSize: 11 }}
                      onClick={() => {
                        if (newTagName.trim()) {
                          createTag(newTagName.trim())
                          setNewTagName('')
                        }
                      }}
                    >
                      {t('common.add')}
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ── Empty state ── */}
          {categories.length === 0 && uncategorised.length === 0 && (
            <div className="empty-state" style={{ color: 'var(--text-muted)', fontSize: 12, padding: '12px 8px', textAlign: 'center' }}>
              {t('tags.noTagsOrCategories')}
            </div>
          )}
        </div>

        {/* ── Add Category ── */}
        <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: 10 }}>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, marginBottom: 6 }}>
            {t('tags.addCategory')}
          </div>
          <div style={{ display: 'flex', gap: 6, marginBottom: 6 }}>
            <input
              type="text"
              value={newCatName}
              onChange={(e) => setNewCatName(e.target.value)}
              placeholder={t('tags.categoryPlaceholder')}
              style={{ flex: 1 }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && newCatName.trim()) {
                  const opts = newCatType === 'list'
                    ? newListOpts.split(',').map((s) => s.trim()).filter(Boolean)
                    : undefined
                  const guid = createCategory(newCatName.trim(), newCatType, opts)
                  setExpanded((prev) => new Set(prev).add(guid))
                  setNewCatName('')
                  setNewListOpts('')
                  setNewCatType('text')
                }
              }}
            />
            <select
              value={newCatType}
              onChange={(e) => setNewCatType(e.target.value as TagCategoryType)}
              style={{ width: 90 }}
            >
              <option value="text">{t('tags.typeOption.text')}</option>
              <option value="date">{t('tags.typeOption.date')}</option>
              <option value="numeric">{t('tags.typeOption.numeric')}</option>
              <option value="list">{t('tags.typeOption.list')}</option>
            </select>
            <button
              onClick={() => {
                if (newCatName.trim()) {
                  const opts = newCatType === 'list'
                    ? newListOpts.split(',').map((s) => s.trim()).filter(Boolean)
                    : undefined
                  const guid = createCategory(newCatName.trim(), newCatType, opts)
                  setExpanded((prev) => new Set(prev).add(guid))
                  setNewCatName('')
                  setNewListOpts('')
                  setNewCatType('text')
                }
              }}
            >
              {t('common.add')}
            </button>
          </div>
          {newCatType === 'list' && (
            <input
              type="text"
              value={newListOpts}
              onChange={(e) => setNewListOpts(e.target.value)}
              placeholder={t('tags.listOptionsPlaceholder')}
              style={{ width: '100%', fontSize: 11, marginBottom: 4 }}
            />
          )}
        </div>

        <div className="modal-actions">
          <button onClick={onClose}>{t('common.done')}</button>
        </div>

        {/* ── Edit list options sub-dialog ── */}
        {editingListCat && (
          <div className="modal-overlay" style={{ position: 'fixed' }}>
            <div className="modal" onClick={(e) => e.stopPropagation()} onKeyDown={(e) => { if (e.key === 'Escape') setEditingListCat(null) }} style={{ minWidth: 350 }}>
              <h2>{t('tags.editListOptions')}</h2>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
                {t('tags.onePerLine')}
              </div>
              <textarea
                value={editListOpts}
                onChange={(e) => setEditListOpts(e.target.value)}
                rows={8}
                style={{
                  width: '100%',
                  fontFamily: 'var(--font-family)',
                  fontSize: 'var(--font-size-sm)',
                  background: 'var(--bg-tertiary)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-color)',
                  borderRadius: 'var(--radius-sm)',
                  padding: 8,
                  resize: 'vertical'
                }}
              />
              <div className="modal-actions">
                <button className="secondary" onClick={() => setEditingListCat(null)}>
                  {t('common.cancel')}
                </button>
                <button
                  onClick={() => {
                    const opts = editListOpts.split('\n').map((s) => s.trim()).filter(Boolean)
                    updateCategoryListOptions(editingListCat, opts)
                    setEditingListCat(null)
                  }}
                >
                  {t('common.save')}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

export function DocumentBrowser({ onSurveyImport, showManageDocTags, onCloseManageDocTags, onClose, onPopOut, isPoppedOut }: Props) {
  const { t } = useTranslation()
  const documentTree = useTreeKeyboard(t('panes.documents'))
  const tagTree = useTreeKeyboard(t('tags.heading'))
  // Enforced checkout lock: reading/browsing documents stays live no
  // matter who holds the lock. The mutating controls below (new folder,
  // drop-to-import, rename/delete/move via context menu) stay clickable —
  // clicking one while locked intercepts the action and opens the same
  // Take Over / Create a Copy / Cancel dialog CheckoutConflictDialog
  // already shows at open time, rather than performing the mutation or
  // silently doing nothing.
  const lockedBy = useCheckoutLockedBy()
  const promptCheckoutLocked = () => useProjectStore.getState().promptCheckoutConflict()
  const sources = useDocumentStore((s) => s.sources)
  const selectedGuids = useDocumentStore((s) => s.selectedDocumentGuids)
  const selectedSurveyEntities = useDocumentStore((s) => s.selectedSurveyEntities)
  const viewedGuid = useDocumentStore((s) => s.viewedDocumentGuid)
  const selectDocuments = useDocumentStore((s) => s.selectDocuments)
  const selectSurveyEntities = useDocumentStore((s) => s.selectSurveyEntities)
  const viewDocument = useDocumentStore((s) => s.viewDocument)
  const removeSource = useDocumentStore((s) => s.removeSource)
  const renameSource = useDocumentStore((s) => s.renameSource)
  const addSource = useDocumentStore((s) => s.addSource)
  const folders = useDocumentStore((s) => s.folders)
  const sourceFolder = useDocumentStore((s) => s.sourceFolder)
  const addFolder = useDocumentStore((s) => s.addFolder)
  const removeFolder = useDocumentStore((s) => s.removeFolder)
  const renameFolder = useDocumentStore((s) => s.renameFolder)
  const moveSourceToFolder = useDocumentStore((s) => s.moveSourceToFolder)
  const moveNear = useDocumentStore((s) => s.moveNear)
  const moveFolderToFolder = useDocumentStore((s) => s.moveFolderToFolder)
  const setSourceLocation = useDocumentStore((s) => s.setSourceLocation)
  const editLocationGuid = useEditLocationStore((s) => s.guid)
  const closeEditLocation = useEditLocationStore((s) => s.close)
  // Its document, while the dialog is open (not for a survey, nor one
  // that's gone).
  const editLocationSource = editLocationGuid ? sources.find((s) => s.guid === editLocationGuid && s.sourceType !== 'survey') : undefined
  const addNote = useDocumentStore((s) => s.addNote)
  const updateNote = useDocumentStore((s) => s.updateNote)
  const getTagsForDocument = useTagStore((s) => s.getTagsForDocument)
  const tags = useTagStore((s) => s.tags)
  const categories = useTagStore((s) => s.categories)
  const createTag = useTagStore((s) => s.createTag)
  const assignTagToDocument = useTagStore((s) => s.assignTagToDocument)
  const removeTagFromDocument = useTagStore((s) => s.removeTagFromDocument)
  const assignTagToSurveyRespondent = useTagStore((s) => s.assignTagToSurveyRespondent)
  const removeTagFromSurveyRespondent = useTagStore((s) => s.removeTagFromSurveyRespondent)
  const assignTagToSurveyQuestion = useTagStore((s) => s.assignTagToSurveyQuestion)
  const removeTagFromSurveyQuestion = useTagStore((s) => s.removeTagFromSurveyQuestion)
  const createCategory = useTagStore((s) => s.createCategory)
  const deleteTag = useTagStore((s) => s.deleteTag)
  const renameTag = useTagStore((s) => s.renameTag)
  const deleteCategory = useTagStore((s) => s.deleteCategory)
  const renameCategory = useTagStore((s) => s.renameCategory)
  const updateCategoryListOptions = useTagStore((s) => s.updateCategoryListOptions)

  // ── Document search / filter ────────────────────────────────────
  const [docSearchOpen, setDocSearchOpen] = useState(false)
  const [docSearchQuery, setDocSearchQuery] = useState('')
  const closeDocSearch = useCallback(() => {
    setDocSearchOpen(false)
    setDocSearchQuery('')
  }, [])
  const trimmedDocSearch = docSearchQuery.trim().toLowerCase()

  /** Sources whose own name matches — the leaves of the tree only ever
   *  show when they themselves match (no "context" leaves). */
  const matchingSourceGuids = useMemo(() => {
    if (!trimmedDocSearch) return null
    return new Set(sources.filter((s) => s.name.toLowerCase().includes(trimmedDocSearch)).map((s) => s.guid))
  }, [sources, trimmedDocSearch])

  /** Folders that should stay visible: their own name matches, or a
   *  descendant folder/source matches — mirrors the Code Browser's
   *  ancestor-context filtering (FolderItem dims the non-matching ones). */
  const visibleFolderGuids = useMemo(() => {
    if (!trimmedDocSearch || !matchingSourceGuids) return null
    const childrenOf = new Map<string | null, DocumentFolder[]>()
    for (const f of folders) {
      const arr = childrenOf.get(f.parentGuid) ?? []
      arr.push(f)
      childrenOf.set(f.parentGuid, arr)
    }
    const visible = new Set<string>()
    const visit = (folder: DocumentFolder): boolean => {
      const selfMatch = folder.name.toLowerCase().includes(trimmedDocSearch)
      let anyChildVisible = false
      for (const cf of childrenOf.get(folder.guid) ?? []) {
        if (visit(cf)) anyChildVisible = true
      }
      const hasMatchingSource = sources.some(
        (s) => sourceFolder[s.guid] === folder.guid && matchingSourceGuids.has(s.guid)
      )
      const isVisible = selfMatch || anyChildVisible || hasMatchingSource
      if (isVisible) visible.add(folder.guid)
      return isVisible
    }
    for (const f of folders) if (f.parentGuid === null) visit(f)
    return visible
  }, [folders, sources, sourceFolder, matchingSourceGuids, trimmedDocSearch])

  // What every tree level (the root and each FolderItem) lists, in order.
  // Filtered here, so FolderItem/DocItem/SurveyItem need no filtering of
  // their own; placed first, as a folder's place counts hidden documents too.
  const rows = useMemo(() => {
    const all = rowsByFolder({ sources, folders, sourceFolder })
    for (const [parent, inside] of all) {
      const shown = inside.filter((r) => (r.folder ? visibleFolderGuids?.has(r.folder.guid) : matchingSourceGuids?.has(r.source.guid)) ?? true)
      // A notebook's notes are always newest first.
      all.set(parent, isNotebook(folders.find((f) => f.guid === parent))
        ? sortNotes(shown.flatMap((r) => r.source ?? [])).map((source) => ({ source }))
        : shown)
    }
    return all
  }, [sources, folders, sourceFolder, visibleFolderGuids, matchingSourceGuids])
  const rootRows = rows.get(null) ?? []

  // Build a flat ordered list of all visible source guids (for shift-click range selection)
  const lastClickedRef = useRef<string | null>(null)
  const flatSourceOrder = useMemo(() => {
    const order: string[] = []
    const walk = (parentGuid: string | null) => {
      for (const { folder, source } of rows.get(parentGuid) ?? []) {
        if (folder) walk(folder.guid)
        else order.push(source.guid)
      }
    }
    walk(null)
    return order
  }, [rows])

  const handleSelectDocument = useCallback((guid: string, e: React.MouseEvent) => {
    if (e.shiftKey && lastClickedRef.current) {
      // Shift-click: range select from last clicked to this one
      const lastIdx = flatSourceOrder.indexOf(lastClickedRef.current)
      const curIdx = flatSourceOrder.indexOf(guid)
      if (lastIdx >= 0 && curIdx >= 0) {
        const lo = Math.min(lastIdx, curIdx)
        const hi = Math.max(lastIdx, curIdx)
        const range = new Set(flatSourceOrder.slice(lo, hi + 1))
        // Add to existing selection
        const next = new Set(selectedGuids)
        for (const g of range) next.add(g)
        selectDocuments(next)
      }
    } else if (e.metaKey || e.ctrlKey || e.altKey) {
      // Cmd/Ctrl/Alt-click: toggle this item
      const next = new Set(selectedGuids)
      if (next.has(guid)) next.delete(guid)
      else next.add(guid)
      selectDocuments(next)
      lastClickedRef.current = guid
    } else {
      // Plain click: select only this item (and clear any survey-entity
      // selection so the selection reads as a single thing).
      selectDocuments(new Set([guid]))
      selectSurveyEntities(new Set())
      lastClickedRef.current = guid
    }
  }, [selectedGuids, selectDocuments, selectSurveyEntities, flatSourceOrder])

  // Cmd/Ctrl-click a respondent/question row toggles it in the survey-
  // entity selection (plain click still navigates — handled in
  // SurveyItem). Lets the user select several respondents/questions to
  // tag at once, alongside any selected documents.
  const handleToggleSurveyEntity = useCallback(
    (sourceGuid: string, kind: 'respondent' | 'question', id: string) => {
      const key = surveyEntityKey(kind === 'respondent' ? 'resp' : 'quest', sourceGuid, id)
      const next = new Set(selectedSurveyEntities)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      selectSurveyEntities(next)
    },
    [selectedSurveyEntities, selectSurveyEntities]
  )

  const handleViewDocument = useCallback((guid: string) => {
    viewDocument(guid)
  }, [viewDocument])

  const handleNewNote = useCallback((notebookGuid: string) => {
    if (lockedBy) { promptCheckoutLocked(); return }
    const guid = addNote(notebookGuid)
    selectDocuments(new Set([guid]))
    viewDocument(guid)
  }, [lockedBy, addNote, selectDocuments, viewDocument])

  // A note's name is "YYMMDD HH:MM - Title": renaming it sets the title.
  const handleRenameDoc = useCallback((guid: string, name: string) => {
    if (useDocumentStore.getState().sources.find((s) => s.guid === guid)?.sourceType === 'note') {
      updateNote(guid, { title: name })
    } else {
      renameSource(guid, name)
    }
  }, [renameSource, updateNote])

  // Routes survey-tree clicks to (1) the SurveyViewer's mode/childId
  // store and (2) the document store's current-source so the viewer
  // pane focuses on this survey. Two writes because the survey lives
  // as one source/tab — the sub-view (summary / respondent /
  // question) lives outside the tab system.
  const setSurveyView = useSurveyViewStore((s) => s.setView)
  const handleViewSurveyChild = useCallback(
    (
      surveyGuid: string,
      kind: 'summary' | 'respondent' | 'question',
      childId?: string
    ) => {
      setSurveyView(surveyGuid, kind, childId)
      viewDocument(surveyGuid)
    },
    [viewDocument, setSurveyView]
  )

  const [contextMenu, setContextMenu] = useState<{
    x: number
    y: number
    sourceGuid?: string
    folderGuid?: string
    // Right-click on a survey respondent / question leaf row.
    surveyChild?: { sourceGuid: string; kind: 'respondent' | 'question'; id: string; label: string }
  } | null>(null)
  const menuPos = useClampedMenuPosition(contextMenu)
  // The tag-count chip's menu: the document's tags, each removable.
  const [tagChipMenu, setTagChipMenu] = useState<{ x: number; y: number; target: TagDialogTarget } | null>(null)
  const tagChipMenuPos = useClampedMenuPosition(tagChipMenu)
  // What the Apply-Tags dialog is targeting: a whole document/survey
  // (sourceGuid), or a survey respondent / question sub-entity.
  const [showTagDialog, setShowTagDialog] = useState<TagDialogTarget | null>(null)
  const [showManageLocal, setShowManageLocal] = useState(false)
  const [editingFolder, setEditingFolder] = useState<string | null>(null)
  const [editFolderName, setEditFolderName] = useState('')
  const [isNewFolder, setIsNewFolder] = useState(false)
  /** What the New dialog creates: a folder or a notebook. */
  const [newFolderKind, setNewFolderKind] = useState<'folder' | 'notebook'>('folder')
  const [newFolderParentGuid, setNewFolderParentGuid] = useState<string | null>(null)
  const [editingDocGuid, setEditingDocGuid] = useState<string | null>(null)
  const [tagsCollapsed, setTagsCollapsed] = useState(readTagsCollapsed)
  const toggleTagsCollapsed = useCallback(() => {
    setTagsCollapsed((prev) => {
      const next = !prev
      try { localStorage.setItem(TAGS_COLLAPSED_KEY, next ? '1' : '0') } catch { /* per-viewer convenience only */ }
      return next
    })
  }, [])
  // The Tags pane's selection: tags by guid, categories as `cat:<guid>`.
  const [tagPaneSelection, setTagPaneSelection] = useState<Set<string>>(new Set())
  const selectedTagGuids = useMemo(() => new Set([...tagPaneSelection].filter((k) => !k.startsWith(CAT_KEY))), [tagPaneSelection])
  const [tagSearchOpen, setTagSearchOpen] = useState(false)
  const [tagSearchQuery, setTagSearchQuery] = useState('')
  const closeTagSearch = useCallback(() => {
    setTagSearchOpen(false)
    setTagSearchQuery('')
  }, [])
  const [tagContextMenu, setTagContextMenu] = useState<{ x: number; y: number; tagGuid: string } | null>(null)
  const [betweenFilter, setBetweenFilter] = useState<{ tagGuid: string; categoryGuid: string; value2: string; mode: 'between' | 'not-between' } | null>(null)


  const handleTagDrop = useCallback((tagGuids: string[], sourceGuid: string) => {
    // If the dropped-on document is part of the current selection, the
    // tag applies to the whole selection (documents + survey
    // respondents/questions); otherwise just this document.
    applyTagDropToSelection(tagGuids, { kind: 'document', guid: sourceGuid })
  }, [])

  const lastClickedTagRef = useRef<string | null>(null)

  const trimmedTagSearch = tagSearchQuery.trim().toLowerCase()

  /** Per-category filter result. A category whose own name matches keeps
   *  every one of its tags (the name match IS the find — filtering the
   *  tags too would often leave a matched category empty); otherwise
   *  only its individually-matching tags survive, and the category
   *  header renders dimmed since it's shown purely for context. Category
   *  header itself is hidden entirely once it has zero visible tags. */
  const filteredCategoryTags = useMemo(() => {
    const map = new Map<string, { catNameMatch: boolean; visibleTags: typeof tags }>()
    for (const cat of categories) {
      const catTags = sortTagsForCategory(tags.filter((t) => t.categoryGuid === cat.guid), cat)
      if (!trimmedTagSearch) {
        map.set(cat.guid, { catNameMatch: true, visibleTags: catTags })
        continue
      }
      const catNameMatch = cat.name.toLowerCase().includes(trimmedTagSearch)
      const visibleTags = catNameMatch
        ? catTags
        : catTags.filter((t) => (t.value || t.name).toLowerCase().includes(trimmedTagSearch))
      map.set(cat.guid, { catNameMatch, visibleTags })
    }
    return map
  }, [categories, tags, trimmedTagSearch])

  const visibleUncategorisedTags = useMemo(() => {
    const uncategorised = tags.filter((t) => !t.categoryGuid)
    if (!trimmedTagSearch) return uncategorised
    return uncategorised.filter((t) => (t.value || t.name).toLowerCase().includes(trimmedTagSearch))
  }, [tags, trimmedTagSearch])

  // Flat ordered list of the pane's rows in display order (for shift-click
  // range): each category, then its tags — built from the filtered view so
  // a search doesn't let range-select reach rows the user can't see.
  const flatTagGuids = useMemo(() => {
    const result: string[] = []
    for (const cat of categories) {
      const visible = filteredCategoryTags.get(cat.guid)?.visibleTags ?? []
      if (trimmedTagSearch && visible.length === 0) continue
      result.push(CAT_KEY + cat.guid)
      for (const t of visible) {
        result.push(t.guid)
      }
    }
    for (const t of visibleUncategorisedTags) result.push(t.guid)
    return result
  }, [categories, filteredCategoryTags, visibleUncategorisedTags, trimmedTagSearch])

  /** A click on a tag or category (`tagGuid` is a tag's guid, or a
   *  category's key: CAT_KEY + its guid). */
  const handleTagClick = useCallback((tagGuid: string, e: React.MouseEvent) => {
    // A shift-click with no usable anchor (nothing clicked yet, or the
    // anchor has since been filtered out / deleted) falls through to a
    // plain single select, which then becomes the anchor.
    const anchor = lastClickedTagRef.current
    if (e.shiftKey && anchor && flatTagGuids.includes(anchor)) {
      // Range select from last clicked to this one
      const from = flatTagGuids.indexOf(anchor)
      const to = flatTagGuids.indexOf(tagGuid)
      if (from !== -1 && to !== -1) {
        const lo = Math.min(from, to)
        const hi = Math.max(from, to)
        const range = flatTagGuids.slice(lo, hi + 1)
        setTagPaneSelection((prev) => {
          const next = new Set(prev)
          for (const g of range) next.add(g)
          return next
        })
      }
    } else if (e.metaKey || e.ctrlKey || e.altKey) {
      // Toggle tag in selection
      setTagPaneSelection((prev) => {
        const next = new Set(prev)
        if (next.has(tagGuid)) next.delete(tagGuid)
        else next.add(tagGuid)
        return next
      })
      lastClickedTagRef.current = tagGuid
    } else {
      // Single select
      setTagPaneSelection((prev) => {
        if (prev.size === 1 && prev.has(tagGuid)) return new Set()
        return new Set([tagGuid])
      })
      lastClickedTagRef.current = tagGuid
    }
  }, [flatTagGuids])

  /** Dragging a tag or category row: the whole selection if the row is in
   *  it, else just the row. Categories go as categories (Group by makes a
   *  band of each; the Relationship Map a node), with every tag they hold
   *  for targets that take tags. */
  const handleTagPaneDragStart = useCallback((e: React.DragEvent, key: string) => {
    const keys = tagPaneSelection.has(key) && tagPaneSelection.size > 1
      ? flatTagGuids.filter((k) => tagPaneSelection.has(k))
      : [key]
    const catGuids = keys.filter((k) => k.startsWith(CAT_KEY)).map((k) => k.slice(CAT_KEY.length))
    const cats = catGuids.map((g) => categories.find((c) => c.guid === g)).filter((c): c is TagCategory => !!c)
    const tagsOfCat = (g: string) => tags.filter((t) => t.categoryGuid === g)
    // Tags chosen on their own, not as part of a category also chosen.
    const looseTags = keys.filter((k) => !k.startsWith(CAT_KEY)).filter((g) => {
      const tag = tags.find((t) => t.guid === g)
      return tag && !(tag.categoryGuid && catGuids.includes(tag.categoryGuid))
    })
    const allTagGuids = [...cats.flatMap((c) => tagsOfCat(c.guid).map((t) => t.guid)), ...looseTags]
    e.dataTransfer.setData('application/x-magnolia-tag', JSON.stringify(allTagGuids))
    if (cats.length > 0) {
      // Category-aware payload: drop targets that understand grouping
      // (e.g. Results in Documents) nest each category's tags under it;
      // the loose tags come along as themselves. Targets that don't
      // understand it see the bundled tag guids above.
      e.dataTransfer.setData('application/x-magnolia-category', JSON.stringify([
        ...cats.map((c) => ({ categoryGuid: c.guid, name: c.name, tagGuids: tagsOfCat(c.guid).map((t) => t.guid) })),
        ...looseTags.map((g) => ({ tagGuid: g }))
      ]))
    }
    // Relationship-map JSON payload: a category is one node.
    const nameOfTag = (g: string) => { const tag = tags.find((t) => t.guid === g); return tag ? tag.value || tag.name : t('common.tag') }
    const items = [
      ...cats.map((c) => ({ kind: 'tag-category', entityGuid: c.guid, label: c.name })),
      ...looseTags.map((g) => ({ kind: 'tag', entityGuid: g, label: nameOfTag(g) }))
    ]
    e.dataTransfer.setData('application/json', JSON.stringify(items.length === 1 ? items[0] : { kind: 'multi', items }))
    e.dataTransfer.effectAllowed = 'copy'
    // A drag image saying how many, for more than one.
    if (keys.length > 1) {
      const ghost = document.createElement('div')
      ghost.textContent = t('tags.dragSelection', { count: keys.length })
      ghost.style.cssText = 'position:fixed;left:-9999px;top:0;padding:4px 10px;border-radius:4px;background:var(--accent,#4a9eff);color:#fff;font-size:12px;font-weight:600;white-space:nowrap;'
      document.body.appendChild(ghost)
      e.dataTransfer.setDragImage(ghost, 0, 0)
      requestAnimationFrame(() => document.body.removeChild(ghost))
    }
  }, [tagPaneSelection, flatTagGuids, categories, tags, t])

  const handleTagSelectDocs = useCallback((tagGuid: string) => {
    const tag = tags.find((t) => t.guid === tagGuid)
    if (tag && tag.memberSourceGuids.length > 0) {
      selectDocuments(new Set(tag.memberSourceGuids))
    }
    setTagContextMenu(null)
  }, [tags, selectDocuments])

  const handleSelectAllActiveTags = useCallback(() => {
    const allMembers = new Set<string>()
    const chosen = new Set(selectedTagGuids)
    for (const k of tagPaneSelection) {
      if (k.startsWith(CAT_KEY)) for (const tag of tags) if (tag.categoryGuid === k.slice(CAT_KEY.length)) chosen.add(tag.guid)
    }
    for (const tGuid of chosen) {
      const tag = tags.find((t) => t.guid === tGuid)
      if (tag) {
        for (const g of tag.memberSourceGuids) allMembers.add(g)
      }
    }
    if (allMembers.size > 0) {
      selectDocuments(allMembers)
    }
    setTagContextMenu(null)
  }, [selectedTagGuids, tagPaneSelection, tags, selectDocuments])

  const handleBetweenFilter = useCallback((tagGuid: string, value2: string, mode: 'between' | 'not-between') => {
    const tag = tags.find((t) => t.guid === tagGuid)
    if (!tag || !tag.categoryGuid) return
    const cat = categories.find((c) => c.guid === tag.categoryGuid)
    if (!cat) return

    const catTags = tags.filter((t) => t.categoryGuid === cat.guid && t.value)
    const val1 = tag.value || ''

    const isDate = cat.type === 'date'
    const parse = (v: string) => isDate ? new Date(v.split('/').reverse().join('-')).getTime() : parseFloat(v)

    const lo = Math.min(parse(val1), parse(value2))
    const hi = Math.max(parse(val1), parse(value2))

    const matchingMembers = new Set<string>()
    for (const t of catTags) {
      const v = parse(t.value!)
      if (isNaN(v)) continue
      const inRange = v >= lo && v <= hi
      if ((mode === 'between' && inRange) || (mode === 'not-between' && !inRange)) {
        for (const g of t.memberSourceGuids) matchingMembers.add(g)
      }
    }
    if (matchingMembers.size > 0) {
      selectDocuments(matchingMembers)
    }
    setTagContextMenu(null)
    setBetweenFilter(null)
  }, [tags, categories, selectDocuments])

  const handleReorderDoc = useCallback((draggedGuids: string[], siblingGuid: string, position: 'before' | 'after') => {
    if (lockedBy) { useProjectStore.getState().promptCheckoutConflict(); return }
    // Move each dragged row near the sibling, preserving their relative order
    const ordered = position === 'before' ? draggedGuids : [...draggedGuids].reverse()
    for (const guid of ordered) {
      if (guid === siblingGuid) continue
      moveNear(guid, siblingGuid, position)
    }
  }, [moveNear, lockedBy])

  // Everything, or what's directly inside one folder: whatever a filter is
  // hiding is sorted too.
  const handleSort = (sort: NameSort, folderGuid?: string) => {
    if (lockedBy) { promptCheckoutLocked(); return }
    useDocumentStore.getState().sortDocuments(sort, folderGuid)
  }

  const handleContextMenuDoc = useCallback(
    (e: React.MouseEvent, guid: string) => {
      e.preventDefault()
      e.stopPropagation()
      setContextMenu({ x: e.clientX, y: e.clientY, sourceGuid: guid })
    },
    []
  )

  const handleContextMenuFolder = useCallback(
    (e: React.MouseEvent, guid: string) => {
      e.preventDefault()
      e.stopPropagation()
      setContextMenu({ x: e.clientX, y: e.clientY, folderGuid: guid })
    },
    []
  )

  const handleContextMenuSurveyChild = useCallback(
    (e: React.MouseEvent, sourceGuid: string, kind: 'respondent' | 'question', id: string, label: string) => {
      e.preventDefault()
      e.stopPropagation()
      setContextMenu({ x: e.clientX, y: e.clientY, surveyChild: { sourceGuid, kind, id, label } })
    },
    []
  )

  const closeContextMenu = useCallback(() => setContextMenu(null), [])

  // Clicking the chip of the document whose menu is open closes it.
  const handleTagCountClick = useCallback((target: TagDialogTarget, anchor: DOMRect) => {
    setContextMenu(null)
    setTagChipMenu((cur) =>
      cur && tagTargetKey(cur.target) === tagTargetKey(target) ? null : { x: anchor.left, y: anchor.bottom + 2, target }
    )
  }, [])

  // Dismiss either context menu on any outside click. The previous
  // panel-level onMouseDown only caught clicks inside the Documents
  // panel, so clicking another panel or the toolbar left a stale menu
  // floating on screen. A document-level listener (registered only
  // while a menu is open) closes it from anywhere outside the menu DOM.
  useEffect(() => {
    if (!contextMenu && !tagContextMenu && !tagChipMenu) return
    const handleDown = (e: MouseEvent) => {
      const target = e.target as HTMLElement
      if (target.closest('.context-menu')) return
      setContextMenu(null)
      setTagContextMenu(null)
      // The chip's own click toggles its menu, so leave that to it.
      if (!target.closest('.tag-count-chip')) setTagChipMenu(null)
    }
    document.addEventListener('mousedown', handleDown)
    return () => document.removeEventListener('mousedown', handleDown)
  }, [contextMenu, tagContextMenu, tagChipMenu])

  // Close the chip menu once its document, respondent or question has
  // no tags left.
  const tagChipMenuTags = tagChipMenu ? tags.filter((t) => tagAppliesTo(t, tagChipMenu.target)) : []
  useEffect(() => {
    if (tagChipMenu && tagChipMenuTags.length === 0) setTagChipMenu(null)
  }, [tagChipMenu, tagChipMenuTags.length])

  const handleFileDrop = useCallback(async (filePaths: string[], folderGuid?: string) => {
    const files = await window.api.readTextFiles(filePaths)
    if (!files) return
    const errors: string[] = []
    for (const f of files) {
      // Files that couldn't be read are listed in the import dialog.
      if (f.error !== undefined) continue
      const ext = f.extension || f.name.split('.').pop()?.toLowerCase() || ''
      // CSV / XLSX → defer to the survey-import preview dialog
      // (handled in App.tsx). XLSX is converted to CSV text in the
      // main process so the same pipeline handles both. Without this
      // branch a dropped survey would silently become a plain-text
      // source and bypass type detection.
      if (ext === 'csv' || ext === 'xlsx') {
        if (onSurveyImport) {
          const suggestedName = f.name.replace(/\.(csv|xlsx)$/i, '')
          onSurveyImport(f.content, suggestedName, folderGuid)
        } else {
          errors.push(t('documents.surveyImportUnavailable', { name: f.name }))
        }
        continue
      }
      const st = sourceTypeFromExtension(ext)
      const formatting = f.formatting
      const guid = addSource(f.name, f.content, st !== 'text' ? st : undefined, formatting)
      if (folderGuid) {
        useDocumentStore.getState().moveSourceToFolder(guid, folderGuid)
      }
    }
    if (errors.length > 0) {
      void window.api.showMessage(t('documents.importFailed', { count: errors.length, errors: errors.join('\n') }), 'error')
    }
  }, [addSource, onSurveyImport, t])

  return (
    <div className="panel">
      <div className="panel-header">
        {docSearchOpen ? (
          <input
            type="text"
            value={docSearchQuery}
            onChange={(e) => setDocSearchQuery(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Escape') closeDocSearch() }}
            placeholder={t('documents.filterPlaceholder')}
            aria-label={t('documents.filter')}
            autoFocus
            style={{
              flex: 1,
              minWidth: 0,
              padding: '2px 6px',
              fontSize: 12,
              fontWeight: 400,
              letterSpacing: 'normal',
              textTransform: 'none',
              border: '1px solid var(--border-color)',
              borderRadius: 'var(--radius-sm)',
              outline: 'none',
              background: 'var(--bg-input)',
              color: 'var(--text-primary)'
            }}
          />
        ) : (
          <span style={{ flex: 1 }}>{t('panes.documents')}</span>
        )}
        {(sources.length > 0 || folders.length > 0) && (
          <button
            className="panel-header-search"
            onClick={() => (docSearchOpen ? closeDocSearch() : setDocSearchOpen(true))}
            title={docSearchOpen ? t('common.closeSearch') : t('documents.filter')}
            aria-label={docSearchOpen ? t('common.closeSearch') : t('documents.filter')}
          >
            <Icon icon={docSearchOpen ? faXmark : faMagnifyingGlass} />
          </button>
        )}
        {(sources.length > 0 || folders.length > 0) && (
          <SortMenuButton sorts={NAME_SORTS} onSort={handleSort} title={t('documents.sort')} />
        )}
        <button
          className="panel-header-add"
          onClick={() => {
            if (lockedBy) { promptCheckoutLocked(); return }
            setIsNewFolder(true)
            setNewFolderKind('folder')
            setNewFolderParentGuid(null)
            setEditingFolder('__new__')
            setEditFolderName(t('documents.defaultFolderName'))
          }}
          title={lockedBy ? checkoutLockedTitle(lockedBy) : t('documents.createFolder')}
          aria-label={t('documents.createFolder')}
          style={lockedBy ? { opacity: 0.4 } : undefined}
        >
          <Icon icon={faFolderPlus} />
        </button>
        <button
          className="panel-header-add"
          onClick={() => {
            if (lockedBy) { promptCheckoutLocked(); return }
            setIsNewFolder(true)
            setNewFolderKind('notebook')
            setNewFolderParentGuid(null)
            setEditingFolder('__new__')
            setEditFolderName(t('documents.defaultNotebookName'))
          }}
          title={lockedBy ? checkoutLockedTitle(lockedBy) : t('documents.createNotebook')}
          aria-label={t('documents.createNotebook')}
          style={lockedBy ? { opacity: 0.4 } : undefined}
        >
          <Icon icon={faNotebookPen} />
        </button>
        {onPopOut && <button className="panel-header-popout" onClick={onPopOut} title={isPoppedOut ? t('panel.popIn') : t('panel.popOut')} aria-label={isPoppedOut ? t('panel.popInLabel') : t('panel.popOutLabel')}><Icon icon={isPoppedOut ? faDownLeftAndUpRightToCenter : faUpRightFromSquare} /></button>}
        {onClose && <button className="panel-header-close" onClick={onClose} title={t('panel.close')} aria-label={t('panel.close')}><Icon icon={faXmark} /></button>}
      </div>
      <DocumentsTagsSplit collapsed={tagsCollapsed}>
        <DocumentsTagsSection collapsed={tagsCollapsed} which="documents">
      <div
        className="panel-content"
        style={{ height: '100%' }}
        {...documentTree}
        onDragEnter={(e) => {
          if (lockedBy) return
          if (
            e.dataTransfer.types.includes('application/x-magnolia-doc-reorder') ||
            e.dataTransfer.types.includes('application/x-magnolia-folder') ||
            e.dataTransfer.types.includes('Files')
          ) {
            e.preventDefault()
          }
        }}
        onDragOver={(e) => {
          if (lockedBy) return
          if (
            e.dataTransfer.types.includes('application/x-magnolia-doc-reorder') ||
            e.dataTransfer.types.includes('application/x-magnolia-folder') ||
            e.dataTransfer.types.includes('Files')
          ) {
            e.preventDefault()
            e.dataTransfer.dropEffect = e.dataTransfer.types.includes('Files') ? 'copy' : 'move'
          }
        }}
        onDrop={(e) => {
          e.preventDefault()
          e.stopPropagation()
          if (lockedBy) { promptCheckoutLocked(); return }

          // Handle file drops from OS
          if (e.dataTransfer.files.length > 0) {
            const paths = Array.from(e.dataTransfer.files).map((f) => window.api.getPathForFile(f)).filter(Boolean)
            if (paths.length > 0) {
              // Files that can't be read are listed in the import dialog.
              void handleFileDrop(paths)
              return
            }
          }

          // In the empty space below everything: the end of the top level.
          const dragged = draggedRows(e.dataTransfer)
          const last = rowsByFolder({ sources, folders, sourceFolder }).get(null)?.map(rowGuid).filter((g) => !dragged.includes(g)).pop()
          if (last) { handleReorderDoc(dragged, last, 'after'); return }
          for (const g of dragged) {
            if (folders.some((f) => f.guid === g)) moveFolderToFolder(g, null)
            else moveSourceToFolder(g, null)
          }
        }}
      >
        {sources.length === 0 && folders.length === 0 && (
          <div
            className="empty-state"
            style={{
              padding: 20,
              textAlign: 'center',
              color: 'var(--text-muted)',
              fontSize: 'var(--font-size-sm)'
            }}
          >
            {t('documents.empty')}
            <br />
            {t('documents.emptyHint')}
          </div>
        )}
        {(sources.length > 0 || folders.length > 0) && trimmedDocSearch && rootRows.length === 0 && (
          <div
            className="empty-state"
            style={{
              padding: 20,
              textAlign: 'center',
              color: 'var(--text-muted)',
              fontSize: 'var(--font-size-sm)'
            }}
          >
            {t('documents.noMatch', { query: docSearchQuery.trim() })}
          </div>
        )}
        {rootRows.map(({ folder, source }) => {
          if (folder) return (
          <FolderItem
            key={folder.guid}
            folder={folder}
            rows={rows}
            selectedGuids={selectedGuids}
            viewedGuid={viewedGuid}
            depth={0}
            onSelectDocument={handleSelectDocument}
            onViewDocument={handleViewDocument}
            onContextMenuDoc={handleContextMenuDoc}
            onContextMenuFolder={handleContextMenuFolder}
            onRenameDoc={handleRenameDoc}
            onFileDrop={handleFileDrop}
            editingDocGuid={editingDocGuid}
            onStartEditingDoc={setEditingDocGuid}
            onStopEditingDoc={() => setEditingDocGuid(null)}
            getTagsForDocument={getTagsForDocument}
            onTagDrop={handleTagDrop}
            onTagCountClick={handleTagCountClick}
            onReorderDoc={handleReorderDoc}
            onViewSurveyChild={handleViewSurveyChild}
            onContextMenuSurveyChild={handleContextMenuSurveyChild}
            selectedSurveyEntities={selectedSurveyEntities}
            onToggleSurveyEntity={handleToggleSurveyEntity}
            searchQuery={trimmedDocSearch}
            onNewNote={handleNewNote}
          />
          )
          return source.sourceType === 'survey' ? (
            <SurveyItem
              key={source.guid}
              source={source}
              selectedGuids={selectedGuids}
              viewedGuid={viewedGuid}
              depth={0}
              editing={editingDocGuid === source.guid}
              onSelectDocument={handleSelectDocument}
              onContextMenu={handleContextMenuDoc}
              onRename={renameSource}
              onStopEditing={() => setEditingDocGuid(null)}
              onViewSurveyChild={handleViewSurveyChild}
              onContextMenuSurveyChild={handleContextMenuSurveyChild}
              selectedSurveyEntities={selectedSurveyEntities}
              onToggleSurveyEntity={handleToggleSurveyEntity}
              onTagCountClick={handleTagCountClick}
              onReorder={handleReorderDoc}
            />
          ) : (
            <DocItem
              key={source.guid}
              source={source}
              selectedGuids={selectedGuids}
              viewedGuid={viewedGuid}
              depth={0}
              editing={editingDocGuid === source.guid}
              onSelectDocument={handleSelectDocument}
              onViewDocument={handleViewDocument}
              onContextMenu={handleContextMenuDoc}
              onRename={renameSource}
              onStopEditing={() => setEditingDocGuid(null)}
              getTagsForDocument={getTagsForDocument}
              onTagDrop={handleTagDrop}
              onTagCountClick={handleTagCountClick}
              onReorder={handleReorderDoc}
            />
          )
        })}
      </div>
        </DocumentsTagsSection>
        {/* Internal divider between the Documents tree and the Tags
            tree. Mirrors the queries-sidebar-divider pattern: a
            visible 1 px line that survives in every theme, including
            the floating-card Magnolia themes where the global "hide
            all resize handles" rule would otherwise blank it.
            The className opts the handle into the per-theme exception
            list further down in global.css. */}
        {tagsCollapsed ? (
          <div style={{ height: 1, background: 'var(--border-color)', flexShrink: 0 }} />
        ) : (
          <PanelResizeHandle
            className="documents-tags-divider"
            style={{
              height: 1,
              background: 'var(--border-color)',
              cursor: 'row-resize'
            }}
          />
        )}
        <DocumentsTagsSection collapsed={tagsCollapsed} which="tags">
          <div style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            {/* Tags section header — uses the shared .panel-header
                className so it inherits the small-caps section-label
                typography along with the Documents/Codes/Memos panes. */}
            <div className="panel-header" style={{ flexShrink: 0 }}>
              {tagSearchOpen ? (
                <input
                  type="text"
                  value={tagSearchQuery}
                  onChange={(e) => setTagSearchQuery(e.target.value)}
                  onKeyDown={(e) => { if (e.key === 'Escape') closeTagSearch() }}
                  placeholder={t('tags.filterPlaceholder')}
                  aria-label={t('tags.filter')}
                  autoFocus
                  style={{
                    flex: 1,
                    minWidth: 0,
                    padding: '2px 6px',
                    fontSize: 12,
                    fontWeight: 400,
                    letterSpacing: 'normal',
                    textTransform: 'none',
                    border: '1px solid var(--border-color)',
                    borderRadius: 'var(--radius-sm)',
                    outline: 'none',
                    background: 'var(--bg-input)',
                    color: 'var(--text-primary)'
                  }}
                />
              ) : (
                <span
                  onClick={toggleTagsCollapsed}
                  {...keyActivate({ expanded: !tagsCollapsed })}
                  title={tagsCollapsed ? t('tags.show') : t('tags.hide')}
                  style={{ flex: 1, display: 'flex', alignItems: 'center', gap: 4, cursor: 'pointer', userSelect: 'none' }}
                >
                  <Icon icon={tagsCollapsed ? faChevronRight : faChevronDown} style={{ fontSize: 9, opacity: 0.6 }} />
                  {t('tags.heading')}
                </span>
              )}
              {(tags.length > 0 || categories.length > 0) && (
                <button
                  className="panel-header-search"
                  onClick={() => {
                    if (tagSearchOpen) { closeTagSearch(); return }
                    // Filtering a collapsed list would show nothing; open it.
                    if (tagsCollapsed) toggleTagsCollapsed()
                    setTagSearchOpen(true)
                  }}
                  title={tagSearchOpen ? t('common.closeSearch') : t('tags.filter')}
                  aria-label={tagSearchOpen ? t('common.closeSearch') : t('tags.filter')}
                >
                  <Icon icon={tagSearchOpen ? faXmark : faMagnifyingGlass} />
                </button>
              )}
              <button
                className="panel-header-add"
                onClick={() => setShowManageLocal(true)}
                title={t('tags.manage')}
                aria-label={t('tags.manage')}
              >
                <Icon icon={faPlus} />
              </button>
            </div>
            <div className="panel-content" style={{ height: '100%', display: tagsCollapsed ? 'none' : undefined }} {...tagTree}>
              {tags.length === 0 && categories.length === 0 && (
                <div
                  className="empty-state"
                  style={{
                    padding: 20,
                    textAlign: 'center',
                    color: 'var(--text-muted)',
                    fontSize: 'var(--font-size-sm)'
                  }}
                >
                  {t('tags.empty')}
                </div>
              )}
              {(tags.length > 0 || categories.length > 0) && trimmedTagSearch && flatTagGuids.length === 0 && (
                <div
                  className="empty-state"
                  style={{
                    padding: 20,
                    textAlign: 'center',
                    color: 'var(--text-muted)',
                    fontSize: 'var(--font-size-sm)'
                  }}
                >
                  {t('tags.noMatch', { query: tagSearchQuery.trim() })}
                </div>
              )}
              {(() => {
                return (
                  <>
                    {categories.map((cat) => {
                      const entry = filteredCategoryTags.get(cat.guid)
                      const catTags = entry?.visibleTags ?? []
                      // Empty categories are listed too when there's no
                      // active search — they're a real organisational unit
                      // the user has set up, not noise. During a search,
                      // a category with zero matching tags just disappears.
                      if (trimmedTagSearch && catTags.length === 0) return null
                      return (
                        <TagCategoryItem
                          key={cat.guid}
                          category={cat}
                          tags={catTags}
                          selectedTagGuids={selectedTagGuids}
                          isSelected={tagPaneSelection.has(CAT_KEY + cat.guid)}
                          onCategoryClick={(e) => handleTagClick(CAT_KEY + cat.guid, e)}
                          onDragStart={handleTagPaneDragStart}
                          onTagClick={handleTagClick}
                          onTagDoubleClick={(tagGuid) => handleTagSelectDocs(tagGuid)}
                          onContextMenu={(e, tagGuid) => {
                            e.preventDefault()
                            e.stopPropagation()
                            setBetweenFilter(null)
                            setTagContextMenu({ x: e.clientX, y: e.clientY, tagGuid })
                          }}
                          dimmed={!!trimmedTagSearch && !entry?.catNameMatch}
                          forceExpanded={!!trimmedTagSearch}
                        />
                      )
                    })}
                    {visibleUncategorisedTags.map((tag) => (
                      <TagItem
                        key={tag.guid}
                        tag={tag}
                        depth={1}
                        isSelected={selectedTagGuids.has(tag.guid)}
                        onDragStart={(e) => handleTagPaneDragStart(e, tag.guid)}
                        onClick={(e) => handleTagClick(tag.guid, e)}
                        onDoubleClick={() => handleTagSelectDocs(tag.guid)}
                        onContextMenu={(e) => {
                          e.preventDefault()
                          e.stopPropagation()
                          setBetweenFilter(null)
                          setTagContextMenu({ x: e.clientX, y: e.clientY, tagGuid: tag.guid })
                        }}
                      />
                    ))}
                  </>
                )
              })()}
            </div>
          </div>
        </DocumentsTagsSection>
      </DocumentsTagsSplit>

      {/* Tag context menu */}
      {tagContextMenu && (() => {
        const ctxTag = tags.find((t) => t.guid === tagContextMenu.tagGuid)
        const ctxCat = ctxTag?.categoryGuid ? categories.find((c) => c.guid === ctxTag.categoryGuid) : null
        const isDateOrNumber = ctxCat && (ctxCat.type === 'date' || ctxCat.type === 'numeric' || ctxCat.type === 'text') && ctxTag?.value && !isNaN(ctxCat.type === 'date' ? new Date(ctxTag.value.split('/').reverse().join('-')).getTime() : parseFloat(ctxTag.value))
        const catTags = ctxCat ? tags.filter((t) => t.categoryGuid === ctxCat.guid && t.guid !== tagContextMenu.tagGuid && t.value) : []
        return (
          <div
            className="context-menu"
            style={{ left: tagContextMenu.x, top: tagContextMenu.y }}
            onClick={(e) => e.stopPropagation()}
          >
            <div
              className="context-menu-item"
              onClick={() => handleTagSelectDocs(tagContextMenu.tagGuid)}
            >
              {t('tags.selectDocs')}
            </div>
            {tagPaneSelection.size > 1 && (
              <div
                className="context-menu-item"
                onClick={handleSelectAllActiveTags}
              >
                {t('tags.selectAllActive', { count: tagPaneSelection.size })}
              </div>
            )}
            {isDateOrNumber && catTags.length > 0 && (
              <>
                <div className="context-menu-separator" />
                <div style={{ padding: '6px 12px', fontSize: 11, color: 'var(--text-muted)', fontWeight: 600 }}>
                  {ctxCat!.type === 'date' ? t('tags.rangeFilterDates') : t('tags.rangeFilterValues')}
                </div>
                <div style={{ padding: '4px 12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, marginBottom: 4 }}>
                    <span style={{ color: 'var(--text-secondary)', minWidth: 40 }}>{t('tags.from')}</span>
                    <span style={{ fontWeight: 600 }}>{ctxTag!.value}</span>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, marginBottom: 6 }}>
                    <span style={{ color: 'var(--text-secondary)', minWidth: 40 }}>{t('tags.to')}</span>
                    <select
                      style={{
                        flex: 1,
                        fontSize: 11,
                        padding: '2px 4px',
                        borderRadius: 'var(--radius-sm)',
                        border: '1px solid var(--border-color)',
                        background: 'var(--bg-input)',
                        color: 'var(--text-primary)'
                      }}
                      value={betweenFilter?.value2 || ''}
                      onChange={(e) => setBetweenFilter({
                        tagGuid: tagContextMenu.tagGuid,
                        categoryGuid: ctxCat!.guid,
                        value2: e.target.value,
                        mode: betweenFilter?.mode || 'between'
                      })}
                    >
                      <option value="">{t('tags.selectPlaceholder')}</option>
                      {catTags.map((t) => (
                        <option key={t.guid} value={t.value!}>{t.value}</option>
                      ))}
                    </select>
                  </div>
                  {betweenFilter?.value2 && (
                    <div style={{ display: 'flex', gap: 4 }}>
                      <button
                        style={{ fontSize: 10, padding: '2px 8px', flex: 1 }}
                        onClick={() => handleBetweenFilter(tagContextMenu.tagGuid, betweenFilter.value2, 'between')}
                      >
                        {t('tags.between')}
                      </button>
                      <button
                        className="secondary"
                        style={{ fontSize: 10, padding: '2px 8px', flex: 1 }}
                        onClick={() => handleBetweenFilter(tagContextMenu.tagGuid, betweenFilter.value2, 'not-between')}
                      >
                        {t('tags.notBetween')}
                      </button>
                    </div>
                  )}
                </div>
              </>
            )}
            <div className="context-menu-separator" />
            <div
              className="context-menu-item"
              style={{ color: 'var(--menu-fg-danger)' }}
              onClick={() => {
                deleteTag(tagContextMenu.tagGuid)
                setTagPaneSelection((prev) => {
                  const next = new Set(prev)
                  next.delete(tagContextMenu.tagGuid)
                  return next
                })
                setTagContextMenu(null)
              }}
            >
              {t('tags.deleteTag')}
            </div>
          </div>
        )
      })()}

      {/* Tag-count chip menu: the document's tags, each with a remove
          button, plus a way into the full Edit Tags dialog. */}
      {tagChipMenu && tagChipMenuTags.length > 0 && (
        <div
          ref={tagChipMenuPos.ref}
          className="context-menu"
          style={{ left: tagChipMenuPos.x, top: tagChipMenuPos.y }}
          onClick={(e) => e.stopPropagation()}
        >
          {tagChipMenuTags.map((tag) => {
            const cat = tag.categoryGuid ? categories.find((c) => c.guid === tag.categoryGuid) : null
            return (
              <div key={tag.guid} className="context-menu-item" style={{ cursor: 'default' }}>
                <Icon icon={faTag} style={{ fontSize: 11, color: 'var(--menu-fg-muted)', flexShrink: 0 }} />
                <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {cat && tag.value
                    ? <><span style={{ color: 'var(--menu-fg-muted)' }}>{cat.name}: </span>{tag.value}</>
                    : tag.name}
                </span>
                <button
                  className="tag-chip-menu-remove"
                  title={lockedBy ? checkoutLockedTitle(lockedBy) : t(`tags.removeFrom.${tagChipMenu.target.kind}`)}
                  aria-label={t(`tags.removeNameFrom.${tagChipMenu.target.kind}`, { name: tag.value || tag.name })}
                  onClick={() => {
                    if (lockedBy) { setTagChipMenu(null); promptCheckoutLocked(); return }
                    const t = tagChipMenu.target
                    if (t.kind === 'respondent') removeTagFromSurveyRespondent(tag.guid, t.sourceGuid, t.id)
                    else if (t.kind === 'question') removeTagFromSurveyQuestion(tag.guid, t.sourceGuid, t.id)
                    else removeTagFromDocument(tag.guid, t.sourceGuid)
                  }}
                >
                  <Icon icon={faXmark} />
                </button>
              </div>
            )
          })}
          <div className="context-menu-separator" />
          <div
            className="context-menu-item"
            title={lockedBy ? checkoutLockedTitle(lockedBy) : undefined}
            onClick={() => {
              const target = tagChipMenu.target
              setTagChipMenu(null)
              if (lockedBy) { promptCheckoutLocked(); return }
              setShowTagDialog(target)
            }}
          >
            {t('tags.editTagsEllipsis')}
          </div>
        </div>
      )}

      {/* Context menu for documents */}
      {contextMenu && contextMenu.sourceGuid && (
        <div
          ref={menuPos.ref}
          className="context-menu"
          style={{ left: menuPos.x, top: menuPos.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className="context-menu-item"
            onClick={() => {
              viewDocument(contextMenu.sourceGuid!)
              closeContextMenu()
            }}
          >
            {t('common.view')}
          </div>
          <div
            className="context-menu-item"
            title={lockedBy ? checkoutLockedTitle(lockedBy) : undefined}
            onClick={() => {
              closeContextMenu()
              if (lockedBy) { promptCheckoutLocked(); return }
              setEditingDocGuid(contextMenu.sourceGuid!)
            }}
          >
            {t('common.rename')}
          </div>
          <div
            className="context-menu-item"
            title={lockedBy ? checkoutLockedTitle(lockedBy) : undefined}
            onClick={() => {
              closeContextMenu()
              if (lockedBy) { promptCheckoutLocked(); return }
              setShowTagDialog({ kind: 'document', sourceGuid: contextMenu.sourceGuid! })
            }}
          >
            {t('tags.editTagsEllipsis')}
          </div>
          {sources.find((s) => s.guid === contextMenu.sourceGuid)?.sourceType !== 'survey' && (
            <div
              className="context-menu-item"
              title={lockedBy ? checkoutLockedTitle(lockedBy) : undefined}
              onClick={() => {
                closeContextMenu()
                if (lockedBy) { promptCheckoutLocked(); return }
                useEditLocationStore.getState().open(contextMenu.sourceGuid!)
              }}
            >
              {t('geo.editLocationEllipsis')}
            </div>
          )}
          {(() => {
            // Notes move between notebooks; everything else between folders.
            const menuIsNote = sources.find((s) => s.guid === contextMenu.sourceGuid)?.sourceType === 'note'
            const targets = folders.filter((f) => isNotebook(f) === menuIsNote && f.guid !== sourceFolder[contextMenu.sourceGuid!])
            if (targets.length === 0 && (menuIsNote || !sourceFolder[contextMenu.sourceGuid!])) return null
            return (
            <>
              <div className="context-menu-separator" />
              <div
                style={{
                  padding: '4px 14px',
                  fontSize: 11,
                  color: 'var(--text-muted)',
                  fontWeight: 600,
                  userSelect: 'none'
                }}
              >
                {menuIsNote ? t('documents.moveToNotebook') : t('documents.moveToFolder')}
              </div>
              {!menuIsNote && sourceFolder[contextMenu.sourceGuid!] && (
                <div
                  className="context-menu-item"
                  title={lockedBy ? checkoutLockedTitle(lockedBy) : undefined}
                  onClick={() => {
                    closeContextMenu()
                    if (lockedBy) { promptCheckoutLocked(); return }
                    moveSourceToFolder(contextMenu.sourceGuid!, null)
                  }}
                >
                  {t('documents.root')}
                </div>
              )}
              {targets.map((f) => (
                <div
                  key={f.guid}
                  className="context-menu-item"
                  title={lockedBy ? checkoutLockedTitle(lockedBy) : undefined}
                  onClick={() => {
                    closeContextMenu()
                    if (lockedBy) { promptCheckoutLocked(); return }
                    moveSourceToFolder(contextMenu.sourceGuid!, f.guid)
                  }}
                >
                  <Icon icon={menuIsNote ? faNotebookPen : faFolder} style={{ fontSize: 10, opacity: 0.7, marginInlineEnd: 4 }} />{f.name}
                </div>
              ))}
            </>
            )
          })()}
          <div className="context-menu-separator" />
          {(() => {
            // If the right-clicked doc is part of a multi-selection,
            // the menu acts on every selected doc; otherwise just on
            // the one under the cursor. Label pluralises to match.
            const guidsToRemove = selectedGuids.has(contextMenu.sourceGuid!) && selectedGuids.size > 1
              ? Array.from(selectedGuids)
              : [contextMenu.sourceGuid!]
            return (
              <div
                className="context-menu-item"
                style={{ color: 'var(--menu-fg-danger)' }}
                title={lockedBy ? checkoutLockedTitle(lockedBy) : undefined}
                onClick={() => {
                  closeContextMenu()
                  if (lockedBy) { promptCheckoutLocked(); return }
                  for (const g of guidsToRemove) removeSource(g)
                }}
              >
                {guidsToRemove.length > 1
                  ? t('documents.removeCount', { count: guidsToRemove.length })
                  : sources.find((s) => s.guid === guidsToRemove[0])?.sourceType === 'note' ? t('documents.deleteNote') : t('documents.removeDocument')}
              </div>
            )
          })()}
        </div>
      )}

      {/* Context menu for a survey respondent / question leaf */}
      {contextMenu && contextMenu.surveyChild && (
        <div
          ref={menuPos.ref}
          className="context-menu"
          style={{ left: menuPos.x, top: menuPos.y }}
          onClick={(e) => e.stopPropagation()}
        >
          <div
            className="context-menu-item"
            onClick={() => {
              const sc = contextMenu.surveyChild!
              setShowTagDialog({ kind: sc.kind, sourceGuid: sc.sourceGuid, id: sc.id, label: sc.label })
              closeContextMenu()
            }}
          >
            {t('tags.editTagsEllipsis')}
          </div>
        </div>
      )}

      {/* Context menu for folders */}
      {contextMenu && contextMenu.folderGuid && (() => {
        const menuFolder = folders.find((f) => f.guid === contextMenu.folderGuid)
        const menuNotebook = isNotebook(menuFolder)
        return (
        <div
          ref={menuPos.ref}
          className="context-menu"
          style={{ left: menuPos.x, top: menuPos.y }}
          onClick={(e) => e.stopPropagation()}
        >
          {menuNotebook && (
            <div
              className="context-menu-item"
              title={lockedBy ? checkoutLockedTitle(lockedBy) : undefined}
              onClick={() => {
                closeContextMenu()
                handleNewNote(contextMenu.folderGuid!)
              }}
            >
              {t('documents.newNoteMenu')}
            </div>
          )}
          <div
            className="context-menu-item"
            title={lockedBy ? checkoutLockedTitle(lockedBy) : undefined}
            onClick={() => {
              closeContextMenu()
              if (lockedBy) { promptCheckoutLocked(); return }
              const f = folders.find((f) => f.guid === contextMenu.folderGuid)
              if (f) {
                setEditingFolder(f.guid)
                setEditFolderName(f.name)
              }
            }}
          >
            {t('common.rename')}
          </div>
          {!menuNotebook && (
            <>
              <div
                className="context-menu-item"
                title={lockedBy ? checkoutLockedTitle(lockedBy) : undefined}
                onClick={() => {
                  closeContextMenu()
                  if (lockedBy) { promptCheckoutLocked(); return }
                  setIsNewFolder(true)
                  setNewFolderKind('folder')
                  setNewFolderParentGuid(contextMenu.folderGuid!)
                  setEditingFolder('__new__')
                  setEditFolderName(t('documents.defaultFolderName'))
                }}
              >
                {t('documents.newSubfolder')}
              </div>
              <div
                className="context-menu-item"
                title={lockedBy ? checkoutLockedTitle(lockedBy) : undefined}
                onClick={() => {
                  closeContextMenu()
                  if (lockedBy) { promptCheckoutLocked(); return }
                  setIsNewFolder(true)
                  setNewFolderKind('notebook')
                  setNewFolderParentGuid(contextMenu.folderGuid!)
                  setEditingFolder('__new__')
                  setEditFolderName(t('documents.defaultNotebookName'))
                }}
              >
                {t('documents.newNotebook')}
              </div>
            </>
          )}
          {!menuNotebook && (folders.some((f) => f.parentGuid === contextMenu.folderGuid) || sources.some((s) => sourceFolder[s.guid] === contextMenu.folderGuid)) && (
            <Submenu label={t('paneSort.sortChildren')}>
              <SortMenuItems
                sorts={NAME_SORTS}
                onSort={(s) => {
                  closeContextMenu()
                  handleSort(s, contextMenu.folderGuid!)
                }}
              />
            </Submenu>
          )}
          {menuFolder?.parentGuid && (
            <div
              className="context-menu-item"
              title={lockedBy ? checkoutLockedTitle(lockedBy) : undefined}
              onClick={() => {
                closeContextMenu()
                if (lockedBy) { promptCheckoutLocked(); return }
                moveFolderToFolder(contextMenu.folderGuid!, null)
              }}
            >
              {t('documents.moveToRoot')}
            </div>
          )}
          <div className="context-menu-separator" />
          <div
            className="context-menu-item"
            style={{ color: 'var(--menu-fg-danger)' }}
            title={lockedBy ? checkoutLockedTitle(lockedBy) : undefined}
            onClick={async () => {
              closeContextMenu()
              if (lockedBy) { promptCheckoutLocked(); return }
              const folderGuid = contextMenu.folderGuid!
              if (menuNotebook) {
                const count = sources.filter((s) => sourceFolder[s.guid] === folderGuid).length
                if (count > 0 && !(await window.api.askConfirm(t('documents.deleteNotebookConfirm', { name: menuFolder!.name, count }), t('common.delete')))) return
              }
              removeFolder(folderGuid)
            }}
          >
            {menuNotebook ? t('documents.deleteNotebook') : t('documents.deleteFolder')}
          </div>
        </div>
        )
      })()}

      {/* New / Rename folder dialog */}
      {editingFolder && (
        <div className="modal-overlay">
          <div className="modal" onClick={(e) => e.stopPropagation()}>
            <h2>{isNewFolder
              ? (newFolderKind === 'notebook' ? t('documents.newNotebook') : t('documents.newFolder'))
              : (isNotebook(folders.find((f) => f.guid === editingFolder)) ? t('documents.renameNotebook') : t('documents.renameFolder'))}</h2>
            <div style={{ marginBottom: 12 }}>
              <input
                type="text"
                value={editFolderName}
                onChange={(e) => setEditFolderName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && editFolderName.trim()) {
                    if (isNewFolder) {
                      addFolder(editFolderName.trim(), newFolderParentGuid, newFolderKind === 'notebook' ? 'notebook' : undefined)
                    } else {
                      renameFolder(editingFolder, editFolderName.trim())
                    }
                    setEditingFolder(null)
                    setIsNewFolder(false)
                  } else if (e.key === 'Escape') {
                    setEditingFolder(null)
                    setIsNewFolder(false)
                  }
                }}
                onFocus={(e) => e.target.select()}
                autoFocus
                style={{ width: '100%' }}
              />
            </div>
            <div className="modal-actions">
              <button className="secondary" onClick={() => { setEditingFolder(null); setIsNewFolder(false) }}>
                {t('common.cancel')}
              </button>
              <button
                onClick={() => {
                  if (editFolderName.trim()) {
                    if (isNewFolder) {
                      addFolder(editFolderName.trim(), newFolderParentGuid, newFolderKind === 'notebook' ? 'notebook' : undefined)
                    } else {
                      renameFolder(editingFolder, editFolderName.trim())
                    }
                    setEditingFolder(null)
                    setIsNewFolder(false)
                  }
                }}
              >
                {isNewFolder ? t('common.okay') : t('common.rename')}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Apply Tags dialog — targets a document/survey or a survey
          respondent/question, binding the matching tag-store actions. */}
      {editLocationSource && (
        <EditLocationDialog
          documentName={editLocationSource.name}
          location={editLocationSource.location}
          onSave={(loc) => setSourceLocation(editLocationSource.guid, loc)}
          onClose={closeEditLocation}
        />
      )}

      {showTagDialog && (
        <ApplyDocumentTagsDialog
          title={t('tags.editTags')}
          tags={tags}
          categories={categories}
          isAssigned={(tag) => tagAppliesTo(tag, showTagDialog)}
          onAssign={(tagGuid) => {
            if (showTagDialog.kind === 'respondent') assignTagToSurveyRespondent(tagGuid, showTagDialog.sourceGuid, showTagDialog.id)
            else if (showTagDialog.kind === 'question') assignTagToSurveyQuestion(tagGuid, showTagDialog.sourceGuid, showTagDialog.id)
            else assignTagToDocument(tagGuid, showTagDialog.sourceGuid)
          }}
          onRemove={(tagGuid) => {
            if (showTagDialog.kind === 'respondent') removeTagFromSurveyRespondent(tagGuid, showTagDialog.sourceGuid, showTagDialog.id)
            else if (showTagDialog.kind === 'question') removeTagFromSurveyQuestion(tagGuid, showTagDialog.sourceGuid, showTagDialog.id)
            else removeTagFromDocument(tagGuid, showTagDialog.sourceGuid)
          }}
          createTag={createTag}
          onOpenManage={() => setShowManageLocal(true)}
          onClose={() => setShowTagDialog(null)}
        />
      )}

      {/* Manage Document Tags dialog */}
      {(showManageDocTags || showManageLocal) && (
        <ManageDocumentTagsDialog
          categories={categories}
          tags={tags}
          createCategory={createCategory}
          deleteCategory={deleteCategory}
          renameCategory={renameCategory}
          createTag={createTag}
          deleteTag={deleteTag}
          renameTag={renameTag}
          updateCategoryListOptions={updateCategoryListOptions}
          onClose={() => {
            setShowManageLocal(false)
            onCloseManageDocTags?.()
          }}
        />
      )}

    </div>
  )
}
