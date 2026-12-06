/** A document's icon, as the Documents pane shows it, so other places
 *  (the Relationship Map's document nodes) match it. */
import { faFile, faHeadphones, faVideo, faImage, faStickyNote, SURVEY_ICON } from '../components/Icon'
import type { IconComponent } from '../components/Icon'
import { sourceTypeFromFilename } from './format-registry'

/** A source's type: its own, or the one its file name gives. */
export function resolvedSourceType(source: { name: string; sourceType?: string }): string {
  return (source.sourceType as string) || sourceTypeFromFilename(source.name)
}

export function iconForSource(source: { name: string; sourceType?: string }): IconComponent {
  const st = resolvedSourceType(source)
  if (st === 'audio') return faHeadphones
  if (st === 'video') return faVideo
  if (st === 'image') return faImage
  if (st === 'note') return faStickyNote
  if (st === 'survey') return SURVEY_ICON
  return faFile
}
