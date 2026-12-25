import * as assert from 'assert';
import type { BaseSQLWorker } from '../baseSQLWorker';
import { editor } from '../fillers/monaco-editor-core';
import { LanguageServiceDefaultsImpl, modeConfigurationDefault } from '../monaco.contribution';
import { WorkerManager } from '../workerManager';

// 模拟 Monaco 仅在 Worker 创建成功后启动 RPC，失败时 getProxy 不会自行拒绝
function mockWorkerFactory(dispose: () => void): typeof editor.createWebWorker {
	return <T extends object>(
		options: editor.IInternalWebWorkerOptions | editor.IWebWorkerOptions
	) => {
		assert.ok('worker' in options);
		const worker = options.worker;
		assert.strictEqual(worker, options.worker);
		const proxy = Promise.resolve(worker).then(() => ({}) as T);
		return { getProxy: () => proxy, withSyncedResources: () => proxy, dispose };
	};
}

test('WorkerManager rejects failed startups and shares one fresh worker on retry', async () => {
	const originalFactory = editor.createWebWorker;
	const originalEnv = globalThis.MonacoEnvironment;
	const defaults = new LanguageServiceDefaultsImpl('flinksql', modeConfigurationDefault);
	const manager = new WorkerManager<BaseSQLWorker>(defaults);
	const messages: unknown[] = [];
	let disposed = 0;
	let created = 0;
	try {
		editor.createWebWorker = mockWorkerFactory(() => disposed++);
		globalThis.MonacoEnvironment = undefined;
		await assert.rejects(manager.getLanguageServiceWorker(), /MonacoEnvironment/);
		globalThis.MonacoEnvironment = {
			getWorker: () => {
				throw new Error('sync failure');
			}
		};
		await assert.rejects(manager.getLanguageServiceWorker(), /sync failure/);
		globalThis.MonacoEnvironment = {
			getWorker: async () => {
				throw new Error('async failure');
			}
		};
		await assert.rejects(manager.getLanguageServiceWorker(), /async failure/);
		assert.strictEqual(disposed, 3);

		globalThis.MonacoEnvironment = {
			createTrustedTypesPolicy: () => assert.fail('getWorker must not request a URL policy'),
			getWorker: () => {
				created++;
				return {
					postMessage: (message: unknown) => messages.push(message)
				} as unknown as Worker;
			}
		};
		const [first, second] = await Promise.all([
			manager.getLanguageServiceWorker(),
			manager.getLanguageServiceWorker()
		]);
		assert.strictEqual(first, second);
		assert.strictEqual(created, 1);
		assert.deepStrictEqual(messages, ['ignore', { languageId: 'flinksql' }]);
	} finally {
		manager.dispose();
		editor.createWebWorker = originalFactory;
		globalThis.MonacoEnvironment = originalEnv;
	}
});

test('WorkerManager reuses the host URL policy and passes trusted objects to Worker', async () => {
	const originalFactory = editor.createWebWorker;
	const originalEnv = globalThis.MonacoEnvironment;
	const originalWorker = globalThis.Worker;
	const defaults = new LanguageServiceDefaultsImpl('flinksql', modeConfigurationDefault);
	const manager = new WorkerManager<BaseSQLWorker>(defaults);
	const trusted = { url: '/flink.worker.js' };
	let registrations = 0;
	let created = 0;
	try {
		editor.createWebWorker = mockWorkerFactory(() => {});
		globalThis.Worker = class {
			constructor(url: unknown) {
				assert.strictEqual(url, trusted);
				created++;
			}
			postMessage() {}
		} as unknown as typeof Worker;
		globalThis.MonacoEnvironment = {
			getWorkerUrl: () => trusted.url,
			createTrustedTypesPolicy(name) {
				assert.strictEqual(name, 'defaultWorkerFactory');
				registrations++;
				return {
					name,
					createScriptURL(url) {
						assert.strictEqual(url, trusted.url);
						return trusted;
					}
				};
			}
		};
		await manager.getLanguageServiceWorker();
		defaults.setModeConfiguration(modeConfigurationDefault);
		await manager.getLanguageServiceWorker();
		assert.strictEqual(registrations, 1);
		assert.strictEqual(created, 2);

		// 替换宿主后必须使用新策略，不能沿用旧策略或在拒绝时改用字符串
		defaults.setModeConfiguration(modeConfigurationDefault);
		globalThis.MonacoEnvironment = {
			getWorkerUrl: () => trusted.url,
			createTrustedTypesPolicy: () => ({
				name: 'defaultWorkerFactory',
				createScriptURL() {
					throw new TypeError('URL rejected');
				}
			})
		};
		await assert.rejects(manager.getLanguageServiceWorker(), /URL rejected/);
		assert.strictEqual(created, 2);
	} finally {
		manager.dispose();
		globalThis.Worker = originalWorker;
		globalThis.MonacoEnvironment = originalEnv;
		editor.createWebWorker = originalFactory;
	}
});

test('WorkerManager lets the browser check the URL when policy registration fails', async () => {
	const originalFactory = editor.createWebWorker;
	const originalEnv = globalThis.MonacoEnvironment;
	const originalWorker = globalThis.Worker;
	const defaults = new LanguageServiceDefaultsImpl('flinksql', modeConfigurationDefault);
	const manager = new WorkerManager<BaseSQLWorker>(defaults);
	const url = '/flink.worker.js';
	let enforceTrustedTypes = false;
	let created = 0;
	try {
		editor.createWebWorker = mockWorkerFactory(() => {});
		globalThis.MonacoEnvironment = {
			getWorkerUrl: () => url,
			createTrustedTypesPolicy() {
				throw new TypeError('Policy already registered');
			}
		};
		globalThis.Worker = class {
			constructor(scriptURL: string) {
				assert.strictEqual(scriptURL, url);
				if (enforceTrustedTypes) throw new TypeError('TrustedScriptURL required');
				created++;
			}
			postMessage() {}
		} as unknown as typeof Worker;

		await manager.getLanguageServiceWorker();
		defaults.setModeConfiguration(modeConfigurationDefault);
		enforceTrustedTypes = true;
		await assert.rejects(manager.getLanguageServiceWorker(), /TrustedScriptURL required/);
		assert.strictEqual(created, 1);
	} finally {
		manager.dispose();
		editor.createWebWorker = originalFactory;
		globalThis.Worker = originalWorker;
		globalThis.MonacoEnvironment = originalEnv;
	}
});
