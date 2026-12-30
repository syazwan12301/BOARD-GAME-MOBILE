import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import type { GameState, Level } from '../games/kucing/types';
import { setHapticsOn, setSoundOn } from './feedback';

export type Mode = 'bot' | 'duo';
export type SavedGame = { state: GameState; mode: Mode; level: Level; history: GameState[] };
type Data = {
  sound: boolean; haptics: boolean; learned: boolean;
  mode: Mode; level: Level;
  saved: SavedGame | null;
  record: Record<Level, { won: number; played: number }>;
};
const KEY = 'papan.v1';
const blank = () => ({ won: 0, played: 0 });
let data: Data = {
  sound: true, haptics: true, learned: false, mode: 'bot', level: 'easy', saved: null,
  record: { easy: blank(), normal: blank(), hard: blank() },
};
const listeners = new Set<() => void>();

export async function loadStore() {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) data = { ...data, ...JSON.parse(raw) };
  } catch { /* unreadable storage: start fresh */ }
  setSoundOn(data.sound);
  setHapticsOn(data.haptics);
  listeners.forEach((l) => l());
}
export const getStore = () => data;
export function setStore(patch: Partial<Data>) {
  data = { ...data, ...patch };
  if (patch.sound !== undefined) setSoundOn(patch.sound);
  if (patch.haptics !== undefined) setHapticsOn(patch.haptics);
  listeners.forEach((l) => l());
  AsyncStorage.setItem(KEY, JSON.stringify(data)).catch(() => {});
}
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
export const useStore = () => useSyncExternalStore(subscribe, getStore, getStore);
