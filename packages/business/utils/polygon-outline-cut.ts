import * as THREE from 'three';
import earcut from 'earcut';
// 引入高性能 2D 多边形布尔裁剪库
import { difference, Polygon, Position } from 'martinez-polygon-clipping';

export interface ViewportSize {
    width: number;
    height: number;
}

/**
 * 裁剪后的单个轮廓片段
 * 环均为开环约定（首尾不重复），与 worldPoints 输入约定一致
 */
export interface ContourFragment {
    /** 外环 */
    outer: THREE.Vector3[];
    /** 孔洞环列表（可能为空） */
    holes: THREE.Vector3[][];
}

export interface ClipOptions {
    /** 像素重合容差，默认 0.5px */
    epsilonPx?: number;
}

/** 2D 投影点及其对应的 3D 点（配对保存以保证索引一致） */
interface ProjectedPoint {
    x: number;
    y: number;
    p3: THREE.Vector3;
}

type PointRestorer = (pt: Position) => THREE.Vector3;

/**
 * 利用屏幕二维多边形对带有高差的三维轮廓进行裁剪缝合（差集语义：扣除屏幕多边形覆盖区域）
 *
 * 失败处理约定：
 * - 轮廓被完全扣除 → 返回 []
 * - 轮廓点位于相机背后 / 布尔运算异常 / 投影退化 → 不裁剪，原样返回原轮廓
 *
 * @param worldPoints 场景中带高差的 3D 闭合轮廓点集（开环约定，首尾不重复）
 * @param screenPoints 用户在屏幕上绘制的 2D 闭合多边形点集（屏幕像素坐标，开环约定）
 * @param camera 相机对象（透视 / 正交均支持）
 * @param viewport 屏幕画布尺寸 (px)
 * @param options 可选参数
 * @returns 所有裁剪片段（每个片段含外环与孔洞）；返回 [] 表示被完全扣除
 */
export function clip3DContourByScreenPolygon(
    worldPoints: THREE.Vector3[],
    screenPoints: THREE.Vector2[],
    camera: THREE.Camera,
    viewport: ViewportSize,
    options?: ClipOptions
): ContourFragment[] {
    const epsilonPx = options?.epsilonPx ?? 0.5;
    const minAreaPx2 = epsilonPx * epsilonPx;

    // ---------- 步骤 0: 输入清理（去除连续重复点） ----------
    const world = removeDuplicateNeighbors3(worldPoints);
    if (world.length < 3) return [];

    const noCutResult: ContourFragment[] = [{ outer: world.map(v => v.clone()), holes: [] }];

    const screen = removeDuplicateNeighbors2(screenPoints);
    if (screen.length < 3) return noCutResult;

    const { width, height } = viewport;

    // ---------- 步骤 1: 相机背面检测 ----------
    // updateMatrixWorld 会同步更新 matrixWorldInverse，保证投影与相机当前位姿一致
    camera.updateMatrixWorld();
    const near = (camera as Partial<THREE.PerspectiveCamera>).near ?? 0;
    const camSpace = new THREE.Vector3();
    for (const v of world) {
        camSpace.copy(v).applyMatrix4(camera.matrixWorldInverse);
        // 相机空间下相机看向 -Z 方向；z >= -near 表示位于近平面之后
        // 透视相机背后点投影会发生镜像翻转，正交相机近平面外会被裁剪，结果均不可信
        if (camSpace.z >= -near) {
            console.warn('[polygon-outline-cut] 存在轮廓点位于相机背后/近平面内，本次跳过裁剪，请调整视角后重试');
            return noCutResult;
        }
    }

    // ---------- 步骤 2: 投影到屏幕像素坐标 + 朝向归一化 ----------
    const pairs: ProjectedPoint[] = world.map(v => {
        const ndc = v.clone().project(camera);
        return {
            x: ((ndc.x + 1) * width) / 2,
            y: ((-ndc.y + 1) * height) / 2,
            p3: v,
        };
    });

    // 统一外环朝向：强制有向面积为正（Martinez 约定外环为 CCW）
    // 同一 3D 轮廓从正面/大倾角视角观察时投影方向会翻转，不归一化会导致布尔结果随视角漂移
    if (signedAreaOfPairs(pairs) < 0) pairs.reverse();
    const clippingRing: Position[] = screen.map(v => [v.x, v.y]);
    if (signedAreaOfRing(clippingRing) < 0) clippingRing.reverse();

    // 退化投影检测（如轮廓被侧视成一条线）
    if (Math.abs(signedAreaOfPairs(pairs)) < minAreaPx2) {
        console.warn('[polygon-outline-cut] 轮廓投影面积退化接近 0，本次跳过裁剪');
        return noCutResult;
    }

    // 自交预警（不中断执行，辅助诊断）：大倾角下 3D 轮廓投影可能自重叠
    if (ringSelfIntersects(pairs.map(p => [p.x, p.y] as Position))) {
        console.warn('[polygon-outline-cut] 轮廓投影存在自交（可能视角倾斜过大），布尔结果可能不准确');
    }
    if (ringSelfIntersects(clippingRing)) {
        console.warn('[polygon-outline-cut] 用户绘制的裁剪图形存在自交，布尔结果可能不准确');
    }

    // ---------- 步骤 3: 2D 布尔差集运算 (Subject - Clipping) ----------
    const subjectClosed: Position[] = pairs.map(p => [p.x, p.y]);
    ensureClosedRing(subjectClosed);
    const clippingClosed = clippingRing.slice();
    ensureClosedRing(clippingClosed);

    let diffResult: Polygon[];
    try {
        diffResult = difference([subjectClosed], [clippingClosed]);
    } catch (e) {
        console.warn('[polygon-outline-cut] 2D 布尔运算异常，本次跳过裁剪', e);
        return noCutResult;
    }

    if (!diffResult || diffResult.length === 0) {
        // 完全被扣除
        return [];
    }

    // ---------- 步骤 4: 高程还原，输出全部片段（含孔洞） ----------
    const restorer = createPointRestorer(pairs, camera, viewport, epsilonPx);

    const fragments: ContourFragment[] = [];
    for (const poly of diffResult) {
        if (!poly || poly.length === 0) continue;

        const outerClosed = poly[0];
        if (Math.abs(signedAreaOfRing(outerClosed)) < minAreaPx2) continue;

        const outer = restoreRing(outerClosed, restorer);
        if (outer.length < 3) continue;

        const holes: THREE.Vector3[][] = [];
        for (let h = 1; h < poly.length; h++) {
            const holeClosed = poly[h];
            if (Math.abs(signedAreaOfRing(holeClosed)) < minAreaPx2) continue;
            const hole = restoreRing(holeClosed, restorer);
            if (hole.length >= 3) holes.push(hole);
        }

        fragments.push({ outer, holes });
    }

    return fragments;
}

// ============================================================================
// 高程还原
// ============================================================================

/**
 * 构造 2D 点 → 3D 点的还原器
 * 策略 A: 与原始轮廓顶点重合 → 直接取原 3D 点
 * 策略 B: 落在原始轮廓边的投影上 → 边上插值（多条边重叠时取可见边）
 * 策略 C: 位于轮廓内部 → 视线射线与三角面片求交恢复高程
 */
function createPointRestorer(
    pairs: ProjectedPoint[],
    camera: THREE.Camera,
    viewport: ViewportSize,
    epsilonPx: number
): PointRestorer {
    const { width, height } = viewport;

    // earcut 对轮廓投影做三角剖分（开环输入）
    const flat: number[] = [];
    for (const p of pairs) flat.push(p.x, p.y);
    const indices = earcut(flat);

    interface TriEntry {
        tri: THREE.Triangle;
        minX: number;
        maxX: number;
        minY: number;
        maxY: number;
    }
    const triangles: TriEntry[] = [];
    for (let i = 0; i + 2 < indices.length; i += 3) {
        const pa = pairs[indices[i]];
        const pb = pairs[indices[i + 1]];
        const pc = pairs[indices[i + 2]];
        triangles.push({
            tri: new THREE.Triangle(pa.p3.clone(), pb.p3.clone(), pc.p3.clone()),
            minX: Math.min(pa.x, pb.x, pc.x),
            maxX: Math.max(pa.x, pb.x, pc.x),
            minY: Math.min(pa.y, pb.y, pc.y),
            maxY: Math.max(pa.y, pb.y, pc.y),
        });
    }

    const raycaster = new THREE.Raycaster();
    const hitPoint = new THREE.Vector3();
    const ndc = new THREE.Vector2();
    const camPos = new THREE.Vector3();
    camera.getWorldPosition(camPos);

    return (pt: Position): THREE.Vector3 => {
        // --- 策略 A: 与原始轮廓顶点重合 ---
        const vertex = findNearestVertex(pt, pairs, epsilonPx);
        if (vertex) return vertex.clone();

        // --- 策略 B: 落在原始轮廓边的投影上（边界交点） ---
        const edgePoint = interpolateOnOriginalEdges(pt, pairs, camPos, epsilonPx);
        if (edgePoint) return edgePoint;

        // --- 策略 C: 屏幕点位于轮廓内部 → 视线射线碰撞恢复高程 ---
        ndc.set((pt[0] / width) * 2 - 1, -(pt[1] / height) * 2 + 1);
        raycaster.setFromCamera(ndc, camera);

        let closest: THREE.Vector3 | null = null;
        let minDist = Infinity;
        for (const entry of triangles) {
            // 先用三角形投影包围盒过滤：射线若命中三角形，屏幕点必在其投影包围盒内
            if (
                pt[0] < entry.minX - epsilonPx ||
                pt[0] > entry.maxX + epsilonPx ||
                pt[1] < entry.minY - epsilonPx ||
                pt[1] > entry.maxY + epsilonPx
            ) {
                continue;
            }
            // 双面求交（backside=false 即双面），取视线方向最近命中点
            if (raycaster.ray.intersectTriangle(entry.tri.a, entry.tri.b, entry.tri.c, false, hitPoint)) {
                const dist = raycaster.ray.origin.distanceTo(hitPoint);
                if (dist < minDist) {
                    minDist = dist;
                    closest = hitPoint.clone();
                }
            }
        }
        if (closest) return closest;

        // 托底：视线未命中面片时，用最近 2D 边投影插值
        return fallbackNearestEdgeInterpolation(pt, pairs);
    };
}

/** 在容差内寻找最近的原始轮廓顶点 */
function findNearestVertex(pt: Position, pairs: ProjectedPoint[], eps: number): THREE.Vector3 | null {
    let best: THREE.Vector3 | null = null;
    let bestDist = eps;
    for (const p of pairs) {
        const dx = pt[0] - p.x;
        const dy = pt[1] - p.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        if (dist <= bestDist) {
            bestDist = dist;
            best = p.p3;
        }
    }
    return best;
}

/**
 * 在原始轮廓边上寻找边界交点，并按比例 t 线性插值 3D 坐标
 * 若多条边的投影在同一位置重叠（倾斜视角遮挡），返回插值点距相机最近（视觉上可见）的结果
 */
function interpolateOnOriginalEdges(
    pt: Position,
    pairs: ProjectedPoint[],
    camPos: THREE.Vector3,
    eps: number
): THREE.Vector3 | null {
    let best: THREE.Vector3 | null = null;
    let bestCamDist = Infinity;
    const epsSq = eps * eps;
    const n = pairs.length;

    for (let i = 0; i < n; i++) {
        const a = pairs[i];
        const b = pairs[(i + 1) % n];

        const abx = b.x - a.x;
        const aby = b.y - a.y;
        const lenSq = abx * abx + aby * aby;
        if (lenSq === 0) continue;

        let t = ((pt[0] - a.x) * abx + (pt[1] - a.y) * aby) / lenSq;
        t = THREE.MathUtils.clamp(t, 0, 1);

        const dx = pt[0] - (a.x + abx * t);
        const dy = pt[1] - (a.y + aby * t);
        if (dx * dx + dy * dy > epsSq) continue;

        const candidate = new THREE.Vector3().lerpVectors(a.p3, b.p3, t);
        const camDist = candidate.distanceTo(camPos);
        if (camDist < bestCamDist) {
            bestCamDist = camDist;
            best = candidate;
        }
    }
    return best;
}

/** 托底：用最近一条边的投影插值 */
function fallbackNearestEdgeInterpolation(pt: Position, pairs: ProjectedPoint[]): THREE.Vector3 {
    let minDist = Infinity;
    let best = pairs[0].p3.clone();
    const n = pairs.length;

    for (let i = 0; i < n; i++) {
        const a = pairs[i];
        const b = pairs[(i + 1) % n];

        const abx = b.x - a.x;
        const aby = b.y - a.y;
        const lenSq = abx * abx + aby * aby;
        if (lenSq === 0) continue;

        let t = ((pt[0] - a.x) * abx + ((pt[1] - a.y) * aby)) / lenSq;
        t = THREE.MathUtils.clamp(t, 0, 1);

        const dx = pt[0] - (a.x + abx * t);
        const dy = pt[1] - (a.y + aby * t);
        const dist = dx * dx + dy * dy;
        if (dist < minDist) {
            minDist = dist;
            best.lerpVectors(a.p3, b.p3, t);
        }
    }
    return best;
}

/** 将 2D 闭合环还原为开环 3D 点集，并去除相邻重复点 */
function restoreRing(closedRing: Position[], restorer: PointRestorer): THREE.Vector3[] {
    const open = toOpenRing(closedRing);
    return removeDuplicateNeighbors3(open.map(p => restorer(p)));
}

// ============================================================================
// 几何工具
// ============================================================================

/** 闭合环转开环（防御性处理：仅当首尾确实重合时才去除尾点） */
function toOpenRing(ring: Position[]): Position[] {
    if (ring.length >= 2) {
        const first = ring[0];
        const last = ring[ring.length - 1];
        if (first[0] === last[0] && first[1] === last[1]) {
            return ring.slice(0, -1);
        }
    }
    return ring.slice();
}

/** 确保环闭合（Martinez 要求首尾点一致） */
function ensureClosedRing(ring: Position[]): void {
    if (ring.length === 0) return;
    const first = ring[0];
    const last = ring[ring.length - 1];
    if (first[0] !== last[0] || first[1] !== last[1]) {
        ring.push([first[0], first[1]]);
    }
}

/** 鞋带公式求有向面积（开环/闭合环均可用；正值 = Martinez 坐标约定下的 CCW） */
function signedAreaOfRing(ring: Position[]): number {
    let area = 0;
    const n = ring.length;
    for (let i = 0; i < n; i++) {
        const a = ring[i];
        const b = ring[(i + 1) % n];
        area += a[0] * b[1] - b[0] * a[1];
    }
    return area / 2;
}

/** 投影点对的有向面积 */
function signedAreaOfPairs(pairs: ProjectedPoint[]): number {
    let area = 0;
    const n = pairs.length;
    for (let i = 0; i < n; i++) {
        const a = pairs[i];
        const b = pairs[(i + 1) % n];
        area += a.x * b.y - b.x * a.y;
    }
    return area / 2;
}

/** 开环是否存在真自交（仅统计真交叉，忽略端点相接与共线重叠，避免误报） */
function ringSelfIntersects(openRing: Position[]): boolean {
    const n = openRing.length;
    if (n < 4) return false;

    for (let i = 0; i < n; i++) {
        const a1 = openRing[i];
        const a2 = openRing[(i + 1) % n];
        for (let j = i + 1; j < n; j++) {
            // 跳过共享端点的相邻边
            if (j === i + 1 || (i === 0 && j === n - 1)) continue;
            const b1 = openRing[j];
            const b2 = openRing[(j + 1) % n];
            if (segmentsProperlyCross(a1, a2, b1, b2)) return true;
        }
    }
    return false;
}

/** 两线段是否真交叉（不含端点接触） */
function segmentsProperlyCross(p1: Position, p2: Position, p3: Position, p4: Position): boolean {
    const d1 = orient(p3, p4, p1);
    const d2 = orient(p3, p4, p2);
    const d3 = orient(p1, p2, p3);
    const d4 = orient(p1, p2, p4);
    return (
        ((d1 > 0 && d2 < 0) || (d1 < 0 && d2 > 0)) &&
        ((d3 > 0 && d4 < 0) || (d3 < 0 && d4 > 0))
    );
}

/** 三点方向判别 */
function orient(a: Position, b: Position, c: Position): number {
    return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

/** 去除 3D 点集中的连续重复点（含首尾相接处） */
function removeDuplicateNeighbors3(points: THREE.Vector3[]): THREE.Vector3[] {
    const result: THREE.Vector3[] = [];
    for (const p of points) {
        if (result.length === 0 || !result[result.length - 1].equals(p)) {
            result.push(p.clone());
        }
    }
    while (result.length > 1 && result[0].equals(result[result.length - 1])) {
        result.pop();
    }
    return result;
}

/** 去除 2D 点集中的连续重复点（含首尾相接处） */
function removeDuplicateNeighbors2(points: THREE.Vector2[]): THREE.Vector2[] {
    const result: THREE.Vector2[] = [];
    for (const p of points) {
        if (result.length === 0 || !result[result.length - 1].equals(p)) {
            result.push(p.clone());
        }
    }
    while (result.length > 1 && result[0].equals(result[result.length - 1])) {
        result.pop();
    }
    return result;
}
