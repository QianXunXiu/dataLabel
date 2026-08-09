/**
 * 3D 立体框编辑器
 * - 拖拽盒体：沿水平面移动
 * - 拖拽旋转手柄：绕垂直轴旋转
 * - 拖拽高度手柄：调整框体高度
 */
import * as THREE from 'three'
import type { Cuboid3D } from '@label/common/logic'
import type { SceneRenderer } from './SceneRenderer'
import type { CuboidGraphic } from './CuboidGraphic'
import { worldToLidar, lidarToWorld } from './coords'

type DragMode = 'move' | 'rotate' | 'height' | null

export interface CuboidEditorOptions {
  renderer: SceneRenderer
  /** 获取当前选中（可编辑）的图形 */
  getActiveGraphic: () => CuboidGraphic | null
  /** 拖拽过程中实时回调 */
  onLiveUpdate: (data: Cuboid3D) => void
  /** 拖拽结束提交 */
  onCommit: (data: Cuboid3D) => void
}

export class CuboidEditor {
  private opts: CuboidEditorOptions
  private mode: DragMode = null
  private origin: Cuboid3D | null = null
  private plane = new THREE.Plane()
  private canvas: HTMLCanvasElement
  private onDownBound = (e: PointerEvent) => this.onDown(e)
  private onMoveBound = (e: PointerEvent) => this.onMove(e)
  private onUpBound = () => this.onUp()
  /** 是否启用编辑交互 */
  enabled = true

  constructor(opts: CuboidEditorOptions) {
    this.opts = opts
    this.canvas = opts.renderer.getCanvas()
    this.canvas.addEventListener('pointerdown', this.onDownBound)
    window.addEventListener('pointermove', this.onMoveBound)
    window.addEventListener('pointerup', this.onUpBound)
  }

  private screenPos(e: PointerEvent): { x: number; y: number } {
    const rect = this.canvas.getBoundingClientRect()
    return { x: e.clientX - rect.left, y: e.clientY - rect.top }
  }

  private onDown(e: PointerEvent): void {
    if (!this.enabled || e.button !== 0 || this.mode) return
    const graphic = this.opts.getActiveGraphic()
    if (!graphic) return

    const pos = this.screenPos(e)
    const hit = this.opts.renderer.raycast(pos.x, pos.y, graphic.pickables(), false)
    if (!hit || hit.kind !== 'object') return

    const handle = hit.object?.userData.handle as string | undefined
    const data = graphic.current
    this.origin = { ...data }

    if (handle === 'rotate') {
      this.mode = 'rotate'
    } else if (handle === 'height') {
      this.mode = 'height'
    } else {
      this.mode = 'move'
    }
    this.opts.renderer.controls.enabled = false

    if (this.mode === 'move') {
      const world = lidarToWorld(data.position)
      // 水平面（保持当前高度移动）
      this.plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(world.x, world.y, world.z))
    } else if (this.mode === 'rotate') {
      const world = lidarToWorld(data.position)
      this.plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0, 1, 0), new THREE.Vector3(world.x, world.y, world.z))
    } else {
      // 高度编辑：过中心的竖直平面，法线取相机水平朝向
      const world = lidarToWorld(data.position)
      const cam = this.opts.renderer.camera.position
      const normal = new THREE.Vector3(cam.x - world.x, 0, cam.z - world.z)
      if (normal.lengthSq() < 1e-6) normal.set(1, 0, 0)
      normal.normalize()
      this.plane.setFromNormalAndCoplanarPoint(normal, new THREE.Vector3(world.x, world.y, world.z))
    }
  }

  private onMove(e: PointerEvent): void {
    if (!this.mode || !this.origin) return
    const graphic = this.opts.getActiveGraphic()
    if (!graphic) return

    const pos = this.screenPos(e)
    const hit = this.opts.renderer.intersectPlane(pos.x, pos.y, this.plane)
    if (!hit) return
    const next = { ...this.origin, updatedAt: Date.now() }

    if (this.mode === 'move') {
      const lidar = worldToLidar(hit)
      next.position = { x: lidar.x, y: lidar.y, z: this.origin.position.z }
    } else if (this.mode === 'rotate') {
      const center = lidarToWorld(this.origin.position)
      const dx = hit.x - center.x
      const dz = hit.z - center.z
      // 局部 +x 经 rotationY 后指向 (cosθ, 0, -sinθ)
      next.rotationY = Math.atan2(-dz, dx)
    } else if (this.mode === 'height') {
      const centerY = lidarToWorld(this.origin.position).y
      const newHeight = Math.max(0.3, (hit.y - centerY) * 2)
      next.dimensions = { ...this.origin.dimensions, z: newHeight }
    }

    graphic.update(next)
    this.opts.onLiveUpdate(next)
  }

  private onUp(): void {
    if (!this.mode) return
    const graphic = this.opts.getActiveGraphic()
    this.mode = null
    this.origin = null
    this.opts.renderer.controls.enabled = true
    if (graphic) this.opts.onCommit(graphic.current)
  }

  destroy(): void {
    this.canvas.removeEventListener('pointerdown', this.onDownBound)
    window.removeEventListener('pointermove', this.onMoveBound)
    window.removeEventListener('pointerup', this.onUpBound)
  }
}
