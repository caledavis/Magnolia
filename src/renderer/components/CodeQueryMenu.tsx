import { useTranslation } from 'react-i18next'
import { Submenu } from './Submenu'
import type { CodeQueryScope } from '../utils/code-query'

interface Props {
  hasSubcodes: boolean
  onQuery: (scope: CodeQueryScope, includeSubcodes: boolean) => void
}

/** Query, in a code's right-click menu: this code, or this code and its
 *  subcodes, each in the active document or in all of them. They're groups
 *  under headings in the one submenu; a code without subcodes needs neither. */
export function CodeQueryMenu({ hasSubcodes, onQuery }: Props) {
  const { t } = useTranslation()
  const scopes = (includeSubcodes: boolean) => (
    <>
      <div className="context-menu-item" role="menuitem" tabIndex={-1} onClick={() => onQuery('active', includeSubcodes)}>{t('codes.showInActive')}</div>
      <div className="context-menu-item" role="menuitem" tabIndex={-1} onClick={() => onQuery('all', includeSubcodes)}>{t('codes.showInAll')}</div>
    </>
  )
  const group = (heading: string, includeSubcodes: boolean) => (
    <div role="group" aria-label={heading}>
      <div aria-hidden="true" style={{ padding: '4px 14px', fontSize: 11, color: 'var(--text-muted)', fontWeight: 600, userSelect: 'none' }}>{heading}</div>
      {scopes(includeSubcodes)}
    </div>
  )
  return (
    <Submenu label={t('codes.query')}>
      {hasSubcodes ? (
        <>
          {group(t('codes.queryThis'), false)}
          <div className="context-menu-separator" role="separator" />
          {group(t('codes.queryWithSubcodes'), true)}
        </>
      ) : scopes(false)}
    </Submenu>
  )
}
