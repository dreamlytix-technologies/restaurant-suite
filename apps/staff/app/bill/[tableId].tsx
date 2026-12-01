import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Pressable, View, useWindowDimensions } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import type { PaymentMethod } from '@restaurant-os/shared/constants';
import { formatMoney, type Discount } from '@restaurant-os/shared/money';
import { useAct, useStore } from '@/data/store';
import { C, F, R, alpha, glow } from '@/theme';
import { Btn, Chip, Divider, Empty, Glass, Hud, Icon, Row, T, VegMark, tap, type IconName } from '@/ui/core';
import { Screen } from '@/ui/Screen';
import { Ring } from '@/ui/viz';

const METHODS: { key: PaymentMethod; label: string; icon: IconName; color: string }[] = [
  { key: 'upi', label: 'UPI', icon: 'smartphone', get color() { return C.violet; } },
  { key: 'card', label: 'Card', icon: 'credit-card', get color() { return C.cyan; } },
  { key: 'cash', label: 'Cash', icon: 'dollar-sign', get color() { return C.mint; } },
];
const DISCOUNTS: { label: string; d: Discount | null }[] = [
  { label: 'None', d: null },
  { label: '5%', d: { type: 'percent', value: 5 } },
  { label: '10%', d: { type: 'percent', value: 10 } },
  { label: '₹200 off', d: { type: 'amount', value: 20_000 } },
];

/** Decorative pseudo-QR (deterministic from the bill number). Real UPI intent QR arrives with the API phase. */
function FauxQR({ seed, size = 150 }: { seed: string; size?: number }) {
  const n = 25;
  const cell = size / n;
  let h = [...seed].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
  const rnd = () => ((h = (h * 1103515245 + 12345) >>> 0) >>> 16) & 1;
  const finder = (x: number, y: number) => (x < 7 && y < 7) || (x >= n - 7 && y < 7) || (x < 7 && y >= n - 7);
  const cells: [number, number][] = [];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!finder(x, y) && rnd()) cells.push([x, y]);
  const F_ = ([x, y]: [number, number]) => (
    <>
      <Rect x={x * cell} y={y * cell} width={7 * cell} height={7 * cell} rx={cell * 1.5} fill="#05060A" />
      <Rect x={(x + 1) * cell} y={(y + 1) * cell} width={5 * cell} height={5 * cell} rx={cell} fill="#FFFFFF" />
      <Rect x={(x + 2) * cell} y={(y + 2) * cell} width={3 * cell} height={3 * cell} rx={cell * 0.6} fill="#05060A" />
    </>
  );
  return (
    <View style={{ padding: 10, backgroundColor: '#FFFFFF', borderRadius: 16, boxShadow: glow(C.violet, 0.5, 30) }}>
      <Svg width={size} height={size}>
        {cells.map(([x, y]) => (
          <Rect key={`${x}-${y}`} x={x * cell} y={y * cell} width={cell} height={cell} rx={cell * 0.3} fill="#05060A" />
        ))}
        {F_([0, 0])}
        {F_([n - 7, 0])}
        {F_([0, n - 7])}
      </Svg>
    </View>
  );
}

export default function BillScreen() {
  const { tableId } = useLocalSearchParams<{ tableId: string }>();
  const { s, actions, can } = useStore();
  const act = useAct();
  const { width } = useWindowDimensions();
  const [method, setMethod] = useState<PaymentMethod>('upi');
  const [paidId, setPaidId] = useState<string | null>(null);
  const t = s.tables.find((x) => x.id === tableId);
  const bill = s.bills.find((b) => b.tableId === tableId && (b.status === 'unpaid' || b.id === paidId));
  const wide = width >= 860;

  if (!t) {
    return (
      <Screen back title="Bill">
        <Empty icon="alert-circle" title="Table not found" />
      </Screen>
    );
  }
  if (!bill) {
    return (
      <Screen back kicker={`Table ${t.number}`} title="Bill">
        <Glass>
          <Empty icon="file-text" title="No open bill" body="Generate one once every dish is served." />
          {can('billing:read') ? <Btn label="Generate bill" icon="file-plus" onPress={() => act(actions.requestBill(t.id), 'Bill ready')} full /> : null}
        </Glass>
      </Screen>
    );
  }

  const orders = s.orders.filter((o) => bill.orderIds.includes(o.id));
  const lines = Object.values(
    orders.flatMap((o) => o.lines).reduce<Record<string, { name: string; qty: number; amount: number; isVeg: boolean }>>((acc, l) => {
      const k = l.itemId;
      acc[k] ??= { name: l.name, qty: 0, amount: 0, isVeg: l.isVeg };
      acc[k].qty += l.quantity;
      acc[k].amount += l.unitPrice * l.quantity;
      return acc;
    }, {}),
  );
  const paid = bill.status === 'paid';
  const curDiscount = DISCOUNTS.find((d) => JSON.stringify(d.d) === JSON.stringify(bill.discount))?.label ?? 'None';

  if (paid) {
    return (
      <Screen kicker={bill.number} title="Paid">
        <View style={{ alignItems: 'center', paddingVertical: 30, gap: 14 }}>
          <Ring value={1} size={170} stroke={8} from={C.mint} to={C.cyan}>
            <Icon name="check" size={56} color={C.mint} />
          </Ring>
          <T v="display" style={{ fontFamily: F.monoBold, fontSize: 38 }}>
            {formatMoney(bill.totals.total)}
          </T>
          <T color={C.dim}>
            Received via {METHODS.find((m) => m.key === bill.method)?.label} · Table {t.number} sent to cleaning
          </T>
          <Row gap={10} style={{ marginTop: 10 }}>
            <Btn kind="ghost" icon="printer" label="Print" onPress={() => act({ ok: true }, 'Sent to printer', 'Receipt printing is wired up in the API phase')} />
            <Btn icon="grid" label="Back to floor" onPress={() => router.replace('/floor')} />
          </Row>
        </View>
      </Screen>
    );
  }

  const receipt = (
    <Glass style={{ flex: wide ? 1.2 : undefined }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <View>
          <T v="hud" color={C.amber}>
            Saffron & Ember
          </T>
          <T v="mono" color={C.dim} style={{ fontSize: 12, marginTop: 2 }}>
            {bill.number}
          </T>
        </View>
        <View style={{ alignItems: 'flex-end' }}>
          <T v="h3">Table {t.number}</T>
          <T v="small" color={C.dim}>
            {t.guests ?? 0} guests · {orders.length} tickets
          </T>
        </View>
      </Row>
      <View style={{ borderBottomWidth: 1, borderStyle: 'dashed', borderColor: C.lineHi, marginVertical: 14 }} />
      {lines.map((l) => (
        <Row key={l.name} style={{ paddingVertical: 6 }}>
          <VegMark veg={l.isVeg} />
          <T style={{ flex: 1 }} numberOfLines={1}>
            {l.name}
          </T>
          <T v="mono" color={C.dim} style={{ width: 34, textAlign: 'right' }}>
            ×{l.qty}
          </T>
          <T v="mono" style={{ width: 90, textAlign: 'right' }}>
            {formatMoney(l.amount)}
          </T>
        </Row>
      ))}
      <View style={{ borderBottomWidth: 1, borderStyle: 'dashed', borderColor: C.lineHi, marginVertical: 14 }} />
      {[
        ['Subtotal', formatMoney(bill.totals.subtotal), C.text],
        ...(bill.totals.discount ? [['Discount', `− ${formatMoney(bill.totals.discount)}`, C.mint]] : []),
        [`GST ${s.taxRateBps / 100}%`, formatMoney(bill.totals.tax), C.text],
      ].map(([k, v, c]) => (
        <Row key={k} style={{ justifyContent: 'space-between', paddingVertical: 3 }}>
          <T v="small" color={C.dim}>
            {k}
          </T>
          <T v="mono" color={c}>
            {v}
          </T>
        </Row>
      ))}
      <Divider />
      <Row style={{ justifyContent: 'space-between' }}>
        <T v="h2">Total</T>
        <T v="monoLg" color={C.cyan} style={{ textShadowColor: alpha(C.cyan, 0.6), textShadowRadius: 16 }}>
          {formatMoney(bill.totals.total)}
        </T>
      </Row>
      {can('orders:discount') ? (
        <View style={{ marginTop: 18 }}>
          <Hud color={C.mint}>Discount</Hud>
          <Row gap={8} wrap>
            {DISCOUNTS.map((d) => (
              <Chip key={d.label} label={d.label} color={C.mint} active={curDiscount === d.label} onPress={() => act(actions.applyDiscount(bill.id, d.d))} />
            ))}
          </Row>
        </View>
      ) : null}
    </Glass>
  );

  const pay = (
    <View style={{ flex: wide ? 1 : undefined, gap: 14 }}>
      <Hud color={C.violet}>Payment</Hud>
      <Row gap={10}>
        {METHODS.map((m) => {
          const on = m.key === method;
          return (
            <Pressable
              key={m.key}
              onPress={() => (tap(), setMethod(m.key))}
              style={{
                flex: 1,
                height: 84,
                borderRadius: R.md,
                borderWidth: 1,
                borderColor: on ? m.color : C.line,
                backgroundColor: on ? alpha(m.color, 0.12) : C.glass,
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                boxShadow: on ? glow(m.color, 0.35, 20) : undefined,
              }}
            >
              <Icon name={m.icon} size={22} color={on ? m.color : C.dim} />
              <T v="small" color={on ? C.text : C.dim}>
                {m.label}
              </T>
            </Pressable>
          );
        })}
      </Row>
      <Glass style={{ alignItems: 'center' }}>
        {method === 'upi' ? (
          <View style={{ alignItems: 'center', gap: 12 }}>
            <FauxQR seed={bill.number} />
            <T v="small" color={C.dim}>
              Guest scans to pay {formatMoney(bill.totals.total)}
            </T>
          </View>
        ) : (
          <View style={{ alignItems: 'center', gap: 8, paddingVertical: 12 }}>
            <Icon name={method === 'card' ? 'wifi' : 'inbox'} size={30} color={method === 'card' ? C.cyan : C.mint} />
            <T v="small" color={C.dim}>
              {method === 'card' ? 'Tap, insert or swipe on the card terminal' : 'Collect cash and count change'}
            </T>
          </View>
        )}
      </Glass>
      {can('billing:manage') ? (
        <Btn
          kind="mint"
          icon="check-circle"
          label={`Collect ${formatMoney(bill.totals.total)}`}
          onPress={() => {
            if (act(actions.payBill(bill.id, method), 'Payment received', `${bill.number} · ${t.number} → cleaning`)) setPaidId(bill.id);
          }}
          full
        />
      ) : (
        <Glass accent={C.amber} pad={12}>
          <T v="small" color={C.amber}>
            Hand this bill to reception — only reception and managers can take payment.
          </T>
        </Glass>
      )}
    </View>
  );

  return (
    <Screen back kicker={`Table ${t.number} · ${bill.number}`} title="Bill">
      <View style={{ flexDirection: wide ? 'row' : 'column', gap: 16, alignItems: wide ? 'flex-start' : undefined }}>
        {receipt}
        {pay}
      </View>
    </Screen>
  );
}
