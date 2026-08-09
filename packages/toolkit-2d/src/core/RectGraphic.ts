/**
 * 2D 矩形标注图形视图
 * - 数据驱动渲染（Rect2D → leafer 图形）
 * - 选中态、整体拖拽移动、8 控制点缩放调整
 */
import { Group, Rect as LeaferRect, Text, PointerEvent } from 'leafer-ui'
import type { Rect2D } from '@label/common/logic'
import { classColor } from '@label/common/logic'

export type HandleDir = 'nw' | 'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w'

const HANDLE_DIRS: HandleDir[] = ['nw', 'n', 'ne', 'e', 'se', 's', 'sw', 'w']

export interface RectGraphicOptions {
  data: Rect2D
  /** 视口组（图形挂载位置，坐标系=图像像素） */
  viewport: Group
  /** leafer 根（用于拖拽时的全局 move/up 监听） */
  root: { on: (t: string, fn: (e: PointerEvent) => void) => void; off: (t: string, fn: (e: PointerEvent) => void) => void }
  /** 获取当前视口缩放（用于控制点尺寸补偿） */
  getScale: () => number
  /** 编辑结束提交新数据 */
  onCommit: (rect: Rect2D) => void
  /** 点击选中 */
  onSelect: (id: string) => void
}

export class RectGraphic {
  readonly group: Group
  private body: LeaferRect
  private label: Text
  private handles = new Map<HandleDir, LeaferRect>()
  private data: Rect2D
  private opts: RectGraphicOptions
  private selected = false
  private dragging = false

  constructor(opts: RectGraphicOptions) {
    this.opts = opts
    this.data = { ...opts.data }
    this.group = new Group({ draggable: false })
    this.body = new LeaferRect({ fill: 'transparent', stroke: '#fff', strokeWidth: 2, cursor: 'move' })
    this.label = new Text({ fontSize: 12, fill: '#fff', padding: 2, hitChildren: false })
    this.group.add(this.body)
    this.group.add(this.label)
    for (const dir of HANDLE_DIRS) {
      const h = new LeaferRect({
        fill: '#ffffff',
        stroke: '#000000',
        strokeWidth: 1,
        visible: false,
        cursor: dir === 'n' || dir === 's' ? 'ns-resize' : dir === 'e' || dir === 'w' ? 'ew-resize' : 'nwse-resize',
      })
      this.handles.set(dir, h)
      this.group.add(h)
      this.bindHandleEvents(dir, h)
    }
    this.bindBodyEvents()
    this.opts.viewport.add(this.group)
    this.render()
  }

  get id(): string {
    return this.data.id
  }

  get current(): Rect2D {
    return { ...this.data }
  }

  update(data: Rect2D): void {
    this.data = { ...data }
    this.render()
  }

  setSelected(v: boolean): void {
    this.selected = v
    this.render()
  }

  private color(): string {
    return classColor(this.data.className)
  }

  private handleSize(): number {
    return Math.max(4, 8 / this.opts.getScale())
  }

  private render(): void {
    const { x, y, width, height, className } = this.data
    const color = this.color()
    this.body.x = x
    this.body.y = y
    this.body.width = Math.max(width, 1)
    this.body.height = Math.max(height, 1)
    this.body.stroke = color
    this.body.fill = this.selected ? `${color}33` : `${color}1a`
    this.body.strokeWidth = this.selected ? 2.5 : 2

    this.label.text = className
    this.label.x = x
    this.label.y = Math.max(y - 18 / Math.max(this.opts.getScale(), 0.01), 0)
    this.label.fill = color
    this.label.fontSize = Math.max(8, 13 / this.opts.getScale())
    this.label.visible = this.selected || true

    const hs = this.handleSize()
    const cx = x + width / 2
    const cy = y + height / 2
    const pos: Record<HandleDir, { hx: number; hy: number }> = {
      nw: { hx: x, hy: y },
      n: { hx: cx, hy: y },
      ne: { hx: x + width, hy: y },
      e: { hx: x + width, hy: cy },
      se: { hx: x + width, hy: y + height },
      s: { hx: cx, hy: y + height },
      sw: { hx: x, hy: y + height },
      w: { hx: x, hy: cy },
    }
    for (const [dir, h] of this.handles) {
      h.visible = this.selected
      h.width = hs
      h.height = hs
      h.strokeWidth = Math.max(0.5, 1 / this.opts.getScale())
      h.x = pos[dir].hx - hs / 2
      h.y = pos[dir].hy - hs / 2
    }
  }

  private toImagePoint(e: PointerEvent): { x: number; y: number } {
    // 事件世界坐标（leafer 根坐标）→ viewport 内部坐标（图像像素）
    const p = e.getInnerPoint(this.opts.viewport as never)
    return { x: p.x, y: p.y }
  }

  private bindBodyEvents(): void {
    this.body.on(PointerEvent.DOWN, (e: PointerEvent) => {
      if (!e.left) return
      e.stop()
      this.opts.onSelect(this.data.id)
      if (!this.selected) return
      const start = this.toImagePoint(e)
      const origin = { ...this.data }
      this.dragging = true
      const onMove = (ev: PointerEvent) => {
        if (!this.dragging) return
        const p = this.toImagePoint(ev)
        this.data = { ...origin, x: origin.x + (p.x - start.x), y: origin.y + (p.y - start.y) }
        this.render()
      }
      const onUp = () => {
        if (!this.dragging) return
        this.dragging = false
        this.opts.root.off('pointer.move', onMove)
        this.opts.root.off('pointer.up', onUp)
        this.opts.onCommit({ ...this.data, updatedAt: Date.now() })
      }
      this.opts.root.on('pointer.move', onMove)
      this.opts.root.on('pointer.up', onUp)
    })
  }

  private bindHandleEvents(dir: HandleDir, handle: LeaferRect): void {
    handle.on(PointerEvent.DOWN, (e: PointerEvent) => {
      if (!e.left || !this.selected) return
      e.stop()
      const start = this.toImagePoint(e)
      const origin = { ...this.data }
      const onMove = (ev: PointerEvent) => {
        const p = this.toImagePoint(ev)
        const dx = p.x - start.x
        const dy = p.y - start.y
        let { x, y, width, height } = origin
        if (dir.includes('w')) {
          x = origin.x + dx
          width = origin.width - dx
        }
        if (dir.includes('e')) width = origin.width + dx
        if (dir.includes('n')) {
          y = origin.y + dy
          height = origin.height - dy
        }
        if (dir.includes('s')) height = origin.height + dy
        // 归一化负宽高
        if (width < 0) {
          x += width
          width = -width
        }
        if (height < 0) {
          y += height
          height = -height
        }
        this.data = { ...origin, x, y, width: Math.max(width, 1), height: Math.max(height, 1) }
        this.render()
      }
      const onUp = () => {
        this.opts.root.off('pointer.move', onMove)
        this.opts.root.off('pointer.up', onUp)
        this.opts.onCommit({ ...this.data, updatedAt: Date.now() })
      }
      this.opts.root.on('pointer.move', onMove)
      this.opts.root.on('pointer.up', onUp)
    })
  }

  destroy(): void {
    this.group.destroy()
  }
}
