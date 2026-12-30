import React, { useEffect } from 'react';
import { Platform } from 'react-native';
import { Stack, useRouter, useSegments } from 'expo-router';
import { requireOptionalNativeModule } from 'expo';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as SystemUI from 'expo-system-ui';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import {
  useFonts,
  PlusJakartaSans_400Regular,
  PlusJakartaSans_500Medium,
  PlusJakartaSans_600SemiBold,
  PlusJakartaSans_700Bold,
  PlusJakartaSans_800ExtraBold,
} from '@expo-google-fonts/plus-jakarta-sans';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { ToastProvider } from '@/context/ToastContext';
import { GladColors } from '@/constants/gladTheme';

SplashScreen.preventAutoHideAsync();

function RootNavigator({ fontsLoaded }: { fontsLoaded: boolean }) {
  const { user, isReady } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  const appReady = isReady && fontsLoaded;
  const inLogin = segments[0] === 'login';

  useEffect(() => {
    if (appReady) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [appReady]);

  useEffect(() => {
    if (!appReady) return;
    if (!user && !inLogin) {
      router.replace('/login');
    } else if (user && inLogin) {
      router.replace('/(tabs)');
    }
  }, [appReady, user, inLogin, router]);

  useEffect(() => {
    SystemUI.setBackgroundColorAsync(inLogin || !user ? '#FFFFFF' : GladColors.bg).catch(() => {});
    if (Platform.OS === 'android') {
      const navBar = requireOptionalNativeModule<{
        setStyle: (style: 'light' | 'dark') => Promise<void>;
      }>('ExpoNavigationBar');
      navBar?.setStyle('dark').catch(() => {});
    }
  }, [inLogin, user]);

  if (!appReady) {
    return null;
  }

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          animation: 'ios_from_right',
          gestureEnabled: true,
          contentStyle: { backgroundColor: user ? GladColors.bg : '#FFFFFF' },
        }}
      >
        <Stack.Protected guard={!user} redirectTo="/(tabs)">
          <Stack.Screen name="login" options={{ animation: 'fade' }} />
        </Stack.Protected>
        <Stack.Protected guard={Boolean(user)} redirectTo="/login">
          <Stack.Screen name="(tabs)" options={{ animation: 'fade' }} />
          <Stack.Screen name="project/[id]" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="tasks" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="daily-updates" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="people" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="github" options={{ animation: 'ios_from_right' }} />
          <Stack.Screen name="mail" options={{ animation: 'ios_from_right' }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({
    PlusJakartaSans_400Regular,
    PlusJakartaSans_500Medium,
    PlusJakartaSans_600SemiBold,
    PlusJakartaSans_700Bold,
    PlusJakartaSans_800ExtraBold,
  });

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ToastProvider>
        <AuthProvider>
          <RootNavigator fontsLoaded={fontsLoaded} />
        </AuthProvider>
      </ToastProvider>
    </GestureHandlerRootView>
  );
}
