import { router, type Href } from 'expo-router';
import { View, useWindowDimensions } from 'react-native';
import type { Permission } from '@restaurant-os/shared/constants';
import { useAct, useStore } from '@/data/store';
import { ROLE_COLOR, ROLE_LABEL } from '@/roles';
import { C, alpha } from '@/theme';
import { Avatar, Btn, Glass, Hud, Icon, Pill, Row, T, type IconName } from '@/ui/core';
import { Screen } from '@/ui/Screen';
import { ThemePicker, ThemeToggle } from '@/ui/ThemeSwitch';

const TILES: { href: Href; label: string; sub: string; icon: IconName; color: string; perm: Permission }[] = [
  { href: '/bookings', label: 'Bookings', sub: 'Timeline & walk-ins', icon: 'calendar', get color() { return C.cyan; }, perm: 'reservations:read' },
  { href: '/tokens', label: 'Token board', sub: 'Guest-facing display', icon: 'monitor', get color() { return C.mint; }, perm: 'orders:read' },
  { href: '/reports', label: 'Reports', sub: 'Sales, covers, mix', icon: 'bar-chart-2', get color() { return C.violet; }, perm: 'reports:read' },
  { href: '/menu', label: 'Menu', sub: 'Availability & prices', icon: 'book-open', get color() { return C.amber; }, perm: 'menu:availability' },
  { href: '/staff', label: 'Team', sub: 'Roles & access', icon: 'shield', get color() { return C.magenta; }, perm: 'staff:read' },
];

export default function More() {
  const { me, can, actions, s } = useStore();
  const act = useAct();
  const { width } = useWindowDimensions();
  const cols = width >= 900 ? 3 : 2;
  if (!me) return null;
  const tiles = TILES.filter((t) => can(t.perm));

  return (
    <Screen kicker="Console" title="More" right={<ThemeToggle />}>
      <Glass accent={ROLE_COLOR[me.role]}>
        <Row gap={14}>
          <Avatar initials={me.initials} color={ROLE_COLOR[me.role]} size={58} />
          <View style={{ flex: 1, gap: 4 }}>
            <T v="h2">{me.name}</T>
            <Row gap={8}>
              <Pill label={ROLE_LABEL[me.role]} color={ROLE_COLOR[me.role]} />
              <T v="small" color={C.dim}>
                {me.shift}
              </T>
            </Row>
          </View>
        </Row>
      </Glass>

      <View style={{ marginTop: 20 }}>
        <Hud>Modules</Hud>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
          {tiles.map((t) => (
            <Glass key={t.label} style={{ width: `${100 / cols - 3}%`, flexGrow: 1 }} onPress={() => router.push(t.href)}>
              <View style={{ width: 42, height: 42, borderRadius: 14, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(t.color, 0.12), borderWidth: 1, borderColor: alpha(t.color, 0.35), marginBottom: 14 }}>
                <Icon name={t.icon} color={t.color} size={19} />
              </View>
              <T v="h3">{t.label}</T>
              <T v="small" color={C.dim}>
                {t.sub}
              </T>
            </Glass>
          ))}
        </View>
      </View>

      <View style={{ marginTop: 20 }}>
        <Hud color={C.amber}>Appearance</Hud>
        <Glass>
          <Row style={{ justifyContent: 'space-between' }} wrap>
            <View style={{ flex: 1, minWidth: 160, gap: 2 }}>
              <T v="h3">Theme</T>
              <T v="small" color={C.dim}>
                Dark for service, light for daylight. System follows the phone.
              </T>
            </View>
            <View style={{ width: 250 }}>
              <ThemePicker />
            </View>
          </Row>
        </Glass>
      </View>

      <View style={{ marginTop: 20 }}>
        <Hud color={C.violet}>System</Hud>
        <Glass pad={6}>
          {[
            ['database', 'Data source', 'Demo data (offline)', C.amber],
            ['radio', 'Realtime', 'Simulated locally', C.mint],
            ['lock', 'Your access', `${can('staff:manage') ? 'Full' : 'Role-limited'} · ${s.staff.filter((x) => x.active).length} on shift`, C.cyan],
          ].map(([icon, k, v, c], i) => (
            <Row key={k} style={{ padding: 12, borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
              <Icon name={icon as IconName} size={16} color={c} />
              <T style={{ flex: 1 }}>{k}</T>
              <T v="small" color={C.dim}>
                {v}
              </T>
            </Row>
          ))}
        </Glass>
      </View>

      <Row gap={10} style={{ marginTop: 22 }} wrap>
        <Btn kind="ghost" icon="refresh-cw" label="Reset demo" onPress={() => (actions.reset(), act({ ok: true }, 'Demo data reset'))} />
        <Btn kind="danger" icon="log-out" label="Sign out" onPress={() => actions.logout()} />
      </Row>
    </Screen>
  );
}
