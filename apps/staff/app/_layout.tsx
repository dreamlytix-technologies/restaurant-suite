import { JetBrainsMono_500Medium, JetBrainsMono_700Bold } from '@expo-google-fonts/jetbrains-mono';
import { SpaceGrotesk_400Regular, SpaceGrotesk_500Medium, SpaceGrotesk_600SemiBold, SpaceGrotesk_700Bold, useFonts } from '@expo-google-fonts/space-grotesk';
import Feather from '@expo/vector-icons/Feather';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StoreProvider, useStore } from '@/data/store';
import { C } from '@/theme';
import { Toasts } from '@/ui/Screen';

function Root() {
  const { me, theme } = useStore();
  const base = theme.mode === 'light' ? DefaultTheme : DarkTheme;
  const navTheme = { ...base, colors: { ...base.colors, background: 'transparent', card: C.bg, primary: C.cyan, text: C.text, border: C.line } };
  return (
    <ThemeProvider value={navTheme}>
    <StatusBar style={theme.mode === 'light' ? 'dark' : 'light'} />
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: C.bg }, animation: 'fade_from_bottom' }}>
        <Stack.Protected guard={!me}>
          <Stack.Screen name="login" />
        </Stack.Protected>
        <Stack.Protected guard={!!me}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="table/[id]" />
          <Stack.Screen name="order/new" />
          <Stack.Screen name="order/[id]" />
          <Stack.Screen name="bill/[tableId]" />
          <Stack.Screen name="tokens" />
          <Stack.Screen name="reports" />
          <Stack.Screen name="staff" />
          <Stack.Screen name="menu" />
        </Stack.Protected>
      </Stack>
      <Toasts />
    </View>
    </ThemeProvider>
  );
}

export default function Layout() {
  const [loaded] = useFonts({
    SpaceGrotesk_400Regular,
    SpaceGrotesk_500Medium,
    SpaceGrotesk_600SemiBold,
    SpaceGrotesk_700Bold,
    JetBrainsMono_500Medium,
    JetBrainsMono_700Bold,
    ...Feather.font,
  });
  if (!loaded) return <View style={{ flex: 1, backgroundColor: C.bg }} />;
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <Root />
      </StoreProvider>
    </SafeAreaProvider>
  );
}
