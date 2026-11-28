import raw from './pokemon.json';

export type DexId =
  | 'lgpe' | 'galar' | 'ioa' | 'ct' | 'bdsp' | 'hisui'
  | 'paldea' | 'kitakami' | 'blueberry' | 'lumiose' | 'hyperspace';

/** r = regional variant, g = gender difference, f = other form (Unown letters, Vivillon patterns…) */
export type FormKind = 'r' | 'g' | 'f';

interface RawSpecies {
  id: number;
  key: string;
  name: string;
  gen: number;
  dex: Partial<Record<DexId, number>>;
  legendary?: number;
  mythical?: number;
  baby?: number;
  gmax?: number;
  evo?: [string, string[]];
  /** Evolution methods that lead to a specific form, keyed by the form's sprite slug */
  formEvo?: Record<string, string[]>;
  /** [sprite slug, label, kind, Switch games it exists in (space separated), 1 if it has its own encounter data, debut generation] */
  forms?: [string, string, FormKind, string, number, number][];
}

/** One storable entry: a species or one of its forms. */
export interface DexEntry {
  key: string; // sprite slug, unique
  id: number; // national dex number
  name: string; // display name, e.g. "Alolan Vulpix", "Venusaur ♀", "Vivillon (Polar Pattern)"
  speciesName: string;
  form?: string; // e.g. "Alolan", "Female", "Polar Pattern"
  formKind?: FormKind;
  /** Set for species whose genders look different */
  gender?: '♂' | '♀';
  /** For forms: the Switch games (GameDef ids) this form exists in */
  games?: string[];
  /** For forms: encounters.json has data keyed by this entry's key */
  ownEncounters?: boolean;
  /** Generation this species or form first appeared in (Galarian Meowth: 8) */
  debutGen: number;
  gen: number;
  species: RawSpecies;
  order: number; // global sort order (national dex, forms after base)
}

export const SPECIES = raw as unknown as RawSpecies[];

export const ENTRIES: DexEntry[] = [];
export const BY_KEY = new Map<string, DexEntry>();
/** All entries (base first) for each national dex number. */
export const FORMS_OF = new Map<number, DexEntry[]>();

for (const s of SPECIES) {
  const forms = s.forms ?? [];
  const female = forms.find((f) => f[2] === 'g');
  const list: DexEntry[] = [];
  const mk = (e: Omit<DexEntry, 'id' | 'speciesName' | 'gen' | 'species' | 'order' | 'debutGen'> & { debutGen?: number }) =>
    list.push({ debutGen: s.gen, ...e, id: s.id, speciesName: s.name, gen: s.gen, species: s, order: s.id * 1000 + list.length });
  if (female) {
    // Species with visible gender differences: the female is the main entry, the male is listed as a form.
    mk({ key: female[0], name: `${s.name} ♀`, gender: '♀' });
    mk({ key: s.key, name: `${s.name} ♂`, gender: '♂', form: 'Male', formKind: 'g' });
  } else {
    mk({ key: s.key, name: s.name });
  }
  for (const [key, rawLabel, kind, games, own, debut] of forms) {
    if (kind === 'g') continue;
    const form = rawLabel.replace(/ Sweet$/, '');
    let name: string;
    if (kind === 'r') {
      const [region, ...extra] = form.split(' ');
      name = `${region} ${s.name}${extra.length ? ` (${extra.join(' ')})` : ''}`;
    } else {
      name = `${s.name} (${form})`;
    }
    mk({ key, name, form, formKind: kind, games: games ? games.split(' ') : [], ownEncounters: !!own, debutGen: debut || s.gen });
  }
  FORMS_OF.set(s.id, list);
  ENTRIES.push(...list);
}

/** Short label for a form chip, e.g. "♀ Female", "Polar Pattern", "Default". */
export const formChipLabel = (e: DexEntry) => (e.gender ? `${e.gender} ${e.gender === '♀' ? 'Female' : 'Male'}` : e.form ?? 'Default');
ENTRIES.forEach((e) => BY_KEY.set(e.key, e));

export const SPRITE_BASE = 'https://img.pokemondb.net/sprites/home/';
export const spriteUrl = (key: string, shiny?: boolean) => `${SPRITE_BASE}${shiny ? 'shiny' : 'normal'}/${key}.png`;

export const padDex = (n: number) => String(n).padStart(4, '0');

/** Forms other than the default look that can also Gigantamax. */
export const GMAX_FORMS = new Set(['urshifu-rapid-strike', 'toxtricity-low-key']);
export function canGmax(key: string) {
  const e = BY_KEY.get(key);
  if (!e?.species.gmax) return false;
  return !e.form || e.formKind === 'g' || GMAX_FORMS.has(key);
}

export interface GameDef {
  id: string;
  name: string;
  short: string;
  dexes: { id: DexId; name: string }[];
  encKeys?: string[]; // keys into encounters.json
}

/** Switch games in release order. */
export const GAMES: GameDef[] = [
  { id: 'lgpe', name: "Let's Go, Pikachu! / Let's Go, Eevee!", short: "Let's Go", dexes: [{ id: 'lgpe', name: 'Kanto' }], encKeys: ['lgpe'] },
  {
    id: 'swsh', name: 'Sword / Shield', short: 'Sword/Shield',
    dexes: [{ id: 'galar', name: 'Galar' }, { id: 'ioa', name: 'Isle of Armor' }, { id: 'ct', name: 'Crown Tundra' }],
    encKeys: ['swsh', 'ioa', 'ct'],
  },
  { id: 'bdsp', name: 'Brilliant Diamond / Shining Pearl', short: 'BDSP', dexes: [{ id: 'bdsp', name: 'Sinnoh' }] },
  { id: 'pla', name: 'Legends: Arceus', short: 'Legends: Arceus', dexes: [{ id: 'hisui', name: 'Hisui' }] },
  {
    id: 'sv', name: 'Scarlet / Violet', short: 'Scarlet/Violet',
    dexes: [{ id: 'paldea', name: 'Paldea' }, { id: 'kitakami', name: 'Kitakami' }, { id: 'blueberry', name: 'Blueberry' }],
  },
  { id: 'za', name: 'Legends: Z-A', short: 'Legends: Z-A', dexes: [{ id: 'lumiose', name: 'Lumiose' }, { id: 'hyperspace', name: 'Hyperspace' }] },
];

export const ALL_DEXES = GAMES.flatMap((g) => g.dexes.map((d) => ({ ...d, game: g })));

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

/** Search entries by name, form name or dex number. */
export function searchEntries(q: string, limit = 50): DexEntry[] {
  const t = q.trim();
  if (!t) return [];
  const num = /^#?\d+$/.test(t) ? parseInt(t.replace('#', ''), 10) : null;
  if (num !== null) return ENTRIES.filter((e) => e.id === num || (!e.form && String(e.id).startsWith(String(num)))).slice(0, limit);
  const n = norm(t);
  const words = t.split(/\s+/).map(norm).filter(Boolean);
  const want = /♀|female/i.test(t) ? '♀' : /♂|\bmale/i.test(t) ? '♂' : null;
  const starts: DexEntry[] = [];
  const contains: DexEntry[] = [];
  for (const e of ENTRIES) {
    const a = norm(e.name) + (e.gender === '♀' ? 'female' : e.gender === '♂' ? 'male' : '');
    const b = norm(e.speciesName);
    if (want && e.gender !== want) continue;
    if (b.startsWith(n) || a.startsWith(n)) starts.push(e);
    else if (a.includes(n) || (words.length > 1 && words.every((w) => a.includes(w)))) contains.push(e);
  }
  return [...starts, ...contains].slice(0, limit);
}
