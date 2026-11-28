import { useEffect, useRef, useState } from 'react';
import { iterMons, useStore } from '../state/store';

export function CollectionMenu({ onNewSetup }: { onNewSetup: () => void }) {
  const { state, collection, dispatch } = useStore();
  const [open, setOpen] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const [name, setName] = useState(collection.name);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setName(collection.name);
    setConfirmDelete(false);
  }, [collection.id, collection.name]);
  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && (setOpen(false), setRenaming(false), setConfirmDelete(false));
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [open]);

  const stats = (id: string) => {
    const c = state.collections.find((x) => x.id === id)!;
    const all = [...iterMons(c)];
    return `${all.filter((m) => m.mon.obtained).length}/${all.length}`;
  };

  return (
    <div className="collection-menu" ref={ref}>
      <button className="collection-btn" onClick={() => setOpen((o) => !o)} aria-haspopup="menu">
        <span className="collection-name">{collection.name}</span>
        <span className="caret">▾</span>
      </button>
      {open && (
        <div className="dropdown wide">
          <div className="dropdown-label">Collections</div>
          {state.collections.map((c) => (
            <button
              key={c.id}
              className={c.id === collection.id ? 'active' : ''}
              onClick={() => { dispatch({ type: 'setCollection', id: c.id }); setOpen(false); }}
            >
              <span>{c.name}</span>
              <span className="muted small">{stats(c.id)}</span>
            </button>
          ))}
          <hr />
          <button onClick={() => { setOpen(false); onNewSetup(); }}>＋ New collection / box setup…</button>
          {renaming ? (
            <form
              className="dropdown-form"
              onSubmit={(e) => {
                e.preventDefault();
                if (name.trim()) dispatch({ type: 'renameCollection', name: name.trim() });
                setRenaming(false);
              }}
            >
              <input className="input" value={name} autoFocus maxLength={40} onChange={(e) => setName(e.target.value)} />
              <button className="btn small primary" type="submit">Save</button>
            </form>
          ) : (
            <button onClick={() => setRenaming(true)}>Rename “{collection.name}”</button>
          )}
          {confirmDelete ? (
            <div className="dropdown-form">
              <span className="small">Delete “{collection.name}”?</span>
              <button className="btn small danger" onClick={() => { dispatch({ type: 'deleteCollection', id: collection.id }); setOpen(false); }}>Delete</button>
              <button className="btn small" onClick={() => setConfirmDelete(false)}>Cancel</button>
            </div>
          ) : (
            <button className="danger" onClick={() => setConfirmDelete(true)}>Delete this collection</button>
          )}
        </div>
      )}
    </div>
  );
}
