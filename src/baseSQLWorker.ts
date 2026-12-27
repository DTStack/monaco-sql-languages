import { BasicSQL } from 'dt-sql-parser/dist/parser/common/basicSQL';
import { worker } from './fillers/monaco-editor-core';
import { Suggestions, ParseError, EntityContext } from 'dt-sql-parser';
import { Position } from './fillers/monaco-editor-core';
import { SemanticContext } from 'dt-sql-parser/dist/parser/common/types';
import type { SerializedTreeNode } from './languageService';

export interface ICreateData {
	languageId: string;
}

type ParseTree = ReturnType<BasicSQL['parse']>;
type ParserWithOptionalTree = BasicSQL & {
	validateAndGetTree?(code: string): { errors: ParseError[]; tree: ParseTree };
};

export abstract class BaseSQLWorker {
	protected abstract _ctx: worker.IWorkerContext;
	protected abstract parser: BasicSQL;
	protected keywords: string[] = [];
	private validatedTree?: { code: string; tree: ParseTree };

	constructor(_ctx: worker.IWorkerContext, _createData: ICreateData) {}

	async doValidation(code: string): Promise<ParseError[]> {
		code = code || this.getTextDocument();
		this.validatedTree = undefined;
		if (!code) return [];

		const parser: ParserWithOptionalTree = this.parser;
		if (typeof parser.validateAndGetTree !== 'function') return parser.validate(code);

		const { errors, tree } = parser.validateAndGetTree(code);
		// 校验和取树的错误恢复策略不同，仅复用最近一次校验通过的全文树
		if (!errors.length) this.validatedTree = { code, tree };
		return errors;
	}

	async getSerializedParseTree(code: string): Promise<SerializedTreeNode | null> {
		if (!code) return Promise.resolve(null);

		const tree = this.validatedTree?.code === code ? this.validatedTree.tree : undefined;
		// 命中时只用空输入获取方言的规则名和词元名，避免再次对全文分词
		const parser = this.parser.createParser(tree ? '' : code);
		const parseTree = tree ?? parser.program();
		const ruleNames = parser.ruleNames;
		const tokenTypeMap = parser.getTokenTypeMap();
		const tokenNameMap = new Map();

		// Revert map key and value
		tokenTypeMap.forEach((tokenType, name) => {
			tokenNameMap.set(tokenType, name);
		});

		function serializeNode(node: any): SerializedTreeNode | null {
			if (!node) return null;

			const isRuleNode = !node.symbol;

			const serializedNode: SerializedTreeNode = {
				ruleName: isRuleNode ? ruleNames[node.ruleIndex] : node.constructor.name,
				text: isRuleNode
					? ''
					: tokenNameMap.get(node.symbol.tokenSource?.type) + ': ' + node.symbol.text,
				children: []
			};

			for (let i = 0; i < node.getChildCount(); i++) {
				const child = node.getChild(i);
				if (child) {
					serializedNode.children.push(serializeNode(child)!);
				}
			}

			return serializedNode;
		}

		return Promise.resolve(serializeNode(parseTree));
	}

	async doCompletion(code: string, position: Position): Promise<Suggestions | null> {
		code = code || this.getTextDocument();
		if (code) {
			const suggestions = this.parser.getSuggestionAtCaretPosition(code, position);
			return Promise.resolve(suggestions);
		}
		return Promise.resolve(null);
	}

	async doCompletionWithEntities(
		code: string,
		position: Position
	): Promise<{
		suggestions: Suggestions | null;
		allEntities: EntityContext[] | null;
		context: SemanticContext | null;
	}> {
		code = code || this.getTextDocument();
		if (code) {
			const suggestions = this.parser.getSuggestionAtCaretPosition(code, position);
			let allEntities = null;
			if (suggestions?.syntax?.length) {
				allEntities = this.parser.getAllEntities(code, position);
			}
			const semanticContext = this.parser.getSemanticContextAtCaretPosition(code, position);

			return Promise.resolve({
				suggestions,
				allEntities,
				context: semanticContext
			});
		}

		return Promise.resolve({
			suggestions: null,
			allEntities: null,
			context: null
		});
	}

	async getAllEntities(code: string, position?: Position): Promise<EntityContext[] | null> {
		code = code || this.getTextDocument();
		if (code) {
			const allEntities = this.parser.getAllEntities(code, position);
			return Promise.resolve(allEntities);
		}
		return Promise.resolve(null);
	}

	private getTextDocument(): string {
		const model = this._ctx.getMirrorModels()[0]; // When there are multiple files open, this will be an array
		return model && model.getValue();
	}
}
