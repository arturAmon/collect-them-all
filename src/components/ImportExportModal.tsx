import { useRef, useState } from 'react';
import { AppState, validateState, useStore } from '../state/store';
import { Modal } from './Modal';

function download(name: string, data: unknown) {
  const blob = new Blob([JSON.stringify(data, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const stamp = () => new Date().toISOString().slice(0, 10);
const safe = (s: string) => s.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'collection';

export function ImportExportModal({ onClose, notify }: { onClose: () => void; notify: (m: string) => void }) {
  const { state, collection, dispatch } = useStore();
  const [text, setText] = useState('');
  const [parsed, setParsed] = useState<AppState | null>(null);
  const [error, setError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const parse = (raw: string) => {
    setText(raw);
    setError('');
    setParsed(null);
    if (!raw.trim()) return;
    try {
      const s = validateState(JSON.parse(raw));
      if (!s) setError("This doesn't look like a Collect Them All export.");
      else setParsed(s);
    } catch {
      setError("Couldn't read that. Make sure it's the full JSON from an export.");
    }
  };

  const doImport = (mode: 'replace' | 'merge') => {
    if (!parsed) return;
    dispatch({ type: 'importState', state: parsed, mode });
    notify(mode === 'replace' ? 'Import complete. Your data was replaced.' : `Added ${parsed.collections.length} collection(s).`);
    onClose();
  };

  const monCount = (s: AppState) => s.collections.reduce((a, c) => a + c.boxes.reduce((x, b) => x + b.slots.filter(Boolean).length, 0), 0);

  return (
    <Modal title="Import / Export" onClose={onClose} wide>
      <div className="io-grid">
        <section>
          <h3 className="section-title">Export</h3>
          <p className="muted small">Download a backup file you can import later or on another device.</p>
          <div className="stack">
            <button className="btn primary" onClick={() => download(`collect-them-all-${stamp()}.json`, state)}>
              Download everything ({state.collections.length} collection{state.collections.length > 1 ? 's' : ''})
            </button>
            <button className="btn" onClick={() => download(`${safe(collection.name)}-${stamp()}.json`, { version: 1, collections: [collection], active: collection.id })}>
              Download only “{collection.name}”
            </button>
            <button
              className="btn"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(JSON.stringify(state));
                  notify('Copied to clipboard.');
                } catch {
                  notify("Couldn't access the clipboard.");
                }
              }}
            >
              Copy to clipboard
            </button>
          </div>
        </section>
        <section>
          <h3 className="section-title">Import</h3>
          <p className="muted small">Choose an exported file, or paste its contents below.</p>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) parse(await f.text());
              e.target.value = '';
            }}
          />
          <button className="btn" onClick={() => fileRef.current?.click()}>Choose file…</button>
          <textarea className="input io-text" placeholder='{"version":1,"collections":[…]}' value={text} onChange={(e) => parse(e.target.value)} />
          {error && <p className="error small">{error}</p>}
          {parsed && (
            <div className="callout">
              Found {parsed.collections.length} collection(s): {parsed.collections.map((c) => `“${c.name}” (${c.boxes.length} boxes)`).join(', ')} · {monCount(parsed)} Pokémon.
              <div className="stack-row">
                <button className="btn primary" onClick={() => doImport('merge')}>Add as new collection(s)</button>
                <button className="btn danger" onClick={() => doImport('replace')}>Replace all my data</button>
              </div>
            </div>
          )}
        </section>
      </div>
    </Modal>
  );
}
