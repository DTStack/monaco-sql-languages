const path = require('node:path');
const ts = require('typescript');

const template = 'src/fillers/monaco-editor-core.types.d.ts';
const target = path.resolve(process.argv[2], 'fillers/monaco-editor-core.d.ts');

// 运行时使用轻量 API，所有 ESM 产物的类型都从 Monaco 包根解析
function syncDeclaration() {
	const content = ts.sys.readFile(template);
	if (content === undefined) throw new Error(`Missing declaration: ${template}`);
	if (ts.sys.readFile(target) !== content) ts.sys.writeFile(target, content);
}

if (process.argv.includes('--watch')) {
	const host = ts.createWatchCompilerHost('tsconfig.esm.json', {}, ts.sys);
	const emit = host.afterProgramCreate;
	// 跳过 tsc 自动生成的深路径声明，模板单独变更时也要同步
	host.writeFile = (file, ...args) => {
		if (path.resolve(file) !== target) ts.sys.writeFile(file, ...args);
	};
	host.afterProgramCreate = (program) => {
		syncDeclaration();
		emit(program);
	};
	ts.createWatchProgram(host);
} else {
	syncDeclaration();
}
