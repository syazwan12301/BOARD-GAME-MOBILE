/** Every cat in the app, drawn or 3D, wears one of these. */
export type Coat = {
  fur: string; dark: string; // main coat, markings
  muzzle: string; ear: string; eye: string;
  pattern: 'tabby' | 'tuxedo' | 'plain' | 'calico' | 'point';
};
export const coats = {
  oyen: { fur: '#FFB04A', dark: '#EE7F22', muzzle: '#FFF1DA', ear: '#FFB9AE', eye: '#5E9A45', pattern: 'tabby' },
  tompok: { fur: '#444857', dark: '#2F323E', muzzle: '#FBF7EF', ear: '#FFA9A2', eye: '#E9A22E', pattern: 'tuxedo' },
  putih: { fur: '#FFFCF4', dark: '#E6DDCB', muzzle: '#FFFCF4', ear: '#FFB9AE', eye: '#4C9FC4', pattern: 'plain' },
  kelabu: { fur: '#A9B2BF', dark: '#7D8796', muzzle: '#EEF1F4', ear: '#FFB9AE', eye: '#C99A2C', pattern: 'tabby' },
  belang: { fur: '#FFF6E6', dark: '#4A4440', muzzle: '#FFF6E6', ear: '#FFB9AE', eye: '#5E9A45', pattern: 'calico' },
  siam: { fur: '#F3E2C7', dark: '#7A5A48', muzzle: '#7A5A48', ear: '#B98674', eye: '#4C9FC4', pattern: 'point' },
} as const satisfies Record<string, Coat>;
export type CoatName = keyof typeof coats;
export const playerCoat = ['oyen', 'tompok'] as const;
