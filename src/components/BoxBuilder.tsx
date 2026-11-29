import { useMemo, useState } from 'react';
import {
  GAP_LABEL,
  Gap,
  GenderMode,
  Group,
  ORDER_LABEL,
  Order,
  Source,
  TEMPLATES,
  buildFromGroups,
  defaultGroup,
  groupDetails,
  groupEntries,
  isRegionalCategory,
  resolveGroups,
  sourceOptions,
  sourceTitle,
} from '../state/builder';
import { BOX_SIZE, newCollection, useStore, uid } from '../state/store';
import { UNDO_HINT } from '../device';
import { Modal } from './Modal';
import { Sprite } from './Sprite';

type Target = 'new' | 'replace' | 'append';

const GENDER_OPTIONS: [GenderMode, string][] = [
  ['female', '♀ only'],
  ['male', '♂ only'],
  ['both', '♀ and ♂'],
];

export function BoxBuilder({ onClose, notify }: { onClose: () => void; notify: (m: string) => void }) {
  const { collection, dispatch } = useStore();
  const [groups, setGroups] = useState<Group[]>([]);
  const [gap, setGap] = useState<Gap>('none');
  const [draft, setDraft] = useState<Group>(() => defaultGroup());
  const [editing, setEditing] = useState<string | null>(null);
  const [template, setTemplate] = useState('');
  const [target, setTarget] = useState<Target>('new');
  const [name, setName] = useState('');

  const options = useMemo(sourceOptions, []);
  const resolved = useMemo(() => resolveGroups(groups), [groups]);
  const boxes = useMemo(() => buildFromGroups(groups, gap), [groups, gap]);
  const total = resolved.reduce((a, r) => a + r.length, 0);

  // Preview of what the draft would add, taking the rest of the list into account
  const draftPreview = useMemo(() => {
    if (draft.source.kind === 'empty') return [];
    const others = groups.filter((g) => g.id !== editing);
    const before = editing ? others.slice(0, groups.findIndex((g) => g.id === editing)) : others;
    return resolveGroups([...before, draft])[before.length] ?? groupEntries(draft);
  }, [draft, groups, editing]);

  const draftAll = useMemo(() => groupEntries(draft).length, [draft]);
  const isGame = draft.source.kind === 'game' || draft.source.kind === 'dex';
  const setSource = (source: Source) =>
    setDraft((d) => ({
      ...d,
      source,
      // Pick a sensible default order for the new source
      order: source.kind === 'game' || source.kind === 'dex' ? 'dex' : source.kind === 'debut' ? 'appearance' : d.order === 'dex' ? 'national' : d.order,
    }));

  const applyTemplate = (id: string) => {
    setTemplate(id);
    const t = TEMPLATES.find((x) => x.id === id);
    if (!t) return;
    setGroups(t.groups());
    setGap(t.gap);
    setEditing(null);
  };

  const commitDraft = () => {
    if (editing) {
      setGroups((gs) => gs.map((g) => (g.id === editing ? { ...draft, id: editing } : g)));
      setEditing(null);
    } else {
      setGroups((gs) => [...gs, { ...draft, id: uid() }]);
    }
    setTemplate('');
    setDraft((d) => ({ ...d, id: uid() }));
  };

  const move = (i: number, dir: -1 | 1) =>
    setGroups((gs) => {
      const j = i + dir;
      if (j < 0 || j >= gs.length) return gs;
      const next = [...gs];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });

  const templateTitle = TEMPLATES.find((t) => t.id === template)?.title;
  const defaultName =
    templateTitle ?? (groups.length ? groups.slice(0, 2).map((g) => sourceTitle(g.source)).join(' + ') + (groups.length > 2 ? ' + more' : '') : 'New collection');

  const create = () => {
    if (!boxes.length) return;
    if (target === 'new') dispatch({ type: 'addCollection', collection: newCollection(name.trim() || defaultName, boxes) });
    else if (target === 'replace') dispatch({ type: 'replaceCollection', collection: newCollection(collection.name, boxes) });
    else dispatch({ type: 'appendBoxes', boxes });
    notify(`Created ${boxes.length} box${boxes.length === 1 ? '' : 'es'}${total ? ` with ${total} Pokémon` : ''}. ${UNDO_HINT}`);
    onClose();
  };

  return (
    <Modal title="Box setup" onClose={onClose} wide className="builder-modal">
      <div className="builder-top">
        <label className="field grow">
          Start from a template
          <select className="input" value={template} onChange={(e) => applyTemplate(e.target.value)}>
            <option value="">Choose a template, or build your own list below…</option>
            {TEMPLATES.map((t) => (
              <option key={t.id} value={t.id}>{t.title}: {t.desc}</option>
            ))}
          </select>
        </label>
        {groups.length > 0 && (
          <button className="btn small" onClick={() => { setGroups([]); setTemplate(''); setEditing(null); }}>Clear list</button>
        )}
      </div>

      <div className="builder">
        {/* ---------- Add a group ---------- */}
        <section className="builder-panel">
          <h3 className="section-title">{editing ? 'Edit group' : 'Add to the list'}</h3>
          <label className="field">
            What to add
            <select className="input" value={JSON.stringify(draft.source.kind === 'empty' ? { kind: 'empty', boxes: 1 } : draft.source)} onChange={(e) => setSource(JSON.parse(e.target.value))}>
              {options.map((grp) => (
                <optgroup key={grp.label} label={grp.label}>
                  {grp.options.map((o) => (
                    <option key={o.value} value={o.value}>{o.text}</option>
                  ))}
                </optgroup>
              ))}
            </select>
          </label>

          {draft.source.kind === 'empty' ? (
            <label className="field">
              Number of empty boxes
              <input
                className="input"
                type="number"
                min={1}
                max={200}
                value={draft.source.boxes}
                onChange={(e) => setDraft((d) => ({ ...d, source: { kind: 'empty', boxes: Math.max(1, Math.min(200, +e.target.value || 1)) } }))}
              />
            </label>
          ) : (
            <>
              <div className="field">
                Forms
                <div className="check-row">
                  {!isRegionalCategory(draft.source) && (
                    <label className="check"><input type="checkbox" checked={draft.regional} onChange={(e) => setDraft({ ...draft, regional: e.target.checked })} /> Regional forms</label>
                  )}
                  <label className="check"><input type="checkbox" checked={draft.otherForms} onChange={(e) => setDraft({ ...draft, otherForms: e.target.checked })} /> Other forms (Unown, Vivillon, Alcremie…)</label>
                </div>
              </div>
              {!isRegionalCategory(draft.source) && (
                <div className="field">
                  Pokémon whose genders look different
                  <div className="segmented" role="radiogroup">
                    {GENDER_OPTIONS.map(([v, label]) => (
                      <button key={v} role="radio" aria-checked={draft.gender === v} className={draft.gender === v ? 'active' : ''} onClick={() => setDraft({ ...draft, gender: v })}>{label}</button>
                    ))}
                  </div>
                </div>
              )}
              <label className="field">
                Order
                <select className="input" value={draft.order} onChange={(e) => setDraft({ ...draft, order: e.target.value as Order })}>
                  {(Object.keys(ORDER_LABEL) as Order[]).filter((o) => o !== 'dex' || isGame).map((o) => (
                    <option key={o} value={o}>{ORDER_LABEL[o]}</option>
                  ))}
                </select>
              </label>
              <div className="field">
                Style
                <div className="check-row">
                  <label className="check"><input type="checkbox" checked={draft.shiny} onChange={(e) => setDraft({ ...draft, shiny: e.target.checked })} /> Shiny ✦</label>
                  <label className="check" title="Only applies to Pokémon that can Gigantamax"><input type="checkbox" checked={draft.gmax} onChange={(e) => setDraft({ ...draft, gmax: e.target.checked })} /> Mark as Gigantamax (where possible)</label>
                </div>
              </div>
              <label className="check small">
                <input type="checkbox" checked={draft.skipDupes} onChange={(e) => setDraft({ ...draft, skipDupes: e.target.checked })} /> Skip Pokémon already added by an earlier group
              </label>
            </>
          )}

          <div className="draft-preview">
            <div className="small">
              {draft.source.kind === 'empty' ? (
                <>Adds <strong>{draft.source.boxes}</strong> empty box{draft.source.boxes === 1 ? '' : 'es'}</>
              ) : draftPreview.length === 0 && draftAll > 0 ? (
                <>All {draftAll} of these are already in the list. Untick “Skip Pokémon already added” to add them again.</>
              ) : (
                <>Adds <strong>{draftPreview.length}</strong> Pokémon</>
              )}
            </div>
            <div className="preview-sprites">
              {draftPreview.slice(0, 14).map((e) => (
                <Sprite key={e.key} monKey={e.key} shiny={draft.shiny} size={30} />
              ))}
              {draftPreview.length > 14 && <span className="muted small">+{draftPreview.length - 14}</span>}
            </div>
          </div>
          <div className="stack-row">
            <button className="btn primary" onClick={commitDraft} disabled={draft.source.kind !== 'empty' && !draftPreview.length}>
              {editing ? 'Update group' : '＋ Add to list'}
            </button>
            {editing && <button className="btn" onClick={() => { setEditing(null); setDraft(defaultGroup()); }}>Cancel</button>}
          </div>
        </section>

        {/* ---------- The list ---------- */}
        <section className="builder-panel">
          <h3 className="section-title">Your list</h3>
          {groups.length === 0 ? (
            <div className="builder-empty muted">
              Nothing here yet. Pick a template above, or add groups on the left, such as Gen 1 species, all legendaries as shiny, or everything from Pokémon Shield.
            </div>
          ) : (
            <ol className="group-list">
              {groups.map((g, i) => (
                <li key={g.id} className={`group-card ${editing === g.id ? 'editing' : ''}`}>
                  <span className="group-num">{i + 1}</span>
                  <div className="group-text">
                    <strong>{sourceTitle(g.source)}{g.shiny && <span className="shiny-star"> ✦</span>}</strong>
                    <span className="muted small">{groupDetails(g).join(' · ')}</span>
                  </div>
                  <span className="group-count small">
                    {g.source.kind === 'empty' ? `${g.source.boxes * BOX_SIZE} slots` : `${resolved[i].length} Pokémon`}
                  </span>
                  <div className="group-actions">
                    <button className="icon-btn small" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Move up">↑</button>
                    <button className="icon-btn small" onClick={() => move(i, 1)} disabled={i === groups.length - 1} aria-label="Move down">↓</button>
                    <button className="icon-btn small" onClick={() => { setEditing(g.id); setDraft(g); }} aria-label="Edit">✎</button>
                    <button className="icon-btn small" onClick={() => { setGroups((gs) => gs.filter((x) => x.id !== g.id)); if (editing === g.id) setEditing(null); setTemplate(''); }} aria-label="Remove">✕</button>
                  </div>
                </li>
              ))}
            </ol>
          )}

          <label className="field">
            Between groups
            <select className="input" value={gap} onChange={(e) => setGap(e.target.value as Gap)}>
              {(Object.keys(GAP_LABEL) as Gap[]).map((v) => (
                <option key={v} value={v}>{GAP_LABEL[v]}</option>
              ))}
            </select>
          </label>

          <div className="preset-target">
            <label className="check radio"><input type="radio" checked={target === 'new'} onChange={() => setTarget('new')} /> Create as a new collection</label>
            {target === 'new' && <input className="input" placeholder={defaultName} value={name} onChange={(e) => setName(e.target.value)} />}
            <label className="check radio"><input type="radio" checked={target === 'replace'} onChange={() => setTarget('replace')} /> Replace all boxes in “{collection.name}”</label>
            <label className="check radio"><input type="radio" checked={target === 'append'} onChange={() => setTarget('append')} /> Add after the boxes in “{collection.name}”</label>
          </div>

          <div className="modal-foot">
            <span className="muted">
              {boxes.length} box{boxes.length === 1 ? '' : 'es'}{total ? ` · ${total} Pokémon · all start as not obtained` : ''}
            </span>
            <button className="btn primary" onClick={create} disabled={!boxes.length}>Create</button>
          </div>
        </section>
      </div>
    </Modal>
  );
}
