/**
 * 演示数据工厂：一条点云 + 单相机图像的记录。
 * - 点云 URL 由调用方注入（宿主应用从 assets 目录导入 pcd 后传入）
 * - 图像为演示用 SVG 占位图，接入真实数据时替换为相机原图
 * - 标定为典型前视相机参数（针孔模型，未含畸变）
 */
import type { LabelRecord } from '@label/common'

export function createSampleRecord(pointCloudUrl: string): LabelRecord {
  return {
    id: 'demo-frame-001',
    pointCloud: {
      url: pointCloudUrl,
      name: 'lidar-top',
      format: 'pcd',
    },
    images: [
      {
        url: '/demo-camera.svg',
        name: 'camera-front',
        width: 1280,
        height: 720,
      },
    ],
    calibrations: [
      {
        name: 'camera-front',
        intrinsic: { fx: 1150, fy: 1150, cx: 640, cy: 360 },
        // LiDAR(x前, y左, z上) → 相机(x右, y下, z前)：Xc=-y, Yc=-z, Zc=x
        rotation: [0, -1, 0, 0, 0, -1, 1, 0, 0],
        translation: [0, -1.7, 0],
      },
    ],
  }
}
