// 按使用方安装的 Monaco 解析实际文件，兼容 0.56 前后的包导出路径
function resolveEditorFile(file) {
	try {
		return require.resolve('monaco-editor/editor/' + file);
	} catch (error) {
		if (error.code !== 'MODULE_NOT_FOUND' && error.code !== 'ERR_PACKAGE_PATH_NOT_EXPORTED') {
			throw error;
		}
		return require.resolve('monaco-editor/esm/vs/editor/' + file);
	}
}

const editorWorker = resolveEditorFile('editor.worker.js');

// Vite 解析宿主的 Worker 导入时会保留查询参数
module.exports = {
	'monaco-editor/esm/vs/editor/editor.api.js': resolveEditorFile('editor.api.js'),
	'monaco-editor/esm/vs/editor/editor.worker.js': editorWorker,
	'monaco-editor/esm/vs/editor/editor.worker?worker': editorWorker + '?worker',
	'monaco-editor/esm/vs/editor/editor.worker.js?worker': editorWorker + '?worker'
};
