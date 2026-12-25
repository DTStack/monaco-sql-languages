import type { ReactNode } from 'react';
import './globals.css';

export const metadata = { title: 'MySQL editor | Monaco SQL Languages' };

export default function RootLayout({ children }: { children: ReactNode }) {
	return (
		<html lang="en">
			<body>{children}</body>
		</html>
	);
}
