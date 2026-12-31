import { useEffect, useRef, type ComponentRef, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

/**
 * Holds a full-screen set piece over the table. The game waits for it, so this makes sure that it never waits for nothing:
 * a piece that draws nothing is over at once, and one that never says it is done is over after `most` ms.
 * `onDone` hears whether there was anything to see.
 */
export function Stage({ most, onDone, children }: { most: number; onDone: (seen: boolean) => void; children: ReactNode }) {
  const box = useRef<ComponentRef<typeof View>>(null), done = useRef(onDone);
  useEffect(() => { done.current = onDone; });
  useEffect(() => {
    const inside = (box.current as unknown as { childElementCount?: number } | null)?.childElementCount;
    const t = setTimeout(() => done.current(inside !== 0), inside === 0 ? 0 : most);
    return () => clearTimeout(t);
  }, [most]);
  return <View ref={box} collapsable={false} pointerEvents="box-none" style={StyleSheet.absoluteFill}>{children}</View>;
}
