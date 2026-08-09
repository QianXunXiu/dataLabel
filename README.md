# data-label · 点云融合标注平台

参考 [xtreme1](https://github.com/xtreme1-io/xtreme1) 的数据标注思路，构建的点云与图像融合标注项目。
技术栈：**three.js（3D 点云）+ leafer.js（2D 图像）+ Vue 3 + Vite + Pinia**，采用 **pnpm + monorepo** 架构。

## 架构

整体由 **4 个 package** 组成（`packages/*` 下），另有一个宿主应用 `apps/label`：

```
data-label
├── apps
│   └── label                    # 宿主应用 @label/app（Vite + Vue 3 入口）
├── packages
│   ├── common                   # 公共组件包 @label/common（类型/常量/工具/事件总线/标定投影 + UI 组件）
│   ├── toolkit-3d               # 3D 工具包 @label/toolkit-3d（three.js）
│   ├── toolkit-2d               # 2D 工具包 @label/toolkit-2d（leafer.js）
│   └── business                 # 业务组件包 @label/business（状态仓库 + 标注工作区组件）
├── pnpm-workspace.yaml
└── package.json
```

### 依赖关系

```
@label/app
   └── @label/business
         ├── @label/toolkit-3d ──┐
         ├── @label/toolkit-2d ──┼──> @label/common
         └───────────────────────┘
```

- **@label/common（公共组件包）**：标注数据模型、类别/颜色常量、工具函数、事件总线、LiDAR→相机→像素标定投影计算，以及 Button/Slider/ClassPicker 等基础 UI 组件。提供 `@label/common/logic` 纯逻辑子入口，供不依赖 Vue 的工具包引用。
- **@label/toolkit-3d（3D 工具包）**：three.js 场景渲染器（点云 PCD/BIN 加载、轨道控制、射线拾取）、立体框图形视图、拖拽编辑器、放置工具。
- **@label/toolkit-2d（2D 工具包）**：leafer.js 图像画布（缩放/平移/坐标换算）、矩形图形视图（8 控制点编辑）、画框工具、投影预览层。
- **@label/business（业务组件包）**：Pinia 标注状态仓库、3D/2D 标注工作区、标注列表、属性编辑、BEV 俯视图、融合工作区容器。

## 快速开始

```bash
# 1. 安装依赖（需要 pnpm）
pnpm install

# 2. 启动开发服务器
pnpm dev
# 浏览器访问 http://localhost:5173
```

## 常用命令

| 命令 | 说明 |
| --- | --- |
| `pnpm dev` | 启动宿主应用开发服务器 |
| `pnpm build` | 全工作区类型检查 + 生产构建 |
| `pnpm typecheck` | 全工作区 TypeScript 类型检查 |
| `pnpm clean` | 清理所有 node_modules |

## 功能概览

- **3D 点云标注**：加载 PCD/BIN 点云，按高度着色；创建立体框，支持拖拽移动、旋转手柄调朝向、高度手柄调高度。
- **2D 图像标注**：加载相机图像，滚轮缩放/拖拽平移；画矩形框，支持整体拖拽与 8 控制点缩放。
- **3D→2D 融合投影**：选中 3D 立体框后，可投影到相机图像生成关联 2D 框；2D 视图支持投影预览。
- **BEV 俯视图**：实时显示立方框分布与 3D 相机位姿。
- **导入/导出**：标注结果以 JSON 导出与导入。

## 接入真实数据

演示点云位于 `apps/label/src/assets/lc_010.pcd`，由宿主应用通过 Vite 静态资源导入后注入示例数据（见 `apps/label/src/App.vue` 中的 `import pointCloudUrl from '../assets/lc_010.pcd'`）。

替换真实数据时：

- 将点云文件（`pcd` 或 `bin`）放入 `apps/label/src/assets/`，在 `App.vue` 中导入并传给 `createSampleRecord`；或改用远程 URL 直接构造记录。
- 编辑 `packages/business/src/data/sampleRecord.ts` 中的图像、相机内参与 LiDAR→相机外参。

> 演示点云由 `apps/label/scripts/generate-demo-pcd.mjs` 生成，可用 `node apps/label/scripts/generate-demo-pcd.mjs` 重新生成到 assets 目录。

## 坐标系约定

- **LiDAR（数据层）**：x 前、y 左、z 上（右手系）。
- **three.js（渲染层）**：映射为 `world = (x_L, z_L, -y_L)`。
- 3D 框 `rotationY` 为绕 LiDAR z 轴（竖直轴）的旋转角。
