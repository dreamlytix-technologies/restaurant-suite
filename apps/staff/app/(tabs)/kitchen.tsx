import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import type { OrderStatus } from '@restaurant-os/shared/constants';
import { minsSince, useAct, useNow, useStore } from '@/data/store';
import type { Order } from '@/data/types';
import { C, F, ORDER_META, R, alpha, glow } from '@/theme';
import { Btn, Empty, Icon, IconBtn, Row, Segmented, T } from '@/ui/core';
import { Screen } from '@/ui/Screen';
import { LiveDot } from '@/ui/viz';

type Lane = 'incoming' | 'cooking' | 'pass';
const LANES: { key: Lane; label: string; statuses: OrderStatus[]; color: string }[] = [
  { key: 'incoming', label: 'Incoming', statuses: ['new', 'accepted'], get color() { return C.cyan; } },
  { key: 'cooking', label: 'On the fire', statuses: ['preparing'], get color() { return C.amber; } },
  { key: 'pass', label: 'At the pass', statuses: ['ready'], get color() { return C.mint; } },
];
const BUMP: Partial<Record<OrderStatus, { to: OrderStatus; label: string }>> = {
  new: { to: 'accepted', label: 'Accept' },
  accepted: { to: 'preparing', label: 'Fire' },
  preparing: { to: 'ready', label: 'Ready' },
};

/** Ticket age colour: calm → warm → late. */
const ageColor = (m: number) => (m >= 20 ? C.red : m >= 12 ? C.amber : C.mint);

function Ticket({ o, now }: { o: Order; now: number }) {
  const { s, actions, can } = useStore();
  const act = useAct();
  const t = s.tables.find((x) => x.id === o.tableId);
  const mins = minsSince(o.statusAt.new ?? o.createdAt, now);
  const ac = ageColor(mins);
  const bump = BUMP[o.status];
  const meta = ORDER_META[o.status];
  return (
    <View style={{ borderRadius: R.lg, borderWidth: 1, borderColor: alpha(meta.color, 0.35), backgroundColor: C.glass, overflow: 'hidden', boxShadow: o.status === 'new' ? glow(C.cyan, 0.25, 24) : undefined }}>
      <View style={{ height: 3, backgroundColor: ac, boxShadow: glow(ac, 0.9, 10) }} />
      <View style={{ padding: 14 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <T v="mono" color={meta.color} style={{ fontFamily: F.monoBold, fontSize: 24 }}>
            #{o.token}
          </T>
          <View style={{ alignItems: 'flex-end' }}>
            <T v="mono" color={ac} style={{ fontFamily: F.monoBold }}>
              {mins}m
            </T>
            <T v="hud" color={C.mute}>
              Table {t?.number}
            </T>
          </View>
        </Row>
        <View style={{ marginTop: 10, gap: 6 }}>
          {o.lines.map((l, i) => (
            <Row key={i} gap={10} style={{ alignItems: 'flex-start' }}>
              <View style={{ minWidth: 30, height: 26, borderRadius: 8, backgroundColor: alpha(C.text, 0.08), alignItems: 'center', justifyContent: 'center' }}>
                <T v="mono" style={{ fontFamily: F.monoBold }}>
                  {l.quantity}
                </T>
              </View>
              <T v="h3" style={{ flex: 1, lineHeight: 26 }}>
                {l.name}
              </T>
              <View style={{ width: 8, height: 8, borderRadius: 4, marginTop: 9, backgroundColor: l.isVeg ? C.mint : C.red }} />
            </Row>
          ))}
        </View>
        {o.note ? (
          <View style={{ marginTop: 10, padding: 8, borderRadius: 10, backgroundColor: alpha(C.magenta, 0.1), borderWidth: 1, borderColor: alpha(C.magenta, 0.4), flexDirection: 'row', gap: 8, alignItems: 'center' }}>
            <Icon name="alert-triangle" size={14} color={C.magenta} />
            <T v="small" color={C.magenta} style={{ flex: 1, fontFamily: F.semi }}>
              {o.note}
            </T>
          </View>
        ) : null}
        <Row style={{ marginTop: 12, justifyContent: 'space-between' }}>
          <T v="hud" color={meta.color}>
            {meta.label}
          </T>
          {bump && can('kitchen:update') ? (
            <Btn small kind={bump.to === 'ready' ? 'mint' : bump.to === 'preparing' ? 'ember' : 'primary'} label={bump.label} icon="chevrons-right" onPress={() => act(actions.advanceOrder(o.id, bump.to), `#${o.token} → ${ORDER_META[bump.to].label}`)} />
          ) : o.status === 'ready' ? (
            <T v="small" color={C.mint}>
              Waiting for pickup
            </T>
          ) : null}
        </Row>
      </View>
    </View>
  );
}

export default function Kitchen() {
  const { s, can } = useStore();
  const now = useNow(10_000);
  const { width } = useWindowDimensions();
  const [lane, setLane] = useState<Lane>('incoming');
  const wide = width >= 820;
  const byLane = (l: (typeof LANES)[number]) => s.orders.filter((o) => l.statuses.includes(o.status)).sort((a, b) => a.createdAt - b.createdAt);
  const late = s.orders.filter((o) => ['new', 'accepted', 'preparing'].includes(o.status) && minsSince(o.createdAt, now) >= 20).length;

  if (!can('kitchen:read')) {
    return (
      <Screen title="Kitchen">
        <Empty icon="lock" title="Kitchen display is for kitchen and managers" />
      </Screen>
    );
  }

  return (
    <Screen
      kicker="Kitchen display"
      title="Kitchen"
      right={
        <>
          <LiveDot label={late ? `${late} late` : 'On time'} color={late ? C.red : C.mint} />
          <IconBtn icon="monitor" label="Token board" onPress={() => router.push('/tokens')} />
          {can('menu:availability') ? <IconBtn icon="book-open" label="Menu availability" onPress={() => router.push('/menu')} /> : null}
        </>
      }
    >
      {wide ? (
        <View style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
          {LANES.map((l) => {
            const items = byLane(l);
            return (
              <View key={l.key} style={{ flex: 1, gap: 12 }}>
                <Row style={{ justifyContent: 'space-between', paddingHorizontal: 4 }}>
                  <T v="hud" color={l.color}>
                    {'// '}
                    {l.label}
                  </T>
                  <T v="mono" color={l.color}>
                    {items.length}
                  </T>
                </Row>
                {items.map((o) => (
                  <Ticket key={o.id} o={o} now={now} />
                ))}
                {!items.length ? (
                  <View style={{ padding: 24, borderRadius: R.lg, borderWidth: 1, borderStyle: 'dashed', borderColor: C.line, alignItems: 'center' }}>
                    <T v="small" color={C.mute}>
                      Clear
                    </T>
                  </View>
                ) : null}
              </View>
            );
          })}
        </View>
      ) : (
        <>
          <Segmented<Lane> value={lane} onChange={setLane} options={LANES.map((l) => ({ key: l.key, label: `${l.label.split(' ').pop()} · ${byLane(l).length}` }))} />
          <ScrollView style={{ marginTop: 14 }} contentContainerStyle={{ gap: 12 }} scrollEnabled={false}>
            {byLane(LANES.find((l) => l.key === lane)!).map((o) => (
              <Ticket key={o.id} o={o} now={now} />
            ))}
            {!byLane(LANES.find((l) => l.key === lane)!).length ? <Empty icon="check-circle" title="Lane clear" body="New tickets appear here instantly." /> : null}
          </ScrollView>
        </>
      )}
    </Screen>
  );
}
