import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';
import { formatMoney } from '@restaurant-os/shared/money';
import { displayStatus, minsSince, orderTotal, todayIso, useAct, useNow, useStore } from '@/data/store';
import { dur, time12 } from '@/format';
import { C, F, ORDER_META, RES_META, TABLE_META, alpha } from '@/theme';
import { Btn, Divider, Empty, Glass, Hud, Icon, Pill, Row, Stepper, T, type IconName } from '@/ui/core';
import { Screen, Sheet } from '@/ui/Screen';
import { Ring } from '@/ui/viz';

export default function TableDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { s, actions, can } = useStore();
  const act = useAct();
  const now = useNow(10_000);
  const [seatOpen, setSeatOpen] = useState(false);
  const t = s.tables.find((x) => x.id === id);
  const today = todayIso(new Date(now));
  const upcoming = s.reservations
    .filter((r) => r.tableId === id && r.date === today && ['confirmed', 'pending', 'arrived'].includes(r.status))
    .sort((a, b) => a.time.localeCompare(b.time));
  const [guests, setGuests] = useState(upcoming[0]?.guests ?? 2);

  if (!t) {
    return (
      <Screen back title="Table">
        <Empty icon="alert-circle" title="Table not found" />
      </Screen>
    );
  }
  const ds = displayStatus(t, s.reservations, now);
  const meta = TABLE_META[ds];
  const orders = s.orders.filter((o) => o.tableId === t.id && !['completed', 'cancelled'].includes(o.status));
  const running = orders.reduce((a, o) => a + orderTotal(o.lines), 0);
  const mins = minsSince(t.seatedAt, now);
  const waiter = s.staff.find((x) => x.id === t.waiterId);
  const seatedRes = s.reservations.find((r) => r.id === t.reservationId);
  const operate = can('tables:operate');
  const unserved = orders.some((o) => o.status !== 'served');

  const seat = () => {
    const res = upcoming[0] && ds === 'reserved' ? upcoming[0] : undefined;
    if (act(actions.seatTable(t.id, guests, res?.id), `${t.number} seated`, `${guests} guests${res ? ` · ${res.name}` : ''}`)) setSeatOpen(false);
  };
  const bill = () => {
    if (act(actions.requestBill(t.id), 'Bill ready', `Table ${t.number}`)) router.push(`/bill/${t.id}`);
  };

  const footer = operate ? (
    <Row gap={10} wrap>
      {(ds === 'available' || ds === 'reserved') && <Btn label="Seat guests" icon="user-plus" onPress={() => setSeatOpen(true)} style={{ flex: 1 }} full />}
      {ds === 'occupied' && (
        <>
          <Btn label="Request bill" kind="ghost" icon="file-text" onPress={bill} disabled={!orders.length || unserved} style={{ flex: 1 }} full />
          <Btn label="New order" icon="plus" onPress={() => router.push(`/order/new?tableId=${t.id}`)} style={{ flex: 1 }} full />
        </>
      )}
      {ds === 'bill_pending' && (
        <>
          <Btn label="Add items" kind="ghost" icon="plus" onPress={() => router.push(`/order/new?tableId=${t.id}`)} style={{ flex: 1 }} full />
          <Btn label="Open bill" kind="ember" icon="credit-card" onPress={() => router.push(`/bill/${t.id}`)} style={{ flex: 1 }} full />
        </>
      )}
      {ds === 'cleaning' && <Btn label="Mark ready" kind="mint" icon="check" onPress={() => act(actions.setTableStatus(t.id, 'available'), `${t.number} is ready`)} style={{ flex: 1 }} full />}
      {ds === 'maintenance' && <Btn label="Bring online" kind="mint" icon="power" onPress={() => act(actions.setTableStatus(t.id, 'available'), `${t.number} back online`)} style={{ flex: 1 }} full />}
    </Row>
  ) : null;

  const facts: [IconName, string, string][] =
    ds === 'occupied' || ds === 'bill_pending'
      ? [
          ['users', 'Guests', `${t.guests} / ${t.capacity}`],
          ['clock', 'Seated', dur(mins)],
          ['user', 'Server', waiter?.name ?? '—'],
          ['bookmark', 'Booking', seatedRes ? seatedRes.name : 'Walk-in'],
        ]
      : [
          ['users', 'Seats', `${t.capacity}`],
          ['map-pin', 'Zone', t.location],
          ['calendar', 'Next booking', upcoming[0] ? `${time12(upcoming[0].time)}` : 'None today'],
          ['activity', 'State', meta.label],
        ];

  return (
    <Screen back kicker={`${t.location} · ${t.capacity} seats`} title={`Table ${t.number}`} right={<Pill label={meta.label} color={meta.color} pulse />} footer={footer}>
      <Glass accent={meta.color}>
        <Row gap={20}>
          <Ring value={ds === 'occupied' || ds === 'bill_pending' ? Math.min(mins / 90, 1) : 0} size={118} stroke={9} from={meta.color} to={C.violet}>
            <T v="monoLg" style={{ fontSize: 26 }}>
              {ds === 'occupied' || ds === 'bill_pending' ? dur(mins) : t.number}
            </T>
            <T v="hud" color={C.dim}>
              {ds === 'occupied' || ds === 'bill_pending' ? 'of 90m' : meta.label}
            </T>
          </Ring>
          <View style={{ flex: 1, gap: 12 }}>
            {facts.map(([icon, k, v]) => (
              <Row key={k} gap={10}>
                <Icon name={icon} size={14} color={meta.color} />
                <T v="small" color={C.dim} style={{ width: 86 }}>
                  {k}
                </T>
                <T v="small" style={{ flex: 1, fontFamily: F.semi }} numberOfLines={1}>
                  {v}
                </T>
              </Row>
            ))}
          </View>
        </Row>
        {mins >= 75 && ds === 'occupied' ? (
          <View style={{ marginTop: 14, padding: 10, borderRadius: 12, backgroundColor: alpha(C.amber, 0.1), borderWidth: 1, borderColor: alpha(C.amber, 0.35) }}>
            <T v="small" color={C.amber}>
              Past the usual 90-minute turn — check if the next booking needs this table.
            </T>
          </View>
        ) : null}
      </Glass>

      <View style={{ marginTop: 20 }}>
        <Hud color={C.amber} right={orders.length ? <T v="mono" color={C.amber}>{formatMoney(running)}</T> : undefined}>
          Running check
        </Hud>
        {orders.length ? (
          orders.map((o) => (
            <Glass key={o.id} pad={14} style={{ marginBottom: 10 }} onPress={() => router.push(`/order/${o.id}`)}>
              <Row style={{ justifyContent: 'space-between' }}>
                <Row>
                  <T v="mono" style={{ fontFamily: F.monoBold, fontSize: 17 }} color={ORDER_META[o.status].color}>
                    #{o.token}
                  </T>
                  <Pill label={ORDER_META[o.status].label} color={ORDER_META[o.status].color} />
                </Row>
                <T v="mono">{formatMoney(orderTotal(o.lines))}</T>
              </Row>
              <T v="small" color={C.dim} style={{ marginTop: 8 }} numberOfLines={2}>
                {o.lines.map((l) => `${l.quantity}× ${l.name}`).join('  ·  ')}
              </T>
            </Glass>
          ))
        ) : (
          <Glass>
            <Empty icon="coffee" title="No orders yet" body={ds === 'occupied' ? 'Tap New order to send the first ticket to the kitchen.' : 'Seat guests to start a check.'} />
          </Glass>
        )}
        {unserved && ds === 'occupied' ? (
          <T v="small" color={C.mute} style={{ marginTop: 4 }}>
            The bill unlocks once every dish is served.
          </T>
        ) : null}
      </View>

      {upcoming.length ? (
        <View style={{ marginTop: 20 }}>
          <Hud color={C.violet}>Booked today</Hud>
          {upcoming.map((r) => (
            <Glass key={r.id} pad={14} style={{ marginBottom: 10 }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View>
                  <T v="h3">{r.name}</T>
                  <T v="small" color={C.dim}>
                    {time12(r.time)} · {r.guests} guests · {r.code}
                  </T>
                </View>
                <Pill label={RES_META[r.status].label} color={RES_META[r.status].color} />
              </Row>
              {r.note ? (
                <T v="small" color={C.amber} style={{ marginTop: 8 }}>
                  ✦ {r.note}
                </T>
              ) : null}
            </Glass>
          ))}
        </View>
      ) : null}

      {operate && ['available', 'reserved', 'cleaning'].includes(ds) ? (
        <View style={{ marginTop: 14 }}>
          <Divider />
          <Row gap={10} wrap>
            {ds !== 'cleaning' ? <Btn small kind="ghost" icon="wind" label="Needs cleaning" onPress={() => act(actions.setTableStatus(t.id, 'cleaning'), `${t.number} → cleaning`)} /> : null}
            <Btn small kind="ghost" icon="slash" label="Take offline" onPress={() => act(actions.setTableStatus(t.id, 'maintenance'), `${t.number} offline`)} />
          </Row>
        </View>
      ) : null}

      <Sheet open={seatOpen} onClose={() => setSeatOpen(false)} title={`Seat ${t.number}`}>
        {ds === 'reserved' && upcoming[0] ? (
          <Glass accent={C.violet} pad={12} style={{ marginBottom: 16 }}>
            <T v="small" color={C.violet}>
              Seating booking · {upcoming[0].name} · {time12(upcoming[0].time)}
            </T>
          </Glass>
        ) : null}
        <Row style={{ justifyContent: 'space-between', marginBottom: 22 }}>
          <View>
            <T v="h3">Party size</T>
            <T v="small" color={C.dim}>
              Up to {t.capacity} at this table
            </T>
          </View>
          <Stepper value={guests} onChange={setGuests} min={1} max={t.capacity} />
        </Row>
        <Btn label={`Seat ${guests} ${guests === 1 ? 'guest' : 'guests'}`} icon="check" onPress={seat} full />
      </Sheet>
    </Screen>
  );
}
