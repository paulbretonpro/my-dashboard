<script setup lang="ts">
const open = defineModel<boolean>('open', { required: true })

const props = defineProps<{
  title: string
  submitLabel: string
  initialName?: string
}>()

const emit = defineEmits<{
  submit: [name: string]
}>()

const name = ref('')

watch(open, (isOpen) => {
  if (isOpen) name.value = props.initialName ?? ''
})

const onSubmit = () => {
  const value = name.value.trim()
  if (!value || value.includes('/')) return
  emit('submit', value)
}
</script>

<template>
  <UModal v-model:open="open" :title>
    <template #body>
      <form @submit.prevent="onSubmit">
        <UFormField
          label="Nom du dossier"
          name="name"
          :error="name.includes('/') ? 'Le nom ne peut pas contenir « / »' : undefined"
        >
          <UInput
            v-model="name"
            autofocus
            class="w-full"
            placeholder="Ex : Projets"
          />
        </UFormField>
      </form>
    </template>

    <template #footer>
      <div class="ml-auto flex gap-2">
        <UButton
          variant="outline"
          color="neutral"
          label="Annuler"
          @click="open = false"
        />
        <UButton :label="submitLabel" :disabled="!name.trim() || name.includes('/')" @click="onSubmit" />
      </div>
    </template>
  </UModal>
</template>
