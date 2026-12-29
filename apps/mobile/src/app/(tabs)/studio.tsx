import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ImageSourcePropType,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import Animated from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import {
  AnimatedSection,
  BottomSheetModal,
  BrandHeader,
  CardDetailsButton,
  DetailRow,
  ScalePressable,
  StatusPill,
  useCollapsingHeader,
} from '@/components/GladUi';
import {
  GladColors,
  GladFonts,
  GladRadii,
  GladShadows,
  GladSpacing,
} from '@/constants/gladTheme';
import { useAuth } from '@/context/AuthContext';
import { useToast } from '@/context/ToastContext';
import { AppUser, getApiBaseUrl, gladApi, ProductPulse } from '@/lib/api';

const FOUNDING_PARTNERS = [
  {
    name: 'Arjun Singh Rajput',
    initials: 'AS',
    role: 'Engineering & Systems',
    bg: '#EAF3FC',
    avatar: require('../../../assets/images/founders/arjun-cutout.png') as ImageSourcePropType,
  },
  {
    name: 'Jatin Khetan',
    initials: 'JK',
    role: 'Product & Design',
    bg: '#EFEDFA',
    avatar: require('../../../assets/images/founders/jatin-cutout.png') as ImageSourcePropType,
  },
  {
    name: 'Parth Garg',
    initials: 'PG',
    role: 'AI & Operations',
    bg: '#EAF6EC',
    avatar: require('../../../assets/images/founders/parth-cutout.png') as ImageSourcePropType,
  },
  {
    name: 'Somesh Rajput',
    initials: 'SR',
    role: 'Mobile & Architecture',
    bg: '#FCF5E3',
    avatar: require('../../../assets/images/founders/somesh-cutout.png') as ImageSourcePropType,
  },
];

const PULSE_ART: Record<string, { bg: string; image: ImageSourcePropType }> = {
  'glad-hms': {
    bg: '#E8F6F6',
    image: require('../../../assets/images/cards/pulse-hms.jpg') as ImageSourcePropType,
  },
  settledesk: {
    bg: '#FAF1E2',
    image: require('../../../assets/images/cards/pulse-settledesk.jpg') as ImageSourcePropType,
  },
};

const OPS_THUMBS: Record<string, { bg: string; image: ImageSourcePropType }> = {
  '/tasks': {
    bg: '#EAF6EC',
    image: require('../../../assets/images/cards/tasks-card.jpg') as ImageSourcePropType,
  },
  '/daily-updates': {
    bg: '#FAF0F1',
    image: require('../../../assets/images/cards/updates-card.jpg') as ImageSourcePropType,
  },
  '/people': {
    bg: '#F0EEFB',
    image: require('../../../assets/images/cards/people-card.jpg') as ImageSourcePropType,
  },
  '/mail': {
    bg: '#FCF5E3',
    image: require('../../../assets/images/cards/mail-card.jpg') as ImageSourcePropType,
  },
  '/github': {
    bg: '#ECEEFA',
    image: require('../../../assets/images/cards/github-card.jpg') as ImageSourcePropType,
  },
};

export default function StudioScreen() {
  const { user, token, accounts, refreshAccounts, signIn, signOut } = useAuth();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const isFounder = user?.role === 'founder';
  const { scrollY, scrollHandler, headerHeight, setHeaderHeight } = useCollapsingHeader();

  const [pulses, setPulses] = useState<ProductPulse[]>([]);
  const [selectedPulse, setSelectedPulse] = useState<ProductPulse | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [pingingSlug, setPingingSlug] = useState<string | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!token || !isFounder) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await gladApi.getProductPulses(token);
        setPulses(res.pulses);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Unable to load product pulse');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, isFounder, toast]
  );

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const handlePing = async (slug: string) => {
    if (!token) return;
    setPingingSlug(slug);
    try {
      const res = await gladApi.pingProduct(slug, token);
      setPulses((prev) => prev.map((p) => (p.slug === slug ? res.pulse : p)));
      setSelectedPulse((curr) => (curr?.slug === slug ? res.pulse : curr));
      toast.success(`${res.pulse.name}: ${res.pulse.status}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to reach product endpoint');
    } finally {
      setPingingSlug(null);
    }
  };

  const handleSyncAll = async () => {
    setRefreshing(true);
    try {
      await Promise.all([
        refreshAccounts(),
        token && isFounder ? gladApi.getProductPulses(token).then((r) => setPulses(r.pulses)) : Promise.resolve(),
      ]);
      toast.success('Studio synced');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Sync failed');
    } finally {
      setRefreshing(false);
    }
  };

  const handleSwitchAccount = async (acc: AppUser) => {
    try {
      await signIn(acc.email);
      toast.success(`Switched to ${acc.name.split(' ')[0]}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to switch account');
    }
  };

  const handleSignOut = async () => {
    await signOut();
    toast.info('Signed out');
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.body}>
        <BrandHeader
          fixed
          scrollY={scrollY}
          onHeightChange={setHeaderHeight}
          onSync={() => void handleSyncAll()}
          isSyncing={refreshing}
          eyebrow="Vrindavan Studio"
          title="Studio & Pulse"
          subtitle="Proprietary platforms, founding team & account controls."
          rightBadge={{ label: isFounder ? 'Founder' : 'Client', tone: 'dark' }}
        />
        <Animated.ScrollView
          onScroll={scrollHandler}
          scrollEventThrottle={16}
          contentContainerStyle={[
            styles.container,
            { paddingTop: headerHeight + 10 },
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => void handleSyncAll()}
              progressViewOffset={headerHeight}
              tintColor={GladColors.primary}
            />
          }
        >

        {isFounder ? (
          <AnimatedSection delay={40} style={styles.section}>
            <Text style={styles.sectionTitle}>Proprietary Product Pulse</Text>
            {loading && pulses.length === 0 ? (
              <ActivityIndicator color={GladColors.primary} />
            ) : (
              pulses.map((pulse, idx) => {
                const art = PULSE_ART[pulse.slug] ?? {
                  bg: '#EAF3FC',
                  image: require('../../../assets/images/cards/leads-radar.jpg') as ImageSourcePropType,
                };
                return (
                  <AnimatedSection
                    key={pulse.id}
                    delay={60 + idx * 50}
                    style={[styles.pulseShowcaseCard, { backgroundColor: art.bg }]}
                  >
                    <Image
                      source={art.image}
                      resizeMode="contain"
                      style={styles.pulseShowcaseImg}
                    />
                    <View style={styles.pulseShowcaseForeground}>
                      <View style={styles.rowBetween}>
                        <View style={styles.pulseHeaderLeft}>
                          <View style={{ flex: 1, minWidth: 0 }}>
                            <Text style={styles.cardTitle} numberOfLines={1}>
                              {pulse.name}
                            </Text>
                            <Text style={styles.metaText} numberOfLines={1}>
                              {pulse.category}
                            </Text>
                          </View>
                        </View>
                        <StatusPill
                          label={pulse.status}
                          tone={pulse.status === 'operational' ? 'success' : 'danger'}
                        />
                      </View>

                      <View style={styles.pulseShowcaseFooter}>
                        <Text style={styles.metricLine} numberOfLines={1}>
                          {pulse.key_metric}
                        </Text>
                        <CardDetailsButton onPress={() => setSelectedPulse(pulse)} />
                      </View>
                    </View>
                  </AnimatedSection>
                );
              })
            )}
          </AnimatedSection>
        ) : (
          <AnimatedSection delay={40} style={styles.section}>
            <Text style={styles.sectionTitle}>Studio Guarantees</Text>
            <View style={styles.lavenderCard}>
              <Text style={styles.lavenderTitle}>Predictable Weekly Delivery</Text>
              <Text style={styles.lavenderBody}>
                • Clickable prototype delivered by Week 2{'\n'}
                • Live staging preview URL by Week 3{'\n'}
                • &lt;24h founder response SLA{'\n'}
                • 100% IP &amp; repository ownership + 30-day warranty
              </Text>
            </View>
          </AnimatedSection>
        )}

        <AnimatedSection delay={100} style={styles.section}>
          <Text style={styles.sectionTitle}>Workspace Operations</Text>
          <View style={styles.opsList}>
            {(
              [
                { label: 'Tasks Board', sub: 'Assign & track project tasks', icon: 'checkbox-outline', route: '/tasks' },
                { label: 'Daily Updates', sub: 'Standups, shipping notes & blockers', icon: 'journal-outline', route: '/daily-updates' },
                { label: 'Founders & Clients', sub: 'Team status, focus areas & contacts', icon: 'people-outline', route: '/people' },
                ...(isFounder
                  ? [
                      { label: 'Studio Mail (Zoho)', sub: 'hello@ & contact@gladstudio.net inbox', icon: 'mail-outline' as const, route: '/mail' as const },
                      { label: 'GLAD-Startup GitHub', sub: 'Live org repos, PRs, commits & CI', icon: 'logo-github' as const, route: '/github' as const },
                    ]
                  : []),
              ] as {
                label: string;
                sub: string;
                icon: keyof typeof Ionicons.glyphMap;
                route: '/tasks' | '/daily-updates' | '/people' | '/github' | '/mail';
              }[]
            ).map((item) => {
              const thumb = OPS_THUMBS[item.route];
              return (
                <ScalePressable
                  key={item.route}
                  onPress={() => router.push(item.route)}
                  style={styles.opsRow}
                >
                  <View
                    style={[
                      styles.opsThumbWrap,
                      thumb ? { backgroundColor: thumb.bg } : undefined,
                    ]}
                  >
                    {thumb ? (
                      <Image
                        source={thumb.image}
                        resizeMode="cover"
                        style={styles.opsThumbImg}
                      />
                    ) : (
                      <Ionicons name={item.icon} size={18} color={GladColors.primary} />
                    )}
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.opsTitle}>{item.label}</Text>
                    <Text style={styles.metaText}>{item.sub}</Text>
                  </View>
                  <Ionicons name="chevron-forward" size={18} color={GladColors.fgDim} />
                </ScalePressable>
              );
            })}
          </View>
        </AnimatedSection>

        <AnimatedSection delay={120} style={styles.section}>
          <Text style={styles.sectionTitle}>Founding Partners · Vrindavan</Text>
          <View style={styles.rosterGrid}>
            {FOUNDING_PARTNERS.map((p) => (
              <View key={p.name} style={styles.partnerCard}>
                <View style={[styles.partnerPortraitBox, { backgroundColor: p.bg }]}>
                  <Image
                    source={p.avatar}
                    resizeMode="cover"
                    style={styles.partnerPortraitImg}
                  />
                </View>
                <Text style={styles.partnerName} numberOfLines={1}>
                  {p.name}
                </Text>
                <Text style={styles.metaText} numberOfLines={1}>
                  {p.role}
                </Text>
              </View>
            ))}
          </View>
        </AnimatedSection>

        <AnimatedSection delay={180} style={styles.section}>
          <Text style={styles.sectionTitle}>Session &amp; Switcher</Text>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>{user?.name}</Text>
            <Text style={styles.metaText}>
              {user?.email} · {user?.org_name}
            </Text>
            <Text style={styles.metaText}>API: {getApiBaseUrl()}</Text>

            <View style={styles.switchList}>
              {accounts
                .filter((a) => a.id !== user?.id)
                .slice(0, 4)
                .map((acc) => (
                  <ScalePressable
                    key={acc.id}
                    onPress={() => void handleSwitchAccount(acc)}
                    style={styles.switchChip}
                  >
                    <Text style={styles.switchChipText}>
                      {acc.name.split(' ')[0]} ({acc.role})
                    </Text>
                  </ScalePressable>
                ))}
            </View>

            <ScalePressable onPress={() => void handleSignOut()} style={styles.signOutBtn}>
              <Ionicons name="log-out-outline" size={16} color={GladColors.danger} />
              <Text style={styles.signOutText}>Sign out</Text>
            </ScalePressable>
          </View>
        </AnimatedSection>
        </Animated.ScrollView>
      </View>

      <BottomSheetModal
        visible={selectedPulse !== null}
        onClose={() => setSelectedPulse(null)}
        paddingBottom={Math.max(insets.bottom, 24) + 12}
      >
        {selectedPulse ? (
          <>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1, gap: 4 }}>
                <Text style={styles.sheetTitle}>{selectedPulse.name}</Text>
                <StatusPill
                  label={selectedPulse.status}
                  tone={selectedPulse.status === 'operational' ? 'success' : 'danger'}
                />
              </View>
              <Pressable onPress={() => setSelectedPulse(null)} style={styles.closeBtn}>
                <Ionicons name="close" size={20} color={GladColors.fg} />
              </Pressable>
            </View>

            <ScrollView
              bounces={false}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.sheetScroll}
            >
              <View style={styles.metricHighlight}>
                <Text style={styles.metricLine}>
                  {selectedPulse.key_metric} · {selectedPulse.uptime_label}
                </Text>
              </View>

              <View style={styles.detailCardBox}>
                <DetailRow label="Category" value={selectedPulse.category} />
                <DetailRow
                  label="Checked"
                  value={new Date(selectedPulse.checked_at).toLocaleString()}
                />
                <DetailRow label="Endpoint" value={selectedPulse.endpoint_url} />
              </View>

              <View style={styles.scopeBox}>
                <Text style={styles.bodyText}>{selectedPulse.notes}</Text>
              </View>

              <View style={styles.actionsRow}>
                <ScalePressable
                  onPress={() => handlePing(selectedPulse.slug)}
                  disabled={pingingSlug === selectedPulse.slug}
                  style={styles.primaryBtn}
                >
                  <Ionicons name="radio-outline" size={15} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>
                    {pingingSlug === selectedPulse.slug ? 'Pinging…' : 'Ping Check'}
                  </Text>
                </ScalePressable>
                <ScalePressable
                  onPress={() => Linking.openURL(selectedPulse.endpoint_url)}
                  style={styles.outlineBtn}
                >
                  <Text style={styles.outlineBtnText}>Open App</Text>
                  <Ionicons name="open-outline" size={14} color={GladColors.fg} />
                </ScalePressable>
              </View>
            </ScrollView>
          </>
        ) : null}
      </BottomSheetModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: GladColors.bg },
  body: { flex: 1 },
  container: { paddingHorizontal: GladSpacing.lg, paddingBottom: 120, gap: 20 },
  section: { gap: 10 },
  sectionTitle: {
    fontFamily: GladFonts.bold,
    fontSize: 17.5,
    letterSpacing: -0.3,
    color: GladColors.fg,
  },
  card: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.xl,
    padding: 18,
    gap: 10,
    overflow: 'hidden',
    ...GladShadows.card,
  },
  lavenderCard: {
    backgroundColor: GladColors.lavender,
    borderRadius: GladRadii.xl,
    padding: 20,
    gap: 8,
    ...GladShadows.card,
  },
  lavenderTitle: {
    fontFamily: GladFonts.bold,
    fontSize: 18,
    color: GladColors.dark,
  },
  lavenderBody: {
    fontFamily: GladFonts.medium,
    fontSize: 13.5,
    lineHeight: 22,
    color: 'rgba(6, 9, 20, 0.78)',
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  pulseHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1, minWidth: 0 },
  pulseIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: GladColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardTitle: { fontFamily: GladFonts.bold, fontSize: 16.5, color: GladColors.fg },
  metaText: { fontFamily: GladFonts.medium, fontSize: 12, color: GladColors.fgMuted },
  pulseShowcaseCard: {
    borderRadius: GladRadii.xl,
    padding: 18,
    minHeight: 118,
    overflow: 'hidden',
    position: 'relative',
    ...GladShadows.card,
  },
  pulseShowcaseImg: {
    position: 'absolute',
    right: -14,
    bottom: -10,
    width: '62%',
    height: '112%',
    zIndex: 1,
  },
  pulseShowcaseForeground: {
    gap: 14,
    zIndex: 2,
  },
  pulseShowcaseFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  pulseFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: GladColors.line,
  },
  metricHighlight: {
    backgroundColor: GladColors.surface2,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: GladRadii.sm,
  },
  metricLine: {
    fontFamily: GladFonts.semibold,
    fontSize: 12.5,
    color: GladColors.primary,
    flex: 1,
    minWidth: 0,
  },
  sheetTitle: { fontFamily: GladFonts.bold, fontSize: 19, color: GladColors.fg },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: GladColors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetScroll: { gap: 12, paddingBottom: 8 },
  detailCardBox: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.lg,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  scopeBox: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.lg,
    padding: 14,
  },
  bodyText: { fontFamily: GladFonts.regular, fontSize: 13.5, lineHeight: 20, color: GladColors.fgMuted },
  actionsRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: GladColors.primary,
    borderRadius: GladRadii.pill,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  primaryBtnText: { fontFamily: GladFonts.bold, color: '#FFFFFF', fontSize: 13 },
  outlineBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: GladColors.surface2,
    borderRadius: GladRadii.pill,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  outlineBtnText: { fontFamily: GladFonts.semibold, color: GladColors.fg, fontSize: 13 },
  opsList: { gap: 8 },
  opsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.lg,
    padding: 14,
    ...GladShadows.card,
  },
  opsThumbWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
    backgroundColor: GladColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  opsThumbImg: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: '135%',
    height: '135%',
  },
  opsTitle: { fontFamily: GladFonts.bold, fontSize: 14.5, color: GladColors.fg },
  rosterGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  partnerCard: {
    width: '48%',
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.lg,
    padding: 14,
    gap: 6,
    ...GladShadows.card,
  },
  partnerPortraitBox: {
    width: 44,
    height: 44,
    borderRadius: 15,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'flex-end',
    marginBottom: 2,
  },
  partnerPortraitImg: {
    width: '112%',
    height: '112%',
    transform: [{ translateY: 3 }],
  },
  partnerName: { fontFamily: GladFonts.bold, fontSize: 13.5, color: GladColors.fg },
  switchList: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  switchChip: {
    backgroundColor: GladColors.surface2,
    borderRadius: GladRadii.pill,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  switchChipText: { fontFamily: GladFonts.semibold, fontSize: 12, color: GladColors.fg },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: GladRadii.pill,
    backgroundColor: GladColors.dangerSoft,
  },
  signOutText: { fontFamily: GladFonts.bold, color: GladColors.danger, fontSize: 13 },
});
