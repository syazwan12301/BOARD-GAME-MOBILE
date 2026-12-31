import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export type Cue =
  | 'drop'
  | 'dropBig'
  | 'push'
  | 'fall'
  | 'grow'
  | 'meow'
  | 'win'
  | 'lose'
  | 'tap'
  | 'block'
  | 'bridge'
  | 'bloom'
  | 'hop'
  | 'card'
  | 'goods'
  | 'invalid';

type SoundCue = Exclude<Cue, 'invalid'>;

/** `voices` is how many copies may overlap when a cue repeats quickly. */
const SOUNDS: Record<SoundCue, { source: number; voices: number; volume: number }> = {
  drop: { source: require('../../assets/sounds/drop.wav'), voices: 3, volume: 0.9 },
  dropBig: { source: require('../../assets/sounds/dropBig.wav'), voices: 2, volume: 1 },
  push: { source: require('../../assets/sounds/push.wav'), voices: 3, volume: 0.6 },
  fall: { source: require('../../assets/sounds/fall.wav'), voices: 2, volume: 0.8 },
  grow: { source: require('../../assets/sounds/grow.wav'), voices: 1, volume: 1 },
  meow: { source: require('../../assets/sounds/meow.wav'), voices: 1, volume: 0.9 },
  win: { source: require('../../assets/sounds/win.wav'), voices: 1, volume: 1 },
  lose: { source: require('../../assets/sounds/lose.wav'), voices: 1, volume: 0.8 },
  tap: { source: require('../../assets/sounds/tap.wav'), voices: 2, volume: 0.45 },
  // A tall stack can land pieces 75 ms apart: four voices let each one ring out before its player is reused.
  block: { source: require('../../assets/sounds/block.wav'), voices: 4, volume: 0.7 },
  bridge: { source: require('../../assets/sounds/bridge.wav'), voices: 4, volume: 0.65 },
  bloom: { source: require('../../assets/sounds/bloom.wav'), voices: 1, volume: 0.9 },
  hop: { source: require('../../assets/sounds/hop.wav'), voices: 2, volume: 0.65 },
  card: { source: require('../../assets/sounds/card.wav'), voices: 2, volume: 0.7 },
  goods: { source: require('../../assets/sounds/goods.wav'), voices: 1, volume: 0.75 },
};

const { ImpactFeedbackStyle: Impact, NotificationFeedbackType: Notice, AndroidHaptics } = Haptics;

const IOS_HAPTICS: Record<Cue, () => Promise<void>> = {
  drop: () => Haptics.impactAsync(Impact.Light),
  dropBig: () => Haptics.impactAsync(Impact.Medium),
  push: () => Haptics.selectionAsync(),
  fall: () => Haptics.impactAsync(Impact.Soft),
  grow: () => Haptics.notificationAsync(Notice.Success),
  meow: () => Haptics.impactAsync(Impact.Soft),
  win: () => Haptics.notificationAsync(Notice.Success),
  lose: () => Haptics.impactAsync(Impact.Soft),
  tap: () => Haptics.selectionAsync(),
  block: () => Haptics.selectionAsync(),
  bridge: () => Haptics.selectionAsync(),
  bloom: () => Haptics.impactAsync(Impact.Soft),
  hop: () => Haptics.impactAsync(Impact.Light),
  card: () => Haptics.selectionAsync(),
  goods: () => Haptics.impactAsync(Impact.Light),
  invalid: () => Haptics.notificationAsync(Notice.Error),
};

const ANDROID_HAPTICS: Record<Cue, Haptics.AndroidHaptics> = {
  drop: AndroidHaptics.Virtual_Key,
  dropBig: AndroidHaptics.Long_Press,
  push: AndroidHaptics.Clock_Tick,
  fall: AndroidHaptics.Context_Click,
  grow: AndroidHaptics.Confirm,
  meow: AndroidHaptics.Context_Click,
  win: AndroidHaptics.Confirm,
  lose: AndroidHaptics.Context_Click,
  tap: AndroidHaptics.Clock_Tick,
  block: AndroidHaptics.Clock_Tick,
  bridge: AndroidHaptics.Clock_Tick,
  bloom: AndroidHaptics.Context_Click,
  hop: AndroidHaptics.Virtual_Key,
  card: AndroidHaptics.Clock_Tick,
  goods: AndroidHaptics.Virtual_Key,
  invalid: AndroidHaptics.Reject,
};

/** Touch without a sound, for games that time their own. From barely there to a blow. */
export type Touch = 'tick' | 'soft' | 'light' | 'medium' | 'heavy' | 'success';

const IOS_TOUCH: Record<Touch, () => Promise<void>> = {
  tick: () => Haptics.selectionAsync(),
  soft: () => Haptics.impactAsync(Impact.Soft),
  light: () => Haptics.impactAsync(Impact.Light),
  medium: () => Haptics.impactAsync(Impact.Medium),
  heavy: () => Haptics.impactAsync(Impact.Heavy),
  success: () => Haptics.notificationAsync(Notice.Success),
};

const ANDROID_TOUCH: Record<Touch, Haptics.AndroidHaptics> = {
  tick: AndroidHaptics.Clock_Tick,
  soft: AndroidHaptics.Clock_Tick,
  light: AndroidHaptics.Virtual_Key,
  medium: AndroidHaptics.Context_Click,
  heavy: AndroidHaptics.Long_Press,
  success: AndroidHaptics.Confirm,
};

type Voice = { player: AudioPlayer; used: boolean };
type Pool = { voices: Voice[]; next: number };

const pools = new Map<SoundCue, Pool>();
let soundOn = true;
let hapticsOn = true;
let ready: Promise<void> | null = null;

function ignore() {}

function getPool(cue: SoundCue): Pool {
  let pool = pools.get(cue);
  if (!pool) {
    const { source, voices, volume } = SOUNDS[cue];
    pool = { voices: [], next: 0 };
    for (let i = 0; i < voices; i++) {
      const player = createAudioPlayer(source, {
        // Nothing listens to status updates, so keep them rare.
        updateInterval: 10_000,
        // Without this iOS tears the session down after every effect, which delays the next one.
        keepAudioSessionActive: true,
      });
      // iOS browsers ignore volume and expo-audio warns about it.
      if (Platform.OS !== 'web') player.volume = volume;
      pool.voices.push({ player, used: false });
    }
    pools.set(cue, pool);
  }
  return pool;
}

function playSound(cue: SoundCue) {
  const pool = getPool(cue);
  const voice = pool.voices[pool.next];
  pool.next = (pool.next + 1) % pool.voices.length;
  const { player } = voice;

  if (!voice.used) {
    voice.used = true;
    player.play();
    return;
  }
  // Zero tolerance matters: by default iOS may "seek" to anywhere in a clip this short.
  const rewound = player.seekTo(0, 0, 0);
  if (Platform.OS === 'web') {
    // Rewinding is immediate here, and play() must stay inside the user gesture.
    rewound.catch(ignore);
    player.play();
  } else {
    // Playing before the rewind lands would hit the end of the clip again and stop.
    rewound.then(() => player.play()).catch(ignore);
  }
}

function vibrate(ios: () => Promise<void>, android: Haptics.AndroidHaptics) {
  if (Platform.OS === 'ios') {
    ios().catch(ignore);
  } else if (Platform.OS === 'android') {
    Haptics.performAndroidHapticsAsync(android)
      // Confirm and Reject need Android 11; Long_Press exists everywhere.
      .catch(() => Haptics.performAndroidHapticsAsync(AndroidHaptics.Long_Press))
      .catch(ignore);
  }
}

function playHaptic(cue: Cue) {
  vibrate(IOS_HAPTICS[cue], ANDROID_HAPTICS[cue]);
}

/** Fire and forget, like `play`, and under the same switch. */
export function buzz(touch: Touch): void {
  if (!hapticsOn) return;
  try {
    vibrate(IOS_TOUCH[touch], ANDROID_TOUCH[touch]);
  } catch {}
}

/** Configure the audio session and preload every sound. Safe to call more than once. */
export function initFeedback(): Promise<void> {
  ready ??= (async () => {
    try {
      // Obey the silent switch and leave the player's own music running.
      await setAudioModeAsync({
        playsInSilentMode: false,
        interruptionMode: 'mixWithOthers',
        shouldPlayInBackground: false,
      });
    } catch {}
    for (const cue of Object.keys(SOUNDS) as SoundCue[]) {
      try {
        getPool(cue);
      } catch {}
    }
  })();
  return ready;
}

/** Fire and forget: feedback must never break the game. */
export function play(cue: Cue): void {
  if (hapticsOn) {
    try {
      playHaptic(cue);
    } catch {}
  }
  if (soundOn && cue !== 'invalid') {
    try {
      playSound(cue);
    } catch {}
  }
}

const watchers = new Set<(on: boolean) => void>();

export function setSoundOn(on: boolean): void {
  soundOn = on;
  watchers.forEach((tell) => tell(on));
}

export const isSoundOn = () => soundOn;

/** For sounds a game plays by itself, such as a background loop. Returns the way to stop listening. */
export function onSoundSwitch(tell: (on: boolean) => void): () => void {
  watchers.add(tell);
  return () => {
    watchers.delete(tell);
  };
}

export function setHapticsOn(on: boolean): void {
  hapticsOn = on;
}
