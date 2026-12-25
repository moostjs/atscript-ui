import { AsWfStateRecord } from '../../store/as-wf-state'

export type ShadowAlias = string.email

/// Every kind of field `@wf.store.fromContext` can copy into.
@db.table 'wf_states_shadow_types_test'
export interface ShadowTypesRecord extends AsWfStateRecord {
    @meta.id
    @db.default.uuid
    id: string

    @wf.store.fromContext 'text'
    text?: string

    @wf.store.fromContext 'alias'
    alias?: ShadowAlias

    @wf.store.fromContext 'field'
    field?: ShadowTypesRecord.text

    @wf.store.fromContext 'amount'
    amount?: number.int

    @wf.store.fromContext 'at'
    at?: number.timestamp

    @wf.store.fromContext 'flag'
    flag?: boolean

    @wf.store.fromContext 'literal'
    literal?: 'a'
}
