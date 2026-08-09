<script setup lang="ts">
/**
 * 融合标注工作区容器
 * 布局：左侧 3D 点云主视图 + 右侧 2D 相机视图，下方右侧面板。
 */
import PointCanvas3D from './PointCanvas3D.vue'
import ImageCanvas2D from './ImageCanvas2D.vue'
import BevMapView from './BevMapView.vue'
</script>

<template>
  <div class="fusion-workbench">
    <div class="main-area">
      <section class="pane pane-3d">
        <header class="pane-header">
          <span class="pane-title">3D 点云</span>
          <span class="pane-hint">左键旋转视角 · 右键平移 · 滚轮缩放</span>
        </header>
        <PointCanvas3D class="pane-body" />
      </section>
      <section class="pane pane-2d">
        <header class="pane-header">
          <span class="pane-title">相机图像</span>
          <span class="pane-hint">滚轮缩放图像</span>
        </header>
        <ImageCanvas2D class="pane-body" />
      </section>
    </div>
    <aside class="side-map">
      <BevMapView />
    </aside>
  </div>
</template>

<style lang="scss" scoped>
$border: var(--el-border-color-darker);
$pane-bg: #17171c;
$header-bg: #1b1b21;
$hint-color: #6c6c7a;

.fusion-workbench {
  display: flex;
  width: 100%;
  height: 100%;
  gap: 8px;
}

.main-area {
  flex: 1;
  display: flex;
  gap: 8px;
  min-width: 0;
}

.pane {
  flex: 1;
  display: flex;
  flex-direction: column;
  min-width: 0;
  border: 1px solid $border;
  border-radius: 10px;
  overflow: hidden;
  background: $pane-bg;
}

.pane-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 8px 12px;
  border-bottom: 1px solid $border;
  background: $header-bg;
}

.pane-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.pane-hint {
  font-size: 11px;
  color: $hint-color;
}

.pane-body {
  flex: 1;
  min-height: 0;
}

.side-map {
  width: 264px;
  flex-shrink: 0;
}
</style>
