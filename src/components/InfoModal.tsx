import { useEffect, useState } from 'react';
import { BY_KEY, DexEntry, FORMS_OF, GAMES, GameDef, SPECIES, canGmax, formChipLabel, padDex } from '../data/dex';
import { formNote, unavailableReason } from '../data/formNotes';
import { Pos, fromLin, iterMons, lin, posLabel, useStore } from '../state/store';
import { Modal } from './Modal';
import { Sprite } from './Sprite';

type EncRow = [string, string, string?];
type Encounters = Record<string, Record<string, EncRow[]>>;

let encCache: Promise<Encounters> | null = null;
function loadEncounters() {
  encCache ??= fetch(`${import.meta.env.BASE_URL}data/encounters.json`).then((r) => r.json()).catch(() => ({}));
  return encCache;
}

const VERSION: Record<string, string> = { P: "Let's Go, Pikachu!", E: "Let's Go, Eevee!", Sw: 'Sword', Sh: 'Shield' };
const ENC_LABEL: Record<string, string> = { lgpe: 'Kanto', swsh: 'Galar', ioa: 'Isle of Armor', ct: 'Crown Tundra' };

export function InfoModal({ pos, onClose }: { pos: Pos; onClose: () => void }) {
  const { collection, dispatch } = useStore();
  const mon = collection.boxes[pos.box]?.slots[pos.slot];
  const [enc, setEnc] = useState<Encounters | null>(null);

  useEffect(() => {
    loadEncounters().then(setEnc);
  }, []);
  useEffect(() => {
    if (!mon) onClose();
  }, [mon, onClose]);
  if (!mon) return null;

  const e = BY_KEY.get(mon.key)!;
  const s = e.species;
  const myEnc = enc?.[String(e.id)] ?? {};
  const update = (patch: { obtained?: boolean; shiny?: boolean; gmax?: boolean; key?: string }) => dispatch({ type: 'updateMon', at: pos, patch });
  const forms = FORMS_OF.get(e.id) ?? [];
  const inCollection = new Set([...iterMons(collection)].filter(({ mon: m }) => m.shiny === mon.shiny || (!m.shiny && !mon.shiny)).map(({ mon: m }) => m.key));
  const missingForms = forms.filter((f) => !inCollection.has(f.key));
  const gmaxable = canGmax(mon.key);
  const switchForm = (key: string) => update({ key, gmax: mon.gmax && canGmax(key) ? true : undefined });
  const addMissingForms = () =>
    dispatch({ type: 'insertMany', at: fromLin(lin(pos) + 1), mons: missingForms.map((f) => ({ key: f.key, shiny: mon.shiny, obtained: false })) });

  // A real alternate form (not just the male/female version) gets form-specific availability
  const isForm = !!e.form && e.formKind !== 'g';
  const note = formNote(e);
  const blocked = isForm ? unavailableReason(e) ?? (e.games?.length ? null : "This form doesn't exist in any Nintendo Switch game.") : null;
  const formEnc = isForm && e.ownEncounters ? enc?.[e.key] ?? {} : {};
  const sourceEnc = isForm ? formEnc : myEnc;

  const games = GAMES.map((g) => {
    const dexHits = isForm ? [] : g.dexes.filter((d) => s.dex[d.id]).map((d) => `${d.name} #${s.dex[d.id]}`);
    if (!isForm && g.id === 'bdsp' && !s.dex.bdsp && e.gen <= 4 && !s.mythical) dexHits.push('National Dex (post-game: Grand Underground, Ramanas Park or trade)');
    const encSections = (g.encKeys ?? []).filter((k) => sourceEnc[k]?.length).map((k) => ({ key: k, label: ENC_LABEL[k], rows: sourceEnc[k] }));
    const available = isForm ? !!e.games?.includes(g.id) : dexHits.length > 0 || encSections.length > 0;
    return { g, dexHits, encSections, available };
  });
  const availableGames = blocked ? [] : games.filter((x) => x.available);
  const unavailable = games.filter((x) => !x.available);
  // Prefer the method that produces exactly this form (e.g. one Alcremie flavour, one Lycanroc form)
  const formMethods = s.formEvo?.[e.key];
  const evoBase = isForm && e.formKind === 'r' ? regionalEvo(e) : s.evo ? { from: s.evo[0], methods: s.evo[1] } : null;
  const evo = evoBase && formMethods ? { ...evoBase, methods: formMethods } : evoBase;
  const evoMethodKnown = !isForm || !!formMethods || e.formKind !== 'r';
  const emptyCardText = (g: GameDef) =>
    isForm
      ? g.encKeys && e.ownEncounters && enc
        ? 'No wild encounters for this form. It may come from evolution, an in-game trade, a gift, raids or transfer.'
        : 'This form is in this game. Exact locations are on the sites linked below.'
      : g.encKeys && enc
        ? 'In the Pokédex, but no wild location is listed. Look for evolution, gifts, trades or raids.'
        : 'Exact locations for this game are on the sites linked below.';
  const linkName = encodeURIComponent(s.name.replace(/ /g, '_'));

  return (
    <Modal title={null} onClose={onClose} wide className="info-modal">
      <div className="info-top">
        <div className={`info-sprite ${mon.obtained ? '' : 'unobtained'}`}>
          <Sprite key={mon.key + mon.shiny} monKey={mon.key} shiny={mon.shiny} size={160} />
          {mon.gmax && <span className="info-gmax">Gigantamax</span>}
        </div>
        <div className="info-meta">
          <div className="muted">#{padDex(e.id)} · Gen {e.gen}</div>
          <h2 className="info-name">{e.name}{mon.shiny && <span className="shiny-star"> ✦</span>}</h2>
          <div className="tags">
            {s.legendary && <span className="tag gold">Legendary</span>}
            {s.mythical && <span className="tag pink">Mythical</span>}
            {s.baby && <span className="tag">Baby</span>}
            {e.gender && <span className={`tag gender ${e.gender === '♀' ? 'f' : 'm'}`}>{formChipLabel(e)}</span>}
            {e.form && !e.gender && <span className="tag">{e.form}</span>}
            {gmaxable && <span className="tag gmax">Can Gigantamax</span>}
          </div>
          <div className="muted small">{posLabel(collection, pos)}</div>
          <div className="info-actions">
            <button className={`btn ${mon.obtained ? 'success' : 'primary'}`} onClick={() => update({ obtained: !mon.obtained })}>
              {mon.obtained ? '✓ Obtained in HOME' : 'Mark as obtained'}
            </button>
            <button className="btn" onClick={() => update({ shiny: !mon.shiny })}>{mon.shiny ? 'Make normal' : 'Make shiny ✦'}</button>
            {gmaxable && (
              <button className={`btn ${mon.gmax ? 'gmax-on' : ''}`} onClick={() => update({ gmax: !mon.gmax || undefined })} title="Pokémon HOME records whether a Pokémon has the Gigantamax Factor">
                {mon.gmax ? 'G-Max ✓' : 'Mark Gigantamax'}
              </button>
            )}
            <button className="btn danger" onClick={() => { dispatch({ type: 'remove', at: pos }); onClose(); }}>Remove</button>
          </div>
        </div>
      </div>

      {forms.length > 1 && (
        <div className="forms-section">
          <div className="forms-head">
            <h3 className="section-title">Forms ({forms.length})</h3>
            {missingForms.length > 0 && (
              <button className="btn small" onClick={addMissingForms} title="Inserts them right after this slot and shifts the following Pokémon along">
                Add the {missingForms.length} form{missingForms.length > 1 ? 's' : ''} not in this collection after this one
              </button>
            )}
          </div>
          <div className="form-grid">
            {forms.map((f) => (
              <button
                key={f.key}
                className={`form-chip ${f.key === mon.key ? 'active' : ''} ${inCollection.has(f.key) ? 'owned' : ''}`}
                onClick={() => switchForm(f.key)}
                title={`${f.name}${inCollection.has(f.key) ? ' · already in this collection' : ''}. Click to switch this slot to it.`}
              >
                <Sprite monKey={f.key} shiny={mon.shiny} size={48} />
                <span>{formChipLabel(f)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <h3 className="section-title">How to get {isForm ? e.name : 'it'} on Nintendo Switch</h3>

      {blocked ? (
        <div className="callout blocked">
          <strong>Can't currently be obtained on Nintendo Switch</strong>
          <div>{blocked}</div>
          <div className="muted small">If you already have one in another game, you can still move it into Pokémon HOME from there.</div>
        </div>
      ) : (
        <>
          {evo && (
            <div className="callout">
              <strong>Evolution:</strong> evolves from <strong>{evo.from}</strong>
              {evo.methods.length > 0 && <> — {evo.methods.join(' · or · ')}</>}
              {!evoMethodKnown && <div className="muted small">The evolution method can differ from the regular form's.</div>}
              {evo.methods.some((m) => m.startsWith('Trade')) && <div className="muted small">In Legends: Arceus, trade evolutions use a Linking Cord instead.</div>}
            </div>
          )}
          {note && <div className="callout">{note}</div>}
          {s.mythical && <div className="callout pink">Mythical Pokémon are usually only available through limited-time events, Mystery Gifts, Pokémon GO, Pokémon HOME rewards or bonus save-data/purchase gifts.</div>}
          {s.legendary && !s.mythical && <div className="callout gold">Legendary Pokémon are usually one-time encounters per save file. Some can also be found in raids or Dynamax Adventures.</div>}

          {availableGames.length ? (
            <div className="games">
              {availableGames.map(({ g, dexHits, encSections }) => (
                <div className="game-card" key={g.id}>
                  <div className="game-head">
                    <strong>{g.name}</strong>
                    {dexHits.length > 0 && <span className="muted small">{dexHits.join(' · ')}</span>}
                  </div>
                  {encSections.map((sec) => {
                    const vers = new Set(sec.rows.map((r) => r[2] ?? 'both'));
                    const exclusive = vers.size === 1 && !vers.has('both') ? VERSION[[...vers][0]] : null;
                    return (
                      <div className="enc" key={sec.key}>
                        {encSections.length > 1 && <div className="enc-label">{sec.label}</div>}
                        {exclusive && <div className="tag warn">{exclusive} exclusive</div>}
                        <ul>
                          {sec.rows.slice(0, 12).map((r, i) => (
                            <li key={i}>
                              <span>{r[0]}</span>
                              <span className="muted small"> — {r[1]}</span>
                              {r[2] && !exclusive && <span className="tag tiny">{VERSION[r[2]]} only</span>}
                            </li>
                          ))}
                          {sec.rows.length > 12 && <li className="muted small">…and {sec.rows.length - 12} more locations</li>}
                        </ul>
                      </div>
                    );
                  })}
                  {!encSections.length && <div className="muted small">{emptyCardText(g)}</div>}
                </div>
              ))}
            </div>
          ) : (
            <div className="callout warn">
              This species isn't in any Switch game's regional Pokédex. Most can still be moved into Pokémon HOME from <strong>Pokémon GO</strong> or <strong>Pokémon Bank</strong> (3DS), or received as an event/HOME gift.
            </div>
          )}
          {unavailable.length > 0 && availableGames.length > 0 && (
            <p className="muted small">
              {isForm ? 'This form is not in' : 'Not in the Pokédex of'}: {unavailable.map((x) => x.g.short).join(', ')}. You can also bring it into HOME from Pokémon GO or Pokémon Bank, if it's available there.
            </p>
          )}
        </>
      )}

      <div className="links">
        <span className="muted small">Full location details:</span>
        <a href={`https://pokemondb.net/pokedex/${s.key}#dex-locations`} target="_blank" rel="noreferrer">Pokémon Database</a>
        <a href={`https://www.serebii.net/pokemon/${s.key.replace(/-/g, '')}/`} target="_blank" rel="noreferrer">Serebii</a>
        <a href={`https://bulbapedia.bulbagarden.net/wiki/${linkName}_(Pok%C3%A9mon)`} target="_blank" rel="noreferrer">Bulbapedia</a>
      </div>
    </Modal>
  );
}

/** For a regional form, the matching regional pre-evolution (e.g. Alolan Ninetales ← Alolan Vulpix). */
function regionalEvo(e: DexEntry): { from: string; methods: string[] } | null {
  const parentName = e.species.evo?.[0];
  if (!parentName) return null;
  const parent = SPECIES.find((x) => x.name === parentName);
  const region = e.form?.split(' ')[0];
  const regional = parent && FORMS_OF.get(parent.id)?.find((f) => f.formKind === 'r' && f.form?.startsWith(region ?? '-'));
  return { from: regional ? regional.name : parentName, methods: [] };
}
