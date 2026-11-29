import { ALL_DEXES, BY_KEY, DexEntry, DexId, ENTRIES, FormKind, GAMES, SPECIES, canGmax } from '../data/dex';
import { BOX_SIZE, Box, Mon, newBox, uid } from './store';
import { REGIONAL_EVOS, speciesDexFamilies } from './speciesOrder';

/**
 * Moves each regional-only evolution (Perrserker, Obstagoon, Clodsire…) to sit right after its
 * regional pre-evolution (Galarian Meowth, Galarian Linoone, Paldean Wooper…), when that form is included.
 */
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
    if (at < 0) continue; // regional form not included: leave the evolution where it is
    out = [...rest.slice(0, at + 1), ...moving, ...rest.slice(at + 1)];
  }
  return out;
}

export type PresetLayout = 'national' | 'generations' | 'games' | 'regional' | 'gmax' | 'species' | 'appearance';

export interface PresetOptions {
  layout: PresetLayout;
  /** Which kinds of forms to include besides the base species */
  forms: FormKind[];
  shiny: boolean;
  dex?: DexId; // for 'regional'
  /** Start each section on a fresh box (for National/Species layouts: each generation) */
  sectionBreaks: boolean;
}

interface Section {
  label: string;
  entries: DexEntry[];
}

const entriesFor = (speciesIds: number[], forms: FormKind[]): DexEntry[] => {
  const set = new Set(speciesIds);
  const order = new Map(speciesIds.map((id, i) => [id, i]));
  return ENTRIES.filter((e) => set.has(e.id) && (!e.formKind || forms.includes(e.formKind))).sort(
    (a, b) => order.get(a.id)! - order.get(b.id)! || a.order - b.order
  );
};

function sections(o: PresetOptions): Section[] {
  if (o.layout === 'gmax') {
    return [{ label: 'G-Max', entries: ENTRIES.filter((e) => canGmax(e.key) && e.formKind !== 'g' /* one per species: the main (♀) entry */) }];
  }
  if (o.layout === 'appearance') {
    // Each species and form in the generation it debuted in, then by National Dex number
    // (Meowth in Gen 1, Alolan Meowth in Gen 7, Galarian Meowth in Gen 8).
    const sorted = keepRegionalLinesTogether(
      ENTRIES.filter((e) => !e.formKind || o.forms.includes(e.formKind)).sort((a, b) => a.debutGen - b.debutGen || a.id - b.id || a.order - b.order)
    );
    if (!o.sectionBreaks) return [{ label: '', entries: sorted }];
    return Array.from({ length: 9 }, (_, i) => ({ label: `Gen ${i + 1}`, entries: sorted.filter((e) => e.debutGen === i + 1) }));
  }
  if (o.layout === 'species') {
    const fams = speciesDexFamilies(o.forms);
    if (!o.sectionBreaks) return [{ label: '', entries: fams.flatMap((f) => f.entries) }];
    // A family belongs to the generation of its first National Dex member (Pichu's family is Gen 1)
    const genOf = new Map(SPECIES.map((s) => [s.id, s.gen]));
    return Array.from({ length: 9 }, (_, i) => ({ label: '', entries: fams.filter((f) => genOf.get(f.pos) === i + 1).flatMap((f) => f.entries) }));
  }
  if (o.layout === 'national') {
    if (!o.sectionBreaks) return [{ label: '', entries: entriesFor(SPECIES.map((s) => s.id), o.forms) }];
    return Array.from({ length: 9 }, (_, i) => ({ label: '', entries: entriesFor(SPECIES.filter((s) => s.gen === i + 1).map((s) => s.id), o.forms) }));
  }

  if (o.layout === 'generations') {
    return Array.from({ length: 9 }, (_, i) => ({
      label: `Gen ${i + 1}`,
      entries: entriesFor(SPECIES.filter((s) => s.gen === i + 1).map((s) => s.id), o.forms),
    }));
  }

  if (o.layout === 'regional') {
    const dex = o.dex ?? 'paldea';
    const name = ALL_DEXES.find((d) => d.id === dex)?.name ?? dex;
    const ids = SPECIES.filter((s) => s.dex[dex]).sort((a, b) => a.dex[dex]! - b.dex[dex]!).map((s) => s.id);
    return [{ label: name, entries: entriesFor(ids, o.forms) }];
  }

  // 'games': each species once, in the first Switch game (release order) where it appears.
  const used = new Set<number>();
  const out: Section[] = [];
  for (const g of GAMES) {
    for (const d of g.dexes) {
      let ids = SPECIES.filter((s) => s.dex[d.id] && !used.has(s.id)).sort((a, b) => a.dex[d.id]! - b.dex[d.id]!).map((s) => s.id);
      if (d.id === 'bdsp') {
        // BDSP's National Dex covers the rest of Gens 1–4 (Grand Underground, Ramanas Park…)
        const extra = SPECIES.filter((s) => s.gen <= 4 && !s.dex.bdsp && !s.mythical && !used.has(s.id)).map((s) => s.id);
        ids = [...ids, ...extra];
      }
      ids.forEach((id) => used.add(id));
      if (ids.length) out.push({ label: g.dexes.length > 1 ? `${g.short} ${d.name}` : g.short, entries: entriesFor(ids, o.forms) });
    }
  }
  const rest = SPECIES.filter((s) => !used.has(s.id)).map((s) => s.id);
  if (rest.length) out.push({ label: 'Other', entries: entriesFor(rest, o.forms) });
  return out;
}

const range = (a: number, b: number) => (a === b ? `${a}` : `${a}–${b}`);

export function buildBoxes(o: PresetOptions): Box[] {
  const boxes: Box[] = [];
  const secs = sections(o);
  let cur: Box | null = null;
  let idx = 0;
  let secStart = 0;
  const finishName = (b: Box, label: string, n: number) => {
    const mons = b.slots.filter((m): m is Mon => !!m);
    const nums = mons.map((m) => BY_KEY.get(m.key)!.id);
    const first = BY_KEY.get(mons[0]?.key ?? '');
    const last = BY_KEY.get(mons[mons.length - 1]?.key ?? '');
    // These orders aren't numeric, so boxes are named by their first and last Pokémon.
    // Appearance order mixes forms in among other species, so it uses full names (e.g. "Galarian Articuno").
    const label2 = (e: typeof first) => (o.layout === 'appearance' ? e!.name.replace(/ [♀♂]$/, '') : e!.speciesName);
    const r =
      (o.layout === 'species' || o.layout === 'appearance') && first && last
        ? label2(first) === label2(last) ? label2(first) : `${label2(first)} – ${label2(last)}`
        : nums.length ? range(Math.min(...nums), Math.max(...nums)) : '';
    b.name = label ? `${label} · ${n}` : r || `Box ${boxes.length}`;
  };
  for (const sec of secs) {
    if (!sec.entries.length) continue;
    if (o.sectionBreaks && cur && idx % BOX_SIZE !== 0) {
      cur = null;
      idx = 0;
    }
    secStart = boxes.length;
    for (const e of sec.entries) {
      if (!cur || idx >= BOX_SIZE) {
        cur = newBox('');
        boxes.push(cur);
        idx = 0;
      }
      cur.slots[idx++] = { uid: uid(), key: e.key, shiny: o.shiny || undefined, obtained: false, gmax: o.layout === 'gmax' || undefined };
    }
    for (let i = secStart; i < boxes.length; i++) if (!boxes[i].name) finishName(boxes[i], sec.label, i - secStart + 1);
  }
  if (o.shiny) boxes.forEach((b) => (b.name = '✦ ' + b.name));
  return boxes;
}

export interface QuickPreset {
  id: string;
  title: string;
  desc: string;
  options: PresetOptions;
}

const R: FormKind[] = ['r'];
const ALL: FormKind[] = ['r', 'g', 'f'];

export const QUICK_PRESETS: QuickPreset[] = [
  { id: 'national', title: 'National Dex', desc: 'One of every species, #0001–#1025, in order.', options: { layout: 'national', forms: [], shiny: false, sectionBreaks: false } },
  { id: 'living', title: 'Living Dex', desc: 'Every species plus Alolan, Galarian, Hisuian and Paldean forms.', options: { layout: 'national', forms: R, shiny: false, sectionBreaks: false } },
  { id: 'formdex', title: 'Living Form Dex', desc: 'Every form HOME can store: regional, female, Unown, Vivillon, Alcremie and more.', options: { layout: 'national', forms: ALL, shiny: false, sectionBreaks: false } },
  { id: 'species', title: 'Species Dex order', desc: 'Evolution families kept together (Pichu before Pikachu), with Paradox, regional and look-alike relatives beside them.', options: { layout: 'species', forms: R, shiny: false, sectionBreaks: false } },
  { id: 'appearance', title: 'Appearance order', desc: 'Every Pokémon and form in the generation it debuted: Meowth in Gen 1, Alolan Meowth in Gen 7, Galarian Meowth in Gen 8.', options: { layout: 'appearance', forms: R, shiny: false, sectionBreaks: true } },
  { id: 'shiny', title: 'Shiny Dex', desc: 'National Dex order with shiny sprites.', options: { layout: 'national', forms: [], shiny: true, sectionBreaks: false } },
  { id: 'gens', title: 'By generation', desc: 'Each generation starts on a fresh box.', options: { layout: 'generations', forms: R, shiny: false, sectionBreaks: true } },
  { id: 'games', title: 'By game', desc: 'Each species in the first Switch game it appears in, in release order.', options: { layout: 'games', forms: R, shiny: false, sectionBreaks: true } },
  { id: 'regional', title: 'Single game dex', desc: 'One regional Pokédex, for tracking an individual game.', options: { layout: 'regional', forms: [], shiny: false, sectionBreaks: false, dex: 'paldea' } },
  { id: 'gmax', title: 'Gigantamax', desc: 'Every Pokémon that can Gigantamax, marked as G-Max.', options: { layout: 'gmax', forms: [], shiny: false, sectionBreaks: false } },
];
