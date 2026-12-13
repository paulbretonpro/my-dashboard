import type { ApiToken, CreatedApiToken } from '~~/shared/types'

export default function () {
  const toast = useToast()

  const tokens = ref<ApiToken[]>([])
  const loading = ref(false)
  const creating = ref(false)
  /** Plain value of the token just created: shown once, then forgotten. */
  const createdToken = ref<CreatedApiToken>()

  const mcpUrl = computed(() => (import.meta.client ? `${window.location.origin}/mcp` : '/mcp'))

  const fetchTokens = async () => {
    loading.value = true
    try {
      tokens.value = await $fetch<ApiToken[]>('/api/tokens')
    } catch {
      toast.add({ title: 'Erreur', description: 'Impossible de charger les tokens.', color: 'error' })
    } finally {
      loading.value = false
    }
  }

  const createToken = async (name: string) => {
    creating.value = true
    try {
      createdToken.value = await $fetch<CreatedApiToken>('/api/tokens', {
        method: 'POST',
        body: { name }
      })
      await fetchTokens()
    } catch {
      toast.add({ title: 'Erreur', description: 'Impossible de créer le token.', color: 'error' })
    } finally {
      creating.value = false
    }
  }

  const revokeToken = async (token: ApiToken) => {
    if (!confirm(`Révoquer le token "${token.name}" ? Les clients qui l'utilisent n'auront plus accès.`)) return

    try {
      await $fetch(`/api/tokens/${token.id}`, { method: 'DELETE' })
      if (createdToken.value?.id === token.id) createdToken.value = undefined
      await fetchTokens()
      toast.add({ title: 'Token révoqué', color: 'success' })
    } catch {
      toast.add({ title: 'Erreur', description: 'Impossible de révoquer le token.', color: 'error' })
    }
  }

  const claudeCommand = (token: string) =>
    `claude mcp add --transport http --scope user my-dashboard ${mcpUrl.value} --header "Authorization: Bearer ${token}"`

  return {
    claudeCommand,
    createToken,
    createdToken,
    creating,
    fetchTokens,
    loading,
    mcpUrl,
    revokeToken,
    tokens
  }
}
