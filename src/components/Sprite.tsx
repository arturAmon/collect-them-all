import { useState } from 'react';
import { BY_KEY, spriteUrl } from '../data/dex';

export function Sprite({ monKey, shiny, size = 64, className }: { monKey: string; shiny?: boolean; size?: number; className?: string }) {
  const [failed, setFailed] = useState(false);
  const entry = BY_KEY.get(monKey);
  if (failed) {
    return (
      <span className={`sprite-fallback ${className ?? ''}`} style={{ width: size, height: size }} title={entry?.name}>
        {entry ? `#${entry.id}` : '?'}
      </span>
    );
  }
  return (
    <img
      className={`sprite ${className ?? ''}`}
      src={spriteUrl(monKey, shiny)}
      alt={entry?.name ?? monKey}
      width={size}
      height={size}
      loading="lazy"
      draggable={false}
      onError={() => setFailed(true)}
    />
  );
}
