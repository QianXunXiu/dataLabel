/**
 * @label/common 常量定义
 */

/** 预设标注类别及颜色 */
export const LABEL_CLASSES: { name: string; color: string }[] = [
  { name: 'object', color: '#00d1b2' },
  { name: 'car', color: '#f5a623' },
  { name: 'pedestrian', color: '#e74c3c' },
  { name: 'cyclist', color: '#9b59b6' },
  { name: 'truck', color: '#f1c40f' },
]

export const DEFAULT_CLASS_NAME = 'object'

/** 类别名 → 颜色 映射 */
export const CLASS_COLORS: Record<string, string> = Object.fromEntries(
  LABEL_CLASSES.map((c) => [c.name, c.color]),
)

/** 未匹配到类别时的默认颜色 */
export const FALLBACK_COLOR = '#00d1b2'

/** 点云默认渲染参数 */
export const POINT_CLOUD_DEFAULTS = {
  pointSize: 0.06,
  /** 按高度着色的色带端点 */
  rampLow: '#1b3a5c',
  rampHigh: '#7fd4ff',
  maxRange: 60,
} as const

/** 标注框默认尺寸（长宽高，米） */
export const CUBOID_DEFAULT_DIMENSIONS = { x: 4.5, y: 2.0, z: 1.6 } as const

/** 2D 框默认尺寸（像素） */
export const RECT_DEFAULT_SIZE = { width: 120, height: 120 } as const

export function classColor(className: string): string {
  return CLASS_COLORS[className] ?? FALLBACK_COLOR
}
