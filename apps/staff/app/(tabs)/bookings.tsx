import { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { RESERVATION_TRANSITIONS, type ReservationStatus } from '@restaurant-os/shared/constants';
import { todayIso, useAct, useStore } from '@/data/store';
import type { Reservation } from '@/data/types';
import { time12 } from '@/format';
import { C, F, R, RES_META, alpha, glow, themed } from '@/theme';
import { Btn, Chip, Empty, Glass, Hud, Icon, Pill, Row, Stepper, T, tap, type IconName } from '@/ui/core';
import { Screen, Sheet } from '@/ui/Screen';

const SOURCE_ICON: Record<Reservation['source'], IconName> = { website: 'globe', phone: 'phone', 'walk-in': 'log-in' };
const SLOTS = ['12:00', '12:30', '13:00', '13:30', '14:00', '14:30', '19:00', '19:30', '20:00', '20:30', '21:00', '21:30', '22:00'];

export default function Bookings() {
  const { s, actions, can } = useStore();
  const act = useAct();
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => new Date(Date.now() + i * 86_400_000)), []);
  const [day, setDay] = useState(todayIso());
  const [show, setShow] = useState<'active' | 'all'>('active');
  const [open, setOpen] = useState(false);
  const manage = can('reservations:manage');

  const list = s.reservations
    .filter((r) => r.date === day && (show === 'all' || ['pending', 'confirmed', 'arrived', 'seated'].includes(r.status)))
    .sort((a, b) => a.time.localeCompare(b.time));
  const covers = list.filter((r) => !['cancelled', 'no_show'].includes(r.status)).reduce((a, r) => a + r.guests, 0);

  const move = (r: Reservation, to: ReservationStatus) => act(actions.setReservationStatus(r.id, to), `${r.name} → ${RES_META[to].label}`);
  const seat = (r: Reservation) => {
    if (!r.tableId) return act({ ok: false, error: 'Assign a table first' });
    return act(actions.seatTable(r.tableId, r.guests, r.id), `${r.name} seated`, s.tables.find((t) => t.id === r.tableId)?.number);
  };

  return (
    <Screen kicker={`${list.length} bookings · ${covers} covers`} title="Bookings" right={manage ? <Btn small icon="plus" label="Book" onPress={() => setOpen(true)} /> : undefined}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingBottom: 14 }}>
        {days.map((d, i) => {
          const iso = todayIso(d);
          const on = iso === day;
          const n = s.reservations.filter((r) => r.date === iso && !['cancelled', 'no_show'].includes(r.status)).length;
          return (
            <Pressable key={iso} onPress={() => (tap(), setDay(iso))} style={[st.day, on && st.dayOn]}>
              <T v="hud" color={on ? C.onAccent : C.dim} style={{ letterSpacing: 1 }}>
                {i === 0 ? 'Today' : d.toLocaleDateString('en-IN', { weekday: 'short' })}
              </T>
              <T v="h2" color={on ? C.onAccent : C.text} style={{ fontFamily: F.monoBold }}>
                {d.getDate()}
              </T>
              <View style={[st.dayDot, { backgroundColor: n ? (on ? C.onAccent : C.cyan) : 'transparent' }]} />
            </Pressable>
          );
        })}
      </ScrollView>
      <Row gap={8} style={{ marginBottom: 14 }}>
        <Chip label="Active" active={show === 'active'} onPress={() => setShow('active')} />
        <Chip label="Everything" active={show === 'all'} onPress={() => setShow('all')} />
      </Row>

      <View>
        {list.map((r, i) => {
          const meta = RES_META[r.status];
          const t = s.tables.find((x) => x.id === r.tableId);
          const isToday = r.date === todayIso();
          // arrival / seating / no-show only make sense on the day itself
          const next = RESERVATION_TRANSITIONS[r.status].filter((x) => isToday || x === 'cancelled' || x === 'confirmed');
          return (
            <Row key={r.id} gap={14} style={{ alignItems: 'stretch' }}>
              <View style={{ width: 56, alignItems: 'flex-end', paddingTop: 16 }}>
                <T v="mono" style={{ fontFamily: F.monoBold }}>
                  {time12(r.time).split(' ')[0]}
                </T>
                <T v="hud" color={C.mute}>
                  {time12(r.time).split(' ')[1]}
                </T>
              </View>
              <View style={{ alignItems: 'center', width: 12 }}>
                <View style={{ width: 2, height: 18, backgroundColor: i ? C.line : 'transparent' }} />
                <View style={{ width: 12, height: 12, borderRadius: 6, borderWidth: 2, borderColor: meta.color, backgroundColor: C.bg, boxShadow: glow(meta.color, 0.7, 8) }} />
                <View style={{ width: 2, flex: 1, backgroundColor: i < list.length - 1 ? C.line : 'transparent' }} />
              </View>
              <Glass style={{ flex: 1, marginBottom: 12 }} pad={14} accent={r.status === 'arrived' ? C.violet : undefined}>
                <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
                  <View style={{ flex: 1 }}>
                    <T v="h3">{r.name}</T>
                    <Row gap={8} style={{ marginTop: 4 }} wrap>
                      <Icon name="users" size={12} color={C.dim} />
                      <T v="small" color={C.dim}>
                        {r.guests}
                      </T>
                      <Icon name="grid" size={12} color={C.dim} />
                      <T v="small" color={C.dim}>
                        {t?.number ?? '—'}
                      </T>
                      <Icon name={SOURCE_ICON[r.source]} size={12} color={C.dim} />
                      <T v="hud" color={C.mute} style={{ letterSpacing: 0.4 }}>
                        {r.code}
                      </T>
                    </Row>
                  </View>
                  <Pill label={meta.label} color={meta.color} />
                </Row>
                {r.note ? (
                  <T v="small" color={C.amber} style={{ marginTop: 8 }}>
                    ✦ {r.note}
                  </T>
                ) : null}
                {manage && next.length ? (
                  <Row gap={8} wrap style={{ marginTop: 12 }}>
                    {next.includes('arrived') ? <Btn small kind="ghost" icon="log-in" label="Arrived" onPress={() => move(r, 'arrived')} /> : null}
                    {next.includes('seated') ? <Btn small icon="check" label="Seat" onPress={() => seat(r)} /> : null}
                    {next.includes('confirmed') ? <Btn small icon="check" label="Confirm" onPress={() => move(r, 'confirmed')} /> : null}
                    {next.includes('no_show') ? <Btn small kind="ghost" icon="user-x" label="No-show" onPress={() => move(r, 'no_show')} /> : null}
                    {next.includes('cancelled') ? <Btn small kind="ghost" icon="x" label="Cancel" onPress={() => move(r, 'cancelled')} /> : null}
                  </Row>
                ) : null}
              </Glass>
            </Row>
          );
        })}
      </View>
      {!list.length ? <Empty icon="calendar" title="No bookings" body="Website and phone bookings for this day show up here live." /> : null}

      <NewBooking open={open} onClose={() => setOpen(false)} date={day} />
    </Screen>
  );
}

function NewBooking({ open, onClose, date }: { open: boolean; onClose: () => void; date: string }) {
  const { s, actions } = useStore();
  const act = useAct();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [guests, setGuests] = useState(2);
  const [time, setTime] = useState('20:00');
  const [tableId, setTableId] = useState<string | undefined>();
  const [note, setNote] = useState('');
  const fits = s.tables.filter((t) => t.capacity >= guests && t.status !== 'maintenance');
  const valid = name.trim().length >= 2 && /^\d{10}$/.test(phone.replace(/\D/g, '').slice(-10)) && !!tableId;

  const save = () => {
    const res = actions.addReservation({ name: name.trim(), phone: `+91${phone.replace(/\D/g, '').slice(-10)}`, guests, date, time, tableId, source: 'phone', note: note.trim() || undefined });
    if (act(res, 'Booking confirmed', `${name.trim()} · ${time12(time)}`)) {
      setName('');
      setPhone('');
      setNote('');
      setTableId(undefined);
      onClose();
    }
  };

  return (
    <Sheet open={open} onClose={onClose} title="New booking">
      <Hud>Guest</Hud>
      <TextInput value={name} onChangeText={setName} placeholder="Full name" placeholderTextColor={C.mute} style={st.input} />
      <TextInput value={phone} onChangeText={setPhone} placeholder="Mobile (10 digits)" keyboardType="phone-pad" placeholderTextColor={C.mute} style={[st.input, { marginTop: 10 }]} />
      <Row style={{ justifyContent: 'space-between', marginVertical: 18 }}>
        <T v="h3">Party size</T>
        <Stepper value={guests} onChange={(v) => (setGuests(v), setTableId(undefined))} min={1} max={12} />
      </Row>
      <Hud>Time</Hud>
      <Row gap={8} wrap>
        {SLOTS.map((x) => (
          <Chip key={x} label={time12(x)} active={x === time} onPress={() => setTime(x)} />
        ))}
      </Row>
      <View style={{ height: 18 }} />
      <Hud right={<T v="hud" color={C.mute}>{fits.length} fit</T>}>Table</Hud>
      <Row gap={8} wrap>
        {fits.map((t) => (
          <Chip key={t.id} label={`${t.number} · ${t.capacity}`} color={C.violet} active={t.id === tableId} onPress={() => setTableId(t.id)} />
        ))}
      </Row>
      <TextInput value={note} onChangeText={setNote} placeholder="Note (optional)" placeholderTextColor={C.mute} style={[st.input, { marginTop: 18 }]} />
      <T v="small" color={C.mute} style={{ marginVertical: 12 }}>
        Double-booking guard: the same table can't be held twice within a 90-minute turn + 15-minute reset.
      </T>
      <Btn label="Confirm booking" icon="check" onPress={save} disabled={!valid} full />
    </Sheet>
  );
}

const st = themed(() => ({
  day: { width: 58, height: 76, borderRadius: R.md, borderWidth: 1, borderColor: C.line, backgroundColor: C.glass, alignItems: 'center', justifyContent: 'center', gap: 2 },
  dayOn: { backgroundColor: C.cyan, borderColor: C.cyan, boxShadow: glow(C.cyan, 0.55, 20) },
  dayDot: { width: 5, height: 5, borderRadius: 3, marginTop: 2 },
  input: { height: 48, borderRadius: R.md, borderWidth: 1, borderColor: C.line, backgroundColor: C.soft, paddingHorizontal: 14, color: C.text, fontFamily: F.regular, fontSize: 15, outlineStyle: 'none' } as object,
}));
