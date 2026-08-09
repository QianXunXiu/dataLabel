/**
 * @label/common 相机标定计算
 * 提供 LiDAR → 相机 → 图像像素 的投影计算，供 3D/2D 融合联动使用。
 */
import type { CameraCalibration } from './types'

export type Vec3 = [number, number, number]

/** 3x3 矩阵乘向量 */
export function mat3MulVec3(m: number[], v: Vec3): Vec3 {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  ]
}

/** 世界（LiDAR）点 → 相机坐标系点 */
export function lidarToCamera(calib: CameraCalibration, p: Vec3): Vec3 {
  const c = mat3MulVec3(calib.rotation, p)
  return [c[0] + calib.translation[0], c[1] + calib.translation[1], c[2] + calib.translation[2]]
}

/**
 * 相机坐标系点 → 图像像素坐标。
 * 返回 null 表示点在相机后方或无效。
 * 注意：此处使用针孔模型（未做畸变校正）。
 */
export function cameraToPixel(
  calib: CameraCalibration,
  pc: Vec3,
): { u: number; v: number; depth: number } | null {
  const { fx, fy, cx, cy } = calib.intrinsic
  const z = pc[2]
  if (z <= 1e-3) return null
  return {
    u: (fx * pc[0]) / z + cx,
    v: (fy * pc[1]) / z + cy,
    depth: z,
  }
}

/**
 * LiDAR 点直接投影到图像像素。
 * 返回 null 表示不可见（在相机后方）。
 */
export function projectLidarToPixel(
  calib: CameraCalibration,
  p: Vec3,
): { u: number; v: number; depth: number } | null {
  return cameraToPixel(calib, lidarToCamera(calib, p))
}

/**
 * 将 3D 立体框 8 个角点投影为图像上的 2D 包围盒（忽略被裁剪部分）。
 * 返回 null 表示所有角点都在相机后方。
 */
export function projectCuboidToRect(
  calib: CameraCalibration,
  position: Vec3,
  dimensions: { x: number; y: number; z: number },
  rotationY: number,
): { x: number; y: number; width: number; height: number } | null {
  const { x: l, y: w, z: h } = dimensions
  const hl = l / 2
  const hw = w / 2
  const hh = h / 2
  const cos = Math.cos(rotationY)
  const sin = Math.sin(rotationY)
  // 局部 8 角点（LiDAR 坐标系：x 前、y 左、z 上）
  const corners: Vec3[] = [
    [hl, hw, hh],
    [hl, hw, -hh],
    [hl, -hw, hh],
    [hl, -hw, -hh],
    [-hl, hw, hh],
    [-hl, hw, -hh],
    [-hl, -hw, hh],
    [-hl, -hw, -hh],
  ]
  let minX = Infinity
  let minY = Infinity
  let maxX = -Infinity
  let maxY = -Infinity
  let visible = 0
  for (const c of corners) {
    // 绕 z 轴旋转后平移到中心
    const wx = position[0] + c[0] * cos - c[1] * sin
    const wy = position[1] + c[0] * sin + c[1] * cos
    const wz = position[2] + c[2]
    const px = projectLidarToPixel(calib, [wx, wy, wz])
    if (!px) continue
    visible += 1
    minX = Math.min(minX, px.u)
    minY = Math.min(minY, px.v)
    maxX = Math.max(maxX, px.u)
    maxY = Math.max(maxY, px.v)
  }
  if (visible === 0) return null
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY }
}
