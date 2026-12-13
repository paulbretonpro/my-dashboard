import type { NoteFolderWithPath } from '~~/shared/types'

const errorDescription = (error: unknown, fallback: string) => {
  const status = (error as { statusCode?: number })?.statusCode
  if (status === 409) return (error as { statusMessage?: string }).statusMessage === 'The folder is not empty'
    ? 'Le dossier n\'est pas vide : déplace ou supprime d\'abord son contenu.'
    : 'Un dossier porte déjà ce nom ici.'
  return fallback
}

export default function () {
  const toast = useToast()

  const folders = ref<NoteFolderWithPath[]>([])
  const loading = ref(false)

  const fetchFolders = async () => {
    loading.value = true
    try {
      folders.value = await $fetch<NoteFolderWithPath[]>('/api/notes/folders')
    } catch {
      toast.add({ title: 'Erreur', description: 'Impossible de charger les dossiers.', color: 'error' })
    } finally {
      loading.value = false
    }
  }

  const createFolder = async (name: string, parentId: number | null) => {
    try {
      await $fetch('/api/notes/folders', { method: 'POST', body: { name, parentId } })
      await fetchFolders()
      return true
    } catch (error) {
      toast.add({
        title: 'Erreur',
        description: errorDescription(error, 'Impossible de créer le dossier.'),
        color: 'error'
      })
      return false
    }
  }

  const renameFolder = async (id: number, name: string) => {
    try {
      await $fetch(`/api/notes/folders/${id}`, { method: 'PUT', body: { name } })
      await fetchFolders()
      return true
    } catch (error) {
      toast.add({
        title: 'Erreur',
        description: errorDescription(error, 'Impossible de renommer le dossier.'),
        color: 'error'
      })
      return false
    }
  }

  const deleteFolder = async (folder: NoteFolderWithPath) => {
    if (!confirm(`Supprimer le dossier "${folder.name}" ?`)) return false

    try {
      await $fetch(`/api/notes/folders/${folder.id}`, { method: 'DELETE' })
      await fetchFolders()
      toast.add({ title: 'Dossier supprimé', color: 'success' })
      return true
    } catch (error) {
      toast.add({
        title: 'Erreur',
        description: errorDescription(error, 'Impossible de supprimer le dossier.'),
        color: 'error'
      })
      return false
    }
  }

  /** Items for a folder select: the root first, then every folder by path. */
  const folderOptions = computed(() => [
    { label: 'Racine', value: 'root' },
    ...[...folders.value]
      .sort((a, b) => a.path.localeCompare(b.path))
      .map(folder => ({ label: folder.path, value: String(folder.id) }))
  ])

  return {
    createFolder,
    deleteFolder,
    fetchFolders,
    folderOptions,
    folders,
    loading,
    renameFolder
  }
}
