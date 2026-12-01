import { useStore } from '../data/store';
import { C, type ThemePref } from '../theme';
import { IconBtn, Segmented, tap } from './core';

/** Round sun/moon button that flips between dark and light. */
export function ThemeToggle() {
  const { theme } = useStore();
  const light = theme.mode === 'light';
  return (
    <IconBtn
      icon={light ? 'moon' : 'sun'}
      color={light ? C.violet : C.amber}
      label={light ? 'Switch to dark mode' : 'Switch to light mode'}
      onPress={() => (tap(), theme.setPref(light ? 'dark' : 'light'))}
    />
  );
}

/** System / Dark / Light picker for settings. */
export function ThemePicker() {
  const { theme } = useStore();
  return (
    <Segmented<ThemePref>
      value={theme.pref}
      onChange={(p) => (tap(), theme.setPref(p))}
      options={[
        { key: 'system', label: 'System' },
        { key: 'dark', label: 'Dark' },
        { key: 'light', label: 'Light' },
      ]}
    />
  );
}
