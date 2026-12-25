const { spawn } = require('node:child_process');
const ts = require('typescript');

const host = ts.createWatchCompilerHost('tsconfig.esm.json', { preserveWatchOutput: true }, ts.sys);
const reportStatus = host.onWatchStatusChange;

host.onWatchStatusChange = (diagnostic, newLine, options, errorCount) => {
	reportStatus(diagnostic, newLine, options, errorCount);

	// 仅编译结束时有错误数，首次成功后恢复默认回调，避免增量编译重复启动 Vite
	if (errorCount !== 0) return;
	host.onWatchStatusChange = reportStatus;

	const playground = spawn('pnpm', ['dev'], {
		cwd: 'website',
		stdio: 'inherit',
		shell: process.platform === 'win32'
	});
	playground.once('exit', (code) => {
		watcher.close();
		process.exitCode = code ?? 1;
	});
};

const watcher = ts.createWatchProgram(host);
