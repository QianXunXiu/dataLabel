/**
 * 3D 立体框放置工具
 * 激活后在点云（或地面）上点击即可在落点处生成一个默认尺寸的立体框。
 */
import * as THREE from 'three'
import type { Cuboid3D } from '@label/common/logic'
import { uid, CUBOID_DEFAULT_DIMENSIONS } from '@label/common/logic'
import type { SceneRenderer } from './SceneRenderer'
import { worldToLidar } from './coords'

export interface CuboidPlaceOptions {
  renderer: SceneRenderer
  /** 默认类别 */
  getClassName: () => string
  /** 生成回调 */
  onCreated: (cuboid: Cuboid3D) => void
}

export class CuboidPlaceTool {
  private opts: CuboidPlaceOptions
  private canvas: HTMLCanvasElement
  private downPos = { x: 0, y: 0 }
  private onDownBound = (e: PointerEvent) => this.onDown(e)
  private onUpBound = (e: PointerEvent) => this.onUp(e)
  /** 工具是否激活 */
  enabled = false

  constructor(opts: CuboidPlaceOptions) {
    this.opts = opts
    this.canvas = opts.renderer.getCanvas()
    this.canvas.addEventListener('pointerdown', this.onDownBound)
    this.canvas.addEventListener('pointerup', this.onUpBound)
  }

  setEnabled(v: boolean): void {
    this.enabled = v
  }

  private screenPos(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  private onDown(e: PointerEvent): void {
    if (!this.enabled) return
    this.downPos = this.screenPos(e)
  }

  private onUp(e: PointerEvent): void {
    if (!this.enabled || e.button !== 0) return
    // 避免与拖拽视角混淆：只在近似原位抬起时才放置
    const up = this.screenPos(e)
    const dist = Math.hypot(up.x - this.downPos.x, up.y - this.downPos.y)
    if (dist > 5) return

    const hit = this.opts.renderer.raycast(up.x, up.y, [], true)
    if (!hit) return
    const lidar = worldToLidar(hit.point)

    this.opts.onCreated({
      id: uid('cuboid'),
      type: 'cuboid-3d',
      className: this.opts.getClassName(),
      position: { x: lidar.x, y: lidar.y, z: lidar.z + CUBOID_DEFAULT_DIMENSIONS.z / 2 },
      dimensions: { ...CUBOID_DEFAULT_DIMENSIONS },
      rotationY: 0,
      createdAt: Date.now(),
    })
  }

  destroy(): void {
    this.canvas.removeEventListener('pointerdown', this.onDownBound)
    this.canvas.removeEventListener('pointerup', this.onUpBound)
  }
}
