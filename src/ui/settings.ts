import { reactive, watch } from 'vue';

export interface Settings {
  sfx: number;
  music: number;
  /** Less shake, flash, zoom and waving text. */
  calm: boolean;
}

const KEY = 'pantheon-pinball:settings';

function load(): Settings {
  const defaults: Settings = { sfx: 0.8, music: 0.6, calm: window.matchMedia('(prefers-reduced-motion: reduce)').matches };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Record<keyof Settings, unknown>>;
    return {
      sfx: typeof saved.sfx === 'number' ? saved.sfx : defaults.sfx,
      music: typeof saved.music === 'number' ? saved.music : defaults.music,
      calm: typeof saved.calm === 'boolean' ? saved.calm : defaults.calm,
    };
  } catch {
    return defaults;
  }
}

/** Player settings, kept on this device. `apply` runs now and after every change. */
export function useSettings(apply: (settings: Settings) => void): Settings {
  const settings = reactive(load());
  watch(
    settings,
    (value) => {
      apply(value);
      try {
        localStorage.setItem(KEY, JSON.stringify(value));
      } catch {
        // Blocked storage only means the choice is not remembered.
      }
    },
    { immediate: true },
  );
  return settings;
}
