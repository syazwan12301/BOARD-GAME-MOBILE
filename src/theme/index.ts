/** Papan design tokens. A bright kuih counter: jade, milk glaze, and two cats' coats. */
export const color = {
  table: '#D2ECDD', // app background
  ink: '#0E3B31', // text and line art
  inkSoft: '#48695F',
  paper: '#FCFBF5',
  line: '#BFDDCD',
  jade: '#A9DCC6', // game table
  pandan: '#0B5A47',
  mango: '#FFA81F', // player 0
  mangoDark: '#CF7600',
  coal: '#3A3E48', // player 1
  coalDark: '#23262E',
  sky: '#BFE0EA',
  leaf: '#C9E2A8',
  sand: '#F6DFA4',
  blush: '#F7C6C4',
  lilac: '#D5CDEB',
  clay: '#EFC3A0',
  salmon: '#FFAA9C', // fish: the second choice
  salmonDark: '#EF7F72',
  box: '#E3B27A', // cardboard
  boxLip: '#F0C993',
  boxIn: '#8C5C34',
  bell: '#FFD34D',
} as const;

export const font = {
  display: 'BagelFatOne_400Regular',
  body: 'Gabarito_500Medium',
  bold: 'Gabarito_700Bold',
} as const;

export const radius = { s: 12, m: 20, l: 28 } as const;
export const space = { xs: 4, s: 8, m: 16, l: 24, xl: 32 } as const;

export const playerColor = [
  { base: color.mango, dark: color.mangoDark, soft: '#FFE3AE', name: 'Oyen' },
  { base: color.coal, dark: color.coalDark, soft: '#CBD5DA', name: 'Tompok' },
] as const;
