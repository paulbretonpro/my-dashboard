import { count, eq, isNotNull, and } from 'drizzle-orm'
import { db } from '~~/server/db'
import { notes } from '~~/server/db/schema'

/** Every folder of the user, flat, with its full path and number of notes. */
export default defineEventHandler(async (event) => {
  const user = await requireUserAuth(event)

  const folders = await getUserFolders(user.sub)
  const paths = buildFolderPaths(folders)

  const counts = await db
    .select({ folderId: notes.folderId, total: count() })
    .from(notes)
    .where(and(eq(notes.userId, user.sub), isNotNull(notes.folderId)))
    .groupBy(notes.folderId)
  const countByFolder = new Map(counts.map(row => [row.folderId, row.total]))

  return folders.map(folder => ({
    ...folder,
    path: paths.get(folder.id) ?? folder.name,
    notesCount: countByFolder.get(folder.id) ?? 0
  }))
})
