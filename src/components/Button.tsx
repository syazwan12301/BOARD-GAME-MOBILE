import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { color } from '../theme';
import { Press } from './Press';
import { Txt } from './Txt';

const kinds = {
  primary: { bg: color.mango, edge: color.mangoDark, fg: color.ink },
  plain: { bg: color.paper, edge: color.line, fg: color.ink },
  deep: { bg: color.pandan, edge: '#063B2E', fg: color.paper },
} as const;

export function Button({ title, onPress, kind = 'primary', style }: {
  title: string; onPress: () => void; kind?: keyof typeof kinds; style?: StyleProp<ViewStyle>;
}) {
  const k = kinds[kind];
  return (
    <Press onPress={onPress} accessibilityLabel={title} wrapStyle={style}
      style={[styles.btn, { backgroundColor: k.bg, borderBottomColor: k.edge }]}>
      <Txt v="heading" c={k.fg} numberOfLines={1}>{title}</Txt>
    </Press>
  );
}
const styles = StyleSheet.create({
  btn: { minHeight: 56, borderRadius: 18, borderBottomWidth: 5, paddingHorizontal: 22, alignItems: 'center', justifyContent: 'center' },
});
