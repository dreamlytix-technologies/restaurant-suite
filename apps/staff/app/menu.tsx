import { useState } from 'react';
import { Image, ScrollView, View } from 'react-native';
import { formatMoney } from '@restaurant-os/shared/money';
import { useAct, useStore } from '@/data/store';
import { C, R } from '@/theme';
import { Chip, Empty, Glass, Row, T, Toggle, VegMark } from '@/ui/core';
import { Screen } from '@/ui/Screen';

export default function MenuScreen() {
  const { s, can, actions } = useStore();
  const act = useAct();
  const [cat, setCat] = useState('all');
  const [soldOnly, setSoldOnly] = useState(false);
  if (!can('menu:read')) {
    return (
      <Screen back title="Menu">
        <Empty icon="lock" title="No menu access" />
      </Screen>
    );
  }
  const items = s.menu.filter((m) => (cat === 'all' || m.categoryId === cat) && (!soldOnly || !m.isAvailable));
  const out = s.menu.filter((m) => !m.isAvailable).length;
  const toggle = can('menu:availability');

  return (
    <Screen back kicker={`${s.menu.length - out} live · ${out} sold out`} title="Menu">
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 14 }}>
        <Chip label="All" active={cat === 'all' && !soldOnly} onPress={() => (setCat('all'), setSoldOnly(false))} />
        <Chip label="Sold out" color={C.red} active={soldOnly} onPress={() => setSoldOnly((v) => !v)} count={out} />
        {s.categories.map((c) => (
          <Chip key={c.id} label={c.name} active={cat === c.id} onPress={() => setCat(c.id)} />
        ))}
      </ScrollView>
      <Glass pad={6}>
        {items.map((m, i) => (
          <Row key={m.id} gap={12} style={{ padding: 10, borderTopWidth: i ? 1 : 0, borderColor: C.line }}>
            <Image source={{ uri: m.imageUrl }} resizeMode="cover" style={{ width: 52, height: 52, borderRadius: R.sm, opacity: m.isAvailable ? 1 : 0.35, backgroundColor: C.bg2 }} />
            <View style={{ flex: 1, gap: 3 }}>
              <Row gap={8}>
                <VegMark veg={m.isVeg} />
                <T v="h3" numberOfLines={1} style={{ flex: 1, textDecorationLine: m.isAvailable ? 'none' : 'line-through' }} color={m.isAvailable ? C.text : C.dim}>
                  {m.name}
                </T>
              </Row>
              <T v="mono" color={C.amber} style={{ fontSize: 13 }}>
                {formatMoney(m.price)}
              </T>
            </View>
            <View style={{ alignItems: 'flex-end', gap: 4 }}>
              <Toggle on={m.isAvailable} disabled={!toggle} label={`${m.name} available`} onChange={() => act(actions.toggleItem(m.id), m.isAvailable ? `${m.name} marked sold out` : `${m.name} back on`)} />
              <T v="hud" color={m.isAvailable ? C.mint : C.red} style={{ fontSize: 9 }}>
                {m.isAvailable ? 'Live' : '86'}
              </T>
            </View>
          </Row>
        ))}
        {!items.length ? <Empty icon="check-circle" title="Nothing sold out" /> : null}
      </Glass>
      <T v="small" color={C.mute} style={{ marginTop: 10 }}>
        Sold-out dishes disappear from order taking and the website menu at once.
      </T>
    </Screen>
  );
}
