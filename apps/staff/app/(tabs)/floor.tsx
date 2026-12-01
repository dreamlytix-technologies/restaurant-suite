import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, View, useWindowDimensions } from 'react-native';
import type { TableDisplayStatus } from '@restaurant-os/shared/constants';
import { displayStatus, minsSince, todayIso, useNow, useStore } from '@/data/store';
import { dur, time12 } from '@/format';
import { C, F, R, TABLE_META, alpha } from '@/theme';
import { Chip, Glass, Icon, Row, T, type IconName } from '@/ui/core';
import { MAX_W, Screen } from '@/ui/Screen';
import { LiveDot } from '@/ui/viz';

export default function Floor() {
  const { s } = useStore();
  const now = useNow(15_000);
  const { width } = useWindowDimensions();
  const [zone, setZone] = useState('All');
  const [filter, setFilter] = useState<TableDisplayStatus | 'all'>('all');

  const zones = useMemo(() => ['All', ...Array.from(new Set(s.tables.map((t) => t.location)))], [s.tables]);
  const rows = s.tables.map((t) => ({ t, ds: displayStatus(t, s.reservations, now) }));
  const shown = rows.filter(({ t, ds }) => (zone === 'All' || t.location === zone) && (filter === 'all' || ds === filter));

  const inner = Math.min(width, MAX_W + 64) - (width >= 900 ? 64 : 36);
  const cols = inner >= 1000 ? 6 : inner >= 760 ? 5 : inner >= 560 ? 4 : inner >= 400 ? 3 : 2;
  const gap = 10;
  const tileW = (inner - gap * (cols - 1)) / cols;
  const today = todayIso(new Date(now));

  return (
    <Screen kicker="Live floor plan" title="Floor" right={<LiveDot label="Synced" />}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 10 }}>
        {zones.map((z) => (
          <Chip key={z} label={z} active={zone === z} onPress={() => setZone(z)} count={z === 'All' ? s.tables.length : s.tables.filter((t) => t.location === z).length} />
        ))}
      </ScrollView>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 16 }}>
        <Chip label="Any status" active={filter === 'all'} onPress={() => setFilter('all')} color={C.text} />
        {(Object.keys(TABLE_META) as TableDisplayStatus[]).map((k) => (
          <Chip key={k} label={TABLE_META[k].label} color={TABLE_META[k].color} active={filter === k} onPress={() => setFilter(filter === k ? 'all' : k)} count={rows.filter((r) => r.ds === k).length} />
        ))}
      </ScrollView>

      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap }}>
        {shown.map(({ t, ds }) => {
          const meta = TABLE_META[ds];
          const res = s.reservations
            .filter((r) => r.tableId === t.id && r.date === today && ['confirmed', 'pending', 'arrived'].includes(r.status))
            .sort((a, b) => a.time.localeCompare(b.time))[0];
          const mins = minsSince(t.seatedAt, now);
          const hot = ds === 'occupied' && mins >= 60;
          return (
            <Glass key={t.id} style={{ width: tileW }} pad={12} accent={meta.color} onPress={() => router.push(`/table/${t.id}`)}>
              <Row style={{ justifyContent: 'space-between' }}>
                <T v="hud" color={C.dim}>
                  {t.location}
                </T>
                <Icon name={meta.icon as IconName} size={14} color={meta.color} />
              </Row>
              <T v="monoLg" style={{ marginTop: 8, fontSize: 28, textShadowColor: alpha(meta.color, 0.6), textShadowRadius: 14 }}>
                {t.number}
              </T>
              <Row gap={3} style={{ marginTop: 6 }}>
                {Array.from({ length: t.capacity }).map((_, i) => (
                  <View
                    key={i}
                    style={{
                      width: 7,
                      height: 7,
                      borderRadius: 2,
                      backgroundColor: i < (t.guests ?? 0) ? meta.color : 'transparent',
                      borderWidth: 1,
                      borderColor: i < (t.guests ?? 0) ? meta.color : C.lineHi,
                    }}
                  />
                ))}
              </Row>
              <View style={{ marginTop: 10, minHeight: 34 }}>
                <T v="small" color={meta.color} style={{ fontFamily: F.semi }}>
                  {meta.label}
                </T>
                <T v="hud" color={hot ? C.red : C.mute} style={{ letterSpacing: 0.6, marginTop: 2 }} numberOfLines={1}>
                  {ds === 'occupied' || ds === 'bill_pending'
                    ? `${t.guests} pax · ${dur(mins)}`
                    : res
                      ? `${time12(res.time)} · ${res.name.split(' ')[0]}`
                      : `${t.capacity} seats`}
                </T>
              </View>
            </Glass>
          );
        })}
      </View>
      {!shown.length ? (
        <View style={{ padding: 30, alignItems: 'center', borderRadius: R.lg, borderWidth: 1, borderColor: C.line, borderStyle: 'dashed' }}>
          <T color={C.dim}>No tables match these filters.</T>
        </View>
      ) : null}
    </Screen>
  );
}
