import { useDraggable } from '@dnd-kit/core';
import { useMemo, useState } from 'react';
import { BY_KEY, DexEntry, ENTRIES, FORMS_OF, padDex, searchEntries } from '../data/dex';
import { Mon, Pos, iterMons, posLabel, useStore } from '../state/store';
import { Sprite } from './Sprite';

export interface AddOptions {
  shiny: boolean;
  obtained: boolean;
}

function PickItem({ entry, opts, onAdd, formCount, expanded, onToggle }: {
  entry: DexEntry;
  opts: AddOptions;
  onAdd: (e: DexEntry) => void;
  formCount?: number;
  expanded?: boolean;
  onToggle?: () => void;
}) {
  const { setNodeRef, listeners, attributes, isDragging } = useDraggable({
    id: `pick:${entry.key}`,
    data: { kind: 'pick', key: entry.key },
  });
  return (
    <div className={`pick-row ${entry.form && !formCount ? 'is-form' : ''}`}>
      <button
        ref={setNodeRef}
        {...listeners}
        {...attributes}
        className={`pick-item ${isDragging ? 'dragging' : ''}`}
        onClick={() => onAdd(entry)}
        title="Drag into a box, or click to add to the first empty slot"
      >
        <Sprite monKey={entry.key} shiny={opts.shiny} size={40} />
        <span className="pick-name">{entry.name}</span>
        <span className="pick-num">#{padDex(entry.id)}</span>
      </button>
      {!!formCount && (
        <button className={`form-toggle ${expanded ? 'open' : ''}`} onClick={onToggle} title={`${expanded ? 'Hide' : 'Show'} ${formCount} other form${formCount > 1 ? 's' : ''}`} aria-expanded={expanded}>
          {formCount} <span className="chev">▸</span>
        </button>
      )}
    </div>
  );
}

export function PickerList({ opts, onAdd, autoFocus }: { opts: AddOptions; onAdd: (e: DexEntry) => void; autoFocus?: boolean }) {
  const [q, setQ] = useState('');
  const [gen, setGen] = useState(0);
  const [allForms, setAllForms] = useState(false);
  const [open, setOpen] = useState<Set<number>>(new Set());
  const searching = !!q.trim();
  const list = useMemo(() => {
    if (searching) return searchEntries(q, 150);
    const out: DexEntry[] = [];
    for (const e of ENTRIES) {
      if (gen && e.gen !== gen) continue;
      if (e.form && !allForms && !open.has(e.id)) continue;
      out.push(e);
    }
    return out;
  }, [q, gen, allForms, open, searching]);
  const toggle = (id: number) =>
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  return (
    <div className="picker">
      <div className="picker-filters">
        <input
          className="input"
          placeholder="Search name or #…"
          value={q}
          autoFocus={autoFocus}
          onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && list[0] && onAdd(list[0])}
        />
        <select className="input" value={gen} onChange={(e) => setGen(+e.target.value)} disabled={!!q.trim()} aria-label="Generation filter">
          <option value={0}>All gens</option>
          {Array.from({ length: 9 }, (_, i) => (
            <option key={i} value={i + 1}>Gen {i + 1}</option>
          ))}
        </select>
      </div>
      {!searching && (
        <label className="check picker-forms-toggle small">
          <input type="checkbox" checked={allForms} onChange={(e) => setAllForms(e.target.checked)} /> Show every form
        </label>
      )}
      <div className="pick-list">
        {list.map((e) => {
          const forms = !e.form && !searching && !allForms ? (FORMS_OF.get(e.id)?.length ?? 1) - 1 : 0;
          return <PickItem key={e.key} entry={e} opts={opts} onAdd={onAdd} formCount={forms} expanded={open.has(e.id)} onToggle={() => toggle(e.id)} />;
        })}
        {!list.length && <p className="muted pad">No Pokémon match “{q}”.</p>}
      </div>
    </div>
  );
}

function MissingList({ onJump }: { onJump: (p: Pos) => void }) {
  const { collection, dispatch } = useStore();
  const [q, setQ] = useState('');
  const missing = useMemo(() => [...iterMons(collection)].filter(({ mon }) => !mon.obtained), [collection]);
  const total = useMemo(() => [...iterMons(collection)].length, [collection]);
  const shown = q.trim()
    ? missing.filter(({ mon }) => BY_KEY.get(mon.key)!.name.toLowerCase().includes(q.trim().toLowerCase()))
    : missing;
  const [copied, setCopied] = useState(false);

  const copy = async () => {
    const text = missing
      .map(({ mon, pos }) => {
        const e = BY_KEY.get(mon.key)!;
        return `#${padDex(e.id)} ${e.name}${mon.shiny ? ' (shiny)' : ''}${mon.gmax ? ' (G-Max)' : ''} — ${posLabel(collection, pos)}`;
      })
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  return (
    <div className="missing">
      <div className="missing-summary">
        <div>
          <strong>{missing.length}</strong> of {total} not yet marked as obtained
        </div>
        <button className="btn small" onClick={copy} disabled={!missing.length}>{copied ? 'Copied!' : 'Copy list'}</button>
      </div>
      <input className="input" placeholder="Filter…" value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="missing-list">
        {shown.slice(0, 400).map(({ mon, pos }) => (
          <MissingRow key={mon.uid} mon={mon} pos={pos} label={posLabel(collection, pos)} onJump={onJump} onMark={() => dispatch({ type: 'updateMon', at: pos, patch: { obtained: true } })} />
        ))}
        {shown.length > 400 && <p className="muted pad">…and {shown.length - 400} more. Use the filter to narrow down.</p>}
        {!missing.length && total > 0 && <p className="pad all-done">Everything here is marked obtained. 🎉</p>}
        {!total && <p className="muted pad">This collection is empty. Add Pokémon or start from a box setup.</p>}
      </div>
    </div>
  );
}

function MissingRow({ mon, pos, label, onJump, onMark }: { mon: Mon; pos: Pos; label: string; onJump: (p: Pos) => void; onMark: () => void }) {
  const e = BY_KEY.get(mon.key)!;
  return (
    <div className="missing-row">
      <button className="missing-main" onClick={() => onJump(pos)} title="Show in box">
        <Sprite monKey={mon.key} shiny={mon.shiny} size={36} />
        <span className="missing-text">
          <span>{e.name}{mon.shiny && <span className="shiny-star"> ✦</span>}{mon.gmax && <span className="gmax-text"> G-Max</span>}</span>
          <span className="muted small">#{padDex(e.id)} · {label}</span>
        </span>
      </button>
      <button className="icon-btn small" onClick={onMark} title="Mark obtained" aria-label={`Mark ${e.name} obtained`}>✓</button>
    </div>
  );
}

export function SidePanel({ tab, setTab, opts, setOpts, onAdd, onJump }: {
  tab: 'add' | 'missing';
  setTab: (t: 'add' | 'missing') => void;
  opts: AddOptions;
  setOpts: (o: AddOptions) => void;
  onAdd: (e: DexEntry) => void;
  onJump: (p: Pos) => void;
}) {
  return (
    <aside className="side-panel">
      <div className="tabs" role="tablist">
        <button role="tab" aria-selected={tab === 'add'} className={tab === 'add' ? 'active' : ''} onClick={() => setTab('add')}>Add Pokémon</button>
        <button role="tab" aria-selected={tab === 'missing'} className={tab === 'missing' ? 'active' : ''} onClick={() => setTab('missing')}>Still to obtain</button>
      </div>
      {tab === 'add' ? (
        <>
          <div className="add-opts">
            <label className="check"><input type="checkbox" checked={opts.shiny} onChange={(e) => setOpts({ ...opts, shiny: e.target.checked })} /> Shiny</label>
            <label className="check"><input type="checkbox" checked={opts.obtained} onChange={(e) => setOpts({ ...opts, obtained: e.target.checked })} /> Add as obtained</label>
          </div>
          <PickerList opts={opts} onAdd={onAdd} />
        </>
      ) : (
        <MissingList onJump={onJump} />
      )}
    </aside>
  );
}
