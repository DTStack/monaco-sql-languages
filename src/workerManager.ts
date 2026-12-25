import { LanguageServiceDefaults } from './monaco.contribution';
import { BaseSQLWorker, ICreateData } from './baseSQLWorker';
import {
	editor,
	Environment,
	IDisposable,
	ITrustedTypePolicy,
	Uri
} from './fillers/monaco-editor-core';

const STOP_WHEN_IDLE_FOR = 2 * 60 * 1000; // 2min
const workerPolicies = new WeakMap<object, ITrustedTypePolicy>();

// 优先复用宿主的 Monaco 策略，浏览器兜底策略按页面复用，避免重复注册
function getWorkerScriptURL(env: Environment, url: string): string {
	// 宿主可能已返回 TrustedScriptURL，保留对象本身
	if (typeof url !== 'string') return url;
	const { trustedTypes } = globalThis as typeof globalThis & {
		trustedTypes?: { createPolicy: NonNullable<Environment['createTrustedTypesPolicy']> };
	};
	const owner = env.createTrustedTypesPolicy ? env : trustedTypes;
	if (!owner) return url;
	let policy = workerPolicies.get(owner);
	if (!policy) {
		const options = { createScriptURL: (value: string) => value };
		try {
			policy = env.createTrustedTypesPolicy
				? env.createTrustedTypesPolicy('defaultWorkerFactory', options)
				: trustedTypes?.createPolicy('monaco-sql-languages', options);
		} catch {
			// Monaco 可能已注册同名策略，注册失败时仍由浏览器按页面 CSP 检查原始 URL
			return url;
		}
		if (policy) workerPolicies.set(owner, policy);
	}
	// 策略对具体 URL 的拒绝必须传回调用方
	return policy?.createScriptURL ? policy.createScriptURL(url) : url;
}

// 新版 Monaco 由宿主创建 Worker，再按方言入口的初始化顺序发送首条消息和创建参数
async function createSQLWorker(createData: ICreateData): Promise<Worker> {
	const env = globalThis.MonacoEnvironment;
	const label = createData.languageId;
	let worker: Worker;
	if (env?.getWorker) {
		worker = await env.getWorker('workerMain.js', label);
	} else if (env?.getWorkerUrl) {
		const url = env.getWorkerUrl('workerMain.js', label);
		worker = new Worker(getWorkerScriptURL(env, url), {
			name: label,
			type: 'module'
		});
	} else {
		throw new Error('Configure MonacoEnvironment.getWorker or MonacoEnvironment.getWorkerUrl');
	}
	try {
		worker.postMessage('ignore');
		worker.postMessage(createData);
	} catch (error) {
		worker.terminate();
		throw error;
	}
	return worker;
}

export class WorkerManager<T extends BaseSQLWorker> {
	private _defaults: LanguageServiceDefaults;
	private _idleCheckInterval: number;
	private _lastUsedTime: number;
	private _configChangeListener: IDisposable;

	private _worker: editor.MonacoWebWorker<T> | null;
	private _client: Promise<T> | null;

	constructor(defaults: LanguageServiceDefaults) {
		this._defaults = defaults;
		this._worker = null;
		this._client = null;
		this._idleCheckInterval = window.setInterval(() => this._checkIfIdle(), 30 * 1000);
		this._lastUsedTime = 0;
		this._configChangeListener = this._defaults.onDidChange(() => this._stopWorker());
	}

	private _stopWorker(): void {
		if (this._worker) {
			this._worker.dispose();
			this._worker = null;
		}
		this._client = null;
	}

	dispose(): void {
		clearInterval(this._idleCheckInterval);
		this._configChangeListener.dispose();
		this._stopWorker();
	}

	private _checkIfIdle(): void {
		if (!this._worker) {
			return;
		}
		let timePassedSinceLastUsed = Date.now() - this._lastUsedTime;
		if (timePassedSinceLastUsed > STOP_WHEN_IDLE_FOR) {
			this._stopWorker();
		}
	}

	private _createClient(): Promise<T> {
		const { languageId } = this._defaults;
		const createData = { languageId };
		return new Promise<T>((resolve, reject) => {
			let worker: Promise<Worker> | undefined;
			const options = {
				moduleId: languageId,
				label: languageId,
				createData,
				// 旧版通过 moduleId 自行创建，只有新版读取 worker 时才创建并复用实例
				get worker() {
					// Monaco 只订阅创建成功的结果，失败时直接拒绝客户端请求，避免 RPC 一直等待
					return (worker ??= new Promise<Worker>((ready) => {
						createSQLWorker(createData).then(ready, reject);
					}));
				}
			};
			this._worker = editor.createWebWorker<T>(options);
			this._worker.getProxy().then(resolve, reject);
		});
	}

	private _getClient(): Promise<T> {
		this._lastUsedTime = Date.now();

		if (!this._client) {
			const client = this._createClient().catch((error) => {
				// 配置变更后旧请求可能才失败，不能清掉新建的代理
				if (this._client === client) this._stopWorker();
				throw error;
			});
			this._client = client;
		}

		return this._client;
	}

	getLanguageServiceWorker(..._resources: Uri[]): Promise<T> {
		const resources = _resources?.filter(Boolean);
		return this._getClient().then((client) => {
			if (resources && resources?.length && this._worker) {
				this._worker.withSyncedResources(resources);
			}
			return client;
		});
	}
}
