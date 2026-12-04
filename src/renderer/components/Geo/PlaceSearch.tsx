/**
 * Search box for places: type an address or a place (a country, region,
 * city…), press Enter or the Search button (a magnifier in a narrow box)
 * — the same in both places — and choose from what OpenStreetMap finds. Searches only on Enter: Nominatim's usage policy rules out
 * searching as you type.
 */
import { useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { GeoLocation } from '../../models/types'
import { isOfflineError, searchPlaces } from '../../utils/geocode'
import { Icon, faLocationDot, faDrawPolygon, faMagnifyingGlass } from '../Icon'

export function PlaceSearch({
  onChoose,
  compact,
  autoFocus,
  initialQuery = ''
}: {
  onChoose: (loc: GeoLocation) => void
  /** Narrow: for a Document Selector box. Results open over what's below. */
  compact?: boolean
  autoFocus?: boolean
  initialQuery?: string
}) {
  const { t } = useTranslation()
  const [query, setQuery] = useState(initialQuery)
  const [results, setResults] = useState<GeoLocation[] | null>(null)
  const [state, setState] = useState<'idle' | 'busy' | 'offline' | 'failed'>('idle')
  const seq = useRef(0)

  const search = async (): Promise<void> => {
    const q = query.trim()
    if (!q) return
    const mine = ++seq.current
    setState('busy')
    try {
      const found = await searchPlaces(q)
      if (mine !== seq.current) return
      setResults(found)
      setState('idle')
    } catch (e) {
      if (mine !== seq.current) return
      setResults(null)
      setState(isOfflineError(e) ? 'offline' : 'failed')
    }
  }

  const choose = (loc: GeoLocation): void => {
    setResults(null)
    onChoose(loc)
  }

  const fs = compact ? 11 : undefined
  const list = results && (
    <div
      role="listbox"
      aria-label={t('geo.results')}
      style={{
        ...(compact
          ? { position: 'absolute', left: 0, right: 0, top: '100%', zIndex: 20, boxShadow: '0 4px 12px rgba(0,0,0,0.2)', background: 'var(--bg-primary)' }
          : {}),
        maxHeight: compact ? 180 : 160, overflowY: 'auto', border: '1px solid var(--border-color)', borderRadius: 4, marginTop: 4
      }}
    >
      {results.length === 0 && <div style={{ padding: '6px 8px', fontSize: fs ?? 12, color: 'var(--text-muted)' }}>{t('geo.noResults')}</div>}
      {results.map((r, i) => (
        <div
          key={i}
          role="option"
          aria-selected={false}
          tabIndex={0}
          className="geo-result"
          onClick={() => choose(r)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); choose(r) }
            if (e.key === 'ArrowDown') { e.preventDefault(); (e.currentTarget.nextElementSibling as HTMLElement | null)?.focus() }
            if (e.key === 'ArrowUp') { e.preventDefault(); (e.currentTarget.previousElementSibling as HTMLElement | null)?.focus() }
            if (e.key === 'Escape') { e.stopPropagation(); setResults(null) }
          }}
          title={r.name}
          style={{ display: 'flex', gap: 6, alignItems: 'baseline', padding: compact ? '3px 6px' : '5px 8px', cursor: 'pointer', fontSize: fs }}
        >
          <Icon icon={r.kind === 'region' ? faDrawPolygon : faLocationDot} style={{ fontSize: compact ? 9 : 11, color: 'var(--text-muted)', flexShrink: 0 }} />
          <span style={{ flex: 1, minWidth: 0, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: compact ? 'nowrap' : 'normal' }}>{r.name}</span>
          {!compact && <span style={{ fontSize: 10, color: 'var(--text-muted)', flexShrink: 0 }}>{t(r.kind === 'region' ? 'geo.region' : 'geo.point')}</span>}
        </div>
      ))}
    </div>
  )

  return (
    <div style={{ position: 'relative' }} onMouseDown={(e) => compact && e.stopPropagation()}>
      <div style={{ display: 'flex', gap: 4 }}>
        <input
          type="search"
          value={query}
          autoFocus={autoFocus}
          placeholder={t('geo.searchPlaceholder')}
          aria-label={t('geo.searchPlaceholder')}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); e.stopPropagation(); void search() }
            if (e.key === 'ArrowDown' && results?.length) { e.preventDefault(); (e.currentTarget.closest('div')?.parentElement?.querySelector('.geo-result') as HTMLElement | null)?.focus() }
            if (e.key === 'Escape' && results) { e.stopPropagation(); setResults(null) }
          }}
          style={{ flex: 1, minWidth: 0, fontSize: fs, padding: compact ? '1px 4px' : undefined }}
        />
        {compact ? (
          <button
            className="secondary"
            onClick={() => void search()}
            disabled={state === 'busy' || !query.trim()}
            title={t('geo.search')}
            aria-label={t('geo.search')}
            style={{ padding: '0 5px', fontSize: 9, lineHeight: 1, minWidth: 0 }}
          >
            <Icon icon={faMagnifyingGlass} />
          </button>
        ) : (
          <button className="secondary" onClick={() => void search()} disabled={state === 'busy' || !query.trim()}>
            {t('geo.search')}
          </button>
        )}
      </div>
      {state !== 'idle' && (
        <div
          role={state === 'busy' ? 'status' : 'alert'}
          style={{
            fontSize: fs ?? 11, color: 'var(--text-muted)', marginTop: 3,
            // In a box, over what's below (as the results are), so the box
            // keeps its height.
            ...(compact
              ? { position: 'absolute', left: 0, right: 0, top: '100%', zIndex: 20, padding: '3px 6px', border: '1px solid var(--border-color)', borderRadius: 4, background: 'var(--bg-primary)', boxShadow: '0 4px 12px rgba(0,0,0,0.2)' }
              : {})
          }}
        >
          {t(state === 'busy' ? 'geo.searching' : state === 'offline' ? 'geo.offlineSearch' : 'geo.searchFailed')}
        </div>
      )}
      {list}
    </div>
  )
}
