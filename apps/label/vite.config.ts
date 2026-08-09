import { defineConfig } from 'vite'
import vue from '@vitejs/plugin-vue'

export default defineConfig({
  plugins: [vue()],
  assetsInclude: ['**/*.pcd'],
  server: {
    port: 5173,
    open: false,
  },
  build: {
    target: 'es2020',
    sourcemap: true,
    rollupOptions: {
      output: {
        // pnpm 严格布局下对象形式无法跨包解析，改用路径匹配
        manualChunks(id: string): string | undefined {
          if (!id.includes('node_modules')) return undefined
          if (id.includes('/element-plus/') || id.includes('/@element-plus/')) return 'vendor-element'
          if (id.includes('/three/')) return 'vendor-three'
          if (id.includes('/leafer-ui/') || id.includes('/leafer-')) return 'vendor-leafer'
          if (id.includes('/vue/') || id.includes('/pinia/') || id.includes('/@vue/')) return 'vendor-vue'
          return undefined
        },
      },
    },
  },
})
