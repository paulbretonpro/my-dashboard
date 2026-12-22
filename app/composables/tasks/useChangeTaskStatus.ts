const STATUS_LABELS: Record<string, string> = {
  todo: 'À faire',
  pending: 'En attente',
  done: 'Terminé'
}

/** Returns a function that changes the status of a task, then calls `onChanged`. */
export default function useChangeTaskStatus(onChanged: () => unknown) {
  const toast = useToast()

  return async (task: { id: number, title: string }, newStatus: string) => {
    try {
      await $fetch(`/api/tasks/${task.id}`, {
        method: 'PUT',
        body: { status: newStatus }
      })
      toast.add({
        title: 'Roadmap mise à jour',
        description: `Le sujet "${task.title}" est maintenant : ${STATUS_LABELS[newStatus] ?? 'Inconnu'}.`,
        color: 'success'
      })
      onChanged()
    } catch {
      toast.add({
        title: 'Erreur',
        description: 'Impossible de modifier le statut.',
        color: 'error'
      })
    }
  }
}
