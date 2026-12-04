import type { ReactElement } from 'react'
import { useTranslation } from 'react-i18next'
import type { NotKeptKind } from '../models/types'
import { AlertDialog } from './AlertDialog'

/** In the order they're listed. */
const KINDS: NotKeptKind[] = [
  'documentCodings',
  'memoCodings',
  'memoAttachments',
  'descriptions',
  'attachedTexts',
  'links',
  'caseLinks',
  'setMemos',
  'extraTranscripts'
]

/** As many names as the file gives per kind (magnolia-core's
 *  NOT_KEPT_NAMES): a full list may have more. */
const MAX_NAMES = 8

/** The kinds a file holds that Magnolia can't keep (none: nothing to say). */
export function notKeptKinds(counts: Partial<Record<NotKeptKind, number>> | null): NotKeptKind[] {
  return KINDS.filter((k) => (counts?.[k] ?? 0) > 0)
}

/**
 * Shown after opening a project (usually from another program) that holds
 * things Magnolia can't keep — what magnolia-core's `not_kept` counted.
 * Opening it changes nothing, but the first save over the original file
 * leaves them out, so it offers Save As before any work is done. Its pill
 * ("Not all kept") stays until then.
 */
export function NotKeptAlert({
  counts,
  names,
  open,
  onSaveAs,
  onClose
}: {
  counts: Partial<Record<NotKeptKind, number>> | null
  /** What each kind is in or on, by name. */
  names?: Partial<Record<NotKeptKind, string[]>> | null
  open: boolean
  onSaveAs: () => Promise<unknown>
  onClose: () => void
}): ReactElement | null {
  const { t } = useTranslation()
  const kinds = notKeptKinds(counts)
  if (!open || kinds.length === 0) return null
  return (
    <AlertDialog
      title={t('notKept.title')}
      onClose={onClose}
      actions={
        <>
          <button className="secondary" onClick={() => { onClose(); void onSaveAs() }}>{t('saveFailed.saveAs')}</button>
          <button className="secondary" onClick={onClose}>{t('common.ok')}</button>
        </>
      }
    >
      <p style={{ margin: '0 0 6px' }}>{t('notKept.intro')}</p>
      <ul style={{ margin: '0 0 8px', paddingInlineStart: 20 }}>
        {kinds.map((k) => (
          <li key={k}>
            {t(`notKept.${k}`, { count: counts![k] })}
            {(names?.[k]?.length ?? 0) > 0 && (
              // Names from the file, not words: no translation.
              <div style={{ fontSize: '0.9em', color: 'var(--text-muted)', overflowWrap: 'anywhere' }}>
                {names![k]!.join(' · ')}{names![k]!.length >= MAX_NAMES ? ' …' : ''}
              </div>
            )}
          </li>
        ))}
      </ul>
      <p style={{ margin: 0 }}>{t('notKept.advice')}</p>
    </AlertDialog>
  )
}
