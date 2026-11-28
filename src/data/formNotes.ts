import { DexEntry } from './dex';

/**
 * Hand-written notes about how particular forms are obtained. Game availability itself comes from
 * the generated data; these explain the mechanics behind a form.
 */
const NOTES: Record<string, string> = {
  unown:
    "Each letter is a separate catch. In Brilliant Diamond/Shining Pearl they live in the Solaceon Ruins (! and ? appear after you get the National Pokédex); in Legends: Arceus they're hidden around Hisui as part of a request.",
  vivillon:
    "Vivillon's wing pattern depends on where its Scatterbug came from, so most patterns are collected by trading with players in other parts of the world, or through Pokémon GO.",
  alcremie:
    'Milcery evolves when you spin your character while it holds a Sweet. The cream depends on how you spin and the time of day; the decoration depends on which Sweet it holds.',
  rotom: 'Any Rotom can switch to this form with the Rotom Catalog or the appliances found in games that support it.',
  deoxys: 'Deoxys is Mythical. Once you have one, its form can be changed in games that support it.',
  shaymin: 'Show Shaymin a Gracidea flower to switch it to Sky Forme, in games that support it.',
  tornadus: 'Use the Reveal Glass to switch between Incarnate and Therian Forme.',
  thundurus: 'Use the Reveal Glass to switch between Incarnate and Therian Forme.',
  landorus: 'Use the Reveal Glass to switch between Incarnate and Therian Forme.',
  enamorus: 'Use the Reveal Glass to switch between Incarnate and Therian Forme.',
  dialga: 'Dialga takes its Origin Forme while holding the Adamant Crystal.',
  palkia: 'Palkia takes its Origin Forme while holding the Lustrous Globe.',
  giratina: 'Giratina takes its Origin Forme while holding the Griseous Core (Griseous Orb in older games).',
  hoopa: 'Use the Prison Bottle on Hoopa to change it into Hoopa Unbound.',
  furfrou: 'Furfrou trims are styled by a groomer, in games that offer grooming.',
  burmy: "Burmy's cloak changes to match where it last battled: grass for Plant, sand or caves for Sandy, and buildings for Trash.",
  wormadam: 'Wormadam keeps the cloak a female Burmy was wearing when it evolved.',
  shellos: 'West Sea and East Sea Shellos are separate catches. Which one you find depends on where you catch it.',
  gastrodon: 'West Sea and East Sea Gastrodon are separate catches; Shellos keeps its form when it evolves.',
  deerling: 'Each season form is a separate Pokémon to collect.',
  sawsbuck: "Each season form is a separate Pokémon to collect; Deerling keeps its season when it evolves.",
  flabebe: 'Each flower colour is a separate catch.',
  floette: 'Each flower colour is a separate catch; Flabébé keeps its colour when it evolves.',
  florges: 'Each flower colour is a separate catch; Floette keeps its colour when it evolves.',
  pumpkaboo: 'Pumpkaboo sizes are random encounters.',
  gourgeist: "Gourgeist keeps Pumpkaboo's size when it evolves.",
  oricorio: "Oricorio changes style when it uses the matching nectar: Red (Baile), Yellow (Pom-Pom), Pink (Pa'u) or Purple (Sensu).",
  lycanroc: 'Rockruff evolves at level 25: during the day into Midday Form, at night into Midnight Form, and an Own Tempo Rockruff at dusk into Dusk Form.',
  minior: "Each core colour is a separate catch; you see the colour when Minior's shell breaks.",
  toxtricity: 'Toxel evolves into Amped or Low Key Toxtricity depending on its Nature.',
  urshifu: 'Kubfu evolves into Single Strike or Rapid Strike Urshifu depending on which tower it masters: the Tower of Darkness or the Tower of Waters.',
  sinistea: 'Antique Sinistea are rare. They look the same as Phony ones.',
  polteageist: 'Evolve an Antique Sinistea with a Chipped Pot to get Antique Polteageist.',
  poltchageist: 'Artisan Poltchageist are rare; they evolve into Masterpiece Sinistcha with a Masterpiece Teacup.',
  squawkabilly: 'Each plumage colour is a separate catch.',
  tatsugiri: 'Curly, Droopy and Stretchy Tatsugiri are separate catches.',
  maushold: 'Tandemaus evolves at level 25, usually into a Family of Four. Rarely it becomes a Family of Three.',
  dudunsparce: 'Dunsparce evolves when it levels up knowing Hyper Drill. Rarely it becomes the Three-Segment Form.',
  ursaluna: "Bloodmoon Ursaluna is a one-time encounter in Scarlet/Violet's The Teal Mask.",
  basculin: 'Each stripe colour is a separate catch. White-Striped Basculin first appeared in Legends: Arceus.',
  basculegion: 'Evolve a White-Striped Basculin. Males and females look different.',
  keldeo: 'Keldeo takes its Resolute Form when it knows the move Secret Sword.',
  zygarde: 'Zygarde 10% Forme is assembled from Zygarde Cells in games that have them.',
};

/** Forms that can't currently be obtained through normal play in any Switch game. */
const UNAVAILABLE: [RegExp, string][] = [
  [/^pikachu-.*-cap$/, 'Cap Pikachu were only given out through past event distributions, which have ended.'],
  [/^zarude-dada$/, 'Dada Zarude was only given out through a past event distribution.'],
  [/^magearna-original$/, 'Original Color Magearna was only given out through a past event distribution.'],
  [/^gimmighoul-roaming$/, 'Roaming Form Gimmighoul is only found in Pokémon GO. Catch it there and send it to Pokémon HOME.'],
  [/^vivillon-(fancy|poke-ball)$/, 'This pattern has only been available through special events and Pokémon GO, not through normal play on Switch.'],
];

export function formNote(e: DexEntry): string | null {
  if (e.formKind === 'g' || e.gender) return `Male and female ${e.speciesName} are found in the same places.`;
  return NOTES[e.species.key] ?? null;
}

export function unavailableReason(e: DexEntry): string | null {
  return UNAVAILABLE.find(([re]) => re.test(e.key))?.[1] ?? null;
}
