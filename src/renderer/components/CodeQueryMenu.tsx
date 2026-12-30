import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Submenu } from './Submenu'
import type { CodeQueryScope } from '../utils/code-query'

interface Props {
  hasSubcodes: boolean
  onQuery: (scope: CodeQueryScope, includeSubcodes: boolean) => void
}

/** Query, in a code's right-click menu: in the active document or in all of
 *  them, with a tick box to include the code's subcodes, if it has any.
 *  Ticking it leaves the menu open. It isn't remembered: it starts unticked
 *  each time the menu is opened. */
export function CodeQueryMenu({ hasSubcodes, onQuery }: Props) {
  const { t } = useTranslation()
  const [ticked, setTicked] = useState(false)
  const includeSubcodes = hasSubcodes && ticked
  return (
    <Submenu label={t('codes.query')}>
      {hasSubcodes && (
        <>
          <div
            className="context-menu-item"
            role="menuitemcheckbox"
            tabIndex={-1}
            aria-checked={ticked}
            onClick={() => setTicked(!ticked)}
          >
            {/* Only shows the state: the item itself is what's clicked. */}
            <input type="checkbox" checked={ticked} readOnly tabIndex={-1} aria-hidden="true" style={{ margin: 0, flexShrink: 0, pointerEvents: 'none' }} />
            {t('codes.includeSubcodes')}
          </div>
          <div className="context-menu-separator" role="separator" />
        </>
      )}
      <div className="context-menu-item" role="menuitem" tabIndex={-1} onClick={() => onQuery('active', includeSubcodes)}>{t('codes.showInActive')}</div>
      <div className="context-menu-item" role="menuitem" tabIndex={-1} onClick={() => onQuery('all', includeSubcodes)}>{t('codes.showInAll')}</div>
    </Submenu>
  )
}
