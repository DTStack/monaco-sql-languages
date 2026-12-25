'use client';

import dynamic from 'next/dynamic';

// Keep Monaco and its language registration out of server rendering.
const SqlEditor = dynamic(() => import('./SqlEditor'), { ssr: false });

export default function Page() {
	return (
		<main>
			<h1>MySQL editor</h1>
			<p>
				Press <kbd>Ctrl</kbd> + <kbd>Space</kbd> for suggestions, or remove the table name
				after <code>FROM</code> to see a syntax error.
			</p>
			<section>
				<SqlEditor />
			</section>
		</main>
	);
}
