import { router } from 'expo-router';
import { View } from 'react-native';
import { CatButton } from '../components/Button';
import { Toggle } from '../components/Toggle';
import { Txt } from '../components/Txt';
import { Wobble } from '../components/Wobble';
import { play } from '../lib/feedback';
import { setStore, useStore } from '../lib/store';
import { color, font } from '../theme';

export default function Settings() {
  const { sound, haptics } = useStore();
  const rows = [
    { label: 'Sound', value: sound, set: (v: boolean) => { setStore({ sound: v }); if (v) play('meow'); } },
    { label: 'Vibration', value: haptics, set: (v: boolean) => { setStore({ haptics: v }); if (v) play('drop'); } },
  ];
  return (
    <View style={{ padding: 24, paddingTop: 34, paddingBottom: 40, gap: 10, backgroundColor: color.paper, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
      <Wobble text="Settings" size={38} c={color.pandan} style={{ marginBottom: 6 }} />
      {rows.map((r) => (
        <View key={r.label} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 64 }}>
          <Txt style={{ fontFamily: font.display, fontSize: 24, lineHeight: 32 }}>{r.label}</Txt>
          <Toggle label={r.label} value={r.value} onChange={r.set} />
        </View>
      ))}
      <CatButton coat="tompok" title="Done" onPress={() => router.back()} style={{ marginTop: 10 }} />
    </View>
  );
}
