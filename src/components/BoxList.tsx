import { useDroppable } from '@dnd-kit/core';
import { useEffect, useRef } from 'react';
import { Box, useStore } from '../state/store';
import { Sprite } from './Sprite';

function BoxTab({ box, index, active }: { box: Box; index: number; active: boolean }) {
  const { dispatch } = useStore();
  const { setNodeRef, isOver } = useDroppable({ id: `box:${index}`, data: { kind: 'box', box: index } });
  const ref = useRef<HTMLButtonElement | null>(null);
  const filled = box.slots.filter(Boolean);
  const got = filled.filter((m) => m!.obtained).length;
  const first = filled[0];
  const complete = filled.length > 0 && got === filled.length;

  useEffect(() => {
    const el = ref.current;
    if (!active || !el) return;
    const strip = el.parentElement;
    if (strip && strip.scrollWidth > strip.clientWidth) {
      // Horizontal strip (phones): scroll just the strip
      strip.scrollTo({ left: el.offsetLeft - strip.clientWidth / 2 + el.clientWidth / 2, behavior: 'smooth' });
    } else if (strip) {
      const top = el.offsetTop; // the strip is position: relative, so offsets are measured from it
      if (top < strip.scrollTop || top + el.clientHeight > strip.scrollTop + strip.clientHeight) strip.scrollTop = top - strip.clientHeight / 2;
    }
  }, [active]);

  return (
    <button
      ref={(el) => { setNodeRef(el); ref.current = el; }}
      className={`box-tab ${active ? 'active' : ''} ${isOver ? 'over' : ''} ${complete ? 'complete' : ''}`}
      onClick={() => dispatch({ type: 'setBox', box: index })}
    >
      <span className="box-tab-icon">{first ? <Sprite monKey={first.key} shiny={first.shiny} size={32} /> : <span className="box-tab-empty" />}</span>
      <span className="box-tab-text">
        <span className="box-tab-name">{box.name}</span>
        <span className="box-tab-meta">
          {filled.length ? `${got}/${filled.length}` : 'empty'}
        </span>
      </span>
      {filled.length > 0 && (
        <span className="box-tab-bar" aria-hidden>
          <span style={{ width: `${(got / filled.length) * 100}%` }} />
        </span>
      )}
    </button>
  );
}

export function BoxList() {
  const { collection, dispatch } = useStore();
  return (
    <aside className="box-list">
      <div className="panel-head">
        <span>Boxes</span>
        <button className="icon-btn small" onClick={() => dispatch({ type: 'addBox' })} title="Add box">＋</button>
      </div>
      <div className="box-list-scroll">
        {collection.boxes.map((b, i) => (
          <BoxTab key={b.id} box={b} index={i} active={i === collection.activeBox} />
        ))}
        <button className="box-tab add-box-chip" onClick={() => dispatch({ type: 'addBox' })} aria-label="Add box">＋</button>
      </div>
      <p className="hint">Drag a Pokémon onto a box to move it there.</p>
    </aside>
  );
}
