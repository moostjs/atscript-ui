// A record whose unique key has several fields.
@db.table 'uk_tasks'
export interface UkTask {
    @meta.id
    id: number.int

    @meta.label 'Title'
    @db.index.unique 'title_in_project'
    title: string

    @meta.label 'Project'
    @db.index.unique 'title_in_project'
    projectId: string

    @db.index.unique 'title_in_project'
    dueYear?: number.int

    @meta.label 'Email'
    @db.index.unique
    email?: string

    @db.json
    steps?: {
        @meta.label 'Step'
        name: string

        @meta.label 'Position'
        position: number.int
    }[]
}
