import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { and, count, desc, eq, ilike, isNull } from 'drizzle-orm'
import { z } from 'zod'
import { db } from '~~/server/db'
import { notes } from '~~/server/db/schema'

type NotesMcpContext = {
  /** Owner of every note read or written by this server instance. */
  userId: string
  /** Public origin of the app, used to build links to the notes. */
  baseUrl: string
}

const MAX_CONTENT_LENGTH = 500_000
const MAX_HTML_LENGTH = 2_000_000

const textResult = (text: string) => ({ content: [{ type: 'text' as const, text }] })
const errorResult = (text: string) => ({ ...textResult(text), isError: true })

const folderParam = z
  .string()
  .max(1000)
  .optional()
  .describe('Folder path, e.g. "Projets/my-dashboard". Missing folders are created. Omit or "/" for the root.')

const errorMessage = (error: unknown) =>
  (error as { statusMessage?: string })?.statusMessage
  ?? (error instanceof z.ZodError ? error.issues.map(issue => issue.message).join(', ') : 'Invalid folder path')

const escapeLike = (value: string) => value.replace(/[\\%_]/g, match => `\\${match}`)

/**
 * Builds an MCP server bound to one user. Every query filters on `userId`,
 * so a token can only ever reach its owner's notes.
 */
export const createNotesMcpServer = ({ userId, baseUrl }: NotesMcpContext) => {
  const server = new McpServer({ name: 'my-dashboard-notes', version: '1.0.0' })
  const noteUrl = (id: number) => `${baseUrl}/notes/${id}`

  /** Resolves a folder path for this user: { id } (null for the root) or { error }. */
  const resolveFolder = async (
    path: string | undefined,
    create: boolean
  ): Promise<{ id: number | null } | { error: string }> => {
    try {
      const id = await resolveFolderPath(userId, path, { create })
      return id === undefined ? { error: `Folder "${path}" not found` } : { id }
    } catch (error) {
      return { error: errorMessage(error) }
    }
  }

  const folderLabel = async (folderId: number | null) => {
    if (folderId === null) return '/'
    return buildFolderPaths(await getUserFolders(userId)).get(folderId) ?? '/'
  }

  server.registerTool(
    'create_note',
    {
      title: 'Create a note',
      description:
        'Save a markdown document as a new note in My Dashboard (Notes section). '
        + 'The markdown is converted to the rich text format of the notes editor. '
        + 'If no title is given, the first "# heading" of the document is used.',
      inputSchema: {
        content: z.string().min(1).max(MAX_CONTENT_LENGTH).describe('The note body, in markdown'),
        title: z.string().trim().min(1).max(300).optional().describe('Title of the note'),
        folder: folderParam
      }
    },
    async ({ content, title, folder }) => {
      const target = await resolveFolder(folder, true)
      if ('error' in target) return errorResult(target.error)

      const noteTitle = title ?? extractMarkdownTitle(content).title ?? `Note du ${new Date().toLocaleDateString('fr-FR')}`

      const [note] = await db
        .insert(notes)
        .values({ title: noteTitle, content: markdownToNoteHtml(content), folderId: target.id, userId })
        .returning({ id: notes.id, title: notes.title })

      return textResult(
        `Note #${note!.id} "${note!.title}" created in ${await folderLabel(target.id)}: ${noteUrl(note!.id)}`
      )
    }
  )

  server.registerTool(
    'save_html_artifact',
    {
      title: 'Save an HTML artifact',
      description:
        'Save a standalone HTML document (page, report, chart, prototype...) as a note in My Dashboard. '
        + 'It is shown as is in the app, inside a sandboxed frame: scripts run, but with no access to the app. '
        + 'Use create_note instead for markdown. If no title is given, the <title> or first <h1> is used.',
      inputSchema: {
        html: z.string().min(1).max(MAX_HTML_LENGTH).describe('The full HTML document'),
        title: z.string().trim().min(1).max(300).optional().describe('Title of the note'),
        folder: folderParam
      }
    },
    async ({ html, title, folder }) => {
      const target = await resolveFolder(folder, true)
      if ('error' in target) return errorResult(target.error)

      const noteTitle = title ?? extractHtmlTitle(html) ?? `Artefact du ${new Date().toLocaleDateString('fr-FR')}`

      const [note] = await db
        .insert(notes)
        .values({ title: noteTitle, content: html, format: 'html', folderId: target.id, userId })
        .returning({ id: notes.id, title: notes.title })

      return textResult(
        `HTML artifact saved as note #${note!.id} "${note!.title}" in ${await folderLabel(target.id)}: ${noteUrl(note!.id)}`
      )
    }
  )

  server.registerTool(
    'list_notes',
    {
      title: 'List notes',
      description:
        'List the notes of My Dashboard, most recent first. Optionally filter on the title and/or on a folder. '
        + 'Use list_folders to see the folders.',
      inputSchema: {
        search: z.string().trim().max(200).optional().describe('Text to look for in the title'),
        folder: z
          .string()
          .max(1000)
          .optional()
          .describe('Only the notes directly in this folder path ("/" for the root). Omit for every note.'),
        limit: z.number().int().min(1).max(50).default(20),
        offset: z.number().int().min(0).default(0)
      },
      annotations: { readOnlyHint: true }
    },
    async ({ search, folder, limit, offset }) => {
      let folderFilter
      if (folder !== undefined) {
        const target = await resolveFolder(folder, false)
        if ('error' in target) return errorResult(target.error)
        folderFilter = target.id === null ? isNull(notes.folderId) : eq(notes.folderId, target.id)
      }

      const where = and(
        eq(notes.userId, userId),
        search ? ilike(notes.title, `%${escapeLike(search)}%`) : undefined,
        folderFilter
      )

      const [countRow] = await db.select({ total: count() }).from(notes).where(where)
      const rows = await db
        .select({
          id: notes.id,
          title: notes.title,
          format: notes.format,
          folderId: notes.folderId,
          createdAt: notes.createdAt
        })
        .from(notes)
        .where(where)
        .orderBy(desc(notes.createdAt))
        .limit(limit)
        .offset(offset)

      const paths = buildFolderPaths(await getUserFolders(userId))
      const result = {
        total: countRow?.total ?? 0,
        notes: rows.map(({ folderId, ...row }) => ({
          ...row,
          folder: folderId === null ? '/' : paths.get(folderId) ?? '/',
          url: noteUrl(row.id)
        }))
      }

      return textResult(JSON.stringify(result, null, 2))
    }
  )

  server.registerTool(
    'get_note',
    {
      title: 'Read a note',
      description: 'Read one note. The content is returned as stored: editor HTML for "rich" notes, the document itself for "html" notes.',
      inputSchema: { id: z.number().int().positive() },
      annotations: { readOnlyHint: true }
    },
    async ({ id }) => {
      const note = await db.query.notes.findFirst({
        where: and(eq(notes.id, id), eq(notes.userId, userId))
      })

      if (!note) return errorResult(`Note #${id} not found`)

      return textResult(
        JSON.stringify(
          {
            id: note.id,
            title: note.title,
            format: note.format,
            folder: await folderLabel(note.folderId),
            createdAt: note.createdAt,
            url: noteUrl(note.id),
            content: note.content
          },
          null,
          2
        )
      )
    }
  )

  server.registerTool(
    'update_note',
    {
      title: 'Update a note',
      description:
        'Update the title and/or the content of a note. For a "rich" note the content is markdown: '
        + 'mode "replace" (default) overwrites the note, mode "append" adds it at the end. '
        + 'For an "html" note the content is the full HTML document and only "replace" is allowed.',
      inputSchema: {
        id: z.number().int().positive(),
        title: z.string().trim().min(1).max(300).optional(),
        content: z.string().min(1).max(MAX_HTML_LENGTH).optional().describe('Markdown, or HTML for an "html" note'),
        mode: z.enum(['replace', 'append']).default('replace')
      }
    },
    async ({ id, title, content, mode }) => {
      if (title === undefined && content === undefined) {
        return errorResult('Nothing to update: give a title and/or a content')
      }

      const ownedNote = and(eq(notes.id, id), eq(notes.userId, userId))
      const existing = await db.query.notes.findFirst({
        where: ownedNote,
        columns: { content: true, format: true }
      })
      if (!existing) return errorResult(`Note #${id} not found`)

      let newContent: string | undefined
      if (existing.format === 'html') {
        if (content !== undefined && mode === 'append') {
          return errorResult('An HTML note can only be replaced, not appended to')
        }
        newContent = content
      } else {
        if (content !== undefined && content.length > MAX_CONTENT_LENGTH) {
          return errorResult(`Markdown content is limited to ${MAX_CONTENT_LENGTH} characters`)
        }
        const html = content === undefined ? undefined : markdownToNoteHtml(content)
        newContent = html !== undefined && mode === 'append' ? `${existing.content}${html}` : html
      }

      await db
        .update(notes)
        .set({ ...(title !== undefined && { title }), ...(newContent !== undefined && { content: newContent }) })
        .where(ownedNote)

      return textResult(`Note #${id} updated: ${noteUrl(id)}`)
    }
  )

  server.registerTool(
    'delete_note',
    {
      title: 'Delete a note',
      description: 'Permanently delete a note. This cannot be undone: only use it when the user asked for it.',
      inputSchema: { id: z.number().int().positive() },
      annotations: { destructiveHint: true, idempotentHint: true }
    },
    async ({ id }) => {
      const [deleted] = await db
        .delete(notes)
        .where(and(eq(notes.id, id), eq(notes.userId, userId)))
        .returning({ id: notes.id, title: notes.title })

      if (!deleted) return errorResult(`Note #${id} not found`)

      return textResult(`Note #${deleted.id} "${deleted.title}" deleted`)
    }
  )

  server.registerTool(
    'list_folders',
    {
      title: 'List folders',
      description: 'List every folder of the notes, with its path and the number of notes directly inside.',
      inputSchema: {},
      annotations: { readOnlyHint: true }
    },
    async () => {
      const folders = await getUserFolders(userId)
      const paths = buildFolderPaths(folders)

      const counts = await db
        .select({ folderId: notes.folderId, total: count() })
        .from(notes)
        .where(eq(notes.userId, userId))
        .groupBy(notes.folderId)
      const countByFolder = new Map(counts.map(row => [row.folderId, row.total]))

      const result = {
        rootNotes: countByFolder.get(null) ?? 0,
        folders: folders
          .map(folder => ({
            id: folder.id,
            path: paths.get(folder.id) ?? folder.name,
            notes: countByFolder.get(folder.id) ?? 0
          }))
          .sort((a, b) => a.path.localeCompare(b.path))
      }

      return textResult(JSON.stringify(result, null, 2))
    }
  )

  server.registerTool(
    'create_folder',
    {
      title: 'Create a folder',
      description: 'Create a folder for the notes. Parent folders are created too (like mkdir -p).',
      inputSchema: {
        path: z.string().min(1).max(1000).describe('Folder path, e.g. "Projets/my-dashboard/Specs"')
      }
    },
    async ({ path }) => {
      const target = await resolveFolder(path, true)
      if ('error' in target) return errorResult(target.error)
      if (target.id === null) return errorResult('Give a folder name')

      return textResult(`Folder "${await folderLabel(target.id)}" is ready (#${target.id})`)
    }
  )

  server.registerTool(
    'move_note',
    {
      title: 'Move a note',
      description: 'Move a note to another folder. Missing folders are created.',
      inputSchema: {
        id: z.number().int().positive(),
        folder: z.string().max(1000).describe('Destination folder path, "/" for the root')
      }
    },
    async ({ id, folder }) => {
      const target = await resolveFolder(folder, true)
      if ('error' in target) return errorResult(target.error)

      const [moved] = await db
        .update(notes)
        .set({ folderId: target.id })
        .where(and(eq(notes.id, id), eq(notes.userId, userId)))
        .returning({ id: notes.id })

      if (!moved) return errorResult(`Note #${id} not found`)

      return textResult(`Note #${id} moved to ${await folderLabel(target.id)}: ${noteUrl(id)}`)
    }
  )

  return server
}
