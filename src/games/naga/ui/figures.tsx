import type { ReactNode } from 'react';
import { Image, StyleSheet, View } from 'react-native';
import { Txt } from '../../../components/Txt';
import { font } from '../../../theme';
import { dragons, paths } from '../cards';
import type { Bit } from '../describe';
import type { IconName } from '../icons';
import { Card } from './Cards';
import { Plank } from './frames';
import { Bits, Icon } from './Icon';
import { night } from './night';

/** A line of the rules in pictures: a sign, what it is called, and what it costs or gives. */
function Line({ icon, title, bits }: { icon: IconName; title: string; bits?: Bit[] }) {
  return <Plank r={14} style={{ minWidth: 150 }} inside={styles.line}><Icon name={icon} size={34} /><Txt maxFontSizeMultiplier={1.1} c={night.parch} style={{ flex: 1, fontFamily: font.display, fontSize: 19, lineHeight: 24 }}>{title}</Txt>{bits && <Bits bits={bits} size={24} c={night.giltLight} />}</Plank>;
}
const Lines = ({ children }: { children: ReactNode }) => <View style={styles.lines}>{children}</View>;
const Cards = ({ children }: { children: ReactNode }) => <View style={styles.cards}>{children}</View>;
const I = (icon: IconName): Bit => ({ icon });
const find = (ok: (d: (typeof dragons)[number]) => boolean) => dragons.find(ok)!.id;
const walker = find((d) => d.size === 'large' && d.when === 'walk' && d.points > 2), baby = find((d) => d.size === 'hatchling' && d.food === 3), sleeper = find((d) => d.when === 'round' && d.size === 'medium');

export const figures: { Art: () => ReactNode; label: string }[] = [
  { label: 'A hill with three caves full of dragons', Art: () => <Image source={require('../../../../assets/naga/hero.jpg')} resizeMode="contain" style={{ width: '100%', height: '100%' }} /> },
  { label: 'Excavate, entice or explore: 1 coin each', Art: () => <Lines><Line icon="cave" title="Excavate" bits={[I('coin')]} /><Line icon="dragon" title="Entice" bits={[I('coin')]} /><Line icon="walk" title="Explore" bits={[I('coin')]} /></Lines> },
  { label: 'Two cave cards. The second space is free, the third costs 1 egg and the fourth 2 eggs', Art: () => <Cards><Card of="cave" id={3} width={104} /><View style={{ gap: 8 }}><Line icon="cave" title="2nd" bits={['0']} /><Line icon="cave" title="3rd" bits={[I('egg')]} /><Line icon="cave" title="4th" bits={[I('egg'), I('egg')]} /></View></Cards> },
  { label: 'A dragon card: its cost on the left, its points on the right, its caves and its ability below', Art: () => <Cards><Card of="dragon" id={walker} width={168} /></Cards> },
  { label: 'The stops on a path: a gift, the guild, the gift again, an egg, and the far end', Art: () => <Lines>{paths.map((p, c) => <View key={p.name} style={[styles.path, { backgroundColor: p.color }]}>{([(['any', 'dragon', 'cave'] as const)[c], 'guild', (['any', 'dragon', 'cave'] as const)[c], 'egg', (['store', 'tuck', 'nest'] as const)[c]] as IconName[]).map((n, i) => <View key={i} style={styles.stone}><Icon name={n} size={26} /></View>)}</View>)}</Lines> },
  { label: 'Four signs: when played, when explored, end of round, end of game', Art: () => <Cards><Card of="dragon" id={sleeper} width={118} /><View style={{ gap: 6, flexShrink: 1 }}><Line icon="play" title="When played" /><Line icon="walk" title="When explored" /><Line icon="round" title="End of round" /><Line icon="end" title="End of game" /></View></Cards> },
  { label: 'A hatchling card', Art: () => <Cards><Card of="dragon" id={baby} width={168} /></Cards> },
  { label: 'The guild path, and the squares for your markers', Art: () => <Lines><View style={styles.path}>{(['guild', 'egg', 'meat', 'dragon', 'cave', 'crystal'] as const).map((n) => <View key={n} style={styles.stone}><Icon name={n} size={26} /></View>)}</View><Line icon="play" title="A gift, once" /><Line icon="end" title="Points at the end" /><Line icon="point" title="6, 3 or 1" /></Lines> },
  { label: 'What gives points', Art: () => <Lines><Line icon="dragon" title="Dragons" bits={[I('point')]} /><Line icon="egg" title="Each egg" bits={['1', I('point')]} /><Line icon="store" title="Each cached or tucked" bits={['1', I('point')]} /><Line icon="coin" title="Each coin left" bits={['1', I('point')]} /></Lines> },
];
const styles = StyleSheet.create({
  lines: { flex: 1, justifyContent: 'center', alignSelf: 'center', gap: 8, width: '100%', maxWidth: 420, paddingHorizontal: 8 },
  line: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 7 },
  cards: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 14 },
  path: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', borderRadius: 20, borderWidth: 2, borderColor: night.ink, padding: 8, backgroundColor: '#1D5E66' },
  stone: { width: 44, height: 44, borderRadius: 22, backgroundColor: night.parch, borderWidth: 2.5, borderColor: night.gilt, alignItems: 'center', justifyContent: 'center' },
});
