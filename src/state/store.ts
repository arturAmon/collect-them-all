import { createContext, useContext } from 'react';
import { BY_KEY } from '../data/dex';

export const BOX_SIZE = 30;
export const BOX_COLS = 6;

export interface Mon {
  uid: string;
  key: string;
  shiny?: boolean;
  obtained?: boolean;
  gmax?: boolean;
}
export interface Box {
  id: string;
  name: string;
  slots: (Mon | null)[];
}
export interface Collection {
  id: string;
  name: string;
  boxes: Box[];
  activeBox: number;
}
export interface AppState {
  version: 1;
  collections: Collection[];
  active: string;
}
export interface Pos {
  box: number;
  slot: number;
}

let counter = 0;
export const uid = () => Date.now().toString(36) + (counter++).toString(36) + Math.random().toString(36).slice(2, 6);

export const emptySlots = () => Array<Mon | null>(BOX_SIZE).fill(null);
export const newBox = (name: string, slots?: (Mon | null)[]): Box => ({ id: uid(), name, slots: slots ?? emptySlots() });
export const newCollection = (name: string, boxes?: Box[]): Collection => ({
  id: uid(),
  name,
  boxes: boxes?.length ? boxes : [newBox('Box 1')],
  activeBox: 0,
});

export function initialState(): AppState {
  const c = newCollection('Pokémon HOME', Array.from({ length: 8 }, (_, i) => newBox(`Box ${i + 1}`)));
  return { version: 1, collections: [c], active: c.id };
}

export type Action =
  | { type: 'move'; from: Pos; to: Pos }
  | { type: 'moveToBox'; from: Pos; box: number }
  | { type: 'place'; at: Pos; mon: Omit<Mon, 'uid'> }
  | { type: 'insert'; at: Pos; mon: Omit<Mon, 'uid'> }
  | { type: 'insertMany'; at: Pos; mons: Omit<Mon, 'uid'>[] }
  /** Move a Pokémon so it lands between others; `before` is the slot it should be placed in front of. */
  | { type: 'moveInsert'; from: Pos; before: Pos }
  | { type: 'addToFirstEmpty'; mon: Omit<Mon, 'uid'>; box?: number }
  | { type: 'remove'; at: Pos }
  | { type: 'updateMon'; at: Pos; patch: Partial<Omit<Mon, 'uid'>> }
  | { type: 'setBox'; box: number }
  | { type: 'addBox' }
  | { type: 'deleteBox'; box: number }
  | { type: 'renameBox'; box: number; name: string }
  | { type: 'shiftBox'; box: number; dir: -1 | 1 }
  | { type: 'boxAction'; box: number; action: 'clear' | 'obtainAll' | 'unobtainAll' | 'sort' | 'compact' }
  | { type: 'setCollection'; id: string }
  | { type: 'addCollection'; collection: Collection }
  | { type: 'replaceCollection'; collection: Collection }
  | { type: 'appendBoxes'; boxes: Box[] }
  | { type: 'renameCollection'; name: string }
  | { type: 'deleteCollection'; id: string }
  | { type: 'importState'; state: AppState; mode: 'replace' | 'merge' }
  /**
   * Move several Pokémon (in the given order) so they land together. With `anchorUid` they are
   * inserted just before that Pokémon; otherwise they go from slot `index` onwards.
   */
  | { type: 'moveMany'; uids: string[]; anchorUid?: string; index: number }
  | { type: 'moveManyToBox'; uids: string[]; box: number }
  | { type: 'removeMany'; uids: string[] }
  | { type: 'updateMany'; uids: string[]; patch: Partial<Omit<Mon, 'uid'>> };

const mk = (m: Omit<Mon, 'uid'>): Mon => ({ ...m, uid: uid() });

/** Returns a copy of the active collection, applying `fn` to it. */
function withActive(state: AppState, fn: (c: Collection) => Collection | void): AppState {
  return {
    ...state,
    collections: state.collections.map((c) => {
      if (c.id !== state.active) return c;
      const copy: Collection = { ...c, boxes: c.boxes.map((b) => ({ ...b, slots: [...b.slots] })) };
      return fn(copy) ?? copy;
    }),
  };
}

const clampBox = (c: Collection) => {
  c.activeBox = Math.max(0, Math.min(c.activeBox, c.boxes.length - 1));
};

export const lin = (p: Pos) => p.box * BOX_SIZE + p.slot;
export const fromLin = (i: number): Pos => ({ box: Math.floor(i / BOX_SIZE), slot: i % BOX_SIZE });

const getAt = (c: Collection, i: number) => c.boxes[Math.floor(i / BOX_SIZE)].slots[i % BOX_SIZE];
const putAt = (c: Collection, i: number, m: Mon | null) => (c.boxes[Math.floor(i / BOX_SIZE)].slots[i % BOX_SIZE] = m);
function findUid(c: Collection, id: string): number {
  for (let b = 0; b < c.boxes.length; b++) {
    const s = c.boxes[b].slots.findIndex((m) => m?.uid === id);
    if (s >= 0) return b * BOX_SIZE + s;
  }
  return -1;
}

/**
 * Moves the Pokémon at linear index `f` so it sits just before index `t`, shifting the Pokémon in
 * between toward the nearest gap. Returns the index it landed on.
 */
function moveInsertCore(c: Collection, f: number, t: number): number {
  if (t === f || t === f + 1) return f; // dropped right next to itself
  const total = c.boxes.length * BOX_SIZE;
  const mon = getAt(c, f);
  putAt(c, f, null);
  if (t < f) {
    // Moving backwards: shift the following Pokémon forward until the first gap (at worst the old spot).
    let e = t;
    while (e < total && getAt(c, e)) e++;
    for (let i = e; i > t; i--) putAt(c, i, getAt(c, i - 1));
    putAt(c, t, mon);
    return t;
  }
  // Moving forwards: land just before `t`, pulling the Pokémon in between back into the gap.
  const dest = Math.min(t, total) - 1;
  let e = dest;
  while (e > 0 && getAt(c, e)) e--;
  for (let i = e; i < dest; i++) putAt(c, i, getAt(c, i + 1));
  putAt(c, dest, mon);
  return dest;
}

function insertShift(c: Collection, at: Pos, mon: Mon) {
  // Shift subsequent mons forward until an empty slot absorbs the shift.
  let carry: Mon | null = mon;
  let b = at.box;
  let s = at.slot;
  while (carry) {
    if (b >= c.boxes.length) c.boxes.push(newBox(`Box ${c.boxes.length + 1}`));
    const prev: Mon | null = c.boxes[b].slots[s];
    c.boxes[b].slots[s] = carry;
    carry = prev;
    s++;
    if (s >= BOX_SIZE) { s = 0; b++; }
  }
}

export function reducer(state: AppState, action: Action): AppState {
  switch (action.type) {
    case 'move':
      return withActive(state, (c) => {
        const { from, to } = action;
        if (from.box === to.box && from.slot === to.slot) return;
        const a = c.boxes[from.box].slots[from.slot];
        c.boxes[from.box].slots[from.slot] = c.boxes[to.box].slots[to.slot];
        c.boxes[to.box].slots[to.slot] = a;
      });
    case 'moveToBox':
      return withActive(state, (c) => {
        const target = c.boxes[action.box];
        const idx = target.slots.indexOf(null);
        if (idx < 0 || action.from.box === action.box) return;
        target.slots[idx] = c.boxes[action.from.box].slots[action.from.slot];
        c.boxes[action.from.box].slots[action.from.slot] = null;
      });
    case 'place':
      return withActive(state, (c) => {
        c.boxes[action.at.box].slots[action.at.slot] = mk(action.mon);
      });
    case 'insert':
      return withActive(state, (c) => insertShift(c, action.at, mk(action.mon)));
    case 'insertMany':
      return withActive(state, (c) => {
        let i = lin(action.at);
        for (const m of action.mons) insertShift(c, fromLin(i++), mk(m));
      });
    case 'moveInsert':
      return withActive(state, (c) => {
        moveInsertCore(c, lin(action.from), lin(action.before));
      });
    case 'moveMany':
      return withActive(state, (c) => {
        let index = action.index;
        for (const id of action.uids) {
          if (id === action.anchorUid) continue;
          const f = findUid(c, id);
          if (f < 0) continue;
          const anchor = action.anchorUid ? findUid(c, action.anchorUid) : -1;
          const t = anchor >= 0 ? anchor : index;
          while (t >= c.boxes.length * BOX_SIZE) c.boxes.push(newBox(`Box ${c.boxes.length + 1}`));
          let landed: number;
          if (anchor < 0 && !getAt(c, t)) {
            // Empty target: drop it straight in
            putAt(c, t, getAt(c, f));
            putAt(c, f, null);
            landed = t;
          } else {
            landed = moveInsertCore(c, f, t);
          }
          index = landed + 1;
        }
      });
    case 'moveManyToBox':
      return withActive(state, (c) => {
        const target = c.boxes[action.box];
        for (const id of action.uids) {
          const f = findUid(c, id);
          if (f < 0 || Math.floor(f / BOX_SIZE) === action.box) continue;
          const slot = target.slots.indexOf(null);
          if (slot < 0) break;
          target.slots[slot] = getAt(c, f);
          putAt(c, f, null);
        }
      });
    case 'removeMany':
      return withActive(state, (c) => {
        const ids = new Set(action.uids);
        c.boxes.forEach((b) => (b.slots = b.slots.map((m) => (m && ids.has(m.uid) ? null : m))));
      });
    case 'updateMany':
      return withActive(state, (c) => {
        const ids = new Set(action.uids);
        c.boxes.forEach((b) => (b.slots = b.slots.map((m) => (m && ids.has(m.uid) ? { ...m, ...action.patch } : m))));
      });
    case 'addToFirstEmpty':
      return withActive(state, (c) => {
        const start = action.box ?? c.activeBox;
        const order = [...c.boxes.keys()].slice(start).concat([...c.boxes.keys()].slice(0, start));
        for (const b of order) {
          const i = c.boxes[b].slots.indexOf(null);
          if (i >= 0) { c.boxes[b].slots[i] = mk(action.mon); return; }
        }
        const box = newBox(`Box ${c.boxes.length + 1}`);
        box.slots[0] = mk(action.mon);
        c.boxes.push(box);
      });
    case 'remove':
      return withActive(state, (c) => {
        c.boxes[action.at.box].slots[action.at.slot] = null;
      });
    case 'updateMon':
      return withActive(state, (c) => {
        const m = c.boxes[action.at.box].slots[action.at.slot];
        if (m) c.boxes[action.at.box].slots[action.at.slot] = { ...m, ...action.patch };
      });
    case 'setBox':
      return withActive(state, (c) => {
        c.activeBox = action.box;
        clampBox(c);
      });
    case 'addBox':
      return withActive(state, (c) => {
        c.boxes.push(newBox(`Box ${c.boxes.length + 1}`));
        c.activeBox = c.boxes.length - 1;
      });
    case 'deleteBox':
      return withActive(state, (c) => {
        c.boxes.splice(action.box, 1);
        if (!c.boxes.length) c.boxes.push(newBox('Box 1'));
        if (c.activeBox >= action.box && c.activeBox > 0) c.activeBox--;
        clampBox(c);
      });
    case 'renameBox':
      return withActive(state, (c) => {
        c.boxes[action.box] = { ...c.boxes[action.box], name: action.name };
      });
    case 'shiftBox':
      return withActive(state, (c) => {
        const j = action.box + action.dir;
        if (j < 0 || j >= c.boxes.length) return;
        [c.boxes[action.box], c.boxes[j]] = [c.boxes[j], c.boxes[action.box]];
        if (c.activeBox === action.box) c.activeBox = j;
        else if (c.activeBox === j) c.activeBox = action.box;
      });
    case 'boxAction':
      return withActive(state, (c) => {
        const box = c.boxes[action.box];
        if (action.action === 'clear') box.slots = emptySlots();
        if (action.action === 'obtainAll') box.slots = box.slots.map((m) => (m ? { ...m, obtained: true } : m));
        if (action.action === 'unobtainAll') box.slots = box.slots.map((m) => (m ? { ...m, obtained: false } : m));
        if (action.action === 'compact' || action.action === 'sort') {
          const mons = box.slots.filter((m): m is Mon => !!m);
          if (action.action === 'sort') mons.sort((a, b) => (BY_KEY.get(a.key)?.order ?? 0) - (BY_KEY.get(b.key)?.order ?? 0));
          box.slots = [...mons, ...Array(BOX_SIZE - mons.length).fill(null)];
        }
      });
    case 'setCollection':
      return { ...state, active: action.id };
    case 'addCollection':
      return { ...state, collections: [...state.collections, action.collection], active: action.collection.id };
    case 'replaceCollection':
      return withActive(state, (c) => ({ ...action.collection, id: c.id, name: c.name, activeBox: 0 }));
    case 'appendBoxes':
      return withActive(state, (c) => {
        c.activeBox = c.boxes.length;
        c.boxes.push(...action.boxes);
      });
    case 'renameCollection':
      return withActive(state, (c) => {
        c.name = action.name;
      });
    case 'deleteCollection': {
      const rest = state.collections.filter((c) => c.id !== action.id);
      if (!rest.length) return initialState();
      return { ...state, collections: rest, active: state.active === action.id ? rest[0].id : state.active };
    }
    case 'importState':
      if (action.mode === 'replace') return action.state;
      return {
        ...state,
        collections: [...state.collections, ...action.state.collections.map((c) => ({ ...c, id: uid() }))],
      };
  }
}

// ---------- History (undo/redo) ----------
export interface History {
  past: AppState[];
  present: AppState;
  future: AppState[];
}
export type HistoryAction = Action | { type: 'undo' } | { type: 'redo' };

/** Actions that only change navigation and shouldn't be undo steps. */
const NAV = new Set(['setBox', 'setCollection']);

export function historyReducer(h: History, action: HistoryAction): History {
  if (action.type === 'undo') {
    if (!h.past.length) return h;
    return { past: h.past.slice(0, -1), present: h.past[h.past.length - 1], future: [h.present, ...h.future] };
  }
  if (action.type === 'redo') {
    if (!h.future.length) return h;
    return { past: [...h.past, h.present], present: h.future[0], future: h.future.slice(1) };
  }
  const next = reducer(h.present, action);
  if (next === h.present) return h;
  if (NAV.has(action.type)) return { ...h, present: next };
  return { past: [...h.past, h.present].slice(-60), present: next, future: [] };
}

// ---------- Persistence ----------
const STORAGE_KEY = 'collect-them-all:v1';

export function loadState(): AppState {
  try {
    const s = localStorage.getItem(STORAGE_KEY);
    if (s) {
      const parsed = validateState(JSON.parse(s));
      if (parsed) return parsed;
    }
  } catch {}
  return initialState();
}

export function saveState(state: AppState) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}

/** Validates and normalises unknown JSON into an AppState (or returns null). */
export function validateState(data: unknown): AppState | null {
  if (!data || typeof data !== 'object') return null;
  const d = data as Record<string, unknown>;
  // Accept a single exported collection too
  const rawCollections = Array.isArray(d.collections) ? d.collections : Array.isArray(d.boxes) ? [d] : null;
  if (!rawCollections) return null;
  const collections: Collection[] = [];
  for (const rc of rawCollections as Record<string, unknown>[]) {
    if (!rc || !Array.isArray(rc.boxes)) continue;
    const boxes: Box[] = (rc.boxes as Record<string, unknown>[]).map((rb, i) => {
      const slots = emptySlots();
      if (Array.isArray(rb?.slots)) {
        (rb.slots as unknown[]).slice(0, BOX_SIZE).forEach((m, j) => {
          const mm = m as Record<string, unknown> | null;
          if (mm && typeof mm.key === 'string' && BY_KEY.has(mm.key)) {
            slots[j] = { uid: typeof mm.uid === 'string' ? mm.uid : uid(), key: mm.key, shiny: !!mm.shiny, obtained: !!mm.obtained, gmax: !!mm.gmax || undefined };
          }
        });
      }
      return { id: typeof rb?.id === 'string' ? rb.id : uid(), name: typeof rb?.name === 'string' ? rb.name : `Box ${i + 1}`, slots };
    });
    if (!boxes.length) boxes.push(newBox('Box 1'));
    collections.push({
      id: typeof rc.id === 'string' ? rc.id : uid(),
      name: typeof rc.name === 'string' ? rc.name : 'Imported',
      boxes,
      activeBox: typeof rc.activeBox === 'number' ? Math.min(Math.max(0, rc.activeBox), boxes.length - 1) : 0,
    });
  }
  if (!collections.length) return null;
  const active = typeof d.active === 'string' && collections.some((c) => c.id === d.active) ? d.active : collections[0].id;
  return { version: 1, collections, active };
}

// ---------- Context ----------
export interface StoreCtx {
  state: AppState;
  collection: Collection;
  dispatch: (a: HistoryAction) => void;
  canUndo: boolean;
  canRedo: boolean;
}
export const StoreContext = createContext<StoreCtx>(null!);
export const useStore = () => useContext(StoreContext);

export function* iterMons(c: Collection): Generator<{ mon: Mon; pos: Pos }> {
  for (let b = 0; b < c.boxes.length; b++)
    for (let s = 0; s < BOX_SIZE; s++) {
      const mon = c.boxes[b].slots[s];
      if (mon) yield { mon, pos: { box: b, slot: s } };
    }
}

export const posLabel = (c: Collection, p: Pos) =>
  `${c.boxes[p.box]?.name ?? `Box ${p.box + 1}`} · row ${Math.floor(p.slot / BOX_COLS) + 1}, col ${(p.slot % BOX_COLS) + 1}`;
