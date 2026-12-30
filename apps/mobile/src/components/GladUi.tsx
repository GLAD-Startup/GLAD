import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  Dimensions,
  Image,
  Keyboard,
  Modal,
  Platform,
  Pressable,
  PressableProps,
  RefreshControlProps,
  ScrollView,
  ScrollViewProps,
  StyleProp,
  StyleSheet,
  Text,
  TextInput,
  View,
  ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  AnimatedStyle,
  cancelAnimation,
  Easing,
  Extrapolation,
  FadeIn,
  SharedValue,
  interpolate,
  LinearTransition,
  runOnJS,
  useAnimatedReaction,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { ToastViewport, useOptionalToast } from '@/context/ToastContext';
import { useOptionalAuth } from '@/context/AuthContext';
import { GladColors, GladFonts, GladRadii, GladShadows } from '@/constants/gladTheme';
import { getAvatarFrameStyle, getFounderPortrait } from '@/constants/founders';

const BRAND_LOGO = require('../../assets/images/brand-logo.png');

const SMOOTH_EASE = Easing.out(Easing.cubic);

export const LIST_LAYOUT = LinearTransition.duration(180);

type MeasurableView = React.ComponentRef<typeof View>;
type ScrollViewHandle = React.ComponentRef<typeof ScrollView>;

export function useKeyboardShift(extraClearance = 18) {
  const insets = useSafeAreaInsets();
  const translateY = useSharedValue(0);
  const focusedRef = useRef<MeasurableView | null>(null);
  const keyboardTopRef = useRef<number | null>(null);
  const hideTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const updateShift = useCallback(() => {
    const target = focusedRef.current;
    const kbTop = keyboardTopRef.current;
    if (!target || kbTop === null) return;

    requestAnimationFrame(() => {
      target.measureInWindow((_x, y, _w, h) => {
        if (h <= 0) return;
        // translateY is negative when shifted up, so subtract it to recover natural screen bounds
        const appliedShiftY = translateY.get();
        const naturalTop = y - appliedShiftY;
        const naturalBottom = y + h - appliedShiftY;
        const desiredBottom = kbTop - extraClearance;
        const rawShift = Math.max(0, naturalBottom - desiredBottom);
        const minSafeTop = insets.top + 12;
        const maxAllowedShift = Math.max(0, naturalTop - minSafeTop);
        const neededShift = Math.min(rawShift, maxAllowedShift);
        translateY.set(withTiming(-neededShift, { duration: 220, easing: SMOOTH_EASE }));
      });
    });
  }, [extraClearance, insets.top, translateY]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      if (hideTimerRef.current) {
        clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      const screenH = Dimensions.get('screen').height;
      const kbHeight = e.endCoordinates.height;
      const rawTop =
        e.endCoordinates.screenY > 0
          ? Math.min(e.endCoordinates.screenY, screenH - kbHeight)
          : screenH - kbHeight;
      keyboardTopRef.current = rawTop;
      updateShift();
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      hideTimerRef.current = setTimeout(() => {
        hideTimerRef.current = null;
        keyboardTopRef.current = null;
        focusedRef.current = null;
        translateY.set(withTiming(0, { duration: 220, easing: SMOOTH_EASE }));
      }, 70);
    });

    return () => {
      if (hideTimerRef.current) clearTimeout(hideTimerRef.current);
      showSub.remove();
      hideSub.remove();
    };
  }, [translateY, updateShift]);

  const registerFocusedView = useCallback(
    (view: MeasurableView | null) => {
      focusedRef.current = view;
      if (keyboardTopRef.current !== null) {
        updateShift();
      }
    },
    [updateShift]
  );

  const animatedShiftStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: translateY.get() }],
  }));

  return { animatedShiftStyle, registerFocusedView };
}

type KeyboardFieldRegistry = (view: MeasurableView | null) => void;
const KeyboardScrollContext = createContext<KeyboardFieldRegistry | null>(null);

export function useKeyboardFieldFocus() {
  const register = useContext(KeyboardScrollContext);
  const containerRef = useRef<MeasurableView | null>(null);

  const onFieldFocus = useCallback(() => {
    register?.(containerRef.current);
  }, [register]);

  return { containerRef, onFieldFocus };
}

export function KeyboardField({
  children,
  style,
}: {
  children: (onFocus: () => void) => React.ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const { containerRef, onFieldFocus } = useKeyboardFieldFocus();
  return (
    <View ref={containerRef} collapsable={false} style={style}>
      {children(onFieldFocus)}
    </View>
  );
}

interface KeyboardAwareScrollViewProps extends ScrollViewProps {
  children: React.ReactNode;
  basePaddingBottom?: number;
  refreshControl?: React.ReactElement<RefreshControlProps>;
  scrollY?: SharedValue<number>;
}

export function KeyboardAwareScrollView({
  children,
  contentContainerStyle,
  basePaddingBottom = 40,
  onScroll,
  refreshControl,
  scrollY,
  ...rest
}: KeyboardAwareScrollViewProps) {
  const insets = useSafeAreaInsets();
  const scrollRef = useRef<ScrollViewHandle | null>(null);
  const scrollYRef = useRef(0);
  const preKeyboardScrollYRef = useRef<number | null>(null);
  const focusedRef = useRef<MeasurableView | null>(null);
  const keyboardTopRef = useRef<number | null>(null);
  const [keyboardPad, setKeyboardPad] = useState(0);

  const scrollFocusedAboveKeyboard = useCallback(() => {
    const target = focusedRef.current;
    const kbTop = keyboardTopRef.current;
    if (!target || kbTop === null) return;

    requestAnimationFrame(() => {
      target.measureInWindow((_x, y, _w, h) => {
        if (h <= 0) return;
        const fieldBottom = y + h;
        const safeCeiling = kbTop - 20;
        const safeTop = insets.top + 76;
        const overlap = fieldBottom - safeCeiling;
        if (overlap > 0) {
          if (preKeyboardScrollYRef.current === null) {
            preKeyboardScrollYRef.current = scrollYRef.current;
          }
          scrollRef.current?.scrollTo({
            y: Math.max(0, scrollYRef.current + overlap),
            animated: true,
          });
        } else if (y < safeTop) {
          scrollRef.current?.scrollTo({
            y: Math.max(0, scrollYRef.current - (safeTop + 12 - y)),
            animated: true,
          });
        }
      });
    });
  }, [insets.top]);

  useEffect(() => {
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      const screenH = Dimensions.get('screen').height;
      const kbHeight = e.endCoordinates.height;
      const rawTop =
        e.endCoordinates.screenY > 0
          ? Math.min(e.endCoordinates.screenY, screenH - kbHeight)
          : screenH - kbHeight;
      keyboardTopRef.current = rawTop;
      setKeyboardPad(kbHeight + 28);
      setTimeout(scrollFocusedAboveKeyboard, 40);
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      keyboardTopRef.current = null;
      focusedRef.current = null;
      setKeyboardPad(0);
      const restoreY = preKeyboardScrollYRef.current;
      preKeyboardScrollYRef.current = null;
      if (restoreY !== null) {
        requestAnimationFrame(() => {
          scrollRef.current?.scrollTo({ y: restoreY, animated: true });
        });
      }
    });

    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, [scrollFocusedAboveKeyboard]);

  const registerField = useCallback(
    (view: MeasurableView | null) => {
      focusedRef.current = view;
      if (keyboardTopRef.current !== null) {
        setTimeout(scrollFocusedAboveKeyboard, 30);
      }
    },
    [scrollFocusedAboveKeyboard]
  );

  const snapIfStoppedInTransition = useCallback(
    (y: number) => {
      if (!scrollY || keyboardTopRef.current !== null) return;
      if (y > 1 && y < COLLAPSE_DISTANCE) {
        const targetY = y >= COLLAPSE_DISTANCE * 0.48 ? COLLAPSE_DISTANCE : 0;
        scrollRef.current?.scrollTo({ y: targetY, animated: true });
      }
    },
    [scrollY]
  );

  return (
    <KeyboardScrollContext.Provider value={registerField}>
      <ScrollView
        ref={scrollRef}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="interactive"
        scrollEventThrottle={16}
        refreshControl={refreshControl}
        onScroll={(e) => {
          const y = e.nativeEvent.contentOffset.y;
          scrollYRef.current = y;
          scrollY?.set(Math.max(0, y));
          onScroll?.(e);
        }}
        onScrollEndDrag={(e) => {
          const vy = Math.abs(e.nativeEvent.velocity?.y ?? 0);
          if (vy < 0.08) {
            snapIfStoppedInTransition(Math.max(0, e.nativeEvent.contentOffset.y));
          }
        }}
        onMomentumScrollEnd={(e) => {
          snapIfStoppedInTransition(Math.max(0, e.nativeEvent.contentOffset.y));
        }}
        contentContainerStyle={[
          contentContainerStyle,
          { paddingBottom: basePaddingBottom + keyboardPad },
        ]}
        {...rest}
      >
        {children}
      </ScrollView>
    </KeyboardScrollContext.Provider>
  );
}

const BottomSheetKeyboardContext = createContext<{
  kbTop: number | null;
  focusTick: number;
  notifyInputFocus: () => void;
}>({
  kbTop: null,
  focusTick: 0,
  notifyInputFocus: () => {},
});

export function useModalInputFocus() {
  const { notifyInputFocus } = useContext(BottomSheetKeyboardContext);
  return notifyInputFocus;
}

export function ModalSheetScrollView({
  children,
  contentContainerStyle,
  onScroll,
  onTouchEndCapture,
  ...rest
}: ScrollViewProps) {
  const { kbTop, focusTick } = useContext(BottomSheetKeyboardContext);
  const scrollRef = useRef<ScrollViewHandle | null>(null);
  const viewportRef = useRef<MeasurableView | null>(null);
  const scrollYRef = useRef(0);

  const ensureFocusedVisible = useCallback(() => {
    if (kbTop === null) return;
    const focused = TextInput.State.currentlyFocusedInput();
    const viewport = viewportRef.current;
    if (!focused || !viewport) return;

    viewport.measureInWindow((_vx, vy, _vw, vh) => {
      if (vh <= 0) return;
      focused.measureInWindow((_ix, iy, _iw, ih) => {
        if (ih <= 0) return;
        const visibleTop = vy + 8;
        const visibleBottom = Math.min(vy + vh, kbTop) - 14;
        if (iy + ih > visibleBottom) {
          const delta = iy + ih - visibleBottom;
          scrollRef.current?.scrollTo({
            y: Math.max(0, scrollYRef.current + delta),
            animated: true,
          });
        } else if (iy < visibleTop) {
          const delta = visibleTop - iy;
          scrollRef.current?.scrollTo({
            y: Math.max(0, scrollYRef.current - delta),
            animated: true,
          });
        }
      });
    });
  }, [kbTop]);

  useEffect(() => {
    if (kbTop === null) return;
    const delay = focusTick > 0 ? 45 : 70;
    const timer = setTimeout(ensureFocusedVisible, delay);
    return () => clearTimeout(timer);
  }, [kbTop, focusTick, ensureFocusedVisible]);

  return (
    <View
      ref={viewportRef}
      collapsable={false}
      style={styles.modalScrollViewport}
      onTouchEndCapture={(e) => {
        if (kbTop !== null) {
          setTimeout(ensureFocusedVisible, 55);
        }
        onTouchEndCapture?.(e);
      }}
    >
      <ScrollView
        ref={scrollRef}
        bounces={false}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        scrollEventThrottle={16}
        onScroll={(e) => {
          scrollYRef.current = e.nativeEvent.contentOffset.y;
          onScroll?.(e);
        }}
        contentContainerStyle={contentContainerStyle}
        {...rest}
      >
        {children}
      </ScrollView>
    </View>
  );
}

export function BottomSheetModal({
  visible,
  onClose,
  children,
  paddingBottom = 24,
  maxHeight = '86%',
  shiftStyle,
}: {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
  paddingBottom?: number;
  maxHeight?: `${number}%` | number;
  shiftStyle?: StyleProp<AnimatedStyle<ViewStyle>>;
}) {
  const [mounted, setMounted] = useState(visible);
  const insets = useSafeAreaInsets();
  const toastCtx = useOptionalToast();
  const backdropRef = useRef<MeasurableView | null>(null);
  const hideKbTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const backdropOpacity = useSharedValue(visible ? 1 : 0);
  const sheetY = useSharedValue(visible ? 0 : 420);
  const kbGapSv = useSharedValue(0);
  const [kbTop, setKbTop] = useState<number | null>(null);
  const [kbMaxHeight, setKbMaxHeight] = useState<number | null>(null);
  const [focusTick, setFocusTick] = useState(0);

  if (visible && !mounted) {
    setMounted(true);
  }

  useEffect(() => {
    if (!mounted || !toastCtx) return;
    return toastCtx.registerModalHost();
  }, [mounted, toastCtx]);

  useEffect(() => {
    if (!mounted) return;
    const showEvent = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvent = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const showSub = Keyboard.addListener(showEvent, (e) => {
      if (hideKbTimerRef.current) {
        clearTimeout(hideKbTimerRef.current);
        hideKbTimerRef.current = null;
      }
      const screenH = Dimensions.get('screen').height;
      const kbH = e.endCoordinates.height;
      const nextKbTop =
        e.endCoordinates.screenY > 0
          ? Math.min(e.endCoordinates.screenY, screenH - kbH)
          : screenH - kbH;

      const applyBounds = (backdropTop: number, backdropBottom: number) => {
        const bottomGap = Math.max(0, backdropBottom - nextKbTop);
        const safeTop = Math.max(backdropTop + 10, insets.top + 12);
        const availableH = Math.max(220, Math.floor(nextKbTop - safeTop - 8));
        setKbTop(nextKbTop);
        setKbMaxHeight(availableH);
        kbGapSv.set(withTiming(bottomGap, { duration: 220, easing: SMOOTH_EASE }));
      };

      const node = backdropRef.current;
      if (node) {
        node.measureInWindow((_x, y, _w, h) => {
          if (h > 0) {
            applyBounds(y, y + h);
          } else {
            applyBounds(0, screenH);
          }
        });
      } else {
        applyBounds(0, screenH);
      }
    });

    const hideSub = Keyboard.addListener(hideEvent, () => {
      if (hideKbTimerRef.current) clearTimeout(hideKbTimerRef.current);
      hideKbTimerRef.current = setTimeout(() => {
        hideKbTimerRef.current = null;
        setKbTop(null);
        setKbMaxHeight(null);
        kbGapSv.set(withTiming(0, { duration: 210, easing: SMOOTH_EASE }));
      }, 70);
    });

    return () => {
      if (hideKbTimerRef.current) clearTimeout(hideKbTimerRef.current);
      showSub.remove();
      hideSub.remove();
    };
  }, [mounted, insets.top, kbGapSv]);

  useEffect(() => {
    if (visible) {
      backdropOpacity.set(0);
      sheetY.set(380);
      kbGapSv.set(0);
      requestAnimationFrame(() => {
        backdropOpacity.set(withTiming(1, { duration: 220, easing: SMOOTH_EASE }));
        sheetY.set(withTiming(0, { duration: 250, easing: SMOOTH_EASE }));
      });
      return;
    }

    if (!mounted) return;
    if (hideKbTimerRef.current) {
      clearTimeout(hideKbTimerRef.current);
      hideKbTimerRef.current = null;
    }
    backdropOpacity.set(withTiming(0, { duration: 190, easing: Easing.in(Easing.cubic) }));
    sheetY.set(withTiming(420, { duration: 200, easing: Easing.in(Easing.cubic) }));
    kbGapSv.set(withTiming(0, { duration: 180, easing: Easing.in(Easing.cubic) }));
    const timer = setTimeout(() => {
      setKbTop(null);
      setKbMaxHeight(null);
      setMounted(false);
    }, 210);
    return () => clearTimeout(timer);
  }, [visible, mounted, backdropOpacity, sheetY, kbGapSv]);

  const scrimStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.get(),
  }));

  const sheetAnimStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: sheetY.get() - kbGapSv.get() }],
  }));

  const notifyInputFocus = useCallback(() => {
    setFocusTick((t) => t + 1);
  }, []);

  const contextValue = useMemo(
    () => ({ kbTop, focusTick, notifyInputFocus }),
    [kbTop, focusTick, notifyInputFocus]
  );

  if (!mounted) return null;

  const boundedMaxHeight =
    kbMaxHeight !== null
      ? typeof maxHeight === 'number'
        ? Math.min(maxHeight, kbMaxHeight)
        : kbMaxHeight
      : maxHeight;
  const effectivePaddingBottom = kbMaxHeight !== null ? 14 : paddingBottom;

  return (
    <Modal
      visible={mounted}
      animationType="none"
      transparent
      onRequestClose={onClose}
    >
      <View ref={backdropRef} collapsable={false} style={styles.sheetBackdrop}>
        <Animated.View style={[styles.sheetScrim, scrimStyle]}>
          <Pressable
            style={styles.sheetScrimTap}
            onPress={() => {
              Keyboard.dismiss();
              onClose();
            }}
          />
        </Animated.View>
        <Animated.View
          style={[
            styles.sheetCard,
            { paddingBottom: effectivePaddingBottom, maxHeight: boundedMaxHeight },
            sheetAnimStyle,
            shiftStyle,
          ]}
        >
          <View style={styles.sheetHandle} />
          <BottomSheetKeyboardContext.Provider value={contextValue}>
            {children}
          </BottomSheetKeyboardContext.Provider>
        </Animated.View>
        <ToastViewport inModal />
      </View>
    </Modal>
  );
}

export function BrandLogo({ size = 40 }: { size?: number }) {
  const radius = Math.round(size * 0.26);
  return (
    <View
      style={[
        styles.logoFrame,
        { width: size, height: size, borderRadius: radius },
      ]}
    >
      <Image
        source={BRAND_LOGO}
        style={{ width: size, height: size, borderRadius: radius }}
        resizeMode="cover"
        accessibilityLabel="GLAD Studio logo"
      />
    </View>
  );
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

interface ScalePressableProps extends PressableProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  scaleTo?: number;
}

export function ScalePressable({
  children,
  style,
  scaleTo = 0.988,
  onPressIn,
  onPressOut,
  disabled,
  ...rest
}: ScalePressableProps) {
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.get() }],
    opacity: opacity.get(),
  }));

  return (
    <AnimatedPressable
      disabled={disabled}
      onPressIn={(e) => {
        if (!disabled) {
          scale.set(withTiming(scaleTo, { duration: 90, easing: SMOOTH_EASE }));
          opacity.set(withTiming(0.84, { duration: 90, easing: SMOOTH_EASE }));
        }
        onPressIn?.(e);
      }}
      onPressOut={(e) => {
        scale.set(withTiming(1, { duration: 130, easing: SMOOTH_EASE }));
        opacity.set(withTiming(1, { duration: 130, easing: SMOOTH_EASE }));
        onPressOut?.(e);
      }}
      style={[style, animStyle]}
      {...rest}
    >
      {children}
    </AnimatedPressable>
  );
}

export function AnimatedSection({
  children,
  delay = 0,
  style,
}: {
  children: React.ReactNode;
  delay?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const enteringConfig = useMemo(
    () => FadeIn.delay(Math.min(delay, 160)).duration(200).easing(SMOOTH_EASE),
    [delay]
  );

  return (
    <Animated.View
      needsOffscreenAlphaCompositing
      entering={enteringConfig}
      style={style}
    >
      {children}
    </Animated.View>
  );
}

export function AnimatedProgressBar({
  progress,
  trackColor = GladColors.surface2,
  fillColor = GladColors.primary,
  height = 8,
}: {
  progress: number;
  trackColor?: string;
  fillColor?: string;
  height?: number;
}) {
  const clamped = Math.max(0, Math.min(1, progress));
  const widthPct = useSharedValue(clamped);

  useEffect(() => {
    widthPct.set(withTiming(clamped, { duration: 260, easing: SMOOTH_EASE }));
  }, [clamped, widthPct]);

  const fillStyle = useAnimatedStyle(() => ({
    width: `${Math.round(widthPct.get() * 100)}%`,
  }));

  return (
    <View
      style={[
        styles.progressTrack,
        { backgroundColor: trackColor, height, borderRadius: height / 2 },
      ]}
    >
      <Animated.View
        style={[
          styles.progressFill,
          { backgroundColor: fillColor, borderRadius: height / 2 },
          fillStyle,
        ]}
      />
    </View>
  );
}

export function useCollapsingHeader() {
  const scrollY = useSharedValue(0);
  const scrollRef = useRef<React.ComponentRef<typeof Animated.ScrollView> | null>(null);
  const isMomentum = useSharedValue(false);
  const [headerHeight, setHeaderHeightState] = useState(164);
  const setHeaderHeight = useCallback((next: number) => {
    const rounded = Math.round(next);
    setHeaderHeightState((prev) => (prev === rounded ? prev : rounded));
  }, []);

  const snapScrollToEndpoint = useCallback((y: number) => {
    if (y > 1 && y < COLLAPSE_DISTANCE) {
      const targetY = y >= COLLAPSE_DISTANCE * 0.48 ? COLLAPSE_DISTANCE : 0;
      scrollRef.current?.scrollTo({ y: targetY, animated: true });
    }
  }, []);

  const scrollHandler = useAnimatedScrollHandler({
    onScroll: (event) => {
      scrollY.set(Math.max(0, event.contentOffset.y));
    },
    onBeginDrag: () => {
      isMomentum.set(false);
    },
    onMomentumBegin: () => {
      isMomentum.set(true);
    },
    onEndDrag: (event) => {
      const vy = Math.abs(event.velocity?.y ?? 0);
      if (vy < 0.08 && !isMomentum.get()) {
        const y = Math.max(0, event.contentOffset.y);
        if (y > 1 && y < COLLAPSE_DISTANCE) {
          runOnJS(snapScrollToEndpoint)(y);
        }
      }
    },
    onMomentumEnd: (event) => {
      isMomentum.set(false);
      const y = Math.max(0, event.contentOffset.y);
      if (y > 1 && y < COLLAPSE_DISTANCE) {
        runOnJS(snapScrollToEndpoint)(y);
      }
    },
  });

  return { scrollY, scrollRef, scrollHandler, headerHeight, setHeaderHeight };
}

export interface HeaderRightAction {
  icon: keyof typeof Ionicons.glyphMap;
  onPress: () => void;
  variant?: 'surface' | 'primary';
  accessibilityLabel?: string;
}

export interface HeaderRightBadge {
  label: string;
  tone?: PillTone;
}

type SegmentPos = 'only' | 'first' | 'middle' | 'last';

function getSegmentStyle(pos: SegmentPos, isBadge = false) {
  if (pos === 'only') {
    return isBadge ? styles.soloBadgePill : styles.soloActionBtn;
  }
  if (pos === 'first') {
    return isBadge ? styles.connectedLeftBadge : styles.connectedLeftBtn;
  }
  if (pos === 'middle') {
    return isBadge ? styles.connectedMiddleBadge : styles.connectedMiddleBtn;
  }
  return isBadge ? styles.connectedRightBadge : styles.connectedRightBtn;
}

function HeaderSyncButton({
  onSync,
  isSyncing = false,
  segmentPos = 'only',
}: {
  onSync: () => void;
  isSyncing?: boolean;
  segmentPos?: SegmentPos;
}) {
  const rotation = useSharedValue(0);

  useEffect(() => {
    if (isSyncing) {
      rotation.set(0);
      rotation.set(
        withRepeat(
          withTiming(360, { duration: 750, easing: Easing.linear }),
          -1,
          false
        )
      );
    } else {
      cancelAnimation(rotation);
      if (rotation.get() !== 0) {
        rotation.set(withTiming(0, { duration: 180, easing: SMOOTH_EASE }));
      }
    }
    return () => {
      cancelAnimation(rotation);
    };
  }, [isSyncing, rotation]);

  const iconAnimStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${rotation.get()}deg` }],
  }));

  return (
    <ScalePressable
      onPress={onSync}
      disabled={isSyncing}
      accessibilityLabel="Sync workspace data"
      style={[getSegmentStyle(segmentPos), styles.connectedRightSurface]}
    >
      <Animated.View style={iconAnimStyle}>
        <Ionicons name="sync-outline" size={18} color={GladColors.fg} />
      </Animated.View>
    </ScalePressable>
  );
}

const COLLAPSE_DISTANCE = 84;
const COLLAPSED_HEADER_HEIGHT = 64;

export function BrandHeader({
  eyebrow,
  title,
  subtitle,
  rightSlot,
  rightAction,
  rightBadge,
  fixed = false,
  scrollY,
  onSync,
  isSyncing = false,
  onBack,
  onHeightChange,
  showSignOut = true,
}: {
  eyebrow?: string;
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
  rightAction?: HeaderRightAction;
  rightBadge?: HeaderRightBadge;
  fixed?: boolean;
  scrollY?: SharedValue<number>;
  onSync?: () => void;
  isSyncing?: boolean;
  onBack?: () => void;
  onHeightChange?: (height: number) => void;
  showSignOut?: boolean;
}) {
  const auth = useOptionalAuth();
  const toast = useOptionalToast();
  const [signOutConfirmOpen, setSignOutConfirmOpen] = useState(false);
  const titleWidth = useSharedValue(0);
  const initialHeight = subtitle ? 164 : 118;
  const expandedHeight = useSharedValue(initialHeight);
  const [measuredExpandedHeight, setMeasuredExpandedHeight] = useState(initialHeight);
  const lastEmittedHeightRef = useRef(0);
  const headerProgress = useSharedValue(0);
  const latchTarget = useSharedValue(-1);
  const snapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const clearHeaderSnapTimer = useCallback(() => {
    if (snapTimerRef.current) {
      clearTimeout(snapTimerRef.current);
      snapTimerRef.current = null;
    }
  }, []);

  const scheduleHeaderSnap = useCallback(() => {
    if (!scrollY) return;
    if (snapTimerRef.current) clearTimeout(snapTimerRef.current);
    snapTimerRef.current = setTimeout(() => {
      snapTimerRef.current = null;
      const curY = Math.max(0, scrollY.get());
      if (curY > 1 && curY < COLLAPSE_DISTANCE) {
        const target = curY >= COLLAPSE_DISTANCE * 0.48 ? 1 : 0;
        latchTarget.set(target);
        headerProgress.set(
          withTiming(target, { duration: 200, easing: SMOOTH_EASE })
        );
      }
    }, 115);
  }, [headerProgress, latchTarget, scrollY]);

  useEffect(() => {
    return () => {
      if (snapTimerRef.current) clearTimeout(snapTimerRef.current);
    };
  }, []);

  useAnimatedReaction(
    () => (scrollY ? Math.max(0, scrollY.get()) : 0),
    (y) => {
      if (!scrollY) return;
      if (y <= 1) {
        latchTarget.set(-1);
        cancelAnimation(headerProgress);
        headerProgress.set(0);
        runOnJS(clearHeaderSnapTimer)();
        return;
      }
      if (y >= COLLAPSE_DISTANCE) {
        latchTarget.set(1);
        if (headerProgress.get() < 0.999) {
          headerProgress.set(
            withTiming(1, { duration: 180, easing: SMOOTH_EASE })
          );
        } else {
          headerProgress.set(1);
        }
        runOnJS(clearHeaderSnapTimer)();
        return;
      }

      const mode = latchTarget.get();
      if (mode === -1) {
        cancelAnimation(headerProgress);
        headerProgress.set(y / COLLAPSE_DISTANCE);
        runOnJS(scheduleHeaderSnap)();
      } else if (mode === 0) {
        if (y > COLLAPSE_DISTANCE * 0.56) {
          latchTarget.set(1);
          headerProgress.set(
            withTiming(1, { duration: 210, easing: SMOOTH_EASE })
          );
          runOnJS(clearHeaderSnapTimer)();
        }
      } else if (y < COLLAPSE_DISTANCE * 0.36) {
        latchTarget.set(0);
        headerProgress.set(
          withTiming(0, { duration: 210, easing: SMOOTH_EASE })
        );
        runOnJS(clearHeaderSnapTimer)();
      }
    }
  );

  const headerBgAnimStyle = useAnimatedStyle(() => {
    if (!scrollY) return {};
    const p = headerProgress.get();
    const collapseDelta = Math.max(0, expandedHeight.get() - COLLAPSED_HEADER_HEIGHT);
    return {
      transform: [{ translateY: interpolate(p, [0, 1], [0, -collapseDelta]) }],
    };
  });

  const eyebrowAnimStyle = useAnimatedStyle(() => {
    if (!scrollY) return {};
    const ep = interpolate(headerProgress.get(), [0, 0.45], [0, 1], Extrapolation.CLAMP);
    return {
      opacity: 1 - ep,
      transform: [{ translateY: interpolate(ep, [0, 1], [0, -14]) }],
    };
  });

  const collapsedTitleAnimStyle = useAnimatedStyle(() => {
    if (!scrollY) return { opacity: 0 };
    const opacity = interpolate(
      headerProgress.get(),
      [0.78, 1],
      [0, 1],
      Extrapolation.CLAMP
    );
    return { opacity };
  });

  const titleAnimStyle = useAnimatedStyle(() => {
    if (!scrollY) return {};
    const p = headerProgress.get();
    const theta = p * (Math.PI / 2);
    // Quarter-circle arc: sweeps right first (sin), then curves upward (1 - cos)
    const arcX = Math.sin(theta);
    const arcY = 1 - Math.cos(theta);
    const scale = interpolate(p, [0, 1], [1, 0.667]);
    const w = titleWidth.get();
    const translateX = 44 * arcX - ((1 - scale) * w) / 2;
    const translateY = -48 * arcY;
    const opacity = interpolate(p, [0.78, 1], [1, 0], Extrapolation.CLAMP);
    return {
      opacity,
      transform: [{ translateX }, { translateY }, { scale }],
    };
  });

  const subtitleAnimStyle = useAnimatedStyle(() => {
    if (!scrollY) return {};
    const sp = interpolate(headerProgress.get(), [0, 0.45], [0, 1], Extrapolation.CLAMP);
    return {
      opacity: 1 - sp,
      transform: [{ translateY: interpolate(sp, [0, 1], [0, -14]) }],
    };
  });

  const hasMiddleControl = Boolean(rightAction || rightBadge);
  const canSignOut = Boolean(showSignOut && auth?.user);
  const badgePalette = PILL_PALETTE[rightBadge?.tone ?? 'neutral'];

  const segmentKinds: ('sync' | 'middle' | 'signout')[] = [];
  if (onSync) segmentKinds.push('sync');
  if (hasMiddleControl) segmentKinds.push('middle');
  if (canSignOut) segmentKinds.push('signout');

  const positionFor = (kind: 'sync' | 'middle' | 'signout'): SegmentPos => {
    const idx = segmentKinds.indexOf(kind);
    if (segmentKinds.length <= 1 || idx === -1) return 'only';
    if (idx === 0) return 'first';
    if (idx === segmentKinds.length - 1) return 'last';
    return 'middle';
  };

  const isClubbed = segmentKinds.length >= 2;

  const actionsContent = (
    <View style={[styles.headerActions, isClubbed && styles.headerActionsConnected]}>
      {onSync ? (
        <HeaderSyncButton
          onSync={onSync}
          isSyncing={isSyncing}
          segmentPos={positionFor('sync')}
        />
      ) : null}
      {rightAction ? (
        <ScalePressable
          onPress={rightAction.onPress}
          accessibilityLabel={rightAction.accessibilityLabel}
          style={[
            getSegmentStyle(positionFor('middle')),
            rightAction.variant === 'primary'
              ? styles.connectedRightPrimary
              : styles.connectedRightSurface,
          ]}
        >
          <Ionicons
            name={rightAction.icon}
            size={rightAction.icon === 'add' || rightAction.icon === 'close' ? 21 : 19}
            color={rightAction.variant === 'primary' ? '#FFFFFF' : GladColors.fg}
          />
        </ScalePressable>
      ) : rightBadge ? (
        <View
          style={[
            getSegmentStyle(positionFor('middle'), true),
            { backgroundColor: badgePalette.bg },
            rightBadge.tone === 'neutral' && styles.connectedRightSurfaceBorder,
          ]}
        >
          <Text
            style={[styles.connectedBadgeText, { color: badgePalette.fg }]}
            numberOfLines={1}
          >
            {rightBadge.label}
          </Text>
        </View>
      ) : (
        rightSlot
      )}
      {canSignOut ? (
        <ScalePressable
          onPress={() => setSignOutConfirmOpen(true)}
          accessibilityLabel="Sign out"
          style={[getSegmentStyle(positionFor('signout')), styles.connectedSignOutBtn]}
        >
          <Ionicons name="log-out-outline" size={18} color={GladColors.danger} />
        </ScalePressable>
      ) : null}
    </View>
  );

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.headerWrap,
        fixed && styles.headerWrapFixed,
        scrollY ? styles.headerWrapOverlay : null,
      ]}
    >
      {scrollY ? (
        <>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.headerBgCollapsible,
              { height: measuredExpandedHeight },
              headerBgAnimStyle,
            ]}
          />
          <View pointerEvents="none" style={styles.headerBgTopRail} />
        </>
      ) : null}

      <View style={styles.topRow}>
        <View style={styles.brandRow}>
          {onBack ? (
            <ScalePressable
              onPress={onBack}
              accessibilityLabel="Go back"
              style={styles.backCircleBtn}
            >
              <Ionicons name="arrow-back" size={18} color={GladColors.fg} />
            </ScalePressable>
          ) : (
            <BrandLogo size={34} />
          )}
          <View style={styles.brandTextWrap}>
            <Animated.View style={eyebrowAnimStyle}>
              {eyebrow ? (
                <Text
                  style={styles.eyebrow}
                  numberOfLines={1}
                  adjustsFontSizeToFit
                  minimumFontScale={0.8}
                >
                  {eyebrow}
                </Text>
              ) : null}
            </Animated.View>
            {scrollY ? (
              <Animated.View
                pointerEvents="none"
                style={[styles.collapsedTitleWrap, collapsedTitleAnimStyle]}
              >
                <Text
                  style={styles.collapsedTitle}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {title}
                </Text>
              </Animated.View>
            ) : null}
          </View>
        </View>
        {actionsContent}
      </View>

      <View
        pointerEvents="none"
        onLayout={(e) => {
          const lowerH = e.nativeEvent.layout.height;
          const total = Math.round(10 + 44 + lowerH + 12);
          if (total > 0 && total !== lastEmittedHeightRef.current) {
            lastEmittedHeightRef.current = total;
            expandedHeight.set(total);
            setMeasuredExpandedHeight(total);
            onHeightChange?.(total);
          }
        }}
      >
        <Animated.View
          onLayout={(e) => {
            const w = Math.round(e.nativeEvent.layout.width);
            if (w > 0) {
              titleWidth.set(w);
            }
          }}
          style={[styles.titleAlignLeft, titleAnimStyle]}
        >
          <Text style={styles.title}>{title}</Text>
        </Animated.View>

        {subtitle ? (
          <Animated.Text style={[styles.subtitle, subtitleAnimStyle]}>
            {subtitle}
          </Animated.Text>
        ) : null}
      </View>

      {canSignOut ? (
        <SignOutConfirmSheet
          visible={signOutConfirmOpen}
          email={auth?.user?.email}
          onCancel={() => setSignOutConfirmOpen(false)}
          onConfirm={() => {
            setSignOutConfirmOpen(false);
            auth?.signOut();
            toast?.info('Signed out');
          }}
        />
      ) : null}
    </View>
  );
}

export function SignOutConfirmSheet({
  visible,
  email,
  onCancel,
  onConfirm,
}: {
  visible: boolean;
  email?: string;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const [mounted, setMounted] = useState(visible);
  const toastCtx = useOptionalToast();
  const backdropOpacity = useSharedValue(visible ? 1 : 0);
  const dialogOpacity = useSharedValue(visible ? 1 : 0);
  const dialogScale = useSharedValue(visible ? 1 : 0.94);

  if (visible && !mounted) {
    setMounted(true);
  }

  useEffect(() => {
    if (!mounted || !toastCtx) return;
    return toastCtx.registerModalHost();
  }, [mounted, toastCtx]);

  useEffect(() => {
    if (visible) {
      backdropOpacity.set(0);
      dialogOpacity.set(0);
      dialogScale.set(0.94);
      requestAnimationFrame(() => {
        backdropOpacity.set(withTiming(1, { duration: 200, easing: SMOOTH_EASE }));
        dialogOpacity.set(withTiming(1, { duration: 200, easing: SMOOTH_EASE }));
        dialogScale.set(withTiming(1, { duration: 220, easing: SMOOTH_EASE }));
      });
      return;
    }

    if (!mounted) return;
    backdropOpacity.set(withTiming(0, { duration: 170, easing: Easing.in(Easing.cubic) }));
    dialogOpacity.set(withTiming(0, { duration: 160, easing: Easing.in(Easing.cubic) }));
    dialogScale.set(withTiming(0.95, { duration: 160, easing: Easing.in(Easing.cubic) }));
    const timer = setTimeout(() => setMounted(false), 180);
    return () => clearTimeout(timer);
  }, [visible, mounted, backdropOpacity, dialogOpacity, dialogScale]);

  const scrimStyle = useAnimatedStyle(() => ({
    opacity: backdropOpacity.get(),
  }));

  const dialogStyle = useAnimatedStyle(() => ({
    opacity: dialogOpacity.get(),
    transform: [{ scale: dialogScale.get() }],
  }));

  if (!mounted) return null;

  return (
    <Modal
      visible={mounted}
      animationType="none"
      transparent
      statusBarTranslucent
      onRequestClose={onCancel}
    >
      <View style={styles.confirmBackdrop}>
        <Animated.View style={[styles.sheetScrim, scrimStyle]}>
          <Pressable style={styles.sheetScrimTap} onPress={onCancel} />
        </Animated.View>
        <Animated.View style={[styles.confirmCard, dialogStyle]}>
          <View style={styles.confirmIconWrap}>
            <Ionicons name="log-out-outline" size={22} color={GladColors.danger} />
          </View>
          <View style={styles.confirmCopy}>
            <Text style={styles.confirmTitle}>Sign out of GLAD Studio?</Text>
            <Text style={styles.confirmSub} numberOfLines={3}>
              {email
                ? `You'll be signed out of ${email} and returned to the login screen.`
                : "You'll be returned to the login screen."}
            </Text>
          </View>
          <View style={styles.confirmActions}>
            <ScalePressable onPress={onCancel} style={styles.confirmCancelBtn}>
              <Text style={styles.confirmCancelText}>Cancel</Text>
            </ScalePressable>
            <ScalePressable onPress={onConfirm} style={styles.confirmDangerBtn}>
              <Ionicons name="log-out-outline" size={16} color="#FFFFFF" />
              <Text style={styles.confirmDangerText}>Sign out</Text>
            </ScalePressable>
          </View>
        </Animated.View>
        <ToastViewport inModal />
      </View>
    </Modal>
  );
}

export function FounderAvatar({
  name,
  email,
  size = 44,
  borderRadius,
  bgColor,
  fallbackBg = GladColors.dark,
  fallbackTextColor = GladColors.cyanAccent,
  style,
}: {
  name?: string | null;
  email?: string | null;
  size?: number;
  borderRadius?: number;
  bgColor?: string;
  fallbackBg?: string;
  fallbackTextColor?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const radius = borderRadius ?? Math.round(size * 0.32);
  const portrait = getFounderPortrait(name, email);

  if (portrait) {
    const frame = getAvatarFrameStyle(portrait, size);
    return (
      <View
        style={[
          {
            width: size,
            height: size,
            borderRadius: radius,
            backgroundColor: bgColor ?? portrait.bg,
            overflow: 'hidden',
            borderWidth: 1,
            borderColor: 'rgba(15, 23, 42, 0.06)',
            position: 'relative',
            flexShrink: 0,
          },
          style,
        ]}
      >
        <Image
          source={portrait.source}
          resizeMode="contain"
          style={{
            position: 'absolute',
            width: frame.width,
            height: frame.height,
            left: frame.left,
            top: frame.top,
          }}
        />
      </View>
    );
  }

  const initials =
    (name ?? '')
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase() ?? '')
      .join('') || '?';

  return (
    <View
      style={[
        {
          width: size,
          height: size,
          borderRadius: radius,
          backgroundColor: bgColor ?? fallbackBg,
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
        },
        style,
      ]}
    >
      <Text
        style={{
          fontFamily: GladFonts.bold,
          fontSize: Math.max(10, Math.round(size * 0.32)),
          color: fallbackTextColor,
        }}
      >
        {initials}
      </Text>
    </View>
  );
}

export type PillTone =
  | 'neutral'
  | 'primary'
  | 'violet'
  | 'accent'
  | 'success'
  | 'warning'
  | 'danger'
  | 'dark';

const PILL_PALETTE: Record<PillTone, { bg: string; fg: string }> = {
  neutral: { bg: GladColors.surface2, fg: GladColors.fgMuted },
  primary: { bg: GladColors.primarySoft, fg: GladColors.primaryInk },
  violet: { bg: GladColors.violetSoft, fg: GladColors.violet },
  accent: { bg: GladColors.primarySoft, fg: GladColors.primaryInk },
  success: { bg: GladColors.successSoft, fg: GladColors.success },
  warning: { bg: GladColors.warningSoft, fg: GladColors.warning },
  danger: { bg: GladColors.dangerSoft, fg: GladColors.danger },
  dark: { bg: GladColors.railBg, fg: GladColors.railFg },
};

export function StatusPill({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: PillTone;
}) {
  const active = PILL_PALETTE[tone];

  return (
    <View style={[styles.pill, { backgroundColor: active.bg }]}>
      <Text style={[styles.pillText, { color: active.fg }]} numberOfLines={1}>
        {label}
      </Text>
    </View>
  );
}

export function CardDetailsButton({
  onPress,
  label = 'Details',
}: {
  onPress: () => void;
  label?: string;
}) {
  return (
    <ScalePressable
      onPress={onPress}
      accessibilityLabel={label}
      style={styles.detailsPillBtn}
    >
      <Text style={styles.detailsPillText}>{label}</Text>
      <Ionicons name="chevron-forward" size={14} color={GladColors.primary} />
    </ScalePressable>
  );
}

export function DetailRow({
  label,
  value,
}: {
  label: string;
  value: string;
}) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailRowLabel}>{label}</Text>
      <Text style={styles.detailRowValue}>{value}</Text>
    </View>
  );
}

const BOTTOM_FADE_ALPHAS = [
  0, 0.02, 0.05, 0.09, 0.14, 0.2, 0.27, 0.35, 0.44, 0.53,
  0.62, 0.71, 0.79, 0.86, 0.91, 0.95, 0.97, 0.99, 1, 1,
];

export function BottomEdgeFade({
  fadeHeight = 48,
  colorRgb = '244, 246, 251',
}: {
  fadeHeight?: number;
  colorRgb?: string;
}) {
  const insets = useSafeAreaInsets();
  return (
    <View pointerEvents="none" style={styles.bottomEdgeFadeRoot}>
      <View style={{ height: fadeHeight }}>
        {BOTTOM_FADE_ALPHAS.map((alpha, idx) => (
          <View
            key={idx}
            style={{
              flex: 1,
              backgroundColor: `rgba(${colorRgb}, ${alpha})`,
            }}
          />
        ))}
      </View>
      <View
        style={{
          height: Math.max(insets.bottom, 6),
          backgroundColor: `rgb(${colorRgb})`,
        }}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  headerWrap: {
    paddingTop: 4,
    paddingBottom: 8,
    gap: 6,
  },
  headerWrapFixed: {
    paddingHorizontal: 20,
    paddingTop: 10,
    paddingBottom: 12,
    backgroundColor: GladColors.bg,
  },
  headerWrapOverlay: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 20,
    backgroundColor: 'transparent',
    gap: 0,
  },
  headerBgCollapsible: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    backgroundColor: GladColors.bg,
  },
  headerBgTopRail: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: COLLAPSED_HEADER_HEIGHT,
    backgroundColor: GladColors.bg,
  },
  topRow: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  headerActionsConnected: {
    gap: 3,
  },
  syncCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: GladColors.surface,
    borderWidth: 1,
    borderColor: GladColors.lineSolid,
    alignItems: 'center',
    justifyContent: 'center',
    ...GladShadows.card,
  },
  connectedLeftBtn: {
    width: 40,
    height: 38,
    borderTopLeftRadius: 19,
    borderBottomLeftRadius: 19,
    borderTopRightRadius: 6,
    borderBottomRightRadius: 6,
    backgroundColor: GladColors.surface,
    borderWidth: 1,
    borderColor: GladColors.lineSolid,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connectedMiddleBtn: {
    width: 38,
    height: 38,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connectedRightBtn: {
    width: 40,
    height: 38,
    borderTopLeftRadius: 6,
    borderBottomLeftRadius: 6,
    borderTopRightRadius: 19,
    borderBottomRightRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  soloActionBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connectedRightSurface: {
    backgroundColor: GladColors.surface,
    borderWidth: 1,
    borderColor: GladColors.lineSolid,
  },
  connectedSignOutBtn: {
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  connectedRightSurfaceBorder: {
    borderWidth: 1,
    borderColor: GladColors.lineSolid,
  },
  connectedRightPrimary: {
    backgroundColor: GladColors.primary,
  },
  connectedLeftBadge: {
    height: 38,
    paddingHorizontal: 13,
    borderTopLeftRadius: 19,
    borderBottomLeftRadius: 19,
    borderTopRightRadius: 6,
    borderBottomRightRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connectedMiddleBadge: {
    height: 38,
    paddingHorizontal: 12,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connectedRightBadge: {
    height: 38,
    paddingHorizontal: 13,
    borderTopLeftRadius: 6,
    borderBottomLeftRadius: 6,
    borderTopRightRadius: 19,
    borderBottomRightRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
  },
  soloBadgePill: {
    height: 34,
    paddingHorizontal: 13,
    borderRadius: 17,
    alignItems: 'center',
    justifyContent: 'center',
  },
  connectedBadgeText: {
    fontFamily: GladFonts.semibold,
    fontSize: 12,
    letterSpacing: 0.25,
    textTransform: 'capitalize',
  },
  backCircleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: GladColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...GladShadows.card,
  },
  brandRow: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minWidth: 0,
  },
  brandTextWrap: {
    flex: 1,
    minWidth: 0,
    height: 44,
    justifyContent: 'center',
  },
  collapsedTitleWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    justifyContent: 'center',
  },
  collapsedTitle: {
    fontFamily: GladFonts.bold,
    fontSize: 22,
    letterSpacing: -0.6,
    color: GladColors.fg,
    lineHeight: 32,
    paddingVertical: 2,
    includeFontPadding: true,
  },
  logoFrame: {
    overflow: 'hidden',
    backgroundColor: GladColors.dark,
  },
  eyebrow: {
    fontFamily: GladFonts.semibold,
    fontSize: 13,
    letterSpacing: 0.45,
    textTransform: 'uppercase',
    color: GladColors.primary,
  },
  title: {
    fontFamily: GladFonts.bold,
    fontSize: 33,
    letterSpacing: -0.9,
    color: GladColors.fg,
    lineHeight: 44,
    paddingBottom: 4,
    includeFontPadding: true,
  },
  titleAlignLeft: {
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  subtitle: {
    fontFamily: GladFonts.regular,
    fontSize: 14,
    lineHeight: 20,
    color: GladColors.fgMuted,
    marginTop: 2,
  },
  pill: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: GladRadii.pill,
    alignSelf: 'flex-start',
    flexShrink: 0,
    maxWidth: '100%',
  },
  pillText: {
    fontFamily: GladFonts.semibold,
    fontSize: 11,
    letterSpacing: 0.3,
    textTransform: 'capitalize',
  },
  progressTrack: {
    width: '100%',
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
  },
  sheetBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalScrollViewport: {
    flexShrink: 1,
  },
  sheetScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(6, 9, 20, 0.56)',
  },
  sheetScrimTap: {
    flex: 1,
  },
  sheetCard: {
    backgroundColor: GladColors.bg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 10,
    paddingHorizontal: 20,
    gap: 12,
    overflow: 'hidden',
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: GladColors.lineSolid,
    alignSelf: 'center',
  },
  detailsPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: GladRadii.pill,
    backgroundColor: GladColors.primarySoft,
    flexShrink: 0,
  },
  detailsPillText: {
    fontFamily: GladFonts.bold,
    fontSize: 12,
    color: GladColors.primary,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
    paddingVertical: 9,
    borderBottomWidth: 1,
    borderBottomColor: GladColors.line,
  },
  detailRowLabel: {
    fontFamily: GladFonts.semibold,
    fontSize: 12.5,
    color: GladColors.fgMuted,
  },
  detailRowValue: {
    fontFamily: GladFonts.semibold,
    fontSize: 13,
    color: GladColors.fg,
    flex: 1,
    minWidth: 0,
    textAlign: 'right',
  },
  bottomEdgeFadeRoot: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    zIndex: 1,
  },
  confirmBackdrop: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  confirmCard: {
    width: '100%',
    maxWidth: 360,
    backgroundColor: GladColors.bg,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: GladColors.line,
    paddingHorizontal: 22,
    paddingVertical: 22,
    alignItems: 'center',
    gap: 14,
    shadowColor: '#060914',
    shadowOffset: { width: 0, height: 14 },
    shadowOpacity: 0.16,
    shadowRadius: 28,
    elevation: 14,
  },
  confirmCopy: {
    alignItems: 'center',
    gap: 6,
  },
  confirmIconWrap: {
    width: 48,
    height: 48,
    borderRadius: 16,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmTitle: {
    fontFamily: GladFonts.bold,
    fontSize: 18,
    color: GladColors.fg,
    textAlign: 'center',
  },
  confirmSub: {
    fontFamily: GladFonts.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: GladColors.fgMuted,
    textAlign: 'center',
  },
  confirmActions: {
    flexDirection: 'row',
    width: '100%',
    gap: 10,
    marginTop: 4,
  },
  confirmCancelBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: GladColors.surface2,
    borderRadius: GladRadii.pill,
    paddingVertical: 13,
  },
  confirmCancelText: {
    fontFamily: GladFonts.semibold,
    fontSize: 14,
    color: GladColors.fg,
  },
  confirmDangerBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: GladColors.danger,
    borderRadius: GladRadii.pill,
    paddingVertical: 13,
  },
  confirmDangerText: {
    fontFamily: GladFonts.bold,
    fontSize: 14,
    color: '#FFFFFF',
  },
});
