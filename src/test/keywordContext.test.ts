import * as assert from 'assert';

import { registerLanguage } from '../_.contribution';
import { LanguageIdEnum, postfixTokenClass, TokenClassConsts } from '../common/constants';
import { editor } from '../fillers/monaco-editor-core';
import { testTokenization } from './testRunner';

const { KEYWORD, OPERATOR_KEYWORD, PREDEFINED, COMMENT, IDENTIFIER, STRING, STRING_ESCAPE } =
	TokenClassConsts;

const dialects = [
	{
		name: LanguageIdEnum.PG,
		loader: () => import('../languages/pgsql/pgsql'),
		keywords: ['replace function', 'REPLACE PROCEDURE', 'REPLACE VIEW'],
		joinType: KEYWORD
	},
	{
		name: LanguageIdEnum.MYSQL,
		loader: () => import('../languages/mysql/mysql'),
		keywords: ['REPLACE INTO', 'REPLACE VIEW', 'INSERT INTO', 'TRUNCATE TABLE'],
		functions: ["INSERT('abc', 1, 1, 'x')", 'TRUNCATE(1.2, 0)'],
		joinType: OPERATOR_KEYWORD
	},
	{
		name: LanguageIdEnum.HIVE,
		loader: () => import('../languages/hive/hive'),
		keywords: ['REPLACE COLUMNS']
	},
	{
		name: LanguageIdEnum.IMPALA,
		loader: () => import('../languages/impala/impala'),
		keywords: ['REPLACE COLUMNS', 'TRUNCATE TABLE'],
		functions: ['TRUNCATE(1.2, 0)'],
		joinType: KEYWORD
	},
	{
		name: LanguageIdEnum.SPARK,
		loader: () => import('../languages/spark/spark'),
		keywords: [
			'REPLACE COLUMNS',
			'REPLACE TABLE',
			'REPLACE VIEW',
			'REPLACE GLOBAL TEMP VIEW',
			'REPLACE TEMPORARY VIEW'
		],
		joinType: OPERATOR_KEYWORD
	},
	{
		name: LanguageIdEnum.TRINO,
		loader: () => import('../languages/trino/trino'),
		keywords: ['REPLACE VIEW', 'TRUNCATE TABLE'],
		functions: ['TRUNCATE(1.2)']
	},
	{
		name: LanguageIdEnum.FLINK,
		loader: () => import('../languages/flink/flink'),
		keywords: ['REPLACE TABLE', 'REPLACE TEMPORARY TABLE', 'TRUNCATE TABLE'],
		functions: ['TRUNCATE(1.2, 0)'],
		joinType: OPERATOR_KEYWORD
	}
];

for (const { name, loader, keywords, functions = [], joinType } of dialects) {
	// 仅加载分词器，避免创建测试模型时触发诊断 Worker
	const id = `${name}-keyword-context`;
	registerLanguage({ id, loader });
	testTokenization(id, [
		[
			{
				line: "'REPLACE VIEW'",
				tokens: [
					{ startIndex: 0, type: postfixTokenClass(STRING) },
					{ startIndex: 1, type: postfixTokenClass(STRING_ESCAPE) },
					{ startIndex: 13, type: postfixTokenClass(STRING) }
				]
			}
		],
		[
			{
				line: '-- REPLACE VIEW',
				tokens: [{ startIndex: 0, type: postfixTokenClass(COMMENT) }]
			}
		],
		[{ line: 'REPLACE_ID', tokens: [{ startIndex: 0, type: postfixTokenClass(IDENTIFIER) }] }]
	]);

	test(`${name} distinguishes statement keywords and function calls`, async () => {
		// colorize 会等待懒加载的分词器就绪，tokenize 本身是同步的
		await editor.colorize('', id, {});

		// 只检查首词的分类和边界，后续词仍由方言的原有规则处理
		const check = (sql: string, type: string) => {
			const [first, next] = editor.tokenize(sql, id)[0];
			assert.strictEqual(first.type, postfixTokenClass(type), sql);
			assert.strictEqual(next?.offset, sql.search(/[ (]/), sql);
		};
		check("REPLACE(name, 'a', 'b')", PREDEFINED);
		check('REPLACE VIEWER', PREDEFINED);
		keywords.forEach((sql) => check(sql, KEYWORD));
		functions.forEach((sql) => check(sql, PREDEFINED));
		if (joinType) {
			check('LEFT JOIN', joinType);
			check('right outer join', joinType);
			check('LEFT(name, 2)', PREDEFINED);
			check('right (name, 2)', PREDEFINED);
		}
	});
}
