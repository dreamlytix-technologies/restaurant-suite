import Feather from '@expo/vector-icons/Feather';
import * as Haptics from 'expo-haptics';
import { LinearGradient } from 'expo-linear-gradient';
import type { ComponentProps, ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, Text, View, type StyleProp, type TextStyle, type ViewStyle } from 'react-native';
import { C, F, GRAD, R, alpha, glow, themed } from '../theme';

export type IconName = ComponentProps<typeof Feather>['name'];
export const Icon = ({ name, size = 18, color = C.text }: { name: IconName; size?: number; color?: string }) => (
  <Feather name={name} size={size} color={color} />
);

export const tap = () => {
  if (Platform.OS !== 'web') Haptics.selectionAsync().catch(() => {});
};

// ------------------------------------------------------------------ text
type TV = 'display' | 'h1' | 'h2' | 'h3' | 'body' | 'small' | 'hud' | 'mono' | 'monoLg';
const tv: Record<TV, TextStyle> = {
  display: { fontFamily: F.bold, fontSize: 40, letterSpacing: -1.2, lineHeight: 44 },
  h1: { fontFamily: F.bold, fontSize: 28, letterSpacing: -0.6, lineHeight: 34 },
  h2: { fontFamily: F.semi, fontSize: 20, letterSpacing: -0.3, lineHeight: 26 },
  h3: { fontFamily: F.semi, fontSize: 16, lineHeight: 22 },
  body: { fontFamily: F.regular, fontSize: 15, lineHeight: 22 },
  small: { fontFamily: F.medium, fontSize: 12.5, lineHeight: 17 },
  hud: { fontFamily: F.mono, fontSize: 10.5, letterSpacing: 1.8, textTransform: 'uppercase' },
  mono: { fontFamily: F.mono, fontSize: 14 },
  monoLg: { fontFamily: F.monoBold, fontSize: 30, letterSpacing: -0.5 },
};
export function T({ v = 'body', color = C.text, style, children, numberOfLines }: { v?: TV; color?: string; style?: StyleProp<TextStyle>; children: ReactNode; numberOfLines?: number }) {
  return (
    <Text numberOfLines={numberOfLines} style={[tv[v], { color }, style]}>
      {children}
    </Text>
  );
}

/** "// SECTION" HUD label with a fading rule. */
export function Hud({ children, color = C.cyan, right }: { children: ReactNode; color?: string; right?: ReactNode }) {
  return (
    <View style={s.hudRow}>
      <T v="hud" color={color}>
        {'// '}
        {children}
      </T>
      <LinearGradient colors={[alpha(color, 0.4), 'transparent']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={s.hudRule} />
      {right}
    </View>
  );
}

// ------------------------------------------------------------------ glass
export function Glass({ children, style, accent, onPress, pad = 16 }: { children: ReactNode; style?: StyleProp<ViewStyle>; accent?: string; onPress?: () => void; pad?: number }) {
  const body = (
    <>
      <LinearGradient
        colors={[alpha(accent ?? C.edge, accent ? 0.7 : 0.18), 'transparent']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={s.glassEdge}
      />
      {accent ? <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: alpha(accent, 0.035), borderRadius: R.lg }]} /> : null}
      <View style={{ padding: pad }}>{children}</View>
    </>
  );
  const base = [s.glass, accent ? { borderColor: alpha(accent, 0.28), boxShadow: glow(accent, 0.14, 30) } : null, style];
  if (!onPress) return <View style={base}>{body}</View>;
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed, hovered }: { pressed: boolean; hovered?: boolean }) => [base, hovered && { borderColor: C.lineHi }, pressed && { transform: [{ scale: 0.985 }], opacity: 0.92 }]}
    >
      {body}
    </Pressable>
  );
}

// ------------------------------------------------------------------ buttons
type BtnKind = 'primary' | 'ember' | 'mint' | 'danger' | 'ghost';
export function Btn({
  label,
  onPress,
  kind = 'primary',
  icon,
  disabled,
  small,
  style,
  full,
}: {
  label: string;
  onPress: () => void;
  kind?: BtnKind;
  icon?: IconName;
  disabled?: boolean;
  small?: boolean;
  style?: StyleProp<ViewStyle>;
  full?: boolean;
}) {
  const ghost = kind === 'ghost';
  const colors = ghost ? (['transparent', 'transparent'] as const) : GRAD[kind];
  const fg = ghost ? C.text : C.onAccent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [
        { borderRadius: R.pill, opacity: disabled ? 0.38 : 1, alignSelf: full ? 'stretch' : 'flex-start' },
        !ghost && !disabled && { boxShadow: glow(colors[0], 0.45, 22) },
        pressed && { transform: [{ scale: 0.97 }] },
        style,
      ]}
    >
      <LinearGradient
        colors={colors}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={[s.btn, small && s.btnSm, ghost && { borderWidth: 1, borderColor: C.lineHi, backgroundColor: C.soft }]}
      >
        {icon ? <Icon name={icon} size={small ? 14 : 17} color={fg} /> : null}
        <T v={small ? 'small' : 'h3'} color={fg} style={{ fontFamily: F.semi }}>
          {label}
        </T>
      </LinearGradient>
    </Pressable>
  );
}

export function IconBtn({ icon, onPress, color = C.text, label, badge }: { icon: IconName; onPress: () => void; color?: string; label: string; badge?: number }) {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [s.iconBtn, pressed && { transform: [{ scale: 0.92 }] }]}
    >
      <Icon name={icon} size={18} color={color} />
      {badge ? (
        <View style={s.badge}>
          <T v="hud" color={C.onAccent} style={{ fontSize: 9, letterSpacing: 0 }}>
            {badge}
          </T>
        </View>
      ) : null}
    </Pressable>
  );
}

// ------------------------------------------------------------------ pills & chips
export function Pill({ label, color, pulse, solid }: { label: string; color: string; pulse?: boolean; solid?: boolean }) {
  return (
    <View style={[s.pill, { borderColor: alpha(color, 0.45), backgroundColor: alpha(color, solid ? 0.9 : 0.1) }]}>
      <View style={[s.dot, { backgroundColor: solid ? C.onAccent : color, boxShadow: solid ? undefined : glow(color, 0.9, pulse ? 10 : 6) }]} />
      <T v="hud" color={solid ? C.onAccent : color} style={{ letterSpacing: 1.2 }}>
        {label}
      </T>
    </View>
  );
}

export function Chip({ label, active, onPress, color = C.cyan, count }: { label: string; active?: boolean; onPress: () => void; color?: string; count?: number }) {
  return (
    <Pressable
      onPress={() => {
        tap();
        onPress();
      }}
      style={({ pressed }) => [
        s.chip,
        active && { borderColor: alpha(color, 0.7), backgroundColor: alpha(color, 0.14), boxShadow: glow(color, 0.25, 14) },
        pressed && { opacity: 0.8 },
      ]}
    >
      <T v="small" color={active ? color : C.dim}>
        {label}
      </T>
      {count !== undefined ? (
        <T v="hud" color={active ? color : C.mute} style={{ letterSpacing: 0 }}>
          {count}
        </T>
      ) : null}
    </Pressable>
  );
}

export function Segmented<K extends string>({ value, options, onChange }: { value: K; options: { key: K; label: string }[]; onChange: (k: K) => void }) {
  return (
    <View style={s.seg}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={o.key} onPress={() => (tap(), onChange(o.key))} style={[s.segItem, on && s.segOn]}>
            <T v="small" color={on ? C.text : C.dim}>
              {o.label}
            </T>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Stepper({ value, onChange, min = 0, max = 99 }: { value: number; onChange: (n: number) => void; min?: number; max?: number }) {
  return (
    <View style={s.stepper}>
      <Pressable accessibilityLabel="Decrease" disabled={value <= min} onPress={() => (tap(), onChange(value - 1))} style={[s.stepBtn, value <= min && { opacity: 0.3 }]}>
        <Icon name="minus" size={15} />
      </Pressable>
      <T v="mono" style={{ minWidth: 22, textAlign: 'center' }}>
        {value}
      </T>
      <Pressable accessibilityLabel="Increase" disabled={value >= max} onPress={() => (tap(), onChange(value + 1))} style={[s.stepBtn, s.stepPlus, value >= max && { opacity: 0.3 }]}>
        <Icon name="plus" size={15} color={C.onAccent} />
      </Pressable>
    </View>
  );
}

export function Avatar({ initials, color = C.violet, size = 40 }: { initials: string; color?: string; size?: number }) {
  return (
    <LinearGradient colors={[alpha(color, 0.9), alpha(C.cyan, 0.6)]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ width: size, height: size, borderRadius: size / 2, padding: 1.5 }}>
      <View style={{ flex: 1, borderRadius: size / 2, backgroundColor: C.bg2, alignItems: 'center', justifyContent: 'center' }}>
        <T v="small" style={{ fontFamily: F.semi, fontSize: size * 0.34 }}>
          {initials}
        </T>
      </View>
    </LinearGradient>
  );
}

export function Stat({ label, value, sub, color = C.cyan, icon }: { label: string; value: string; sub?: string; color?: string; icon: IconName }) {
  return (
    <Glass style={{ flex: 1, minWidth: 150 }} pad={14}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        <T v="hud" color={C.dim}>
          {label}
        </T>
        <View style={[s.statIcon, { backgroundColor: alpha(color, 0.12), borderColor: alpha(color, 0.3) }]}>
          <Icon name={icon} size={13} color={color} />
        </View>
      </View>
      <T v="monoLg" style={{ fontSize: 24 }}>
        {value}
      </T>
      {sub ? (
        <T v="small" color={color} style={{ marginTop: 4 }}>
          {sub}
        </T>
      ) : null}
    </Glass>
  );
}

export function Empty({ icon, title, body }: { icon: IconName; title: string; body?: string }) {
  return (
    <View style={{ alignItems: 'center', paddingVertical: 36, gap: 8 }}>
      <View style={[s.statIcon, { width: 52, height: 52, borderRadius: 26, borderColor: C.lineHi }]}>
        <Icon name={icon} size={22} color={C.dim} />
      </View>
      <T v="h3">{title}</T>
      {body ? (
        <T v="small" color={C.dim} style={{ textAlign: 'center', maxWidth: 260 }}>
          {body}
        </T>
      ) : null}
    </View>
  );
}

/** Indian veg / non-veg mark. */
export function VegMark({ veg }: { veg: boolean }) {
  const c = veg ? C.mint : C.red;
  return (
    <View style={{ width: 14, height: 14, borderRadius: 3, borderWidth: 1.5, borderColor: c, alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: c }} />
    </View>
  );
}

export const Row = ({ children, gap = 10, style, wrap }: { children: ReactNode; gap?: number; style?: StyleProp<ViewStyle>; wrap?: boolean }) => (
  <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, wrap && { flexWrap: 'wrap' }, style]}>{children}</View>
);

export const Divider = () => <View style={{ height: 1, backgroundColor: C.line, marginVertical: 12 }} />;

const s = themed(() => ({
  hudRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12, marginTop: 6 },
  hudRule: { flex: 1, height: 1 },
  glass: { backgroundColor: C.glass, borderRadius: R.lg, borderWidth: 1, borderColor: C.line, overflow: 'hidden', backdropFilter: 'blur(18px)' } as ViewStyle,
  glassEdge: { position: 'absolute', top: 0, left: 18, right: 18, height: 1 },
  btn: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 22, height: 50, borderRadius: R.pill },
  btnSm: { height: 36, paddingHorizontal: 14, gap: 6 },
  iconBtn: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: C.line, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -2, right: -2, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: C.magenta, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, borderWidth: 1, borderRadius: R.pill, paddingHorizontal: 9, height: 24, alignSelf: 'flex-start' },
  dot: { width: 6, height: 6, borderRadius: 3 },
  chip: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: C.line, backgroundColor: C.soft, borderRadius: R.pill, paddingHorizontal: 14, height: 36 },
  seg: { flexDirection: 'row', backgroundColor: C.soft, borderRadius: R.pill, borderWidth: 1, borderColor: C.line, padding: 4 },
  segItem: { flex: 1, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: R.pill },
  segOn: { backgroundColor: C.glassHi, borderWidth: 1, borderColor: C.lineHi },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  stepBtn: { width: 32, height: 32, borderRadius: 16, borderWidth: 1, borderColor: C.lineHi, alignItems: 'center', justifyContent: 'center' },
  stepPlus: { backgroundColor: C.cyan, borderColor: C.cyan, boxShadow: glow(C.cyan, 0.5, 12) },
  statIcon: { width: 26, height: 26, borderRadius: 8, borderWidth: 1, alignItems: 'center', justifyContent: 'center', borderColor: C.line },
}));

/** Neon on/off switch. */
export function Toggle({ on, onChange, color = C.mint, label, disabled }: { on: boolean; onChange: () => void; color?: string; label: string; disabled?: boolean }) {
  return (
    <Pressable
      accessibilityRole="switch"
      accessibilityLabel={label}
      accessibilityState={{ checked: on, disabled }}
      disabled={disabled}
      onPress={() => (tap(), onChange())}
      style={{
        width: 50,
        height: 28,
        borderRadius: 14,
        padding: 3,
        borderWidth: 1,
        borderColor: on ? color : C.lineHi,
        backgroundColor: on ? alpha(color, 0.25) : C.soft,
        justifyContent: 'center',
        opacity: disabled ? 0.4 : 1,
        boxShadow: on ? glow(color, 0.4, 12) : undefined,
      }}
    >
      <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: on ? color : C.dim, alignSelf: on ? 'flex-end' : 'flex-start' }} />
    </Pressable>
  );
}
