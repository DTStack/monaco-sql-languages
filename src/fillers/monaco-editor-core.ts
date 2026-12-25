/*---------------------------------------------------------------------------------------------
 *  Copyright (c) Microsoft Corporation. All rights reserved.
 *  Licensed under the MIT License. See License.txt in the project root for license information.
 *--------------------------------------------------------------------------------------------*/

// Webpack 插件注册 SQL 时包根可能尚未初始化，运行时只加载编辑器 API
export * from 'monaco-editor/esm/vs/editor/editor.api.js';
