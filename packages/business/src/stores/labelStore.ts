/**
 * 标注业务状态仓库
 * 统一管理：数据记录、标注集合、选中态、工具模式、类别选择、导入导出与 3D→2D 投影联动。
 */
import { defineStore } from 'pinia'
import type {
  Annotation,
  Cuboid3D,
  ImageClassification,
  LabelRecord,
  Rect2D,
  ToolMode2D,
  ToolMode3D,
} from '@label/common'
import { DEFAULT_CLASS_NAME, globalEventBus, LabelEvents, projectCuboidToRect, uid } from '@label/common'

export interface LabelState {
  /** 当前数据记录 */
  record: LabelRecord | null
  /** 标注集合 */
  annotations: Annotation[]
  /** 当前选中标注 id */
  selectedId: string | null
  /** 当前绘制类别 */
  className: string
  /** 3D 工具模式 */
  mode3d: ToolMode3D
  /** 2D 工具模式 */
  mode2d: ToolMode2D
  loading: boolean
  error: string
}

export const useLabelStore = defineStore('label', {
  state: (): LabelState => ({
    record: null,
    annotations: [],
    selectedId: null,
    className: DEFAULT_CLASS_NAME,
    mode3d: 'select',
    mode2d: 'select',
    loading: false,
    error: '',
  }),

  getters: {
    cuboids: (state): Cuboid3D[] => state.annotations.filter((a): a is Cuboid3D => a.type === 'cuboid-3d'),
    rects: (state): Rect2D[] => state.annotations.filter((a): a is Rect2D => a.type === 'rect-2d'),
    imageClasses: (state): ImageClassification[] =>
      state.annotations.filter((a): a is ImageClassification => a.type === 'image-class'),
    selected: (state): Annotation | null => state.annotations.find((a) => a.id === state.selectedId) ?? null,
    selectedCuboid(): Cuboid3D | null {
      return this.selected?.type === 'cuboid-3d' ? this.selected : null
    },
    selectedRect(): Rect2D | null {
      return this.selected?.type === 'rect-2d' ? this.selected : null
    },
    /** 当前记录的主相机标定 */
    primaryCalibration: (state) => state.record?.calibrations?.[0] ?? null,
  },

  actions: {
    setRecord(record: LabelRecord): void {
      this.record = record
      this.annotations = []
      this.selectedId = null
    },

    addAnnotation(annotation: Annotation): void {
      this.annotations.push(annotation)
      globalEventBus.emit(LabelEvents.ANNOTATION_CREATED, annotation)
      globalEventBus.emit(LabelEvents.ANNOTATIONS_CHANGED, this.annotations)
    },

    updateAnnotation(annotation: Annotation): void {
      const idx = this.annotations.findIndex((a) => a.id === annotation.id)
      if (idx === -1) return
      this.annotations[idx] = annotation
      globalEventBus.emit(LabelEvents.ANNOTATION_UPDATED, annotation)
      globalEventBus.emit(LabelEvents.ANNOTATIONS_CHANGED, this.annotations)
    },

    removeAnnotations(ids: string[]): void {
      if (ids.length === 0) return
      const idSet = new Set(ids)
      // 同步清理关联关系
      this.annotations = this.annotations
        .filter((a) => !idSet.has(a.id))
        .map((a) => {
          if (a.type === 'cuboid-3d' && a.relatedRectIds?.some((r) => idSet.has(r))) {
            return { ...a, relatedRectIds: a.relatedRectIds.filter((r) => !idSet.has(r)) }
          }
          if (a.type === 'rect-2d' && a.relatedCuboidId && idSet.has(a.relatedCuboidId)) {
            return { ...a, relatedCuboidId: undefined }
          }
          return a
        })
      if (this.selectedId && idSet.has(this.selectedId)) this.selectedId = null
      globalEventBus.emit(LabelEvents.ANNOTATION_DELETED, ids)
      globalEventBus.emit(LabelEvents.ANNOTATIONS_CHANGED, this.annotations)
    },

    select(id: string | null): void {
      this.selectedId = id
      globalEventBus.emit(LabelEvents.SELECTION_CHANGED, id)
    },

    setClassName(name: string): void {
      this.className = name
      // 同步修改当前选中标注的类别
      if (this.selected) {
        this.updateAnnotation({ ...this.selected, className: name, updatedAt: Date.now() })
      }
    },

    setMode3d(mode: ToolMode3D): void {
      this.mode3d = mode
    },

    setMode2d(mode: ToolMode2D): void {
      this.mode2d = mode
    },

    /**
     * 将选中 3D 框投影到主相机图像，生成/更新关联的 2D 框。
     * 返回错误信息；成功返回 null。
     */
    projectSelectedCuboid(): string | null {
      const cuboid = this.selectedCuboid
      if (!cuboid) return '请先在 3D 视图中选中一个立体框'
      const calib = this.primaryCalibration
      if (!calib) return '当前数据没有相机标定，无法投影'

      const rect = projectCuboidToRect(
        calib,
        [cuboid.position.x, cuboid.position.y, cuboid.position.z],
        cuboid.dimensions,
        cuboid.rotationY,
      )
      if (!rect) return '目标位于相机视野之外，无法投影'

      // 已有关联框则更新，否则新建
      let rectId = cuboid.relatedRectIds?.[0]
      const existing = rectId ? this.rects.find((r) => r.id === rectId) : null
      if (existing) {
        this.updateAnnotation({
          ...existing,
          ...rect,
          className: cuboid.className,
          updatedAt: Date.now(),
        })
      } else {
        rectId = uid('rect')
        this.addAnnotation({
          id: rectId,
          type: 'rect-2d',
          className: cuboid.className,
          ...rect,
          relatedCuboidId: cuboid.id,
          createdAt: Date.now(),
        })
        this.updateAnnotation({
          ...cuboid,
          relatedRectIds: [...(cuboid.relatedRectIds ?? []), rectId],
          updatedAt: Date.now(),
        })
      }
      return null
    },

    /** 导出标注结果为 JSON 字符串 */
    exportJson(): string {
      return JSON.stringify(
        {
          recordId: this.record?.id ?? '',
          exportedAt: new Date().toISOString(),
          annotations: this.annotations,
        },
        null,
        2,
      )
    },

    /** 从 JSON 导入标注（覆盖当前） */
    importJson(text: string): string | null {
      try {
        const parsed = JSON.parse(text) as { annotations?: Annotation[] }
        if (!Array.isArray(parsed.annotations)) return 'JSON 格式不正确：缺少 annotations 数组'
        this.annotations = parsed.annotations
        this.selectedId = null
        globalEventBus.emit(LabelEvents.ANNOTATIONS_CHANGED, this.annotations)
        return null
      } catch (err) {
        return `JSON 解析失败：${(err as Error).message}`
      }
    },
  },
})
