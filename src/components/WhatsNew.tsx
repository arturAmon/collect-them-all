import { Modal } from './Modal';

/** Bump this (and add a release below) whenever there's something new to announce. */
export const APP_VERSION = '2026-11-29.2';
const SEEN_KEY = 'collect-them-all:seen-version';
const STATE_KEY = 'collect-them-all:v1';

interface Release {
  version: string;
  title: string;
  items: [string, string][];
}

export const RELEASES: Release[] = [
  {
    version: '2026-11-29.2',
    title: 'Much better on phones',
    items: [
      ['Bottom toolbar', 'Undo, Select, Mark, Setups, Backup and Help are now in a toolbar at the bottom of the screen, within easy reach of your thumb.'],
      ['Full-screen windows', 'Pokémon details, Box setup, Help and Backup open full screen on phones, so nothing is cut off any more.'],
      ['Swipeable box strip', 'Your boxes sit in a strip above the current box that follows along as you change boxes. Press and hold a Pokémon to drag it.'],
    ],
  },
  {
    version: '2026-11-29',
    title: 'New box setup, multi-select and more',
    items: [
      ['Build your own box setup', 'Box setups is now a list you build up: for example Gen 1 with ♂ only, then every legendary as shiny, then everything from Pokémon Shield. Choose whether each group starts on a new row or box. The classic setups are still there as templates.'],
      ['Move several Pokémon at once', 'Ctrl/⌘+click, Shift+click or use Select mode, then drag any selected Pokémon to move the whole group. Mark or remove them together from the selection bar.'],
      ['Appearance order', 'Every Pokémon and form in the generation it debuted: Meowth in Gen 1, Alolan Meowth in Gen 7, Galarian Meowth (followed by Perrserker) in Gen 8.'],
      ['Masterpiece Sinistcha', 'It was missing from the forms list and is now included.'],
      ['Fixes', 'Dropping a Pokémon onto the bin now works anywhere on it, not just its right edge.'],
    ],
  },
];

/**
 * Show the popup once per version to returning visitors. Brand-new visitors don't need to hear
 * what changed, so they're marked as up to date straight away.
 */
export function shouldShowWhatsNew(): boolean {
  try {
    if (localStorage.getItem(SEEN_KEY) === APP_VERSION) return false;
    const returning = !!localStorage.getItem(STATE_KEY);
    if (!returning) {
      localStorage.setItem(SEEN_KEY, APP_VERSION);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function markWhatsNewSeen() {
  try {
    localStorage.setItem(SEEN_KEY, APP_VERSION);
  } catch {}
}

export function WhatsNew({ onClose }: { onClose: () => void }) {
  const close = () => {
    markWhatsNewSeen();
    onClose();
  };
  return (
    <Modal title="✨ What's new" onClose={close} className="whats-new">
      {RELEASES.map((r) => (
        <section key={r.version} className="release">
          <div className="muted small">{r.version.split('.')[0]}</div>
          <h3 className="release-title">{r.title}</h3>
          <ul className="release-list">
            {r.items.map(([title, text]) => (
              <li key={title}>
                <strong>{title}</strong>
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
      <div className="modal-foot">
        <span className="muted small">Your boxes are exactly as you left them.</span>
        <button className="btn primary" onClick={close}>Got it</button>
      </div>
    </Modal>
  );
}
