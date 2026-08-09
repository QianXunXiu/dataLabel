<script setup lang="ts">
/**
 * BEV（鸟瞰）小地图
 * - 以 LiDAR 坐标系俯视绘制立方框分布
 * - 显示 3D 相机当前位置与朝向
 */
import { onMounted, onBeforeUnmount, ref, watch } from 'vue'
import { globalEventBus, LabelEvents, classColor } from '@label/common'
import { useLabelStore } from '../stores/labelStore'

const store = useLabelStore()

const canvas = ref<HTMLCanvasElement>()
const SIZE = 240
/** 视口半径（米） */
const RANGE = 40

let cameraPos: { x: number; y: number; z: number } | null = null
let cameraTarget: { x: number; y: number; z: number } | null = null
let offBus: (() => void) | null = null

/** LiDAR(x,y) → 画布像素 */
function toCanvas(lx: number, ly: number): { px: number; py: number } {
  const scale = SIZE / 2 / RANGE
  return { px: SIZE / 2 + lx * scale, py: SIZE / 2 - ly * scale }
}

function draw(): void {
  const el = canvas.value
  if (!el) return
  const ctx = el.getContext('2d')
  if (!ctx) return

  ctx.clearRect(0, 0, SIZE, SIZE)
  ctx.fillStyle = '#17171c'
  ctx.fillRect(0, 0, SIZE, SIZE)

  // 网格
  ctx.strokeStyle = 'rgba(255,255,255,0.06)'
  ctx.lineWidth = 1
  const step = SIZE / 8
  for (let i = 1; i < 8; i++) {
    ctx.beginPath()
    ctx.moveTo(i * step, 0)
    ctx.lineTo(i * step, SIZE)
    ctx.stroke()
    ctx.beginPath()
    ctx.moveTo(0, i * step)
    ctx.lineTo(SIZE, i * step)
    ctx.stroke()
  }

  // 自车位置（原点）与方向轴
  const origin = toCanvas(0, 0)
  ctx.strokeStyle = 'rgba(0, 209, 178, 0.8)'
  ctx.beginPath()
  ctx.moveTo(origin.px, origin.py)
  ctx.lineTo(origin.px + 12, origin.py)
  ctx.stroke()
  ctx.fillStyle = 'rgba(0, 209, 178, 0.9)'
  ctx.beginPath()
  ctx.arc(origin.px, origin.py, 3, 0, Math.PI * 2)
  ctx.fill()

  // 立方框
  const scale = SIZE / 2 / RANGE
  for (const c of store.cuboids) {
    const center = toCanvas(c.position.x, c.position.y)
    const selected = c.id === store.selectedId
    ctx.save()
    ctx.translate(center.px, center.py)
    // LiDAR rotationY 逆时针为正；画布 y 轴向下，故取负
    ctx.rotate(-c.rotationY)
    const w = c.dimensions.x * scale
    const h = c.dimensions.y * scale
    ctx.fillStyle = classColor(c.className) + (selected ? '55' : '26')
    ctx.strokeStyle = classColor(c.className)
    ctx.lineWidth = selected ? 2 : 1
    ctx.fillRect(-w / 2, -h / 2, w, h)
    ctx.strokeRect(-w / 2, -h / 2, w, h)
    // 朝向
    ctx.beginPath()
    ctx.moveTo(0, 0)
    ctx.lineTo(w / 2 + 3, 0)
    ctx.stroke()
    ctx.restore()
  }

  // 3D 相机位置（世界坐标转回 LiDAR 俯视：x=world.x, y=-world.z）
  if (cameraPos) {
    const p = toCanvas(cameraPos.x, -cameraPos.z)
    ctx.fillStyle = '#ffd166'
    ctx.beginPath()
    ctx.arc(p.px, p.py, 4, 0, Math.PI * 2)
    ctx.fill()
    if (cameraTarget) {
      const t = toCanvas(cameraTarget.x, -cameraTarget.z)
      ctx.strokeStyle = 'rgba(255, 209, 102, 0.6)'
      ctx.beginPath()
      ctx.moveTo(p.px, p.py)
      ctx.lineTo(t.px, t.py)
      ctx.stroke()
    }
  }

  // 范围标签
  ctx.fillStyle = 'rgba(255,255,255,0.35)'
  ctx.font = '10px sans-serif'
  ctx.fillText(`±${RANGE}m`, 6, SIZE - 6)
}

watch(() => store.cuboids.length, draw)
watch(() => store.cuboids.map((c) => [c.position.x, c.position.y, c.rotationY]), draw, { deep: true })
watch(() => store.selectedId, draw)

onMounted(() => {
  draw()
  offBus = globalEventBus.on(LabelEvents.CAMERA3D_CHANGED, (payload) => {
    const p = payload as { position: { x: number; y: number; z: number }; target: { x: number; y: number; z: number } }
    cameraPos = p.position
    cameraTarget = p.target
    draw()
  })
})

onBeforeUnmount(() => {
  offBus?.()
})
</script>

<template>
  <div class="bev-map">
    <header class="bev-title">BEV 俯视图</header>
    <canvas ref="canvas" :width="SIZE" :height="SIZE" class="bev-canvas" />
  </div>
</template>

<style lang="scss" scoped>
$border: var(--el-border-color-darker);

.bev-map {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.bev-title {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.bev-canvas {
  border-radius: 8px;
  border: 1px solid $border;
}
</style>
