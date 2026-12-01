import { useState } from 'react';
import { View, useWindowDimensions } from 'react-native';
import { formatMoney } from '@restaurant-os/shared/money';
import { HISTORY } from '@/data/seed';
import { useStore } from '@/data/store';
import { C, F, alpha } from '@/theme';
import { Empty, Glass, Hud, Row, Segmented, Stat, T } from '@/ui/core';
import { Screen } from '@/ui/Screen';
import { Bars, SplitBar } from '@/ui/viz';

/** Last seven days ending today, e.g. Thu … Wed. */
const lastWeek = () => Array.from({ length: 7 }, (_, i) => (i === 6 ? 'Today' : new Date(Date.now() - (6 - i) * 86_400_000).toLocaleDateString('en-IN', { weekday: 'short' })));
const HOURS = ['12', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];

export default function Reports() {
  const { s, can } = useStore();
  const { width } = useWindowDimensions();
  const [metric, setMetric] = useState<'revenue' | 'covers'>('revenue');
  const wide = width >= 900;
  if (!can('reports:read')) {
    return (
      <Screen back title="Reports">
        <Empty icon="lock" title="Reports are for managers and admins" />
      </Screen>
    );
  }

  const weekRevenue = HISTORY.revenue7d.reduce((a, b) => a + b, 0);
  const weekCovers = HISTORY.covers7d.reduce((a, b) => a + b, 0);
  const sold = new Map<string, { name: string; qty: number; amount: number }>();
  s.orders
    .filter((o) => o.status !== 'cancelled')
    .flatMap((o) => o.lines)
    .forEach((l) => {
      const cur = sold.get(l.itemId) ?? { name: l.name, qty: 0, amount: 0 };
      cur.qty += l.quantity * 9; // scale today's tickets up to a believable week
      cur.amount += l.unitPrice * l.quantity * 9;
      sold.set(l.itemId, cur);
    });
  const top = [...sold.values()].sort((a, b) => b.amount - a.amount).slice(0, 5);
  const topMax = top[0]?.amount ?? 1;
  const busiest = HISTORY.hourly.indexOf(Math.max(...HISTORY.hourly));

  return (
    <Screen back kicker="Last 7 days" title="Reports">
      <Row gap={12} wrap>
        <Stat label="Revenue" value={formatMoney(weekRevenue)} sub="▲ 8.4% WoW" icon="trending-up" color={C.mint} />
        <Stat label="Covers" value={String(weekCovers)} sub="▲ 5.1% WoW" icon="users" color={C.cyan} />
        <Stat label="Avg / cover" value={formatMoney(Math.round(weekRevenue / weekCovers))} sub="▼ 1.2% WoW" icon="pie-chart" color={C.amber} />
        <Stat label="No-shows" value="4.2%" sub="6 of 143 bookings" icon="user-x" color={C.red} />
      </Row>

      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 14, marginTop: 14 }}>
        <Glass style={{ flex: 1.3 }}>
          <Row style={{ justifyContent: 'space-between', marginBottom: 14 }}>
            <T v="hud" color={C.violet}>
              {'// Daily '}
              {metric}
            </T>
            <View style={{ width: 190 }}>
              <Segmented
                value={metric}
                onChange={setMetric}
                options={[
                  { key: 'revenue', label: 'Revenue' },
                  { key: 'covers', label: 'Covers' },
                ]}
              />
            </View>
          </Row>
          <Bars
            data={metric === 'revenue' ? HISTORY.revenue7d : HISTORY.covers7d}
            labels={lastWeek()}
            highlight={6}
            color={metric === 'revenue' ? C.violet : C.cyan}
            height={170}
            format={(n) => (metric === 'revenue' ? `₹${Math.round(n / 100_000)}k` : String(n))}
          />
        </Glass>
        <Glass style={{ flex: 1 }}>
          <Hud color={C.amber} right={<T v="hud" color={C.dim}>peak {HOURS[busiest]} PM</T>}>
            Covers by hour
          </Hud>
          <Bars data={HISTORY.hourly} labels={HOURS} highlight={busiest} color={C.amber} height={170} format={(n) => String(n)} />
        </Glass>
      </View>

      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 14, marginTop: 14 }}>
        <Glass style={{ flex: 1.3 }}>
          <Hud color={C.mint}>Top dishes</Hud>
          {top.map((d, i) => (
            <View key={d.name} style={{ marginBottom: 12 }}>
              <Row style={{ justifyContent: 'space-between', marginBottom: 6 }}>
                <Row gap={10}>
                  <T v="mono" color={C.mute} style={{ width: 18 }}>
                    {String(i + 1).padStart(2, '0')}
                  </T>
                  <T v="h3" numberOfLines={1}>
                    {d.name}
                  </T>
                </Row>
                <T v="mono" color={C.dim} style={{ fontSize: 12.5 }}>
                  {d.qty} sold · {formatMoney(d.amount)}
                </T>
              </Row>
              <View style={{ height: 6, borderRadius: 3, backgroundColor: alpha(C.mint, 0.12), marginLeft: 28 }}>
                <View style={{ width: `${(d.amount / topMax) * 100}%`, height: 6, borderRadius: 3, backgroundColor: C.mint, boxShadow: `0 0 10px ${alpha(C.mint, 0.6)}` }} />
              </View>
            </View>
          ))}
        </Glass>
        <Glass style={{ flex: 1 }}>
          <Hud color={C.cyan}>Payment mix</Hud>
          <SplitBar
            parts={[
              { label: 'UPI', value: HISTORY.payMix.upi, color: C.violet },
              { label: 'Card', value: HISTORY.payMix.card, color: C.cyan },
              { label: 'Cash', value: HISTORY.payMix.cash, color: C.mint },
            ]}
          />
          <View style={{ height: 1, backgroundColor: C.line, marginVertical: 18 }} />
          <Hud color={C.magenta}>Booking sources</Hud>
          <SplitBar
            parts={[
              { label: 'Website', value: 61, color: C.magenta },
              { label: 'Phone', value: 27, color: C.amber },
              { label: 'Walk-in', value: 12, color: C.grey },
            ]}
          />
          <T v="small" color={C.mute} style={{ marginTop: 16, fontFamily: F.regular }}>
            Demo figures. Live numbers come from the reports API in the next phase.
          </T>
        </Glass>
      </View>
    </Screen>
  );
}
