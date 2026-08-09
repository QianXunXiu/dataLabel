/**
 * 2D 图像画布封装（基于 leafer-ui）
 * - 图像加载与自适应居中
 * - 视口缩放/平移（手动管理变换，保证像素坐标换算精确）
 * - 指针事件与屏幕/图像坐标互转
 */
import { Leafer, Group, Image as LeaferImage, Rect as LeaferRect, PointerEvent, ImageEvent } from 'leafer-ui'
import { clamp } from '@label/common/logic'

export type CanvasPointerHandler = (e: { x: number; y: number; worldX: number; worldY: number; button: number; event: PointerEvent }) => void

export interface ImageCanvasOptions {
  container: HTMLElement
  /** 背景色 */
  background?: string
  minZoom?: number
  maxZoom?: number
}

interface PointerHandlers {
  down: Set<CanvasPointerHandler>
  move: Set<CanvasPointerHandler>
  up: Set<CanvasPointerHandler>
}

export class ImageCanvas {
  readonly leafer: Leafer
  /** 所有图像内容都挂在这个组上，缩放平移只改它的变换 */
  readonly viewport: Group
  private container: HTMLElement
  private imageEl: LeaferImage | null = null
  private frameEl: LeaferRect | null = null
  private minZoom: number
  private maxZoom: number
  private scale = 1
  private offsetX = 0
  private offsetY = 0
  private imgWidth = 0
  private imgHeight = 0
  private imageReady = false
  private handlers: PointerHandlers = { down: new Set(), move: new Set(), up: new Set() }
  private zoomListeners = new Set<(scale: number) => void>()
  private onWheelBound = (e: WheelEvent) => this.onWheel(e)
  /** 预览层：用于展示 3D 框投影等临时图形 */
  readonly previewLayer: Group = new Group()
  private previewRect: LeaferRect | null = null

  constructor(options: ImageCanvasOptions) {
    this.container = options.container
    this.minZoom = options.minZoom ?? 0.05
    this.maxZoom = options.maxZoom ?? 32
    this.leafer = new Leafer({
      view: this.container,
      fill: options.background ?? '#17171c',
      wheel: { disabled: true },
    })
    this.viewport = new Group()
    this.leafer.add(this.viewport)
    this.viewport.add(this.previewLayer)

    this.leafer.on(PointerEvent.DOWN, (e: PointerEvent) => this.dispatch('down', e))
    this.leafer.on(PointerEvent.MOVE, (e: PointerEvent) => this.dispatch('move', e))
    this.leafer.on(PointerEvent.UP, (e: PointerEvent) => this.dispatch('up', e))
    this.container.addEventListener('wheel', this.onWheelBound, { passive: false })
  }

  /** 加载图像，返回图像原始宽高 */
  setImage(url: string): Promise<{ width: number; height: number }> {
    return new Promise((resolve, reject) => {
      this.clearImage()
      const img = new LeaferImage({ url })
      img.once(ImageEvent.LOADED, () => {
        this.imgWidth = img.width ?? 0
        this.imgHeight = img.height ?? 0
        this.imageEl = img
        this.frameEl = new LeaferRect({
          x: -1,
          y: -1,
          width: this.imgWidth + 2,
          height: this.imgHeight + 2,
          stroke: 'rgba(255,255,255,0.25)',
          strokeWidth: 2,
        })
        this.viewport.add(this.frameEl)
        this.imageReady = true
        this.fit()
        resolve({ width: this.imgWidth, height: this.imgHeight })
      })
      img.once(ImageEvent.ERROR, () => reject(new Error(`图像加载失败: ${url}`)))
      this.viewport.add(img)
    })
  }

  private clearImage(): void {
    if (this.imageEl) {
      this.imageEl.destroy()
      this.imageEl = null
    }
    if (this.frameEl) {
      this.frameEl.destroy()
      this.frameEl = null
    }
    this.imageReady = false
    this.imgWidth = 0
    this.imgHeight = 0
  }

  get imageSize(): { width: number; height: number } {
    return { width: this.imgWidth, height: this.imgHeight }
  }

  get isReady(): boolean {
    return this.imageReady
  }

  get zoom(): number {
    return this.scale
  }

  /** 自适应居中显示整张图 */
  fit(): void {
    const cw = this.container.clientWidth
    const ch = this.container.clientHeight
    if (!this.imageReady || cw === 0 || ch === 0) return
    const s = Math.min(cw / this.imgWidth, ch / this.imgHeight) * 0.95
    this.scale = clamp(s, this.minZoom, this.maxZoom)
    this.offsetX = (cw - this.imgWidth * this.scale) / 2
    this.offsetY = (ch - this.imgHeight * this.scale) / 2
    this.applyViewport()
  }

  /** 1:1 居中 */
  reset(): void {
    const cw = this.container.clientWidth
    const ch = this.container.clientHeight
    if (!this.imageReady) return
    this.scale = 1
    this.offsetX = (cw - this.imgWidth) / 2
    this.offsetY = (ch - this.imgHeight) / 2
    this.applyViewport()
  }

  zoomIn(): void {
    this.zoomAtCenter(1.25)
  }

  zoomOut(): void {
    this.zoomAtCenter(1 / 1.25)
  }

  private zoomAtCenter(factor: number): void {
    const cx = this.container.clientWidth / 2
    const cy = this.container.clientHeight / 2
    this.zoomAtPoint(factor, cx, cy)
  }

  /** 以屏幕坐标 (cx, cy) 为中心缩放 */
  zoomAtPoint(factor: number, cx: number, cy: number): void {
    const next = clamp(this.scale * factor, this.minZoom, this.maxZoom)
    if (next === this.scale) return
    const k = next / this.scale
    this.offsetX = cx - (cx - this.offsetX) * k
    this.offsetY = cy - (cy - this.offsetY) * k
    this.scale = next
    this.applyViewport()
  }

  panBy(dx: number, dy: number): void {
    this.offsetX += dx
    this.offsetY += dy
    this.applyViewport()
  }

  private applyViewport(): void {
    this.viewport.x = this.offsetX
    this.viewport.y = this.offsetY
    this.viewport.scale = this.scale
    for (const fn of this.zoomListeners) fn(this.scale)
  }

  private onWheel(e: WheelEvent): void {
    e.preventDefault()
    const rect = this.container.getBoundingClientRect()
    const cx = e.clientX - rect.left
    const cy = e.clientY - rect.top
    const factor = e.deltaY > 0 ? 1 / 1.12 : 1.12
    this.zoomAtPoint(factor, cx, cy)
  }

  /** 屏幕坐标（相对容器）→ 图像像素坐标 */
  toWorld(screenX: number, screenY: number): { x: number; y: number } {
    return {
      x: (screenX - this.offsetX) / this.scale,
      y: (screenY - this.offsetY) / this.scale,
    }
  }

  /** 图像像素坐标 → 屏幕坐标（相对容器） */
  toScreen(worldX: number, worldY: number): { x: number; y: number } {
    return {
      x: worldX * this.scale + this.offsetX,
      y: worldY * this.scale + this.offsetY,
    }
  }

  private dispatch(type: keyof PointerHandlers, e: PointerEvent): void {
    const rect = this.container.getBoundingClientRect()
    const page = e.getPagePoint()
    const sx = page.x - (rect.left + (typeof window !== 'undefined' ? window.scrollX : 0))
    const sy = page.y - (rect.top + (typeof window !== 'undefined' ? window.scrollY : 0))
    const world = this.toWorld(sx, sy)
    const payload = {
      x: sx,
      y: sy,
      worldX: world.x,
      worldY: world.y,
      button: e.left ? 0 : e.right ? 2 : 1,
      event: e,
    }
    for (const fn of this.handlers[type]) fn(payload)
  }

  on(type: 'down' | 'move' | 'up', handler: CanvasPointerHandler): () => void {
    this.handlers[type].add(handler)
    return () => this.handlers[type].delete(handler)
  }

  onZoom(handler: (scale: number) => void): () => void {
    this.zoomListeners.add(handler)
    return () => this.zoomListeners.delete(handler)
  }

  /** 在 viewport 上挂载自定义图形（标注层） */
  addLayer(el: unknown): void {
    this.viewport.add(el as never)
  }

  /**
   * 在预览层显示一个虚线矩形，用于展示 3D 框投影到图像的结果。
   * 坐标为图像像素坐标。
   */
  showProjectionPreview(rect: { x: number; y: number; width: number; height: number }, color = '#ffd166'): void {
    this.clearProjectionPreview()
    this.previewRect = new LeaferRect({
      x: rect.x,
      y: rect.y,
      width: rect.width,
      height: rect.height,
      stroke: color,
      strokeWidth: 2,
      dashPattern: [8, 5],
      fill: 'rgba(255, 209, 102, 0.08)',
    })
    this.previewLayer.add(this.previewRect)
  }

  /** 清除投影预览 */
  clearProjectionPreview(): void {
    if (this.previewRect) {
      this.previewRect.destroy()
      this.previewRect = null
    }
  }

  destroy(): void {
    this.clearProjectionPreview()
    this.container.removeEventListener('wheel', this.onWheelBound)
    this.handlers.down.clear()
    this.handlers.move.clear()
    this.handlers.up.clear()
    this.zoomListeners.clear()
    this.leafer.destroy()
  }
}
