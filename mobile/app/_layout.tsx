import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import {
  useFonts,
  Outfit_400Regular,
  Outfit_500Medium,
  Outfit_600SemiBold,
  Outfit_700Bold,
  Outfit_800ExtraBold,
} from '@expo-google-fonts/outfit';
import { MiraProvider, useMira } from '../src/context/MiraContext';
import { ThemeProvider, useTheme } from '../src/context/ThemeContext';
import { ToastProvider } from '../src/context/ToastContext';
import { UpdateBanner } from '../src/components/UpdateBanner';
import { AnimatedSplash } from '../src/components/AnimatedSplash';

function RootNavigator() {
  const { session, loading, setActiveSpaceId } = useMira();
  const { theme, isDark } = useTheme();
  const [fontsLoaded] = useFonts({
    Outfit_400Regular,
    Outfit_500Medium,
    Outfit_600SemiBold,
    Outfit_700Bold,
    Outfit_800ExtraBold,
  });
  const [splashDone, setSplashDone] = useState(false);
  const segments = useSegments();
  const router = useRouter();

  const appReady = !loading && fontsLoaded;

  useEffect(() => {
    if (!appReady) return;
    const inAuthGroup = segments[0] === 'auth';

    if (!session && !inAuthGroup) {
      router.replace('/auth');
    } else if (session && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [session, appReady, segments, router]);

  useEffect(() => {
    const sub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data as {
        action?: string;
        spaceId?: string;
      };
      if (data?.spaceId) {
        setActiveSpaceId(data.spaceId);
      }
      if (data?.action === 'open_camera') {
        router.push('/(tabs)');
      } else if (data?.action === 'open_calendar') {
        router.push('/(tabs)/calendar');
      }
    });
    return () => sub.remove();
  }, [router, setActiveSpaceId]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.colors.bg }}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      {appReady && (
        <>
          <UpdateBanner />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.bg } }}>
            <Stack.Screen name="auth" />
            <Stack.Screen name="(tabs)" />
          </Stack>
        </>
      )}
      {!splashDone && (
        <AnimatedSplash ready={appReady} onFinish={() => setSplashDone(true)} />
      )}
    </View>
  );
}

export default function RootLayout() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <MiraProvider>
          <RootNavigator />
        </MiraProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
