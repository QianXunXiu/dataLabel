/**
 * @label/common 通用工具函数
 */

let uidSeq = 0

/** 生成短唯一 id */
export function uid(prefix = 'id'): string {
  uidSeq += 1
  return `${prefix}-${Date.now().toString(36)}-${uidSeq.toString(36)}-${Math.random()
    .toString(36)
    .slice(2, 6)}`
}

/** 角度弧度互转 */
export const rad2deg = (rad: number): number => (rad * 180) / Math.PI
export const deg2rad = (deg: number): number => (deg * Math.PI) / 180

/** 数值裁剪到 [min, max] */
export function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v))
}

/** 数值保留 n 位小数 */
export function round(v: number, digits = 3): number {
  const p = 10 ** digits
  return Math.round(v * p) / p
}

/** 深拷贝（标注数据均为可 JSON 化结构） */
export function deepClone<T>(v: T): T {
  return JSON.parse(JSON.stringify(v)) as T
}

/** 简单节流 */
export function throttle<T extends (...args: never[]) => void>(fn: T, ms: number): T {
  let last = 0
  let timer: ReturnType<typeof setTimeout> | null = null
  return ((...args: never[]) => {
    const now = Date.now()
    const remain = ms - (now - last)
    if (remain <= 0) {
      if (timer) {
        clearTimeout(timer)
        timer = null
      }
      last = now
      fn(...args)
    } else if (!timer) {
      timer = setTimeout(() => {
        last = Date.now()
        timer = null
        fn(...args)
      }, remain)
    }
  }) as T
}

/** 防抖 */
export function debounce<T extends (...args: never[]) => void>(fn: T, ms: number): T {
  let timer: ReturnType<typeof setTimeout> | null = null
  return ((...args: never[]) => {
    if (timer) clearTimeout(timer)
    timer = setTimeout(() => fn(...args), ms)
  }) as T
}

/** 下载文本内容为文件 */
export function downloadText(filename: string, text: string, mime = 'application/json'): void {
  const blob = new Blob([text], { type: mime })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
