import type { languages } from '../fillers/monaco-editor-core';
import { TokenClassConsts } from './constants';

// 仅匹配有明确上下文的同名词，后续单词和括号仍由各方言自行分词
export const joinDirection: languages.IMonarchLanguageRule = [
	/(?:LEFT|RIGHT)(?=\s+(?:OUTER\s+)?JOIN\b)/i,
	TokenClassConsts.KEYWORD
];

export const leftRightFunction: languages.IMonarchLanguageRule = [
	/(?:LEFT|RIGHT)(?=\s*\()/i,
	TokenClassConsts.PREDEFINED
];

export const truncateTable: languages.IMonarchLanguageRule = [
	/TRUNCATE(?=\s+TABLE\b)/i,
	TokenClassConsts.KEYWORD
];

export const replaceColumns: languages.IMonarchLanguageRule = [
	/REPLACE(?=\s+COLUMNS\b)/i,
	TokenClassConsts.KEYWORD
];
