<script setup lang="ts">
/**
 * 标注属性编辑器：动态键值对编辑（基于 element-plus）。
 */
import { ref, computed } from 'vue'
import { CircleClose, Plus } from '@element-plus/icons-vue'

const props = defineProps<{
  modelValue: Record<string, string | number | boolean>
}>()
const emit = defineEmits<{
  (e: 'update:modelValue', v: Record<string, string | number | boolean>): void
}>()

const newKey = ref('')
const newValue = ref('')

const entries = computed(() => Object.entries(props.modelValue ?? {}))

function remove(key: string): void {
  const next = { ...props.modelValue }
  delete next[key]
  emit('update:modelValue', next)
}

function setValue(key: string, raw: string): void {
  emit('update:modelValue', { ...props.modelValue, [key]: raw })
}

function add(): void {
  const key = newKey.value.trim()
  if (!key) return
  emit('update:modelValue', { ...props.modelValue, [key]: newValue.value })
  newKey.value = ''
  newValue.value = ''
}
</script>

<template>
  <div class="attr-editor">
    <div v-if="entries.length === 0" class="attr-empty">暂无属性</div>
    <div v-for="[key, value] in entries" :key="key" class="attr-row">
      <span class="attr-key" :title="key">{{ key }}</span>
      <el-input
        size="small"
        class="attr-input"
        :model-value="String(value)"
        @change="(v: string) => setValue(key, v)"
      />
      <el-button size="small" text type="danger" class="attr-del" @click="remove(key)">
        <el-icon><CircleClose /></el-icon>
      </el-button>
    </div>
    <div class="attr-row attr-add">
      <el-input v-model="newKey" size="small" class="attr-input" placeholder="属性名" />
      <el-input v-model="newValue" size="small" class="attr-input" placeholder="值" @keyup.enter="add" />
      <el-button size="small" text @click="add">
        <el-icon><Plus /></el-icon>
      </el-button>
    </div>
  </div>
</template>

<style lang="scss" scoped>
.attr-editor {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.attr-empty {
  color: var(--el-text-color-secondary);
  font-size: 12px;
}

.attr-row {
  display: flex;
  align-items: center;
  gap: 6px;
}

.attr-key {
  width: 80px;
  flex-shrink: 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.attr-input {
  flex: 1;
  min-width: 0;
}

.attr-del {
  flex-shrink: 0;
}
</style>
