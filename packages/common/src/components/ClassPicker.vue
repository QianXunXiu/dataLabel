<script setup lang="ts">
/**
 * 标注类别选择器（基于 element-plus）
 */
import { LABEL_CLASSES } from '../constants'

defineProps<{
  modelValue: string
}>()
const emit = defineEmits<{
  (e: 'update:modelValue', v: string): void
}>()
</script>

<template>
  <div class="class-picker">
    <el-check-tag
      v-for="c in LABEL_CLASSES"
      :key="c.name"
      class="class-item"
      :checked="modelValue === c.name"
      @change="emit('update:modelValue', c.name)"
    >
      <span class="class-dot" :style="{ background: c.color }" />
      <span class="class-name">{{ c.name }}</span>
    </el-check-tag>
  </div>
</template>

<style lang="scss" scoped>
.class-picker {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.class-item {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  border-radius: 999px;
  font-size: 12px;
  padding: 5px 12px;
}

.class-dot {
  width: 10px;
  height: 10px;
  border-radius: 50%;
}

.class-name {
  text-transform: capitalize;
}
</style>
