// Builds the static Pokémon dataset used by the app from PokeAPI.
// Usage: node scripts/build-data.mjs
// Responses are cached in scripts/.cache so re-runs are fast and polite to PokeAPI.
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const CACHE = path.join(ROOT, 'scripts', '.cache');
const API = 'https://pokeapi.co/api/v2/';
const SPRITE = 'https://img.pokemondb.net/sprites/home/normal/';
await fs.mkdir(CACHE, { recursive: true });

async function get(url) {
  if (!url.startsWith('http')) url = API + url;
  const file = path.join(CACHE, url.replace(API, '').replace(/[^a-z0-9]+/gi, '_') + '.json');
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch {}
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(url);
    if (res.status === 404) return null;
    if (res.ok) {
      const json = await res.json();
      await fs.writeFile(file, JSON.stringify(json));
      return json;
    }
    await new Promise((r) => setTimeout(r, 1000 * (attempt + 1)));
  }
  throw new Error('Failed ' + url);
}

async function pool(items, n, fn) {
  const out = new Array(items.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: n }, async () => {
      while (i < items.length) {
        const idx = i++;
        out[idx] = await fn(items[idx], idx);
      }
    })
  );
  return out;
}

const slugify = (name) =>
  name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/♀/g, '-f')
    .replace(/♂/g, '-m')
    .toLowerCase()
    .replace(/['’.:]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

const title = (s) => s.split('-').map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');

// Dexes we track, keyed by short id -> PokeAPI pokedex name
const DEXES = {
  lgpe: 'letsgo-kanto',
  galar: 'galar',
  ioa: 'isle-of-armor',
  ct: 'crown-tundra',
  bdsp: 'original-sinnoh',
  hisui: 'hisui',
  paldea: 'paldea',
  kitakami: 'kitakami',
  blueberry: 'blueberry',
  lumiose: 'lumiose-city',
  hyperspace: 'hyperspace',
};
const DEX_BY_API = Object.fromEntries(Object.entries(DEXES).map(([k, v]) => [v, k]));

const GEN = { 'generation-i': 1, 'generation-ii': 2, 'generation-iii': 3, 'generation-iv': 4, 'generation-v': 5, 'generation-vi': 6, 'generation-vii': 7, 'generation-viii': 8, 'generation-ix': 9 };

console.log('Fetching species list…');
const list = await get('pokemon-species?limit=2000');
const speciesNames = list.results.map((r) => r.url);
const species = (await pool(speciesNames, 12, (u) => get(u))).filter(Boolean).sort((a, b) => a.id - b.id);
console.log('Species:', species.length);

// ---------- Evolution ----------
const chainUrls = [...new Set(species.map((s) => s.evolution_chain?.url).filter(Boolean))];
console.log('Evolution chains:', chainUrls.length);
const chains = await pool(chainUrls, 12, (u) => get(u));
const enName = Object.fromEntries(species.map((s) => [s.name, s.names.find((n) => n.language.name === 'en')?.name ?? title(s.name)]));

const SWITCH_VG = ['legends-za', 'mega-dimension', 'scarlet-violet', 'the-teal-mask', 'the-indigo-disk', 'legends-arceus', 'brilliant-diamond-shining-pearl', 'sword-shield', 'the-isle-of-armor', 'the-crown-tundra', 'lets-go-pikachu-lets-go-eevee'];

const TIME = { day: 'during the day', night: 'at night', dusk: 'at dusk (7–8 pm)' };

/** Spin evolutions (Milcery): direction and duration come from the condition expression. */
function describeSpin(d) {
  const ex = d.condition_expression?.expression ?? '';
  const dir = /SPIN_DIR 0 ==/.test(ex) ? ' clockwise' : /SPIN_DIR 1 ==/.test(ex) ? ' counter-clockwise' : '';
  const secs = ex.match(/SPIN_SEC (\d+) (<|>=)/);
  const dur = secs ? (secs[2] === '<' ? ` for less than ${secs[1]} seconds` : ` for ${secs[1]} seconds or more`) : '';
  return `Spin${dir}${dur}`;
}

/** Random outcomes encoded as encryption-constant / personality checks. */
function describeChance(ex) {
  if (!ex || /SPIN_/.test(ex)) return '';
  if (/100 % 0 ==/.test(ex)) return '(rare: 1 in 100 chance)';
  if (/100 % 0 !=/.test(ex)) return '(99 in 100 chance)';
  if (/(PID|EC) .*%/.test(ex)) return '(random, decided by the Pokémon itself)';
  return '';
}

function describeEvo(d) {
  const parts = [];
  const t = d.trigger?.name;
  const item = d.item && title(d.item.name);
  if (t === 'level-up') parts.push(d.min_level ? `Level ${d.min_level}` : 'Level up');
  else if (t === 'use-item') parts.push(`Use ${item}`);
  else if (t === 'trade') parts.push('Trade');
  else if (t === 'shed') parts.push('Level 20 with an empty party slot and a Poké Ball');
  else if (t === 'spin') parts.push(describeSpin(d));
  else if (t === 'tower-of-darkness') parts.push('Train in the Tower of Darkness');
  else if (t === 'tower-of-waters') parts.push('Train in the Tower of Waters');
  else if (t === 'three-critical-hits') parts.push('Land 3 critical hits in one battle');
  else if (t === 'take-damage') parts.push('Take 49+ damage, then walk under the Dusty Bowl arch');
  else if (t === 'agile-style-move') parts.push('Use an agile style move 20 times');
  else if (t === 'strong-style-move') parts.push('Use a strong style move 20 times');
  else if (t === 'recoil-damage') parts.push('Take 294+ recoil damage');
  else if (t === 'in-battle-level-up') parts.push(d.min_level ? `Level ${d.min_level}, during a battle` : 'Level up during a battle');
  else if (t === 'gimmighoul-coins') parts.push('Level up with 999 Gimmighoul Coins');
  else if (t) parts.push(title(t));
  if (d.held_item) parts.push(t === 'spin' ? `while holding a ${title(d.held_item.name)}` : `holding ${title(d.held_item.name)}`);
  if (d.trade_species) parts.push(`for ${enName[d.trade_species.name] ?? title(d.trade_species.name)}`);
  if (d.min_happiness) parts.push('with high friendship');
  if (d.min_affection) parts.push('with high affection');
  if (d.min_beauty) parts.push('with high beauty');
  if (d.known_move) parts.push(`knowing ${title(d.known_move.name)}`);
  if (d.known_move_type) parts.push(`knowing a ${title(d.known_move_type.name)}-type move`);
  if (d.used_move) parts.push(`after using ${title(d.used_move.name)}`);
  if (d.min_move_count) parts.push(`${d.min_move_count} times`);
  if (d.min_steps) parts.push(`after ${d.min_steps} steps`);
  if (d.time_of_day) parts.push(TIME[d.time_of_day] ?? `at ${d.time_of_day}`);
  const chance = describeChance(d.condition_expression?.expression);
  if (chance) parts.push(chance);
  if (d.gender === 1) parts.push('(female)');
  if (d.gender === 2) parts.push('(male)');
  if (d.location) parts.push(`at ${title(d.location.name)}`);
  if (d.needs_overworld_rain) parts.push('while raining');
  if (d.party_species) parts.push(`with ${title(d.party_species.name)} in party`);
  if (d.party_type) parts.push(`with a ${title(d.party_type.name)}-type in party`);
  if (d.relative_physical_stats === 1) parts.push('(Attack > Defense)');
  if (d.relative_physical_stats === -1) parts.push('(Attack < Defense)');
  if (d.relative_physical_stats === 0) parts.push('(Attack = Defense)');
  if (d.turn_upside_down) parts.push('holding the console upside down');
  if (d.needs_multiplayer) parts.push('in multiplayer');
  return parts.join(' ');
}

const evoFrom = {}; // species name -> {from, details[]}
function walk(node) {
  for (const next of node.evolves_to) {
    const details = next.evolution_details ?? [];
    // Prefer Switch-era details, fall back to everything
    const sw = details.filter((d) => SWITCH_VG.includes(d.version_group?.name));
    evoFrom[next.species.name] = { from: node.species.name, details: sw.length ? sw : details };
    walk(next);
  }
}
const uniq = (list) => [...new Set(list.filter(Boolean))];
chains.filter(Boolean).forEach((c) => walk(c.chain));

// ---------- Sprite checks (cached) ----------
const status = {};
const statusFile = path.join(CACHE, '_sprites.json');
try { Object.assign(status, JSON.parse(await fs.readFile(statusFile, 'utf8'))); } catch {}
async function checkSprite(slug) {
  if (status[slug] === undefined) {
    const r = await fetch(SPRITE + slug + '.png', { method: 'HEAD' });
    status[slug] = r.status;
  }
  return status[slug] === 200;
}
const saveStatus = () => fs.writeFile(statusFile, JSON.stringify(status));

// ---------- Forms ----------
// Each form: [spriteSlug, label, kind] where kind is 'r' (regional), 'g' (gender) or 'f' (other form)
const REGION = { alola: 'Alolan', galar: 'Galarian', hisui: 'Hisuian', paldea: 'Paldean' };
// Forms that HOME can't store: battle-only, Mega/G-Max, held-item types, fusions, forms that revert in boxes, etc.
const EXCLUDE = [
  /(^|-)(mega|gmax|totem|primal|eternamax|starter)(-|$)/,
  /-(zen|school|busted|gulping|gorging|noice|hangry|hero|crowned|terastal|stellar|blade|pirouette|sunny|rainy|snowy|sunshine|ash|complete|ultra|meteor|own-tempo|power-construct|battle-bond|eternal)$/,
  /^pikachu-(rock-star|belle|pop-star|phd|libre|cosplay)$/,
  /^pichu-spiky-eared$/,
  /^(arceus|silvally|genesect)-/,
  /^(koraidon|miraidon)-/,
  /^(kyurem-(black|white)|necrozma-(dusk|dawn)|calyrex-(ice|shadow))$/,
  /^ogerpon-/,
];
const OVERRIDE = {
  'unown-exclamation': 'unown-em',
  'unown-question': 'unown-qm',
  'maushold-family-of-three': 'maushold-family3',
  'sinistcha-masterpiece': 'sinistcha-artisan', // Pokémon Database names Masterpiece Sinistcha 'artisan'
};
const SKIP_FIRST_FORM_LABEL = /^(standard|normal|ordinary)$/i;

function candidates(apiName, speciesName, baseSlug) {
  let rest = apiName.startsWith(speciesName + '-') ? apiName.slice(speciesName.length + 1) : apiName;
  let region = null;
  for (const [r, adj] of Object.entries(REGION))
    if ((rest === r || rest.startsWith(r + '-')) && !/-cap$/.test(rest)) {
      region = adj;
      rest = adj.toLowerCase() + rest.slice(r.length);
    }
  rest = rest.replace(/-breed$/, '');
  const c = [];
  if (OVERRIDE[apiName]) c.push(OVERRIDE[apiName]);
  c.push(`${baseSlug}-${rest}`);
  c.push(`${baseSlug}-${apiName.slice(speciesName.length + 1)}`);
  const stripped = rest.replace(/-(sweet|plumage|mask|flower|pattern|cloak|style|forme?|size|segment|striped)$/, '');
  if (stripped !== rest) c.push(`${baseSlug}-${stripped}`);
  if (apiName.startsWith('minior-')) c.push(`${baseSlug}-${rest}-core`);
  return { slugs: [...new Set(c)], region, rest };
}

function formLabel(form, speciesDisplay, region, rest) {
  if (region) {
    const extra = rest.split('-').slice(1).filter((w) => w !== 'standard').join('-');
    return region + (extra ? ' ' + title(extra) : '');
  }
  let n = form?.form_names?.find((x) => x.language.name === 'en')?.name || form?.names?.find((x) => x.language.name === 'en')?.name || title(rest);
  n = n.replace(speciesDisplay, '').replace(/\s+Forme?$/i, '').replace(/\s{2,}/g, ' ').trim();
  return n || title(rest);
}

// Which Switch games a Pokémon (variety) exists in, judged by whether it has a learnset there.
const VG_GAME = {
  'lets-go-pikachu-lets-go-eevee': 'lgpe',
  'sword-shield': 'swsh', 'the-isle-of-armor': 'swsh', 'the-crown-tundra': 'swsh',
  'brilliant-diamond-shining-pearl': 'bdsp',
  'legends-arceus': 'pla',
  'scarlet-violet': 'sv', 'the-teal-mask': 'sv', 'the-indigo-disk': 'sv',
  'legends-za': 'za', 'mega-dimension': 'za',
};
const GAME_ORDER = ['lgpe', 'swsh', 'bdsp', 'pla', 'sv', 'za'];
// Generation of each version group, used to place forms in the generation they debuted in
const VG_GEN = {
  'red-blue': 1, yellow: 1, 'red-green-japan': 1, 'blue-japan': 1,
  'gold-silver': 2, crystal: 2,
  'ruby-sapphire': 3, emerald: 3, 'firered-leafgreen': 3, colosseum: 3, xd: 3,
  'diamond-pearl': 4, platinum: 4, 'heartgold-soulsilver': 4,
  'black-white': 5, 'black-2-white-2': 5,
  'x-y': 6, 'omega-ruby-alpha-sapphire': 6,
  'sun-moon': 7, 'ultra-sun-ultra-moon': 7, 'lets-go-pikachu-lets-go-eevee': 7,
  'sword-shield': 8, 'the-isle-of-armor': 8, 'the-crown-tundra': 8, 'brilliant-diamond-shining-pearl': 8, 'legends-arceus': 8,
  'scarlet-violet': 9, 'the-teal-mask': 9, 'the-indigo-disk': 9, 'legends-za': 9, 'mega-dimension': 9,
};
function gamesOf(poke) {
  const set = new Set();
  for (const m of poke?.moves ?? []) for (const d of m.version_group_details) if (VG_GAME[d.version_group.name]) set.add(VG_GAME[d.version_group.name]);
  return GAME_ORDER.filter((g) => set.has(g)).join(' ');
}

console.log('Fetching varieties and forms…');
const formsBySpecies = new Map();
const droppedForms = []; // forms with no HOME sprite on Pokémon Database
const formVarietyIds = new Map(); // form slug -> PokeAPI pokemon id (only for forms that are their own variety)
const slugByApiForm = new Map(); // PokeAPI pokemon-form name -> sprite slug
await pool(species, 8, async (s) => {
  const display = enName[s.name];
  const baseSlug = slugify(display);
  const out = [];
  const seen = new Set([baseSlug]);
  const defaultVariety = s.varieties.find((v) => v.is_default) ?? s.varieties[0];
  const defaultGames = gamesOf(await get(`pokemon/${defaultVariety.pokemon.name}`));
  if (s.has_gender_differences && !s.varieties.some((v) => /-female$/.test(v.pokemon.name))) {
    const slug = `${baseSlug}-f`;
    if (await checkSprite(slug)) { out.push([slug, 'Female', 'g', defaultGames, GEN[s.generation.name]]); seen.add(slug); }
  }
  for (const v of s.varieties) {
    const poke = await get(`pokemon/${v.pokemon.name}`);
    if (!poke) continue;
    const games = gamesOf(poke);
    for (let i = 0; i < poke.forms.length; i++) {
      const fname = poke.forms[i].name;
      if (v.is_default && i === 0) { slugByApiForm.set(fname, baseSlug); continue; } // the base form
      if (EXCLUDE.some((re) => re.test(fname))) continue;
      const form = await get(`pokemon-form/${fname}`);
      if (form?.is_battle_only || form?.is_mega) continue;
      const { slugs, region, rest } = candidates(fname, s.name, baseSlug);
      let found = null;
      for (const slug of slugs) if (!seen.has(slug) && (await checkSprite(slug))) { found = slug; break; }
      if (!found) {
        // Female forms already added through the gender-difference check aren't really missing
        if (!(/-female$/.test(fname) && seen.has(`${baseSlug}-f`))) droppedForms.push(fname);
        continue;
      }
      const label = formLabel(form, display, region, rest);
      if (SKIP_FIRST_FORM_LABEL.test(label)) continue;
      seen.add(found);
      const kind = region ? 'r' : /female/i.test(fname) ? 'g' : 'f';
      // Debut generation; gender forms always count as the species' own generation
      const debut = kind === 'g' ? GEN[s.generation.name] : VG_GEN[form?.version_group?.name] ?? GEN[s.generation.name];
      out.push([found, label, kind, games, debut]);
      if (!v.is_default && i === 0) formVarietyIds.set(found, poke.id);
      slugByApiForm.set(fname, found);
    }
  }
  if (out.length) formsBySpecies.set(s.name, out);
});
await saveStatus();
if (droppedForms.length) console.log('Forms skipped (no HOME sprite found):', droppedForms.sort().join(', '));

// ---------- Encounters (Let's Go + Sword/Shield in PokeAPI) ----------
const ENC_GAMES = {
  'lets-go-pikachu': ['lgpe', 'P'],
  'lets-go-eevee': ['lgpe', 'E'],
  sword: ['swsh', 'Sw'],
  shield: ['swsh', 'Sh'],
  'the-isle-of-armor-sword': ['ioa', 'Sw'],
  'the-isle-of-armor-shield': ['ioa', 'Sh'],
  'the-crown-tundra-sword': ['ct', 'Sw'],
  'the-crown-tundra-shield': ['ct', 'Sh'],
};
const METHOD = { 'max-raid': 'Max Raid', overworld: 'Overworld', walk: 'Tall grass', gift: 'Gift', wanderer: 'Wandering', surf: 'Surfing', 'old-rod': 'Fishing', 'good-rod': 'Fishing', 'super-rod': 'Fishing', 'only-one': 'Static encounter', 'berry-piles': 'Berry tree', 'roaming-grass': 'Roaming', 'roaming-water': 'Roaming', 'npc-trade': 'In-game trade', 'gift-egg': 'Gift (egg)', 'max-raid-battle': 'Max Raid', 'dynamax-adventure': 'Dynamax Adventure', 'trade': 'In-game trade' };
function prettyLoc(name) {
  let n = name
    .replace(/-area$/, '')
    .replace(/-max-den-[a-z0-9]+$/, '')
    .replace(/-main$/, '')
    .replace(/-area-\d+$/, '')
    .replace(/^(galar|kanto)-route/, 'route');
  return title(n).replace(/\b(B?\d+)f\b/gi, (_, f) => f.toUpperCase() + 'F');
}

function summarizeEncounters(list) {
  const map = {}; // game -> loc -> {methods:Set, versions:Set}
  for (const e of list ?? []) {
    for (const vd of e.version_details) {
      const g = ENC_GAMES[vd.version.name];
      if (!g) continue;
      const [game, ver] = g;
      const loc = prettyLoc(e.location_area.name);
      map[game] ??= {};
      const entry = (map[game][loc] ??= { m: new Set(), v: new Set() });
      vd.encounter_details.forEach((d) => entry.m.add(METHOD[d.method.name] ?? title(d.method.name)));
      entry.v.add(ver);
    }
  }
  const out = {};
  for (const [game, locs] of Object.entries(map)) {
    const allVers = game === 'lgpe' ? ['P', 'E'] : ['Sw', 'Sh'];
    out[game] = Object.entries(locs).map(([loc, { m, v }]) => {
      const row = [loc, [...m].join(', ')];
      if (v.size < allVers.length) row.push([...v][0]);
      return row;
    });
  }
  return Object.keys(out).length ? out : null;
}

console.log('Fetching encounters…');
const encounters = {};
const encs = await pool(species.map((s) => s.id), 12, (id) => get(`pokemon/${id}/encounters`));
species.forEach((s, i) => {
  const e = summarizeEncounters(encs[i]);
  if (e) encounters[s.id] = e;
});
// Form-specific encounters, keyed by the form's sprite slug
await pool([...formVarietyIds], 12, async ([slug, pid]) => {
  const e = summarizeEncounters(await get(`pokemon/${pid}/encounters`));
  if (e) encounters[slug] = e;
});

// ---------- Assemble ----------
const pokemon = [];
for (const s of species) {
  const name = enName[s.name];
  const slug = slugify(name);
  const dex = {};
  for (const p of s.pokedex_numbers) if (DEX_BY_API[p.pokedex.name]) dex[DEX_BY_API[p.pokedex.name]] = p.entry_number;
  const evo = evoFrom[s.name];
  const entry = {
    id: s.id,
    key: slug,
    name,
    gen: GEN[s.generation.name],
    dex,
  };
  if (s.is_legendary) entry.legendary = 1;
  if (s.is_mythical) entry.mythical = 1;
  if (s.is_baby) entry.baby = 1;
  if (evo) {
    const base = [];
    const perForm = {};
    for (const d of evo.details) {
      const target = d.evolved_pokemon_form ? slugByApiForm.get(d.evolved_pokemon_form.name) : null;
      const text = describeEvo(d);
      if (target && target !== slug) (perForm[target] ??= []).push(text);
      else base.push(text);
    }
    entry.evo = [enName[evo.from], uniq(base)];
    if (Object.keys(perForm).length) entry.formEvo = Object.fromEntries(Object.entries(perForm).map(([k, v]) => [k, uniq(v)]));
  }
  if (s.varieties.some((v) => v.pokemon.name.includes('-gmax'))) entry.gmax = 1;
  const forms = formsBySpecies.get(s.name);
  if (forms?.length) entry.forms = forms.map(([slug, label, kind, games, debut]) => [slug, label, kind, games, formVarietyIds.has(slug) ? 1 : 0, debut]);
  pokemon.push(entry);
}

const missingBase = (await Promise.all(pokemon.map(async (p) => ((await checkSprite(p.key)) ? null : p.key)))).filter(Boolean);
if (missingBase.length) console.warn('Missing base sprites:', missingBase.join(', '));
await saveStatus();

await fs.mkdir(path.join(ROOT, 'src', 'data'), { recursive: true });
await fs.mkdir(path.join(ROOT, 'public', 'data'), { recursive: true });
await fs.writeFile(path.join(ROOT, 'src', 'data', 'pokemon.json'), JSON.stringify(pokemon));
await fs.writeFile(path.join(ROOT, 'public', 'data', 'encounters.json'), JSON.stringify(encounters));
console.log('Done.', pokemon.length, 'species,', pokemon.reduce((a, p) => a + (p.forms?.length ?? 0), 0), 'forms,', pokemon.filter((p) => p.gmax).length, 'Gigantamax species');
