import { useDraggable, useDroppable } from '@dnd-kit/core';
import { useEffect, useRef, useState } from 'react';
import { BY_KEY, padDex } from '../data/dex';
import { Mon, Pos, useStore } from '../state/store';
import { Sprite } from './Sprite';

export type InsertSide = 'before' | 'after';
export interface DropHint {
  pos: Pos;
  side: InsertSide;
}

interface SlotProps {
  mon: Mon | null;
  pos: Pos;
  highlighted: boolean;
  insertSide: InsertSide | null;
  selected: boolean;
  onOpen: (pos: Pos, e?: React.MouseEvent) => void;
}

function Slot({ mon, pos, highlighted, insertSide, selected, onOpen }: SlotProps) {
  const id = `${pos.box}:${pos.slot}`;
  const { setNodeRef: dropRef, isOver } = useDroppable({ id: `slot:${id}`, data: { kind: 'slot', pos } });
  const { setNodeRef: dragRef, listeners, attributes, isDragging } = useDraggable({
    id: `mon:${id}`,
    data: { kind: 'mon', pos, mon },
    disabled: !mon,
  });
  const entry = mon ? BY_KEY.get(mon.key) : null;
  return (
    <div
      ref={dropRef}
      className={[
        'slot',
        mon ? 'filled' : 'empty',
        mon && !mon.obtained ? 'unobtained' : '',
        mon?.shiny ? 'shiny' : '',
        isOver ? 'over' : '',
        isDragging ? 'dragging' : '',
        highlighted ? 'highlight' : '',
        insertSide ? `insert-${insertSide}` : '',
        selected ? 'selected' : '',
      ].join(' ')}
    >
      <button
        ref={dragRef}
        className="slot-btn"
        {...listeners}
        {...(mon ? attributes : {})}
        onClick={(e) => onOpen(pos, e)}
        title={entry ? `${entry.name} · #${padDex(entry.id)}${mon?.gmax ? ' · Gigantamax' : ''}${mon?.obtained ? ' · obtained' : ' · not obtained'}` : 'Empty slot — click to add'}
        aria-label={entry ? entry.name : 'Empty slot'}
      >
        {mon && <Sprite monKey={mon.key} shiny={mon.shiny} size={68} />}
        {mon?.obtained && <span className="badge-check" aria-hidden>✓</span>}
        {mon?.shiny && <span className="badge-shiny" aria-hidden>✦</span>}
        {mon?.gmax && <span className="badge-gmax" aria-hidden title="Gigantamax">G</span>}
        {entry?.gender && <span className={`badge-gender ${entry.gender === '♀' ? 'f' : 'm'}`} aria-hidden>{entry.gender}</span>}
        {!mon && <span className="slot-plus" aria-hidden>+</span>}
      </button>
    </div>
  );
}

function NavDrop({ dir, onClick, disabled }: { dir: -1 | 1; onClick: () => void; disabled: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: `nav:${dir}`, data: { kind: 'nav', dir } });
  return (
    <button ref={setNodeRef} className={`nav-btn ${isOver ? 'over' : ''}`} onClick={onClick} disabled={disabled} aria-label={dir < 0 ? 'Previous box' : 'Next box'}>
      {dir < 0 ? '‹' : '›'}
    </button>
  );
}

export function BoxView({ highlight, hint, onOpen, markMode, selected }: {
  highlight: Pos | null;
  hint: DropHint | null;
  onOpen: (p: Pos, e?: React.MouseEvent) => void;
  markMode: boolean;
  selected: Set<string>;
}) {
  const { collection, dispatch } = useStore();
  const bi = collection.activeBox;
  const box = collection.boxes[bi];
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState(box.name);
  const [menu, setMenu] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => setName(box.name), [box.name, box.id]);
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => !menuRef.current?.contains(e.target as Node) && setMenu(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, [menu]);

  const filled = box.slots.filter(Boolean).length;
  const got = box.slots.filter((m) => m?.obtained).length;
  const commit = () => {
    setEditing(false);
    if (name.trim() && name !== box.name) dispatch({ type: 'renameBox', box: bi, name: name.trim() });
    else setName(box.name);
  };
  const act = (action: 'clear' | 'obtainAll' | 'unobtainAll' | 'sort' | 'compact') => {
    setMenu(false);
    dispatch({ type: 'boxAction', box: bi, action });
  };

  return (
    <section className={`box-view ${markMode ? 'mark-mode' : ''}`}>
      <div className="box-head">
        <NavDrop dir={-1} disabled={bi === 0} onClick={() => dispatch({ type: 'setBox', box: bi - 1 })} />
        <div className="box-title">
          {editing ? (
            <input
              className="box-name-input"
              value={name}
              autoFocus
              maxLength={40}
              onChange={(e) => setName(e.target.value)}
              onBlur={commit}
              onKeyDown={(e) => {
                if (e.key === 'Enter') commit();
                if (e.key === 'Escape') { setName(box.name); setEditing(false); }
              }}
            />
          ) : (
            <button className="box-name" onClick={() => setEditing(true)} title="Click to rename">
              {box.name}
            </button>
          )}
          <span className="box-sub">
            {bi + 1} / {collection.boxes.length} · {filled}/30 filled · {got} obtained
          </span>
        </div>
        <NavDrop dir={1} disabled={bi === collection.boxes.length - 1} onClick={() => dispatch({ type: 'setBox', box: bi + 1 })} />
        <div className="box-menu" ref={menuRef}>
          <button className="icon-btn" onClick={() => setMenu((m) => !m)} aria-label="Box options">⋯</button>
          {menu && (
            <div className="dropdown">
              <button onClick={() => { setMenu(false); setEditing(true); }}>Rename box</button>
              <button onClick={() => act('sort')}>Sort by Dex number</button>
              <button onClick={() => act('compact')}>Remove gaps</button>
              <button onClick={() => act('obtainAll')}>Mark all obtained</button>
              <button onClick={() => act('unobtainAll')}>Mark all not obtained</button>
              <hr />
              <button onClick={() => { setMenu(false); dispatch({ type: 'shiftBox', box: bi, dir: -1 }); }} disabled={bi === 0}>Move box left</button>
              <button onClick={() => { setMenu(false); dispatch({ type: 'shiftBox', box: bi, dir: 1 }); }} disabled={bi === collection.boxes.length - 1}>Move box right</button>
              <hr />
              <button className="danger" onClick={() => act('clear')}>Empty this box</button>
              <button className="danger" onClick={() => { setMenu(false); dispatch({ type: 'deleteBox', box: bi }); }}>Delete box</button>
            </div>
          )}
        </div>
      </div>
      <div className="box-grid">
        {box.slots.map((mon, s) => (
          <Slot
            key={mon?.uid ?? `e${s}`}
            mon={mon}
            pos={{ box: bi, slot: s }}
            highlighted={!!highlight && highlight.box === bi && highlight.slot === s}
            insertSide={hint && hint.pos.box === bi && hint.pos.slot === s ? hint.side : null}
            selected={!!mon && selected.has(mon.uid)}
            onOpen={onOpen}
          />
        ))}
      </div>
    </section>
  );
}
