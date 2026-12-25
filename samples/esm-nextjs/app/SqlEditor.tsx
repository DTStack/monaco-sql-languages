import Editor, { loader } from '@monaco-editor/react';
import * as monaco from 'monaco-editor';
import { LanguageIdEnum } from 'monaco-sql-languages/esm/common/constants.js';
import 'monaco-sql-languages/esm/languages/mysql/mysql.contribution.js';

// Share the local Monaco instance with the SQL contribution.
loader.config({ monaco });

globalThis.MonacoEnvironment = {
	getWorker(_, label) {
		if (label === LanguageIdEnum.MYSQL) {
			return new Worker(
				new URL('monaco-sql-languages/esm/languages/mysql/mysql.worker.js', import.meta.url)
			);
		}
		return new Worker(new URL('monaco-editor/esm/vs/editor/editor.worker.js', import.meta.url));
	}
};

const query = `SELECT customer_id, COUNT(*) AS order_count
FROM orders
GROUP BY customer_id
ORDER BY order_count DESC
LIMIT 10;`;

export default function SqlEditor() {
	return (
		<Editor
			height="55vh"
			language={LanguageIdEnum.MYSQL}
			defaultValue={query}
			options={{
				fontSize: 16,
				minimap: { enabled: false },
				padding: { top: 16 },
				scrollBeyondLastLine: false
			}}
		/>
	);
}
