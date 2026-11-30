import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import { MOTION } from './tokens';

interface Item {
  key: string;
  /** The content an item had when it started to leave; the current item shows the live children. */
  node: ReactNode;
  leaving: boolean;
}

/**
 * Step 12 M8: two contents in one place. When `swapKey` changes, the old content fades out while the new one fades
 * in on top of it (one grid cell, so nothing moves); within one key the content simply updates.
 */
export function CrossFade({ swapKey, children, className }: { swapKey: string; children?: ReactNode; className?: string }) {
  const [items, setItems] = useState<Item[]>(() => [{ key: swapKey, node: null, leaving: false }]);
  const lastChildren = useRef<ReactNode>(children);
  const current = items.at(-1);
  if (current !== undefined && current.key !== swapKey) {
    const leaving = items
      .filter((item) => item.key !== swapKey)
      .map((item) => (item.leaving ? item : { ...item, node: lastChildren.current, leaving: true }));
    setItems([...leaving, { key: swapKey, node: null, leaving: false }]);
  }
  lastChildren.current = children;

  const anyLeaving = items.some((item) => item.leaving);
  useEffect(() => {
    if (!anyLeaving) return;
    const timer = setTimeout(() => setItems((now) => now.filter((item) => !item.leaving)), MOTION.exit);
    return () => clearTimeout(timer);
  }, [anyLeaving, items]);

  return (
    <span className={className === undefined || className === '' ? 'cross-fade' : `cross-fade ${className}`}>
      {items.map((item) => (
        <span key={item.key} className="cross-fade-item" data-leaving={item.leaving ? '' : undefined} aria-hidden={item.leaving ? true : undefined}>
          {item.leaving ? item.node : children}
        </span>
      ))}
    </span>
  );
}
