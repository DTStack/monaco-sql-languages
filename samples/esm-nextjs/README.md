# MySQL editor with Next.js and @monaco-editor/react

English | [简体中文](./README.zh-CN.md)

This example uses the App Router and the default Webpack build in Next.js 15.5.31.
It uses `monaco-editor@0.54.0` and the published `monaco-sql-languages@1.3.1`.
On Node.js 18, use 18.18.0 or later.

## Run

From the repository root, run the following commands. You can also use `npm ci` and `npm run dev`.

```sh
cd samples/esm-nextjs
pnpm install --frozen-lockfile
pnpm dev
```

Open [localhost:3000](http://localhost:3000). Stop the dev server before testing the production build.

```sh
pnpm build
pnpm preview
```

## Integration

- [app/page.tsx](./app/page.tsx) uses `next/dynamic` with `ssr: false` inside a Client Component.
  Keep imports that load Monaco inside the dynamically loaded module.
- [app/SqlEditor.tsx](./app/SqlEditor.tsx) calls `loader.config({ monaco })` before mounting the
  editor so the React wrapper and the MySQL contribution share one local Monaco instance.
- `MonacoEnvironment.getWorker` selects the MySQL worker by language ID and falls back to the
  editor worker. Webpack bundles each `new Worker(new URL(..., import.meta.url))` entry.
  To switch dialects, change the contribution import, language ID and worker entry together.

## Verify

1. Check that SQL keywords are highlighted.
2. Replace the query with `SEL` and press Ctrl+Space. Look for `SELECT` in the suggestions.
3. Enter `SELECT * FROM ;` and check for a syntax error. Change it to `SELECT * FROM orders;`
   and check that the error clears.
