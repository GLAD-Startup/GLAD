import React, { useEffect, useState } from 'react';
import {
  Easing as RNEasing,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { Tabs } from 'expo-router';
import Animated, {
  Easing,
  interpolate,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { BottomEdgeFade } from '@/components/GladUi';
import { GladColors, GladFonts, GladRadii, GladShadows } from '@/constants/gladTheme';
import { useAuth } from '@/context/AuthContext';

type CustomTabBarProps = Parameters<NonNullable<React.ComponentProps<typeof Tabs>['tabBar']>>[0];

const TAB_ICONS: Record<
  string,
  { active: keyof typeof Ionicons.glyphMap; inactive: keyof typeof Ionicons.glyphMap }
> = {
  index: { active: 'grid', inactive: 'grid-outline' },
  projects: { active: 'layers', inactive: 'layers-outline' },
  leads: { active: 'flash', inactive: 'flash-outline' },
  studio: { active: 'pulse', inactive: 'pulse-outline' },
};

const MENU_EASE = Easing.bezier(0.22, 1, 0.36, 1);
const CLOSE_EASE = Easing.out(Easing.cubic);
const TAB_EASE = RNEasing.bezier(0.22, 1, 0.36, 1);

function RollupNavItem({
  label,
  isFocused,
  iconSet,
  index,
  total,
  openProgress,
  onPress,
}: {
  label: string;
  isFocused: boolean;
  iconSet: { active: keyof typeof Ionicons.glyphMap; inactive: keyof typeof Ionicons.glyphMap };
  index: number;
  total: number;
  openProgress: SharedValue<number>;
  onPress: () => void;
}) {
  const pressScale = useSharedValue(1);
  const reverseIdx = total - 1 - index;

  const itemAnimStyle = useAnimatedStyle(() => {
    const p = openProgress.get();
    const start = reverseIdx * 0.08;
    const localP = Math.max(0, Math.min(1, (p - start) / Math.max(0.2, 1 - start)));
    return {
      opacity: localP,
      transform: [
        { translateY: interpolate(localP, [0, 1], [18 + reverseIdx * 10, 0]) },
        { scale: pressScale.get() * interpolate(localP, [0, 1], [0.92, 1]) },
      ],
    };
  });

  return (
    <Animated.View style={itemAnimStyle}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={isFocused ? { selected: true } : {}}
        onPress={onPress}
        onPressIn={() => {
          pressScale.set(withTiming(0.94, { duration: 90, easing: MENU_EASE }));
        }}
        onPressOut={() => {
          pressScale.set(withTiming(1, { duration: 140, easing: MENU_EASE }));
        }}
        style={[
          styles.menuPill,
          isFocused ? styles.menuPillActive : styles.menuPillIdle,
        ]}
      >
        <View
          style={[
            styles.menuIconWrap,
            isFocused ? styles.menuIconWrapActive : styles.menuIconWrapIdle,
          ]}
        >
          <Ionicons
            name={isFocused ? iconSet.active : iconSet.inactive}
            size={17}
            color={isFocused ? '#FFFFFF' : GladColors.fg}
          />
        </View>
        <Text style={[styles.menuLabel, isFocused && styles.menuLabelActive]}>
          {label}
        </Text>
      </Pressable>
    </Animated.View>
  );
}

function FloatingRollupTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
  insets,
}: CustomTabBarProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [menuMounted, setMenuMounted] = useState(false);
  const openProgress = useSharedValue(0);
  const fabScale = useSharedValue(1);

  const toggleMenu = () => {
    if (!isOpen) {
      setMenuMounted(true);
      setIsOpen(true);
    } else {
      setIsOpen(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      openProgress.set(0);
      requestAnimationFrame(() => {
        openProgress.set(withTiming(1, { duration: 220, easing: MENU_EASE }));
      });
      return;
    }

    if (!menuMounted) return;
    openProgress.set(withTiming(0, { duration: 190, easing: CLOSE_EASE }));
    const timer = setTimeout(() => setMenuMounted(false), 205);
    return () => clearTimeout(timer);
  }, [isOpen, menuMounted, openProgress]);

  const scrimStyle = useAnimatedStyle(() => ({
    opacity: openProgress.get(),
  }));

  const fabAnimStyle = useAnimatedStyle(() => ({
    transform: [{ scale: fabScale.get() }],
  }));

  const fabIconClosedStyle = useAnimatedStyle(() => ({
    opacity: interpolate(openProgress.get(), [0, 0.5], [1, 0]),
    transform: [{ rotate: `${interpolate(openProgress.get(), [0, 1], [0, 90])}deg` }],
  }));

  const fabIconOpenStyle = useAnimatedStyle(() => ({
    opacity: interpolate(openProgress.get(), [0.4, 1], [0, 1]),
    transform: [{ rotate: `${interpolate(openProgress.get(), [0, 1], [-90, 0])}deg` }],
  }));

  const activeRoute = state.routes[state.index];
  const activeIconSet = TAB_ICONS[activeRoute?.name ?? 'index'] ?? {
    active: 'grid',
    inactive: 'grid-outline',
  };
  const bottomOffset = Math.max(insets.bottom, 14) + 12;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.overlayRoot, menuMounted && styles.overlayFull]}
    >
      <BottomEdgeFade />

      {menuMounted ? (
        <Animated.View style={[styles.scrim, scrimStyle]}>
          <Pressable
            style={styles.scrimTap}
            onPress={() => setIsOpen(false)}
            accessibilityLabel="Close navigation menu"
          />
        </Animated.View>
      ) : null}

      <View pointerEvents="box-none" style={[styles.fabAnchor, { bottom: bottomOffset }]}>
        {menuMounted ? (
          <View style={styles.rollupStack}>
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
                setIsOpen(false);
                const event = emitter.emit({
                  type: 'tabPress',
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!isFocused && !event.defaultPrevented) {
                  requestAnimationFrame(() => {
                    navigateToTab(route.key);
                  });
                }
              };

              return (
                <RollupNavItem
                  key={route.key}
                  label={label}
                  isFocused={isFocused}
                  iconSet={iconSet}
                  index={index}
                  total={state.routes.length}
                  openProgress={openProgress}
                  onPress={onPress}
                />
              );
            })}
          </View>
        ) : null}

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={isOpen ? 'Close navigation menu' : 'Open navigation menu'}
          onPress={toggleMenu}
          onPressIn={() => {
            fabScale.set(withTiming(0.92, { duration: 90, easing: MENU_EASE }));
          }}
          onPressOut={() => {
            fabScale.set(withTiming(1, { duration: 150, easing: MENU_EASE }));
          }}
        >
          <Animated.View
            style={[
              styles.fabButton,
              isOpen ? styles.fabButtonOpen : styles.fabButtonClosed,
              fabAnimStyle,
            ]}
          >
            <Animated.View style={[styles.fabIconLayer, fabIconClosedStyle]}>
              <Ionicons name={activeIconSet.active} size={22} color="#FFFFFF" />
            </Animated.View>
            <Animated.View style={[styles.fabIconLayer, fabIconOpenStyle]}>
              <Ionicons name="close" size={24} color={GladColors.fg} />
            </Animated.View>
          </Animated.View>
        </Pressable>
      </View>
    </View>
  );
}

export default function TabsLayout() {
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  if (!user) return null;

  return (
    <Tabs
      detachInactiveScreens={false}
      tabBar={(props) => <FloatingRollupTabBar {...props} />}
      screenOptions={{
        headerShown: false,
        lazy: false,
        sceneStyle: { backgroundColor: GladColors.bg },
        transitionSpec: {
          animation: 'timing',
          config: {
            duration: 280,
            easing: TAB_EASE,
          },
        },
        sceneStyleInterpolator: ({ current }) => ({
          sceneStyle: {
            transform: [
              {
                translateX: current.progress.interpolate({
                  inputRange: [-1, 0, 1],
                  outputRange: [-width, 0, width],
                }),
              },
            ],
          },
        }),
      }}
    >
      <Tabs.Screen name="index" options={{ title: 'Cockpit' }} />
      <Tabs.Screen name="projects" options={{ title: 'Delivery' }} />
      <Tabs.Screen name="leads" options={{ title: 'Leads' }} />
      <Tabs.Screen name="studio" options={{ title: 'Studio' }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  overlayRoot: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    left: 0,
    top: 0,
  },
  overlayFull: {
    zIndex: 50,
  },
  scrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 30,
    backgroundColor: 'rgba(6, 9, 20, 0.34)',
  },
  scrimTap: {
    flex: 1,
  },
  fabAnchor: {
    position: 'absolute',
    right: 20,
    alignItems: 'flex-end',
    gap: 12,
    zIndex: 40,
    elevation: 24,
  },
  rollupStack: {
    alignItems: 'flex-end',
    gap: 8,
  },
  menuPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingLeft: 8,
    paddingRight: 16,
    paddingVertical: 8,
    borderRadius: GladRadii.pill,
    ...GladShadows.floating,
  },
  menuPillIdle: {
    backgroundColor: GladColors.surface,
  },
  menuPillActive: {
    backgroundColor: GladColors.primarySoft,
    borderWidth: 1,
    borderColor: '#BFDBFE',
  },
  menuIconWrap: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuIconWrapIdle: {
    backgroundColor: GladColors.surface2,
  },
  menuIconWrapActive: {
    backgroundColor: GladColors.primary,
  },
  menuLabel: {
    fontFamily: GladFonts.semibold,
    fontSize: 13.5,
    color: GladColors.fg,
  },
  menuLabelActive: {
    fontFamily: GladFonts.bold,
    color: GladColors.primaryInk,
  },
  fabButton: {
    width: 56,
    height: 56,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    ...GladShadows.floating,
  },
  fabButtonClosed: {
    backgroundColor: GladColors.dark,
  },
  fabButtonOpen: {
    backgroundColor: GladColors.surface,
  },
  fabIconLayer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
