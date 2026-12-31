import type { CoatName } from '../../components/cat/coats';
import type { Tint } from './types';

export const PEACH = '#BFE3EE';
export const crew: readonly { coat: CoatName; name: string }[] = [
  { coat: 'oyen', name: 'Oyen' }, { coat: 'tompok', name: 'Tompok' }, { coat: 'putih', name: 'Putih' }, { coat: 'kelabu', name: 'Kelabu' },
];
export const tints: Record<Tint, { name: string; base: string; soft: string }> = {
  0: { name: 'Light green', base: '#C3DF94', soft: '#E6F3C6' },
  1: { name: 'Dark green', base: '#52937A', soft: '#C9E6D8' },
  2: { name: 'Gold', base: '#D9A75B', soft: '#F8E3BE' },
};
