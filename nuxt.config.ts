// https://nuxt.com/docs/api/configuration/nuxt-config
export default defineNuxtConfig({
  modules: [
    '@nuxt/eslint',
    '@formkit/auto-animate/nuxt',
    '@nuxt/ui',
    '@vueuse/nuxt',
    '@nuxt/hints',
    '@nuxtjs/supabase',
    '@nuxt/content',
    '@pinia/nuxt',
    '@nuxtjs/device'
  ],

  imports: {
    dirs: ['server/**', 'shared/**/**', 'composables/**']
  },

  devtools: {
    enabled: true
  },

  css: ['~/assets/css/main.css'],

  runtimeConfig: {
    // Server-only secrets: never put API keys under `public`, it is sent to the browser
    aiGatewayApiKey: ''
  },

  routeRules: {
    '/api/**': {
      cors: true
    },
    '/': { prerender: true },
    '/login': { prerender: true },
    '/dashboard': { ssr: false }
  },

  experimental: {
    ssrStreaming: true
  },

  compatibilityDate: '2024-07-11',

  vite: {
    optimizeDeps: {
      include: [
        '@nuxt/ui > prosemirror-state',
        '@nuxt/ui > prosemirror-transform',
        '@nuxt/ui > prosemirror-model',
        '@nuxt/ui > prosemirror-view',
        '@nuxt/ui > prosemirror-gapcursor'
      ]
    }
  },

  eslint: {
    config: {
      stylistic: {
        commaDangle: 'never',
        braceStyle: '1tbs'
      }
    }
  },

  supabase: {
    redirect: true,
    redirectOptions: {
      login: '/login',
      callback: '/confirm',
      exclude: ['/']
    }
  }
})
