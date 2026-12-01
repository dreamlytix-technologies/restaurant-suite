import { router, useLocalSearchParams } from 'expo-router';
import { View } from 'react-native';
import { ORDER_STATUS_PERMISSION, ORDER_TRANSITIONS, type OrderStatus } from '@restaurant-os/shared/constants';
import { formatMoney } from '@restaurant-os/shared/money';
import { minsSince, orderTotal, useAct, useNow, useStore } from '@/data/store';
import { clockOf } from '@/format';
import { C, F, NEXT_LABEL, ORDER_META, alpha, glow } from '@/theme';
import { Btn, Empty, Glass, Hud, Icon, Pill, Row, T, VegMark } from '@/ui/core';
import { Screen } from '@/ui/Screen';

const FLOW: OrderStatus[] = ['new', 'accepted', 'preparing', 'ready', 'served'];

export default function OrderDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { s, actions, can } = useStore();
  const act = useAct();
  const now = useNow(10_000);
  const o = s.orders.find((x) => x.id === id);
  if (!o) {
    return (
      <Screen back title="Order">
        <Empty icon="alert-circle" title="Order not found" />
      </Screen>
    );
  }
  const t = s.tables.find((x) => x.id === o.tableId);
  const waiter = s.staff.find((x) => x.id === o.waiterId);
  const meta = ORDER_META[o.status];
  const next = ORDER_TRANSITIONS[o.status].find((x) => x !== 'cancelled');
  const canNext = next && can(ORDER_STATUS_PERMISSION[next]) && NEXT_LABEL[next];
  const canCancel = ORDER_TRANSITIONS[o.status].includes('cancelled') && can('orders:cancel');
  const step = FLOW.indexOf(o.status);

  const footer =
    canNext || canCancel ? (
      <Row gap={10}>
        {canCancel ? <Btn kind="ghost" icon="x" label="Void" onPress={() => act(actions.advanceOrder(o.id, 'cancelled'), `#${o.token} voided`)} /> : null}
        {canNext && next ? (
          <Btn
            kind={next === 'ready' || next === 'served' ? 'mint' : 'primary'}
            icon="arrow-right"
            label={NEXT_LABEL[next]!}
            onPress={() => act(actions.advanceOrder(o.id, next), `#${o.token} → ${ORDER_META[next].label}`)}
            style={{ flex: 1 }}
            full
          />
        ) : null}
      </Row>
    ) : null;

  return (
    <Screen back kicker={`Table ${t?.number} · ${waiter?.name ?? ''}`} title="Order" right={<Pill label={meta.label} color={meta.color} pulse />} footer={footer}>
      <Glass accent={meta.color}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View>
            <T v="hud" color={C.dim}>
              Token
            </T>
            <T v="display" color={meta.color} style={{ fontFamily: F.monoBold, fontSize: 56, lineHeight: 60, textShadowColor: alpha(meta.color, 0.7), textShadowRadius: 22 }}>
              #{o.token}
            </T>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <T v="hud" color={C.dim}>
              Elapsed
            </T>
            <T v="monoLg" style={{ fontSize: 26 }}>
              {minsSince(o.createdAt, now)}m
            </T>
          </View>
        </Row>

        {o.status !== 'cancelled' ? (
          <View style={{ marginTop: 22 }}>
            <Row gap={0}>
              {FLOW.map((f, i) => {
                const done = i <= step;
                const c = done ? ORDER_META[f].color : C.lineHi;
                return (
                  <Row key={f} gap={0} style={{ flex: i === FLOW.length - 1 ? 0 : 1 }}>
                    <View style={{ width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: c, backgroundColor: i === step ? c : 'transparent', boxShadow: done ? glow(c, 0.8, 10) : undefined }} />
                    {i < FLOW.length - 1 ? <View style={{ flex: 1, height: 2, backgroundColor: i < step ? ORDER_META[FLOW[i + 1]!].color : C.line }} /> : null}
                  </Row>
                );
              })}
            </Row>
            <Row gap={0} style={{ marginTop: 8 }}>
              {FLOW.map((f, i) => (
                <View key={f} style={{ flex: 1, alignItems: i === 0 ? 'flex-start' : i === FLOW.length - 1 ? 'flex-end' : 'center' }}>
                  <T v="hud" color={i <= step ? C.text : C.mute} style={{ fontSize: 9, letterSpacing: 0.8 }}>
                    {ORDER_META[f].label}
                  </T>
                  <T v="hud" color={C.mute} style={{ fontSize: 9, letterSpacing: 0 }}>
                    {o.statusAt[f] ? clockOf(o.statusAt[f]!) : '—'}
                  </T>
                </View>
              ))}
            </Row>
          </View>
        ) : null}
      </Glass>

      {o.note ? (
        <Glass accent={C.amber} pad={12} style={{ marginTop: 12 }}>
          <Row>
            <Icon name="alert-triangle" color={C.amber} size={16} />
            <T v="small" color={C.amber} style={{ flex: 1 }}>
              {o.note}
            </T>
          </Row>
        </Glass>
      ) : null}

      <View style={{ marginTop: 20 }}>
        <Hud color={C.amber} right={<T v="mono" color={C.amber}>{formatMoney(orderTotal(o.lines))}</T>}>
          Items
        </Hud>
        <Glass pad={6}>
          {o.lines.map((l, i) => (
            <Row key={l.itemId + i} style={{ padding: 12, borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
              <T v="mono" color={C.cyan} style={{ width: 30 }}>
                {l.quantity}×
              </T>
              <VegMark veg={l.isVeg} />
              <T v="h3" style={{ flex: 1 }} numberOfLines={1}>
                {l.name}
              </T>
              <T v="mono" color={C.dim}>
                {formatMoney(l.unitPrice * l.quantity)}
              </T>
            </Row>
          ))}
        </Glass>
      </View>

      {t ? (
        <View style={{ marginTop: 16 }}>
          <Btn kind="ghost" small icon="grid" label={`Open table ${t.number}`} onPress={() => router.push(`/table/${t.id}`)} />
        </View>
      ) : null}
    </Screen>
  );
}
