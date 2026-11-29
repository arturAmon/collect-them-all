import { ALL_DEXES, BY_KEY, DexEntry, DexId, ENTRIES, GAMES, canGmax } from '../data/dex';
import { PARADOX, REGIONAL_EVOS, speciesDexEntries } from './speciesOrder';
import { BOX_COLS, BOX_SIZE, Box, Mon, newBox, uid } from './store';

/**
 * The box builder works like a shopping list: each group adds a set of Pokémon (a generation, a
 * game, legendaries…) with its own filters and style, and the list is laid out into boxes in order.
 */

export type Category = 'legendary' | 'mythical' | 'paradox' | 'baby' | 'gmax' | 'regional' | 'alolan' | 'galarian' | 'hisuian' | 'paldean';

/** Categories that are themselves regional forms (so the "Regional forms" option doesn't apply). */
const REGIONAL_CATS: Partial<Record<Category, string>> = { regional: '', alolan: 'Alolan', galarian: 'Galarian', hisuian: 'Hisuian', paldean: 'Paldean' };
export const isRegionalCategory = (s: Source) => s.kind === 'category' && s.cat in REGIONAL_CATS;
export type Source =
  | { kind: 'all' }
  | { kind: 'gen'; gen: number }
  | { kind: 'debut'; gen: number }
  | { kind: 'game'; game: string }
  | { kind: 'dex'; dex: DexId }
  | { kind: 'category'; cat: Category }
  | { kind: 'empty'; boxes: number };

export type Order = 'national' | 'species' | 'appearance' | 'dex';
export type GenderMode = 'female' | 'male' | 'both';
/** Space left between one group and the next */
export type Gap = 'none' | 'slot' | 'row' | 'box';

export interface Group {
  id: string;
  source: Source;
  regional: boolean;
  otherForms: boolean;
  gender: GenderMode;
  order: Order;
  shiny: boolean;
  gmax: boolean;
  /** Leave out Pokémon (same form and shininess) already added by an earlier group */
  skipDupes: boolean;
}

export const CATEGORY_LABEL: Record<Category, string> = {
  legendary: 'Legendary',
  mythical: 'Mythical',
  paradox: 'Paradox',
  baby: 'Baby',
  gmax: 'Can Gigantamax',
  regional: 'Regional forms (all)',
  alolan: 'Alolan forms',
  galarian: 'Galarian forms',
  hisuian: 'Hisuian forms',
  paldean: 'Paldean forms',
};

export const GAP_LABEL: Record<Gap, string> = {
  none: 'No space',
  slot: 'One empty slot',
  row: 'Start on a new row',
  box: 'Start in a new box',
};

export const ORDER_LABEL: Record<Order, string> = {
  national: 'National Dex',
  species: 'Species Dex (families together)',
  appearance: 'Appearance (by debut generation)',
  dex: 'Game Pokédex order',
};

const ORDER_SHORT: Record<Order, string> = {
  national: 'National Dex order',
  species: 'Species Dex order',
  appearance: 'Appearance order',
  dex: 'Game Pokédex order',
};

export const defaultGroup = (source: Source = { kind: 'all' }): Group => ({
  id: uid(),
  source,
  regional: true,
  otherForms: false,
  gender: 'female',
  order: source.kind === 'game' || source.kind === 'dex' ? 'dex' : source.kind === 'debut' ? 'appearance' : 'national',
  shiny: false,
  gmax: false,
  skipDupes: true,
});

// ---------- Labels ----------
export function sourceTitle(s: Source): string {
  switch (s.kind) {
    case 'all':
      return 'All Pokémon';
    case 'gen':
      return `Gen ${s.gen}`;
    case 'debut':
      return `Debuted in Gen ${s.gen}`;
    case 'game':
      return GAMES.find((g) => g.id === s.game)?.name ?? s.game;
    case 'dex': {
      const d = ALL_DEXES.find((x) => x.id === s.dex);
      return d ? (d.game.dexes.length > 1 ? `${d.game.short} – ${d.name}` : `${d.game.short} (${d.name})`) : s.dex;
    }
    case 'category':
      return CATEGORY_LABEL[s.cat];
    case 'empty':
      return `${s.boxes} empty box${s.boxes === 1 ? '' : 'es'}`;
  }
}

/** Short name used for box titles, e.g. "Gen 1", "Sword/Shield", "Legendary ✦". */
export function groupBoxName(g: Group): string {
  const s = g.source;
  const base =
    s.kind === 'game' ? GAMES.find((x) => x.id === s.game)?.short ?? s.game
    : s.kind === 'dex' ? (() => { const d = ALL_DEXES.find((x) => x.id === s.dex); return d ? (d.game.dexes.length > 1 ? `${d.game.short} ${d.name}` : d.game.short) : s.dex; })()
    : s.kind === 'debut' ? `Gen ${s.gen}`
    : s.kind === 'all' ? 'Dex'
    : sourceTitle(s).replace(' (all)', '');
  return g.shiny ? `✦ ${base}` : base;
}

export function groupDetails(g: Group): string[] {
  if (g.source.kind === 'empty') return [];
  const out: string[] = [];
  if (!isRegionalCategory(g.source)) out.push(g.regional ? 'regional forms' : 'no regional forms');
  if (g.otherForms) out.push('all other forms');
  if (!isRegionalCategory(g.source)) out.push(g.gender === 'both' ? '♀ and ♂' : g.gender === 'female' ? '♀ only' : '♂ only');
  out.push(ORDER_SHORT[g.order]);
  if (g.shiny) out.push('shiny');
  if (g.gmax) out.push('G-Max');
  if (!g.skipDupes) out.push('duplicates allowed');
  return out;
}

// ---------- Selecting entries ----------
const gameOfDex = (dex: DexId) => ALL_DEXES.find((d) => d.id === dex)!.game;

function inSource(e: DexEntry, s: Source): boolean {
  const sp = e.species;
  switch (s.kind) {
    case 'all':
      return true;
    case 'gen':
      return e.gen === s.gen;
    case 'debut':
      return e.debutGen === s.gen;
    case 'game': {
      const g = GAMES.find((x) => x.id === s.game);
      if (!g) return false;
      const speciesIn = g.dexes.some((d) => sp.dex[d.id]) || (g.id === 'bdsp' && e.gen <= 4 && !sp.mythical);
      return speciesIn && formInGame(e, g.id);
    }
    case 'dex':
      return !!sp.dex[s.dex] && formInGame(e, gameOfDex(s.dex).id);
    case 'category':
      if (s.cat === 'legendary') return !!sp.legendary;
      if (s.cat === 'mythical') return !!sp.mythical;
      if (s.cat === 'baby') return !!sp.baby;
      if (s.cat === 'paradox') return sp.key in PARADOX;
      if (s.cat in REGIONAL_CATS) return e.formKind === 'r' && !!e.form?.startsWith(REGIONAL_CATS[s.cat]!);
      return canGmax(e.key);
    case 'empty':
      return false;
  }
}

/** Alternate forms only count for a game if that form actually exists there. */
const formInGame = (e: DexEntry, game: string) => !e.form || e.formKind === 'g' || !!e.games?.includes(game);

function passesFilters(e: DexEntry, g: Group): boolean {
  if (e.formKind === 'r' && !g.regional && !isRegionalCategory(g.source)) return false;
  if (e.formKind === 'f' && !g.otherForms) return false;
  if (g.gender === 'female' && e.gender === '♂') return false;
  if (g.gender === 'male' && e.gender === '♀') return false;
  return true;
}

let speciesIndex: Map<string, number> | null = null;
const speciesRank = () => (speciesIndex ??= new Map(speciesDexEntries(['r', 'g', 'f']).map((e, i) => [e.key, i])));

/** Moves regional-only evolutions (Perrserker, Clodsire…) right after their regional pre-evolution. */
function keepRegionalLinesTogether(entries: DexEntry[]): DexEntry[] {
  let out = [...entries];
  for (const [childKey, [parentKey, region]] of Object.entries(REGIONAL_EVOS)) {
    const child = BY_KEY.get(childKey);
    const parent = BY_KEY.get(parentKey);
    if (!child || !parent) continue;
    const moving = out.filter((e) => e.id === child.id);
    if (!moving.length) continue;
    const rest = out.filter((e) => e.id !== child.id);
    const at = rest.findIndex((e) => e.id === parent.id && e.formKind === 'r' && !!e.form?.startsWith(region));
    if (at < 0) continue;
    out = [...rest.slice(0, at + 1), ...moving, ...rest.slice(at + 1)];
  }
  return out;
}

function sortEntries(list: DexEntry[], g: Group): DexEntry[] {
  const s = g.source;
  if (g.order === 'species') {
    const rank = speciesRank();
    return [...list].sort((a, b) => (rank.get(a.key) ?? 0) - (rank.get(b.key) ?? 0));
  }
  if (g.order === 'appearance') {
    return keepRegionalLinesTogether([...list].sort((a, b) => a.debutGen - b.debutGen || a.id - b.id || a.order - b.order));
  }
  if (g.order === 'dex' && (s.kind === 'game' || s.kind === 'dex')) {
    const dexes = s.kind === 'dex' ? [s.dex] : GAMES.find((x) => x.id === s.game)!.dexes.map((d) => d.id);
    const key = (e: DexEntry) => {
      const i = dexes.findIndex((d) => e.species.dex[d]);
      return i < 0 ? [dexes.length, e.id] : [i, e.species.dex[dexes[i]]!];
    };
    return [...list].sort((a, b) => {
      const [ai, an] = key(a);
      const [bi, bn] = key(b);
      return ai - bi || an - bn || a.order - b.order;
    });
  }
  return [...list].sort((a, b) => a.order - b.order);
}

/** All entries a group would add, before skipping duplicates. */
export function groupEntries(g: Group): DexEntry[] {
  if (g.source.kind === 'empty') return [];
  return sortEntries(ENTRIES.filter((e) => inSource(e, g.source) && passesFilters(e, g)), g);
}

const dupeKey = (key: string, shiny: boolean) => `${key}|${shiny ? 's' : ''}`;

/** Entries per group after skipping duplicates of earlier groups. */
export function resolveGroups(groups: Group[]): DexEntry[][] {
  const seen = new Set<string>();
  return groups.map((g) => {
    const list = groupEntries(g).filter((e) => !g.skipDupes || !seen.has(dupeKey(e.key, g.shiny)));
    list.forEach((e) => seen.add(dupeKey(e.key, g.shiny)));
    return list;
  });
}

// ---------- Laying out boxes ----------
export function buildFromGroups(groups: Group[], gap: Gap): Box[] {
  const resolved = resolveGroups(groups);
  const flat: (Mon | null)[] = [];
  const ranges: { group: Group; start: number; end: number }[] = [];
  const padTo = (n: number) => {
    while (flat.length % n !== 0) flat.push(null);
  };
  groups.forEach((g, gi) => {
    const s = g.source;
    if (s.kind === 'empty') {
      padTo(BOX_SIZE);
      const start = flat.length;
      for (let i = 0; i < s.boxes * BOX_SIZE; i++) flat.push(null);
      ranges.push({ group: g, start, end: flat.length });
      return;
    }
    const entries = resolved[gi];
    if (!entries.length) return;
    if (flat.length) {
      if (gap === 'slot') flat.push(null);
      if (gap === 'row') padTo(BOX_COLS);
      if (gap === 'box') padTo(BOX_SIZE);
    }
    const start = flat.length;
    for (const e of entries) {
      flat.push({ uid: uid(), key: e.key, obtained: false, shiny: g.shiny || undefined, gmax: (g.gmax && canGmax(e.key)) || undefined });
    }
    ranges.push({ group: g, start, end: flat.length });
  });

  const boxes: Box[] = [];
  for (let i = 0; i < flat.length; i += BOX_SIZE) {
    const slots = flat.slice(i, i + BOX_SIZE);
    while (slots.length < BOX_SIZE) slots.push(null);
    boxes.push(newBox('', slots));
  }

  // Names: one group per box → "Gen 1 · 2"; boxes mixing groups → first and last Pokémon.
  const label = (m: Mon) => BY_KEY.get(m.key)!.name.replace(/ [♀♂]$/, '');
  boxes.forEach((b, bi) => {
    const start = bi * BOX_SIZE;
    const end = start + BOX_SIZE;
    const touching = ranges.filter((r) => r.start < end && r.end > start);
    const mons = b.slots.filter((m): m is Mon => !!m);
    if (touching.length === 1 && touching[0].group.source.kind === 'all' && touching[0].group.order === 'national' && mons.length) {
      // Whole-Dex lists keep the classic number names, e.g. "1–30"
      const ids = mons.map((m) => BY_KEY.get(m.key)!.id);
      const lo = Math.min(...ids);
      const hi = Math.max(...ids);
      b.name = (touching[0].group.shiny ? '✦ ' : '') + (lo === hi ? `${lo}` : `${lo}–${hi}`);
    } else if (touching.length === 1 && touching[0].group.source.kind !== 'empty' && touching[0].group.source.kind !== 'all') {
      const r = touching[0];
      const first = Math.floor(r.start / BOX_SIZE);
      const last = Math.floor((r.end - 1) / BOX_SIZE);
      b.name = groupBoxName(r.group) + (last > first ? ` · ${bi - first + 1}` : '');
    } else if (mons.length) {
      const a = label(mons[0]);
      const z = label(mons[mons.length - 1]);
      b.name = a === z ? a : `${a} – ${z}`;
    } else {
      b.name = `Box ${bi + 1}`;
    }
  });
  return boxes;
}

// ---------- Templates (the classic setups) ----------
export interface Template {
  id: string;
  title: string;
  desc: string;
  gap: Gap;
  groups: () => Group[];
}

const g = (source: Source, patch: Partial<Group> = {}): Group => ({ ...defaultGroup(source), ...patch });
const gens = (patch: Partial<Group>, kind: 'gen' | 'debut' = 'gen') =>
  Array.from({ length: 9 }, (_, i) => g({ kind, gen: i + 1 } as Source, patch));

export const TEMPLATES: Template[] = [
  { id: 'national', title: 'National Dex', desc: 'One of every species, #0001–#1025, in order.', gap: 'none', groups: () => [g({ kind: 'all' }, { regional: false })] },
  { id: 'living', title: 'Living Dex', desc: 'Every species plus Alolan, Galarian, Hisuian and Paldean forms.', gap: 'none', groups: () => [g({ kind: 'all' })] },
  { id: 'formdex', title: 'Living Form Dex', desc: 'Every form HOME can store: regional, ♀/♂, Unown, Vivillon, Alcremie and more.', gap: 'none', groups: () => [g({ kind: 'all' }, { otherForms: true, gender: 'both' })] },
  { id: 'species', title: 'Species Dex order', desc: 'Evolution families kept together (Pichu before Pikachu), with Paradox, regional and look-alike relatives beside them.', gap: 'none', groups: () => [g({ kind: 'all' }, { order: 'species' })] },
  { id: 'appearance', title: 'Appearance order', desc: 'Every Pokémon and form in the generation it debuted: Meowth in Gen 1, Alolan Meowth in Gen 7, Galarian Meowth in Gen 8.', gap: 'box', groups: () => gens({ order: 'appearance' }, 'debut') },
  { id: 'gens', title: 'By generation', desc: 'Each generation starts on a fresh box.', gap: 'box', groups: () => gens({}) },
  { id: 'shiny', title: 'Shiny Dex', desc: 'National Dex order with shiny sprites.', gap: 'none', groups: () => [g({ kind: 'all' }, { regional: false, shiny: true })] },
  {
    id: 'games', title: 'By game', desc: 'Each species in the first Switch game it appears in, in release order.', gap: 'box',
    // Multi-dex games are split per Pokédex; BDSP uses the whole game so its post-game National Dex counts
    groups: () => [...GAMES.flatMap((game) => (game.dexes.length > 1 ? game.dexes.map((d) => g({ kind: 'dex', dex: d.id })) : [g({ kind: 'game', game: game.id })])), g({ kind: 'all' })],
  },
  { id: 'regional', title: 'Single game dex', desc: 'One regional Pokédex, for tracking an individual game.', gap: 'none', groups: () => [g({ kind: 'dex', dex: 'paldea' }, { regional: false })] },
  { id: 'gmax', title: 'Gigantamax', desc: 'Every Pokémon that can Gigantamax, marked as G-Max.', gap: 'none', groups: () => [g({ kind: 'category', cat: 'gmax' }, { gmax: true, regional: false, otherForms: true })] },
];

/** All source choices for the "What to add" menu, grouped for <optgroup>s. */
export function sourceOptions(): { label: string; options: { value: string; source: Source; text: string }[] }[] {
  const opt = (source: Source, text = sourceTitle(source)) => ({ value: JSON.stringify(source), source, text });
  return [
    { label: 'Everything', options: [opt({ kind: 'all' })] },
    { label: 'By generation', options: Array.from({ length: 9 }, (_, i) => opt({ kind: 'gen', gen: i + 1 }, `Gen ${i + 1} species`)) },
    { label: 'By debut generation (includes forms introduced then)', options: Array.from({ length: 9 }, (_, i) => opt({ kind: 'debut', gen: i + 1 })) },
    {
      label: 'By game',
      options: GAMES.flatMap((game) => [
        opt({ kind: 'game', game: game.id }, `${game.name}${game.dexes.length > 1 ? ' (all Pokédexes)' : ''}`),
        ...(game.dexes.length > 1 ? game.dexes.map((d) => opt({ kind: 'dex', dex: d.id }, `   ${game.short}: ${d.name} Pokédex only`)) : []),
      ]),
    },
    { label: 'Special groups', options: (Object.keys(CATEGORY_LABEL) as Category[]).map((cat) => opt({ kind: 'category', cat })) },
    { label: 'Other', options: [opt({ kind: 'empty', boxes: 1 }, 'Empty boxes')] },
  ];
}

