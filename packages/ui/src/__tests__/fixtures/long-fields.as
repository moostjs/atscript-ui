/// 64-bit integers (`long`, exact integer text) and decimals beside them — drives the
/// exact form / table / filter paths (since 0.1.205).
@db.table 'ledger_entries'
export interface LedgerEntry {
    @meta.id
    id: long

    @meta.default '9007199254740993'
    seq: long

    amount?: long

    @meta.default '12.50'
    rate?: decimal

    @db.unit 'pcs'
    count?: long

    title: string
}
