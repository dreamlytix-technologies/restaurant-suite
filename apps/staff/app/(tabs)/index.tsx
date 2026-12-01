import { Redirect, router } from 'expo-router';
import { View, useWindowDimensions } from 'react-native';
import { formatMoney } from '@restaurant-os/shared/money';
import { HISTORY, todayIso } from '@/data/seed';
import { displayStatus, minsSince, orderTotal, useNow, useStore } from '@/data/store';
import { C, F, ORDER_META, RES_META, TABLE_META, alpha } from '@/theme';
import { Avatar, Glass, Hud, Icon, Pill, Row, Stat, T } from '@/ui/core';
import { Screen } from '@/ui/Screen';
import { LiveDot, Ring, Spark } from '@/ui/viz';
import { time12 } from '@/format';
import { ROLE_COLOR } from '@/roles';
import type { TableDisplayStatus } from '@restaurant-os/shared/constants';

const BASE_REVENUE_TODAY = 14_86_000; // paise already taken before this demo session

const greet = (h: number) => (h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening');

export default function Pulse() {
  const { s, me } = useStore();
  const now = useNow(15_000);
  const { width } = useWindowDimensions();
  if (me?.role === 'kitchen') return <Redirect href="/kitchen" />;
  const wide = width >= 900;

  const statuses = s.tables.map((t) => displayStatus(t, s.reservations, now));
  const count = (k: TableDisplayStatus) => statuses.filter((x) => x === k).length;
  const live = s.tables.filter((t) => t.status !== 'maintenance').length;
  const busy = count('occupied') + count('bill_pending');
  const occ = live ? busy / live : 0;

  const paid = s.bills.filter((b) => b.status === 'paid').reduce((a, b) => a + b.totals.total, 0);
  const revenue = BASE_REVENUE_TODAY + paid;
  const covers = 58 + s.tables.reduce((a, t) => a + (t.guests ?? 0), 0);
  const active = s.orders.filter((o) => ['new', 'accepted', 'preparing', 'ready'].includes(o.status));
  const openValue = s.orders.filter((o) => !['completed', 'cancelled'].includes(o.status)).reduce((a, o) => a + orderTotal(o.lines), 0);

  const today = todayIso(new Date(now));
  const nowMin = new Date(now).getHours() * 60 + new Date(now).getMinutes();
  const upcoming = s.reservations
    .filter((r) => r.date === today && ['pending', 'confirmed', 'arrived'].includes(r.status))
    .sort((a, b) => a.time.localeCompare(b.time))
    .slice(0, 4);

  const ready = s.orders.filter((o) => o.status === 'ready');
  const longStay = s.tables.filter((t) => t.status === 'occupied' && minsSince(t.seatedAt, now) >= 60);
  const oldest = active.reduce((m, o) => Math.max(m, minsSince(o.createdAt, now)), 0);

  const d = new Date(now);
  const dateLabel = d.toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
  const clock = d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });

  return (
    <Screen
      kicker={`${greet(d.getHours())}, ${me?.name.split(' ')[0]} · ${dateLabel}`}
      title="Pulse"
      right={
        <>
          <View style={{ alignItems: 'flex-end', marginRight: 4 }}>
            <T v="mono" style={{ fontSize: 15 }}>
              {clock}
            </T>
            <LiveDot />
          </View>
          {me ? <Avatar initials={me.initials} color={ROLE_COLOR[me.role]} size={42} /> : null}
        </>
      }
    >
      {/* alerts */}
      {ready.length || longStay.length ? (
        <View style={{ gap: 8, marginBottom: 16 }}>
          {ready.length ? (
            <Glass accent={C.mint} pad={12} onPress={() => router.push('/orders')}>
              <Row>
                <Icon name="bell" color={C.mint} />
                <T v="h3" style={{ flex: 1 }}>
                  {ready.length} {ready.length === 1 ? 'order is' : 'orders are'} ready to serve
                </T>
                <T v="mono" color={C.mint}>
                  #{ready.map((o) => o.token).join(' #')}
                </T>
              </Row>
            </Glass>
          ) : null}
          {longStay.length ? (
            <Glass accent={C.amber} pad={12} onPress={() => router.push(`/table/${longStay[0]!.id}`)}>
              <Row>
                <Icon name="clock" color={C.amber} />
                <T v="h3" style={{ flex: 1 }}>
                  {longStay.map((t) => t.number).join(', ')} seated over an hour
                </T>
                <Icon name="chevron-right" color={C.dim} />
              </Row>
            </Glass>
          ) : null}
        </View>
      ) : null}

      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 14 }}>
        {/* occupancy */}
        <Glass style={{ flex: wide ? 1.1 : undefined }} accent={C.cyan}>
          <Hud right={<T v="hud" color={C.dim}>{live} tables live</T>}>Floor occupancy</Hud>
          <Row gap={22} style={{ alignItems: 'center' }}>
            <Ring value={occ} size={wide ? 150 : 128}>
              <T v="monoLg">{Math.round(occ * 100)}%</T>
              <T v="hud" color={C.dim}>
                {busy}/{live} busy
              </T>
            </Ring>
            <View style={{ flex: 1, gap: 9 }}>
              {(['available', 'reserved', 'occupied', 'bill_pending', 'cleaning'] as const).map((k) => (
                <Row key={k} gap={8}>
                  <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: TABLE_META[k].color, boxShadow: `0 0 8px ${TABLE_META[k].color}` }} />
                  <T v="small" color={C.dim} style={{ flex: 1 }}>
                    {TABLE_META[k].label}
                  </T>
                  <T v="mono">{count(k)}</T>
                </Row>
              ))}
            </View>
          </Row>
        </Glass>

        {/* stats */}
        <View style={{ flex: wide ? 1.4 : undefined, gap: 12 }}>
          <Row gap={12} wrap>
            <Stat label="Revenue today" value={formatMoney(revenue)} sub="▲ 12% vs last Tue" icon="trending-up" color={C.mint} />
            <Stat label="Covers" value={String(covers)} sub={`${s.tables.reduce((a, t) => a + (t.guests ?? 0), 0)} dining now`} icon="users" color={C.cyan} />
          </Row>
          <Row gap={12} wrap>
            <Stat label="Kitchen queue" value={String(active.length)} sub={oldest ? `oldest ${oldest} min` : 'all clear'} icon="thermometer" color={oldest > 20 ? C.red : C.amber} />
            <Stat label="Open checks" value={formatMoney(openValue)} sub={`${s.bills.filter((b) => b.status === 'unpaid').length} bills awaiting payment`} icon="file-text" color={C.magenta} />
          </Row>
        </View>
      </View>

      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 14, marginTop: 14 }}>
        {/* trend */}
        <Glass style={{ flex: 1 }} onPress={me && ['admin', 'manager'].includes(me.role) ? () => router.push('/reports') : undefined}>
          <Hud color={C.violet} right={<T v="hud" color={C.dim}>7 days</T>}>
            Revenue trend
          </Hud>
          <View style={{ alignItems: 'center' }}>
            <Spark data={[...HISTORY.revenue7d.slice(1), revenue]} width={wide ? 480 : Math.min(width - 72, 520)} height={86} color={C.violet} />
          </View>
          <Row style={{ justifyContent: 'space-between', marginTop: 8 }}>
            <T v="small" color={C.dim}>
              Week {formatMoney(HISTORY.revenue7d.reduce((a, b) => a + b, 0))}
            </T>
            <T v="small" color={C.violet}>
              Reports →
            </T>
          </Row>
        </Glass>

        {/* up next */}
        <Glass style={{ flex: 1 }}>
          <Hud color={C.amber} right={<T v="hud" color={C.dim}>today</T>}>
            Up next
          </Hud>
          {upcoming.length ? (
            upcoming.map((r, i) => {
              const [h = 0, m = 0] = r.time.split(':').map(Number);
              const inMin = h * 60 + m - nowMin;
              const table = s.tables.find((t) => t.id === r.tableId);
              return (
                <View key={r.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10, borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
                  <View style={{ width: 62 }}>
                    <T v="mono" style={{ fontFamily: F.monoBold }}>
                      {time12(r.time).replace(' ', ' ')}
                    </T>
                    <T v="hud" color={inMin <= 30 ? C.amber : C.mute} style={{ letterSpacing: 0.5 }}>
                      {inMin > 0 ? `in ${inMin}m` : 'now'}
                    </T>
                  </View>
                  <View style={{ flex: 1 }}>
                    <T v="h3" numberOfLines={1}>
                      {r.name}
                    </T>
                    <T v="small" color={C.dim}>
                      {r.guests} guests · {table?.number ?? 'unassigned'}
                      {r.note ? ` · ${r.note}` : ''}
                    </T>
                  </View>
                  <Pill label={RES_META[r.status].label} color={RES_META[r.status].color} />
                </View>
              );
            })
          ) : (
            <T color={C.dim}>No more bookings today.</T>
          )}
        </Glass>
      </View>

      {/* live tickets */}
      <View style={{ marginTop: 18 }}>
        <Hud color={C.mint} right={<LiveDot />}>
          Live tickets
        </Hud>
        <Row gap={10} wrap>
          {active.slice(0, 6).map((o) => {
            const t = s.tables.find((x) => x.id === o.tableId);
            const meta = ORDER_META[o.status];
            return (
              <Glass key={o.id} style={{ minWidth: 150, flex: 1 }} pad={12} onPress={() => router.push(`/order/${o.id}`)}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <T v="mono" style={{ fontFamily: F.monoBold, fontSize: 18 }} color={meta.color}>
                    #{o.token}
                  </T>
                  <T v="hud" color={C.dim}>
                    {minsSince(o.createdAt, now)}m
                  </T>
                </Row>
                <T v="small" color={C.dim} style={{ marginVertical: 6 }}>
                  {t?.number} · {o.lines.reduce((a, l) => a + l.quantity, 0)} items
                </T>
                <View style={{ height: 3, borderRadius: 2, backgroundColor: alpha(meta.color, 0.2) }}>
                  <View
                    style={{
                      width: `${(['new', 'accepted', 'preparing', 'ready'].indexOf(o.status) + 1) * 25}%`,
                      height: 3,
                      borderRadius: 2,
                      backgroundColor: meta.color,
                      boxShadow: `0 0 8px ${meta.color}`,
                    }}
                  />
                </View>
                <T v="hud" color={meta.color} style={{ marginTop: 6 }}>
                  {meta.label}
                </T>
              </Glass>
            );
          })}
        </Row>
      </View>
    </Screen>
  );
}
