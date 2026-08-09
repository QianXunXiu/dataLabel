/**
 * 坐标系约定与转换
 * - LiDAR 坐标系（数据层）：x 前、y 左、z 上（右手系）
 * - three.js 世界坐标系（渲染层）：x 右、y 上、z 朝向屏幕外（右手系，Y-up）
 *
 * 映射关系：world = (x_L, z_L, -y_L)
 * 绕 LiDAR z 轴的旋转角 rotationY 等于 three.js 中绕世界 Y 轴的 rotation.y。
 */

export interface Vec3Like {
  x: number
  y: number
  z: number
}

/** LiDAR 坐标 → three.js 世界坐标 */
export function lidarToWorld(v: Vec3Like): Vec3Like {
  return { x: v.x, y: v.z, z: -v.y }
}

/** three.js 世界坐标 → LiDAR 坐标 */
export function worldToLidar(v: Vec3Like): Vec3Like {
  return { x: v.x, y: -v.z, z: v.y }
}

/**
 * LiDAR 局部方向向量 → 世界方向向量（仅旋转映射，与映射 lidarToWorld 相同，
 * 因为该映射是正交变换）。
 */
export function lidarDirToWorld(v: Vec3Like): Vec3Like {
  return lidarToWorld(v)
}
