import { StyleSheet } from 'react-native';
import type { OrderStatus, ReservationStatus, TableDisplayStatus } from '@restaurant-os/shared/constants';

/**
 * "Ember OS" palettes. `C` is one shared object whose values are swapped in place by `applyTheme`, so every
 * `C.x` read during render picks up the current mode. Module-level style sheets must use `themed()` (below)
 * so they are rebuilt after a switch instead of keeping the colours they were created with.
 */
const DARK = {
  bg: '#05060A',
  bg2: '#0A0C14',
  glass: 'rgba(16,19,30,0.72)',
  glassHi: 'rgba(28,33,50,0.78)',
  line: 'rgba(255,255,255,0.08)',
  lineHi: 'rgba(255,255,255,0.16)',
  /** Faint fill for inputs, chips and ghost buttons. */
  soft: 'rgba(255,255,255,0.035)',
  /** Chart gridlines, ring tracks, the HUD grid. */
  track: 'rgba(255,255,255,0.06)',
  /** Glass top-edge highlight. */
  edge: '#FFFFFF',
  /** Solid surfaces: sheets, toasts. */
  surface: '#0B0E17',
  /** Translucent bars: tab bar, sticky footers. */
  bar: 'rgba(12,15,25,0.88)',
  scrim: 'rgba(0,0,0,0.6)',
  shadow: 'rgba(0,0,0,0.55)',
  /** Text/icons placed on a bright accent fill. */
  onAccent: '#05060A',
  text: '#EEF1F8',
  dim: '#9AA3B8',
  mute: '#5D6680',
  cyan: '#29D8FF',
  violet: '#8B7BFF',
  mint: '#3DFFA2',
  amber: '#FFB020',
  magenta: '#FF4FD8',
  red: '#FF5470',
  grey: '#6B7488',
  /** Strength multiplier for neon glows. */
  glowK: 1,
};

/** Daylight: same layout and colour roles, deeper accents so they read on white. */
const LIGHT: typeof DARK = {
  bg: '#EEF1F7',
  bg2: '#FFFFFF',
  glass: 'rgba(255,255,255,0.78)',
  glassHi: 'rgba(255,255,255,0.95)',
  line: 'rgba(15,23,42,0.09)',
  lineHi: 'rgba(15,23,42,0.16)',
  soft: 'rgba(15,23,42,0.035)',
  track: 'rgba(15,23,42,0.07)',
  edge: '#FFFFFF',
  surface: '#FFFFFF',
  bar: 'rgba(255,255,255,0.9)',
  scrim: 'rgba(15,23,42,0.35)',
  shadow: 'rgba(15,23,42,0.14)',
  onAccent: '#FFFFFF',
  text: '#0E1322',
  dim: '#4D5670',
  mute: '#8790A6',
  cyan: '#0A9FD6',
  violet: '#6A55F0',
  mint: '#0BA866',
  amber: '#D98200',
  magenta: '#D42A9C',
  red: '#E23350',
  grey: '#7A8399',
  glowK: 0.55,
};

export type Mode = 'dark' | 'light';
export type ThemePref = Mode | 'system';

export const C: typeof DARK = { ...DARK };
let current: Mode = 'dark';
let version = 0;
export const themeMode = () => current;

export const F = {
  regular: 'SpaceGrotesk_400Regular',
  medium: 'SpaceGrotesk_500Medium',
  semi: 'SpaceGrotesk_600SemiBold',
  bold: 'SpaceGrotesk_700Bold',
  mono: 'JetBrainsMono_500Medium',
  monoBold: 'JetBrainsMono_700Bold',
} as const;

export const R = { sm: 10, md: 16, lg: 22, xl: 28, pill: 999 } as const;

type Pair = readonly [string, string];
export const GRAD: { primary: Pair; ember: Pair; mint: Pair; danger: Pair } = { primary: ['', ''], ember: ['', ''], mint: ['', ''], danger: ['', ''] };

export const TABLE_META: Record<TableDisplayStatus, { label: string; color: string; icon: string }> = {
  available: { label: 'Free', color: '', icon: 'check-circle' },
  reserved: { label: 'Reserved', color: '', icon: 'bookmark' },
  occupied: { label: 'Dining', color: '', icon: 'users' },
  bill_pending: { label: 'Bill due', color: '', icon: 'file-text' },
  cleaning: { label: 'Cleaning', color: '', icon: 'wind' },
  maintenance: { label: 'Offline', color: '', icon: 'slash' },
};

export const ORDER_META: Record<OrderStatus, { label: string; color: string }> = {
  new: { label: 'New', color: '' },
  accepted: { label: 'Accepted', color: '' },
  preparing: { label: 'Cooking', color: '' },
  ready: { label: 'Ready', color: '' },
  served: { label: 'Served', color: '' },
  completed: { label: 'Closed', color: '' },
  cancelled: { label: 'Void', color: '' },
};

/** Button label for moving an order INTO a status. */
export const NEXT_LABEL: Partial<Record<OrderStatus, string>> = { accepted: 'Accept', preparing: 'Start cooking', ready: 'Mark ready', served: 'Mark served' };

export const RES_META: Record<ReservationStatus, { label: string; color: string }> = {
  pending: { label: 'Pending', color: '' },
  confirmed: { label: 'Confirmed', color: '' },
  arrived: { label: 'Arrived', color: '' },
  seated: { label: 'Seated', color: '' },
  completed: { label: 'Done', color: '' },
  cancelled: { label: 'Cancelled', color: '' },
  no_show: { label: 'No-show', color: '' },
};

/** Listeners for colour tables that live outside this file (e.g. role colours). */
const derived: Array<() => void> = [];
export const onTheme = (fn: () => void) => {
  derived.push(fn);
  fn();
};

function derive() {
  GRAD.primary = [C.cyan, C.violet];
  GRAD.ember = [C.amber, C.magenta];
  GRAD.mint = [C.mint, C.cyan];
  GRAD.danger = [C.red, C.magenta];
  const t: Record<TableDisplayStatus, string> = { available: C.mint, reserved: C.violet, occupied: C.amber, bill_pending: C.magenta, cleaning: C.cyan, maintenance: C.grey };
  for (const k in t) TABLE_META[k as TableDisplayStatus].color = t[k as TableDisplayStatus];
  const o: Record<OrderStatus, string> = { new: C.cyan, accepted: C.violet, preparing: C.amber, ready: C.mint, served: C.dim, completed: C.mute, cancelled: C.red };
  for (const k in o) ORDER_META[k as OrderStatus].color = o[k as OrderStatus];
  const r: Record<ReservationStatus, string> = { pending: C.amber, confirmed: C.cyan, arrived: C.violet, seated: C.mint, completed: C.mute, cancelled: C.red, no_show: C.red };
  for (const k in r) RES_META[k as ReservationStatus].color = r[k as ReservationStatus];
  derived.forEach((fn) => fn());
}
derive();

/** Swap the palette in place. Call before rendering with the new mode. */
export function applyTheme(mode: Mode) {
  if (mode === current) return;
  current = mode;
  version++;
  Object.assign(C, mode === 'light' ? LIGHT : DARK);
  derive();
}

/** A style sheet that is rebuilt from `C` whenever the theme changes. Use exactly like `StyleSheet.create`. */
type Styles = Parameters<typeof StyleSheet.create>[0];
export function themed<S extends Styles>(build: () => S & Styles): Readonly<S> {
  let built = -1;
  let cache = {} as Readonly<S>;
  return new Proxy({} as Readonly<S>, {
    get(_, key) {
      if (built !== version) {
        cache = StyleSheet.create(build()) as Readonly<S>;
        built = version;
      }
      return cache[key as keyof S];
    },
  });
}

/** Hex + alpha → rgba string. */
export const alpha = (hex: string, a: number) => {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

export const glow = (color: string, strength = 0.45, blur = 24) => `0 0 ${blur}px ${alpha(color, Math.min(1, strength * C.glowK))}`;
