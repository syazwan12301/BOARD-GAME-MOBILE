/** Papan design tokens. A bright kuih counter: jade, milk glaze, and two jelly flavours. */
export const color = {
  table: '#E6F3EB', // app background
  ink: '#0E3B31', // text and line art
  inkSoft: '#48695F',
  paper: '#FCFBF5',
  line: '#C3DCCF',
  jade: '#A9DCC6', // game table
  pandan: '#0B5A47',
  mango: '#FFA81F', // player 0
  mangoDark: '#CF7600',
  pea: '#4C7DF5', // player 1, blue pea flower
  peaDark: '#2747AE',
  sky: '#BFE0EA',
  leaf: '#C9E2A8',
  sand: '#F6DFA4',
  blush: '#F7C6C4',
  lilac: '#D5CDEB',
  clay: '#EFC3A0',
} as const;

export const font = {
  display: 'BagelFatOne_400Regular',
  body: 'Gabarito_500Medium',
  bold: 'Gabarito_700Bold',
} as const;

export const radius = { s: 12, m: 20, l: 28 } as const;
export const space = { xs: 4, s: 8, m: 16, l: 24, xl: 32 } as const;

export const playerColor = [
  { base: color.mango, dark: color.mangoDark, soft: '#FFE3AE', name: 'Mango' },
  { base: color.pea, dark: color.peaDark, soft: '#CFDDFF', name: 'Blue Pea' },
] as const;
