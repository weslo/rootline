/**
 * Plain #name routing only (Claude artifacts pass nothing else through):
 * "#obadiah-ashdown-1690" selects a person, "#intro" replays the intro.
 * No "#/path", no pushState, no query strings.
 */
import { useEffect, useState } from 'react';

const VALID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function readHash(): string {
  const h = decodeURIComponent(window.location.hash.replace(/^#/, ''));
  return VALID.test(h) ? h : '';
}

export function setHash(name: string) {
  const next = name && VALID.test(name) ? `#${name}` : '';
  if (window.location.hash === next) return;
  if (next) window.location.hash = next;
  else if (window.location.hash) window.location.hash = '';
}

export function useHash(): string {
  const [hash, setState] = useState(readHash);
  useEffect(() => {
    const on = () => setState(readHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return hash;
}
