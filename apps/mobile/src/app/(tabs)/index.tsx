import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Linking,
  RefreshControl,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import Animated from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import {
  AnimatedProgressBar,
  AnimatedSection,
  BrandHeader,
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
import { DashboardResponse, gladApi } from '@/lib/api';

function formatSlaLabel(iso: string): string {
  const diffMs = new Date(iso).getTime() - Date.now();
  if (Number.isNaN(diffMs)) return '< 24h SLA';
  if (diffMs <= 0) return 'SLA overdue';
  const hrs = Math.floor(diffMs / (1000 * 60 * 60));
  const mins = Math.floor((diffMs % (1000 * 60 * 60)) / (1000 * 60));
  return `${hrs}h ${mins}m left`;
}

export default function CockpitScreen() {
  const { user, token } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const { scrollY, scrollHandler, headerHeight, setHeaderHeight } = useCollapsingHeader();

  const load = useCallback(
    async (isRefresh = false) => {
      if (!token) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      setError(null);
      try {
        const res = await gladApi.getDashboard(token);
        setData(res);
        if (isRefresh) {
          toast.success('Cockpit synced');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to load cockpit';
        setError(msg);
        if (isRefresh) {
          toast.error(msg);
        }
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, toast]
  );

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  if (!user) return null;

  const firstName = user.name.split(' ')[0];

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.body}>
        <BrandHeader
          fixed
          scrollY={scrollY}
          onHeightChange={setHeaderHeight}
          onSync={() => void load(true)}
          isSyncing={refreshing}
          eyebrow={user.role === 'founder' ? 'Founder Cockpit' : user.org_name}
          title={`Hi, ${firstName}`}
          subtitle={
            user.role === 'founder'
              ? 'Studio delivery, inbound SLAs & live system health.'
              : 'Track milestone sign-offs, staging builds & IP handover.'
          }
          rightAction={{
            icon: 'options-outline',
            onPress: () => router.push('/(tabs)/studio'),
            variant: 'surface',
            accessibilityLabel: 'Studio & settings',
          }}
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
              onRefresh={() => load(true)}
              progressViewOffset={headerHeight}
              tintColor={GladColors.primary}
            />
          }
        >

        {error && (
          <AnimatedSection style={styles.errorBox}>
            <Ionicons name="alert-circle-outline" size={18} color={GladColors.danger} />
            <Text style={styles.errorText}>{error}</Text>
            <ScalePressable onPress={() => load()} style={styles.retryPill}>
              <Text style={styles.retryText}>Retry</Text>
            </ScalePressable>
          </AnimatedSection>
        )}

        {loading && !data ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={GladColors.primary} />
            <Text style={styles.loadingText}>Syncing workspace…</Text>
          </View>
        ) : data?.role === 'founder' ? (
          <>
            {/* Expressive Bento Hero + KPI Strip */}
            <AnimatedSection delay={40} style={styles.bentoWrap}>
              <ScalePressable
                onPress={() => router.push('/(tabs)/leads')}
                style={styles.lavenderHero}
              >
                <View style={styles.bentoTopRow}>
                  <StatusPill label="Inbound SLA" tone="dark" />
                  <View style={styles.arrowBadgeDark}>
                    <Ionicons name="arrow-up" size={15} color="#FFFFFF" style={{ transform: [{ rotate: '45deg' }] }} />
                  </View>
                </View>
                <Text style={styles.heroBigNum}>{data.metrics.newLeads}</Text>
                <Text style={styles.heroBigLabel}>
                  New leads awaiting &lt;24h founder triage
                </Text>
              </ScalePressable>

              <View style={styles.bentoSideCol}>
                <ScalePressable
                  onPress={() => router.push('/(tabs)/projects')}
                  style={styles.bentoTileWhite}
                >
                  <View style={styles.tileHeader}>
                    <View style={styles.tileIconBlue}>
                      <Ionicons name="layers" size={16} color={GladColors.primary} />
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={GladColors.fgDim} />
                  </View>
                  <Text style={styles.tileValue}>{data.metrics.activeProjects}</Text>
                  <Text style={styles.tileLabel}>Active Builds</Text>
                </ScalePressable>

                <ScalePressable
                  onPress={() => router.push('/(tabs)/projects')}
                  style={styles.bentoTileDark}
                >
                  <View style={styles.tileHeader}>
                    <View style={styles.tileIconDark}>
                      <Ionicons name="bug-outline" size={16} color={GladColors.cyanAccent} />
                    </View>
                    <Ionicons name="chevron-forward" size={16} color="rgba(255,255,255,0.45)" />
                  </View>
                  <Text style={styles.tileValueDark}>{data.metrics.openFeedback}</Text>
                  <Text style={styles.tileLabelDark}>Open QA Items</Text>
                </ScalePressable>
              </View>
            </AnimatedSection>

            {/* Operations Hub Quick Bento */}
            <AnimatedSection delay={85} style={styles.hubGrid}>
              <ScalePressable
                onPress={() => router.push('/tasks')}
                style={styles.hubTile}
              >
                <View style={styles.hubTop}>
                  <View style={[styles.hubIcon, { backgroundColor: GladColors.primarySoft }]}>
                    <Ionicons name="checkbox-outline" size={18} color={GladColors.primary} />
                  </View>
                  <Text style={styles.hubCount}>{data.metrics.openTasks ?? 0}</Text>
                </View>
                <Text style={styles.hubTitle}>Tasks</Text>
                <Text style={styles.hubSub}>Open sprint items</Text>
              </ScalePressable>

              <ScalePressable
                onPress={() => router.push('/daily-updates')}
                style={styles.hubTile}
              >
                <View style={styles.hubTop}>
                  <View style={[styles.hubIcon, { backgroundColor: GladColors.successSoft }]}>
                    <Ionicons name="journal-outline" size={18} color={GladColors.success} />
                  </View>
                  <Text style={styles.hubCount}>{data.metrics.todayStandups ?? 0}</Text>
                </View>
                <Text style={styles.hubTitle}>Daily Updates</Text>
                <Text style={styles.hubSub}>Standups today</Text>
              </ScalePressable>

              <ScalePressable
                onPress={() => router.push('/people')}
                style={styles.hubTile}
              >
                <View style={styles.hubTop}>
                  <View style={[styles.hubIcon, { backgroundColor: GladColors.violetSoft }]}>
                    <Ionicons name="people-outline" size={18} color={GladColors.violet} />
                  </View>
                  <Ionicons name="arrow-forward" size={15} color={GladColors.fgDim} />
                </View>
                <Text style={styles.hubTitle}>Team &amp; Clients</Text>
                <Text style={styles.hubSub}>Founders &amp; orgs</Text>
              </ScalePressable>

              <ScalePressable
                onPress={() => router.push('/github')}
                style={styles.hubTile}
              >
                <View style={styles.hubTop}>
                  <View style={[styles.hubIcon, { backgroundColor: GladColors.surface2 }]}>
                    <Ionicons name="logo-github" size={18} color={GladColors.fg} />
                  </View>
                  <Text style={styles.hubCount}>{data.metrics.syncedRepos ?? 0}</Text>
                </View>
                <Text style={styles.hubTitle}>GitHub Repos</Text>
                <Text style={styles.hubSub}>GLAD-Startup org</Text>
              </ScalePressable>
            </AnimatedSection>

            {/* Daily Updates Preview */}
            {data.recentDailyUpdates && data.recentDailyUpdates.length > 0 ? (
              <AnimatedSection delay={95} style={styles.section}>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Daily Updates</Text>
                  <ScalePressable onPress={() => router.push('/daily-updates')}>
                    <Text style={styles.linkText}>Standup log</Text>
                  </ScalePressable>
                </View>
                {data.recentDailyUpdates.slice(0, 2).map((d) => (
                  <ScalePressable
                    key={d.id}
                    onPress={() => router.push('/daily-updates')}
                    style={styles.card}
                  >
                    <View style={styles.cardTop}>
                      <Text style={styles.cardTitle} numberOfLines={1}>
                        {d.author_name}
                      </Text>
                      <StatusPill
                        label={d.mood.replace('_', ' ')}
                        tone={
                          d.mood === 'shipping'
                            ? 'success'
                            : d.mood === 'blocked'
                            ? 'danger'
                            : 'primary'
                        }
                      />
                    </View>
                    <Text style={styles.cardBody} numberOfLines={2}>
                      {d.today_plan}
                    </Text>
                  </ScalePressable>
                ))}
              </AnimatedSection>
            ) : null}

            {/* Inbound Lead SLA Queue */}
            <AnimatedSection delay={100} style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Priority Lead Queue</Text>
                <ScalePressable onPress={() => router.push('/(tabs)/leads')}>
                  <Text style={styles.linkText}>See all</Text>
                </ScalePressable>
              </View>

              {data.urgentLeads.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="checkmark-circle-outline" size={20} color={GladColors.success} />
                  <Text style={styles.emptyText}>
                    All &lt;24h founder lead SLAs are cleared.
                  </Text>
                </View>
              ) : (
                data.urgentLeads.map((lead, idx) => (
                  <AnimatedSection key={lead.id} delay={130 + idx * 50}>
                    <ScalePressable
                      onPress={() => router.push('/(tabs)/leads')}
                      style={styles.card}
                    >
                      <View style={styles.cardTop}>
                        <Text style={styles.cardTitle} numberOfLines={1}>
                          {lead.company || lead.name}
                        </Text>
                        <StatusPill label={formatSlaLabel(lead.sla_deadline_at)} tone="warning" />
                      </View>
                      <Text style={styles.cardMeta}>
                        {lead.name} · {lead.budget_range} · {lead.desired_timeline}
                      </Text>
                      <Text style={styles.cardBody} numberOfLines={2}>
                        {lead.project_description}
                      </Text>
                    </ScalePressable>
                  </AnimatedSection>
                ))
              )}
            </AnimatedSection>

            {/* Recent Partner Updates */}
            <AnimatedSection delay={180} style={styles.section}>
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionTitle}>Recent Updates</Text>
                <ScalePressable onPress={() => router.push('/(tabs)/projects')}>
                  <Text style={styles.linkText}>All builds</Text>
                </ScalePressable>
              </View>
              {data.recentUpdates.map((upd, idx) => (
                <AnimatedSection key={upd.id} delay={210 + idx * 45}>
                  <ScalePressable
                    onPress={() =>
                      router.push({
                        pathname: '/project/[id]',
                        params: { id: upd.project_id },
                      })
                    }
                    style={styles.card}
                  >
                    <View style={styles.cardTop}>
                      <Text style={styles.cardTitle} numberOfLines={1}>
                        {upd.project_name ?? 'Studio Build'}
                      </Text>
                      <StatusPill label={upd.author_name.split(' ')[0]} tone="primary" />
                    </View>
                    <Text style={styles.cardBody}>{upd.summary}</Text>
                  </ScalePressable>
                </AnimatedSection>
              ))}
            </AnimatedSection>
          </>
        ) : data?.role === 'client' ? (
          <>
            <AnimatedSection delay={50} style={styles.section}>
              <Text style={styles.sectionTitle}>Active Engagement</Text>
              {data.projects.map((proj) => {
                const approved = proj.approved_gates ?? 0;
                const total = proj.total_gates ?? 4;
                const pct = total > 0 ? approved / total : 0;
                return (
                  <View key={proj.id} style={styles.clientHeroCard}>
                    <View style={styles.cardTop}>
                      <StatusPill label={proj.tier} tone="primary" />
                      <StatusPill label={proj.current_week} tone="dark" />
                    </View>
                    <Text style={styles.featureTitle}>{proj.name}</Text>
                    <Text style={styles.cardBody}>{proj.summary}</Text>

                    <View style={styles.progressSection}>
                      <View style={styles.progressLabelRow}>
                        <Text style={styles.progressLabel}>Milestone Gates</Text>
                        <Text style={styles.progressPct}>
                          {approved}/{total} ({Math.round(pct * 100)}%)
                        </Text>
                      </View>
                      <AnimatedProgressBar progress={pct} />
                    </View>

                    <Text style={styles.metaLine}>
                      Lead Partner: {proj.lead_partner_name}
                    </Text>

                    <View style={styles.actionRow}>
                      <ScalePressable
                        onPress={() =>
                          router.push({
                            pathname: '/project/[id]',
                            params: { id: proj.id },
                          })
                        }
                        style={styles.primaryBtn}
                      >
                        <Text style={styles.primaryBtnText}>Delivery Room</Text>
                        <Ionicons name="arrow-forward" size={15} color="#FFFFFF" />
                      </ScalePressable>
                      {proj.staging_url ? (
                        <ScalePressable
                          onPress={() => Linking.openURL(proj.staging_url!)}
                          style={styles.secondaryBtn}
                        >
                          <Text style={styles.secondaryBtnText}>Staging</Text>
                          <Ionicons name="open-outline" size={14} color={GladColors.fg} />
                        </ScalePressable>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </AnimatedSection>

            <AnimatedSection delay={90} style={styles.clientQuickRow}>
              <ScalePressable
                onPress={() => router.push('/tasks')}
                style={styles.clientQuickTile}
              >
                <Ionicons name="checkbox-outline" size={18} color={GladColors.primary} />
                <Text style={styles.clientQuickTitle}>
                  Tasks ({data.tasks?.length ?? 0})
                </Text>
              </ScalePressable>
              <ScalePressable
                onPress={() => router.push('/daily-updates')}
                style={styles.clientQuickTile}
              >
                <Ionicons name="journal-outline" size={18} color={GladColors.success} />
                <Text style={styles.clientQuickTitle}>
                  Daily Updates ({data.recentDailyUpdates?.length ?? 0})
                </Text>
              </ScalePressable>
            </AnimatedSection>

            <AnimatedSection delay={120} style={styles.section}>
              <Text style={styles.sectionTitle}>Awaiting Your Sign-off</Text>
              {data.pendingReviews.length === 0 ? (
                <View style={styles.emptyCard}>
                  <Ionicons name="checkmark-circle-outline" size={20} color={GladColors.success} />
                  <Text style={styles.emptyText}>
                    No milestone gates waiting for review right now.
                  </Text>
                </View>
              ) : (
                data.pendingReviews.map((rev) => (
                  <ScalePressable
                    key={rev.id}
                    onPress={() =>
                      router.push({
                        pathname: '/project/[id]',
                        params: { id: rev.project_id },
                      })
                    }
                    style={styles.card}
                  >
                    <View style={styles.cardTop}>
                      <Text style={styles.cardTitle}>
                        {rev.phase_label} · {rev.title}
                      </Text>
                      <StatusPill label="In Review" tone="warning" />
                    </View>
                    <Text style={styles.cardMeta}>{rev.project_name}</Text>
                  </ScalePressable>
                ))
              )}
            </AnimatedSection>

            <AnimatedSection delay={180} style={styles.section}>
              <Text style={styles.sectionTitle}>Latest Studio Notes</Text>
              {data.recentUpdates.map((upd) => (
                <View key={upd.id} style={styles.card}>
                  <View style={styles.cardTop}>
                    <Text style={styles.cardTitle}>{upd.author_name}</Text>
                    <StatusPill label={upd.author_role.split('&')[0].trim()} tone="neutral" />
                  </View>
                  <Text style={styles.cardBody}>{upd.summary}</Text>
                </View>
              ))}
            </AnimatedSection>
          </>
        ) : null}
        </Animated.ScrollView>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: GladColors.bg },
  body: { flex: 1 },
  container: {
    paddingHorizontal: GladSpacing.lg,
    paddingBottom: 120,
    gap: 20,
  },
  circleAction: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: GladColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    ...GladShadows.card,
  },
  loadingWrap: {
    paddingVertical: 56,
    alignItems: 'center',
    gap: 12,
  },
  loadingText: {
    fontFamily: GladFonts.medium,
    fontSize: 13.5,
    color: GladColors.fgMuted,
  },
  errorBox: {
    backgroundColor: GladColors.dangerSoft,
    padding: 14,
    borderRadius: GladRadii.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  errorText: {
    fontFamily: GladFonts.medium,
    color: GladColors.danger,
    fontSize: 13,
    flex: 1,
  },
  retryPill: {
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: GladRadii.pill,
  },
  retryText: {
    fontFamily: GladFonts.bold,
    color: GladColors.fg,
    fontSize: 12,
  },
  bentoWrap: {
    flexDirection: 'row',
    gap: 12,
  },
  lavenderHero: {
    flex: 1.15,
    backgroundColor: GladColors.lavender,
    borderRadius: GladRadii.lg,
    padding: 18,
    justifyContent: 'space-between',
    minHeight: 196,
    ...GladShadows.card,
  },
  bentoTopRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  arrowBadgeDark: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: GladColors.dark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBigNum: {
    fontFamily: GladFonts.extrabold,
    fontSize: 48,
    letterSpacing: -2,
    color: GladColors.dark,
    marginTop: 14,
  },
  heroBigLabel: {
    fontFamily: GladFonts.medium,
    fontSize: 12.5,
    lineHeight: 17,
    color: 'rgba(6, 9, 20, 0.72)',
  },
  bentoSideCol: {
    flex: 1,
    gap: 12,
  },
  bentoTileWhite: {
    flex: 1,
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.lg,
    padding: 14,
    justifyContent: 'space-between',
    ...GladShadows.card,
  },
  bentoTileDark: {
    flex: 1,
    backgroundColor: GladColors.dark,
    borderRadius: GladRadii.lg,
    padding: 14,
    justifyContent: 'space-between',
    ...GladShadows.card,
  },
  tileHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  tileIconBlue: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: GladColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileIconDark: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileValue: {
    fontFamily: GladFonts.bold,
    fontSize: 26,
    letterSpacing: -0.8,
    color: GladColors.fg,
  },
  tileLabel: {
    fontFamily: GladFonts.medium,
    fontSize: 12,
    color: GladColors.fgMuted,
  },
  tileValueDark: {
    fontFamily: GladFonts.bold,
    fontSize: 26,
    letterSpacing: -0.8,
    color: '#FFFFFF',
  },
  tileLabelDark: {
    fontFamily: GladFonts.medium,
    fontSize: 12,
    color: GladColors.inkOnDarkMuted,
  },
  hubGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  hubTile: {
    width: '48%',
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.lg,
    padding: 14,
    gap: 6,
    ...GladShadows.card,
  },
  hubTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  hubIcon: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hubCount: {
    fontFamily: GladFonts.bold,
    fontSize: 18,
    color: GladColors.fg,
  },
  hubTitle: {
    fontFamily: GladFonts.bold,
    fontSize: 14,
    color: GladColors.fg,
  },
  hubSub: {
    fontFamily: GladFonts.medium,
    fontSize: 11.5,
    color: GladColors.fgMuted,
  },
  clientQuickRow: {
    flexDirection: 'row',
    gap: 10,
  },
  clientQuickTile: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.lg,
    paddingVertical: 14,
    paddingHorizontal: 12,
    ...GladShadows.card,
  },
  clientQuickTitle: {
    fontFamily: GladFonts.bold,
    fontSize: 13.5,
    color: GladColors.fg,
  },
  section: { gap: 10 },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sectionTitle: {
    fontFamily: GladFonts.bold,
    fontSize: 17.5,
    letterSpacing: -0.3,
    color: GladColors.fg,
  },
  linkText: {
    fontFamily: GladFonts.semibold,
    fontSize: 13.5,
    color: GladColors.primary,
  },
  card: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.lg,
    padding: 16,
    gap: 7,
    ...GladShadows.card,
  },
  clientHeroCard: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.xl,
    padding: 20,
    gap: 12,
    ...GladShadows.card,
  },
  featureTitle: {
    fontFamily: GladFonts.bold,
    fontSize: 22,
    letterSpacing: -0.6,
    color: GladColors.fg,
  },
  progressSection: {
    gap: 6,
    paddingTop: 4,
  },
  progressLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  progressLabel: {
    fontFamily: GladFonts.semibold,
    fontSize: 12,
    color: GladColors.fgMuted,
  },
  progressPct: {
    fontFamily: GladFonts.bold,
    fontSize: 12.5,
    color: GladColors.primary,
  },
  cardTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    fontFamily: GladFonts.semibold,
    fontSize: 15,
    color: GladColors.fg,
    flex: 1,
  },
  cardMeta: {
    fontFamily: GladFonts.medium,
    fontSize: 12,
    color: GladColors.fgMuted,
  },
  cardBody: {
    fontFamily: GladFonts.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: GladColors.fgMuted,
  },
  metaLine: {
    fontFamily: GladFonts.semibold,
    fontSize: 12.5,
    color: GladColors.primary,
  },
  actionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: GladColors.primary,
    borderRadius: GladRadii.pill,
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  primaryBtnText: {
    fontFamily: GladFonts.bold,
    color: '#FFFFFF',
    fontSize: 13.5,
  },
  secondaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: GladColors.surface2,
    borderRadius: GladRadii.pill,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  secondaryBtnText: {
    fontFamily: GladFonts.semibold,
    color: GladColors.fg,
    fontSize: 13.5,
  },
  emptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.lg,
    padding: 16,
    ...GladShadows.card,
  },
  emptyText: {
    fontFamily: GladFonts.medium,
    fontSize: 13.5,
    color: GladColors.fgMuted,
    flex: 1,
  },
});
