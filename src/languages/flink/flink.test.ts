import * as assert from 'assert';
import { loadLanguage, registerLanguage } from '../../_.contribution';
import { LanguageIdEnum, postfixTokenClass, TokenClassConsts } from '../../common/constants';
import { editor } from '../../fillers/monaco-editor-core';
import { testTokenization } from '../../test/testRunner';

const { KEYWORD, IDENTIFIER, PREDEFINED, TYPE, WHITE, COMMENT, STRING_ESCAPE, IDENTIFIER_QUOTE } =
	TokenClassConsts;

// 仅注册分词器，避免测试模型触发诊断 Worker
const languageId = `${LanguageIdEnum.FLINK}-tokenization-test`;
registerLanguage({ id: languageId, loader: () => import('./flink') });

testTokenization(languageId, [
	[
		{
			line: 'CREATE /* model */ TEMPORARY',
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(KEYWORD) },
				{ startIndex: 6, type: postfixTokenClass(WHITE) },
				{ startIndex: 7, type: postfixTokenClass(TokenClassConsts.COMMENT_QUOTE) },
				{ startIndex: 9, type: postfixTokenClass(COMMENT) },
				{ startIndex: 16, type: postfixTokenClass(TokenClassConsts.COMMENT_QUOTE) },
				{ startIndex: 18, type: postfixTokenClass(WHITE) },
				{ startIndex: 19, type: postfixTokenClass(KEYWORD) }
			]
		},
		{
			line: 'MODEL classifier',
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(KEYWORD) },
				{ startIndex: 5, type: postfixTokenClass(WHITE) },
				{ startIndex: 6, type: postfixTokenClass(IDENTIFIER) }
			]
		}
	]
]);

// 使用实际 SQL 验证 Monarch 输出，按出现顺序检查目标词
function testSQL(name: string, sql: string, expected: Record<string, string[]>) {
	test('Flink ' + name, async () => {
		await loadLanguage(languageId);
		checkTokens(sql, expected);
	});
}

function checkTokens(sql: string, expected: Record<string, string[]>) {
	const lines = sql.split('\n');
	const actual = editor.tokenize(sql, languageId);
	const matches = new Map<string, string[]>();
	actual.forEach((tokens, line) => {
		tokens.forEach((token, index) => {
			const word = lines[line].slice(token.offset, tokens[index + 1]?.offset).toUpperCase();
			const types = matches.get(word) ?? [];
			types.push(token.type);
			matches.set(word, types);
		});
	});
	for (const [word, types] of Object.entries(expected)) {
		assert.deepStrictEqual(
			matches.get(word),
			types.map(postfixTokenClass),
			word + ' in ' + sql
		);
	}
}

testSQL(
	'model DDL and inference',
	`CREATE MODEL m INPUT (message STRING) OUTPUT (category STRING) WITH ('provider' = 'test');
SHOW MODELS;
SELECT * FROM ml_predict(TABLE features, MODEL m, DESCRIPTOR(message));`,
	{
		MODEL: [KEYWORD, KEYWORD],
		MODELS: [KEYWORD],
		INPUT: [KEYWORD],
		OUTPUT: [KEYWORD],
		ML_PREDICT: [PREDEFINED],
		DESCRIPTOR: [PREDEFINED]
	}
);

testSQL(
	'named arguments for inference and vector search',
	`SELECT * FROM ML_PREDICT(
    INPUT => TABLE features, MODEL => MODEL m, ARGS => DESCRIPTOR(message)
);
SELECT * FROM VECTOR_SEARCH(
    TOP_K => 10, COLUMN_TO_SEARCH => DESCRIPTOR(embedding), CONFIG => DEFAULT,
    SEARCH_TABLE => TABLE vectors, COLUMN_TO_QUERY => ARRAY[10, 20]
);`,
	{
		ML_PREDICT: [PREDEFINED],
		VECTOR_SEARCH: [PREDEFINED],
		DESCRIPTOR: [PREDEFINED, PREDEFINED],
		ARGS: [KEYWORD],
		CONFIG: [KEYWORD],
		TOP_K: [KEYWORD],
		COLUMN_TO_SEARCH: [KEYWORD],
		COLUMN_TO_QUERY: [KEYWORD],
		SEARCH_TABLE: [KEYWORD]
	}
);

testSQL(
	'materialized tables and distribution',
	`CREATE MATERIALIZED TABLE stats DISTRIBUTED BY HASH(id) INTO 4 BUCKETS
FRESHNESS = INTERVAL '1' HOUR REFRESH_MODE = CONTINUOUS
AS SELECT id FROM src;
ALTER MATERIALIZED TABLE stats REFRESH;
ALTER MATERIALIZED TABLE stats SUSPEND;
ALTER MATERIALIZED TABLE stats RESUME;
ALTER TABLE src DROP DISTRIBUTION;`,
	{
		MATERIALIZED: [KEYWORD, KEYWORD, KEYWORD, KEYWORD],
		DISTRIBUTED: [KEYWORD],
		HASH: [KEYWORD],
		BUCKETS: [KEYWORD],
		FRESHNESS: [KEYWORD],
		REFRESH_MODE: [KEYWORD],
		CONTINUOUS: [KEYWORD],
		REFRESH: [KEYWORD],
		SUSPEND: [KEYWORD],
		RESUME: [KEYWORD],
		DISTRIBUTION: [KEYWORD]
	}
);

testSQL(
	'nested types, casts and aggregate functions',
	`CREATE TABLE t (doc VARIANT, rec STRUCTURED<'test.P', x MAP<STRING, VARIANT>>);
SELECT SAFE_CAST(doc AS VARIANT), ARRAY_AGG(x RESPECT NULLS) FROM t;`,
	{
		VARIANT: [TYPE, TYPE, TYPE],
		STRUCTURED: [TYPE],
		SAFE_CAST: [PREDEFINED],
		ARRAY_AGG: [PREDEFINED],
		RESPECT: [KEYWORD]
	}
);

testSQL(
	'REPLACE in table DDL and string expressions',
	`CREATE OR REPLACE TABLE dst AS SELECT * FROM src;
CREATE OR replace TEMPORARY TABLE tmp AS SELECT * FROM src;
SELECT name FROM a EXCEPT SELECT REPLACE(name, 'a', 'b') FROM b;
SELECT * FROM t WHERE x IS DISTINCT FROM REPLACE(y, 'a', 'b');`,
	{ REPLACE: [KEYWORD, KEYWORD, PREDEFINED, PREDEFINED] }
);

testSQL(
	'job statements, extended columns and QUALIFY',
	`STOP JOB 'abc' WITH SAVEPOINT
WITH DRAIN;
INSERT INTO dst EXTEND (a INT) SELECT id FROM src;
SELECT x, ROW_NUMBER() OVER (PARTITION BY x ORDER BY ts) AS rn FROM src QUALIFY rn = 1;`,
	{
		STOP: [KEYWORD],
		JOB: [KEYWORD],
		SAVEPOINT: [KEYWORD],
		DRAIN: [KEYWORD],
		EXTEND: [KEYWORD],
		QUALIFY: [KEYWORD]
	}
);

testSQL(
	'EXTRACT time units',
	`SELECT EXTRACT(DOW FROM ts), EXTRACT(DOY FROM ts), EXTRACT(ISODOW FROM ts),
    EXTRACT(ISOYEAR FROM ts), EXTRACT(TIMEZONE_HOUR FROM ts), EXTRACT(TIMEZONE_MINUTE FROM ts)
FROM t;`,
	{
		DOW: [KEYWORD],
		DOY: [KEYWORD],
		ISODOW: [KEYWORD],
		ISOYEAR: [KEYWORD],
		TIMEZONE_HOUR: [KEYWORD],
		TIMEZONE_MINUTE: [KEYWORD]
	}
);

testSQL(
	'LIKE and ILIKE predicates',
	`SHOW PROCEDURES LIKE 'test%';
SHOW PROCEDURES ilike 'test%';`,
	{ LIKE: [TokenClassConsts.OPERATOR_KEYWORD], ILIKE: [TokenClassConsts.OPERATOR_KEYWORD] }
);

testSQL('SPECIFIC table function', 'SELECT * FROM TABLE(SPECIFIC my_udtf(x));', {
	SPECIFIC: [KEYWORD]
});

testSQL('QUARTERS interval qualifier', 'SELECT CAST(x AS INTERVAL QUARTERS) FROM t;', {
	QUARTERS: [KEYWORD]
});

testSQL('IGNORE NULLS in aggregate functions', 'SELECT ARRAY_AGG(region IGNORE NULLS) FROM src;', {
	IGNORE: [KEYWORD]
});

testSQL(
	'quoted identifiers, strings and comments',
	"SELECT `model`, 'REPLACE TABLE', ${input} FROM src; -- CREATE MODEL",
	{
		'`MODEL`': [IDENTIFIER_QUOTE],
		'REPLACE TABLE': [STRING_ESCAPE],
		'${INPUT}': [TokenClassConsts.VARIABLE],
		'-- CREATE MODEL': [COMMENT]
	}
);
