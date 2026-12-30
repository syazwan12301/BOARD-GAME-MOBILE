import { Text, type TextProps } from 'react-native';
import { color, font } from '../theme';

type Variant = 'hero' | 'title' | 'heading' | 'body' | 'label';
const styles = {
  hero: { fontFamily: font.display, fontSize: 50, lineHeight: 62 },
  title: { fontFamily: font.display, fontSize: 32, lineHeight: 38 },
  heading: { fontFamily: font.bold, fontSize: 20, lineHeight: 25 },
  body: { fontFamily: font.body, fontSize: 17, lineHeight: 24 },
  label: { fontFamily: font.bold, fontSize: 15, lineHeight: 19 },
} as const;

export function Txt({ v = 'body', c = color.ink, style, ...rest }: TextProps & { v?: Variant; c?: string }) {
  return <Text maxFontSizeMultiplier={1.3} {...rest} style={[styles[v], { color: c }, style]} />;
}
