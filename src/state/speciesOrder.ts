import { DexEntry, FORMS_OF, FormKind, SPECIES } from '../data/dex';

/**
 * "Species Dex" order: evolution families kept together, positioned where the family first
 * appears in the National Dex. Within a family:
 *   1. the main line in evolution order (babies first), each species followed by its forms,
 *      with ancient Paradox Pokémon at the very start of the family and future ones just after their counterpart;
 *   2. regional forms, region by region, each followed by its regional-only evolutions;
 *   3. look-alike species (Wiglett line after Diglett, Toedscool line after Tentacool).
 */

const REGION_ORDER = ['Alolan', 'Galarian', 'Hisuian', 'Paldean'];

/** Evolutions that only come from a regional form: species key -> [parent key, region]. */
export const REGIONAL_EVOS: Record<string, [string, string]> = {
  perrserker: ['meowth', 'Galarian'],
  sirfetchd: ['farfetchd', 'Galarian'],
  'mr-rime': ['mr-mime', 'Galarian'],
  cursola: ['corsola', 'Galarian'],
  obstagoon: ['linoone', 'Galarian'],
  runerigus: ['yamask', 'Galarian'],
  overqwil: ['qwilfish', 'Hisuian'],
  sneasler: ['sneasel', 'Hisuian'],
  clodsire: ['wooper', 'Paldean'],
};

/** Paradox Pokémon: key -> [counterpart key, placement]. */
export const PARADOX: Record<string, [string, 'before' | 'after']> = {
  'great-tusk': ['donphan', 'before'],
  'scream-tail': ['jigglypuff', 'before'],
  'brute-bonnet': ['amoonguss', 'before'],
  'flutter-mane': ['misdreavus', 'before'],
  'slither-wing': ['volcarona', 'before'],
  'sandy-shocks': ['magneton', 'before'],
  'roaring-moon': ['salamence', 'before'],
  'walking-wake': ['suicune', 'before'],
  'gouging-fire': ['entei', 'before'],
  'raging-bolt': ['raikou', 'before'],
  'iron-treads': ['donphan', 'after'],
  'iron-bundle': ['delibird', 'after'],
  'iron-hands': ['hariyama', 'after'],
  'iron-jugulis': ['hydreigon', 'after'],
  'iron-moth': ['volcarona', 'after'],
  'iron-thorns': ['tyranitar', 'after'],
  'iron-valiant': ['gallade', 'after'],
  'iron-leaves': ['virizion', 'after'],
  'iron-boulder': ['terrakion', 'after'],
  'iron-crown': ['cobalion', 'after'],
  koraidon: ['cyclizar', 'before'],
  miraidon: ['cyclizar', 'after'],
};

/** Look-alike families appended after another family: first-stage key -> host species key. */
const LOOKALIKES: Record<string, string> = {
  wiglett: 'diglett',
  toedscool: 'tentacool',
};

export interface Family {
  /** National Dex number where the family is placed (its lowest member) */
  pos: number;
  entries: DexEntry[];
}

export function speciesDexEntries(forms: FormKind[]): DexEntry[] {
  return speciesDexFamilies(forms).flatMap((f) => f.entries);
}

export function speciesDexFamilies(forms: FormKind[]): Family[] {
  const byKey = new Map(SPECIES.map((s) => [s.key, s]));
  const byName = new Map(SPECIES.map((s) => [s.name, s]));
  const id = (key: string) => {
    const s = byKey.get(key);
    if (!s) throw new Error(`Unknown species key in species order: ${key}`);
    return s.id;
  };

  const keep = (e: DexEntry) => !e.formKind || forms.includes(e.formKind);
  const entriesOf = (sid: number, filter: (e: DexEntry) => boolean = () => true) =>
    (FORMS_OF.get(sid) ?? []).filter((e) => keep(e) && filter(e));
  const notRegional = (e: DexEntry) => e.formKind !== 'r';

  // Special placements
  const regionalChildren = new Map<number, { region: string; child: number }[]>();
  for (const [key, [parent, region]] of Object.entries(REGIONAL_EVOS)) {
    const list = regionalChildren.get(id(parent)) ?? [];
    list.push({ region, child: id(key) });
    regionalChildren.set(id(parent), list);
  }
  const paradoxAt = new Map<number, { before: number[]; after: number[] }>();
  for (const [key, [target, side]] of Object.entries(PARADOX)) {
    const slot = paradoxAt.get(id(target)) ?? { before: [], after: [] };
    slot[side].push(id(key));
    paradoxAt.set(id(target), slot);
  }
  const special = new Set([...Object.keys(REGIONAL_EVOS), ...Object.keys(PARADOX)].map(id));

  // Evolution tree, excluding regional-only evolutions (placed separately)
  const parentOf = new Map<number, number>();
  const children = new Map<number, number[]>();
  for (const s of SPECIES) {
    if (special.has(s.id) || !s.evo) continue;
    const parent = byName.get(s.evo[0]);
    if (!parent) continue;
    parentOf.set(s.id, parent.id);
    children.set(parent.id, [...(children.get(parent.id) ?? []), s.id]);
  }
  const lineOf = (root: number): number[] => {
    const out: number[] = [];
    const walk = (n: number) => {
      out.push(n);
      [...(children.get(n) ?? [])].sort((a, b) => a - b).forEach(walk);
    };
    walk(root);
    return out;
  };
  const rootOf = (n: number): number => (parentOf.has(n) ? rootOf(parentOf.get(n)!) : n);

  const lookalikeRoots = new Set(Object.keys(LOOKALIKES).map(id));
  const attached = new Map<number, number[]>(); // host family root -> look-alike roots
  for (const [key, host] of Object.entries(LOOKALIKES)) {
    const r = rootOf(id(host));
    attached.set(r, [...(attached.get(r) ?? []), id(key)]);
  }

  const familyEntries = (line: number[]): DexEntry[] => {
    const out: DexEntry[] = [];
    // 1. ancient Paradox relatives first (e.g. Scream Tail → Igglybuff → Jigglypuff), then the main line
    //    with future Paradox relatives straight after their counterpart
    for (const sid of line) paradoxAt.get(sid)?.before.forEach((p) => out.push(...entriesOf(p, notRegional)));
    for (const sid of line) {
      out.push(...entriesOf(sid, notRegional));
      paradoxAt.get(sid)?.after.forEach((p) => out.push(...entriesOf(p, notRegional)));
    }
    // 2. regional forms, then their regional-only evolutions
    for (const region of REGION_ORDER) {
      for (const sid of line) {
        out.push(...entriesOf(sid, (e) => e.formKind === 'r' && !!e.form?.startsWith(region)));
        for (const rc of regionalChildren.get(sid) ?? []) if (rc.region === region) out.push(...entriesOf(rc.child));
      }
    }
    return out;
  };

  const families: Family[] = [];
  for (const s of SPECIES) {
    if (parentOf.has(s.id) || special.has(s.id) || lookalikeRoots.has(s.id)) continue;
    const line = lineOf(s.id);
    const entries = familyEntries(line);
    // 3. look-alike families
    for (const la of attached.get(s.id) ?? []) entries.push(...familyEntries(lineOf(la)));
    families.push({ pos: Math.min(...line), entries });
  }
  families.sort((a, b) => a.pos - b.pos);
  return families;
}
