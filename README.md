# My dashboard

Gestionnaire de tâches

## Enregistrer des notes depuis Claude Code (MCP)

L'application expose un serveur MCP (Streamable HTTP) sur `/mcp`. Il permet à Claude Code
d'enregistrer ses documents markdown dans la section Notes.

1. Dans **Settings > Claude Code (MCP)**, crée un token personnel. Il n'est affiché qu'une fois.
2. Ajoute le serveur à Claude Code (la commande exacte est affichée à la création du token) :

   ```bash
   claude mcp add --transport http --scope user my-dashboard https://<ton-domaine>/mcp \
     --header "Authorization: Bearer mdb_..."
   ```

3. Dans Claude Code : « enregistre ce plan dans mes notes ».

Outils exposés, tous limités aux notes du propriétaire du token :

| Outil         | Rôle                                                                  |
| ------------- | --------------------------------------------------------------------- |
| `create_note` | Crée une note à partir de markdown (titre = premier `# titre` sinon)  |
| `list_notes`  | Liste les notes, avec recherche sur le titre                          |
| `get_note`    | Lit une note                                                          |
| `update_note` | Remplace ou complète (`mode: "append"`) le contenu, change le titre   |

Le markdown est converti en HTML (le format de l'éditeur). Le HTML brut présent dans le
markdown est échappé. Les tableaux ne sont pas gérés par l'éditeur et sont aplatis.

Seul le hash SHA-256 des tokens est stocké (table `api_tokens`, migration
`server/db/migrations/0018_add_api_tokens.sql` à appliquer dans Supabase). Un token se
révoque depuis la même page.
