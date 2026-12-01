import { LinearGradient } from 'expo-linear-gradient';
import { router } from 'expo-router';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, TextInput, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNow, useStore } from '@/data/store';
import type { Staff } from '@/data/types';
import { ROLE_COLOR, ROLE_LABEL } from '@/roles';
import { C, F, R, alpha, glow, themed } from '@/theme';
import { Avatar, Btn, Hud, Icon, T, tap } from '@/ui/core';
import { ThemeToggle } from '@/ui/ThemeSwitch';
import { Backdrop, LiveDot } from '@/ui/viz';

const CODE_LEN = 6;
/** 9830010002 → "98300 10002" */
const pretty = (digits: string) => (digits.length > 5 ? `${digits.slice(0, 5)} ${digits.slice(5)}` : digits);
const digitsOf = (phone: string) => phone.replace(/\D/g, '').slice(-10);

type Sent = { staff: Staff; expiresAt: number; resendAt: number; demoCode: string };

export default function Login() {
  const { s, actions } = useStore();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const wide = width >= 820;

  const [phone, setPhone] = useState(''); // 10 digits
  const [sent, setSent] = useState<Sent | null>(null);
  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const now = useNow(1000);
  const codeRef = useRef<ComponentRef<typeof TextInput>>(null);

  const validPhone = /^[6-9]\d{9}$/.test(phone);

  const send = () => {
    tap();
    const res = actions.sendOtp(phone);
    if (!res.ok) return setError(res.error);
    setError(null);
    setCode('');
    setSent({ staff: res.staff, expiresAt: res.expiresAt, resendAt: res.resendAt, demoCode: res.demoCode });
  };

  const verify = (value: string) => {
    setBusy(true);
    // Small delay so the last digit is visible before the screen changes.
    setTimeout(() => {
      const res = actions.verifyOtp(phone, value);
      setBusy(false);
      if (!res.ok) {
        setError(res.error);
        setCode('');
        codeRef.current?.focus();
        return;
      }
      const who = s.staff.find((x) => x.id === res.id);
      router.replace(who?.role === 'kitchen' ? '/kitchen' : '/');
    }, 250);
  };

  const onCode = (v: string) => {
    const next = v.replace(/\D/g, '').slice(0, CODE_LEN);
    setCode(next);
    if (error) setError(null);
    if (next.length === CODE_LEN) verify(next);
  };

  useEffect(() => {
    if (sent) setTimeout(() => codeRef.current?.focus(), 150);
  }, [sent]);

  const resendIn = sent ? Math.max(0, Math.ceil((sent.resendAt - now) / 1000)) : 0;
  const expired = sent ? now > sent.expiresAt : false;

  const brand = (
    <View style={{ gap: 18, flex: wide ? 1 : undefined }}>
      <View style={st.logo}>
        <LinearGradient colors={[C.amber, C.magenta, C.violet]} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={st.logoInner}>
          <Icon name="zap" size={26} color={C.onAccent} />
        </LinearGradient>
      </View>
      <View>
        <T v="hud" color={C.cyan}>
          Saffron & Ember · Staff console
        </T>
        <T v="display" style={{ marginTop: 6, fontSize: wide ? 56 : 42, lineHeight: wide ? 60 : 46 }}>
          Ember{'\n'}
          <T v="display" color={C.cyan} style={{ fontSize: wide ? 56 : 42, lineHeight: wide ? 60 : 46 }}>
            OS
          </T>
        </T>
      </View>
      <T color={C.dim} style={{ maxWidth: 360 }}>
        Floor, orders, kitchen and billing — live, in one place.
      </T>
      <View style={{ flexDirection: 'row', gap: 18, alignItems: 'center' }}>
        <LiveDot label="All systems live" />
        <T v="hud" color={C.mute}>
          v0.1 · demo data
        </T>
      </View>
    </View>
  );

  const phoneStep = (
    <>
      <Hud>Sign in with your mobile</Hud>
      <T v="small" color={C.dim} style={{ marginBottom: 14 }}>
        We'll text a 6-digit code to the number on your staff profile.
      </T>
      <View style={[st.phoneRow, error ? { borderColor: alpha(C.red, 0.6) } : validPhone ? { borderColor: alpha(C.cyan, 0.6), boxShadow: glow(C.cyan, 0.25, 16) } : null]}>
        <View style={st.cc}>
          <T v="mono" color={C.dim}>
            +91
          </T>
        </View>
        <TextInput
          value={pretty(phone)}
          onChangeText={(v) => (setPhone(v.replace(/\D/g, '').slice(0, 10)), setError(null))}
          onSubmitEditing={() => validPhone && send()}
          placeholder="98300 10002"
          placeholderTextColor={C.mute}
          keyboardType="phone-pad"
          autoComplete="tel"
          textContentType="telephoneNumber"
          maxLength={11}
          accessibilityLabel="Mobile number"
          style={st.phoneInput}
        />
        {validPhone ? <Icon name="check-circle" size={18} color={C.mint} /> : null}
      </View>
      {error ? <ErrorLine text={error} /> : null}
      <View style={{ height: 16 }} />
      <Btn label="Send OTP" icon="message-square" onPress={send} disabled={!validPhone} full />

      <View style={{ height: 26 }} />
      <Hud color={C.violet} right={<T v="hud" color={C.mute}>tap to fill</T>}>
        Demo numbers
      </Hud>
      <View style={{ gap: 8 }}>
        {s.staff.filter((x) => x.active).map((x) => (
          <Pressable
            key={x.id}
            accessibilityLabel={`Use ${x.name}'s number`}
            onPress={() => (tap(), setPhone(digitsOf(x.phone)), setError(null))}
            style={({ pressed }) => [st.person, digitsOf(x.phone) === phone && { borderColor: alpha(C.cyan, 0.6) }, pressed && { transform: [{ scale: 0.98 }] }]}
          >
            <Avatar initials={x.initials} color={ROLE_COLOR[x.role]} size={34} />
            <View style={{ flex: 1 }}>
              <T v="h3" style={{ fontSize: 14.5 }}>
                {x.name}
              </T>
              <T v="mono" color={C.dim} style={{ fontSize: 12 }}>
                +91 {pretty(digitsOf(x.phone))}
              </T>
            </View>
            <View style={[st.role, { borderColor: alpha(ROLE_COLOR[x.role], 0.5), backgroundColor: alpha(ROLE_COLOR[x.role], 0.1) }]}>
              <T v="hud" color={ROLE_COLOR[x.role]} style={{ letterSpacing: 1, fontSize: 9.5 }}>
                {ROLE_LABEL[x.role]}
              </T>
            </View>
          </Pressable>
        ))}
      </View>
    </>
  );

  const codeStep = sent ? (
    <View>
      <Pressable onPress={() => (setSent(null), setCode(''), setError(null))} style={st.back}>
        <Icon name="chevron-left" size={16} color={C.dim} />
        <T v="small" color={C.dim}>
          Change number
        </T>
      </Pressable>
      <View style={{ alignItems: 'center' }}>
        <Avatar initials={sent.staff.initials} color={ROLE_COLOR[sent.staff.role]} size={64} />
        <T v="h2" style={{ marginTop: 12 }}>
          Hi, {sent.staff.name.split(' ')[0]}
        </T>
        <T v="small" color={C.dim} style={{ marginTop: 4, textAlign: 'center' }}>
          Enter the 6-digit code sent to{'\n'}
          <T v="small" color={C.text} style={{ fontFamily: F.mono }}>
            +91 {pretty(phone)}
          </T>
        </T>
      </View>

      {/* Six boxes with one invisible input on top: works with paste and SMS autofill. */}
      <Pressable onPress={() => codeRef.current?.focus()} style={st.codeRow}>
        {Array.from({ length: CODE_LEN }, (_, i) => {
          const ch = code[i];
          const active = i === code.length && !busy;
          return (
            <View key={i} style={[st.box, ch ? { borderColor: alpha(C.cyan, 0.55) } : null, active ? { borderColor: C.cyan, boxShadow: glow(C.cyan, 0.5, 14) } : null, error ? { borderColor: alpha(C.red, 0.6) } : null]}>
              <T v="h1" style={{ fontFamily: F.monoBold, fontSize: 24 }}>
                {ch ?? ''}
              </T>
            </View>
          );
        })}
        <TextInput
          ref={codeRef}
          value={code}
          onChangeText={onCode}
          keyboardType="number-pad"
          textContentType="oneTimeCode"
          autoComplete="sms-otp"
          maxLength={CODE_LEN}
          editable={!busy && !expired}
          accessibilityLabel="One-time code"
          caretHidden
          style={st.hiddenInput}
        />
      </Pressable>

      {error ? <ErrorLine text={error} center /> : null}
      {expired ? <ErrorLine text="Code expired. Send a new one." center /> : null}

      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 18 }}>
        <T v="hud" color={C.mute}>
          {expired ? 'Expired' : `Valid ${Math.max(0, Math.ceil((sent.expiresAt - now) / 60_000))} min`}
        </T>
        {resendIn > 0 ? (
          <T v="small" color={C.mute}>
            Resend in 0:{String(resendIn).padStart(2, '0')}
          </T>
        ) : (
          <Pressable onPress={send} accessibilityRole="button">
            <T v="small" color={C.cyan} style={{ fontFamily: F.semi }}>
              Resend code
            </T>
          </Pressable>
        )}
      </View>

      <View style={{ height: 18 }} />
      <Btn label={busy ? 'Checking…' : 'Verify & sign in'} icon="log-in" onPress={() => verify(code)} disabled={code.length < CODE_LEN || busy || expired} full />

      <View style={st.demo}>
        <Icon name="info" size={15} color={C.amber} />
        <T v="small" color={C.dim} style={{ flex: 1 }}>
          Demo — SMS isn't connected yet. Your code is{' '}
          <T v="small" color={C.amber} style={{ fontFamily: F.monoBold, letterSpacing: 2 }}>
            {sent.demoCode}
          </T>
        </T>
      </View>
    </View>
  ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Backdrop />
      <View style={{ position: 'absolute', top: insets.top + 14, right: 18, zIndex: 5 }}>
        <ThemeToggle />
      </View>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={[st.wrap, { paddingTop: insets.top + 40, paddingBottom: insets.bottom + 40 }, wide && { flexDirection: 'row', alignItems: 'center', gap: 64 }]}
      >
        {brand}
        <View style={[st.panel, wide && { width: 420 }]}>{sent ? codeStep : phoneStep}</View>
      </ScrollView>
    </View>
  );
}

function ErrorLine({ text, center }: { text: string; center?: boolean }) {
  return (
    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center', marginTop: 10, justifyContent: center ? 'center' : 'flex-start' }}>
      <Icon name="alert-circle" size={14} color={C.red} />
      <T v="small" color={C.red}>
        {text}
      </T>
    </View>
  );
}

const st = themed(() => ({
  wrap: { flexGrow: 1, paddingHorizontal: 22, gap: 36, maxWidth: 1000, width: '100%', alignSelf: 'center', justifyContent: 'center' },
  logo: { width: 60, height: 60, borderRadius: 18, padding: 1, boxShadow: glow(C.magenta, 0.5, 34) },
  logoInner: { flex: 1, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  panel: { backgroundColor: C.glass, borderRadius: R.xl, borderWidth: 1, borderColor: C.line, padding: 20, backdropFilter: 'blur(18px)' } as object,
  phoneRow: { flexDirection: 'row', alignItems: 'center', gap: 10, height: 56, borderRadius: R.md, borderWidth: 1, borderColor: C.lineHi, backgroundColor: C.soft, paddingRight: 14 },
  cc: { height: '100%', paddingHorizontal: 14, justifyContent: 'center', borderRightWidth: 1, borderColor: C.line },
  phoneInput: { flex: 1, height: '100%', color: C.text, fontFamily: F.mono, fontSize: 18, letterSpacing: 1, outlineStyle: 'none' } as object,
  person: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 10, borderRadius: R.md, borderWidth: 1, borderColor: C.line, backgroundColor: C.soft },
  role: { borderWidth: 1, borderRadius: R.pill, paddingHorizontal: 9, height: 22, justifyContent: 'center' },
  back: { alignSelf: 'flex-start', flexDirection: 'row', gap: 6, alignItems: 'center', marginBottom: 14 },
  codeRow: { flexDirection: 'row', justifyContent: 'center', gap: 8, marginTop: 24, position: 'relative' },
  box: { flex: 1, maxWidth: 52, height: 56, borderRadius: 14, borderWidth: 1, borderColor: C.lineHi, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  hiddenInput: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, opacity: 0, color: 'transparent', outlineStyle: 'none' } as object,
  demo: { flexDirection: 'row', gap: 10, alignItems: 'center', marginTop: 18, padding: 12, borderRadius: R.md, borderWidth: 1, borderColor: alpha(C.amber, 0.35), backgroundColor: alpha(C.amber, 0.08) },
}));
