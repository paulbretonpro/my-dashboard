import { and, eq, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '~~/server/db'
import { noteFolders } from '~~/server/db/schema'

export const MAX_FOLDER_DEPTH = 10

export const folderNameSchema = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .refine(value => !value.includes('/'), { message: 'A folder name cannot contain "/"' })

type FolderRow = { id: number, name: string, parentId: number | null }

export const getUserFolders = (userId: string): Promise<FolderRow[]> =>
  db
    .select({ id: noteFolders.id, name: noteFolders.name, parentId: noteFolders.parentId })
    .from(noteFolders)
    .where(eq(noteFolders.userId, userId))
    .orderBy(noteFolders.name)

/** Maps each folder id to its full path, e.g. "Projets/my-dashboard". */
export const buildFolderPaths = (folders: FolderRow[]) => {
  const byId = new Map(folders.map(folder => [folder.id, folder]))
  const paths = new Map<number, string>()

  const pathOf = (id: number, depth = 0): string => {
    const cached = paths.get(id)
    if (cached !== undefined) return cached
    const folder = byId.get(id)
    if (!folder) return ''
    const parentPath = folder.parentId && depth < MAX_FOLDER_DEPTH * 2 ? pathOf(folder.parentId, depth + 1) : ''
    const path = parentPath ? `${parentPath}/${folder.name}` : folder.name
    paths.set(id, path)
    return path
  }

  folders.forEach(folder => pathOf(folder.id))
  return paths
}

/** Splits "a/b/c" into validated names. "", "/" and undefined mean the root. */
export const splitFolderPath = (path: string | undefined) => {
  const names = (path ?? '')
    .split('/')
    .map(name => name.trim())
    .filter(Boolean)

  if (names.length > MAX_FOLDER_DEPTH) {
    throw createError({ statusCode: 400, statusMessage: `Folders are limited to ${MAX_FOLDER_DEPTH} levels` })
  }
  return names.map(name => folderNameSchema.parse(name))
}

const findChild = async (userId: string, parentId: number | null, name: string) => {
  const [row] = await db
    .select({ id: noteFolders.id })
    .from(noteFolders)
    .where(
      and(
        eq(noteFolders.userId, userId),
        eq(noteFolders.name, name),
        parentId === null ? isNull(noteFolders.parentId) : eq(noteFolders.parentId, parentId)
      )
    )
  return row?.id
}

/**
 * Resolves a folder path to its id (null for the root).
 * With `create`, missing folders are created along the way (like `mkdir -p`),
 * otherwise an unknown path returns undefined.
 */
export const resolveFolderPath = async (
  userId: string,
  path: string | undefined,
  { create = false } = {}
): Promise<number | null | undefined> => {
  let parentId: number | null = null

  for (const name of splitFolderPath(path)) {
    let id = await findChild(userId, parentId, name)

    if (id === undefined) {
      if (!create) return undefined
      // A concurrent request may create the same folder: the unique key makes this a no-op
      await db.insert(noteFolders).values({ name, parentId, userId }).onConflictDoNothing()
      id = await findChild(userId, parentId, name)
      if (id === undefined) throw createError({ statusCode: 500, statusMessage: 'Could not create folder' })
    }

    parentId = id
  }

  return parentId
}

/** Throws a 400 when the folder does not exist or belongs to another user. */
export const assertFolderOwnership = async (folderId: number | null | undefined, userId: string) => {
  if (folderId === null || folderId === undefined) return

  const folder = await db.query.noteFolders.findFirst({
    where: and(eq(noteFolders.id, folderId), eq(noteFolders.userId, userId)),
    columns: { id: true }
  })

  if (!folder) {
    throw createError({ statusCode: 400, statusMessage: 'Invalid folderId value' })
  }
}

/** True when moving `folderId` under `newParentId` would put it inside itself. */
export const isFolderInside = (folders: FolderRow[], folderId: number, newParentId: number | null) => {
  const byId = new Map(folders.map(folder => [folder.id, folder]))
  let current = newParentId
  let guard = 0

  while (current !== null && guard++ < 1000) {
    if (current === folderId) return true
    current = byId.get(current)?.parentId ?? null
  }
  return false
}

/** Depth of a folder (1 for a root folder). */
export const folderDepth = (folders: FolderRow[], folderId: number | null) => {
  const byId = new Map(folders.map(folder => [folder.id, folder]))
  let depth = 0
  let current = folderId

  while (current !== null && depth < 1000) {
    depth++
    current = byId.get(current)?.parentId ?? null
  }
  return depth
}

/** Depth of the deepest descendant below a folder (0 when it has no sub-folder). */
export const subtreeHeight = (folders: FolderRow[], folderId: number): number => {
  const children = folders.filter(folder => folder.parentId === folderId)
  return children.length ? 1 + Math.max(...children.map(child => subtreeHeight(folders, child.id))) : 0
}

/** True for a Postgres unique violation (drizzle wraps driver errors in `cause`). */
export const isUniqueViolation = (error: unknown): boolean => {
  if (typeof error !== 'object' || error === null) return false
  if ((error as { code?: string }).code === '23505') return true
  return isUniqueViolation((error as { cause?: unknown }).cause)
}
