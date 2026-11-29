# Collect Them All

A Pokémon box organiser that simulates Pokémon HOME and also works for individual games.

**Live site: https://arturamon.github.io/collect-them-all/**

## Features

- **Boxes** with 30 slots each (6 × 5). Drop a Pokémon in the middle of another to swap them, or on the left/right edge of a slot to insert it there and shift the following Pokémon along. Drop on a box in the sidebar, or hover over it or the ‹ › arrows, to move a Pokémon to another box. Drop on the bin to remove it.
- **Multi-select**: Ctrl/⌘+click, Shift+click (range), Ctrl+A (whole box) or Select mode, then drag the group to move them together in order, drop them on another box or the bin, or mark them obtained in one go.
- **Collections**: keep several sets of boxes, e.g. "Pokémon HOME", "Scarlet" or "Shiny Dex".
- **Forms**: regional variants, female forms and every other form HOME can store (Unown, Vivillon, Alcremie, Rotom…). Expand a species in the picker to see its forms, or switch form and add missing forms from the Pokémon's popup.
- **Gigantamax**: mark Pokémon that have the Gigantamax Factor (only offered for species that can Gigantamax).
- **Box setups**: National Dex, Living Dex (with regional forms), Living Form Dex (every form), Species Dex order, Appearance order, Shiny Dex, Gigantamax, by generation, by game (each species in the first Switch game it appears in) or a single regional dex.
- **Obtained tracking**: mark which Pokémon you really have in HOME. Mark mode (`M`) lets you tick them off by clicking. The *Still to obtain* tab lists the rest.
- **How to obtain**: click a Pokémon to see which Switch games have it, its evolution method, and wild locations for Let's Go and Sword/Shield (including DLC).
- **Search** (`/` or `Ctrl+K`): shows where a Pokémon is, or where it belongs in Dex order, with an option to insert it there.
- **Saving**: everything is saved automatically in the browser's localStorage. Import/Export creates JSON backups.
- Undo and redo (`Ctrl+Z` / `Ctrl+Y`), and arrow keys to change boxes.

## Development

```bash
npm install
npm run dev       # local dev server
npm run build     # production build in dist/ (static, can be hosted anywhere)
npm run data      # rebuild the Pokémon dataset from PokéAPI
```

The dataset (`src/data/pokemon.json` and `public/data/encounters.json`) comes from [PokéAPI](https://pokeapi.co). Sprites are loaded from `https://img.pokemondb.net/sprites/home/`.

Fan-made. Not affiliated with Nintendo, Game Freak or The Pokémon Company.
