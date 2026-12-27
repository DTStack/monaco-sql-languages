import * as assert from 'assert';
import type { BasicSQL } from 'dt-sql-parser/dist/parser/common/basicSQL';
import { BaseSQLWorker } from '../baseSQLWorker';

// 用不同的规则名区分校验树和默认错误恢复生成的树
function createWorker(withTree = true) {
	const ctx = { host: {}, getMirrorModels: () => [] };
	const inputs: string[] = [];
	const parsed: string[] = [];
	const errors = [{ message: 'invalid SQL' }];
	const validate = (code: string) => (code === 'invalid' ? errors : []);

	class TestWorker extends BaseSQLWorker {
		protected _ctx = ctx;
		protected parser = {
			validate,
			validateAndGetTree: withTree
				? (code: string) => ({
						errors: validate(code),
						tree: { ruleIndex: 0, getChildCount: () => 0 }
					})
				: undefined,
			createParser(code: string) {
				inputs.push(code);
				return {
					ruleNames: ['validated', 'default'],
					getTokenTypeMap: () => new Map(),
					program() {
						parsed.push(code);
						return { ruleIndex: 1, getChildCount: () => 0 };
					}
				};
			}
		} as unknown as BasicSQL;
	}

	return { worker: new TestWorker(ctx, { languageId: 'sql' }), inputs, parsed, errors };
}

test('serializes a matching validation tree only on request', async () => {
	const { worker, inputs, parsed } = createWorker();
	assert.deepStrictEqual(await worker.doValidation('SELECT 1'), []);
	assert.deepStrictEqual(inputs, []);
	const tree = await worker.getSerializedParseTree('SELECT 1');
	assert.deepStrictEqual(tree, { ruleName: 'validated', text: '', children: [] });
	assert.deepStrictEqual(inputs, ['']);
	assert.deepStrictEqual(parsed, []);
});

test('uses default recovery for other documents and errors, then reuses the fixed tree', async () => {
	const { worker, parsed, errors } = createWorker();
	await worker.doValidation('SELECT 1');
	await worker.getSerializedParseTree('SELECT 2');
	assert.deepStrictEqual(await worker.doValidation('invalid'), errors);
	assert.strictEqual((await worker.getSerializedParseTree('invalid'))?.ruleName, 'default');
	await worker.getSerializedParseTree('SELECT 1');
	await worker.doValidation('SELECT 2');
	assert.strictEqual((await worker.getSerializedParseTree('SELECT 2'))?.ruleName, 'validated');
	assert.deepStrictEqual(parsed, ['SELECT 2', 'invalid', 'SELECT 1']);
});

test('keeps validation and tree parsing separate on older parsers', async () => {
	const { worker, parsed, errors } = createWorker(false);
	assert.deepStrictEqual(await worker.doValidation('invalid'), errors);
	await worker.doValidation('SELECT 1');
	await worker.getSerializedParseTree('SELECT 1');
	assert.deepStrictEqual(parsed, ['SELECT 1']);
});
