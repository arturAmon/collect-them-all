import { useEffect, useMemo, useRef, useState } from 'react';
import { BY_KEY, DexEntry, padDex, searchEntries } from '../data/dex';
import { Collection, Pos, iterMons, posLabel, useStore } from '../state/store';
import { Sprite } from './Sprite';
import { isTouch } from '../device';

/** Where a missing entry would go: right after the closest lower dex entry already in the boxes. */
function suggestSpot(c: Collection, e: DexEntry): { pos: Pos; after?: string } {
  let best: { order: number; pos: Pos; name: string } | null = null;
  let firstPos: Pos | null = null;
  for (const { mon, pos } of iterMons(c)) {
    const o = BY_KEY.get(mon.key)!;
    firstPos ??= pos;
    if (o.order < e.order && (!best || o.order >= best.order)) best = { order: o.order, pos, name: o.name };
  }
  if (!best) return { pos: firstPos ?? { box: 0, slot: 0 } };
  let { box, slot } = best.pos;
  slot++;
  if (slot >= 30) { slot = 0; box++; }
  return { pos: { box, slot }, after: best.name };
}

export function SearchBox({ onJump, onInsert }: { onJump: (p: Pos) => void; onInsert: (e: DexEntry, p: Pos) => void }) {
  const { state, collection, dispatch } = useStore();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState<DexEntry | null>(null);
  const ref = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => searchEntries(q, 8), [q]);

  useEffect(() => {
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const key = (e: KeyboardEvent) => {
      if ((e.key === '/' || (e.key === 'k' && (e.ctrlKey || e.metaKey))) && !(e.target as HTMLElement).closest('input,textarea,select')) {
        e.preventDefault();
        inputRef.current?.focus();
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', key);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', key);
    };
  }, []);

  const found = useMemo(() => {
    if (!sel) return null;
    const here = [...iterMons(collection)].filter(({ mon }) => mon.key === sel.key);
    const elsewhere = state.collections
      .filter((c) => c.id !== collection.id)
      .map((c) => ({ c, hits: [...iterMons(c)].filter(({ mon }) => mon.key === sel.key) }))
      .filter((x) => x.hits.length);
    return { here, elsewhere, suggestion: here.length ? null : suggestSpot(collection, sel) };
  }, [sel, collection, state.collections]);

  const pick = (e: DexEntry) => {
    setSel(e);
    setQ(e.name);
  };

  return (
    <div className="search" ref={ref}>
      <input
        ref={inputRef}
        className="input search-input"
        placeholder={isTouch ? 'Find a Pokémon…' : 'Find a Pokémon…  ( / )'}
        value={q}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQ(e.target.value);
          setSel(null);
          setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && results[0] && !sel) pick(results[0]);
          if (e.key === 'Escape') { setOpen(false); inputRef.current?.blur(); }
        }}
      />
      {open && q.trim() && (
        <div className="search-pop">
          {!sel &&
            results.map((e) => (
              <button key={e.key} className="search-item" onClick={() => pick(e)}>
                <Sprite monKey={e.key} size={32} />
                <span>{e.name}</span>
                <span className="muted small">#{padDex(e.id)}</span>
              </button>
            ))}
          {!sel && !results.length && <div className="pad muted">No matches.</div>}
          {sel && found && (
            <div className="search-result">
              <div className="search-result-head">
                <Sprite monKey={sel.key} size={48} />
                <div>
                  <strong>{sel.name}</strong>
                  <div className="muted small">#{padDex(sel.id)}</div>
                </div>
              </div>
              {found.here.length > 0 ? (
                <>
                  <div className="muted small">In “{collection.name}”:</div>
                  {found.here.map(({ mon, pos }) => (
                    <button key={mon.uid} className="search-hit" onClick={() => { onJump(pos); setOpen(false); }}>
                      <span>{posLabel(collection, pos)}</span>
                      <span className={`tag tiny ${mon.obtained ? 'ok' : ''}`}>{mon.obtained ? 'obtained' : 'not obtained'}</span>
                      {mon.shiny && <span className="shiny-star">✦</span>}
                    </button>
                  ))}
                </>
              ) : (
                found.suggestion && (
                  <>
                    <div className="small">Not in “{collection.name}” yet.</div>
                    <div className="muted small">
                      In Dex order it would go {found.suggestion.after ? <>right after <strong>{found.suggestion.after}</strong>, at </> : 'at '}
                      {collection.boxes[found.suggestion.pos.box] ? posLabel(collection, found.suggestion.pos) : 'a new box at the end'}.
                    </div>
                    <div className="stack-row">
                      <button className="btn small primary" onClick={() => { onInsert(sel, found.suggestion!.pos); setOpen(false); }}>Insert there</button>
                      <button className="btn small" onClick={() => { dispatch({ type: 'addToFirstEmpty', mon: { key: sel.key, obtained: false } }); setOpen(false); }}>Add to first empty slot</button>
                    </div>
                  </>
                )
              )}
              {found.elsewhere.map(({ c, hits }) => (
                <div key={c.id} className="muted small">
                  Also in “{c.name}”: {hits.map((h) => posLabel(c, h.pos)).join('; ')}
                  <button className="link-btn" onClick={() => { dispatch({ type: 'setCollection', id: c.id }); setTimeout(() => onJump(hits[0].pos)); setOpen(false); }}>go</button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
