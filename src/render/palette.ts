import type { Tone } from '@/game/types';

/** Dark to light. The floor dithers between neighbours. */
export const RAMPS = {
  storm: [0x0b1428, 0x12233f, 0x1a3558, 0x274c74, 0x3a6a95, 0x6fa8c8],
  sun: [0x20131c, 0x352027, 0x523130, 0x74483a, 0x9c6a45, 0xd8a765],
  under: [0x140a22, 0x231238, 0x361b50, 0x4d2769, 0x6c3b88, 0xa56fbf],
  stone: [0x1a1a2e, 0x2c2c46, 0x45455f, 0x68687f, 0x9292a3, 0xc9c6cf],
  marble: [0x3a3550, 0x5d5674, 0x8a829b, 0xb5adbd, 0xdcd4d8, 0xfff8ee],
  gold: [0x3a2113, 0x6b3f1b, 0xa66b24, 0xd99a35, 0xf6c95c, 0xfff0ab],
  sky: [0x070614, 0x0c0a22, 0x141033, 0x1f1847, 0x32245f, 0x4c3579],
} as const;

export type RampName = keyof typeof RAMPS;

export const TONES: Record<Tone, number> = { storm: 0x62c9ff, sun: 0xffb03a, under: 0xc060ff, gold: 0xffe08a };
export const HOT: Record<Tone, number> = { storm: 0xe6f8ff, sun: 0xfff2c4, under: 0xf6deff, gold: 0xffffff };

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export const bayer = (x: number, y: number): number => (BAYER[(y & 3) * 4 + (x & 3)]! + 0.5) / 16;

/** Picks a ramp colour for a brightness of 0 to 1, dithered between steps. */
export function ramped(ramp: RampName, value: number, x: number, y: number): number {
  const colors = RAMPS[ramp];
  const scaled = Math.min(0.999, Math.max(0, value)) * (colors.length - 1);
  const base = Math.floor(scaled);
  return colors[base + (scaled - base > bayer(x, y) ? 1 : 0)]!;
}
