import { View, useWindowDimensions } from 'react-native';
import { useNow, useStore } from '@/data/store';
import { C, F, R, alpha, glow } from '@/theme';
import { T } from '@/ui/core';
import { Screen } from '@/ui/Screen';
import { LiveDot } from '@/ui/viz';

/** Guest-facing token board — mirror it to a TV at the pass. */
export default function Tokens() {
  const { s } = useStore();
  useNow(5_000);
  const { width } = useWindowDimensions();
  const preparing = s.orders.filter((o) => ['new', 'accepted', 'preparing'].includes(o.status)).sort((a, b) => a.token - b.token);
  const ready = s.orders.filter((o) => o.status === 'ready').sort((a, b) => a.token - b.token);
  const wide = width >= 760;

  const Col = ({ title, list, color, big }: { title: string; list: typeof preparing; color: string; big?: boolean }) => (
    <View style={{ flex: 1, borderRadius: R.xl, borderWidth: 1, borderColor: alpha(color, 0.35), backgroundColor: alpha(color, 0.04), padding: 18, minHeight: 260 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
        <T v="h2" color={color}>
          {title}
        </T>
        <T v="mono" color={color}>
          {list.length}
        </T>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {list.map((o) => (
          <View
            key={o.id}
            style={{
              paddingHorizontal: big ? 22 : 16,
              paddingVertical: big ? 14 : 10,
              borderRadius: R.md,
              borderWidth: 1,
              borderColor: alpha(color, big ? 0.8 : 0.3),
              backgroundColor: big ? alpha(color, 0.14) : 'transparent',
              boxShadow: big ? glow(color, 0.5, 26) : undefined,
            }}
          >
            <T v="display" color={big ? color : C.text} style={{ fontFamily: F.monoBold, fontSize: big ? 44 : 28, lineHeight: big ? 50 : 34, letterSpacing: 0 }}>
              {o.token}
            </T>
          </View>
        ))}
        {!list.length ? (
          <T v="small" color={C.mute}>
            —
          </T>
        ) : null}
      </View>
    </View>
  );

  return (
    <Screen back kicker="Guest display" title="Tokens" right={<LiveDot />}>
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 16 }}>
        <Col title="Ready — please collect" list={ready} color={C.mint} big />
        <Col title="Preparing" list={preparing} color={C.amber} />
      </View>
      <T v="small" color={C.mute} style={{ marginTop: 16, textAlign: 'center' }}>
        Cast this screen to a TV at the pass. Tokens move here the moment the kitchen marks them ready.
      </T>
    </Screen>
  );
}
