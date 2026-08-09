<script setup lang="ts">
/**
 * 3D 点云标注工作区
 * - 点云加载与渲染
 * - 立体框的创建/选择/拖拽/旋转/调高度
 * - 工具栏：选择、立体框、视角复位、点大小调节
 */
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { SceneRenderer, CuboidGraphic, CuboidEditor, CuboidPlaceTool } from '@label/toolkit-3d'
import { Aim, Position, Refresh } from '@element-plus/icons-vue'
import type { Cuboid3D } from '@label/common'
import { globalEventBus, LabelEvents, POINT_CLOUD_DEFAULTS } from '@label/common'
import { useLabelStore } from '../stores/labelStore'

const store = useLabelStore()

const container = ref<HTMLElement>()
const loading = ref(false)
const loadError = ref('')
const pointSize = ref<number>(POINT_CLOUD_DEFAULTS.pointSize)

let renderer: SceneRenderer | null = null
let editor: CuboidEditor | null = null
let placeTool: CuboidPlaceTool | null = null
const graphics = new Map<string, CuboidGraphic>()

/** 点云记录变化时重新加载 */
watch(
  () => store.record?.pointCloud,
  async (source) => {
    if (!renderer || !source) return
    loading.value = true
    loadError.value = ''
    try {
      await renderer.loadPointCloud(source, { pointSize: pointSize.value })
      renderer.resetView()
    } catch (err) {
      loadError.value = (err as Error).message
    } finally {
      loading.value = false
    }
  },
  { immediate: true },
)

/** 立体框数据 → 图形同步 */
watch(
  () => store.cuboids,
  (cuboids) => {
    if (!renderer) return
    const seen = new Set<string>()
    for (const c of cuboids) {
      seen.add(c.id)
      const existing = graphics.get(c.id)
      if (existing) {
        existing.update(c)
      } else {
        const g = new CuboidGraphic({ data: c, parent: renderer.overlay })
        g.setSelected(c.id === store.selectedId)
        g.showHandles(c.id === store.selectedId)
        graphics.set(c.id, g)
      }
    }
    for (const [id, g] of graphics) {
      if (!seen.has(id)) {
        g.destroy()
        graphics.delete(id)
      }
    }
  },
  { immediate: true },
)

/** 选中态同步 */
watch(
  () => store.selectedId,
  (id) => {
    for (const [gid, g] of graphics) {
      const selected = gid === id
      g.setSelected(selected)
      g.showHandles(selected)
    }
  },
)

/** 工具模式切换 */
watch(
  () => store.mode3d,
  (mode) => {
    if (editor) editor.enabled = mode === 'select'
    if (placeTool) placeTool.setEnabled(mode === 'cuboid')
  },
  { immediate: true },
)

function onPointSize(v: number): void {
  pointSize.value = v
  const source = store.record?.pointCloud
  if (renderer && source && !loading.value) {
    renderer.loadPointCloud(source, { pointSize: v }).catch(() => undefined)
  }
}

function onResetView(): void {
  renderer?.resetView()
}

onMounted(() => {
  if (!container.value) return
  renderer = new SceneRenderer({
    container: container.value,
    onCameraChange: (position, target) => {
      globalEventBus.emit(LabelEvents.CAMERA3D_CHANGED, { position, target })
    },
  })
  editor = new CuboidEditor({
    renderer,
    getActiveGraphic: () => (store.selectedCuboid ? graphics.get(store.selectedCuboid.id) ?? null : null),
    onLiveUpdate: () => {
      /* 拖拽过程中仅更新图形，松手后提交到 store */
    },
    onCommit: (data) => store.updateAnnotation(data),
  })
  placeTool = new CuboidPlaceTool({
    renderer,
    getClassName: () => store.className,
    onCreated: (cuboid: Cuboid3D) => {
      store.addAnnotation(cuboid)
      store.select(cuboid.id)
      store.setMode3d('select')
    },
  })

  // 单击选中立体框（与拖拽视角区分）
  let downPos = { x: 0, y: 0 }
  const canvasEl = renderer.getCanvas()
  canvasEl.addEventListener('pointerdown', (e) => {
    downPos = { x: e.clientX, y: e.clientY }
  })
  canvasEl.addEventListener('pointerup', (e) => {
    if (e.button !== 0 || !renderer || store.mode3d !== 'select') return
    const moved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y)
    if (moved > 5) return
    const pickables = [...graphics.values()].map((g) => g.pickMesh)
    const hit = renderer.raycast(e.clientX, e.clientY, pickables, false)
    const id = hit?.object?.userData.annotationId as string | undefined
    store.select(id ?? null)
  })
})

onBeforeUnmount(() => {
  for (const g of graphics.values()) g.destroy()
  graphics.clear()
  editor?.destroy()
  placeTool?.destroy()
  renderer?.dispose()
  renderer = null
})
</script>

<template>
  <div class="workspace-3d">
    <div ref="container" class="canvas-host" />
    <div v-if="loading" class="status-tip">点云加载中…</div>
    <div v-else-if="loadError" class="status-tip error">{{ loadError }}</div>
    <div class="toolbar">
      <el-button size="small" :type="store.mode3d === 'select' ? 'primary' : 'default'" :icon="Aim" @click="store.setMode3d('select')">
        选择
      </el-button>
      <el-button size="small" :type="store.mode3d === 'cuboid' ? 'primary' : 'default'" :icon="Position" @click="store.setMode3d('cuboid')">
        立体框
      </el-button>
      <el-button size="small" :icon="Refresh" @click="onResetView">复位视角</el-button>
      <div class="slider-wrap">
        <span class="slider-label">点大小</span>
        <el-slider :model-value="pointSize" :min="0.02" :max="0.3" :step="0.01" size="small" @update:model-value="onPointSize" />
      </div>
    </div>
    <div class="mode-hint" v-if="store.mode3d === 'cuboid'">在点云上单击放置立体框，完成后自动切回选择模式</div>
  </div>
</template>

<style lang="scss" scoped>
$panel-bg: rgba(30, 30, 36, 0.9);
$border: var(--el-border-color-darker);

.workspace-3d {
  position: relative;
  width: 100%;
  height: 100%;
  overflow: hidden;
  background: #17171c;
}

.canvas-host {
  width: 100%;
  height: 100%;
}

.toolbar {
  position: absolute;
  top: 10px;
  left: 10px;
  display: flex;
  align-items: center;
  gap: 6px;
  padding: 6px 8px;
  background: $panel-bg;
  border: 1px solid $border;
  border-radius: 8px;
}

.slider-wrap {
  display: flex;
  align-items: center;
  gap: 8px;
  width: 220px;
  margin-left: 6px;
}

.slider-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  flex-shrink: 0;
}

.status-tip {
  position: absolute;
  top: 12px;
  right: 12px;
  padding: 4px 10px;
  font-size: 12px;
  border-radius: 6px;
  background: $panel-bg;
  color: var(--el-text-color-secondary);

  &.error {
    color: var(--el-color-danger-light-3);
  }
}

.mode-hint {
  position: absolute;
  bottom: 10px;
  left: 50%;
  transform: translateX(-50%);
  padding: 4px 12px;
  font-size: 12px;
  border-radius: 999px;
  background: rgba(47, 125, 237, 0.18);
  color: #9ec4f5;
}
</style>
