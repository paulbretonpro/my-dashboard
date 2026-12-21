<script setup lang="ts">
import type { DropdownMenuItem } from '@nuxt/ui'
import type { NoteFolderWithPath, NoteListItem } from '~~/shared/types'

const route = useRoute()
const toast = useToast()

const { folders, fetchFolders, createFolder, renameFolder, deleteFolder } = useNoteFolders()

/** Current folder id, from `?folder=<id>`. null: the root. */
const currentFolderId = computed(() => {
  const id = Number(route.query.folder)
  return Number.isInteger(id) && id > 0 ? id : null
})

const currentFolder = computed(() => folders.value.find(folder => folder.id === currentFolderId.value))

const subFolders = computed(() =>
  folders.value
    .filter(folder => folder.parentId === currentFolderId.value)
    .sort((a, b) => a.name.localeCompare(b.name))
)

const folderLink = (id: number | null) => (id === null ? '/notes' : { path: '/notes', query: { folder: id } })

const breadcrumb = computed(() => {
  const byId = new Map(folders.value.map(folder => [folder.id, folder]))
  const trail: { label: string, to: ReturnType<typeof folderLink>, icon?: string, folderId: number | null }[] = []
  let current = currentFolder.value

  while (current && trail.length < 20) {
    trail.unshift({ label: current.name, to: folderLink(current.id), folderId: current.id })
    current = current.parentId === null ? undefined : byId.get(current.parentId)
  }

  return [{ label: 'Notes', icon: 'i-lucide-notebook', to: folderLink(null), folderId: null }, ...trail]
})

// Notes of the current folder, paginated
const notes = ref<NoteListItem[]>([])
const total = ref(0)
const loadingNotes = ref(true)
const pagination = ref({ page: 1, perPage: 12 })

const fetchNotes = async () => {
  loadingNotes.value = true
  try {
    const response = await $fetch<PaginatedResponse<NoteListItem>>('/api/notes', {
      query: {
        page: pagination.value.page,
        perPage: pagination.value.perPage,
        folderId: currentFolderId.value ?? 'root'
      }
    })
    notes.value = response.data
    total.value = response.total
  } catch {
    toast.add({
      title: 'Erreur',
      description: 'Impossible de charger les notes, réessaie plus tard.',
      color: 'error'
    })
  } finally {
    loadingNotes.value = false
  }
}

const onPageChange = (page: number) => {
  pagination.value.page = page
  fetchNotes()
}

watch(currentFolderId, () => {
  pagination.value.page = 1
  fetchNotes()
})

onMounted(() => Promise.all([fetchFolders(), fetchNotes()]))

// Folder modals
const isCreatingFolder = ref(false)
const renamingFolder = ref<NoteFolderWithPath>()
const isRenamingFolder = computed({
  get: () => !!renamingFolder.value,
  set: (value) => {
    if (!value) renamingFolder.value = undefined
  }
})

const onCreateFolder = async (name: string) => {
  if (await createFolder(name, currentFolderId.value)) isCreatingFolder.value = false
}

const onRenameFolder = async (name: string) => {
  if (renamingFolder.value && (await renameFolder(renamingFolder.value.id, name))) {
    renamingFolder.value = undefined
  }
}

const folderMenu = (folder: NoteFolderWithPath): DropdownMenuItem[] => [
  { label: 'Renommer', icon: 'i-lucide-pencil', onSelect: () => (renamingFolder.value = folder) },
  { label: 'Supprimer', icon: 'i-lucide-trash', color: 'error', onSelect: () => deleteFolder(folder) }
]

const { deleteNote } = useDeleteNote()

const onDeleteNote = async (note: NoteListItem) => {
  if (!(await deleteNote(note))) return
  // Stay on a page that still has notes after deleting the last one of a page
  if (notes.value.length === 1 && pagination.value.page > 1) pagination.value.page--
  await Promise.all([fetchNotes(), fetchFolders()])
}

const noteMenu = (note: NoteListItem): DropdownMenuItem[] => [
  { label: 'Modifier', icon: 'i-lucide-pencil', onSelect: () => navigateTo(`/notes/${note.id}/edit`) },
  { label: 'Supprimer', icon: 'i-lucide-trash', color: 'error', onSelect: () => onDeleteNote(note) }
]

// Drag & drop a note onto a sub-folder, or onto a breadcrumb item to move it up
const draggedNote = ref<NoteListItem>()
/** The folder the dragged note is over: a folder id, 'root', or undefined. */
const dropTarget = ref<number | 'root'>()

const dropKey = (folderId: number | null) => folderId ?? 'root'

const onNoteDragStart = (event: DragEvent, note: NoteListItem) => {
  draggedNote.value = note
  if (event.dataTransfer) {
    event.dataTransfer.effectAllowed = 'move'
    event.dataTransfer.setData('text/plain', String(note.id))
  }
}

const onNoteDragEnd = () => {
  draggedNote.value = undefined
  dropTarget.value = undefined
}

/** A note can be dropped in any folder but the one it is already in. */
const canDropIn = (folderId: number | null) =>
  !!draggedNote.value && draggedNote.value.folderId !== folderId

const onFolderDragOver = (event: DragEvent, folderId: number | null) => {
  if (!canDropIn(folderId)) return
  event.preventDefault()
  if (event.dataTransfer) event.dataTransfer.dropEffect = 'move'
  dropTarget.value = dropKey(folderId)
}

const onFolderDragLeave = (event: DragEvent, folderId: number | null) => {
  // Ignore the leave events fired when the pointer moves over a child element
  const target = event.currentTarget as HTMLElement | null
  if (target?.contains(event.relatedTarget as Node | null)) return
  if (dropTarget.value === dropKey(folderId)) dropTarget.value = undefined
}

const folderName = (folderId: number | null) =>
  folderId === null ? 'Notes' : folders.value.find(folder => folder.id === folderId)?.name ?? 'le dossier'

const onFolderDrop = async (event: DragEvent, folderId: number | null) => {
  const note = draggedNote.value
  onNoteDragEnd()
  if (!note || note.folderId === folderId) return
  event.preventDefault()

  try {
    await $fetch(`/api/notes/${note.id}`, { method: 'PUT', body: { folderId } })
    toast.add({ title: `Note déplacée dans "${folderName(folderId)}"`, color: 'success' })
  } catch {
    toast.add({ title: 'Erreur', description: 'Impossible de déplacer la note.', color: 'error' })
    return
  }

  // Stay on a page that still has notes after moving the last one of a page
  if (notes.value.length === 1 && pagination.value.page > 1) pagination.value.page--
  await Promise.all([fetchNotes(), fetchFolders()])
}

const createNoteLink = computed(() =>
  currentFolderId.value === null ? '/notes/create' : { path: '/notes/create', query: { folder: currentFolderId.value } }
)
</script>

<template>
  <div class="flex flex-col gap-6 w-full lg:max-w-5xl mx-auto">
    <UPageCard
      :title="currentFolder?.name ?? 'Liste des notes'"
      :description="currentFolder ? undefined : 'Toutes les idées qui me passent par la tête.'"
      variant="naked"
      orientation="horizontal"
      :ui="{ title: 'text-2xl text-pretty font-bold text-highlighted' }"
    >
      <div class="flex gap-2 ml-auto">
        <UButton
          label="Nouveau dossier"
          icon="i-lucide-folder-plus"
          color="neutral"
          variant="subtle"
          @click="isCreatingFolder = true"
        />
        <UButton label="Ajouter" icon="i-lucide-plus" :to="createNoteLink" />
      </div>
    </UPageCard>

    <UBreadcrumb :items="breadcrumb">
      <template #item-label="{ item }">
        <span
          class="rounded px-1 -mx-1 transition-colors"
          :class="{
            'outline-2 outline-dashed outline-primary/50': draggedNote && canDropIn(item.folderId),
            'bg-primary/15 outline-primary': dropTarget === dropKey(item.folderId)
          }"
          @dragover="onFolderDragOver($event, item.folderId)"
          @dragleave="onFolderDragLeave($event, item.folderId)"
          @drop="onFolderDrop($event, item.folderId)"
        >
          {{ item.label }}
        </span>
      </template>
    </UBreadcrumb>

    <div v-if="subFolders.length" class="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
      <UCard
        v-for="folder in subFolders"
        :key="folder.id"
        variant="subtle"
        class="hover:cursor-pointer transition-colors"
        :class="{ 'ring-2 ring-primary bg-primary/10': dropTarget === folder.id }"
        :ui="{ body: 'p-3 sm:p-3' }"
        @click="navigateTo(folderLink(folder.id))"
        @dragover="onFolderDragOver($event, folder.id)"
        @dragleave="onFolderDragLeave($event, folder.id)"
        @drop="onFolderDrop($event, folder.id)"
      >
        <div class="flex items-center gap-2">
          <UIcon name="i-lucide-folder" class="size-5 text-primary shrink-0" />
          <div class="min-w-0 flex-1">
            <div class="font-medium truncate">
              {{ folder.name }}
            </div>
            <div class="text-xs text-muted">
              {{ folder.notesCount }} note{{ folder.notesCount > 1 ? 's' : '' }}
            </div>
          </div>
          <UDropdownMenu :items="folderMenu(folder)">
            <UButton
              color="neutral"
              variant="ghost"
              size="xs"
              icon="i-lucide-ellipsis-vertical"
              @click.stop
            />
          </UDropdownMenu>
        </div>
      </UCard>
    </div>

    <SharedPageList
      :items="notes"
      :loading="loadingNotes"
      :total
      :pagination
      icon="i-lucide-notebook"
      :empty-message="currentFolder ? 'Aucune note dans ce dossier' : 'Aucune note trouvée'"
      @update:pagination="onPageChange"
    >
      <UPageColumns>
        <UCard
          v-for="item in notes"
          :key="item.id"
          variant="subtle"
          class="hover:cursor-pointer"
          :class="{ 'opacity-50': draggedNote?.id === item.id }"
          draggable="true"
          @click.prevent="navigateTo(`/notes/${item.id}`)"
          @dragstart="onNoteDragStart($event, item)"
          @dragend="onNoteDragEnd"
        >
          <div class="flex items-center justify-between gap-4 mb-4">
            <div class="flex items-center gap-2 min-w-0">
              <div class="font-medium truncate">
                {{ item.title }}
              </div>
              <UBadge
                v-if="item.format === 'html'"
                label="HTML"
                color="neutral"
                variant="subtle"
                size="sm"
              />
            </div>
            <UDropdownMenu :items="noteMenu(item)">
              <UButton
                color="neutral"
                variant="ghost"
                size="xs"
                icon="i-lucide-ellipsis-vertical"
                @click.stop
              />
            </UDropdownMenu>
          </div>
          <div class="text-sm text-muted">
            {{ new Date(item.createdAt).toLocaleDateString() }}
          </div>
        </UCard>
      </UPageColumns>
    </SharedPageList>

    <NotesFolderNameModal
      v-model:open="isCreatingFolder"
      title="Nouveau dossier"
      submit-label="Créer"
      @submit="onCreateFolder"
    />
    <NotesFolderNameModal
      v-model:open="isRenamingFolder"
      title="Renommer le dossier"
      submit-label="Renommer"
      :initial-name="renamingFolder?.name"
      @submit="onRenameFolder"
    />
  </div>
</template>
