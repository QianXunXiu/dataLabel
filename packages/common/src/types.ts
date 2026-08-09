/**
 * @label/common 类型定义
 * 所有标注数据模型在此统一定义，供 3D/2D 工具包与业务包共享。
 */

export type AnnotationType = 'cuboid-3d' | 'rect-2d' | 'image-class'

/** 3D 立体框标注（LiDAR 坐标系） */
export interface Cuboid3D {
  id: string
  type: 'cuboid-3d'
  /** 类别名称 */
  className: string
  /** 自定义属性 */
  attributes?: Record<string, string | number | boolean>
  /** 中心点位置（米），LiDAR 坐标系：x 前、y 左、z 上 */
  position: { x: number; y: number; z: number }
  /** 尺寸（米）：x 长、y 宽、z 高 */
  dimensions: { x: number; y: number; z: number }
  /** 绕 z 轴旋转角（弧度） */
  rotationY: number
  /** 关联的 2D 框 id 列表（融合标注） */
  relatedRectIds?: string[]
  createdAt?: number
  updatedAt?: number
}

/** 2D 矩形框标注（图像像素坐标） */
export interface Rect2D {
  id: string
  type: 'rect-2d'
  className: string
  attributes?: Record<string, string | number | boolean>
  /** 左上角与宽高（像素） */
  x: number
  y: number
  width: number
  height: number
  /** 关联的 3D 框 id（融合标注） */
  relatedCuboidId?: string
  createdAt?: number
  updatedAt?: number
}

/** 图像级分类标注 */
export interface ImageClassification {
  id: string
  type: 'image-class'
  className: string
  attributes?: Record<string, string | number | boolean>
  createdAt?: number
  updatedAt?: number
}

export type Annotation = Cuboid3D | Rect2D | ImageClassification

/** 一帧数据的标注集合 */
export interface AnnotationSet {
  recordId: string
  annotations: Annotation[]
}

/** 相机内参 */
export interface CameraIntrinsic {
  fx: number
  fy: number
  cx: number
  cy: number
}

/** 相机标定（LiDAR → 相机 外参） */
export interface CameraCalibration {
  /** 相机名称，如 camera-front */
  name: string
  intrinsic: CameraIntrinsic
  /** 畸变系数 [k1, k2, p1, p2, k3]（可选） */
  distortion?: number[]
  /** LiDAR 坐标系到相机坐标系的旋转矩阵，3x3 行优先 */
  rotation: number[]
  /** 平移向量 [tx, ty, tz] */
  translation: [number, number, number]
}

/** 点云数据描述 */
export interface PointCloudSource {
  url: string
  name?: string
  /** pcd 为 ASCII/Binary PCD；bin 为 KITTI 风格 float32 数组 */
  format: 'pcd' | 'bin'
  /** bin 格式时每个点的 float 数量，默认 4 */
  pointSize?: number
}

/** 图像数据描述 */
export interface ImageSource {
  url: string
  name?: string
  width?: number
  height?: number
}

/** 一条待标注数据记录 */
export interface LabelRecord {
  id: string
  pointCloud: PointCloudSource
  images?: ImageSource[]
  calibrations?: CameraCalibration[]
}

/** 标注工具模式 */
export type ToolMode3D = 'select' | 'cuboid' | 'pan'
export type ToolMode2D = 'select' | 'rect' | 'pan'

/** 视图联动类型：3D ↔ 2D */
export type SyncSource = '3d' | '2d' | 'store'
