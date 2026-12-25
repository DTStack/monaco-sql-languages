// 先让 Webpack 插件加载 editor.api 并注入方言，避免经 SQL 主入口重入尚未初始化的注册表
// 保留运行时依赖，同时避免在声明文件中暴露 Monaco 的版本相关路径
import * as api from 'monaco-editor/esm/vs/editor/editor.api.js';

void api;
