<script setup lang="ts">
import { SharedPageActionsSaveOrCancel } from '#components'

const props = defineProps<{
  note?: Note
  title: string
  description: string
}>()

const { setLayout, setLayoutLoading } = useLayoutStore()

const toast = useToast()
const route = useRoute()
const { folderOptions, fetchFolders } = useNoteFolders()

// Folder select value: 'root' or the folder id as a string
const initialFolderId = props.note ? props.note.folderId : Number(route.query.folder) || null
const folder = ref(initialFolderId ? String(initialFolderId) : 'root')
const folderId = computed(() => (folder.value === 'root' ? null : Number(folder.value)))

onMounted(fetchFolders)

const form = ref<Partial<NewNote>>({
  content: props.note?.content || '',
  title: props.note?.title || ''
})

const isEditMode = computed(() => !!props.note)
const isHtmlNote = computed(() => props.note?.format === 'html')

const onSave = async () => {
  setLayoutLoading(true)

  try {
    const path = isEditMode.value ? `/api/notes/${props.note?.id}` : '/api/notes'

    // An HTML document is not editable here: only its title is sent, so the
    // rich text editor never rewrites it
    const body = isHtmlNote.value
      ? { title: form.value.title, folderId: folderId.value }
      : { ...form.value, folderId: folderId.value }

    const insertedNote = await $fetch<Note>(path, {
      method: isEditMode.value ? 'PUT' : 'POST',
      body
    })

    toast.add({
      title: 'Succès',
      description: isEditMode.value ? 'Note mise à jour avec succès.' : 'Note créée avec succès.',
      color: 'success'
    })

    navigateTo(`/notes/${insertedNote.id || props.note?.id}`)
  } catch {
    toast.add({
      title: 'Erreur',
      description: isEditMode.value
        ? 'Impossible de mettre à jour la note.'
        : 'Impossible de créer la note.',
      color: 'error'
    })
  } finally {
    setLayoutLoading(false)
  }
}

setLayout({
  title: isEditMode.value ? props.note?.title : 'Nouvelle note',
  actions: () =>
    h(SharedPageActionsSaveOrCancel, {
      onSave,
      onBack: () => navigateTo(folderId.value ? { path: '/notes', query: { folder: folderId.value } } : '/notes')
    })
})
</script>

<template>
  <div class="flex flex-col gap-4 w-full lg:max-w-2xl mx-auto">
    <UPageCard
      :title
      :description
      variant="naked"
      orientation="horizontal"
    />

    <UFormField label="Titre de la note" name="title">
      <UInput
        v-model="form.title"
        placeholder="Titre"
        size="lg"
        class="w-full"
      />
    </UFormField>

    <UFormField label="Dossier" name="folder">
      <USelect
        v-model="folder"
        :items="folderOptions"
        icon="i-lucide-folder"
        class="w-full"
      />
    </UFormField>

    <UAlert
      v-if="isHtmlNote"
      color="info"
      variant="subtle"
      icon="i-lucide-code"
      title="Artefact HTML"
      description="Le contenu de cette note est un document HTML : seul le titre se modifie ici. Pour changer le contenu, renvoie-le depuis Claude Code."
    />

    <UFormField v-else label="Contenu de la note" name="content">
      <SharedEditor v-model="form.content" />
    </UFormField>
  </div>
</template>
