/**
 * Edit Location: give a document (or note) a place, by searching for an
 * address or a region, or by clicking the map. One location per document:
 * a point or a region. Save keeps it; Remove Location takes it off.
 */
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { GeoLocation } from '../../models/types'
import { placeAt } from '../../utils/geocode'
import { pointLocation } from '../../utils/geo'
import { GeoMap } from './GeoMap'
import { PlaceSearch } from './PlaceSearch'
import { Icon, faLocationDot, faDrawPolygon } from '../Icon'

export function EditLocationDialog({
  documentName,
  location,
  onSave,
  onClose
}: {
  documentName: string
  location: GeoLocation | undefined
  /** The new location, or null to remove it. */
  onSave: (location: GeoLocation | null) => void
  onClose: () => void
}) {
  const { t } = useTranslation()
  const [draft, setDraft] = useState<GeoLocation | null>(location ?? null)
  const [naming, setNaming] = useState(false)
  const seq = useRef(0)

  const pick = (lat: number, lon: number): void => {
    // The point at once, unnamed; its name when Nominatim answers.
    const mine = ++seq.current
    setDraft(pointLocation(lat, lon))
    setNaming(true)
    void placeAt(lat, lon).then((named) => {
      if (mine !== seq.current) return
      setDraft(named)
      setNaming(false)
    })
  }

  const choose = (loc: GeoLocation): void => {
    seq.current++
    setNaming(false)
    setDraft(loc)
  }

  const changed = JSON.stringify(draft) !== JSON.stringify(location ?? null)

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal"
        role="dialog"
        aria-label={t('geo.editLocation')}
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => { if (e.key === 'Escape') onClose() }}
        style={{ width: 620, maxWidth: '92vw' }}
      >
        <h2 style={{ marginBottom: 2 }}>{t('geo.editLocation')}</h2>
        <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 10, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{documentName}</div>

        <PlaceSearch onChoose={choose} autoFocus />

        <div style={{ marginTop: 8 }}>
          <GeoMap location={draft} onPick={pick} height={320} label={t('geo.mapLabel')} />
          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>{t('geo.clickHint')}</div>
        </div>

        <div
          aria-live="polite"
          style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 10, padding: '6px 8px', borderRadius: 4, background: 'var(--bg-secondary)', minHeight: 30 }}
        >
          {draft ? (
            <>
              <Icon icon={draft.kind === 'region' ? faDrawPolygon : faLocationDot} style={{ fontSize: 12, color: 'var(--accent)', flexShrink: 0 }} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={draft.name}>
                  {naming ? t('geo.lookingUp') : draft.name}
                </div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                  {t(draft.kind === 'region' ? 'geo.region' : 'geo.point')} · {draft.lat.toFixed(5)}, {draft.lon.toFixed(5)}
                </div>
              </div>
              <button className="secondary" onClick={() => { seq.current++; setNaming(false); setDraft(null) }}>
                {t('geo.removeLocation')}
              </button>
            </>
          ) : (
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{t('geo.noLocation')}</span>
          )}
        </div>

        <div className="modal-actions">
          <button className="secondary" onClick={onClose}>{t('common.cancel')}</button>
          <button onClick={() => { onSave(draft); onClose() }} disabled={!changed || naming}>{t('common.save')}</button>
        </div>
      </div>
    </div>
  )
}
