/**
 * 3D 立体框图形视图
 * - Cuboid3D 数据 → three.js 网格 + 线框
 * - 朝向箭头（车头方向）
 * - 选中态高亮与编辑手柄（旋转手柄、高度手柄）
 */
import * as THREE from 'three'
import type { Cuboid3D } from '@label/common/logic'
import { classColor } from '@label/common/logic'
import { lidarToWorld } from './coords'

export interface CuboidGraphicOptions {
  data: Cuboid3D
  parent: THREE.Group
}

export class CuboidGraphic {
  readonly group: THREE.Group
  /** 用于射线拾取的半透明盒体 */
  readonly pickMesh: THREE.Mesh
  /** 边缘线框 */
  readonly edges: THREE.LineSegments
  /** 朝向箭头线段 */
  readonly headingLine: THREE.Line
  /** 旋转手柄（盒体前方） */
  readonly rotateHandle: THREE.Mesh
  /** 高度手柄（盒体顶部中心） */
  readonly heightHandle: THREE.Mesh

  private data: Cuboid3D
  private boxGeometry: THREE.BoxGeometry | null = null
  private edgeGeometry: THREE.EdgesGeometry | null = null
  private headingGeometry: THREE.BufferGeometry | null = null
  private fillMaterial: THREE.MeshBasicMaterial
  private edgeMaterial: THREE.LineBasicMaterial
  private selected = false
  private handlesVisible = false

  constructor(options: CuboidGraphicOptions) {
    this.data = { ...options.data }
    this.group = new THREE.Group()
    this.group.name = this.data.id

    this.fillMaterial = new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
      side: THREE.DoubleSide,
    })
    this.pickMesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), this.fillMaterial)
    this.pickMesh.userData.annotationId = this.data.id

    this.edgeMaterial = new THREE.LineBasicMaterial({ transparent: true, opacity: 0.9 })
    this.edges = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.BoxGeometry(1, 1, 1)), this.edgeMaterial)

    this.headingGeometry = new THREE.BufferGeometry()
    this.headingLine = new THREE.Line(this.headingGeometry, new THREE.LineBasicMaterial({ color: 0xffffff }))

    const handleGeo = new THREE.SphereGeometry(0.16, 12, 12)
    this.rotateHandle = new THREE.Mesh(
      handleGeo,
      new THREE.MeshBasicMaterial({ color: 0xffd166, depthTest: false, transparent: true }),
    )
    this.rotateHandle.renderOrder = 999
    this.rotateHandle.userData.annotationId = this.data.id
    this.rotateHandle.userData.handle = 'rotate'

    this.heightHandle = new THREE.Mesh(
      handleGeo.clone(),
      new THREE.MeshBasicMaterial({ color: 0x66d9ff, depthTest: false, transparent: true }),
    )
    this.heightHandle.renderOrder = 999
    this.heightHandle.userData.annotationId = this.data.id
    this.heightHandle.userData.handle = 'height'

    this.rotateHandle.visible = false
    this.heightHandle.visible = false

    this.group.add(this.pickMesh)
    this.group.add(this.edges)
    this.group.add(this.headingLine)
    this.group.add(this.rotateHandle)
    this.group.add(this.heightHandle)

    options.parent.add(this.group)
    this.render()
  }

  get id(): string {
    return this.data.id
  }

  get current(): Cuboid3D {
    return { ...this.data }
  }

  update(data: Cuboid3D): void {
    this.data = { ...data }
    this.render()
  }

  setSelected(v: boolean): void {
    this.selected = v
    this.render()
  }

  showHandles(v: boolean): void {
    this.handlesVisible = v
    this.rotateHandle.visible = v
    this.heightHandle.visible = v
    if (v) this.render()
  }

  private color(): string {
    return classColor(this.data.className)
  }

  private render(): void {
    const { position, dimensions, rotationY } = this.data
    const world = lidarToWorld(position)
    this.group.position.set(world.x, world.y, world.z)
    this.group.rotation.set(0, rotationY, 0)

    // 尺寸变化时重建几何体
    const needRebuild =
      !this.boxGeometry ||
      Math.abs(this.boxGeometry.parameters.width - dimensions.x) > 1e-4 ||
      Math.abs(this.boxGeometry.parameters.height - dimensions.z) > 1e-4 ||
      Math.abs(this.boxGeometry.parameters.depth - dimensions.y) > 1e-4

    if (needRebuild) {
      if (this.boxGeometry) this.boxGeometry.dispose()
      if (this.edgeGeometry) this.edgeGeometry.dispose()
      // LiDAR 尺寸（长 x、宽 y、高 z）→ three 盒体（宽 x、高 y、深 z）
      this.boxGeometry = new THREE.BoxGeometry(dimensions.x, dimensions.z, dimensions.y)
      this.pickMesh.geometry = this.boxGeometry
      this.edgeGeometry = new THREE.EdgesGeometry(this.boxGeometry)
      this.edges.geometry = this.edgeGeometry
    }

    const color = this.color()
    this.fillMaterial.color.set(color)
    this.fillMaterial.opacity = this.selected ? 0.22 : 0.1
    this.edgeMaterial.color.set(color)
    this.edgeMaterial.opacity = this.selected ? 1 : 0.75

    // 朝向箭头：局部坐标从中心指向前方（LiDAR +x → three +x）
    if (this.headingGeometry) this.headingGeometry.dispose()
    const arrowLen = dimensions.x / 2 + 0.5
    this.headingGeometry = new THREE.BufferGeometry().setFromPoints([
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(arrowLen, 0, 0),
    ])
    this.headingLine.geometry = this.headingGeometry
    ;(this.headingLine.material as THREE.LineBasicMaterial).color.set(this.selected ? '#ffffff' : color)

    // 手柄位置（局部坐标）
    const handleScale = Math.max(0.6, Math.min(2, Math.max(dimensions.x, dimensions.y, dimensions.z) / 4))
    this.rotateHandle.scale.setScalar(handleScale)
    this.rotateHandle.position.set(dimensions.x / 2 + 0.45, 0, 0)
    this.heightHandle.scale.setScalar(handleScale)
    this.heightHandle.position.set(0, dimensions.z / 2 + 0.3, 0)
  }

  /** 拾取目标集合（盒体 + 手柄） */
  pickables(): THREE.Object3D[] {
    return this.handlesVisible
      ? [this.pickMesh, this.rotateHandle, this.heightHandle]
      : [this.pickMesh]
  }

  destroy(): void {
    this.group.removeFromParent()
    this.boxGeometry?.dispose()
    this.edgeGeometry?.dispose()
    this.headingGeometry?.dispose()
    this.fillMaterial.dispose()
    this.edgeMaterial.dispose()
    ;(this.headingLine.material as THREE.Material).dispose()
    ;(this.rotateHandle.material as THREE.Material).dispose()
    this.rotateHandle.geometry.dispose()
    ;(this.heightHandle.material as THREE.Material).dispose()
    this.heightHandle.geometry.dispose()
  }
}
