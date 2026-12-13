<script setup lang="ts">
/**
 * Renders a standalone HTML document (e.g. a Claude Code artifact) in a sandboxed iframe.
 *
 * `sandbox` without `allow-same-origin` gives the document an opaque origin: its scripts
 * run, but cannot read the app's cookies, storage or DOM, nor call the API as the user.
 * Never open this HTML through a blob: or data: URL created by the app, it would run
 * with the app's origin.
 */
const props = defineProps<{
  html: string
  title: string
}>()

const frameRef = useTemplateRef('frameRef')

const onFullscreen = () => frameRef.value?.requestFullscreen()

const onDownload = () => {
  // A download link never renders the document, so the app's origin is not exposed
  const url = URL.createObjectURL(new Blob([props.html], { type: 'application/octet-stream' }))
  const link = document.createElement('a')
  link.href = url
  link.download = `${props.title.replace(/[^\p{L}\p{N} _-]+/gu, '').trim() || 'artefact'}.html`
  link.click()
  URL.revokeObjectURL(url)
}
</script>

<template>
  <div class="flex flex-col gap-2">
    <div class="flex items-center justify-end gap-2">
      <UButton
        label="Plein écran"
        icon="i-lucide-maximize"
        color="neutral"
        variant="subtle"
        size="sm"
        @click="onFullscreen"
      />
      <UButton
        label="Télécharger"
        icon="i-lucide-download"
        color="neutral"
        variant="subtle"
        size="sm"
        @click="onDownload"
      />
    </div>
    <iframe
      ref="frameRef"
      :srcdoc="html"
      :title
      sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms allow-modals"
      referrerpolicy="no-referrer"
      loading="lazy"
      class="w-full h-[calc(100vh-12rem)] rounded-md border border-default bg-white"
    />
  </div>
</template>
