import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import { GladColors, GladFonts, GladShadows } from '@/constants/gladTheme';

export type ToastTone = 'success' | 'error' | 'info';

interface ToastState {
  id: number;
  tone: ToastTone;
  message: string;
  detail?: string;
}

interface ToastActionsValue {
  registerModalHost: () => () => void;
  showToast: (
    tone: ToastTone,
    message: string,
    detailOrDuration?: string | number,
    durationMs?: number
  ) => void;
  success: (message: string, detail?: string) => void;
  error: (message: string, detail?: string) => void;
  info: (message: string, detail?: string) => void;
  dismiss: () => void;
}

interface ToastStateValue {
  activeToast: ToastState | null;
  modalOpenCount: number;
}

const ToastActionsContext = createContext<ToastActionsValue | null>(null);
const ToastStateContext = createContext<ToastStateValue | null>(null);

const TOAST_EASE = Easing.out(Easing.cubic);

export function ToastViewport({ inModal = false }: { inModal?: boolean }) {
  const actions = useContext(ToastActionsContext);
  const state = useContext(ToastStateContext);
  const insets = useSafeAreaInsets();
  const [rendered, setRendered] = useState<ToastState | null>(null);
  const opacity = useSharedValue(0);
  const translateY = useSharedValue(-12);
  const scale = useSharedValue(0.96);

  const activeToast = state?.activeToast ?? null;
  const shouldRenderHere = inModal || (state?.modalOpenCount ?? 0) === 0;

  if (activeToast && rendered?.id !== activeToast.id) {
    setRendered(activeToast);
  }

  useEffect(() => {
    if (activeToast) {
      opacity.set(0);
      translateY.set(-10);
      scale.set(0.96);
      requestAnimationFrame(() => {
        opacity.set(withTiming(1, { duration: 190, easing: TOAST_EASE }));
        translateY.set(withTiming(0, { duration: 220, easing: TOAST_EASE }));
        scale.set(withTiming(1, { duration: 220, easing: TOAST_EASE }));
      });
      return;
    }

    if (!rendered) return;
    opacity.set(withTiming(0, { duration: 160, easing: Easing.in(Easing.cubic) }));
    translateY.set(withTiming(-8, { duration: 160, easing: Easing.in(Easing.cubic) }));
    scale.set(withTiming(0.97, { duration: 160, easing: Easing.in(Easing.cubic) }));
    const timer = setTimeout(() => setRendered(null), 170);
    return () => clearTimeout(timer);
  }, [activeToast, rendered, opacity, translateY, scale]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.get(),
    transform: [{ translateY: translateY.get() }, { scale: scale.get() }],
  }));

  if (!shouldRenderHere || !rendered) return null;

  const toneConfig = {
    success: {
      bg: '#0B1120',
      border: 'rgba(255, 255, 255, 0.12)',
      fg: '#F8FAFC',
      detailFg: 'rgba(248, 250, 252, 0.72)',
      icon: 'checkmark' as const,
      iconColor: '#34D399',
      iconBg: 'rgba(52, 211, 153, 0.16)',
      closeColor: 'rgba(248, 250, 252, 0.56)',
    },
    error: {
      bg: '#FFFFFF',
      border: '#FECACA',
      fg: GladColors.fg,
      detailFg: GladColors.fgMuted,
      icon: 'alert' as const,
      iconColor: '#DC2626',
      iconBg: '#FEE2E2',
      closeColor: GladColors.fgDim,
    },
    info: {
      bg: '#FFFFFF',
      border: '#DBEAFE',
      fg: GladColors.fg,
      detailFg: GladColors.fgMuted,
      icon: 'information' as const,
      iconColor: GladColors.primary,
      iconBg: GladColors.primarySoft,
      closeColor: GladColors.fgDim,
    },
  }[rendered.tone];

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.viewport,
        { top: Math.max(insets.top, 12) + 8 },
      ]}
    >
      <Animated.View
        style={[
          styles.toastCard,
          {
            backgroundColor: toneConfig.bg,
            borderColor: toneConfig.border,
          },
          animStyle,
        ]}
      >
        <Pressable
          onPress={() => actions?.dismiss()}
          style={styles.toastPress}
        >
          <View style={[styles.iconHalo, { backgroundColor: toneConfig.iconBg }]}>
            <Ionicons name={toneConfig.icon} size={16} color={toneConfig.iconColor} />
          </View>
          <View style={styles.toastCopy}>
            <Text
              style={[
                rendered.detail ? styles.toastTitle : styles.toastText,
                { color: toneConfig.fg },
              ]}
              numberOfLines={2}
            >
              {rendered.message}
            </Text>
            {rendered.detail ? (
              <Text style={[styles.toastDetail, { color: toneConfig.detailFg }]} numberOfLines={2}>
                {rendered.detail}
              </Text>
            ) : null}
          </View>
          <Ionicons name="close" size={16} color={toneConfig.closeColor} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [activeToast, setActiveToast] = useState<ToastState | null>(null);
  const [modalOpenCount, setModalOpenCount] = useState(0);
  const nextIdRef = useRef(1);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const dismiss = useCallback(() => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setActiveToast(null);
  }, []);

  const showToast = useCallback(
    (
      tone: ToastTone,
      message: string,
      detailOrDuration?: string | number,
      durationMs?: number
    ) => {
      const cleaned = message.trim();
      if (!cleaned) return;
      const detail =
        typeof detailOrDuration === 'string' && detailOrDuration.trim()
          ? detailOrDuration.trim()
          : undefined;
      const resolvedDuration =
        typeof detailOrDuration === 'number' ? detailOrDuration : durationMs;

      if (timerRef.current) {
        clearTimeout(timerRef.current);
      }
      const id = nextIdRef.current++;
      setActiveToast({ id, tone, message: cleaned, detail });
      const timeout = resolvedDuration ?? (tone === 'error' ? 3600 : 2500);
      timerRef.current = setTimeout(() => {
        setActiveToast((curr) => (curr?.id === id ? null : curr));
        timerRef.current = null;
      }, timeout);
    },
    []
  );

  const registerModalHost = useCallback(() => {
    setModalOpenCount((c) => c + 1);
    return () => {
      setModalOpenCount((c) => Math.max(0, c - 1));
    };
  }, []);

  useEffect(() => {
    return () => {
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, []);

  const success = useCallback(
    (msg: string, detail?: string) => showToast('success', msg, detail),
    [showToast]
  );
  const error = useCallback(
    (msg: string, detail?: string) => showToast('error', msg, detail),
    [showToast]
  );
  const info = useCallback(
    (msg: string, detail?: string) => showToast('info', msg, detail),
    [showToast]
  );

  const actionsValue = useMemo<ToastActionsValue>(
    () => ({
      registerModalHost,
      showToast,
      success,
      error,
      info,
      dismiss,
    }),
    [registerModalHost, showToast, success, error, info, dismiss]
  );

  const stateValue = useMemo<ToastStateValue>(
    () => ({
      activeToast,
      modalOpenCount,
    }),
    [activeToast, modalOpenCount]
  );

  return (
    <ToastActionsContext.Provider value={actionsValue}>
      <ToastStateContext.Provider value={stateValue}>
        {children}
        <ToastViewport />
      </ToastStateContext.Provider>
    </ToastActionsContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastActionsContext);
  if (!ctx) {
    throw new Error('useToast must be used inside ToastProvider');
  }
  return ctx;
}

export function useOptionalToast() {
  return useContext(ToastActionsContext);
}

const styles = StyleSheet.create({
  viewport: {
    position: 'absolute',
    left: 16,
    right: 16,
    alignItems: 'center',
    zIndex: 9999,
    elevation: 28,
  },
  toastCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 22,
    borderWidth: 1,
    ...GladShadows.floating,
    elevation: 28,
  },
  toastPress: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  iconHalo: {
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  toastCopy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  toastTitle: {
    fontFamily: GladFonts.bold,
    fontSize: 13.5,
    lineHeight: 18,
  },
  toastText: {
    fontFamily: GladFonts.semibold,
    fontSize: 13,
    lineHeight: 18,
  },
  toastDetail: {
    fontFamily: GladFonts.regular,
    fontSize: 12.5,
    lineHeight: 17,
  },
});
