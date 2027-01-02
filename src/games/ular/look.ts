import type { CoatName } from '../../components/cat/coats';

export const ULAR_NAME = 'Ular Tangga';
/** The table under the quilt, and the quilt's own cloths. */
export const BLUSH = '#F7C6C4', THREAD = '#C2504B';
export const cloth = ['#FFF6E3', '#BFE3CF', '#FBE09A', '#BEDDF0', '#FFD3BF'] as const;
export const crew: readonly { coat: CoatName; name: string }[] = [
  { coat: 'oyen', name: 'Oyen' }, { coat: 'tompok', name: 'Tompok' }, { coat: 'putih', name: 'Putih' }, { coat: 'kelabu', name: 'Kelabu' },
];
