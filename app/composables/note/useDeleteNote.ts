import type { Note } from '~~/shared/types'

export default function () {
  const toast = useToast()

  /** Asks for confirmation, then deletes the note. Returns true once deleted. */
  const deleteNote = async (note: Pick<Note, 'id' | 'title'>) => {
    if (!confirm(`Supprimer définitivement la note "${note.title}" ?`)) return false

    try {
      await $fetch(`/api/notes/${note.id}`, { method: 'DELETE' })
      toast.add({ title: 'Note supprimée', color: 'success' })
      return true
    } catch {
      toast.add({ title: 'Erreur', description: 'Impossible de supprimer la note.', color: 'error' })
      return false
    }
  }

  return { deleteNote }
}
