import { resolve } from 'path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { mockDevServerPlugin } from 'vite-plugin-mock-dev-server';

// https://vitejs.dev/config/
export default defineConfig({
	plugins: [
		react({
			jsxRuntime: 'automatic'
		}),
		...mockDevServerPlugin({
			dir: './src/',
			include: 'mock/**/*.mock.{ts,js,cjs,mjs,json,json5}'
		})
	],
	resolve: {
		alias: {
			// Keep a single monaco copy aligned with the library peer (0.54.0)
			'monaco-editor': resolve(__dirname, '../node_modules/monaco-editor'),
			'monaco-sql-languages': resolve('../'),
			'@': resolve(__dirname, 'src')
		}
	},
	base: '/monaco-sql-languages/',
	optimizeDeps: {
		// 提前预构建 SQL Worker 的依赖，避免首次打开文件时 Vite 重新预构建并刷新页面
		include: [
			'monaco-editor/esm/vs/editor/editor.worker.js',
			'dt-sql-parser/dist/parser/flink',
			'dt-sql-parser/dist/parser/generic',
			'dt-sql-parser/dist/parser/hive',
			'dt-sql-parser/dist/parser/impala',
			'dt-sql-parser/dist/parser/mysql',
			'dt-sql-parser/dist/parser/postgresql',
			'dt-sql-parser/dist/parser/spark',
			'dt-sql-parser/dist/parser/trino'
		]
	},
	build: {
		commonjsOptions: {
			transformMixedEsModules: true
		},
		outDir: resolve(__dirname, '../docs')
	},
	server: {
		// monaco-editor is aliased to ../node_modules; Vite blocks @fs outside the
		// website root by default, which 403s codicon.ttf and similar assets.
		fs: {
			allow: [resolve(__dirname, '..')]
		},
		proxy: {
			'^/api': 'http://example.com/'
		}
	}
});
