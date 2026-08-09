/**
 * @label/common 事件总线
 * 用于 3D 工具包、2D 工具包、业务组件之间的跨模块联动通信。
 */

export type EventHandler<T = unknown> = (payload: T) => void

export class EventBus {
  private handlers = new Map<string, Set<EventHandler<never>>>()

  on<T = unknown>(event: string, handler: EventHandler<T>): () => void {
    let set = this.handlers.get(event)
    if (!set) {
      set = new Set()
      this.handlers.set(event, set)
    }
    set.add(handler as EventHandler<never>)
    return () => this.off(event, handler)
  }

  once<T = unknown>(event: string, handler: EventHandler<T>): () => void {
    const wrapper: EventHandler<T> = (payload) => {
      this.off(event, wrapper)
      handler(payload)
    }
    return this.on(event, wrapper)
  }

  off<T = unknown>(event: string, handler: EventHandler<T>): void {
    const set = this.handlers.get(event)
    if (!set) return
    set.delete(handler as EventHandler<never>)
    if (set.size === 0) this.handlers.delete(event)
  }

  emit<T = unknown>(event: string, payload: T): void {
    const set = this.handlers.get(event)
    if (!set) return
    // 复制一份，避免回调中增删监听导致迭代异常
    for (const handler of [...set]) {
      ;(handler as EventHandler<T>)(payload)
    }
  }

  clear(): void {
    this.handlers.clear()
  }
}

/** 全局事件总线实例 */
export const globalEventBus = new EventBus()

/** 常用事件名约定 */
export const LabelEvents = {
  /** 标注集合变更：payload = Annotation[] */
  ANNOTATIONS_CHANGED: 'label:annotations-changed',
  /** 选中标注变更：payload = string | null */
  SELECTION_CHANGED: 'label:selection-changed',
  /** 3D 相机位姿变更（供 BEV 小地图）：payload = { position, target } */
  CAMERA3D_CHANGED: 'label:camera3d-changed',
  /** 标注创建：payload = Annotation */
  ANNOTATION_CREATED: 'label:annotation-created',
  /** 标注更新：payload = Annotation */
  ANNOTATION_UPDATED: 'label:annotation-updated',
  /** 标注删除：payload = string[] */
  ANNOTATION_DELETED: 'label:annotation-deleted',
} as const
