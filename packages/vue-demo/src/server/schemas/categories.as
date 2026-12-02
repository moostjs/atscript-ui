@db.table 'categories'
export interface CategoriesTable {
    @meta.id
    @db.default.increment
    id: number

    // The label of a category wherever its id shows (products, the parent column)
    @meta.label 'Name'
    @ui.dict.label
    @db.index.fulltext 'categories_search'
    @ui.form.grid.colSpan 'half'
    name: string

    @meta.label 'Slug'
    @db.index.unique 'categories_slug_idx'
    @ui.form.grid.colSpan 'half'
    slug: string

    @meta.label 'Parent'
    @db.rel.FK
    parentId?: CategoriesTable.id

    @meta.label 'Created'
    @db.default.now
    createdAt: number.timestamp
}
