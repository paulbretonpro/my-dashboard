import { Marked } from 'marked'

const escapeHtml = (value: string) =>
  value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')

// Raw HTML found in the markdown is escaped instead of being passed through,
// so a document can never inject markup in the notes.
const marked = new Marked({
  gfm: true,
  breaks: false,
  renderer: {
    // The notes editor has no task list: keep the state as a character
    checkbox({ checked }) {
      return checked ? '☑ ' : '☐ '
    },
    html({ text }) {
      return escapeHtml(text)
    },
    link({ href, title, tokens }) {
      const text = this.parser.parseInline(tokens)
      if (!/^(https?:|mailto:|#|\/)/i.test(href)) return text
      const titleAttr = title ? ` title="${escapeHtml(title)}"` : ''
      return `<a href="${escapeHtml(href)}"${titleAttr}>${text}</a>`
    },
    image({ href, title, text }) {
      if (!/^https?:/i.test(href)) return escapeHtml(text)
      const titleAttr = title ? ` title="${escapeHtml(title)}"` : ''
      return `<img src="${escapeHtml(href)}" alt="${escapeHtml(text)}"${titleAttr}>`
    }
  }
})

/** Converts markdown to the HTML stored by the notes editor (Tiptap). */
export const markdownToNoteHtml = (markdown: string) => marked.parse(markdown, { async: false })

/**
 * Splits a leading `# Title` from a markdown document.
 * Returns the title (when there is one) and the remaining markdown.
 */
export const extractMarkdownTitle = (markdown: string) => {
  const match = markdown.match(/^\s*#[ \t]+(.+?)[ \t]*#*[ \t]*(?:\r?\n|$)/)
  if (!match) return { title: undefined, body: markdown }

  return { title: match[1]!.trim(), body: markdown.slice(match[0].length) }
}

const decodeBasicEntities = (value: string) =>
  value
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, '\'')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')

/** Title of an HTML document: its <title>, else its first <h1>, as plain text. */
export const extractHtmlTitle = (html: string) => {
  const match = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i) ?? html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i)
  if (!match) return undefined

  const title = decodeBasicEntities(match[1]!.replace(/<[^>]*>/g, '')).replace(/\s+/g, ' ').trim()
  return title ? title.slice(0, 300) : undefined
}
