import type {
  users,
  tasks,
  taskTags,
  pages,
  rssSources,
  articles,
  summary,
  notes,
  noteFolders
} from '~~/server/db/schema'

export type User = typeof users.$inferSelect
export type NewUser = typeof users.$inferInsert

export type Page = typeof pages.$inferSelect
export type PageWithChildren = Page & { children: Page[] }
export type NewPage = typeof pages.$inferInsert

export type Task = typeof tasks.$inferSelect
export type TaskTag = typeof taskTags.$inferSelect
export type NewTaskTag = typeof taskTags.$inferInsert
export type TaskWithPage = Task & { tag?: TaskTag | null }
export type NewTask = Omit<typeof tasks.$inferInsert, 'userId'>

export type RssSource = typeof rssSources.$inferSelect
export type NewRssSource = typeof rssSources.$inferInsert

export type Articles = typeof articles.$inferSelect
export type ArticlesWithSource = typeof articles.$inferSelect & { source: RssSource }

export type Summary = typeof summary.$inferSelect
export type NewSummary = typeof summary.$inferInsert & {
  title?: string
  content?: string
  articleId?: number
  url?: string
}
export type SummaryWithLinks = Summary & { links: string[] }

export type NoteFormat = 'rich' | 'html'

export type Note = typeof notes.$inferSelect
export type NewNote = typeof notes.$inferInsert

export type NoteFolder = typeof noteFolders.$inferSelect

/** A folder as returned by GET /api/notes/folders. */
export type NoteFolderWithPath = Pick<NoteFolder, 'id' | 'name' | 'parentId'> & {
  path: string
  notesCount: number
}

/** A note as returned by the list endpoint: without its content. */
export type NoteListItem = Pick<Note, 'id' | 'title' | 'format' | 'folderId' | 'createdAt'>

/** Public view of a personal access token: the hash never leaves the server. */
export type ApiToken = {
  id: number
  name: string
  tokenPrefix: string
  lastUsedAt: string | null
  createdAt: string
}

/** Returned once, when the token is created. */
export type CreatedApiToken = ApiToken & { token: string }

export enum AppFetchKeysEnum {
  PAGES = 'pages',
  TASKS = 'tasks'
}

export interface RssFieldMapping {
  title?: string
  link?: string
  published?: string
}

export type TaskFilters = {
  createdAt?: string | Date
  createdBefore?: string | Date
  deadline?: string | Date
  deadlineFilter?: 'no-deadline' | 'overdue' | 'today' | 'this-week' | 'this-month'
  descending?: boolean
  page?: number
  perPage?: number
  search?: string
  sortBy?: TaskSortByEnum
  status?: 'all' | 'todo' | 'pending' | 'done'
}

export enum TaskSortByEnum {
  DEADLINE = 'deadline',
  STATUS = 'status',
  CREATED_AT = 'created_at'
}

export type TaskListResponse = {
  data: TaskWithPage[]
  total: number
}

export type Pagination = {
  page: number
  perPage: number
}

export type PaginatedResponse<T> = {
  data: T[]
  total: number
}

export interface CountArticleBySourceType {
  id: number
  label: string
  count: number
}
