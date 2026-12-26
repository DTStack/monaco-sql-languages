/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

import * as assert from 'assert';

import { testTokenization } from '../../test/testRunner';
import { TokenClassConsts, postfixTokenClass } from '../../common/constants';
import { editor, languages } from '../../fillers/monaco-editor-core';
import { language } from './pgsql';

const { IDENTIFIER, TYPE, KEYWORD, KEYWORD_SCOPE } = TokenClassConsts;
const languageId = 'pgsql-context-test';
languages.register({ id: languageId });
languages.setMonarchTokensProvider(languageId, language);

// 按出现顺序断言同名词的分类，避免把字段、变量和数据类型混为一类
function checkTokens(sql: string, expected: Record<string, string[]>) {
	const lines = sql.split('\n');
	const actual = new Map<string, string[]>();
	editor.tokenize(sql, languageId).forEach((tokens, line) => {
		tokens.forEach((token, index) => {
			const word = lines[line].slice(token.offset, tokens[index + 1]?.offset).toUpperCase();
			const types = actual.get(word) ?? [];
			types.push(token.type);
			actual.set(word, types);
		});
	});
	for (const [word, types] of Object.entries(expected)) {
		assert.deepStrictEqual(actual.get(word), types.map(postfixTokenClass), word + ' in ' + sql);
	}
}

test('pgsql highlights the function signature and block in #178', () => {
	checkTokens(
		`CREATE OR REPLACE FUNCTION f(_oPar jsonb) RETURNS jsonb AS $$
BEGIN
    RAISE 'error';
    RETURN _oPar;
END;
$$ LANGUAGE plpgsql;`,
		{
			REPLACE: [KEYWORD],
			JSONB: [TYPE, TYPE],
			BEGIN: [KEYWORD_SCOPE],
			RAISE: [KEYWORD],
			END: [KEYWORD_SCOPE],
			LANGUAGE: [KEYWORD]
		}
	);
});

test('pgsql keeps JSONB and UUID identifiers distinct from casts and return types', () => {
	checkTokens('SELECT jsonb, t.uuid, x::jsonb, y::UUID FROM t;', {
		JSONB: [IDENTIFIER, TYPE],
		UUID: [IDENTIFIER, TYPE]
	});
	checkTokens('SELECT 1 AS declare;\nSELECT id uuid, payload jsonb FROM t;', {
		SELECT: [KEYWORD, KEYWORD],
		UUID: [IDENTIFIER],
		JSONB: [IDENTIFIER]
	});
	checkTokens('SELECT count(uuid) returns FROM t; SELECT returns uuid, setof jsonb FROM t;', {
		UUID: [IDENTIFIER, IDENTIFIER],
		JSONB: [IDENTIFIER]
	});
	checkTokens(
		'CREATE FUNCTION f() RETURNS UUID AS $$BEGIN RETURN uuid; END;$$ LANGUAGE plpgsql;',
		{
			UUID: [TYPE, IDENTIFIER]
		}
	);
});

testTokenization('pgsql', [
	// Comments
	[
		{
			line: '-- a comment',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.COMMENT) }]
		}
	],

	[
		{
			line: '---sticky -- comment',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.COMMENT) }]
		}
	],

	[
		{
			line: '-almost a comment',
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.OPERATOR_SYMBOL) },
				{ startIndex: 1, type: postfixTokenClass(TokenClassConsts.IDENTIFIER) },
				{ startIndex: 7, type: postfixTokenClass(TokenClassConsts.WHITE) },
				{ startIndex: 8, type: postfixTokenClass(TokenClassConsts.IDENTIFIER) },
				{ startIndex: 9, type: postfixTokenClass(TokenClassConsts.WHITE) },
				{ startIndex: 10, type: postfixTokenClass(TokenClassConsts.KEYWORD) }
			]
		}
	],

	[
		{
			line: '/* a full line comment */',
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.COMMENT_QUOTE) },
				{ startIndex: 2, type: postfixTokenClass(TokenClassConsts.COMMENT) },
				{ startIndex: 23, type: postfixTokenClass(TokenClassConsts.COMMENT_QUOTE) }
			]
		}
	],

	[
		{
			line: '/* /// *** /// */',
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.COMMENT_QUOTE) },
				{ startIndex: 2, type: postfixTokenClass(TokenClassConsts.COMMENT) },
				{ startIndex: 15, type: postfixTokenClass(TokenClassConsts.COMMENT_QUOTE) }
			]
		}
	],

	[
		{
			line: 'declare @x int = /* a simple comment */ 1;',
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.KEYWORD_SCOPE) },
				{ startIndex: 7, type: postfixTokenClass(TokenClassConsts.WHITE) },
				{ startIndex: 8, type: postfixTokenClass(TokenClassConsts.IDENTIFIER) },
				{ startIndex: 10, type: postfixTokenClass(TokenClassConsts.WHITE) },
				{ startIndex: 11, type: postfixTokenClass(TokenClassConsts.TYPE) },
				{ startIndex: 14, type: postfixTokenClass(TokenClassConsts.WHITE) },
				{ startIndex: 15, type: postfixTokenClass(TokenClassConsts.OPERATOR_SYMBOL) },
				{ startIndex: 16, type: postfixTokenClass(TokenClassConsts.WHITE) },
				{ startIndex: 17, type: postfixTokenClass(TokenClassConsts.COMMENT_QUOTE) },
				{ startIndex: 19, type: postfixTokenClass(TokenClassConsts.COMMENT) },
				{ startIndex: 37, type: postfixTokenClass(TokenClassConsts.COMMENT_QUOTE) },
				{ startIndex: 39, type: postfixTokenClass(TokenClassConsts.WHITE) },
				{ startIndex: 40, type: postfixTokenClass(TokenClassConsts.NUMBER) },
				{ startIndex: 41, type: postfixTokenClass(TokenClassConsts.DELIMITER) }
			]
		}
	],

	// Not supporting nested comments, as nested comments seem to not be standard?
	// i.e. http://stackoverflow.com/questions/728172/are-there-multiline-comment-delimiters-in-sql-that-are-vendor-agnostic
	[
		{
			line: '@x=/* a /* nested comment  1*/;',
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.IDENTIFIER) },
				{ startIndex: 2, type: postfixTokenClass(TokenClassConsts.OPERATOR_SYMBOL) },
				{ startIndex: 3, type: postfixTokenClass(TokenClassConsts.COMMENT_QUOTE) },
				{ startIndex: 5, type: postfixTokenClass(TokenClassConsts.COMMENT) },
				{ startIndex: 28, type: postfixTokenClass(TokenClassConsts.COMMENT_QUOTE) },
				{ startIndex: 30, type: postfixTokenClass(TokenClassConsts.DELIMITER) }
			]
		}
	],

	[
		{
			line: '@x=/* another comment */ 1*/;',
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.IDENTIFIER) },
				{ startIndex: 2, type: postfixTokenClass(TokenClassConsts.OPERATOR_SYMBOL) },
				{ startIndex: 3, type: postfixTokenClass(TokenClassConsts.COMMENT_QUOTE) },
				{ startIndex: 5, type: postfixTokenClass(TokenClassConsts.COMMENT) },
				{ startIndex: 22, type: postfixTokenClass(TokenClassConsts.COMMENT_QUOTE) },
				{ startIndex: 24, type: postfixTokenClass(TokenClassConsts.WHITE) },
				{ startIndex: 25, type: postfixTokenClass(TokenClassConsts.NUMBER) },
				{ startIndex: 26, type: postfixTokenClass(TokenClassConsts.OPERATOR_SYMBOL) },
				{ startIndex: 28, type: postfixTokenClass(TokenClassConsts.DELIMITER) }
			]
		}
	],

	[
		{
			line: '@x=/*/;',
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.IDENTIFIER) },
				{ startIndex: 2, type: postfixTokenClass(TokenClassConsts.OPERATOR_SYMBOL) },
				{ startIndex: 3, type: postfixTokenClass(TokenClassConsts.COMMENT_QUOTE) },
				{ startIndex: 5, type: postfixTokenClass(TokenClassConsts.COMMENT) }
			]
		}
	],

	// Numbers
	[
		{
			line: '123',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER) }]
		}
	],

	[
		{
			line: '-123',
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.OPERATOR_SYMBOL) },
				{ startIndex: 1, type: postfixTokenClass(TokenClassConsts.NUMBER) }
			]
		}
	],

	[
		{
			line: '0xaBc123',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER_HEX) }]
		}
	],

	[
		{
			line: '0XaBc123',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER_HEX) }]
		}
	],

	[
		{
			line: '0x',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER_HEX) }]
		}
	],

	[
		{
			line: '0x0',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER_HEX) }]
		}
	],

	[
		{
			line: '0xAB_CD',
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER_HEX) },
				{ startIndex: 4, type: postfixTokenClass(TokenClassConsts.IDENTIFIER) }
			]
		}
	],

	[
		{
			line: '$',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER) }]
		}
	],

	[
		{
			line: '$-123',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER) }]
		}
	],

	[
		{
			line: '$-+-123',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER) }]
		}
	],

	[
		{
			line: '$123.5678',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER) }]
		}
	],

	[
		{
			line: '$0.99',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER) }]
		}
	],

	[
		{
			line: '$.99',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER) }]
		}
	],

	[
		{
			line: '$99.',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER) }]
		}
	],

	[
		{
			line: '$0.',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER) }]
		}
	],

	[
		{
			line: '$.0',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER) }]
		}
	],

	[
		{
			line: '.',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.DELIMITER) }]
		}
	],

	[
		{
			line: '123',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER) }]
		}
	],

	[
		{
			line: '123.5678',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER) }]
		}
	],

	[
		{
			line: '0.99',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER) }]
		}
	],

	[
		{
			line: '.99',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER) }]
		}
	],

	[
		{
			line: '99.',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER) }]
		}
	],

	[
		{
			line: '0.',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER) }]
		}
	],

	[
		{
			line: '.0',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER) }]
		}
	],

	[
		{
			line: '1E-2',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER) }]
		}
	],

	[
		{
			line: '1E+2',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER) }]
		}
	],

	[
		{
			line: '1E2',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER) }]
		}
	],

	[
		{
			line: '0.1E2',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER) }]
		}
	],

	[
		{
			line: '1.E2',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER) }]
		}
	],

	[
		{
			line: '.1E2',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.NUMBER) }]
		}
	],

	// Identifiers

	[
		{
			line: 'declare `abc 321`;',
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.KEYWORD_SCOPE) },
				{ startIndex: 7, type: postfixTokenClass(TokenClassConsts.WHITE) },
				{ startIndex: 8, type: postfixTokenClass(TokenClassConsts.IDENTIFIER_QUOTE) },
				{ startIndex: 17, type: postfixTokenClass(TokenClassConsts.DELIMITER) }
			]
		}
	],

	[
		{
			line: '`abc`` 321 `` xyz`',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.IDENTIFIER_QUOTE) }]
		}
	],

	[
		{
			line: '`abc',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.IDENTIFIER_QUOTE) }]
		}
	],

	[
		{
			line: 'declare `abc 321`;',
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.KEYWORD_SCOPE) },
				{ startIndex: 7, type: postfixTokenClass(TokenClassConsts.WHITE) },
				{ startIndex: 8, type: postfixTokenClass(TokenClassConsts.IDENTIFIER_QUOTE) },
				{ startIndex: 17, type: postfixTokenClass(TokenClassConsts.DELIMITER) }
			]
		}
	],

	[
		{
			line: '`abc`` 321 `` xyz`',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.IDENTIFIER_QUOTE) }]
		}
	],

	[
		{
			line: '`abc',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.IDENTIFIER_QUOTE) }]
		}
	],

	[
		{
			line: 'int',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.TYPE) }]
		}
	],

	[
		{
			line: '`int`',
			tokens: [{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.IDENTIFIER_QUOTE) }]
		}
	],

	// Strings
	[
		{
			line: "declare @x='a string';",
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.KEYWORD_SCOPE) },
				{ startIndex: 7, type: postfixTokenClass(TokenClassConsts.WHITE) },
				{ startIndex: 8, type: postfixTokenClass(TokenClassConsts.IDENTIFIER) },
				{ startIndex: 10, type: postfixTokenClass(TokenClassConsts.OPERATOR_SYMBOL) },
				{ startIndex: 11, type: postfixTokenClass(TokenClassConsts.STRING) },
				{ startIndex: 12, type: postfixTokenClass(TokenClassConsts.STRING_ESCAPE) },
				{ startIndex: 20, type: postfixTokenClass(TokenClassConsts.STRING) },
				{ startIndex: 21, type: postfixTokenClass(TokenClassConsts.DELIMITER) }
			]
		}
	],

	[
		{
			line: 'declare @x="a string";',
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.KEYWORD_SCOPE) },
				{ startIndex: 7, type: postfixTokenClass(TokenClassConsts.WHITE) },
				{ startIndex: 8, type: postfixTokenClass(TokenClassConsts.IDENTIFIER) },
				{ startIndex: 10, type: postfixTokenClass(TokenClassConsts.OPERATOR_SYMBOL) },
				{ startIndex: 11, type: postfixTokenClass(TokenClassConsts.STRING) },
				{ startIndex: 12, type: postfixTokenClass(TokenClassConsts.STRING_ESCAPE) },
				{ startIndex: 20, type: postfixTokenClass(TokenClassConsts.STRING) },
				{ startIndex: 21, type: postfixTokenClass(TokenClassConsts.DELIMITER) }
			]
		}
	],

	[
		{
			line: "'a '' string with quotes'",
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.STRING) },
				{ startIndex: 1, type: postfixTokenClass(TokenClassConsts.STRING_ESCAPE) },
				{ startIndex: 3, type: postfixTokenClass(TokenClassConsts.STRING) },
				{ startIndex: 5, type: postfixTokenClass(TokenClassConsts.STRING_ESCAPE) },
				{ startIndex: 24, type: postfixTokenClass(TokenClassConsts.STRING) }
			]
		}
	],

	[
		{
			line: '"a "" string with quotes"',
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.STRING) },
				{ startIndex: 1, type: postfixTokenClass(TokenClassConsts.STRING_ESCAPE) },
				{ startIndex: 3, type: postfixTokenClass(TokenClassConsts.STRING) },
				{ startIndex: 5, type: postfixTokenClass(TokenClassConsts.STRING_ESCAPE) },
				{ startIndex: 24, type: postfixTokenClass(TokenClassConsts.STRING) }
			]
		}
	],

	[
		{
			line: "'a \" string with quotes'",
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.STRING) },
				{ startIndex: 1, type: postfixTokenClass(TokenClassConsts.STRING_ESCAPE) },
				{ startIndex: 23, type: postfixTokenClass(TokenClassConsts.STRING) }
			]
		}
	],

	[
		{
			line: '"a ` string with quotes"',
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.STRING) },
				{ startIndex: 1, type: postfixTokenClass(TokenClassConsts.STRING_ESCAPE) },
				{ startIndex: 23, type: postfixTokenClass(TokenClassConsts.STRING) }
			]
		}
	],

	[
		{
			line: "'a -- string with comment'",
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.STRING) },
				{ startIndex: 1, type: postfixTokenClass(TokenClassConsts.STRING_ESCAPE) },
				{ startIndex: 25, type: postfixTokenClass(TokenClassConsts.STRING) }
			]
		}
	],

	[
		{
			line: '"a -- string with comment"',
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.STRING) },
				{ startIndex: 1, type: postfixTokenClass(TokenClassConsts.STRING_ESCAPE) },
				{ startIndex: 25, type: postfixTokenClass(TokenClassConsts.STRING) }
			]
		}
	],

	[
		{
			line: "'a endless string",
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.STRING) },
				{ startIndex: 1, type: postfixTokenClass(TokenClassConsts.STRING_ESCAPE) }
			]
		}
	],

	[
		{
			line: '"a endless string',
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.STRING) },
				{ startIndex: 1, type: postfixTokenClass(TokenClassConsts.STRING_ESCAPE) }
			]
		}
	],

	// Operators
	[
		{
			line: 'SET @x=@x+1',
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.KEYWORD) },
				{ startIndex: 3, type: postfixTokenClass(TokenClassConsts.WHITE) },
				{ startIndex: 4, type: postfixTokenClass(TokenClassConsts.IDENTIFIER) },
				{ startIndex: 6, type: postfixTokenClass(TokenClassConsts.OPERATOR_SYMBOL) },
				{ startIndex: 7, type: postfixTokenClass(TokenClassConsts.IDENTIFIER) },
				{ startIndex: 9, type: postfixTokenClass(TokenClassConsts.OPERATOR_SYMBOL) },
				{ startIndex: 10, type: postfixTokenClass(TokenClassConsts.NUMBER) }
			]
		}
	],

	[
		{
			line: '@x^=@x',
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.IDENTIFIER) },
				{ startIndex: 2, type: postfixTokenClass(TokenClassConsts.OPERATOR_SYMBOL) },
				{ startIndex: 4, type: postfixTokenClass(TokenClassConsts.IDENTIFIER) }
			]
		}
	],

	[
		{
			line: 'WHERE myfield IS NOT NULL',
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.KEYWORD) },
				{ startIndex: 5, type: postfixTokenClass(TokenClassConsts.WHITE) },
				{ startIndex: 6, type: postfixTokenClass(TokenClassConsts.IDENTIFIER) },
				{ startIndex: 13, type: postfixTokenClass(TokenClassConsts.WHITE) },
				{ startIndex: 14, type: postfixTokenClass(TokenClassConsts.OPERATOR_KEYWORD) },
				{ startIndex: 16, type: postfixTokenClass(TokenClassConsts.WHITE) },
				{ startIndex: 17, type: postfixTokenClass(TokenClassConsts.OPERATOR_KEYWORD) },
				{ startIndex: 20, type: postfixTokenClass(TokenClassConsts.WHITE) },
				{ startIndex: 21, type: postfixTokenClass(TokenClassConsts.OPERATOR_KEYWORD) }
			]
		}
	],

	[
		{
			line: 'SELECT * FROM tbl WHERE MyColumn IN (1,2)',
			tokens: [
				{ startIndex: 0, type: postfixTokenClass(TokenClassConsts.KEYWORD) },
				{ startIndex: 6, type: postfixTokenClass(TokenClassConsts.WHITE) },
				{ startIndex: 7, type: postfixTokenClass(TokenClassConsts.OPERATOR_SYMBOL) },
				{ startIndex: 8, type: postfixTokenClass(TokenClassConsts.WHITE) },
				{ startIndex: 9, type: postfixTokenClass(TokenClassConsts.KEYWORD) },
				{ startIndex: 13, type: postfixTokenClass(TokenClassConsts.WHITE) },
				{ startIndex: 14, type: postfixTokenClass(TokenClassConsts.IDENTIFIER) },
				{ startIndex: 17, type: postfixTokenClass(TokenClassConsts.WHITE) },
				{ startIndex: 18, type: postfixTokenClass(TokenClassConsts.KEYWORD) },
				{ startIndex: 23, type: postfixTokenClass(TokenClassConsts.WHITE) },
				{ startIndex: 24, type: postfixTokenClass(TokenClassConsts.IDENTIFIER) },
				{ startIndex: 32, type: postfixTokenClass(TokenClassConsts.WHITE) },
				{ startIndex: 33, type: postfixTokenClass(TokenClassConsts.OPERATOR_KEYWORD) },
				{ startIndex: 35, type: postfixTokenClass(TokenClassConsts.WHITE) },
				{ startIndex: 36, type: postfixTokenClass(TokenClassConsts.DELIMITER_PAREN) },
				{ startIndex: 37, type: postfixTokenClass(TokenClassConsts.NUMBER) },
				{ startIndex: 38, type: postfixTokenClass(TokenClassConsts.DELIMITER) },
				{ startIndex: 39, type: postfixTokenClass(TokenClassConsts.NUMBER) },
				{ startIndex: 40, type: postfixTokenClass(TokenClassConsts.DELIMITER_PAREN) }
			]
		}
	]
]);
