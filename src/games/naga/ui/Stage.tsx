import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { AccessibilityInfo, Platform, StyleSheet, View } from 'react-native';

/**
 * Holds a full-screen set piece over the table. The game waits for it, so this makes sure that it never waits for nothing:
 * a piece that draws nothing is over at once, and one that never says it is done is over after `most` ms, unless a screen
 * reader is on: then it may wait for its tap.
 * `onDone` hears whether there was anything to see.
 */
export function Stage({ most, onDone, children }: { most: number; onDone: (seen: boolean) => void; children: ReactNode }) {
  const box = useRef<ComponentRef<typeof View>>(null), done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => {
    const inside = (box.current as unknown as { childElementCount?: number } | null)?.childElementCount;
    let here = true;
    const end = () => { if (here) done.current(inside !== 0); };
    const t = setTimeout(() => {
      if (inside === 0 || Platform.OS === 'web') return end();
      AccessibilityInfo.isScreenReaderEnabled().then((on) => { if (!on) end(); }, end);
    }, inside === 0 ? 0 : most);
    return () => { here = false; clearTimeout(t); };
  }, [most]);
  return <View ref={box} collapsable={false} pointerEvents="box-none" style={StyleSheet.absoluteFill}>{children}</View>;
}
