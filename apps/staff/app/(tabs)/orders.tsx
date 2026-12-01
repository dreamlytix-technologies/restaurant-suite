import { router } from 'expo-router';
import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { ORDER_STATUS_PERMISSION, ORDER_TRANSITIONS } from '@restaurant-os/shared/constants';
import { formatMoney } from '@restaurant-os/shared/money';
import { minsSince, orderTotal, useAct, useNow, useStore } from '@/data/store';
import type { Order } from '@/data/types';
import { C, F, NEXT_LABEL, ORDER_META, alpha } from '@/theme';
import { Btn, Empty, Glass, Pill, Row, Segmented, T } from '@/ui/core';
import { Screen } from '@/ui/Screen';

type Tab = 'live' | 'ready' | 'closed';

export default function Orders() {
  const { s, actions, can } = useStore();
  const act = useAct();
  const now = useNow(15_000);
  const { width } = useWindowDimensions();
  const [tab, setTab] = useState<Tab>('live');
  const groups: Record<Tab, Order[]> = {
    live: s.orders.filter((o) => ['new', 'accepted', 'preparing', 'ready', 'served'].includes(o.status)),
    ready: s.orders.filter((o) => o.status === 'ready'),
    closed: s.orders.filter((o) => ['completed', 'cancelled'].includes(o.status)),
  };
  const list = [...groups[tab]].sort((a, b) => (a.status === 'ready' ? -1 : 0) - (b.status === 'ready' ? -1 : 0) || b.createdAt - a.createdAt);
  const cols = width >= 1000 ? 3 : width >= 680 ? 2 : 1;

  return (
    <Screen
      kicker={`${groups.live.length} open tickets`}
      title="Orders"
      right={can('orders:create') ? <Btn small icon="plus" label="New" onPress={() => router.push('/order/new')} /> : undefined}
    >
      <Segmented<Tab>
        value={tab}
        onChange={setTab}
        options={[
          { key: 'live', label: `Open · ${groups.live.length}` },
          { key: 'ready', label: `Ready · ${groups.ready.length}` },
          { key: 'closed', label: `Closed · ${groups.closed.length}` },
        ]}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 16 }}>
        {list.map((o) => {
          const t = s.tables.find((x) => x.id === o.tableId);
          const meta = ORDER_META[o.status];
          const next = ORDER_TRANSITIONS[o.status].find((x) => x !== 'cancelled');
          const quick = next && NEXT_LABEL[next] && can(ORDER_STATUS_PERMISSION[next]) ? next : undefined;
          const mins = minsSince(o.createdAt, now);
          return (
            <Glass
              key={o.id}
              accent={o.status === 'ready' ? C.mint : undefined}
              style={{ width: cols === 1 ? '100%' : `${100 / cols - 2}%`, flexGrow: 1 }}
              pad={14}
              onPress={() => router.push(`/order/${o.id}`)}
            >
              <Row style={{ justifyContent: 'space-between' }}>
                <Row gap={12}>
                  <View style={{ width: 64, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(meta.color, 0.1), borderWidth: 1, borderColor: alpha(meta.color, 0.4) }}>
                    <T v="mono" color={meta.color} style={{ fontFamily: F.monoBold, fontSize: 17 }}>
                      {o.token}
                    </T>
                  </View>
                  <View>
                    <T v="h3">Table {t?.number}</T>
                    <T v="hud" color={mins >= 20 && o.status !== 'served' && o.status !== 'completed' ? C.red : C.mute} style={{ letterSpacing: 0.6 }}>
                      {mins}m ago · {o.lines.reduce((a, l) => a + l.quantity, 0)} items
                    </T>
                  </View>
                </Row>
                <Pill label={meta.label} color={meta.color} />
              </Row>
              <T v="small" color={C.dim} numberOfLines={2} style={{ marginTop: 12 }}>
                {o.lines.map((l) => `${l.quantity}× ${l.name}`).join('  ·  ')}
              </T>
              <Row style={{ justifyContent: 'space-between', marginTop: 12 }}>
                <T v="mono">{formatMoney(orderTotal(o.lines))}</T>
                {quick ? (
                  <Btn small kind={quick === 'served' || quick === 'ready' ? 'mint' : 'primary'} label={NEXT_LABEL[quick]!} onPress={() => act(actions.advanceOrder(o.id, quick), `#${o.token} → ${ORDER_META[quick].label}`)} />
                ) : null}
              </Row>
            </Glass>
          );
        })}
      </View>
      {!list.length ? <Empty icon="inbox" title={tab === 'ready' ? 'Nothing waiting at the pass' : 'No orders here'} body={tab === 'closed' ? 'Paid and voided tickets appear here.' : undefined} /> : null}
    </Screen>
  );
}
