<script setup lang="ts">
/**
 * 属性编辑面板（基于 element-plus）
 * - 编辑当前选中标注的类别、属性
 * - 3D 框支持微调位置/尺寸/旋转；2D 框支持微调位置/尺寸
 * - 支持将选中 3D 框投影到相机图像生成关联 2D 框
 */
import { computed, ref } from 'vue'
import { Aim } from '@element-plus/icons-vue'
import { ClassPicker, AttributeEditor } from '@label/common'
import type { Cuboid3D, Rect2D } from '@label/common'
import { useLabelStore } from '../stores/labelStore'

const store = useLabelStore()

const selected = computed(() => store.selected)
const selectedCuboid = computed<Cuboid3D | null>(() =>
  selected.value?.type === 'cuboid-3d' ? selected.value : null,
)
const selectedRect = computed<Rect2D | null>(() =>
  selected.value?.type === 'rect-2d' ? selected.value : null,
)

const localMessage = ref<string | null>(null)

function onClassName(name: string): void {
  store.setClassName(name)
}

function onAttributes(attrs: Record<string, string | number | boolean>): void {
  if (!selected.value) return
  store.updateAnnotation({ ...selected.value, attributes: attrs, updatedAt: Date.now() })
}

function patchCuboid(partial: Partial<Cuboid3D>): void {
  const cur = store.selectedCuboid
  if (!cur) return
  store.updateAnnotation({ ...cur, ...partial, updatedAt: Date.now() })
}

function patchRect(partial: Partial<Rect2D>): void {
  const cur = store.selectedRect
  if (!cur) return
  store.updateAnnotation({ ...cur, ...partial, updatedAt: Date.now() })
}

function setPos(axis: 'x' | 'y' | 'z', v: number): void {
  const cur = store.selectedCuboid
  if (!cur) return
  patchCuboid({ position: { ...cur.position, [axis]: v } })
}

function setDim(axis: 'x' | 'y' | 'z', v: number): void {
  const cur = store.selectedCuboid
  if (!cur) return
  patchCuboid({ dimensions: { ...cur.dimensions, [axis]: v } })
}

function onProject(): void {
  const err = store.projectSelectedCuboid()
  localMessage.value = err ?? '投影成功，已生成关联矩形框'
  if (!err) setTimeout(() => (localMessage.value = null), 2500)
}
</script>

<template>
  <div class="property-panel">
    <div v-if="!selected" class="empty">未选中标注</div>
    <template v-else>
      <div class="row">
        <span class="row-label">类型</span>
        <span class="type-badge">{{ selected.type }}</span>
      </div>

      <div class="row">
        <span class="row-label">类别</span>
      </div>
      <ClassPicker :model-value="selected.className" @update:model-value="onClassName" />

      <template v-if="selectedCuboid">
        <div class="row">
          <span class="row-label">位置 (x, y, z)</span>
        </div>
        <div class="slider-row">
          <span class="slider-name">x</span>
          <el-slider :model-value="selectedCuboid.position.x" :min="-50" :max="50" :step="0.1" size="small" @update:model-value="(v: number) => setPos('x', v)" />
        </div>
        <div class="slider-row">
          <span class="slider-name">y</span>
          <el-slider :model-value="selectedCuboid.position.y" :min="-50" :max="50" :step="0.1" size="small" @update:model-value="(v: number) => setPos('y', v)" />
        </div>
        <div class="slider-row">
          <span class="slider-name">z</span>
          <el-slider :model-value="selectedCuboid.position.z" :min="-5" :max="10" :step="0.1" size="small" @update:model-value="(v: number) => setPos('z', v)" />
        </div>

        <div class="row">
          <span class="row-label">尺寸 (长, 宽, 高)</span>
        </div>
        <div class="slider-row">
          <span class="slider-name">长</span>
          <el-slider :model-value="selectedCuboid.dimensions.x" :min="0.2" :max="25" :step="0.1" size="small" @update:model-value="(v: number) => setDim('x', v)" />
        </div>
        <div class="slider-row">
          <span class="slider-name">宽</span>
          <el-slider :model-value="selectedCuboid.dimensions.y" :min="0.2" :max="8" :step="0.1" size="small" @update:model-value="(v: number) => setDim('y', v)" />
        </div>
        <div class="slider-row">
          <span class="slider-name">高</span>
          <el-slider :model-value="selectedCuboid.dimensions.z" :min="0.2" :max="6" :step="0.1" size="small" @update:model-value="(v: number) => setDim('z', v)" />
        </div>

        <div class="row">
          <span class="row-label">朝向角</span>
        </div>
        <div class="slider-row">
          <span class="slider-name">θ</span>
          <el-slider :model-value="selectedCuboid.rotationY" :min="-3.1416" :max="3.1416" :step="0.01" size="small" @update:model-value="(v: number) => patchCuboid({ rotationY: v })" />
        </div>

        <div class="action-row">
          <el-button size="small" type="primary" :icon="Aim" @click="onProject">投影到相机</el-button>
          <span v-if="localMessage" class="msg">{{ localMessage }}</span>
        </div>
      </template>

      <template v-else-if="selectedRect">
        <div class="row">
          <span class="row-label">位置与尺寸</span>
        </div>
        <div class="slider-row">
          <span class="slider-name">x</span>
          <el-slider :model-value="selectedRect.x" :min="0" :max="2000" :step="1" size="small" @update:model-value="(v: number) => patchRect({ x: v })" />
        </div>
        <div class="slider-row">
          <span class="slider-name">y</span>
          <el-slider :model-value="selectedRect.y" :min="0" :max="2000" :step="1" size="small" @update:model-value="(v: number) => patchRect({ y: v })" />
        </div>
        <div class="slider-row">
          <span class="slider-name">宽</span>
          <el-slider :model-value="selectedRect.width" :min="1" :max="2000" :step="1" size="small" @update:model-value="(v: number) => patchRect({ width: v })" />
        </div>
        <div class="slider-row">
          <span class="slider-name">高</span>
          <el-slider :model-value="selectedRect.height" :min="1" :max="2000" :step="1" size="small" @update:model-value="(v: number) => patchRect({ height: v })" />
        </div>
        <div v-if="selectedRect.relatedCuboidId" class="row">
          <span class="row-label">关联 3D 框</span>
          <span class="type-badge">{{ selectedRect.relatedCuboidId }}</span>
        </div>
      </template>

      <div class="row">
        <span class="row-label">自定义属性</span>
      </div>
      <AttributeEditor :model-value="selected.attributes ?? {}" @update:model-value="onAttributes" />
    </template>
  </div>
</template>

<style lang="scss" scoped>
$secondary: var(--el-text-color-secondary);

.property-panel {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.empty {
  color: var(--el-text-color-placeholder);
  font-size: 13px;
}

.row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.row-label {
  font-size: 12px;
  color: $secondary;
}

.type-badge {
  font-size: 11px;
  padding: 2px 8px;
  border-radius: 999px;
  background: rgba(255, 255, 255, 0.08);
  color: #c9c9d4;
}

.slider-row {
  display: flex;
  align-items: center;
  gap: 10px;

  .slider-name {
    width: 24px;
    flex-shrink: 0;
    font-size: 12px;
    color: $secondary;
  }

  .el-slider {
    flex: 1;
  }
}

.action-row {
  display: flex;
  align-items: center;
  gap: 10px;
}

.msg {
  font-size: 12px;
  color: #9ec4f5;
}
</style>
