/** One small icon family: 24px grid, 1.75 stroke, round joins. */
import type { ReactNode } from 'react';

function Icon({ children, size = 20, title }: { children: ReactNode; size?: number; title?: string }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden={title ? undefined : true} role={title ? 'img' : undefined}>
      {title && <title>{title}</title>}
      {children}
    </svg>
  );
}

export const CloseIcon = (p: { size?: number }) => (
  <Icon {...p}><path d="M6 6l12 12M18 6L6 18" /></Icon>
);
export const SearchIcon = (p: { size?: number }) => (
  <Icon {...p}><circle cx="10.5" cy="10.5" r="6" /><path d="M15 15l5 5" /></Icon>
);
export const BookIcon = (p: { size?: number }) => (
  <Icon {...p}><path d="M4 5.5C6.5 4 9.5 4 12 5.5 14.5 4 17.5 4 20 5.5V19c-2.5-1.5-5.5-1.5-8 0-2.5-1.5-5.5-1.5-8 0z" /><path d="M12 5.5V19" /></Icon>
);
/** a link that opens in a new tab */
export const ExternalIcon = (p: { size?: number }) => (
  <Icon {...p}><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></Icon>
);
export const PageIcon = (p: { size?: number }) => (
  <Icon {...p}><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v4h4M10 12h5M10 16h5" /></Icon>
);
export const ZoomIcon = (p: { size?: number }) => (
  <Icon {...p}><circle cx="10.5" cy="10.5" r="6" /><path d="M15 15l5 5M8 10.5h5M10.5 8v5" /></Icon>
);
/** the view's options: two sliders */
export const SlidersIcon = (p: { size?: number }) => (
  <Icon {...p}><path d="M4 8h9M17 8h3M4 16h3M11 16h9" /><circle cx="15" cy="8" r="2" /><circle cx="9" cy="16" r="2" /></Icon>
);
export const PlusIcon = (p: { size?: number }) => (
  <Icon {...p}><path d="M12 5v14M5 12h14" /></Icon>
);
export const MinusIcon = (p: { size?: number }) => (
  <Icon {...p}><path d="M5 12h14" /></Icon>
);
/** the whole tree: four corners drawn in toward the middle */
export const WholeIcon = (p: { size?: number }) => (
  <Icon {...p}><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /><rect x="9" y="9" width="6" height="6" rx="1" /></Icon>
);
export const ChevronIcon = (p: { size?: number }) => (
  <Icon {...p}><path d="M7 10l5 5 5-5" /></Icon>
);
export const DisagreeIcon = (p: { size?: number; title?: string }) => (
  <Icon {...p}><path d="M12 3l9 9-9 9-9-9z" /><path d="M12 8v5M12 16.2v.1" /></Icon>
);

/** The site mark: an oak sprig engraved in line, leaves and one acorn. */
export function OakMark({ size = 30 }: { size?: number }) {
  return (
    <svg className="oak-mark" width={size} height={size} viewBox="0 0 48 48" fill="none" stroke="currentColor" strokeWidth={1.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M24 46C24 34 22 24 16 14" />
      <path d="M19 20c-5-1-9 1-11 5 3 1 6 1 8 0-1 3 0 6 2 8 2-3 3-7 1-13z" />
      <path d="M17 25.5c-2 .5-4 .6-6 .4M18 28c-.6 1.5-1.4 2.7-2.4 3.6" />
      <path d="M22 16c1-5 5-8 10-8 0 3-1 5-3 6 3 0 5 2 6 4-3 1-7 1-10-1 0 0-1-1-3-1z" />
      <path d="M25 15.5c2-1 4.5-1.7 7-1.6M26 17c2 .4 4 .4 6.5-.3" />
      <path d="M24 34c3-1 6-1 8 1" />
      <path d="M31 34.5c2.5 0 4.5 2 4.5 4.8 0 2.8-1.8 5-4.2 5s-4.3-2.2-4.3-5c0-2.8 1.6-4.8 4-4.8z" />
      <path d="M27.4 38.2c2.4-1.2 5.4-1.3 8.1-.2" />
      <path d="M28.6 36.7l.9 1.2M31 36l.4 1.5M33.4 36.4l-.2 1.4" strokeWidth={0.9} />
    </svg>
  );
}
