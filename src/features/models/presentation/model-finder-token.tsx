'use client';

const ENV_LINE = 'SKETCHFAB_TOKEN=paste-your-token-here';

/**
 * Three small steps instead of a dead end, shown when a download needs the owner's own Sketchfab token. The token stays in `.env.local` on the
 * server: this page only ever learns, from the next search, whether downloads work.
 */
export default function ModelFinderToken({
  checking,
  onCheck,
}: {
  checking: boolean;
  onCheck: () => void;
}) {
  return (
    <section className="mf-token" aria-label="Set up downloads">
      <h3>Downloading models needs a free Sketchfab token (3 steps)</h3>
      <ol>
        <li>
          Sign in to a free account and copy your API token from{' '}
          <a
            href="https://sketchfab.com/settings/password"
            target="_blank"
            rel="noopener noreferrer"
          >
            sketchfab.com/settings/password
          </a>
          .
        </li>
        <li>
          Add this line to the <code>.env.local</code> file next to <code>package.json</code>{' '}
          (replace the words after the equals sign with your token):
          <code className="mf-envline">{ENV_LINE}</code>
        </li>
        <li>Restart the dev server if it does not notice by itself, then check again.</li>
      </ol>
      <button type="button" className="btn primary" disabled={checking} onClick={onCheck}>
        I added it, check again
      </button>
      <p className="field-note">
        The token stays on this computer&rsquo;s server and is never sent to the browser. Searching
        works without it.
      </p>
    </section>
  );
}
