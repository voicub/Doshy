'use client';
import CrashScreen from './_shell/crash-screen';

/** The same for a crash in the page shell itself (src/app/layout.tsx and what it mounts), which src/app/error.tsx cannot see. It replaces the whole document, so it styles itself. */
export default function GlobalError({ error, retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="en">
      <body
        style={{
          margin: 0,
          background: '#05070a',
          color: '#e6edf3',
          fontFamily: 'system-ui, sans-serif',
        }}
      >
        <CrashScreen error={error} retry={retry} />
      </body>
    </html>
  );
}
