import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js'
import { and, count, desc, eq, ilike } from 'drizzle-orm'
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

const textResult = (text: string) => ({ content: [{ type: 'text' as const, text }] })
const errorResult = (text: string) => ({ ...textResult(text), isError: true })

const escapeLike = (value: string) => value.replace(/[\\%_]/g, match => `\\${match}`)

/**
 * Builds an MCP server bound to one user. Every query filters on `userId`,
 * so a token can only ever reach its owner's notes.
 */
export const createNotesMcpServer = ({ userId, baseUrl }: NotesMcpContext) => {
  const server = new McpServer({ name: 'my-dashboard-notes', version: '1.0.0' })
  const noteUrl = (id: number) => `${baseUrl}/notes/${id}`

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
        title: z.string().trim().min(1).max(300).optional().describe('Title of the note')
      }
    },
    async ({ content, title }) => {
      const noteTitle = title ?? extractMarkdownTitle(content).title ?? `Note du ${new Date().toLocaleDateString('fr-FR')}`

      const [note] = await db
        .insert(notes)
        .values({ title: noteTitle, content: markdownToNoteHtml(content), userId })
        .returning({ id: notes.id, title: notes.title })

      return textResult(`Note #${note!.id} "${note!.title}" created: ${noteUrl(note!.id)}`)
    }
  )

  server.registerTool(
    'list_notes',
    {
      title: 'List notes',
      description: 'List the notes of My Dashboard, most recent first. Optionally filter on the title.',
      inputSchema: {
        search: z.string().trim().max(200).optional().describe('Text to look for in the title'),
        limit: z.number().int().min(1).max(50).default(20),
        offset: z.number().int().min(0).default(0)
      },
      annotations: { readOnlyHint: true }
    },
    async ({ search, limit, offset }) => {
      const where = and(
        eq(notes.userId, userId),
        search ? ilike(notes.title, `%${escapeLike(search)}%`) : undefined
      )

      const [countRow] = await db.select({ total: count() }).from(notes).where(where)
      const rows = await db
        .select({ id: notes.id, title: notes.title, createdAt: notes.createdAt })
        .from(notes)
        .where(where)
        .orderBy(desc(notes.createdAt))
        .limit(limit)
        .offset(offset)

      const result = {
        total: countRow?.total ?? 0,
        notes: rows.map(row => ({ ...row, url: noteUrl(row.id) }))
      }

      return textResult(JSON.stringify(result, null, 2))
    }
  )

  server.registerTool(
    'get_note',
    {
      title: 'Read a note',
      description: 'Read one note. The content is returned as stored by the editor (HTML).',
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
          { id: note.id, title: note.title, createdAt: note.createdAt, url: noteUrl(note.id), content: note.content },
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
        'Update the title and/or the content of a note. The content is markdown: '
        + 'mode "replace" (default) overwrites the note, mode "append" adds it at the end.',
      inputSchema: {
        id: z.number().int().positive(),
        title: z.string().trim().min(1).max(300).optional(),
        content: z.string().min(1).max(MAX_CONTENT_LENGTH).optional().describe('Markdown'),
        mode: z.enum(['replace', 'append']).default('replace')
      }
    },
    async ({ id, title, content, mode }) => {
      if (title === undefined && content === undefined) {
        return errorResult('Nothing to update: give a title and/or a content')
      }

      const ownedNote = and(eq(notes.id, id), eq(notes.userId, userId))
      const existing = await db.query.notes.findFirst({ where: ownedNote, columns: { content: true } })
      if (!existing) return errorResult(`Note #${id} not found`)

      const html = content === undefined ? undefined : markdownToNoteHtml(content)
      const newContent = html !== undefined && mode === 'append' ? `${existing.content}${html}` : html

      await db
        .update(notes)
        .set({ ...(title !== undefined && { title }), ...(newContent !== undefined && { content: newContent }) })
        .where(ownedNote)

      return textResult(`Note #${id} updated: ${noteUrl(id)}`)
    }
  )

  return server
}
