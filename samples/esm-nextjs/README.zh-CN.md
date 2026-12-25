# 在 Next.js 中使用 @monaco-editor/react 集成 MySQL 编辑器

[English](./README.md) | 简体中文

示例使用 Next.js 15.5.31 的 App Router 和默认的 Webpack 构建，依赖 `monaco-editor@0.54.0`
和 npm 已发布的 `monaco-sql-languages@1.3.1`。使用 Node.js 18 时，最低版本为 18.18.0。

## 运行

在仓库根目录执行以下命令。也可以进入示例目录后使用 `npm ci` 和 `npm run dev`。

```sh
cd samples/esm-nextjs
pnpm install --frozen-lockfile
pnpm dev
```

打开 [localhost:3000](http://localhost:3000)。预览生产构建前先停止开发服务。

```sh
pnpm build
pnpm preview
```

## 接入要点

- [app/page.tsx](./app/page.tsx) 在客户端组件中使用 `next/dynamic` 和 `ssr: false`。
  将加载 Monaco 的导入放在动态加载的模块内，避免在服务端渲染时访问浏览器 API。
- [app/SqlEditor.tsx](./app/SqlEditor.tsx) 在挂载编辑器前调用 `loader.config({ monaco })`，
  让 React 组件和 MySQL 语言插件共用本地 Monaco 实例。
- `MonacoEnvironment.getWorker` 根据语言 ID 选择 MySQL Worker，其他请求使用编辑器 Worker。
  Webpack 会打包每个 `new Worker(new URL(..., import.meta.url))` 入口。
  切换方言时，需要同步调整语言注册模块、语言 ID 和 Worker 入口。

## 验证

1. 确认初始 SQL 中的关键字有高亮。
2. 将内容替换为 `SEL`，按 Ctrl+Space，确认候选列表中包含 `SELECT`。
3. 输入 `SELECT * FROM ;`，确认出现语法错误提示。改为 `SELECT * FROM orders;` 后，确认错误消失。
