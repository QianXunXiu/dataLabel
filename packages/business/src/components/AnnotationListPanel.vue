<script setup lang="ts">
/**
 * 标注列表面板
 * - 分组展示 3D 立体框与 2D 矩形框
 * - 点击选中、删除标注
 */
import { computed } from 'vue'
import { Close } from '@element-plus/icons-vue'
import type { Annotation } from '@label/common'
import { classColor } from '@label/common'
import { useLabelStore } from '../stores/labelStore'

const store = useLabelStore()

const cuboids = computed(() => store.cuboids)
const rects = computed(() => store.rects)

function select(id: string): void {
  store.select(id === store.selectedId ? null : id)
}

function remove(a: Annotation): void {
  store.removeAnnotations([a.id])
}

function fmt(n: number): string {
  return (Math.round(n * 100) / 100).toFixed(2)
}
</script>

<template>
  <div class="annotation-list">
    <section class="group">
      <header class="group-title">立体框（{{ cuboids.length }}）</header>
      <div v-if="cuboids.length === 0" class="empty">暂无 3D 标注</div>
      <div
        v-for="c in cuboids"
        :key="c.id"
        class="item"
        :class="{ active: store.selectedId === c.id }"
        @click="select(c.id)"
      >
        <span class="dot" :style="{ background: classColor(c.className) }" />
        <div class="item-info">
          <span class="item-name">{{ c.className }}</span>
          <span class="item-desc">
            ({{ fmt(c.position.x) }}, {{ fmt(c.position.y) }}, {{ fmt(c.position.z) }})
          </span>
        </div>
        <el-button class="item-del" text type="danger" size="small" title="删除" @click.stop="remove(c)">
          <el-icon><Close /></el-icon>
        </el-button>
      </div>
    </section>

    <section class="group">
      <header class="group-title">矩形框（{{ rects.length }}）</header>
      <div v-if="rects.length === 0" class="empty">暂无 2D 标注</div>
      <div
        v-for="r in rects"
        :key="r.id"
        class="item"
        :class="{ active: store.selectedId === r.id }"
        @click="select(r.id)"
      >
        <span class="dot" :style="{ background: classColor(r.className) }" />
        <div class="item-info">
          <span class="item-name">{{ r.className }}</span>
          <span class="item-desc">{{ Math.round(r.width) }} × {{ Math.round(r.height) }} px</span>
        </div>
        <el-button class="item-del" text type="danger" size="small" title="删除" @click.stop="remove(r)">
          <el-icon><Close /></el-icon>
        </el-button>
      </div>
    </section>
  </div>
</template>

<style lang="scss" scoped>
$hover-bg: rgba(255, 255, 255, 0.04);
$active-bg: rgba(47, 125, 237, 0.14);
$active-border: rgba(47, 125, 237, 0.5);

.annotation-list {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.group-title {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  margin-bottom: 8px;
}

.empty {
  font-size: 12px;
  color: var(--el-text-color-placeholder);
  padding: 6px 0;
}

.item {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 7px 8px;
  border-radius: 6px;
  cursor: pointer;
  border: 1px solid transparent;

  &:hover {
    background: $hover-bg;
  }

  &.active {
    background: $active-bg;
    border-color: $active-border;
  }
}

.dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
  flex-shrink: 0;
}

.item-info {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
}

.item-name {
  font-size: 13px;
  color: var(--el-text-color-primary);
  text-transform: capitalize;
}

.item-desc {
  font-size: 11px;
  color: var(--el-text-color-placeholder);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.item-del {
  flex-shrink: 0;
}
</style>
