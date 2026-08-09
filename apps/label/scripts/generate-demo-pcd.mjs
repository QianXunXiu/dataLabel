/**
 * 生成演示点云 lc_010.pcd（ASCII PCD 格式）
 * 模拟一个典型街景：地面 + 若干车辆状目标 + 行人状柱体 + 远处墙面。
 * 坐标系：LiDAR（x 前、y 左、z 上）。
 */
import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const __dirname = dirname(fileURLToPath(import.meta.url))

/** 简单可复现伪随机 */
function mulberry32(seed) {
  let a = seed >>> 0
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const rand = mulberry32(20260809)
const points = []

// 1) 地面：半径 0.5~55m 的环状采样，带轻微噪声
for (let i = 0; i < 26000; i++) {
  const r = 0.5 + 54.5 * Math.sqrt(rand())
  const theta = rand() * Math.PI * 2
  const x = r * Math.cos(theta)
  const y = r * Math.sin(theta)
  const z = (rand() - 0.5) * 0.06
  points.push([x, y, z, 0.35])
}

/** 生成一个长方体目标的表面点（模拟车身轮廓） */
function box(cx, cy, cz, l, w, h, yaw, density, reflect) {
  const cos = Math.cos(yaw)
  const sin = Math.sin(yaw)
  const add = (lx, ly, lz) => {
    const wx = cx + lx * cos - ly * sin
    const wy = cy + lx * sin + ly * cos
    const wz = cz + lz
    points.push([wx, wy, wz, reflect])
  }
  // 顶面与四个侧面稀疏采样
  const nTop = Math.round(l * w * density)
  for (let i = 0; i < nTop; i++) {
    add((rand() - 0.5) * l, (rand() - 0.5) * w, h)
  }
  const nSide = Math.round((l + w) * h * density)
  for (let i = 0; i < nSide; i++) {
    const side = Math.floor(rand() * 4)
    if (side === 0) add(l / 2, (rand() - 0.5) * w, rand() * h)
    else if (side === 1) add(-l / 2, (rand() - 0.5) * w, rand() * h)
    else if (side === 2) add((rand() - 0.5) * l, w / 2, rand() * h)
    else add((rand() - 0.5) * l, -w / 2, rand() * h)
  }
}

// 2) 车辆状目标（长 4.5 宽 2 高 1.6，中心高度 0.8）
const cars = [
  [12, -3, 0.3],
  [18, 6, -0.6],
  [26, -1.5, 0.1],
  [9, 8.5, 1.2],
  [-14, 4, 2.0],
  [-20, -7, 0.8],
  [32, 10, -0.4],
  [-8, -12, 1.6],
]
for (const [x, y, yaw] of cars) {
  box(x, y, 0.8, 4.5, 2.0, 1.6, yaw, 55, 0.55)
}

// 3) 行人状柱体（直径 ~0.5，高 1.7）
const peds = [
  [6, 3.2],
  [14.5, -6],
  [-5, 6.5],
  [-11, -3],
  [21, 2.5],
  [3.5, -8.5],
]
for (const [x, y] of peds) {
  const n = 260
  for (let i = 0; i < n; i++) {
    const theta = rand() * Math.PI * 2
    const r = 0.25 * Math.sqrt(rand())
    const z = rand() * 1.7
    points.push([x + r * Math.cos(theta), y + r * Math.sin(theta), z, 0.2])
  }
}

// 4) 远处墙面（x = 45 附近一道弧形墙，高 3m）
for (let i = 0; i < 5000; i++) {
  const theta = -Math.PI / 3 + (rand() * 2 * Math.PI) / 3
  const r = 44 + rand() * 3
  const x = r * Math.cos(theta)
  const y = r * Math.sin(theta)
  const z = rand() * 3
  points.push([x, y, z, 0.4])
}

// 5) 自车附近低矮障碍（路缘石）
for (let i = 0; i < 1200; i++) {
  const t = -6 + rand() * 16
  points.push([t, 2.2 + (rand() - 0.5) * 0.15, 0.12 + rand() * 0.05, 0.3])
}

// 写 ASCII PCD
const header = [
  '# .PCD v0.7 - Point Cloud Data file format',
  'VERSION 0.7',
  'FIELDS x y z intensity',
  'SIZE 4 4 4 4',
  'TYPE F F F F',
  'COUNT 1 1 1 1',
  `WIDTH ${points.length}`,
  'HEIGHT 1',
  'VIEWPOINT 0 0 0 1 0 0 0',
  `POINTS ${points.length}`,
  'DATA ascii',
].join('\n')

const body = points
  .map((p) => `${p[0].toFixed(3)} ${p[1].toFixed(3)} ${p[2].toFixed(3)} ${p[3].toFixed(2)}`)
  .join('\n')

const out = header + '\n' + body + '\n'
const outPath = join(__dirname, '..', 'src', 'assets', 'lc_010.pcd')
writeFileSync(outPath, out, 'utf-8')
console.log(`生成完成：${points.length} 个点 → ${outPath}（${(out.length / 1024 / 1024).toFixed(2)} MB）`)
