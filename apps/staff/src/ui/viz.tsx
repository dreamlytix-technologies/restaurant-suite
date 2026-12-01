import { useEffect, useRef, type ReactNode } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, Line, LinearGradient as SvgLinear, Path, Pattern, RadialGradient, Rect, Stop } from 'react-native-svg';
import { C, F, alpha } from '../theme';
import { T } from './core';

let seq = 0;
/** Unique SVG ids: on web every <svg> shares one document, so gradient ids must not collide. */
const useSvgId = (p: string) => useRef(`${p}${++seq}`).current;

/** Deep-space backdrop: two nebula glows + a faint HUD grid. */
export function Backdrop() {
  const id = useSvgId('bd');
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id={`${id}a`} cx="10%" cy="0%" r="70%">
            <Stop offset="0" stopColor={C.cyan} stopOpacity={0.16} />
            <Stop offset="1" stopColor={C.cyan} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`${id}b`} cx="100%" cy="85%" r="70%">
            <Stop offset="0" stopColor={C.violet} stopOpacity={0.16} />
            <Stop offset="1" stopColor={C.violet} stopOpacity={0} />
          </RadialGradient>
          <Pattern id={`${id}g`} width="28" height="28" patternUnits="userSpaceOnUse">
            <Path d="M28 0H0V28" fill="none" stroke={C.text} strokeOpacity={0.035} strokeWidth={1} />
          </Pattern>
        </Defs>
        <Rect width="100%" height="100%" fill={C.bg} />
        <Rect width="100%" height="100%" fill={`url(#${id}g)`} />
        <Rect width="100%" height="100%" fill={`url(#${id}a)`} />
        <Rect width="100%" height="100%" fill={`url(#${id}b)`} />
      </Svg>
    </View>
  );
}

/** Progress ring with gradient stroke and a centred readout. */
export function Ring({ value, size = 132, stroke = 10, from = C.cyan, to = C.violet, children }: { value: number; size?: number; stroke?: number; from?: string; to?: string; children?: ReactNode }) {
  const id = useSvgId('ring');
  const r = (size - stroke) / 2;
  const circ = 2 * Math.PI * r;
  const v = Math.min(Math.max(value, 0), 1);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Defs>
          <SvgLinear id={id} x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={from} />
            <Stop offset="1" stopColor={to} />
          </SvgLinear>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={r} stroke={C.track} strokeWidth={stroke} fill="none" />
        <Circle cx={size / 2} cy={size / 2} r={r - stroke - 4} stroke={C.track} strokeWidth={1} strokeDasharray="2 5" fill="none" />
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={`url(#${id})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circ * v} ${circ}`}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </Svg>
      {children}
    </View>
  );
}

/** Vertical bars with a highlighted bar and value labels. */
export function Bars({ data, labels, height = 140, color = C.cyan, highlight, format }: { data: number[]; labels: string[]; height?: number; color?: string; highlight?: number; format?: (n: number) => string }) {
  const max = Math.max(...data, 1);
  return (
    <View>
      <View style={{ height, flexDirection: 'row', alignItems: 'flex-end', gap: 6 }}>
        {data.map((d, i) => {
          const on = i === highlight;
          const h = Math.max(4, (d / max) * (height - 22));
          return (
            <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'flex-end', height }}>
              {on && format ? (
                <T v="hud" color={color} style={{ letterSpacing: 0, marginBottom: 4, fontSize: 9.5 }}>
                  {format(d)}
                </T>
              ) : null}
              <View
                style={{
                  width: '100%',
                  maxWidth: 30,
                  height: h,
                  borderRadius: 6,
                  backgroundColor: on ? color : alpha(color, 0.22),
                  borderWidth: 1,
                  borderColor: alpha(color, on ? 1 : 0.35),
                  boxShadow: on ? `0 0 18px ${alpha(color, 0.55)}` : undefined,
                }}
              />
            </View>
          );
        })}
      </View>
      <View style={{ flexDirection: 'row', gap: 6, marginTop: 8 }}>
        {labels.map((l, i) => (
          <T key={i} v="hud" color={i === highlight ? C.text : C.mute} style={{ flex: 1, textAlign: 'center', letterSpacing: 0, fontSize: 9.5 }}>
            {l}
          </T>
        ))}
      </View>
    </View>
  );
}

/** Smooth area sparkline. */
export function Spark({ data, width = 260, height = 70, color = C.cyan }: { data: number[]; width?: number; height?: number; color?: string }) {
  const id = useSvgId('spark');
  const max = Math.max(...data);
  const min = Math.min(...data);
  const pts = data.map((d, i) => [(i / (data.length - 1)) * width, height - 6 - ((d - min) / (max - min || 1)) * (height - 14)] as const);
  const line = pts.map(([x, y], i) => {
    if (i === 0) return `M${x},${y}`;
    const [px, py] = pts[i - 1]!;
    const cx = (px + x) / 2;
    return `C${cx},${py} ${cx},${y} ${x},${y}`;
  }).join(' ');
  const last = pts[pts.length - 1]!;
  return (
    <Svg width={width} height={height}>
      <Defs>
        <SvgLinear id={id} x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor={color} stopOpacity={0.35} />
          <Stop offset="1" stopColor={color} stopOpacity={0} />
        </SvgLinear>
      </Defs>
      {[0.33, 0.66].map((f) => (
        <Line key={f} x1={0} x2={width} y1={height * f} y2={height * f} stroke={C.track} strokeDasharray="3 5" />
      ))}
      <Path d={`${line} L${width},${height} L0,${height} Z`} fill={`url(#${id})`} />
      <Path d={line} stroke={color} strokeWidth={2.2} fill="none" />
      <Circle cx={last[0]} cy={last[1]} r={4.5} fill={C.bg} stroke={color} strokeWidth={2} />
    </Svg>
  );
}

/** Horizontal split bar (e.g. payment mix). */
export function SplitBar({ parts }: { parts: { label: string; value: number; color: string }[] }) {
  const total = parts.reduce((a, p) => a + p.value, 0) || 1;
  return (
    <View>
      <View style={{ flexDirection: 'row', height: 12, borderRadius: 6, overflow: 'hidden', gap: 3 }}>
        {parts.map((p) => (
          <View key={p.label} style={{ flex: p.value / total, backgroundColor: p.color, boxShadow: `0 0 12px ${alpha(p.color, 0.5)}` }} />
        ))}
      </View>
      <View style={{ flexDirection: 'row', gap: 16, marginTop: 12, flexWrap: 'wrap' }}>
        {parts.map((p) => (
          <View key={p.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 8, height: 8, borderRadius: 2, backgroundColor: p.color }} />
            <T v="small" color={C.dim}>
              {p.label}
            </T>
            <T v="small" style={{ fontFamily: F.mono }}>
              {Math.round((p.value / total) * 100)}%
            </T>
          </View>
        ))}
      </View>
    </View>
  );
}

/** Blinking "LIVE" beacon. */
export function LiveDot({ color = C.mint, label = 'LIVE' }: { color?: string; label?: string }) {
  const a = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(a, { toValue: 0.25, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: Platform.OS !== 'web' }),
        Animated.timing(a, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.quad), useNativeDriver: Platform.OS !== 'web' }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [a]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Animated.View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color, opacity: a, boxShadow: `0 0 10px ${color}` }} />
      <T v="hud" color={color}>
        {label}
      </T>
    </View>
  );
}
