<script setup lang="ts">
/**
 * 2D 图像标注工作区
 * - 图像加载、缩放平移
 * - 矩形框的绘制/选择/拖拽/8 点缩放
 * - 工具栏：选择、画框、投影预览、自适应、缩放控制
 */
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { ImageCanvas, RectGraphic, RectDrawTool } from '@label/toolkit-2d'
import { Aim, Crop, View, ZoomIn, ZoomOut } from '@element-plus/icons-vue'
import type { Rect2D } from '@label/common'
import { projectCuboidToRect } from '@label/common'
import { useLabelStore } from '../stores/labelStore'

const store = useLabelStore()

const container = ref<HTMLElement>()
const loading = ref(false)
const loadError = ref('')
const zoomDisplay = ref('100%')

let canvas: ImageCanvas | null = null
let drawTool: RectDrawTool | null = null
const graphics = new Map<string, RectGraphic>()

/** 图像记录变化时重新加载 */
watch(
  () => store.record?.images?.[0]?.url,
  async (url) => {
    if (!canvas || !url) return
    loading.value = true
    loadError.value = ''
    try {
      await canvas.setImage(url)
    } catch (err) {
      loadError.value = (err as Error).message
    } finally {
      loading.value = false
    }
  },
  { immediate: true },
)

/** 矩形数据 → 图形同步 */
watch(
  () => store.rects,
  (rects) => {
    if (!canvas) return
    const seen = new Set<string>()
    for (const r of rects) {
      seen.add(r.id)
      const existing = graphics.get(r.id)
      if (existing) {
        existing.update(r)
      } else {
        const g = new RectGraphic({
          data: r,
          viewport: canvas.viewport,
          root: canvas.leafer,
          getScale: () => canvas!.zoom,
          onCommit: (rect) => store.updateAnnotation(rect),
          onSelect: (id) => store.select(id),
        })
        g.setSelected(r.id === store.selectedId)
        graphics.set(r.id, g)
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
    for (const [gid, g] of graphics) g.setSelected(gid === id)
  },
)

/** 工具模式切换 */
watch(
  () => store.mode2d,
  (mode) => {
    drawTool?.setEnabled(mode === 'rect')
  },
  { immediate: true },
)

/** 投影预览：选中 3D 框且开启预览时显示 */
const previewEnabled = ref(false)
watch([previewEnabled, () => store.selectedCuboid, () => store.primaryCalibration], () => {
  if (!canvas) return
  if (!previewEnabled.value || !store.selectedCuboid || !store.primaryCalibration) {
    canvas.clearProjectionPreview()
    return
  }
  const c = store.selectedCuboid
  const calib = store.primaryCalibration
  const rect = projectCuboidToRect(
    calib,
    [c.position.x, c.position.y, c.position.z],
    c.dimensions,
    c.rotationY,
  )
  if (rect) canvas.showProjectionPreview(rect)
})

function onFit(): void {
  canvas?.fit()
}

function onZoomIn(): void {
  canvas?.zoomIn()
}

function onZoomOut(): void {
  canvas?.zoomOut()
}

onMounted(() => {
  if (!container.value) return
  canvas = new ImageCanvas({ container: container.value })
  canvas.onZoom((scale) => {
    zoomDisplay.value = `${Math.round(scale * 100)}%`
  })
  drawTool = new RectDrawTool({
    viewport: canvas.viewport,
    root: canvas.leafer,
    getImageSize: () => canvas!.imageSize,
    getScale: () => canvas!.zoom,
    getClassName: () => store.className,
    onCreated: (rect: Rect2D) => {
      store.addAnnotation(rect)
      store.select(rect.id)
      store.setMode2d('select')
    },
  })

  // 空白处点击取消选中（select 模式下点击视口本身）
  canvas.on('down', () => {
    if (store.mode2d === 'select') store.select(null)
  })
})

onBeforeUnmount(() => {
  for (const g of graphics.values()) g.destroy()
  graphics.clear()
  drawTool?.destroy()
  canvas?.destroy()
  canvas = null
})
</script>

<template>
  <div class="workspace-2d">
    <div ref="container" class="canvas-host" />
    <div v-if="loading" class="status-tip">图像加载中…</div>
    <div v-else-if="loadError" class="status-tip error">{{ loadError }}</div>
    <div class="toolbar">
      <el-button size="small" :type="store.mode2d === 'select' ? 'primary' : 'default'" :icon="Aim" @click="store.setMode2d('select')">
        选择
      </el-button>
      <el-button size="small" :type="store.mode2d === 'rect' ? 'primary' : 'default'" :icon="Crop" @click="store.setMode2d('rect')">
        画框
      </el-button>
      <el-button size="small" :type="previewEnabled ? 'primary' : 'default'" :icon="View" @click="previewEnabled = !previewEnabled">
        投影预览
      </el-button>
      <span class="divider" />
      <el-button size="small" :icon="ZoomOut" @click="onZoomOut" />
      <span class="zoom-text">{{ zoomDisplay }}</span>
      <el-button size="small" :icon="ZoomIn" @click="onZoomIn" />
      <el-button size="small" @click="onFit">适应</el-button>
    </div>
    <div class="mode-hint" v-if="store.mode2d === 'rect'">在图像上拖拽绘制矩形框</div>
  </div>
</template>

<style lang="scss" scoped>
$panel-bg: rgba(30, 30, 36, 0.9);
$border: var(--el-border-color-darker);

.workspace-2d {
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

.divider {
  width: 1px;
  height: 16px;
  background: #3a3a45;
  margin: 0 2px;
}

.zoom-text {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  min-width: 44px;
  text-align: center;
  font-variant-numeric: tabular-nums;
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
