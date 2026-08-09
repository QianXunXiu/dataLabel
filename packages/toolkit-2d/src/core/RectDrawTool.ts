/**
 * 2D 画框工具
 * 在图像上按下拖拽绘制新矩形，松开后产出 Rect2D 数据。
 */
import { Group, Rect as LeaferRect, PointerEvent } from 'leafer-ui'
import type { Rect2D } from '@label/common/logic'
import { uid, clamp } from '@label/common/logic'

export interface RectDrawOptions {
  /** 视口组，临时图形挂载于此 */
  viewport: Group
  /** leafer 根，用于全局 move/up 监听 */
  root: {
    on: (t: string, fn: (e: PointerEvent) => void) => void
    off: (t: string, fn: (e: PointerEvent) => void) => void
  }
  /** 图像尺寸，用于裁剪到图像边界内 */
  getImageSize: () => { width: number; height: number }
  /** 当前视口缩放 */
  getScale: () => number
  /** 默认类别 */
  getClassName: () => string
  /** 最小有效尺寸（像素），小于该值视为误触取消 */
  minSize?: number
  /** 绘制完成回调 */
  onCreated: (rect: Rect2D) => void
}

export class RectDrawTool {
  private opts: RectDrawOptions
  private preview: LeaferRect | null = null
  private drawing = false
  private start = { x: 0, y: 0 }
  private offMove: (() => void) | null = null
  private offUp: (() => void) | null = null
  /** 工具是否激活 */
  enabled = false

  constructor(opts: RectDrawOptions) {
    this.opts = opts
    this.viewportDown = this.viewportDown.bind(this)
    opts.viewport.on(PointerEvent.DOWN, this.viewportDown as never)
  }

  setEnabled(v: boolean): void {
    this.enabled = v
    if (!v) this.cancel()
  }

  private get viewport(): Group {
    return this.opts.viewport
  }

  private viewportDown(e: PointerEvent): void {
    if (!this.enabled || !e.left) return
    e.stop()
    const size = this.opts.getImageSize()
    if (size.width <= 0 || size.height <= 0) return
    const p = e.getInnerPoint(this.viewport as never)
    this.start = {
      x: clamp(p.x, 0, size.width),
      y: clamp(p.y, 0, size.height),
    }
    this.drawing = true
    this.preview = new LeaferRect({
      stroke: '#ffffff',
      strokeWidth: Math.max(0.5, 1.5 / this.opts.getScale()),
      dashPattern: [6, 4],
      fill: 'rgba(255,255,255,0.08)',
    })
    this.preview.x = this.start.x
    this.preview.y = this.start.y
    this.preview.width = 0
    this.preview.height = 0
    this.viewport.add(this.preview)

    const onMove = (ev: PointerEvent) => {
      if (!this.drawing || !this.preview) return
      const q = ev.getInnerPoint(this.viewport as never)
      const ex = clamp(q.x, 0, size.width)
      const ey = clamp(q.y, 0, size.height)
      this.preview.x = Math.min(this.start.x, ex)
      this.preview.y = Math.min(this.start.y, ey)
      this.preview.width = Math.abs(ex - this.start.x)
      this.preview.height = Math.abs(ey - this.start.y)
    }
    const onUp = (ev: PointerEvent) => {
      if (!this.drawing) return
      this.drawing = false
      const q = ev.getInnerPoint(this.viewport as never)
      const ex = clamp(q.x, 0, size.width)
      const ey = clamp(q.y, 0, size.height)
      const x = Math.min(this.start.x, ex)
      const y = Math.min(this.start.y, ey)
      const width = Math.abs(ex - this.start.x)
      const height = Math.abs(ey - this.start.y)
      this.removePreview()
      const min = this.opts.minSize ?? 4
      if (width >= min && height >= min) {
        this.opts.onCreated({
          id: uid('rect'),
          type: 'rect-2d',
          className: this.opts.getClassName(),
          x: Math.round(x),
          y: Math.round(y),
          width: Math.round(width),
          height: Math.round(height),
          createdAt: Date.now(),
        })
      }
      this.cleanup(onMove, onUp)
    }
    this.opts.root.on('pointer.move', onMove)
    this.opts.root.on('pointer.up', onUp)
    this.offMove = () => this.opts.root.off('pointer.move', onMove)
    this.offUp = () => this.opts.root.off('pointer.up', onUp)
  }

  private removePreview(): void {
    if (this.preview) {
      this.preview.destroy()
      this.preview = null
    }
  }

  private cleanup(onMove: (e: PointerEvent) => void, onUp: (e: PointerEvent) => void): void {
    this.opts.root.off('pointer.move', onMove)
    this.opts.root.off('pointer.up', onUp)
    this.offMove = null
    this.offUp = null
  }

  private cancel(): void {
    this.drawing = false
    this.removePreview()
  }

  destroy(): void {
    this.cancel()
    this.offMove?.()
    this.offUp?.()
    this.opts.viewport.off(PointerEvent.DOWN, this.viewportDown as never)
  }
}
