import { defineConfig } from 'rootline';

// A fictional family. Every name, place and source here is invented.
export default defineConfig({
  title: 'The Ashdown Roots',
  subtitle: 'A demo family for Rootline: every fact shows its evidence.',
  root: 'juniper-ashdown-1996',
  intro: {
    featured: 'clara-penrose-1934',
    message: 'Happy birthday, Grandma Clara',
    submessage: 'Ninety-two years, and roots that go all the way down.',
    returnAlong: ['obadiah-ashdown-1690', 'tobias-ashdown-1964'],
  },
  pinned: ['obadiah-ashdown-1690', 'ezra-vey-1881'],
  collapseDepth: 9,
  badges: {
    'first-settlers': { label: 'First Settlers of Ardane', short: 'FS', color: '#2f5d50' },
    'harbour-guild': { label: 'Harbour Guild', short: 'HG', color: '#3d5a80' },
    'war-service': { label: 'War service', short: 'WS', color: '#8a3b2e' },
  },
  theme: {
    eras: [
      { id: 'now', label: 'Our time', from: 1940 },
      { id: 'rail', label: 'The railway years', from: 1840, to: 1940 },
      { id: 'harbour', label: 'The harbour boom', from: 1760, to: 1840 },
      { id: 'settlement', label: 'The Settlement', from: 1660, to: 1760 },
      { id: 'old-country', label: 'The Old Country', from: 1500, to: 1660 },
      { id: 'long-ago', label: 'The long ago', from: 1000, to: 1500 },
      { id: 'legend', label: 'Legend', to: 1000, mist: true },
    ],
  },
  today: '2026-12-14',
});
