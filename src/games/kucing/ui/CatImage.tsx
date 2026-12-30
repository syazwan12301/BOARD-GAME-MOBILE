import { Image } from 'react-native';
import type { Kind, Player } from '../types';

const src = {
  kitten0: require('../../../../assets/cats/kitten0.png'),
  kitten1: require('../../../../assets/cats/kitten1.png'),
  cat0: require('../../../../assets/cats/cat0.png'),
  cat1: require('../../../../assets/cats/cat1.png'),
};
/** Stills rendered from the same 3D scene (scripts/render-assets.mjs). */
export const CatImage = ({ owner, kind, size }: { owner: Player; kind: Kind; size: number }) => (
  <Image accessible={false} source={src[`${kind}${owner}`]} style={{ width: size, height: size }} resizeMode="contain" />
);
