/**
 * 3D 场景渲染器（基于 three.js）
 * - WebGL 渲染、透视相机、轨道控制器
 * - 地面网格与坐标轴
 * - 点云加载（PCD/BIN）
 * - 射线拾取（点云点、立方体框）
 * - 相机位姿变更通知（供 BEV 小地图联动）
 */
import * as THREE from 'three'
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js'
import { PCDLoader } from 'three/examples/jsm/loaders/PCDLoader.js'
import type { PointCloudSource } from '@label/common/logic'
import { POINT_CLOUD_DEFAULTS } from '@label/common/logic'

export interface SceneRendererOptions {
  container: HTMLElement
  background?: number | string
  /** 地面网格尺寸（米），默认 100 */
  gridSize?: number
  /** 相机位姿变更回调（世界坐标） */
  onCameraChange?: (position: { x: number; y: number; z: number }, target: { x: number; y: number; z: number }) => void
}

export interface RaycastResult {
  /** 命中的对象类型 */
  kind: 'point' | 'object'
  /** 命中点（世界坐标） */
  point: { x: number; y: number; z: number }
  /** 命中对象（object 类型时为 mesh） */
  object?: THREE.Object3D
  /** 命中点索引（point 类型） */
  index?: number
}

export class SceneRenderer {
  readonly renderer: THREE.WebGLRenderer
  readonly scene: THREE.Scene
  readonly camera: THREE.PerspectiveCamera
  readonly controls: OrbitControls
  /** 标注与辅助对象的挂载层 */
  readonly overlay: THREE.Group
  private container: HTMLElement
  private points: THREE.Points | null = null
  private grid: THREE.GridHelper | null = null
  private axes: THREE.AxesHelper | null = null
  private raycaster = new THREE.Raycaster()
  private disposed = false
  private onCameraChange?: SceneRendererOptions['onCameraChange']
  private resizeObserver: ResizeObserver | null = null
  private frameId = 0

  constructor(options: SceneRendererOptions) {
    this.container = options.container
    this.onCameraChange = options.onCameraChange

    const width = this.container.clientWidth || 1
    const height = this.container.clientHeight || 1

    this.renderer = new THREE.WebGLRenderer({ antialias: true })
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2))
    this.renderer.setSize(width, height)
    this.container.appendChild(this.renderer.domElement)

    this.scene = new THREE.Scene()
    this.scene.background = new THREE.Color(options.background ?? '#17171c')

    this.camera = new THREE.PerspectiveCamera(55, width / height, 0.1, 2000)
    // 默认俯视 3D 场景
    this.camera.position.set(18, 18, 18)

    this.controls = new OrbitControls(this.camera, this.renderer.domElement)
    this.controls.enableDamping = true
    this.controls.dampingFactor = 0.15
    this.controls.maxPolarAngle = Math.PI / 2 + 0.02
    this.controls.minDistance = 1
    this.controls.maxDistance = 400
    this.controls.addEventListener('change', () => {
      this.onCameraChange?.(
        { x: this.camera.position.x, y: this.camera.position.y, z: this.camera.position.z },
        { x: this.controls.target.x, y: this.controls.target.y, z: this.controls.target.z },
      )
    })

    this.overlay = new THREE.Group()
    this.scene.add(this.overlay)

    this.setupHelpers(options.gridSize ?? 100)

    // 点拾取阈值
    this.raycaster.params.Points = { threshold: 0.12 }

    this.resizeObserver = new ResizeObserver(() => this.resize())
    this.resizeObserver.observe(this.container)

    const animate = () => {
      if (this.disposed) return
      this.frameId = requestAnimationFrame(animate)
      this.controls.update()
      this.renderer.render(this.scene, this.camera)
    }
    animate()
  }

  private setupHelpers(gridSize: number): void {
    this.grid = new THREE.GridHelper(gridSize, gridSize, 0x4a4a55, 0x2c2c34)
    ;(this.grid.material as THREE.Material).transparent = true
    ;(this.grid.material as THREE.Material).opacity = 0.6
    this.scene.add(this.grid)

    // 坐标轴：LiDAR 语义（x 前=红，y 左=绿，z 上=蓝）映射到世界坐标
    this.axes = new THREE.AxesHelper(3)
    this.axes.position.set(0, 0.01, 0)
    this.scene.add(this.axes)
  }

  private resize(): void {
    const width = this.container.clientWidth
    const height = this.container.clientHeight
    if (width === 0 || height === 0) return
    this.camera.aspect = width / height
    this.camera.updateProjectionMatrix()
    this.renderer.setSize(width, height)
  }

  /** 清空当前点云 */
  clearPointCloud(): void {
    if (this.points) {
      this.scene.remove(this.points)
      this.points.geometry.dispose()
      ;(this.points.material as THREE.Material).dispose()
      this.points = null
    }
  }

  /**
   * 加载点云。pcd 走 PCDLoader，bin 走原生 float32 解析；
   * 两者统一转换为世界坐标（x 前→x，z 上→y，y 左→-z）。
   */
  async loadPointCloud(source: PointCloudSource, options?: { pointSize?: number; maxRange?: number }): Promise<void> {
    this.clearPointCloud()
    const maxRange = options?.maxRange ?? POINT_CLOUD_DEFAULTS.maxRange
    const geometry =
      source.format === 'pcd'
        ? await this.loadPcdGeometry(source.url, maxRange)
        : await this.loadBinGeometry(source, maxRange)

    // 按高度（世界 Y）着色
    const positionAttr = geometry.getAttribute('position')
    const count = positionAttr.count
    const colors = new Float32Array(count * 3)
    const low = new THREE.Color(POINT_CLOUD_DEFAULTS.rampLow)
    const high = new THREE.Color(POINT_CLOUD_DEFAULTS.rampHigh)
    for (let i = 0; i < count; i++) {
      const h = positionAttr.getY(i)
      const t = THREE.MathUtils.clamp((h + 2) / 6, 0, 1)
      const c = low.clone().lerp(high, t)
      colors[i * 3] = c.r
      colors[i * 3 + 1] = c.g
      colors[i * 3 + 2] = c.b
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3))

    const material = new THREE.PointsMaterial({
      size: options?.pointSize ?? POINT_CLOUD_DEFAULTS.pointSize,
      vertexColors: true,
      sizeAttenuation: true,
    })
    this.points = new THREE.Points(geometry, material)
    this.scene.add(this.points)
  }

  /** 加载 PCD 并转换为世界坐标几何体（PCD 内为 LiDAR 坐标） */
  private async loadPcdGeometry(url: string, maxRange: number): Promise<THREE.BufferGeometry> {
    const loader = new PCDLoader()
    const obj = (await loader.loadAsync(url)) as THREE.Points
    const src = obj.geometry.getAttribute('position')
    const count = src.count
    const positions = new Float32Array(count * 3)
    let written = 0
    for (let i = 0; i < count; i++) {
      const lx = src.getX(i)
      const ly = src.getY(i)
      const lz = src.getZ(i)
      if (!Number.isFinite(lx) || !Number.isFinite(ly) || !Number.isFinite(lz)) continue
      if (lx * lx + ly * ly > maxRange * maxRange) continue
      positions[written * 3] = lx
      positions[written * 3 + 1] = lz
      positions[written * 3 + 2] = -ly
      written += 1
    }
    obj.geometry.dispose()
    ;(obj.material as THREE.Material).dispose()
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions.slice(0, written * 3), 3))
    return geometry
  }

  /** 解析 KITTI 风格 .bin 点云：每 pointSize 个 float32 为一组，取前 3 个作为 xyz */
  private async loadBinGeometry(source: PointCloudSource, maxRange: number): Promise<THREE.BufferGeometry> {
    const response = await fetch(source.url)
    if (!response.ok) throw new Error(`点云加载失败: ${response.status} ${source.url}`)
    const buffer = await response.arrayBuffer()
    const pointSize = source.pointSize ?? 4
    const raw = new Float32Array(buffer)
    const count = Math.floor(raw.length / pointSize)

    // LiDAR(x,y,z) → 世界(x, z, -y)
    const positions = new Float32Array(count * 3)
    let written = 0
    for (let i = 0; i < count; i++) {
      const x = raw[i * pointSize]
      const y = raw[i * pointSize + 1]
      const z = raw[i * pointSize + 2]
      if (!Number.isFinite(x) || !Number.isFinite(y) || !Number.isFinite(z)) continue
      if (x * x + y * y > maxRange * maxRange) continue
      positions[written * 3] = x
      positions[written * 3 + 1] = z
      positions[written * 3 + 2] = -y
      written += 1
    }
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions.slice(0, written * 3), 3))
    return geometry
  }

  /**
   * 射线拾取。objects 参与对象拾取；pointsEnabled 控制是否拾取点云点。
   * screenX/screenY 为相对容器的像素坐标。
   */
  raycast(screenX: number, screenY: number, objects: THREE.Object3D[], pointsEnabled = true): RaycastResult | null {
    const rect = this.renderer.domElement.getBoundingClientRect()
    const ndc = new THREE.Vector2(
      ((screenX - rect.left) / rect.width) * 2 - 1,
      -((screenY - rect.top) / rect.height) * 2 + 1,
    )
    this.raycaster.setFromCamera(ndc, this.camera)

    if (objects.length > 0) {
      const hits = this.raycaster.intersectObjects(objects, true)
      if (hits.length > 0) {
        const hit = hits[0]
        return { kind: 'object', point: { x: hit.point.x, y: hit.point.y, z: hit.point.z }, object: hit.object }
      }
    }
    if (pointsEnabled && this.points) {
      const hits = this.raycaster.intersectObject(this.points, false)
      if (hits.length > 0) {
        const hit = hits[0]
        return {
          kind: 'point',
          point: { x: hit.point.x, y: hit.point.y, z: hit.point.z },
          index: hit.index,
        }
      }
    }
    return null
  }

  /** 将屏幕坐标射线与指定平面求交，返回世界坐标交点 */
  intersectPlane(screenX: number, screenY: number, plane: THREE.Plane): { x: number; y: number; z: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect()
    const ndc = new THREE.Vector2(
      ((screenX - rect.left) / rect.width) * 2 - 1,
      -((screenY - rect.top) / rect.height) * 2 + 1,
    )
    this.raycaster.setFromCamera(ndc, this.camera)
    const target = new THREE.Vector3()
    const hit = this.raycaster.ray.intersectPlane(plane, target)
    return hit ? { x: target.x, y: target.y, z: target.z } : null
  }

  /** 将场景聚焦到指定世界坐标 */
  focusOn(position: { x: number; y: number; z: number }, distance = 12): void {
    this.controls.target.set(position.x, position.y, position.z)
    const dir = this.camera.position.clone().sub(this.controls.target).normalize()
    this.camera.position.copy(this.controls.target.clone().add(dir.multiplyScalar(distance)))
  }

  /** 复位视角（俯视全局） */
  resetView(): void {
    this.controls.target.set(0, 0, 0)
    this.camera.position.set(18, 18, 18)
  }

  getCanvas(): HTMLCanvasElement {
    return this.renderer.domElement
  }

  dispose(): void {
    this.disposed = true
    cancelAnimationFrame(this.frameId)
    this.resizeObserver?.disconnect()
    this.controls.dispose()
    this.clearPointCloud()
    this.renderer.dispose()
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement)
    }
  }
}
