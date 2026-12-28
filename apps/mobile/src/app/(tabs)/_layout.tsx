import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Tabs } from 'expo-router';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { GladColors, GladFonts } from '@/constants/gladTheme';
import { useAuth } from '@/context/AuthContext';

type CustomTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

const TAB_ICONS: Record<string, { active: keyof typeof Ionicons.glyphMap; inactive: keyof typeof Ionicons.glyphMap }> = {
  index: { active: 'grid', inactive: 'grid-outline' },
  projects: { active: 'layers', inactive: 'layers-outline' },
  leads: { active: 'flash', inactive: 'flash-outline' },
  studio: { active: 'pulse', inactive: 'pulse-outline' },
};

// Smooth 20-step vertical fade from transparent to GladColors.bg (#F4F6FB)
const FADE_ALPHAS = [
  0, 0.02, 0.05, 0.09, 0.14, 0.2, 0.27, 0.35, 0.44, 0.53,
  0.62, 0.71, 0.79, 0.86, 0.91, 0.95, 0.97, 0.99, 1, 1,
];

const TAB_EASE = Easing.out(Easing.cubic);

function FooterTabItem({
  label,
  isFocused,
  iconSet,
  onPress,
}: {
  label: string;
  isFocused: boolean;
  iconSet: { active: keyof typeof Ionicons.glyphMap; inactive: keyof typeof Ionicons.glyphMap };
  onPress: () => void;
}) {
  const pressScale = useSharedValue(1);
  const focusProgress = useSharedValue(isFocused ? 1 : 0);

  useEffect(() => {
    focusProgress.set(
      withTiming(isFocused ? 1 : 0, { duration: 190, easing: TAB_EASE })
    );
  }, [isFocused, focusProgress]);

  const containerAnimStyle = useAnimatedStyle(() => ({
    transform: [
      { scale: pressScale.get() * (0.96 + 0.04 * focusProgress.get()) },
    ],
  }));

  const pillBgAnimStyle = useAnimatedStyle(() => ({
    opacity: focusProgress.get(),
  }));

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={isFocused ? { selected: true } : {}}
      onPress={onPress}
      onPressIn={() => {
        pressScale.set(withTiming(0.92, { duration: 90, easing: TAB_EASE }));
      }}
      onPressOut={() => {
        pressScale.set(withTiming(1, { duration: 150, easing: TAB_EASE }));
      }}
      style={styles.tabSlot}
    >
      <Animated.View style={[styles.tabPill, containerAnimStyle]}>
        <Animated.View style={[styles.tabPillBg, pillBgAnimStyle]} />
        <Ionicons
          name={isFocused ? iconSet.active : iconSet.inactive}
          size={18}
          color={isFocused ? GladColors.primary : GladColors.fgMuted}
        />
        <Text style={[styles.tabLabel, isFocused && styles.tabLabelActive]}>
          {label}
        </Text>
      </Animated.View>
    </Pressable>
  );
}

function DockedFadingTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
}: CustomTabBarProps) {
  return (
    <View pointerEvents="box-none" style={styles.barWrapper}>
      {/* Fade-out gradient strip above footer */}
      <View pointerEvents="none" style={styles.fadeStrip}>
        {FADE_ALPHAS.map((alpha, idx) => (
          <View
            key={idx}
            style={[
              styles.fadeSlice,
              { backgroundColor: `rgba(244, 246, 251, ${alpha})` },
            ]}
          />
        ))}
      </View>

      {/* Normal docked full-width footer navbar */}
      <View
        style={[
          styles.barDocked,
          { paddingBottom: Math.max(insets.bottom, 10) + 8 },
        ]}
      >
        {state.routes.map((route, index) => {
          const { options } = descriptors[route.key];
          const label =
            typeof options.title === 'string' ? options.title : route.name;
          const isFocused = state.index === index;
          const iconSet = TAB_ICONS[route.name] ?? {
            active: 'ellipse',
            inactive: 'ellipse-outline',
          };

          const onPress = () => {
            const event = emitter.emit({
              type: 'tabPress',
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              navigateToTab(route.key);
            }
          };

          return (
            <FooterTabItem
              key={route.key}
              label={label}
              isFocused={isFocused}
              iconSet={iconSet}
              onPress={onPress}
            />
          );
        })}
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const { user } = useAuth();
  const isFounder = user?.role === 'founder';

  return (
    <Tabs
      tabBar={(props) => <DockedFadingTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        animation: 'shift',
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Cockpit' }} />
      <Tabs.Screen name="projects" options={{ title: 'Delivery' }} />
      <Tabs.Screen
        name="leads"
        options={{ title: isFounder ? 'Leads' : 'Scope' }}
      />
      <Tabs.Screen name="studio" options={{ title: 'Studio' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  barWrapper: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
  },
  fadeStrip: {
    width: '100%',
    height: 64,
  },
  fadeSlice: {
    flex: 1,
  },
  barDocked: {
    flexDirection: 'row',
    justifyContent: 'center',
    backgroundColor: GladColors.bg,
    paddingHorizontal: 28,
    paddingTop: 4,
  },
  tabSlot: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabPill: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    overflow: 'hidden',
  },
  tabPillBg: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: GladColors.primarySoft,
    borderRadius: 20,
  },
  tabLabel: {
    fontFamily: GladFonts.medium,
    fontSize: 10.5,
    lineHeight: 13,
    textAlign: 'center',
    color: GladColors.fgMuted,
  },
  tabLabelActive: {
    fontFamily: GladFonts.bold,
    color: GladColors.primary,
  },
});
