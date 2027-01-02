import AsyncStorage from '@react-native-async-storage/async-storage';
import { useSyncExternalStore } from 'react';
import type { GameState, Level } from '../games/kucing/types';
import type { Hill } from '../games/naga/types';
import type { Seat, Tower } from '../games/tangga/types';
import type { Race } from '../games/ular/types';
import { setHapticsOn, setSoundOn } from './feedback';

export type Mode = 'bot' | 'duo';
export type SavedGame = { state: GameState; mode: Mode; level: Level; history: GameState[] };
export type Chair = Seat | 'empty';
export type SavedTower = { state: Tower; level: Level };
export type SavedHill = { state: Hill; level: Level };
type Data = {
  sound: boolean; haptics: boolean; learned: boolean;
  mode: Mode; level: Level;
  saved: SavedGame | null;
  record: Record<Level, { won: number; played: number }>;
  chairs: Chair[]; guests: boolean; map: number; climbed: boolean; tower: SavedTower | null; // Tangga Lotong
  dens: Chair[]; explored: boolean; hill: SavedHill | null; // Gua Naga
  mats: Chair[]; sixes: boolean; slid: boolean; race: Race | null; // Ular Tangga
};
const KEY = 'papan.v1';
const blank = () => ({ won: 0, played: 0 });
let data: Data = {
  sound: true, haptics: true, learned: false, mode: 'bot', level: 'easy', saved: null,
  record: { easy: blank(), normal: blank(), hard: blank() },
  chairs: ['person', 'bot', 'empty', 'empty'], guests: false, map: 0, climbed: false, tower: null,
  dens: ['person', 'bot', 'empty', 'empty', 'empty'], explored: false, hill: null,
  mats: ['person', 'bot', 'empty', 'empty'], sixes: false, slid: false, race: null,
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
