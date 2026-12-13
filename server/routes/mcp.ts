import { WebStandardStreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js'
import { createNotesMcpServer } from '~~/server/mcp/notesServer'

/**
 * MCP endpoint (Streamable HTTP, stateless) used by Claude Code to save notes.
 *
 *   claude mcp add --transport http my-dashboard https://<app>/mcp \
 *     --header "Authorization: Bearer <token>"
 *
 * The token is a personal access token created in the settings page.
 */
export default defineEventHandler(async (event) => {
  const { userId } = await requireApiTokenUser(event)

  const baseUrl = getRequestURL(event, { xForwardedHost: true, xForwardedProto: true }).origin
  const server = createNotesMcpServer({ userId, baseUrl })
  // Stateless: a new server and transport per request, no session kept in memory
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true
  })

  await server.connect(transport)

  try {
    return await transport.handleRequest(toWebRequest(event))
  } finally {
    await server.close()
  }
})
