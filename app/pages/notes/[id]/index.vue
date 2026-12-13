<script setup lang="ts">
import { SharedPageActionsEditOrDelete } from '#components'

const { setLayout } = useLayoutStore()

const { getNote, note, loading, error } = useNote()
const { deleteNote } = useDeleteNote()

const backToFolder = () =>
  navigateTo(note.value?.folderId ? { path: '/notes', query: { folder: note.value.folderId } } : '/notes')

setLayout({
  actions: () =>
    h(SharedPageActionsEditOrDelete, {
      onDelete: async () => {
        if (!note.value || !(await deleteNote(note.value))) return
        backToFolder()
      },
      onEdit: () => {
        navigateTo(`/notes/${note.value?.id}/edit`)
      },
      onBack: backToFolder
    })
})

onMounted(getNote)

onUnmounted(() => {
  setLayout({
    actions: undefined
  })
})
</script>

<template>
  <div class="w-full lg:max-w-7xl mx-auto space-y-6">
    <UEmpty
      v-if="loading"
      icon="i-lucide-notebook"
      title="Chargement..."
      description="Si le chargement est trop long, tu as le temps pour un café "
    />
    <template v-else>
      <UEmpty
        v-if="error"
        icon="i-lucide-alert-triangle"
        title="Erreur"
        description="Une erreur est survenue lors du chargement du résumé."
        class="mx-auto"
      />

      <NotesHtmlViewer
        v-else-if="note?.format === 'html'"
        :html="note.content"
        :title="note.title"
      />

      <UEditor
        v-else
        ref="editorRef"
        :model-value="note?.content"
        content-type="markdown"
        :editable="false"
      />
    </template>
  </div>
</template>
