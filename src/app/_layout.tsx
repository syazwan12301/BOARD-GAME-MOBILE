import { BagelFatOne_400Regular } from '@expo-google-fonts/bagel-fat-one';
import { Gabarito_500Medium, Gabarito_700Bold } from '@expo-google-fonts/gabarito';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { night } from '../games/naga/ui/night';
import { initFeedback } from '../lib/feedback';
import { loadStore } from '../lib/store';
import { color } from '../theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function Layout() {
  const [fonts, fontError] = useFonts({ BagelFatOne_400Regular, Gabarito_500Medium, Gabarito_700Bold });
  const [loaded, setLoaded] = useState(false);
  useEffect(() => { loadStore().finally(() => setLoaded(true)); initFeedback(); }, []);
  const ready = loaded && (fonts || !!fontError);
  useEffect(() => { if (ready) SplashScreen.hideAsync().catch(() => {}); }, [ready]);
  if (!ready) return null;
  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, statusBarStyle: 'dark', contentStyle: { backgroundColor: color.table } }}>
        <Stack.Screen name="index" />
        <Stack.Screen name="kucing/index" />
        {/* The board owns horizontal drags, so no edge swipe here. */}
        <Stack.Screen name="kucing/play" options={{ gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="kucing/learn" options={{ gestureEnabled: false, animation: 'slide_from_bottom' }} />
        <Stack.Screen name="tangga/index" />
        <Stack.Screen name="tangga/play" options={{ gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="tangga/learn" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="naga/index" options={{ contentStyle: { backgroundColor: night.sky }, statusBarStyle: 'light' }} />
        <Stack.Screen name="naga/play" options={{ gestureEnabled: false, animation: 'fade', contentStyle: { backgroundColor: night.sky }, statusBarStyle: 'light' }} />
        <Stack.Screen name="naga/learn" options={{ animation: 'slide_from_bottom', contentStyle: { backgroundColor: night.sky }, statusBarStyle: 'light' }} />
        <Stack.Screen name="ular/index" />
        <Stack.Screen name="ular/play" options={{ gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="ular/learn" options={{ gestureEnabled: false, animation: 'slide_from_bottom' }} />
        <Stack.Screen name="settings" options={{ presentation: 'formSheet', sheetAllowedDetents: 'fitToContents', sheetGrabberVisible: true, sheetCornerRadius: 32, contentStyle: { backgroundColor: color.paper } }} />
      </Stack>
    </>
  );
}
