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
import { Ionicons } from '@expo/vector-icons';
import {
  BottomSheetModal,
  BrandLogo,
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

const SEEDED_ACCOUNTS: AppUser[] = [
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
  {
    id: 'seed-yamuna',
    email: 'ops@shriyamunainfra.com',
    name: 'Shri Yamuna Infra Team',
    role: 'client',
    title: 'Partner Stakeholder',
    org_name: 'Shri Yamuna Infra',
  },
  {
    id: 'seed-prayas',
    email: 'team@prayasngo.org',
    name: 'Prayas NGO Coordinators',
    role: 'client',
    title: 'Program Admin',
    org_name: 'Prayas NGO',
  },
  {
    id: 'seed-settledesk',
    email: 'brokers@settledesk.in',
    name: 'SettleDesk Operations',
    role: 'client',
    title: 'Brokerage Network Lead',
    org_name: 'Commercial Brokerage',
  },
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase();
}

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

  const directory = useMemo(
    () => (accounts.length > 0 ? accounts : SEEDED_ACCOUNTS),
    [accounts]
  );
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

  const auraFloat = useSharedValue(0);
  const auraCounter = useSharedValue(0);
  const logoBreath = useSharedValue(0);
  const inputFocusSv = useSharedValue(0);
  const validEmailSv = useSharedValue(0);
  const statusPulse = useSharedValue(0);

  useEffect(() => {
    auraFloat.set(
      withRepeat(
        withTiming(1, { duration: 4800, easing: Easing.inOut(Easing.sin) }),
        -1,
        true
      )
    );
    auraCounter.set(
      withRepeat(
        withTiming(1, { duration: 6200, easing: Easing.inOut(Easing.sin) }),
        -1,
        true
      )
    );
    logoBreath.set(
      withRepeat(
        withTiming(1, { duration: 3200, easing: Easing.inOut(Easing.sin) }),
        -1,
        true
      )
    );
    statusPulse.set(
      withRepeat(
        withTiming(1, { duration: 1800, easing: Easing.inOut(Easing.sin) }),
        -1,
        true
      )
    );
  }, [auraFloat, auraCounter, logoBreath, statusPulse]);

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

  const glowPrimaryStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: interpolate(auraFloat.get(), [0, 1], [-12, 20]) },
      { translateY: interpolate(auraFloat.get(), [0, 1], [-10, 18]) },
      { scale: interpolate(auraFloat.get(), [0, 1], [0.96, 1.06]) },
    ],
  }));

  const glowVioletStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: interpolate(auraCounter.get(), [0, 1], [14, -18]) },
      { translateY: interpolate(auraCounter.get(), [0, 1], [-8, 16]) },
      { scale: interpolate(auraCounter.get(), [0, 1], [1.04, 0.95]) },
    ],
  }));

  const glowCyanStyle = useAnimatedStyle(() => ({
    opacity: interpolate(logoBreath.get(), [0, 1], [0.65, 1]),
    transform: [
      { scale: interpolate(logoBreath.get(), [0, 1], [0.95, 1.08]) },
    ],
  }));

  const logoRingStyle = useAnimatedStyle(() => ({
    opacity: interpolate(logoBreath.get(), [0, 1], [0.45, 0.95]),
    transform: [
      { scale: interpolate(logoBreath.get(), [0, 1], [0.98, 1.07]) },
    ],
  }));

  const inputShellAnimStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      inputFocusSv.get(),
      [0, 1],
      [GladColors.bg, '#FFFFFF']
    ),
    borderColor: interpolateColor(
      inputFocusSv.get(),
      [0, 1],
      [GladColors.lineSolid, GladColors.primary]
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
      {/* Dynamic Atmospheric Blue/Violet Glows matching the GLAD logo */}
      <Animated.View style={[styles.glowPrimary, glowPrimaryStyle]} pointerEvents="none" />
      <Animated.View style={[styles.glowViolet, glowVioletStyle]} pointerEvents="none" />
      <Animated.View style={[styles.glowCyan, glowCyanStyle]} pointerEvents="none" />

      <SafeAreaView style={styles.safe}>
        <Pressable style={styles.flex} onPress={Keyboard.dismiss}>
          <View style={styles.content}>
            {/* Top Minimal Brand Lockup */}
            <Animated.View
              entering={FadeInDown.duration(320).easing(Easing.out(Easing.cubic))}
              style={styles.topBrand}
            >
              <View style={styles.logoHaloWrap}>
                <Animated.View style={[styles.logoHaloRing, logoRingStyle]} />
                <BrandLogo size={56} />
              </View>
              <Text style={styles.brandName}>GLAD Studio</Text>
            </Animated.View>

            {/* Center Minimal Auth Form */}
            <Animated.View
              entering={FadeInDown.delay(80).duration(340).easing(Easing.out(Easing.cubic))}
              layout={LinearTransition.duration(220).easing(Easing.out(Easing.cubic))}
              style={[styles.centerBlock, mainShiftStyle]}
            >
              <Text style={styles.headline}>
                {matchedAccount
                  ? `Hi, ${matchedAccount.name.split(' ')[0]}`
                  : 'Welcome back'}
              </Text>
              <Text style={styles.subheadline}>
                {matchedAccount
                  ? `${matchedAccount.title} · ${matchedAccount.org_name}`
                  : 'Enter your studio or client email to open your workspace.'}
              </Text>

              {matchedAccount ? (
                <Animated.View
                  entering={FadeIn.duration(200)}
                  style={styles.matchedPreviewPill}
                >
                  <View
                    style={[
                      styles.matchedAvatar,
                      matchedAccount.role === 'founder'
                        ? styles.avatarFounder
                        : styles.avatarClient,
                    ]}
                  >
                    <Text
                      style={[
                        styles.matchedAvatarText,
                        matchedAccount.role === 'founder'
                          ? styles.avatarTextFounder
                          : styles.avatarTextClient,
                      ]}
                    >
                      {getInitials(matchedAccount.name)}
                    </Text>
                  </View>
                  <Text style={styles.matchedPreviewText} numberOfLines={1}>
                    {matchedAccount.name}
                  </Text>
                  <View
                    style={[
                      styles.roleTag,
                      matchedAccount.role === 'founder'
                        ? styles.roleTagDark
                        : styles.roleTagBlue,
                    ]}
                  >
                    <Text
                      style={[
                        styles.roleTagText,
                        matchedAccount.role === 'founder'
                          ? styles.roleTagTextDark
                          : styles.roleTagTextBlue,
                      ]}
                    >
                      {matchedAccount.role === 'founder' ? 'Founder' : 'Client'}
                    </Text>
                  </View>
                </Animated.View>
              ) : null}

              <View ref={mainFormRef} collapsable={false} style={styles.formStack}>
                <Animated.View style={[styles.inputShell, inputShellAnimStyle]}>
                  <Ionicons
                    name="mail-outline"
                    size={18}
                    color={emailFocused ? GladColors.primary : GladColors.fgMuted}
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
                          : 'Continue'}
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
            </Animated.View>

            {/* Minimal Bottom Actions */}
            <Animated.View
              entering={FadeIn.delay(200).duration(360)}
              style={styles.bottomLinks}
            >
              <ScalePressable
                onPress={() => {
                  Keyboard.dismiss();
                  setAccountsSheetOpen(true);
                }}
                style={styles.bottomPill}
              >
                <Ionicons name="people-outline" size={15} color={GladColors.primary} />
                <Text style={styles.bottomPillText}>Quick Demo Accounts</Text>
              </ScalePressable>

              <ScalePressable
                onPress={() => {
                  Keyboard.dismiss();
                  setServerDraft(apiBaseUrl);
                  setServerSheetOpen(true);
                }}
                style={styles.bottomPill}
              >
                <Animated.View
                  style={[
                    styles.statusDot,
                    statusDotAnimStyle,
                    { backgroundColor: isConnected ? '#10B981' : '#F59E0B' },
                  ]}
                />
                <Text style={styles.bottomPillText}>
                  {isConnected ? 'API Online' : 'Server Setup'}
                </Text>
              </ScalePressable>
            </Animated.View>
          </View>
        </Pressable>
      </SafeAreaView>

      {/* Bottom Sheet: Demo Accounts */}
      <BottomSheetModal
        visible={accountsSheetOpen}
        onClose={() => setAccountsSheetOpen(false)}
        paddingBottom={Math.max(insets.bottom, 24) + 16}
        maxHeight="78%"
      >
        <View style={styles.sheetHeader}>
              <View>
                <Text style={styles.sheetTitle}>Workspace Accounts</Text>
                <Text style={styles.sheetSubtitle}>
                  {isConnected
                    ? 'Tap any profile to sign in immediately'
                    : 'Tap any profile to fill its email'}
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
              {directory.map((acc) => {
                const isFounder = acc.role === 'founder';
                return (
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
                    <View
                      style={[
                        styles.avatar,
                        isFounder ? styles.avatarFounder : styles.avatarClient,
                      ]}
                    >
                      <Text
                        style={[
                          styles.avatarText,
                          isFounder ? styles.avatarTextFounder : styles.avatarTextClient,
                        ]}
                      >
                        {getInitials(acc.name)}
                      </Text>
                    </View>
                    <View style={styles.accountInfo}>
                      <Text style={styles.accountName}>{acc.name}</Text>
                      <Text style={styles.accountMeta}>
                        {acc.title} · {acc.email}
                      </Text>
                    </View>
                    <View
                      style={[
                        styles.roleTag,
                        isFounder ? styles.roleTagDark : styles.roleTagBlue,
                      ]}
                    >
                      <Text
                        style={[
                          styles.roleTagText,
                          isFounder ? styles.roleTagTextDark : styles.roleTagTextBlue,
                        ]}
                      >
                        {isFounder ? 'Founder' : 'Client'}
                      </Text>
                    </View>
                  </ScalePressable>
                );
              })}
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
  glowPrimary: {
    position: 'absolute',
    top: -140,
    left: -70,
    width: 380,
    height: 380,
    borderRadius: 999,
    backgroundColor: 'rgba(37, 99, 235, 0.08)',
  },
  glowViolet: {
    position: 'absolute',
    top: -90,
    right: -110,
    width: 340,
    height: 340,
    borderRadius: 999,
    backgroundColor: 'rgba(109, 40, 217, 0.06)',
  },
  glowCyan: {
    position: 'absolute',
    top: 80,
    alignSelf: 'center',
    width: 260,
    height: 200,
    borderRadius: 999,
    backgroundColor: 'rgba(56, 189, 248, 0.07)',
  },
  content: {
    flex: 1,
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 24,
    justifyContent: 'space-between',
  },
  topBrand: {
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
  },
  logoHaloWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoHaloRing: {
    position: 'absolute',
    width: 72,
    height: 72,
    borderRadius: 24,
    backgroundColor: 'rgba(37, 99, 235, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(37, 99, 235, 0.14)',
  },
  brandName: {
    fontFamily: GladFonts.semibold,
    fontSize: 16,
    letterSpacing: 0.3,
    color: GladColors.fg,
  },
  centerBlock: {
    gap: 10,
    marginBottom: 24,
  },
  matchedPreviewPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'center',
    gap: 8,
    backgroundColor: GladColors.surface,
    borderWidth: 1,
    borderColor: GladColors.lineSolid,
    borderRadius: GladRadii.pill,
    paddingLeft: 6,
    paddingRight: 10,
    paddingVertical: 5,
    marginBottom: 4,
    maxWidth: '100%',
  },
  matchedAvatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  matchedAvatarText: {
    fontFamily: GladFonts.bold,
    fontSize: 10.5,
  },
  matchedPreviewText: {
    fontFamily: GladFonts.semibold,
    fontSize: 12.5,
    color: GladColors.fg,
    flexShrink: 1,
  },
  headline: {
    fontFamily: GladFonts.bold,
    fontSize: 32,
    letterSpacing: -1,
    color: GladColors.fg,
    textAlign: 'center',
  },
  subheadline: {
    fontFamily: GladFonts.regular,
    fontSize: 14.5,
    lineHeight: 21,
    color: GladColors.fgMuted,
    textAlign: 'center',
    marginBottom: 14,
    paddingHorizontal: 10,
  },
  formStack: {
    gap: 12,
  },
  inputShell: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    height: 54,
    borderRadius: GladRadii.pill,
    backgroundColor: GladColors.bg,
    borderWidth: 1,
    borderColor: GladColors.lineSolid,
    paddingHorizontal: 18,
  },
  input: {
    flex: 1,
    fontFamily: GladFonts.medium,
    fontSize: 15,
    color: GladColors.fg,
    paddingVertical: 0,
  },
  ctaButton: {
    height: 54,
    borderRadius: GladRadii.pill,
    backgroundColor: GladColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#2563EB',
    shadowOpacity: 0.25,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 4,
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
    paddingTop: 4,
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
  bottomLinks: {
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
    flexWrap: 'wrap',
  },
  bottomPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: GladRadii.pill,
    backgroundColor: GladColors.bg,
    borderWidth: 1,
    borderColor: GladColors.lineSolid,
  },
  bottomPillText: {
    fontFamily: GladFonts.medium,
    fontSize: 12.5,
    color: GladColors.fg,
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
