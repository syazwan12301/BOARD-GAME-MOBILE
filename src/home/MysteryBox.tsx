import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Box, Pop } from '../components/Box';
import { CatHead } from '../components/cat/CatHead';
import { Press } from '../components/Press';
import { Txt } from '../components/Txt';
import { play } from '../lib/feedback';
import { color, font } from '../theme';
import type { ComingSoonGame } from './games';

/** A game that is not out yet: still boxed, with a cat already living in it. Tap and it jumps out. */
export function MysteryBox({ game, width, index }: { game: ComingSoonGame; width: number; index: number }) {
  const { title, tint, Art, cat } = game;
  const [out, setOut] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(t.current), []);
  const poke = () => {
    clearTimeout(t.current);
    play('meow'); setOut(true);
    t.current = setTimeout(() => setOut(false), 1500);
  };
  const head = width * 0.5;
  return (
    <Press quiet onPress={poke} accessibilityLabel={`${title}, coming soon`} accessibilityHint="Wakes the cat in the box" wrapStyle={{ width }}>
      <Box peek={head * 0.7} inside={
        <View style={{ flex: 1, alignItems: index % 2 ? 'flex-end' : 'flex-start', paddingHorizontal: width * 0.1 }}>
          <Pop up={out} duck={head * 0.13} style={{ marginBottom: 30 }}><CatHead still coat={cat} mood={out ? 'happy' : 'look'} size={head} /></Pop>
        </View>
      }>
        <View style={[styles.label, { backgroundColor: tint, height: width * 0.56, transform: [{ rotate: index % 2 ? '1.4deg' : '-1.6deg' }] }]}>
          <Art width="100%" height="100%" />
        </View>
        <View style={styles.name}><Txt numberOfLines={2} style={{ fontFamily: font.display, fontSize: 19, lineHeight: 23, textAlign: 'center' }}>{title}</Txt></View>
      </Box>
    </Press>
  );
}
const styles = StyleSheet.create({
  label: { marginHorizontal: 10, borderRadius: 10, overflow: 'hidden', borderWidth: 4, borderColor: color.paper },
  name: { minHeight: 60, paddingHorizontal: 8, paddingVertical: 6, justifyContent: 'center' },
});
