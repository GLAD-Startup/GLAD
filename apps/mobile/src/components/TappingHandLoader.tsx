import React, { useEffect } from 'react';
import { StyleProp, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Animated, {
  cancelAnimation,
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { GladColors, GladFonts } from '@/constants/gladTheme';

const HAND_SKIN = '#E4C560';
const STAGE_WIDTH = 176;
const STAGE_HEIGHT = 110;
const HAND_WIDTH = 80;
const HAND_HEIGHT = 60;
const TAP_SPEED_MS = 600;
const TAP_STAGGER_MS = 100;

const FINGER_SPECS = [
  { key: 'finger-1', scale: 0.4, color: '#9F8A43', delayMs: 0 },
  { key: 'finger-2', scale: 0.6, color: '#B69E4D', delayMs: TAP_STAGGER_MS },
  { key: 'finger-3', scale: 0.8, color: '#CDB156', delayMs: TAP_STAGGER_MS * 2 },
  { key: 'finger-4', scale: 1.0, color: HAND_SKIN, delayMs: TAP_STAGGER_MS * 3 },
] as const;

function TappingFinger({
  scale,
  color,
  delayMs,
}: {
  scale: number;
  color: string;
  delayMs: number;
}) {
  const angle = useSharedValue(10);

  useEffect(() => {
    const cycle = withRepeat(
      withSequence(
        withTiming(50, {
          duration: Math.round(TAP_SPEED_MS * 0.8),
          easing: Easing.inOut(Easing.ease),
        }),
        withTiming(10, {
          duration: Math.round(TAP_SPEED_MS * 0.2),
          easing: Easing.inOut(Easing.ease),
        }),
        withTiming(10, {
          duration: TAP_SPEED_MS,
        })
      ),
      -1,
      false
    );

    angle.set(delayMs > 0 ? withDelay(delayMs, cycle) : cycle);

    return () => {
      cancelAnimation(angle);
    };
  }, [angle, delayMs]);

  const fingerAnimStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: 32 },
      { translateY: 2.5 },
      { rotate: `${angle.get()}deg` },
      { scale },
      { translateX: -32 },
      { translateY: -2.5 },
    ],
  }));

  return (
    <Animated.View
      style={[
        tappingHandStyles.finger,
        { backgroundColor: color },
        fingerAnimStyle,
      ]}
    >
      <View
        style={[
          tappingHandStyles.fingerTip,
          { backgroundColor: color },
        ]}
      />
    </Animated.View>
  );
}

export function TappingHandLoader({
  scale = 1,
  label,
  style,
}: {
  scale?: number;
  label?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const effectiveScale = scale * 0.8;
  const scaledW = Math.round(STAGE_WIDTH * effectiveScale);
  const scaledH = Math.round(STAGE_HEIGHT * effectiveScale);

  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={label ?? 'Loading'}
      style={[tappingHandStyles.root, style]}
    >
      <View style={[tappingHandStyles.scalerBox, { width: scaledW, height: scaledH }]}>
        <View
          style={[
            tappingHandStyles.stage,
            {
              transform: [
                { translateX: (-STAGE_WIDTH * (1 - effectiveScale)) / 2 },
                { translateY: (-STAGE_HEIGHT * (1 - effectiveScale)) / 2 },
                { scale: effectiveScale },
              ],
            },
          ]}
        >
          <View style={tappingHandStyles.hand}>
            {/* Blurred ambient shadow beneath hand (.🤚:before) */}
            <View style={tappingHandStyles.shadowOuter} />
            <View style={tappingHandStyles.shadowInner} />

            {/* Four staggered tapping fingers (.👉) */}
            {FINGER_SPECS.map((spec) => (
              <TappingFinger
                key={spec.key}
                scale={spec.scale}
                color={spec.color}
                delayMs={spec.delayMs}
              />
            ))}

            {/* Palm (.🌴) */}
            <View style={tappingHandStyles.palm} />

            {/* Thumb & highlight (.👍 + .👍:after) */}
            <View style={tappingHandStyles.thumb}>
              <View style={tappingHandStyles.thumbHighlight} />
            </View>
          </View>
        </View>
      </View>

      {label ? <Text style={tappingHandStyles.label}>{label}</Text> : null}
    </View>
  );
}

const tappingHandStyles = StyleSheet.create({
  root: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  scalerBox: {
    alignItems: 'flex-start',
    justifyContent: 'flex-start',
    overflow: 'visible',
  },
  stage: {
    width: STAGE_WIDTH,
    height: STAGE_HEIGHT,
    position: 'relative',
    overflow: 'visible',
  },
  hand: {
    position: 'absolute',
    left: 82,
    top: 20,
    width: HAND_WIDTH,
    height: HAND_HEIGHT,
    overflow: 'visible',
  },
  shadowOuter: {
    position: 'absolute',
    width: HAND_WIDTH * 1.9,
    height: HAND_HEIGHT * 0.9,
    top: HAND_HEIGHT * 0.66,
    right: HAND_WIDTH * 0.14,
    backgroundColor: '#000000',
    borderTopLeftRadius: 44,
    borderBottomRightRadius: 44,
    borderTopRightRadius: 14,
    borderBottomLeftRadius: 14,
    opacity: 0.08,
  },
  shadowInner: {
    position: 'absolute',
    width: HAND_WIDTH * 1.72,
    height: HAND_HEIGHT * 0.68,
    top: HAND_HEIGHT * 0.74,
    right: HAND_WIDTH * 0.22,
    backgroundColor: '#000000',
    borderTopLeftRadius: 40,
    borderBottomRightRadius: 40,
    borderTopRightRadius: 10,
    borderBottomLeftRadius: 10,
    opacity: 0.16,
  },
  palm: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
    backgroundColor: HAND_SKIN,
    borderTopLeftRadius: 10,
    borderTopRightRadius: 40,
    borderBottomRightRadius: 10,
    borderBottomLeftRadius: 40,
  },
  thumb: {
    position: 'absolute',
    width: HAND_WIDTH * 1.2,
    height: 38,
    backgroundColor: HAND_SKIN,
    bottom: -HAND_HEIGHT * 0.18,
    right: HAND_WIDTH * 0.01,
    borderTopLeftRadius: 30,
    borderTopRightRadius: 20,
    borderBottomRightRadius: 20,
    borderBottomLeftRadius: 10,
    borderBottomWidth: 2,
    borderBottomColor: 'rgba(0, 0, 0, 0.1)',
    borderLeftWidth: 2,
    borderLeftColor: 'rgba(0, 0, 0, 0.1)',
    transform: [
      { translateX: 28 },
      { translateY: 1 },
      { rotate: '-20deg' },
      { translateX: -28 },
      { translateY: -1 },
    ],
    overflow: 'visible',
  },
  thumbHighlight: {
    position: 'absolute',
    width: '20%',
    height: '60%',
    backgroundColor: 'rgba(255, 255, 255, 0.3)',
    bottom: '-8%',
    left: 5,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 3,
    borderBottomRightRadius: 3,
    borderBottomLeftRadius: 6,
    borderRightWidth: 2,
    borderRightColor: 'rgba(0, 0, 0, 0.05)',
  },
  finger: {
    position: 'absolute',
    width: HAND_WIDTH * 0.8,
    height: 35,
    bottom: HAND_HEIGHT * 0.32,
    right: HAND_WIDTH * 0.64,
    overflow: 'visible',
  },
  fingerTip: {
    position: 'absolute',
    width: HAND_WIDTH * 0.8 * 1.4,
    height: 30,
    bottom: 35 * 0.08,
    right: HAND_WIDTH * 0.8 * 0.65,
    borderRadius: 20,
    transform: [
      { translateX: 24.8 },
      { translateY: 5 },
      { rotate: '-60deg' },
      { translateX: -24.8 },
      { translateY: -5 },
    ],
  },
  label: {
    fontFamily: GladFonts.medium,
    fontSize: 13,
    color: GladColors.fgMuted,
  },
});
