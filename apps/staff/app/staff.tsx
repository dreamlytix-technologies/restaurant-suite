import { View } from 'react-native';
import { MANAGEABLE_ROLES, PERMISSIONS, ROLES, ROLE_PERMISSIONS } from '@restaurant-os/shared/constants';
import { useAct, useStore } from '@/data/store';
import { ROLE_COLOR, ROLE_LABEL } from '@/roles';
import { C, alpha } from '@/theme';
import { Avatar, Empty, Glass, Hud, Pill, Row, T, Toggle } from '@/ui/core';
import { Screen } from '@/ui/Screen';

export default function Team() {
  const { s, me, can, actions } = useStore();
  const act = useAct();
  if (!can('staff:read') || !me) {
    return (
      <Screen back title="Team">
        <Empty icon="lock" title="Team management is for managers and admins" />
      </Screen>
    );
  }
  const manageable = MANAGEABLE_ROLES[me.role];

  return (
    <Screen back kicker={`${s.staff.filter((x) => x.active).length} of ${s.staff.length} active`} title="Team">
      <Hud>Staff</Hud>
      <Glass pad={6}>
        {s.staff.map((x, i) => {
          const editable = can('staff:manage') && manageable.includes(x.role) && x.id !== me.id;
          return (
            <Row key={x.id} gap={12} style={{ padding: 12, borderTopWidth: i ? 1 : 0, borderColor: C.line, opacity: x.active ? 1 : 0.55 }}>
              <Avatar initials={x.initials} color={ROLE_COLOR[x.role]} />
              <View style={{ flex: 1 }}>
                <T v="h3">
                  {x.name}
                  {x.id === me.id ? <T v="small" color={C.cyan}>  · you</T> : null}
                </T>
                <T v="small" color={C.dim}>
                  {x.shift}
                </T>
              </View>
              <Pill label={ROLE_LABEL[x.role]} color={ROLE_COLOR[x.role]} />
              <Toggle on={x.active} disabled={!editable} label={`${x.name} active`} onChange={() => act(actions.toggleStaff(x.id), `${x.name} ${x.active ? 'deactivated' : 'activated'}`, x.active ? 'Signed out on all devices' : undefined)} />
            </Row>
          );
        })}
      </Glass>
      <T v="small" color={C.mute} style={{ marginTop: 8 }}>
        {me.role === 'admin' ? 'Admins manage every role.' : 'Managers manage reception, waiters and kitchen.'} Deactivating someone ends their sessions immediately.
      </T>

      <View style={{ marginTop: 22 }}>
        <Hud color={C.violet}>Access by role</Hud>
        <Row gap={10} wrap>
          {ROLES.map((r) => {
            const n = ROLE_PERMISSIONS[r].length;
            return (
              <Glass key={r} style={{ flexGrow: 1, minWidth: 150 }} pad={14} accent={ROLE_COLOR[r]}>
                <T v="hud" color={ROLE_COLOR[r]}>
                  {ROLE_LABEL[r]}
                </T>
                <T v="monoLg" style={{ fontSize: 24, marginTop: 6 }}>
                  {n}
                  <T v="mono" color={C.mute}>
                    /{PERMISSIONS.length}
                  </T>
                </T>
                <View style={{ height: 4, borderRadius: 2, backgroundColor: alpha(ROLE_COLOR[r], 0.15), marginTop: 10 }}>
                  <View style={{ width: `${(n / PERMISSIONS.length) * 100}%`, height: 4, borderRadius: 2, backgroundColor: ROLE_COLOR[r] }} />
                </View>
              </Glass>
            );
          })}
        </Row>
      </View>
    </Screen>
  );
}
