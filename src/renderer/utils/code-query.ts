import { useDocumentStore } from '../stores/document-store'
import { useQueryStore } from '../stores/query-store'

/** The document being viewed, or every document. */
export type CodeQueryScope = 'active' | 'all'

/** Show a code's coded segments in Query Results, with its subcodes' too if
 *  asked for. Does nothing for the active document if there isn't one. */
export function queryCode(codeGuid: string, scope: CodeQueryScope, includeSubcodes: boolean): void {
  const viewed = useDocumentStore.getState().viewedDocumentGuid
  if (scope === 'active' && !viewed) return
  useQueryStore.getState().setComplexQuery({
    documentFilter: scope === 'active' && viewed ? { sourceGuids: [viewed] } : {},
    codeCondition: { type: 'code', codeGuid, ...(includeSubcodes ? { includeSubcodes: true } : {}) }
  })
}
