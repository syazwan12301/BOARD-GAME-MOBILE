import { router } from 'expo-router';
import { Switch, View } from 'react-native';
import { Button } from '../components/Button';
import { Txt } from '../components/Txt';
import { play } from '../lib/feedback';
import { setStore, useStore } from '../lib/store';
import { color } from '../theme';

export default function Settings() {
  const { sound, haptics } = useStore();
  const rows = [
    { label: 'Sound', value: sound, set: (v: boolean) => { setStore({ sound: v }); if (v) play('croak'); } },
    { label: 'Vibration', value: haptics, set: (v: boolean) => { setStore({ haptics: v }); if (v) play('drop'); } },
  ];
  return (
    <View style={{ padding: 24, paddingTop: 32, paddingBottom: 40, gap: 6, backgroundColor: color.paper, width: '100%', maxWidth: 560, alignSelf: 'center' }}>
      <Txt v="title" c={color.pandan} style={{ marginBottom: 8 }}>Settings</Txt>
      {rows.map((r) => (
        <View key={r.label} style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 56 }}>
          <Txt v="heading">{r.label}</Txt>
          <Switch accessibilityLabel={r.label} value={r.value} onValueChange={r.set} trackColor={{ true: color.pandan, false: color.line }} thumbColor="#fff" />
        </View>
      ))}
      <Button kind="deep" title="Done" onPress={() => router.back()} style={{ marginTop: 16 }} />
    </View>
  );
}
