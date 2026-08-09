<script setup lang="ts">
/**
 * 主页面：组合业务组件，搭建标注工作台
 */
import { onMounted, ref } from 'vue'
import { ElMessage } from 'element-plus'
import { Download, Upload } from '@element-plus/icons-vue'
import { ClassPicker } from '@label/common'
import {
  useLabelStore,
  createSampleRecord,
  FusionWorkbench,
  AnnotationListPanel,
  PropertyPanel,
} from '@label/business'
import { downloadText } from '@label/common'
import pointCloudUrl from './assets/lc_010.pcd'

const store = useLabelStore()
const fileInput = ref<HTMLInputElement>()

function handleExport(): void {
  if (store.annotations.length === 0) {
    ElMessage.warning('当前没有标注数据可导出')
    return
  }
  downloadText('annotations.json', store.exportJson())
  ElMessage.success(`已导出 ${store.annotations.length} 条标注`)
}

function handleImportClick(): void {
  fileInput.value?.click()
}

async function handleImportFile(e: Event): Promise<void> {
  const input = e.target as HTMLInputElement
  const file = input.files?.[0]
  input.value = ''
  if (!file) return
  const text = await file.text()
  const err = store.importJson(text)
  if (err) {
    ElMessage.error(err)
  } else {
    ElMessage.success(`导入成功，共 ${store.annotations.length} 条标注`)
  }
}

onMounted(() => {
  store.setRecord(createSampleRecord(pointCloudUrl))
})
</script>

<template>
  <div class="app-shell">
    <header class="app-header">
      <div class="header-left">
        <h1 class="app-title">点云融合标注平台</h1>
        <span class="record-id">记录：{{ store.record?.id ?? '-' }}</span>
      </div>
      <div class="header-center">
        <span class="picker-label">当前类别</span>
        <ClassPicker :model-value="store.className" @update:model-value="store.setClassName" />
      </div>
      <div class="header-right">
        <el-button size="small" :icon="Upload" @click="handleImportClick">导入 JSON</el-button>
        <el-button size="small" type="primary" :icon="Download" @click="handleExport">导出 JSON</el-button>
        <input ref="fileInput" type="file" accept=".json" hidden @change="handleImportFile" />
      </div>
    </header>

    <main class="app-body">
      <div class="workbench-area">
        <FusionWorkbench />
      </div>
      <aside class="right-panel">
        <section class="panel-section">
          <AnnotationListPanel />
        </section>
        <section class="panel-section panel-props">
          <PropertyPanel />
        </section>
      </aside>
    </main>
  </div>
</template>

<style lang="scss" scoped>
$panel-bg: var(--el-bg-color-overlay);
$border: var(--el-border-color-darker);

.app-shell {
  display: flex;
  flex-direction: column;
  height: 100%;
}

.app-header {
  display: flex;
  align-items: center;
  gap: 24px;
  padding: 10px 16px;
  border-bottom: 1px solid $border;
  background: $panel-bg;
  flex-shrink: 0;
}

.header-left {
  display: flex;
  align-items: baseline;
  gap: 12px;
}

.app-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
}

.record-id {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.header-center {
  display: flex;
  align-items: center;
  gap: 10px;
  flex: 1;
}

.picker-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.header-right {
  display: flex;
  align-items: center;
  gap: 8px;
}

.app-body {
  display: flex;
  flex: 1;
  min-height: 0;
  gap: 8px;
  padding: 8px;
}

.workbench-area {
  flex: 1;
  min-width: 0;
}

.right-panel {
  width: 320px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
  min-height: 0;
}

.panel-section {
  background: $panel-bg;
  border: 1px solid $border;
  border-radius: 10px;
  padding: 12px;
  overflow-y: auto;
}

.panel-props {
  flex: 1;
  min-height: 0;
}
</style>
