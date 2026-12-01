import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { computeTotals, formatMoney } from '@restaurant-os/shared/money';
import { useAct, useStore } from '@/data/store';
import type { MenuItem } from '@/data/types';
import { C, F, R, alpha, glow, themed } from '@/theme';
import { Btn, Chip, Divider, Empty, Hud, Icon, Row, Stepper, T, VegMark, tap } from '@/ui/core';
import { Screen, Sheet } from '@/ui/Screen';

export default function NewOrder() {
  const params = useLocalSearchParams<{ tableId?: string }>();
  const { s, actions, can } = useStore();
  const act = useAct();
  const seated = s.tables.filter((t) => ['occupied', 'bill_pending'].includes(t.status));
  const [tableId, setTableId] = useState(params.tableId ?? seated[0]?.id);
  const [cat, setCat] = useState<string>('all');
  const [q, setQ] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [note, setNote] = useState('');
  const [review, setReview] = useState(false);

  const table = s.tables.find((t) => t.id === tableId);
  const items = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return s.menu.filter((m) => (cat === 'all' || m.categoryId === cat) && (!vegOnly || m.isVeg) && (!needle || m.name.toLowerCase().includes(needle)));
  }, [s.menu, cat, q, vegOnly]);
  const lines = Object.entries(cart)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => {
      const m = s.menu.find((x) => x.id === id)!;
      return { itemId: id, name: m.name, unitPrice: m.price, quantity: n, isVeg: m.isVeg };
    });
  const count = lines.reduce((a, l) => a + l.quantity, 0);
  const totals = computeTotals(lines, s.taxRateBps);
  const setQty = (id: string, n: number) => setCart((c) => ({ ...c, [id]: Math.max(0, n) }));

  if (!can('orders:create')) {
    return (
      <Screen back title="New order">
        <Empty icon="lock" title="Not available for your role" />
      </Screen>
    );
  }

  const send = () => {
    const res = actions.createOrder(tableId ?? '', lines, note.trim() || undefined);
    if (act(res, 'Sent to kitchen', `${table?.number} · ${count} items`) && res.ok) {
      setReview(false);
      router.replace(`/order/${res.id}`);
    }
  };

  const footer = (
    <Row gap={12}>
      <View style={{ flex: 1 }}>
        <T v="hud" color={C.dim}>
          {count} {count === 1 ? 'item' : 'items'} · incl. GST
        </T>
        <T v="monoLg" style={{ fontSize: 22 }}>
          {formatMoney(totals.total)}
        </T>
      </View>
      <Btn label="Review" icon="shopping-bag" disabled={!count || !tableId} onPress={() => setReview(true)} />
    </Row>
  );

  const renderItem = (m: MenuItem) => {
    const n = cart[m.id] ?? 0;
    return (
      <View key={m.id} style={[st.item, n > 0 && { borderColor: alpha(C.cyan, 0.45), backgroundColor: alpha(C.cyan, 0.05) }, !m.isAvailable && { opacity: 0.45 }]}>
        <View style={{ flex: 1, gap: 4 }}>
          <Row gap={8}>
            <VegMark veg={m.isVeg} />
            <T v="h3" style={{ flex: 1 }} numberOfLines={1}>
              {m.name}
            </T>
          </Row>
          <T v="small" color={C.dim} numberOfLines={1}>
            {m.description}
          </T>
          <Row gap={8}>
            <T v="mono" color={C.amber}>
              {formatMoney(m.price)}
            </T>
            {m.spiceLevel ? <T v="small" color={C.red}>{'🌶'.repeat(m.spiceLevel)}</T> : null}
            {!m.isAvailable ? (
              <T v="hud" color={C.red}>
                Sold out
              </T>
            ) : null}
          </Row>
        </View>
        {m.isAvailable ? (
          n > 0 ? (
            <Stepper value={n} onChange={(v) => setQty(m.id, v)} max={20} />
          ) : (
            <Pressable accessibilityLabel={`Add ${m.name}`} onPress={() => (tap(), setQty(m.id, 1))} style={({ pressed }) => [st.add, pressed && { transform: [{ scale: 0.92 }] }]}>
              <Icon name="plus" size={18} color={C.cyan} />
            </Pressable>
          )
        ) : null}
      </View>
    );
  };

  return (
    <Screen back kicker={table ? `Table ${table.number} · ${table.guests ?? 0} guests` : 'Pick a table'} title="New order" footer={footer}>
      <Hud>Table</Hud>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 14 }}>
        {seated.map((t) => (
          <Chip key={t.id} label={t.number} active={t.id === tableId} onPress={() => setTableId(t.id)} color={C.amber} />
        ))}
        {!seated.length ? <T color={C.dim}>No seated tables — seat guests from the floor first.</T> : null}
      </ScrollView>

      <View style={st.search}>
        <Icon name="search" size={16} color={C.dim} />
        <TextInput value={q} onChangeText={setQ} placeholder="Search dishes" placeholderTextColor={C.mute} style={st.input} />
        <Pressable onPress={() => (tap(), setVegOnly((v) => !v))} style={[st.vegToggle, vegOnly && { borderColor: C.mint, backgroundColor: alpha(C.mint, 0.12) }]}>
          <VegMark veg />
          <T v="small" color={vegOnly ? C.mint : C.dim}>
            Veg
          </T>
        </Pressable>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingVertical: 14 }}>
        <Chip label="All" active={cat === 'all'} onPress={() => setCat('all')} count={s.menu.length} />
        {s.categories.map((c) => (
          <Chip key={c.id} label={c.name} active={cat === c.id} onPress={() => setCat(c.id)} count={s.menu.filter((m) => m.categoryId === c.id).length} />
        ))}
      </ScrollView>

      <View style={{ gap: 10 }}>
        {items.map(renderItem)}
        {!items.length ? <Empty icon="search" title="Nothing matches" body="Try another search or category." /> : null}
      </View>

      <Sheet open={review} onClose={() => setReview(false)} title={`Ticket · ${table?.number ?? ''}`}>
        {lines.map((l) => (
          <Row key={l.itemId} style={{ paddingVertical: 10, borderBottomWidth: 1, borderColor: C.line }}>
            <VegMark veg={l.isVeg} />
            <View style={{ flex: 1 }}>
              <T v="h3" numberOfLines={1}>
                {l.name}
              </T>
              <T v="mono" color={C.dim} style={{ fontSize: 12 }}>
                {formatMoney(l.unitPrice)} × {l.quantity} = {formatMoney(l.unitPrice * l.quantity)}
              </T>
            </View>
            <Stepper value={l.quantity} onChange={(v) => setQty(l.itemId, v)} max={20} />
          </Row>
        ))}
        <TextInput
          value={note}
          onChangeText={setNote}
          placeholder="Kitchen note — allergies, spice level, course timing"
          placeholderTextColor={C.mute}
          multiline
          maxLength={200}
          style={[st.input, st.note]}
        />
        <View style={{ gap: 6, marginTop: 14 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <T v="small" color={C.dim}>
              Subtotal
            </T>
            <T v="mono">{formatMoney(totals.subtotal)}</T>
          </Row>
          <Row style={{ justifyContent: 'space-between' }}>
            <T v="small" color={C.dim}>
              GST {s.taxRateBps / 100}%
            </T>
            <T v="mono">{formatMoney(totals.tax)}</T>
          </Row>
          <Divider />
          <Row style={{ justifyContent: 'space-between', marginBottom: 18 }}>
            <T v="h3">Total</T>
            <T v="monoLg" style={{ fontSize: 22 }} color={C.cyan}>
              {formatMoney(totals.total)}
            </T>
          </Row>
        </View>
        <Btn label="Send to kitchen" icon="send" onPress={send} disabled={!count} full />
      </Sheet>
    </Screen>
  );
}

const st = themed(() => ({
  item: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 14, borderRadius: R.md, borderWidth: 1, borderColor: C.line, backgroundColor: C.glass },
  add: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: alpha(C.cyan, 0.5), alignItems: 'center', justifyContent: 'center', backgroundColor: alpha(C.cyan, 0.08), boxShadow: glow(C.cyan, 0.2, 12) },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 48, borderRadius: R.pill, borderWidth: 1, borderColor: C.line, backgroundColor: C.soft, paddingLeft: 16, paddingRight: 6 },
  input: { flex: 1, color: C.text, fontFamily: F.regular, fontSize: 15, outlineStyle: 'none' } as object,
  vegToggle: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 36, paddingHorizontal: 12, borderRadius: R.pill, borderWidth: 1, borderColor: C.line },
  note: { minHeight: 70, marginTop: 14, padding: 12, borderRadius: R.md, borderWidth: 1, borderColor: C.line, backgroundColor: C.soft, textAlignVertical: 'top' },
}));
