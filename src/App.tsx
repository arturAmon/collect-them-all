import {
  DndContext,
  DragEndEvent,
  DragMoveEvent,
  DragOverEvent,
  DragOverlay,
  DragStartEvent,
  MouseSensor,
  TouchSensor,
  pointerWithin,
  useDroppable,
  useSensor,
  useSensors,
} from '@dnd-kit/core';
import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { BY_KEY, DexEntry } from './data/dex';
import { BoxList } from './components/BoxList';
import { BoxView, DropHint } from './components/BoxView';
import { CollectionMenu } from './components/CollectionMenu';
import { ImportExportModal } from './components/ImportExportModal';
import { InfoModal } from './components/InfoModal';
import { Modal } from './components/Modal';
import { BoxBuilder } from './components/BoxBuilder';
import { UNDO_HINT } from './device';
import { WhatsNew, shouldShowWhatsNew } from './components/WhatsNew';
import { SearchBox } from './components/SearchBox';
import { AddOptions, PickerList, SidePanel } from './components/SidePanel';
import { Sprite } from './components/Sprite';
import { Mon, Pos, StoreContext, fromLin, historyReducer, iterMons, lin, loadState, saveState } from './state/store';

/** Fraction of a slot's width on each side that counts as "insert between" rather than "swap". */
const EDGE = 0.3;

type ModalState = { type: 'info'; pos: Pos } | { type: 'picker'; pos: Pos } | { type: 'preset' } | { type: 'io' } | { type: 'help' } | { type: 'news' } | null;
type DragInfo = { kind: 'mon'; from: Pos; mon: Mon; group?: string[] } | { kind: 'pick'; key: string };

function Trash({ visible }: { visible: boolean }) {
  const { setNodeRef, isOver } = useDroppable({ id: 'trash', data: { kind: 'trash' } });
  return (
    <div ref={setNodeRef} className={`trash ${visible ? 'visible' : ''} ${isOver ? 'over' : ''}`}>
      🗑 Drop here to remove
    </div>
  );
}

export default function App() {
  const [showNewsOnStart] = useState(shouldShowWhatsNew);
  const [hist, dispatch] = useReducer(historyReducer, null, () => ({ past: [], present: loadState(), future: [] }));
  const state = hist.present;
  const collection = state.collections.find((c) => c.id === state.active) ?? state.collections[0];
  const [modal, setModal] = useState<ModalState>(() => (showNewsOnStart ? { type: 'news' } : null));
  const [tab, setTab] = useState<'add' | 'missing'>('add');
  const [addOpts, setAddOpts] = useState<AddOptions>({ shiny: false, obtained: false });
  const [markMode, setMarkMode] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const lastSelected = useRef<string | null>(null);
  const [highlight, setHighlight] = useState<Pos | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [drag, setDrag] = useState<DragInfo | null>(null);
  const [saveError, setSaveError] = useState(false);
  const [hint, setHint] = useState<DropHint | null>(null);
  const hintRef = useRef<DropHint | null>(null);
  const hoverTimer = useRef<number>();
  const toastTimer = useRef<number>();

  const notify = useCallback((m: string) => {
    setToast(m);
    clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 3200);
  }, []);

  // Persist (debounced) and on leaving the page
  const latest = useRef(state);
  latest.current = state;
  useEffect(() => {
    const t = setTimeout(() => setSaveError(!saveState(state)), 250);
    return () => clearTimeout(t);
  }, [state]);
  useEffect(() => {
    const flush = () => saveState(latest.current);
    window.addEventListener('beforeunload', flush);
    navigator.storage?.persist?.().catch(() => {});
    return () => window.removeEventListener('beforeunload', flush);
  }, []);

  const store = useMemo(
    () => ({ state, collection, dispatch, canUndo: hist.past.length > 0, canRedo: hist.future.length > 0 }),
    [state, collection, hist.past.length, hist.future.length]
  );

  // ---------- Multi-select ----------
  const clearSelection = useCallback(() => {
    setSelected((s) => (s.size ? new Set() : s));
    lastSelected.current = null;
  }, []);
  // Drop selected Pokémon that no longer exist, and clear when switching collections
  useEffect(() => {
    setSelected((sel) => {
      if (!sel.size) return sel;
      const alive = new Set([...iterMons(collection)].map(({ mon }) => mon.uid));
      const next = new Set([...sel].filter((id) => alive.has(id)));
      return next.size === sel.size ? sel : next;
    });
  }, [collection]);
  useEffect(() => clearSelection(), [collection.id, clearSelection]);
  /** Selected Pokémon in box order */
  const orderedSelection = useCallback(
    () => [...iterMons(collection)].filter(({ mon }) => selected.has(mon.uid)).map(({ mon }) => mon.uid),
    [collection, selected]
  );
  const selectRange = (fromUid: string, to: Pos) => {
    const all = [...iterMons(collection)];
    const a = all.findIndex(({ mon }) => mon.uid === fromUid);
    const b = all.findIndex(({ pos }) => pos.box === to.box && pos.slot === to.slot);
    if (a < 0 || b < 0) return;
    const [lo, hi] = a < b ? [a, b] : [b, a];
    setSelected((sel) => new Set([...sel, ...all.slice(lo, hi + 1).map(({ mon }) => mon.uid)]));
  };

  const jump = useCallback((p: Pos) => {
    dispatch({ type: 'setBox', box: p.box });
    setHighlight(p);
    setTimeout(() => setHighlight((h) => (h === p ? null : h)), 2200);
  }, []);

  const openSlot = (p: Pos, e?: React.MouseEvent) => {
    const mon = collection.boxes[p.box].slots[p.slot];
    const additive = !!e && (e.ctrlKey || e.metaKey);
    if (mon && e?.shiftKey && lastSelected.current) {
      selectRange(lastSelected.current, p);
      return;
    }
    if (mon && (additive || selectMode || (e?.shiftKey ?? false))) {
      setSelected((sel) => {
        const next = new Set(sel);
        if (next.has(mon.uid)) next.delete(mon.uid);
        else next.add(mon.uid);
        return next;
      });
      lastSelected.current = mon.uid;
      return;
    }
    if (selectMode || additive || e?.shiftKey) return; // empty slot while selecting: nothing to do
    clearSelection();
    if (!mon) setModal({ type: 'picker', pos: p });
    else if (markMode) dispatch({ type: 'updateMon', at: p, patch: { obtained: !mon.obtained } });
    else setModal({ type: 'info', pos: p });
  };

  const addEntry = useCallback(
    (e: DexEntry) => {
      dispatch({ type: 'addToFirstEmpty', mon: { key: e.key, shiny: addOpts.shiny || undefined, obtained: addOpts.obtained } });
      notify(`Added ${e.name}.`);
    },
    [addOpts, notify]
  );

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement).closest('input,textarea,select,[contenteditable]');
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a' && !typing && !modal) {
        e.preventDefault();
        const box = collection.boxes[collection.activeBox];
        setSelected((sel) => new Set([...sel, ...box.slots.filter((m): m is Mon => !!m).map((m) => m.uid)]));
      } else if (e.key === 'Escape' && !modal && !typing) {
        clearSelection();
        setSelectMode(false);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !typing) {
        e.preventDefault();
        dispatch({ type: e.shiftKey ? 'redo' : 'undo' });
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y' && !typing) {
        e.preventDefault();
        dispatch({ type: 'redo' });
      } else if (!typing && !modal && !e.ctrlKey && !e.metaKey && !e.altKey) {
        if (e.key === 'ArrowLeft') dispatch({ type: 'setBox', box: collection.activeBox - 1 });
        if (e.key === 'ArrowRight') dispatch({ type: 'setBox', box: collection.activeBox + 1 });
        if (e.key.toLowerCase() === 'm') { setMarkMode((m) => !m); setSelectMode(false); }
        if (e.key.toLowerCase() === 's') { setSelectMode((m) => !m); setMarkMode(false); }
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [collection, modal, clearSelection]);

  // ---------- Drag & drop ----------
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } })
  );

  const onDragStart = (e: DragStartEvent) => {
    const d = e.active.data.current as { kind: string; pos?: Pos; mon?: Mon; key?: string };
    if (d.kind === 'mon' && d.pos && d.mon) {
      if (selected.has(d.mon.uid) && selected.size > 1) setDrag({ kind: 'mon', from: d.pos, mon: d.mon, group: orderedSelection() });
      else {
        if (selected.size && !selected.has(d.mon.uid)) clearSelection();
        setDrag({ kind: 'mon', from: d.pos, mon: d.mon });
      }
    }
    else if (d.kind === 'pick' && d.key) setDrag({ kind: 'pick', key: d.key });
  };

  const onDragOver = (e: DragOverEvent) => {
    clearTimeout(hoverTimer.current);
    const d = e.over?.data.current as { kind: string; box?: number; dir?: number } | undefined;
    if (!d) return;
    if (d.kind === 'box' && d.box !== undefined) {
      const b = d.box;
      hoverTimer.current = window.setTimeout(() => dispatch({ type: 'setBox', box: b }), 650);
    }
    if (d.kind === 'nav' && d.dir) {
      const step = () => {
        dispatch({ type: 'setBox', box: latest.current.collections.find((c) => c.id === latest.current.active)!.activeBox + d.dir! });
        hoverTimer.current = window.setTimeout(step, 800);
      };
      hoverTimer.current = window.setTimeout(step, 450);
    }
  };

  /** While dragging over the left/right edge of an occupied slot, show an insertion point instead of a swap. */
  const onDragMove = (e: DragMoveEvent) => {
    const d = e.over?.data.current as { kind: string; pos?: Pos } | undefined;
    let next: DropHint | null = null;
    if (d?.kind === 'slot' && d.pos && e.over && collection.boxes[d.pos.box]?.slots[d.pos.slot]) {
      const ev = e.activatorEvent as MouseEvent | TouchEvent;
      const pt = 'touches' in ev ? ev.touches[0] ?? ev.changedTouches[0] : ev;
      const x = pt.clientX + e.delta.x;
      const rel = (x - e.over.rect.left) / e.over.rect.width;
      const group = drag?.kind === 'mon' ? drag.group : undefined;
      const occupant = collection.boxes[d.pos.box].slots[d.pos.slot]!;
      const side = rel < EDGE ? 'before' : rel > 1 - EDGE ? 'after' : group ? 'before' : null;
      const isSelf = group
        ? group.includes(occupant.uid)
        : drag?.kind === 'mon' && drag.from.box === d.pos.box && drag.from.slot === d.pos.slot;
      if (side && !isSelf) next = { pos: d.pos, side };
    }
    const cur = hintRef.current;
    if (cur?.pos.box !== next?.pos.box || cur?.pos.slot !== next?.pos.slot || cur?.side !== next?.side) {
      hintRef.current = next;
      setHint(next);
    }
  };

  const onDragEnd = (e: DragEndEvent) => {
    clearTimeout(hoverTimer.current);
    const src = drag;
    const insert = hintRef.current;
    setDrag(null);
    hintRef.current = null;
    setHint(null);
    const over = e.over?.data.current as { kind: string; pos?: Pos; box?: number } | undefined;
    if (!src || !over) return;
    const name = (key: string) => BY_KEY.get(key)?.name ?? key;

    if (src.kind === 'mon' && src.group) {
      const ids = src.group;
      const n = ids.length;
      if (over.kind === 'slot' && over.pos) {
        const t = lin(over.pos);
        const occ = collection.boxes[over.pos.box].slots[over.pos.slot];
        if (occ && ids.includes(occ.uid)) return;
        if (!occ) dispatch({ type: 'moveMany', uids: ids, index: t });
        else if (insert?.side === 'after') {
          const nextPos = fromLin(t + 1);
          const next = collection.boxes[nextPos.box]?.slots[nextPos.slot];
          dispatch({ type: 'moveMany', uids: ids, anchorUid: next && !ids.includes(next.uid) ? next.uid : undefined, index: t + 1 });
        } else dispatch({ type: 'moveMany', uids: ids, anchorUid: occ.uid, index: t });
        notify(`Moved ${n} Pokémon. ${UNDO_HINT}`);
      } else if (over.kind === 'box' && over.box !== undefined) {
        const target = collection.boxes[over.box];
        const inBox = new Set(target.slots.filter((m): m is Mon => !!m).map((m) => m.uid));
        const toMove = ids.filter((id) => !inBox.has(id));
        const free = target.slots.filter((m) => !m).length;
        if (!toMove.length) return;
        if (!free) return notify(`${target.name} is full.`);
        dispatch({ type: 'moveManyToBox', uids: toMove, box: over.box });
        notify(free < toMove.length ? `Moved ${free} of ${toMove.length} Pokémon to ${target.name}; it's now full.` : `Moved ${toMove.length} Pokémon to ${target.name}.`);
      } else if (over.kind === 'trash') {
        dispatch({ type: 'removeMany', uids: ids });
        clearSelection();
        notify(`Removed ${n} Pokémon. ${UNDO_HINT}`);
      }
      return;
    }

    if (over.kind === 'slot' && over.pos && insert) {
      const before = insert.side === 'before' ? insert.pos : fromLin(lin(insert.pos) + 1);
      if (src.kind === 'mon') dispatch({ type: 'moveInsert', from: src.from, before });
      else dispatch({ type: 'insert', at: before, mon: { key: src.key, shiny: addOpts.shiny || undefined, obtained: addOpts.obtained } });
    } else if (over.kind === 'slot' && over.pos) {
      if (src.kind === 'mon') dispatch({ type: 'move', from: src.from, to: over.pos });
      else {
        const existing = collection.boxes[over.pos.box].slots[over.pos.slot];
        dispatch({ type: 'place', at: over.pos, mon: { key: src.key, shiny: addOpts.shiny || undefined, obtained: addOpts.obtained } });
        if (existing) notify(`Replaced ${name(existing.key)} with ${name(src.key)}. ${UNDO_HINT}`);
      }
    } else if (over.kind === 'box' && over.box !== undefined) {
      const target = collection.boxes[over.box];
      if (src.kind === 'mon' && src.from.box === over.box) return;
      if (!target.slots.includes(null)) return notify(`${target.name} is full.`);
      if (src.kind === 'mon') dispatch({ type: 'moveToBox', from: src.from, box: over.box });
      else dispatch({ type: 'addToFirstEmpty', box: over.box, mon: { key: src.key, shiny: addOpts.shiny || undefined, obtained: addOpts.obtained } });
      notify(`Moved ${name(src.kind === 'mon' ? src.mon.key : src.key)} to ${target.name}.`);
    } else if (over.kind === 'trash' && src.kind === 'mon') {
      dispatch({ type: 'remove', at: src.from });
      notify(`Removed ${name(src.mon.key)}. ${UNDO_HINT}`);
    }
  };

  const total = useMemo(() => [...iterMons(collection)], [collection]);
  const obtained = total.filter((m) => m.mon.obtained).length;
  const pct = total.length ? Math.round((obtained / total.length) * 100) : 0;

  return (
    <StoreContext.Provider value={store}>
      <DndContext
        sensors={sensors}
        collisionDetection={pointerWithin}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragMove={onDragMove}
        onDragEnd={onDragEnd}
        onDragCancel={() => { clearTimeout(hoverTimer.current); setDrag(null); hintRef.current = null; setHint(null); }}
        autoScroll={false}
      >
        <div className="app">
          <header className="topbar">
            <div className="brand">
              <img src="https://img.pokemondb.net/sprites/home/normal/poke-ball.png" alt="" width={30} height={30} onError={(e) => (e.currentTarget.style.display = 'none')} />
              <span className="brand-text">Collect Them All</span>
            </div>
            <CollectionMenu onNewSetup={() => setModal({ type: 'preset' })} />
            <SearchBox
              onJump={jump}
              onInsert={(e, pos) => {
                dispatch({ type: 'insert', at: pos, mon: { key: e.key, obtained: false } });
                jump(pos);
              }}
            />
            <div className="top-actions">
              <div className="progress" title={`${obtained} of ${total.length} obtained`}>
                <div className="progress-bar"><span style={{ width: `${pct}%` }} /></div>
                <span className="small">{obtained}/{total.length}</span>
              </div>
              <div className="desktop-actions">
              <button className="icon-btn" onClick={() => dispatch({ type: 'undo' })} disabled={!store.canUndo} title="Undo (Ctrl+Z)" aria-label="Undo">↶</button>
              <button className="icon-btn" onClick={() => dispatch({ type: 'redo' })} disabled={!store.canRedo} title="Redo (Ctrl+Y)" aria-label="Redo">↷</button>
              <button
                className={`btn ${selectMode ? 'selecting' : ''}`}
                onClick={() => { setSelectMode((m) => !m); setMarkMode(false); }}
                title="When on, clicking Pokémon selects them so you can move several at once (S). You can also Ctrl+click or Shift+click."
              >
                {selectMode ? '☑ Selecting' : 'Select'}
              </button>
              <button className={`btn ${markMode ? 'success' : ''}`} onClick={() => { setMarkMode((m) => !m); setSelectMode(false); }} title="When on, clicking a Pokémon toggles “obtained” (M)">
                {markMode ? '✓ Marking' : 'Mark mode'}
              </button>
              <button className="btn" onClick={() => setModal({ type: 'preset' })}>Box setups</button>
              <button className="btn" onClick={() => setModal({ type: 'io' })}>Import / Export</button>
              <button className="icon-btn" onClick={() => setModal({ type: 'help' })} aria-label="Help" title="Help">?</button>
              </div>
            </div>
          </header>

          {saveError && <div className="banner">Couldn't save to your browser's storage. Export a backup so you don't lose changes.</div>}
          {selectMode && <div className="banner select">Select mode is on. Tap or click Pokémon to select them, then drag any selected one to move them all. Turn off Select to stop.</div>}
          {markMode && <div className="banner info">Mark mode is on. Tap or click Pokémon to toggle whether you've obtained them in HOME. Turn off Mark to stop.</div>}

          <main className="layout">
            <BoxList />
            <BoxView highlight={highlight} hint={hint} onOpen={openSlot} markMode={markMode} selected={selected} />
            <SidePanel tab={tab} setTab={setTab} opts={addOpts} setOpts={setAddOpts} onAdd={addEntry} onJump={jump} />
          </main>
          <Trash visible={drag?.kind === 'mon'} />
          <nav className="mobile-nav" aria-label="Actions">
            <button onClick={() => dispatch({ type: 'undo' })} disabled={!store.canUndo}><span aria-hidden>↶</span>Undo</button>
            <button onClick={() => dispatch({ type: 'redo' })} disabled={!store.canRedo}><span aria-hidden>↷</span>Redo</button>
            <button className={selectMode ? 'on select' : ''} aria-pressed={selectMode} onClick={() => { setSelectMode((m) => !m); setMarkMode(false); }}><span aria-hidden>☑</span>Select</button>
            <button className={markMode ? 'on mark' : ''} aria-pressed={markMode} onClick={() => { setMarkMode((m) => !m); setSelectMode(false); }}><span aria-hidden>✓</span>Mark</button>
            <button onClick={() => setModal({ type: 'preset' })}><span aria-hidden>▦</span>Setups</button>
            <button onClick={() => setModal({ type: 'io' })}><span aria-hidden>⇅</span>Backup</button>
            <button onClick={() => setModal({ type: 'help' })}><span aria-hidden>?</span>Help</button>
          </nav>
          {selected.size > 0 && !drag && (
            <div className="selection-bar" role="toolbar" aria-label="Selected Pokémon">
              <strong>{selected.size} selected</strong>
              <span className="muted small">Drag any of them to move all</span>
              <button className="btn small" onClick={() => dispatch({ type: 'updateMany', uids: [...selected], patch: { obtained: true } })}>Mark obtained</button>
              <button className="btn small" onClick={() => dispatch({ type: 'updateMany', uids: [...selected], patch: { obtained: false } })}>Mark not obtained</button>
              <button className="btn small danger" onClick={() => { const n = selected.size; dispatch({ type: 'removeMany', uids: [...selected] }); clearSelection(); notify(`Removed ${n} Pokémon. ${UNDO_HINT}`); }}>Remove</button>
              <button className="btn small" onClick={clearSelection} title="Esc">Clear</button>
            </div>
          )}
        </div>

        <DragOverlay dropAnimation={null}>
          {drag && (
            <div className={`drag-ghost ${drag.kind === 'mon' && drag.group ? 'group' : ''}`}>
              <Sprite monKey={drag.kind === 'mon' ? drag.mon.key : drag.key} shiny={drag.kind === 'mon' ? drag.mon.shiny : addOpts.shiny} size={72} />
              {drag.kind === 'mon' && drag.group && <span className="drag-count">{drag.group.length}</span>}
            </div>
          )}
        </DragOverlay>
      </DndContext>

      {modal?.type === 'info' && <InfoModal pos={modal.pos} onClose={() => setModal(null)} />}
      {modal?.type === 'picker' && (
        <Modal title={`Add to ${collection.boxes[modal.pos.box]?.name}, slot ${modal.pos.slot + 1}`} onClose={() => setModal(null)}>
          <div className="add-opts">
            <label className="check"><input type="checkbox" checked={addOpts.shiny} onChange={(e) => setAddOpts({ ...addOpts, shiny: e.target.checked })} /> Shiny</label>
            <label className="check"><input type="checkbox" checked={addOpts.obtained} onChange={(e) => setAddOpts({ ...addOpts, obtained: e.target.checked })} /> Add as obtained</label>
          </div>
          <PickerList
            autoFocus
            opts={addOpts}
            onAdd={(e) => {
              dispatch({ type: 'place', at: modal.pos, mon: { key: e.key, shiny: addOpts.shiny || undefined, obtained: addOpts.obtained } });
              setModal(null);
            }}
          />
        </Modal>
      )}
      {modal?.type === 'preset' && <BoxBuilder onClose={() => setModal(null)} notify={notify} />}
      {modal?.type === 'news' && <WhatsNew onClose={() => setModal(null)} />}
      {modal?.type === 'io' && <ImportExportModal onClose={() => setModal(null)} notify={notify} />}
      {modal?.type === 'help' && (
        <Modal title="How it works" onClose={() => setModal(null)}>
          <ul className="help-list">
            <li>On a phone or tablet, <strong>press and hold</strong> a Pokémon for a moment to start dragging it.</li>
            <li><strong>Drag and drop</strong> Pokémon onto another to swap them, or onto the left/right edge of a slot to insert it there. The Pokémon after it shift along to fill the space. Drop on a box in the left list (or hover over it) to move them to another box. Drop on the bin to remove.</li>
            <li><strong>Move several at once:</strong> Ctrl/⌘+click Pokémon to select them (Shift+click selects a range, Ctrl+A the whole box, or turn on <strong>Select</strong> mode), then drag any selected one. They move together and stay in order. Esc clears the selection.</li>
            <li><strong>Click a Pokémon</strong> to see how to get it on Switch, mark it obtained, make it shiny or remove it.</li>
            <li><strong>Click an empty slot</strong> to pick a Pokémon for it, or drag one in from the “Add Pokémon” panel.</li>
            <li><strong>Mark mode</strong> (M): click Pokémon to quickly tick them off as obtained in your real Pokémon HOME.</li>
            <li><strong>Still to obtain</strong> lists everything not yet ticked off, with its box location.</li>
            <li><strong>Box setups</strong>: build a list of groups (a generation, a game, legendaries, shiny…) and lay them out into boxes, or start from a classic template like Living Dex or Species Dex order.</li>
            <li><strong>Find a Pokémon</strong> (/ or Ctrl+K) shows where it is, or where it belongs in Dex order.</li>
            <li>Use ← → to change boxes and Ctrl+Z / Ctrl+Y to undo and redo.</li>
            <li>Everything is saved in this browser automatically. Use <strong>Import / Export</strong> for backups or to move to another device.</li>
          </ul>
          <p className="small">
            <button className="link-btn" onClick={() => setModal({ type: 'news' })}>See what's new</button>
          </p>
          <h3 className="section-title">Privacy</h3>
          <p className="small">
            Your boxes are saved only in this browser (local storage) so the app can remember them. Nothing is sent to us, and the app uses no cookies, no
            accounts and no tracking. Pokémon images are loaded from pokemondb.net, and the site is hosted on GitHub Pages, so those services see a normal
            web request from your browser.
          </p>
          <p className="muted small">Collect Them All is a fan-made tool and isn't affiliated with Nintendo, Game Freak or The Pokémon Company. Sprites from Pokémon Database, data from PokéAPI.</p>
        </Modal>
      )}
      {toast && !drag && <div className={`toast ${selected.size ? 'raised' : ''}`} role="status">{toast}</div>}
    </StoreContext.Provider>
  );
}
