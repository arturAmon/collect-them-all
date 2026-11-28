import { useMemo, useState } from 'react';
import { ALL_DEXES, DexId, FormKind } from '../data/dex';
import { PresetOptions, QUICK_PRESETS, buildBoxes } from '../state/presets';
import { newBox, newCollection, useStore } from '../state/store';
import { Modal } from './Modal';

type Target = 'new' | 'replace' | 'append';

const FORM_KINDS: [FormKind, string][] = [
  ['r', 'Regional forms'],
  ['g', 'Male forms too (♀ is the default)'],
  ['f', 'Other forms (Unown, Vivillon, Alcremie…)'],
];

export function PresetModal({ onClose, notify }: { onClose: () => void; notify: (m: string) => void }) {
  const { collection, dispatch } = useStore();
  const [presetId, setPresetId] = useState('living');
  const [opts, setOpts] = useState<PresetOptions>(QUICK_PRESETS[1].options);
  const [target, setTarget] = useState<Target>('new');
  const [emptyCount, setEmptyCount] = useState(10);
  const preset = QUICK_PRESETS.find((p) => p.id === presetId);
  const dexName = ALL_DEXES.find((d) => d.id === opts.dex);
  const defaultName =
    presetId === 'empty'
      ? 'New collection'
      : presetId === 'regional'
        ? `${dexName?.game.short} – ${dexName?.name} Dex`
        : `${opts.shiny && presetId !== 'shiny' ? 'Shiny ' : ''}${preset?.title}${opts.forms.length && !['living', 'formdex'].includes(presetId) && opts.layout === 'national' ? ' + forms' : ''}`;
  const [name, setName] = useState('');

  const boxes = useMemo(
    () => (presetId === 'empty' ? Array.from({ length: emptyCount }, (_, i) => newBox(`Box ${i + 1}`)) : buildBoxes(opts)),
    [opts, presetId, emptyCount]
  );
  const count = boxes.reduce((a, b) => a + b.slots.filter(Boolean).length, 0);

  const choose = (id: string) => {
    setPresetId(id);
    const p = QUICK_PRESETS.find((q) => q.id === id);
    if (p) setOpts({ ...p.options });
  };

  const create = () => {
    if (target === 'new') dispatch({ type: 'addCollection', collection: newCollection(name.trim() || defaultName, boxes) });
    else if (target === 'replace') dispatch({ type: 'replaceCollection', collection: newCollection(collection.name, boxes) });
    else dispatch({ type: 'appendBoxes', boxes });
    notify(`Created ${boxes.length} boxes${count ? ` with ${count} Pokémon` : ''}. Undo with Ctrl+Z.`);
    onClose();
  };

  return (
    <Modal title="New box setup" onClose={onClose} wide>
      <div className="preset-grid">
        {QUICK_PRESETS.map((p) => (
          <button key={p.id} className={`preset-card ${presetId === p.id ? 'active' : ''}`} onClick={() => choose(p.id)}>
            <strong>{p.title}</strong>
            <span className="muted small">{p.desc}</span>
          </button>
        ))}
        <button className={`preset-card ${presetId === 'empty' ? 'active' : ''}`} onClick={() => choose('empty')}>
          <strong>Empty boxes</strong>
          <span className="muted small">Blank boxes to fill in yourself.</span>
        </button>
      </div>

      <div className="preset-options">
        {presetId === 'empty' ? (
          <label className="field">
            Number of boxes
            <input className="input" type="number" min={1} max={200} value={emptyCount} onChange={(e) => setEmptyCount(Math.max(1, Math.min(200, +e.target.value || 1)))} />
          </label>
        ) : (
          <>
            {opts.layout === 'regional' && (
              <label className="field">
                Pokédex
                <select className="input" value={opts.dex} onChange={(e) => setOpts({ ...opts, dex: e.target.value as DexId })}>
                  {ALL_DEXES.map((d) => (
                    <option key={d.id} value={d.id}>{d.game.short} — {d.name}</option>
                  ))}
                </select>
              </label>
            )}
            {opts.layout !== 'gmax' && FORM_KINDS.map(([k, label]) => (
              <label key={k} className="check">
                <input type="checkbox" checked={opts.forms.includes(k)} onChange={(e) => setOpts({ ...opts, forms: e.target.checked ? [...opts.forms, k] : opts.forms.filter((x) => x !== k) })} /> {label}
              </label>
            ))}
            <label className="check"><input type="checkbox" checked={opts.shiny} onChange={(e) => setOpts({ ...opts, shiny: e.target.checked })} /> Shiny</label>
            {opts.layout !== 'regional' && opts.layout !== 'gmax' && (
              <label className="check">
                <input type="checkbox" checked={opts.sectionBreaks} onChange={(e) => setOpts({ ...opts, sectionBreaks: e.target.checked })} />{' '}
                {opts.layout === 'games' ? 'Start each game on a new box' : 'Start each generation on a new box'}
              </label>
            )}
          </>
        )}
      </div>

      <div className="preset-target">
        <label className="check radio"><input type="radio" checked={target === 'new'} onChange={() => setTarget('new')} /> Create as a new collection</label>
        {target === 'new' && <input className="input" placeholder={defaultName} value={name} onChange={(e) => setName(e.target.value)} />}
        <label className="check radio"><input type="radio" checked={target === 'replace'} onChange={() => setTarget('replace')} /> Replace all boxes in “{collection.name}”</label>
        <label className="check radio"><input type="radio" checked={target === 'append'} onChange={() => setTarget('append')} /> Add after the boxes in “{collection.name}”</label>
      </div>

      <div className="modal-foot">
        <span className="muted">{boxes.length} boxes{count ? ` · ${count} Pokémon` : ''}{presetId !== 'empty' && ' · all start as not obtained'}</span>
        <button className="btn primary" onClick={create}>Create</button>
      </div>
    </Modal>
  );
}
