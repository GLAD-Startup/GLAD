import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  interpolate,
  interpolateColor,
  LinearTransition,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { Image as ExpoImage } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import {
  BottomSheetModal,
  BrandLogo,
  FounderAvatar,
  ScalePressable,
  StatusPill,
  useKeyboardShift,
} from '@/components/GladUi';
import { GladColors, GladFonts, GladRadii } from '@/constants/gladTheme';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import {
  AppUser,
  getApiBaseUrlOverride,
  getDefaultApiBaseUrl,
  normalizeApiUrl,
} from '@/lib/api';

const LOGIN_HERO_ANIM = require('../../assets/gemini_generated_video_9b54eb47.webp');

const SEEDED_FOUNDERS: AppUser[] = [
  {
    id: 'seed-arjun',
    email: 'arjun@gladstudio.net',
    name: 'Arjun Singh Rajput',
    role: 'founder',
    title: 'CEO & Strategy',
    org_name: 'GLAD Studio',
  },
  {
    id: 'seed-somesh',
    email: 'somesh@gladstudio.net',
    name: 'Somesh Rajput',
    role: 'founder',
    title: 'CTO & Engineering',
    org_name: 'GLAD Studio',
  },
  {
    id: 'seed-jatin',
    email: 'jatin@gladstudio.net',
    name: 'Jatin Khetan',
    role: 'founder',
    title: 'CFO & Product Design',
    org_name: 'GLAD Studio',
  },
  {
    id: 'seed-parth',
    email: 'parth@gladstudio.net',
    name: 'Parth Garg',
    role: 'founder',
    title: 'COO & Operations',
    org_name: 'GLAD Studio',
  },
];

export default function LoginScreen() {
  const {
    accounts,
    isConnected,
    apiBaseUrl,
    signIn,
    refreshAccounts,
    updateApiUrl,
  } = useAuth();

  const insets = useSafeAreaInsets();
  const toast = useToast();
  const mainFormRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const serverSheetFormRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const {
    animatedShiftStyle: mainShiftStyle,
    registerFocusedView: registerMainFocus,
  } = useKeyboardShift(18);
  const {
    animatedShiftStyle: modalShiftStyle,
    registerFocusedView: registerModalFocus,
  } = useKeyboardShift(18);

  const [email, setEmail] = useState('');
  const [emailFocused, setEmailFocused] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [inlineError, setInlineError] = useState<string | null>(null);
  const [accountsSheetOpen, setAccountsSheetOpen] = useState(false);
  const [serverSheetOpen, setServerSheetOpen] = useState(false);
  const [serverDraft, setServerDraft] = useState(apiBaseUrl);
  const [testingServer, setTestingServer] = useState(false);

  const directory = useMemo(() => {
    const founders = accounts.filter((acc) => acc.role === 'founder');
    return founders.length > 0 ? founders : SEEDED_FOUNDERS;
  }, [accounts]);
  const matchedAccount = useMemo(() => {
    const cleaned = email.trim().toLowerCase();
    if (!cleaned) return null;
    return directory.find((acc) => acc.email.toLowerCase() === cleaned) ?? null;
  }, [directory, email]);
  const emailLooksValid = useMemo(() => {
    const cleaned = email.trim();
    const atIdx = cleaned.indexOf('@');
    return atIdx > 0 && cleaned.indexOf('.', atIdx) > atIdx + 1;
  }, [email]);

  const inputFocusSv = useSharedValue(0);
  const validEmailSv = useSharedValue(0);
  const statusPulse = useSharedValue(0);

  useEffect(() => {
    statusPulse.set(
      withRepeat(
        withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.sin) }),
        -1,
        true
      )
    );
  }, [statusPulse]);

  useEffect(() => {
    inputFocusSv.set(
      withTiming(emailFocused ? 1 : 0, {
        duration: 200,
        easing: Easing.out(Easing.cubic),
      })
    );
  }, [emailFocused, inputFocusSv]);

  useEffect(() => {
    validEmailSv.set(
      withTiming(emailLooksValid ? 1 : 0, {
        duration: 220,
        easing: Easing.out(Easing.cubic),
      })
    );
  }, [emailLooksValid, validEmailSv]);

  const inputShellAnimStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      inputFocusSv.get(),
      [0, 1],
      ['#F8FAFC', '#FFFFFF']
    ),
    borderColor: interpolateColor(
      inputFocusSv.get(),
      [0, 1],
      [GladColors.lineSolid, '#060914']
    ),
  }));

  const ctaArrowStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: interpolate(validEmailSv.get(), [0, 1], [0, 4]) }],
  }));

  const statusDotAnimStyle = useAnimatedStyle(() => ({
    opacity: interpolate(statusPulse.get(), [0, 1], [0.55, 1]),
    transform: [{ scale: interpolate(statusPulse.get(), [0, 1], [0.9, 1.18]) }],
  }));
  const defaultLanUrl = getDefaultApiBaseUrl();
  const activeOverride = getApiBaseUrlOverride();
  const normalizedDraft = normalizeApiUrl(serverDraft);
  const activeMode: 'auto' | 'emulator' | 'usb' | 'custom' =
    activeOverride === null
      ? 'auto'
      : activeOverride === 'http://10.0.2.2:4002'
      ? 'emulator'
      : activeOverride === 'http://localhost:4002'
      ? 'usb'
      : 'custom';

  const handleSignIn = async (targetEmail: string) => {
    const cleaned = targetEmail.trim().toLowerCase();
    if (!cleaned) {
      const msg = 'Please enter your workspace email.';
      setInlineError(msg);
      toast.error(msg);
      return;
    }
    setInlineError(null);
    setSubmitting(true);
    try {
      await signIn(cleaned);
      toast.success('Signed in');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to sign in';
      setInlineError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleSaveServer = async (nextUrl: string | null, closeOnSuccess = true) => {
    setTestingServer(true);
    setInlineError(null);
    try {
      const targetDisplay = nextUrl === null ? getDefaultApiBaseUrl() : normalizeApiUrl(nextUrl);
      setServerDraft(targetDisplay);
      const ok = await updateApiUrl(nextUrl);
      if (ok) {
        toast.success('API server connected');
        if (closeOnSuccess) {
          setServerSheetOpen(false);
        }
      } else {
        toast.error('Server unreachable at that address');
      }
    } finally {
      setTestingServer(false);
    }
  };

  return (
    <View style={styles.root}>
      <SafeAreaView style={styles.safe}>
        <Pressable style={styles.flex} onPress={Keyboard.dismiss}>
          <View style={styles.content}>
            {/* Top Editorial Bar: Small Brand Lockup */}
            <Animated.View
              entering={FadeInDown.duration(280).easing(Easing.out(Easing.cubic))}
              style={styles.topHeaderBar}
            >
              <View style={styles.topBrandLeft}>
                <BrandLogo size={26} />
                <Text style={styles.brandName}>GLAD Studio</Text>
              </View>
            </Animated.View>

            {/* Left-Aligned Display Headline */}
            <Animated.View
              entering={FadeInDown.delay(45).duration(300).easing(Easing.out(Easing.cubic))}
              style={styles.editorialHeader}
            >
              <Text style={styles.headline}>
                {matchedAccount
                  ? `Welcome,\n${matchedAccount.name.split(' ')[0]}!`
                  : 'Welcome\nback!'}
              </Text>
              <Text style={styles.subheadline} numberOfLines={2}>
                {matchedAccount
                  ? `${matchedAccount.title} · ${matchedAccount.org_name}`
                  : "Let's build & ship together."}
              </Text>
            </Animated.View>

            {/* Center Looping Transparent GLAD Brand Animation */}
            <View pointerEvents="none" style={styles.videoStage}>
              <ExpoImage
                source={LOGIN_HERO_ANIM}
                style={styles.heroVideo}
                contentFit="contain"
                autoplay
                cachePolicy="none"
                useAppleWebpCodec={false}
              />
            </View>

            {/* Bottom Action Stack */}
            <Animated.View
              entering={FadeInDown.delay(90).duration(320).easing(Easing.out(Easing.cubic))}
              layout={LinearTransition.duration(200).easing(Easing.out(Easing.cubic))}
              style={[styles.bottomStack, mainShiftStyle]}
            >
              {/* Floating Info / Founder Accounts Card */}
              <ScalePressable
                onPress={() => {
                  Keyboard.dismiss();
                  setAccountsSheetOpen(true);
                }}
                style={styles.floatingInfoCard}
              >
                {matchedAccount ? (
                  <FounderAvatar
                    name={matchedAccount.name}
                    email={matchedAccount.email}
                    size={38}
                    borderRadius={19}
                  />
                ) : (
                  <View style={[styles.floatingThumb, styles.floatingThumbGlass]}>
                    <Ionicons name="sparkles-outline" size={18} color="#E11D48" />
                  </View>
                )}
                <View style={styles.floatingCopy}>
                  <Text style={styles.floatingTitle} numberOfLines={1}>
                    {matchedAccount ? matchedAccount.name : 'Founder Accounts'}
                  </Text>
                  <Text style={styles.floatingSub} numberOfLines={1}>
                    {matchedAccount
                      ? `${matchedAccount.title} · Tap to switch partner`
                      : 'Tap to pick a founding partner'}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={17} color={GladColors.fgMuted} />
              </ScalePressable>

              {/* Email Pill Input + Pitch-Black CTA */}
              <View ref={mainFormRef} collapsable={false} style={styles.formStack}>
                <Animated.View style={[styles.inputShell, inputShellAnimStyle]}>
                  <Ionicons
                    name="mail-outline"
                    size={18}
                    color={emailFocused ? '#060914' : GladColors.fgMuted}
                  />
                  <TextInput
                    value={email}
                    onFocus={() => {
                      setEmailFocused(true);
                      registerMainFocus(mainFormRef.current);
                    }}
                    onBlur={() => setEmailFocused(false)}
                    onChangeText={(val) => {
                      setEmail(val);
                      if (inlineError) setInlineError(null);
                    }}
                    placeholder="arjun@gladstudio.net"
                    placeholderTextColor={GladColors.fgDim}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="email-address"
                    returnKeyType="go"
                    onSubmitEditing={() => {
                      Keyboard.dismiss();
                      void handleSignIn(email);
                    }}
                    style={styles.input}
                  />
                  {email.length > 0 && (
                    <Pressable onPress={() => setEmail('')} hitSlop={10}>
                      <Ionicons
                        name="close-circle"
                        size={18}
                        color={GladColors.fgDim}
                      />
                    </Pressable>
                  )}
                </Animated.View>

                <ScalePressable
                  onPress={() => {
                    Keyboard.dismiss();
                    void handleSignIn(email);
                  }}
                  disabled={submitting}
                  style={styles.ctaButton}
                >
                  {submitting ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <View style={styles.ctaInner}>
                      <Text style={styles.ctaText}>
                        {matchedAccount
                          ? `Continue as ${matchedAccount.name.split(' ')[0]}`
                          : 'Get started'}
                      </Text>
                      <Animated.View style={ctaArrowStyle}>
                        <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
                      </Animated.View>
                    </View>
                  )}
                </ScalePressable>

                {inlineError ? (
                  <Animated.View entering={FadeIn.duration(200)} style={styles.inlineErrorRow}>
                    <Ionicons name="alert-circle-outline" size={15} color={GladColors.danger} />
                    <Text style={styles.inlineErrorText} numberOfLines={2}>
                      {inlineError}
                    </Text>
                    {!isConnected ? (
                      <Pressable
                        onPress={() => {
                          Keyboard.dismiss();
                          setServerDraft(apiBaseUrl);
                          setServerSheetOpen(true);
                        }}
                      >
                        <Text style={styles.fixLink}>Fix</Text>
                      </Pressable>
                    ) : null}
                  </Animated.View>
                ) : null}
              </View>

              {/* Minimal Bottom Footer */}
              <Pressable
                onPress={() => {
                  Keyboard.dismiss();
                  setServerDraft(apiBaseUrl);
                  setServerSheetOpen(true);
                }}
                style={styles.footerInlineBtn}
              >
                <Animated.View
                  style={[
                    styles.statusDot,
                    statusDotAnimStyle,
                    { backgroundColor: isConnected ? '#10B981' : '#F59E0B' },
                  ]}
                />
                <Text style={styles.footerMutedText}>
                  {isConnected ? 'API Online · ' : 'API Offline · '}
                </Text>
                <Text style={styles.footerBoldLink}>Configure server</Text>
              </Pressable>
            </Animated.View>
          </View>
        </Pressable>
      </SafeAreaView>

      {/* Bottom Sheet: Founder Accounts */}
      <BottomSheetModal
        visible={accountsSheetOpen}
        onClose={() => setAccountsSheetOpen(false)}
        paddingBottom={Math.max(insets.bottom, 24) + 16}
        maxHeight="78%"
      >
        <View style={styles.sheetHeader}>
              <View>
                <Text style={styles.sheetTitle}>Founder Accounts</Text>
                <Text style={styles.sheetSubtitle}>
                  {isConnected
                    ? 'Tap a partner profile to sign in immediately'
                    : 'Tap a partner profile to fill its email'}
                </Text>
              </View>
              <Pressable
                onPress={() => setAccountsSheetOpen(false)}
                style={styles.closeIconBtn}
              >
                <Ionicons name="close" size={20} color={GladColors.fg} />
              </Pressable>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.sheetList}
            >
              {directory.map((acc) => (
                <ScalePressable
                  key={acc.id}
                  onPress={() => {
                    setEmail(acc.email);
                    setAccountsSheetOpen(false);
                    if (isConnected) {
                      void handleSignIn(acc.email);
                    } else {
                      toast.info(`Filled ${acc.email}`);
                    }
                  }}
                  style={styles.accountRow}
                >
                  <FounderAvatar
                    name={acc.name}
                    email={acc.email}
                    size={44}
                    borderRadius={14}
                  />
                  <View style={styles.accountInfo}>
                    <Text style={styles.accountName}>{acc.name}</Text>
                    <Text style={styles.accountMeta}>
                      {acc.title} · {acc.email}
                    </Text>
                  </View>
                  <View style={[styles.roleTag, styles.roleTagDark]}>
                    <Text style={[styles.roleTagText, styles.roleTagTextDark]}>
                      Founder
                    </Text>
                  </View>
                </ScalePressable>
              ))}
            </ScrollView>
      </BottomSheetModal>

      {/* Bottom Sheet: API Server Setup */}
      <BottomSheetModal
        visible={serverSheetOpen}
        onClose={() => setServerSheetOpen(false)}
        paddingBottom={Math.max(insets.bottom, 24) + 16}
        maxHeight="78%"
        shiftStyle={modalShiftStyle}
      >
        <View style={styles.sheetHeader}>
              <View style={styles.sheetTitleWrap}>
                <View style={styles.sheetTitleRow}>
                  <Text style={styles.sheetTitle}>API Server</Text>
                  <StatusPill
                    label={isConnected ? 'Connected' : 'Unreachable'}
                    tone={isConnected ? 'success' : 'warning'}
                  />
                </View>
                <Text style={styles.sheetSubtitle} numberOfLines={1}>
                  Active: {apiBaseUrl}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  Keyboard.dismiss();
                  setServerSheetOpen(false);
                }}
                style={styles.closeIconBtn}
              >
                <Ionicons name="close" size={20} color={GladColors.fg} />
              </Pressable>
            </View>

            <ScrollView
              bounces={false}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.serverForm}
            >
              <Text style={styles.fieldGroupLabel}>Connection Mode</Text>
              <View style={styles.modeGrid}>
                {(
                  [
                    {
                      key: 'auto',
                      title: 'Auto LAN',
                      sub: defaultLanUrl.replace(/^https?:\/\//, ''),
                      icon: 'wifi-outline',
                      target: null,
                    },
                    {
                      key: 'usb',
                      title: 'USB Local',
                      sub: 'localhost:4002',
                      icon: 'git-commit-outline',
                      target: 'http://localhost:4002',
                    },
                    {
                      key: 'emulator',
                      title: 'Emulator',
                      sub: '10.0.2.2:4002',
                      icon: 'phone-portrait-outline',
                      target: 'http://10.0.2.2:4002',
                    },
                  ] as const
                ).map((item) => {
                  const selected = activeMode === item.key;
                  return (
                    <ScalePressable
                      key={item.key}
                      onPress={() => {
                        Keyboard.dismiss();
                        void handleSaveServer(item.target, false);
                      }}
                      style={[styles.modeCard, selected && styles.modeCardSelected]}
                    >
                      <View style={styles.modeCardTop}>
                        <Ionicons
                          name={item.icon}
                          size={16}
                          color={selected ? GladColors.primary : GladColors.fgMuted}
                        />
                        {selected && (
                          <Ionicons name="checkmark-circle" size={16} color={GladColors.primary} />
                        )}
                      </View>
                      <Text
                        style={[styles.modeTitle, selected && styles.modeTitleSelected]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                      >
                        {item.title}
                      </Text>
                      <Text style={styles.modeSub} numberOfLines={1}>
                        {item.sub}
                      </Text>
                    </ScalePressable>
                  );
                })}
              </View>

              <View ref={serverSheetFormRef} collapsable={false} style={styles.serverForm}>
                <Text style={styles.fieldGroupLabel}>Custom Endpoint URL</Text>
                <View style={styles.serverInputWrap}>
                  <Ionicons name="link-outline" size={17} color={GladColors.fgMuted} />
                  <TextInput
                    value={serverDraft}
                    onFocus={() => registerModalFocus(serverSheetFormRef.current)}
                    onChangeText={setServerDraft}
                    placeholder="http://192.168.x.x:4002"
                    placeholderTextColor={GladColors.fgDim}
                    autoCapitalize="none"
                    autoCorrect={false}
                    keyboardType="url"
                    returnKeyType="done"
                    onSubmitEditing={() => {
                      Keyboard.dismiss();
                      void handleSaveServer(serverDraft, true);
                    }}
                    style={styles.serverInput}
                  />
                </View>

                <View style={styles.serverActions}>
                  <ScalePressable
                    onPress={async () => {
                      Keyboard.dismiss();
                      setTestingServer(true);
                      await refreshAccounts();
                      setTestingServer(false);
                    }}
                    disabled={testingServer}
                    style={styles.serverSecondaryBtn}
                  >
                    <Ionicons name="refresh" size={16} color={GladColors.fg} />
                    <Text style={styles.serverSecondaryText}>Retry</Text>
                  </ScalePressable>
                  <ScalePressable
                    onPress={() => {
                      Keyboard.dismiss();
                      void handleSaveServer(normalizedDraft, true);
                    }}
                    disabled={testingServer}
                    style={styles.serverPrimaryBtn}
                  >
                    {testingServer ? (
                      <ActivityIndicator size="small" color="#FFFFFF" />
                    ) : (
                      <>
                        <Text style={styles.serverPrimaryText}>Save &amp; Connect</Text>
                        <Ionicons name="checkmark" size={16} color="#FFFFFF" />
                      </>
                    )}
                  </ScalePressable>
                </View>
              </View>
            </ScrollView>
      </BottomSheetModal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  flex: {
    flex: 1,
  },
  safe: {
    flex: 1,
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 18,
    justifyContent: 'space-between',
  },
  topHeaderBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  topBrandLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  brandName: {
    fontFamily: GladFonts.semibold,
    fontSize: 15,
    letterSpacing: -0.2,
    color: '#060914',
  },
  editorialHeader: {
    gap: 6,
    marginTop: 10,
  },
  headline: {
    fontFamily: GladFonts.bold,
    fontSize: 42,
    lineHeight: 46,
    letterSpacing: -1.6,
    color: '#060914',
  },
  subheadline: {
    fontFamily: GladFonts.regular,
    fontSize: 15,
    lineHeight: 21,
    color: GladColors.fgMuted,
  },
  videoStage: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 165,
  },
  heroVideo: {
    width: '90%',
    maxWidth: 320,
    aspectRatio: 560 / 434,
  },
  bottomStack: {
    gap: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.94)',
    paddingTop: 6,
  },
  floatingInfoCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 11,
    borderWidth: 1,
    borderColor: GladColors.lineSolid,
    shadowColor: '#0F172A',
    shadowOpacity: 0.05,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 2,
  },
  floatingThumb: {
    width: 40,
    height: 40,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  floatingThumbGlass: {
    backgroundColor: '#FFF1F2',
    borderWidth: 1,
    borderColor: '#FECDD3',
  },
  floatingCopy: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  floatingTitle: {
    fontFamily: GladFonts.bold,
    fontSize: 13.5,
    color: '#060914',
  },
  floatingSub: {
    fontFamily: GladFonts.regular,
    fontSize: 12,
    color: GladColors.fgMuted,
  },
  matchedAvatarText: {
    fontFamily: GladFonts.bold,
    fontSize: 13,
  },
  formStack: {
    gap: 10,
  },
  inputShell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 52,
    borderRadius: GladRadii.pill,
    backgroundColor: '#F8FAFC',
    borderWidth: 1,
    borderColor: GladColors.lineSolid,
    paddingHorizontal: 18,
  },
  input: {
    flex: 1,
    fontFamily: GladFonts.medium,
    fontSize: 15,
    color: '#060914',
    paddingVertical: 0,
  },
  ctaButton: {
    height: 54,
    borderRadius: GladRadii.pill,
    backgroundColor: '#060914',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#060914',
    shadowOpacity: 0.16,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 5 },
    elevation: 3,
  },
  ctaInner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  ctaText: {
    fontFamily: GladFonts.bold,
    fontSize: 15.5,
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  inlineErrorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: 2,
    paddingHorizontal: 8,
  },
  inlineErrorText: {
    fontFamily: GladFonts.medium,
    fontSize: 12.5,
    color: GladColors.danger,
    flexShrink: 1,
  },
  fixLink: {
    fontFamily: GladFonts.bold,
    fontSize: 12.5,
    color: GladColors.primary,
    textDecorationLine: 'underline',
    marginLeft: 4,
  },
  footerInlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
    gap: 5,
  },
  footerMutedText: {
    fontFamily: GladFonts.regular,
    fontSize: 12.5,
    color: GladColors.fgMuted,
  },
  footerBoldLink: {
    fontFamily: GladFonts.bold,
    fontSize: 12.5,
    color: '#060914',
  },
  statusDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
  },
  modalScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(6, 9, 20, 0.62)',
  },
  sheet: {
    backgroundColor: GladColors.bg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 10,
    paddingHorizontal: 20,
    paddingBottom: 30,
    maxHeight: '78%',
    gap: 14,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: GladColors.lineSolid,
    alignSelf: 'center',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  sheetTitleWrap: {
    flex: 1,
    gap: 3,
  },
  sheetTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  sheetTitle: {
    fontFamily: GladFonts.bold,
    fontSize: 20,
    color: GladColors.fg,
    letterSpacing: -0.4,
  },
  sheetSubtitle: {
    fontFamily: GladFonts.medium,
    fontSize: 12.5,
    color: GladColors.fgMuted,
  },
  closeIconBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: GladColors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetList: {
    gap: 8,
    paddingBottom: 12,
  },
  accountRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: GladColors.surface,
    borderRadius: 18,
    padding: 12,
  },
  avatar: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarFounder: {
    backgroundColor: GladColors.dark,
  },
  avatarClient: {
    backgroundColor: GladColors.primarySoft,
  },
  avatarText: {
    fontFamily: GladFonts.bold,
    fontSize: 13.5,
  },
  avatarTextFounder: {
    color: GladColors.cyanAccent,
  },
  avatarTextClient: {
    color: GladColors.primaryInk,
  },
  accountInfo: {
    flex: 1,
    gap: 2,
  },
  accountName: {
    fontFamily: GladFonts.semibold,
    fontSize: 14.5,
    color: GladColors.fg,
  },
  accountMeta: {
    fontFamily: GladFonts.regular,
    fontSize: 12,
    color: GladColors.fgMuted,
  },
  roleTag: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: GladRadii.pill,
  },
  roleTagDark: {
    backgroundColor: GladColors.dark,
  },
  roleTagBlue: {
    backgroundColor: GladColors.primarySoft,
  },
  roleTagText: {
    fontFamily: GladFonts.semibold,
    fontSize: 11,
  },
  roleTagTextDark: {
    color: '#FFFFFF',
  },
  roleTagTextBlue: {
    color: GladColors.primaryInk,
  },
  serverForm: {
    gap: 12,
  },
  fieldGroupLabel: {
    fontFamily: GladFonts.semibold,
    fontSize: 12,
    color: GladColors.fgMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  modeGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  modeCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: GladColors.surface,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 11,
    gap: 4,
    borderWidth: 1.5,
    borderColor: GladColors.lineSolid,
  },
  modeCardSelected: {
    backgroundColor: GladColors.primarySoft,
    borderColor: GladColors.primary,
  },
  modeCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 2,
  },
  modeTitle: {
    fontFamily: GladFonts.bold,
    fontSize: 12,
    color: GladColors.fg,
  },
  modeTitleSelected: {
    color: GladColors.primaryInk,
  },
  modeSub: {
    fontFamily: GladFonts.medium,
    fontSize: 10,
    color: GladColors.fgMuted,
  },
  serverInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 48,
    borderRadius: GladRadii.md,
    backgroundColor: GladColors.surface,
    borderWidth: 1,
    borderColor: GladColors.lineSolid,
    paddingHorizontal: 14,
  },
  serverInput: {
    flex: 1,
    fontFamily: GladFonts.medium,
    fontSize: 14,
    color: GladColors.fg,
    paddingVertical: 0,
  },
  serverActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  serverSecondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    height: 48,
    borderRadius: GladRadii.pill,
    backgroundColor: GladColors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  serverSecondaryText: {
    fontFamily: GladFonts.semibold,
    fontSize: 14,
    color: GladColors.fg,
  },
  serverPrimaryBtn: {
    flex: 2,
    flexDirection: 'row',
    gap: 6,
    height: 48,
    borderRadius: GladRadii.pill,
    backgroundColor: GladColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  serverPrimaryText: {
    fontFamily: GladFonts.bold,
    fontSize: 14,
    color: '#FFFFFF',
  },
});
