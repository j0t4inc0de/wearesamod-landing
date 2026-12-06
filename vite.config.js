import { defineConfig, loadEnv } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig(({ mode }) => {
  const { PAGO_FACIL_DEV_UPSTREAM } = loadEnv(mode, process.cwd(), 'PAGO_FACIL_')

  return {
    plugins: [vue()],
    server: {
      proxy: PAGO_FACIL_DEV_UPSTREAM ? { '/api/pago-facil/': PAGO_FACIL_DEV_UPSTREAM } : undefined,
    },
  }
})
