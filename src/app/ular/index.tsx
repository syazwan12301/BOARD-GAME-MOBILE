import { router } from 'expo-router';
import { ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pop } from '../../components/Box';
import { Bubble } from '../../components/Bubble';
import { CatButton, FishButton } from '../../components/Button';
import { CatHead } from '../../components/cat/CatHead';
import { PawButton } from '../../components/PawButton';
import { Press } from '../../components/Press';
import { Toggle } from '../../components/Toggle';
import { Txt } from '../../components/Txt';
import { Wobble } from '../../components/Wobble';
import { newRace } from '../../games/ular/engine';
import { BLUSH, cloth, crew } from '../../games/ular/look';
import type { Seat } from '../../games/ular/types';
import { getStore, setStore, useStore, type Chair } from '../../lib/store';
import { color, font } from '../../theme';

const next: Record<Chair, Chair> = { bot: 'person', person: 'empty', empty: 'bot' };
const word: Record<Chair, string> = { bot: 'Bot', person: 'Player', empty: 'Empty' };

/** Four patches of the quilt, four kittens. Tap a patch to change who walks it. */
export default function Setup() {
  const inset = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const { mats, sixes, slid } = useStore();
  const page = Math.min(width, 620) - 32, side = Math.min((page - 20) / 2, (height - inset.top - inset.bottom - 380) / 2), cat = side * 0.62;
  const seated = mats.filter((c) => c !== 'empty').length;
  const start = () => {
    const s = getStore();
    setStore({ race: newRace(s.mats.filter((c): c is Seat => c !== 'empty'), s.sixes) });
    router.replace('/ular/play');
  };
  return (
    <View style={{ flex: 1, backgroundColor: BLUSH }}>
      <ScrollView contentContainerStyle={[styles.page, { paddingTop: inset.top + 4 }]} showsVerticalScrollIndicator={false} alwaysBounceVertical={false}>
        <View style={styles.top}>
          <PawButton icon="back" label="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
          <Wobble text="New race" size={40} c={color.paper} shade="#A8433F" style={{ flex: 1 }} />
        </View>
        <View style={styles.middle}>
          <Bubble at={0.3} style={{ marginBottom: 14 }}><Txt v="heading" style={{ textAlign: 'center' }}>{seated < 2 ? 'A race needs two of us.' : 'Who is racing? Tap a patch.'}</Txt></Bubble>
          <View style={[styles.quilt, { width: side * 2 + 20 }]}>
            {mats.map((c, i) => (
              <Press key={i} disabled={i === 0} onPress={() => setStore({ mats: mats.map((m, j) => (j === i ? next[m] : m)) })}
                accessibilityLabel={`${crew[i].name}: ${i ? word[c] : 'You'}`} accessibilityHint={i ? 'Changes who plays this cat' : undefined}
                style={[styles.patch, { width: side, height: side, backgroundColor: cloth[[2, 1, 3, 4][i]] }]}>
                <View style={styles.stitch} />
                <Txt maxFontSizeMultiplier={1} style={styles.number}>{i + 1}</Txt>
                <View style={styles.cat}><Pop up={c !== 'empty'} duck={cat * 0.5}><CatHead still coat={crew[i].coat} mood={c === 'empty' ? 'sleep' : c === 'bot' ? 'sly' : 'happy'} size={cat} /></Pop></View>
                <View style={[styles.tag, { backgroundColor: cloth[[2, 1, 3, 4][i]] }]}>
                  <Txt maxFontSizeMultiplier={1.1} c={!i || c === 'person' ? color.paper : color.ink} style={[styles.word, (!i || c === 'person') && { backgroundColor: color.pandan }, c === 'bot' && { backgroundColor: color.paper }]}>{i ? word[c] : 'You'}</Txt>
                </View>
              </Press>
            ))}
          </View>
          <View style={styles.sheet}>
            <View style={{ flex: 1 }}>
              <Txt maxFontSizeMultiplier={1.1} style={{ fontFamily: font.display, fontSize: 20, lineHeight: 26 }}>Six rolls again</Txt>
              <Txt style={{ fontSize: 15, lineHeight: 19 }}>House rule, not official</Txt>
            </View>
            <Toggle label="Six rolls again. A house rule" value={sixes} onChange={(v) => setStore({ sixes: v })} />
          </View>
        </View>
      </ScrollView>
      <View style={[styles.dock, { paddingBottom: inset.bottom + 12 }]}>
        <FishButton title={slid ? 'How to play' : 'Learn first'} style={{ flex: 1.22 }} onPress={() => router.push('/ular/learn')} />
        <View style={{ flex: 1.2, opacity: seated < 2 ? 0.45 : 1 }} pointerEvents={seated < 2 ? 'none' : 'auto'}><CatButton still title="Start" onPress={start} /></View>
      </View>
    </View>
  );
}
const styles = StyleSheet.create({
  page: { flexGrow: 1, paddingHorizontal: 16, paddingBottom: 8, width: '100%', maxWidth: 620, alignSelf: 'center' },
  top: { flexDirection: 'row', alignItems: 'center', gap: 16, height: 64 },
  middle: { flexGrow: 1, justifyContent: 'center' },
  quilt: { flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'center', padding: 8, gap: 4, borderRadius: 30, backgroundColor: '#D9635D' },
  patch: { borderRadius: 20, overflow: 'hidden', alignItems: 'center' },
  stitch: { position: 'absolute', left: 7, right: 7, top: 7, bottom: 7, borderRadius: 14, borderWidth: 2.5, borderStyle: 'dashed', borderColor: '#FFFFFF' },
  number: { position: 'absolute', left: 17, top: 13, fontFamily: font.display, fontSize: 25, lineHeight: 30 },
  cat: { position: 'absolute', bottom: 50, top: 0, left: 0, right: 0, overflow: 'hidden', alignItems: 'center', justifyContent: 'flex-end' },
  tag: { position: 'absolute', left: 10, right: 10, bottom: 10, height: 42, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  word: { fontFamily: font.display, fontSize: 18, lineHeight: 26, paddingHorizontal: 14, paddingVertical: 3, borderRadius: 14, overflow: 'hidden' },
  sheet: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 16, backgroundColor: color.paper, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 10 },
  dock: { flexDirection: 'row', alignItems: 'flex-end', gap: 12, paddingHorizontal: 16, paddingTop: 6, width: '100%', maxWidth: 620, alignSelf: 'center' },
});
