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
| `save_html_artifact` | Enregistre un document HTML complet (titre = `<title>` ou `<h1>`) |
| `list_folders` | Liste les dossiers (chemin et nombre de notes)                       |
| `create_folder` | Crée un dossier, parents compris (`Projets/my-dashboard/Specs`)   |
| `move_note`   | Déplace une note dans un dossier (`/` pour la racine)                 |
| `delete_note` | Supprime définitivement une note                                      |
| `list_notes`  | Liste les notes, avec recherche sur le titre et filtre par dossier    |
| `get_note`    | Lit une note                                                          |
| `update_note` | Remplace ou complète (`mode: "append"`) le contenu, change le titre   |

Les artefacts HTML apparaissent dans les notes avec un badge « HTML ». Ils s'affichent dans
une iframe `sandbox` sans `allow-same-origin` : leurs scripts tournent, mais sans accès aux
cookies, au stockage ni à l'API de l'application. Seul leur titre se modifie dans l'app
(migration `server/db/migrations/0019_add_notes_format.sql`).

`create_note` et `save_html_artifact` acceptent un paramètre `folder` (chemin) : les dossiers
manquants sont créés. Dans l'app, les dossiers s'imbriquent, se renomment et se suppriment
quand ils sont vides (migration `server/db/migrations/0020_add_note_folders.sql`).

Le markdown est converti en HTML (le format de l'éditeur). Le HTML brut présent dans le
markdown est échappé. Les tableaux ne sont pas gérés par l'éditeur et sont aplatis.

Seul le hash SHA-256 des tokens est stocké (table `api_tokens`, migration
`server/db/migrations/0018_add_api_tokens.sql` à appliquer dans Supabase). Un token se
révoque depuis la même page.
