<script setup lang="ts">
const { setLayout } = useLayoutStore()

setLayout({
  title: 'Roadmap'
})

const isCreating = ref(false)
const newCardPosition = ref<{ x: number, y: number }>()
const boardRef = ref<any>(null)
const formRef = ref<any>(null)

/** Without a position, the card goes to a free spot in the middle of the visible area. */
const openCreation = (position?: { x: number, y: number }) => {
  newCardPosition.value = position ?? boardRef.value?.freeSpot()
  isCreating.value = true
}

const onSave = () => {
  isCreating.value = false
  boardRef.value?.refresh()
}
</script>

<template>
  <div class="flex flex-col flex-1 min-h-0 gap-4 w-full">
    <div class="flex justify-between items-center gap-4">
      <div class="flex flex-col gap-1">
        <h1 class="text-2xl font-bold text-highlighted">Roadmap de sujets</h1>
        <p class="text-sm text-muted">
          Double-cliquez dans l'espace pour y ajouter une carte, puis déplacez-la où vous voulez.
        </p>
      </div>
      <UButton
        label="Nouveau sujet"
        icon="i-lucide-plus"
        size="lg"
        class="hidden md:inline-flex"
        @click="openCreation()"
      />
    </div>

    <!-- Bouton flottant (FAB) en bas à droite pour mobile uniquement -->
    <UButton
      icon="i-lucide-plus"
      size="xl"
      color="primary"
      class="fixed bottom-6 right-6 z-50 rounded-full shadow-2xl md:hidden h-14 w-14 flex items-center justify-center p-0"
      @click="openCreation()"
    />

    <!-- Tiroir latéral droit pour la création d'un sujet -->
    <USlideover
      v-model:open="isCreating"
      title="Nouveau sujet"
      description="Remplissez les détails ci-dessous pour créer un nouveau sujet."
    >
      <template #body>
        <div class="p-1 h-full overflow-y-auto">
          <TasksForm
            ref="formRef"
            hide-footer-buttons
            :position="newCardPosition"
            @save="onSave"
            @cancel="isCreating = false"
          />
        </div>
      </template>

      <template #footer>
        <div class="flex justify-end gap-2 w-full">
          <UButton label="Annuler" color="neutral" variant="ghost" @click="isCreating = false" />
          <UButton label="Enregistrer" color="primary" @click="() => formRef?.onSave()" />
        </div>
      </template>
    </USlideover>

    <ClientOnly>
      <TasksBoard ref="boardRef" @create="openCreation" />
    </ClientOnly>
  </div>
</template>
