import { useEffect, useState } from 'react';
import { getCover } from './db.ts';

// A cover id always means the same image, so a URL made once stays valid for the whole session.
const urls = new Map<string, string>();

export const useCover = (coverId: string | null): string | null => {
  const [, setLoaded] = useState<string | null>(null);

  useEffect(() => {
    if (!coverId || urls.has(coverId)) return;
    let active = true;
    getCover(coverId)
      .then((blob) => {
        if (!blob) return;
        if (!urls.has(coverId)) urls.set(coverId, URL.createObjectURL(blob));
        if (active) setLoaded(coverId);
      })
      .catch((e) => console.error('Failed to load cover', e));
    return () => {
      active = false;
    };
  }, [coverId]);

  return coverId ? (urls.get(coverId) ?? null) : null;
};
