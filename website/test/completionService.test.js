import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
	FlinkSQL,
	GenericSQL,
	HiveSQL,
	ImpalaSQL,
	MySQL,
	PostgreSQL,
	SparkSQL,
	TrinoSQL
} from 'dt-sql-parser';

import { completionService } from '../src/languages/helpers/completionService';

const dialects = {
	flinksql: FlinkSQL,
	genericsql: GenericSQL,
	hivesql: HiveSQL,
	impalasql: ImpalaSQL,
	mysql: MySQL,
	pgsql: PostgreSQL,
	sparksql: SparkSQL,
	trinosql: TrinoSQL
};

// 这些位置的 TABLE / VIEW 候选可能包含语法关键字，光标处仍需补全对象
const objectCases = {
	sparksql: [
		'INSERT INTO TABLE |',
		'INSERT OVERWRITE TABLE |',
		'INSERT INTO TABLE |orders SELECT * FROM src',
		'INSERT OVERWRITE TABLE |orders SELECT * FROM src',
		'DESCRIBE TABLE |orders',
		'DESCRIBE EXTENDED |orders',
		'DESCRIBE FORMATTED |orders',
		'SELECT * FROM LATERAL |',
		'SELECT * FROM LATERAL |range(3)'
	],
	hivesql: ['DESCRIBE FORMATTED |orders', 'DESC FORMATTED |'],
	mysql: ['DELETE QUICK |orders FROM orders']
};

for (const [languageId, Parser] of Object.entries(dialects)) {
	const parser = new Parser();

	// 用 | 标记光标，保留光标右侧的 SQL，验证只读取实体和光标之间的文本
	const complete = async (input) => {
		const [prefix, suffix] = input.split('|');
		const sql = prefix + suffix;
		const lines = prefix.split('\n');
		const position = { lineNumber: lines.length, column: lines.at(-1).length + 1 };
		const model = {
			getLanguageId: () => languageId,
			getValueInRange: ({ startLineNumber, startColumn, endLineNumber, endColumn }) => {
				const range = sql.split('\n').slice(startLineNumber - 1, endLineNumber);
				range[range.length - 1] = range.at(-1).slice(0, endColumn - 1);
				return range.join('\n').slice(startColumn - 1);
			}
		};
		const suggestions = parser.getSuggestionAtCaretPosition(sql, position);
		assert.ok(suggestions, input);
		const entities = suggestions.syntax.length ? parser.getAllEntities(sql, position) : null;
		const items = await completionService(model, position, {}, suggestions, entities, []);
		assert.deepEqual(
			items.filter((item) => item.detail === 'keyword').map((item) => item.label),
			suggestions.keywords,
			input
		);
		return items.filter((item) => item.detail !== 'keyword');
	};

	for (const input of [
		'SELECT * FROM orders |',
		'SELECT * FROM db.orders   |',
		'SELECT * FROM db.\n  orders |',
		'SELECT * FROM orders\n  |',
		'SELECT * FROM foo\n JOIN db.\n  orders |ON foo.id = orders.id',
		'SELECT * FROM orders, customers |',
		'SELECT * FROM (SELECT * FROM orders |) sub',
		'SELECT *\nFROM orders\t|WHERE id = 1',
		'SELECT * FROM orders JOIN customers |ON orders.id = customers.id',
		'WITH tmp AS (SELECT 1 AS id) SELECT * FROM tmp |'
	]) {
		test(languageId + ' suppresses object suggestions: ' + JSON.stringify(input), async () => {
			assert.deepEqual(await complete(input), []);
		});
	}

	for (const input of [
		'SELECT * FROM |orders',
		'SELECT * FROM ord|',
		'SELECT * FROM db.|orders',
		'SELECT * FROM db. |orders',
		'SELECT * FROM db.\n  |orders',
		'SELECT * FROM orders, |customers',
		'SELECT * FROM orders JOIN |customers ON orders.id = customers.id',
		...(objectCases[languageId] ?? [])
	]) {
		test(languageId + ' retains object suggestions: ' + input, async () => {
			const items = await complete(input);
			assert.ok(
				items.some((item) => ['Remote: table', 'Remote: view'].includes(item.detail))
			);
		});
	}

	// 表名后允许继续输入列名，前一条查询中的同名表不能影响当前语句
	if (languageId === 'mysql' || languageId === 'hivesql') {
		for (const statement of [
			'DESCRIBE orders |',
			'DESC orders |id',
			'SELECT * FROM orders; DESCRIBE orders |id',
			...(languageId === 'mysql' ? ['EXPLAIN orders |id'] : ['DESCRIBE FORMATTED orders |id'])
		]) {
			test(languageId + ' retains column suggestions: ' + statement, async () => {
				const items = await complete('CREATE TABLE orders (id INT); ' + statement);
				assert.ok(items.some((item) => item.label === 'id(INT)'));
			});
		}
	}

	test(languageId + ' retains source tables in JOIN conditions', async () => {
		const items = await complete(
			'SELECT * FROM orders JOIN customers ON |orders.id = customers.id'
		);
		assert.ok(items.some((item) => item.label === 'orders'));
	});
}
