/**
 * CodeLabel — the small, coloured, monospaced code name that sits next
 * to a bracket in every margin column. Shared by CodedTextView (text and
 * audio/video transcripts) and RichMarginColumn (PDF / image). Colocating the styling means changes
 * to font, size, weight, line-height, ellipsis, or the
 * `data-margin-label` hook apply everywhere at once.
 */
import type { MouseEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { LABEL_H } from './bracketLayout'
import { Icon, faSparkles } from '../Icon'

interface Props {
  left: number
  top: number
  /** Bracket colour — drives the label text colour. */
  color: string
  /** Max width before the text is ellipsed. Callers pass their margin's
   *  label allotment (usually MARGIN_LABEL_W / LABEL_W). */
  maxWidth: number
  /** The label text itself. */
  text: string
  /** Tooltip shown on hover. Defaults to the label text when omitted. */
  title?: string
  /** When the user has locked the highlight for this code, render with
   *  an underline to signal the toggled state. Callers that don't
   *  support locking simply omit the prop. */
  locked?: boolean
  /** Made by an AI coder (approved in the AI Assistance Viewer): the
   *  sparkle follows the name, and stays when a long name is cut short. */
  ai?: boolean
  onMouseEnter?: (e: MouseEvent<HTMLDivElement>) => void
  onMouseLeave?: (e: MouseEvent<HTMLDivElement>) => void
  onClick?: (e: MouseEvent<HTMLDivElement>) => void
  onDoubleClick?: (e: MouseEvent<HTMLDivElement>) => void
  onContextMenu?: (e: MouseEvent<HTMLDivElement>) => void
}

export function CodeLabel({
  left,
  top,
  color,
  maxWidth,
  text,
  title,
  locked,
  ai,
  onMouseEnter,
  onMouseLeave,
  onClick,
  onDoubleClick,
  onContextMenu
}: Props) {
  const { t } = useTranslation()
  const tip = title ?? text
  return (
    <div
      data-margin-label="1"
      style={{
        position: 'absolute',
        // From the margin's start edge (its right in a right-to-left
        // interface; see CodedTextView's margin overlay).
        insetInlineStart: left,
        top,
        maxWidth,
        fontFamily: 'var(--font-mono)',
        fontSize: 10,
        lineHeight: `${LABEL_H}px`,
        fontWeight: 600,
        color,
        whiteSpace: 'nowrap',
        overflow: 'hidden',
        textOverflow: 'ellipsis',
        cursor: 'pointer',
        pointerEvents: 'auto',
        textDecoration: locked ? 'underline' : undefined,
        ...(ai ? { display: 'flex', alignItems: 'center', gap: 2 } : {})
      }}
      title={ai ? `${tip}\n${t('ai.codedWithAi')}` : tip}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onClick={onClick}
      onDoubleClick={onDoubleClick}
      onContextMenu={onContextMenu}
    >
      {ai ? (
        <>
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', minWidth: 0 }}>{text}</span>
          <Icon icon={faSparkles} size="9px" style={{ flexShrink: 0 }} />
        </>
      ) : text}
    </div>
  )
}
