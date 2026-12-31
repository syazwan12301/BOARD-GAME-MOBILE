import type { StyleProp, ViewStyle } from 'react-native';
import { SceneView } from '../../../three/SceneView';
import { JellyScene, type Camera } from '../three/scene';

type Props = {
  bg: string; grid: boolean; camera?: Camera;
  style?: StyleProp<ViewStyle>;
  onReady: (scene: JellyScene) => void;
};

/** The soft-bodied cats, on their tray or on the bare page. */
export function JellyView({ bg, grid, camera, style, onReady }: Props) {
  return <SceneView bg={bg} make={(gl) => new JellyScene(gl, { bg, grid, camera })} onReady={onReady} style={style} />;
}
