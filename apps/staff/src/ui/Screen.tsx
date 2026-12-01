import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../data/store';
import { C, R, alpha, glow, themed } from '../theme';
import { Icon, IconBtn, T } from './core';
import { Backdrop } from './viz';

export const MAX_W = 1180;

/** Page shell: header (kicker + title + actions), scrollable body sized for the floating tab bar. */
export function Screen({
  kicker,
  title,
  right,
  back,
  children,
  footer,
  scroll = true,
}: {
  kicker?: string;
  title: string;
  right?: ReactNode;
  back?: boolean;
  children: ReactNode;
  footer?: ReactNode;
  scroll?: boolean;
}) {
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const padX = width >= 900 ? 32 : 18;
  const header = (
    <View style={[st.header, { paddingTop: insets.top + 14, paddingHorizontal: padX }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
        {back ? <IconBtn icon="arrow-left" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} /> : null}
        <View style={{ flex: 1 }}>
          {kicker ? (
            <T v="hud" color={C.cyan} style={{ marginBottom: 2 }}>
              {kicker}
            </T>
          ) : null}
          <T v="h1" numberOfLines={1}>
            {title}
          </T>
        </View>
      </View>
      {right ? <View style={{ flexDirection: 'row', gap: 8, alignItems: 'center' }}>{right}</View> : null}
    </View>
  );
  const bottomPad = (footer ? 110 : 120) + insets.bottom;
  const body = scroll ? (
    <ScrollView contentContainerStyle={{ paddingHorizontal: padX, paddingBottom: bottomPad, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }} showsVerticalScrollIndicator={false}>
      {children}
    </ScrollView>
  ) : (
    <View style={{ flex: 1, paddingHorizontal: padX, width: '100%', maxWidth: MAX_W, alignSelf: 'center' }}>{children}</View>
  );
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: C.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Backdrop />
      <View style={{ width: '100%', maxWidth: MAX_W + padX * 2, alignSelf: 'center' }}>{header}</View>
      {body}
      {footer ? <View style={[st.footer, { paddingBottom: insets.bottom + 14, paddingHorizontal: padX }]}>{footer}</View> : null}
    </KeyboardAvoidingView>
  );
}

/** Bottom sheet with a glass panel. */
export function Sheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  const insets = useSafeAreaInsets();
  // Unmount when closed: react-native-web can leave a closing Modal mounted if its screen is navigated away mid-animation.
  if (!open) return null;
  return (
    <Modal visible transparent animationType="slide" onRequestClose={onClose}>
      <Pressable accessibilityLabel="Close" style={st.scrim} onPress={onClose} />
      <View style={[st.sheet, { paddingBottom: insets.bottom + 20 }]}>
        <View style={st.grabber} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <T v="h2">{title}</T>
          <IconBtn icon="x" label="Close" onPress={onClose} />
        </View>
        <ScrollView style={{ maxHeight: 560 }} showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      </View>
    </Modal>
  );
}

const TONE = {
  get info() { return C.cyan; },
  get ok() { return C.mint; },
  get warn() { return C.amber; },
  get error() { return C.red; },
};
const TONE_ICON = { info: 'info', ok: 'check-circle', warn: 'alert-triangle', error: 'alert-octagon' } as const;

export function Toasts() {
  const { s } = useStore();
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="none" style={[st.toastWrap, { top: insets.top + 12 }]}>
      {s.toasts.map((t) => (
        <View key={t.id} style={[st.toast, { borderColor: alpha(TONE[t.tone], 0.5), boxShadow: glow(TONE[t.tone], 0.3, 26) }]}>
          <Icon name={TONE_ICON[t.tone]} size={18} color={TONE[t.tone]} />
          <View style={{ flex: 1 }}>
            <T v="h3" style={{ fontSize: 14 }}>
              {t.title}
            </T>
            {t.body ? (
              <T v="small" color={C.dim}>
                {t.body}
              </T>
            ) : null}
          </View>
        </View>
      ))}
    </View>
  );
}

const st = themed(() => ({
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 18, gap: 12 },
  footer: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 14, backgroundColor: C.bar, borderTopWidth: 1, borderColor: C.line, backdropFilter: 'blur(16px)' } as object,
  scrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: C.scrim },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxWidth: 640,
    alignSelf: 'center',
    width: '100%',
    backgroundColor: C.surface,
    borderTopLeftRadius: R.xl,
    borderTopRightRadius: R.xl,
    borderWidth: 1,
    borderColor: C.lineHi,
    padding: 20,
    boxShadow: glow(C.cyan, 0.12, 40),
  },
  grabber: { width: 44, height: 4, borderRadius: 2, backgroundColor: C.lineHi, alignSelf: 'center', marginBottom: 14 },
  toastWrap: { position: 'absolute', left: 16, right: 16, alignItems: 'center', gap: 8, zIndex: 100 },
  toast: { flexDirection: 'row', alignItems: 'center', gap: 12, width: '100%', maxWidth: 440, padding: 14, borderRadius: R.md, borderWidth: 1, backgroundColor: C.surface },
}));
