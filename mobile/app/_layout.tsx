import React, { useEffect } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as Notifications from 'expo-notifications';
import { MiraProvider, useMira } from '../src/context/MiraContext';
import { UpdateBanner } from '../src/components/UpdateBanner';
import { theme } from '../src/constants/theme';

function RootNavigator() {
  const { session, loading, setActiveSpaceId } = useMira();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;
    const inAuthGroup = segments[0] === 'auth';

    if (!session && !inAuthGroup) {
      router.replace('/auth');
    } else if (session && inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [session, loading, segments, router]);

  // Al tocar una notificación de Toque o Momento, abrir directo cámara o calendario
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

  if (loading) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.colors.bg, justifyContent: 'center', alignItems: 'center' }}>
        <ActivityIndicator size="large" color={theme.colors.accent} />
      </View>
    );
  }

  return (
    <>
      <StatusBar style="light" />
      <UpdateBanner />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: theme.colors.bg } }}>
        <Stack.Screen name="auth" />
        <Stack.Screen name="(tabs)" />
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <MiraProvider>
      <RootNavigator />
    </MiraProvider>
  );
}
