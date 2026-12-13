<script setup lang="ts">
const { claudeCommand, createToken, createdToken, creating, fetchTokens, loading, revokeToken, tokens }
  = useApiTokens()

const { copy, copied } = useClipboard()

const tokenName = ref('Claude Code')

const onCreate = async () => {
  if (!tokenName.value.trim()) return
  await createToken(tokenName.value.trim())
}

const formatDate = (value: string | null) => (value ? new Date(value).toLocaleString() : 'Jamais')

onMounted(fetchTokens)
</script>

<template>
  <UPageCard
    title="Claude Code (MCP)"
    description="Crée un token personnel pour que Claude Code enregistre ses documents markdown dans tes notes."
    variant="subtle"
  >
    <form class="flex gap-2 max-w-md" @submit.prevent="onCreate">
      <UInput v-model="tokenName" placeholder="Nom du token" class="flex-1" />
      <UButton
        type="submit"
        label="Créer un token"
        icon="i-lucide-key-round"
        :loading="creating"
      />
    </form>

    <UAlert
      v-if="createdToken"
      color="warning"
      variant="subtle"
      icon="i-lucide-triangle-alert"
      title="Copie ce token maintenant, il ne sera plus affiché."
    >
      <template #description>
        <div class="flex flex-col gap-3 mt-2">
          <div class="flex items-center gap-2">
            <code class="text-xs break-all flex-1">{{ createdToken.token }}</code>
            <UButton
              size="xs"
              color="neutral"
              variant="outline"
              :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
              @click="copy(createdToken.token)"
            />
          </div>
          <div>Pour l'ajouter à Claude Code, lance dans un terminal :</div>
          <div class="flex items-start gap-2">
            <code class="text-xs break-all flex-1">{{ claudeCommand(createdToken.token) }}</code>
            <UButton
              size="xs"
              color="neutral"
              variant="outline"
              :icon="copied ? 'i-lucide-check' : 'i-lucide-copy'"
              @click="copy(claudeCommand(createdToken.token))"
            />
          </div>
        </div>
      </template>
    </UAlert>

    <div v-if="loading" class="text-sm text-muted">
      Chargement...
    </div>
    <div v-else-if="!tokens.length" class="text-sm text-muted">
      Aucun token pour le moment.
    </div>
    <ul v-else class="divide-y divide-default">
      <li v-for="token in tokens" :key="token.id" class="flex items-center justify-between gap-4 py-2">
        <div class="min-w-0">
          <div class="font-medium truncate">
            {{ token.name }}
          </div>
          <div class="text-xs text-muted">
            <code>{{ token.tokenPrefix }}…</code> · créé le {{ formatDate(token.createdAt) }} · dernière
            utilisation : {{ formatDate(token.lastUsedAt) }}
          </div>
        </div>
        <UButton
          label="Révoquer"
          color="error"
          variant="subtle"
          size="sm"
          @click="revokeToken(token)"
        />
      </li>
    </ul>
  </UPageCard>
</template>
