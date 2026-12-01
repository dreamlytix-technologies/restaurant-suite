import { LinearGradient } from 'expo-linear-gradient';
import { Tabs, type BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { Role } from '@restaurant-os/shared/constants';
import { useStore } from '@/data/store';
import { C, F, GRAD, R, alpha, glow, themed } from '@/theme';
import { Icon, T, tap, type IconName } from '@/ui/core';

const TABS: Record<string, { label: string; icon: IconName }> = {
  index: { label: 'Pulse', icon: 'activity' },
  floor: { label: 'Floor', icon: 'grid' },
  orders: { label: 'Orders', icon: 'layers' },
  kitchen: { label: 'Kitchen', icon: 'thermometer' },
  bookings: { label: 'Bookings', icon: 'calendar' },
  more: { label: 'More', icon: 'command' },
};

const TABS_FOR_ROLE: Record<Role, string[]> = {
  admin: ['index', 'floor', 'orders', 'kitchen', 'more'],
  manager: ['index', 'floor', 'orders', 'kitchen', 'more'],
  reception: ['index', 'floor', 'bookings', 'orders', 'more'],
  waiter: ['index', 'floor', 'orders', 'bookings', 'more'],
  kitchen: ['kitchen', 'orders', 'more'],
};

function Bar({ state, navigateToTab }: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const { me, s } = useStore();
  const allowed = TABS_FOR_ROLE[me?.role ?? 'waiter'];
  const kitchenNew = s.orders.filter((o) => o.status === 'new').length;
  const readyCount = s.orders.filter((o) => o.status === 'ready').length;
  return (
    <View pointerEvents="box-none" style={[st.wrap, { bottom: Math.max(insets.bottom, 12) }]}>
      <View style={st.bar}>
        {state.routes
          .filter((r) => allowed.includes(r.name))
          .sort((a, b) => allowed.indexOf(a.name) - allowed.indexOf(b.name))
          .map((r) => {
            const meta = TABS[r.name]!;
            const focused = state.routes[state.index]?.key === r.key;
            const badge = r.name === 'kitchen' ? kitchenNew : r.name === 'orders' ? readyCount : 0;
            return (
              <Pressable
                key={r.key}
                accessibilityRole="tab"
                accessibilityState={{ selected: focused }}
                accessibilityLabel={meta.label}
                onPress={() => {
                  tap();
                  if (!focused) navigateToTab(r.key);
                }}
                style={st.item}
              >
                <View style={st.iconWrap}>
                  {focused ? (
                    <LinearGradient colors={GRAD.primary} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[StyleSheet.absoluteFill, { borderRadius: 16, boxShadow: glow(C.cyan, 0.6, 18) }]} />
                  ) : null}
                  <Icon name={meta.icon} size={19} color={focused ? C.onAccent : C.dim} />
                  {badge ? (
                    <View style={[st.badge, { backgroundColor: r.name === 'orders' ? C.mint : C.magenta }]}>
                      <T v="hud" color={C.onAccent} style={{ fontSize: 9, letterSpacing: 0, fontFamily: F.monoBold }}>
                        {badge}
                      </T>
                    </View>
                  ) : null}
                </View>
                <T v="hud" color={focused ? C.text : C.mute} style={{ fontSize: 9, letterSpacing: 1.2, marginTop: 4 }}>
                  {meta.label}
                </T>
              </Pressable>
            );
          })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  useStore(); // re-render on theme change so the scene background follows
  return (
    <Tabs tabBar={(p) => <Bar {...p} />} screenOptions={{ headerShown: false, sceneStyle: { backgroundColor: C.bg } }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="floor" />
      <Tabs.Screen name="orders" />
      <Tabs.Screen name="kitchen" />
      <Tabs.Screen name="bookings" />
      <Tabs.Screen name="more" />
    </Tabs>
  );
}

const st = themed(() => ({
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', paddingHorizontal: 14 },
  bar: {
    flexDirection: 'row',
    width: '100%',
    maxWidth: 520,
    backgroundColor: C.bar,
    borderRadius: R.xl,
    borderWidth: 1,
    borderColor: C.lineHi,
    paddingVertical: 8,
    paddingHorizontal: 6,
    boxShadow: `0 18px 40px ${C.shadow}, 0 0 0 1px ${alpha(C.cyan, 0.05)}`,
    backdropFilter: 'blur(20px)',
  } as object,
  item: { flex: 1, alignItems: 'center', paddingVertical: 2 },
  iconWrap: { width: 48, height: 34, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: -3, right: 2, minWidth: 17, height: 17, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3, borderWidth: 2, borderColor: C.surface },
}));
