import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ImageSourcePropType,
  Linking,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
} from 'react-native-reanimated';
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
import {
  DailyUpdateItem,
  DashboardResponse,
  gladApi,
  TaskItem,
} from '@/lib/api';

const CARD_ART = {
  tasks: require('../../../assets/images/cards/tasks-card.jpg') as ImageSourcePropType,
  updates: require('../../../assets/images/cards/updates-card.jpg') as ImageSourcePropType,
  mail: require('../../../assets/images/cards/mail-card.jpg') as ImageSourcePropType,
  github: require('../../../assets/images/cards/github-card.jpg') as ImageSourcePropType,
  people: require('../../../assets/images/cards/people-card.jpg') as ImageSourcePropType,
};

interface FounderPortraitSpec {
  source: ImageSourcePropType;
  aspectRatio: number;
  heightPct: `${number}%`;
  right: number;
  bottom: number;
}

const FOUNDER_PORTRAITS: Record<string, FounderPortraitSpec> = {
  arjun: {
    source: require('../../../assets/images/founders/arjun-cutout.png'),
    aspectRatio: 376 / 491,
    heightPct: '78%',
    right: -10,
    bottom: -2,
  },
  jatin: {
    source: require('../../../assets/images/founders/jatin-cutout.png'),
    aspectRatio: 422 / 678,
    heightPct: '82%',
    right: -6,
    bottom: -2,
  },
  parth: {
    source: require('../../../assets/images/founders/parth-cutout.png'),
    aspectRatio: 646 / 684,
    heightPct: '78%',
    right: -16,
    bottom: -3,
  },
  somesh: {
    source: require('../../../assets/images/founders/somesh-cutout.png'),
    aspectRatio: 498 / 557,
    heightPct: '78%',
    right: -14,
    bottom: -3,
  },
};

function getFounderPortrait(name: string, email: string): FounderPortraitSpec | null {
  const key = (name.trim().split(/\s+/)[0] || '').toLowerCase();
  if (key in FOUNDER_PORTRAITS) return FOUNDER_PORTRAITS[key];
  const emailPrefix = email.trim().toLowerCase().split('@')[0] ?? '';
  for (const founderKey of Object.keys(FOUNDER_PORTRAITS)) {
    if (emailPrefix.includes(founderKey)) {
      return FOUNDER_PORTRAITS[founderKey];
    }
  }
  return null;
}

const TASK_NEXT_STATUS: Record<TaskItem['status'], TaskItem['status']> = {
  todo: 'in_progress',
  in_progress: 'in_review',
  in_review: 'done',
  done: 'todo',
};

function taskPriorityTone(p: TaskItem['priority']) {
  if (p === 'urgent') return 'danger' as const;
  if (p === 'high') return 'warning' as const;
  if (p === 'medium') return 'primary' as const;
  return 'neutral' as const;
}

function taskStatusTone(s: TaskItem['status']) {
  if (s === 'done') return 'success' as const;
  if (s === 'in_review') return 'violet' as const;
  if (s === 'in_progress') return 'primary' as const;
  return 'neutral' as const;
}

function DailyTasksStackSection({
  updates,
  tasks,
  taskBadgeCount,
  onOpenUpdates,
  onOpenTasks,
  onCycleTask,
  canEditTask,
  delay = 95,
}: {
  updates: DailyUpdateItem[];
  tasks: TaskItem[];
  taskBadgeCount: number;
  onOpenUpdates: () => void;
  onOpenTasks: () => void;
  onCycleTask?: (task: TaskItem) => void;
  canEditTask?: (task: TaskItem) => boolean;
  delay?: number;
}) {
  const { width: windowWidth } = useWindowDimensions();
  const initialPagerWidth = Math.max(
    260,
    Math.round(windowWidth - GladSpacing.lg * 2 + 8)
  );
  const [pageIndex, setPageIndex] = useState<0 | 1>(0);
  const [measuredWidth, setMeasuredWidth] = useState(0);
  const [pageHeights, setPageHeights] = useState<{ p0: number; p1: number }>({
    p0: 0,
    p1: 0,
  });
  const pagerWidth = measuredWidth > 0 ? measuredWidth : initialPagerWidth;
  const maxPageHeight = Math.max(pageHeights.p0, pageHeights.p1);
  const pagerRef = useRef<React.ComponentRef<typeof Animated.ScrollView> | null>(null);
  const pagerWidthSv = useSharedValue(pagerWidth);
  const dotProgress = useSharedValue(0);

  const reportPageHeight = useCallback((page: 'p0' | 'p1', rawHeight: number) => {
    const h = Math.ceil(rawHeight);
    if (h <= 0) return;
    setPageHeights((prev) => (prev[page] === h ? prev : { ...prev, [page]: h }));
  }, []);

  const onPagerScroll = useAnimatedScrollHandler({
    onScroll: (event) => {
      const w = pagerWidthSv.get();
      if (w > 0) {
        dotProgress.set(Math.max(0, Math.min(1, event.contentOffset.x / w)));
      }
    },
  });

  const dot0Style = useAnimatedStyle(() => ({
    width: interpolate(dotProgress.get(), [0, 1], [18, 7], Extrapolation.CLAMP),
    opacity: interpolate(dotProgress.get(), [0, 1], [1, 0.32], Extrapolation.CLAMP),
  }));

  const dot1Style = useAnimatedStyle(() => ({
    width: interpolate(dotProgress.get(), [0, 1], [7, 18], Extrapolation.CLAMP),
    opacity: interpolate(dotProgress.get(), [0, 1], [0.32, 1], Extrapolation.CLAMP),
  }));

  const handleMomentumEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (pagerWidth <= 0) return;
    const nextIdx = Math.round(e.nativeEvent.contentOffset.x / pagerWidth) >= 1 ? 1 : 0;
    setPageIndex(nextIdx);
  };

  const goToPage = (idx: 0 | 1) => {
    setPageIndex(idx);
    if (pagerWidth > 0) {
      pagerRef.current?.scrollTo({ x: idx * pagerWidth, animated: true });
    }
  };

  return (
    <AnimatedSection delay={delay} style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>
          {pageIndex === 0 ? 'Daily Updates' : `Tasks (${taskBadgeCount})`}
        </Text>
        <ScalePressable
          onPress={pageIndex === 0 ? onOpenUpdates : onOpenTasks}
          style={styles.stackHeaderLinkBtn}
        >
          <Text style={styles.linkText} numberOfLines={1}>
            {pageIndex === 0 ? 'Standup log' : 'All tasks'}
          </Text>
        </ScalePressable>
      </View>

      <View
        style={styles.pagerBleedWrap}
        collapsable={false}
        onLayout={(e) => {
          const w = Math.round(e.nativeEvent.layout.width);
          if (w > 0 && w !== measuredWidth) {
            setMeasuredWidth(w);
            pagerWidthSv.set(w);
          }
        }}
      >
        <Animated.ScrollView
          ref={pagerRef}
          horizontal
          pagingEnabled
          nestedScrollEnabled
          bounces={false}
          showsHorizontalScrollIndicator={false}
          scrollEventThrottle={16}
          onScroll={onPagerScroll}
          onMomentumScrollEnd={handleMomentumEnd}
          decelerationRate="fast"
          style={maxPageHeight > 0 ? { height: maxPageHeight } : undefined}
          contentContainerStyle={styles.pagerScrollContent}
        >
          {/* Page 0: Daily Updates */}
          <View
            style={[styles.pagerPage, { width: pagerWidth }]}
            onLayout={(e) => reportPageHeight('p0', e.nativeEvent.layout.height)}
          >
            {updates.length === 0 ? (
              <ScalePressable onPress={onOpenUpdates} style={styles.card}>
                <View style={styles.emptyRowCompact}>
                  <Ionicons name="journal-outline" size={18} color={GladColors.fgMuted} />
                  <Text style={styles.emptyText}>No daily standups logged yet.</Text>
                </View>
              </ScalePressable>
            ) : (
              updates.slice(0, 2).map((d) => (
                <ScalePressable key={d.id} onPress={onOpenUpdates} style={styles.card}>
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
              ))
            )}
          </View>

          {/* Page 1: Tasks */}
          <View
            style={[styles.pagerPage, { width: pagerWidth }]}
            onLayout={(e) => reportPageHeight('p1', e.nativeEvent.layout.height)}
          >
            {tasks.length === 0 ? (
              <ScalePressable onPress={onOpenTasks} style={styles.card}>
                <View style={styles.emptyRowCompact}>
                  <Ionicons name="checkbox-outline" size={18} color={GladColors.fgMuted} />
                  <Text style={styles.emptyText}>No active tasks on the board.</Text>
                </View>
              </ScalePressable>
            ) : (
              tasks.slice(0, 2).map((t) => (
                <ScalePressable key={t.id} onPress={onOpenTasks} style={styles.card}>
                  <View style={styles.cardTop}>
                    <StatusPill label={t.priority} tone={taskPriorityTone(t.priority)} />
                    <ScalePressable
                      onPress={
                        onCycleTask && (!canEditTask || canEditTask(t))
                          ? () => onCycleTask(t)
                          : undefined
                      }
                      disabled={!onCycleTask || (canEditTask ? !canEditTask(t) : false)}
                    >
                      <StatusPill
                        label={t.status.replace('_', ' ')}
                        tone={taskStatusTone(t.status)}
                      />
                    </ScalePressable>
                  </View>
                  <Text style={styles.cardTitle} numberOfLines={2}>
                    {t.title}
                  </Text>
                  <Text style={styles.cardMeta} numberOfLines={1}>
                    {t.assignee_name} · {t.project_name ?? 'Studio Internal'}
                  </Text>
                </ScalePressable>
              ))
            )}
          </View>
        </Animated.ScrollView>
      </View>

      <View style={styles.pagerDotsRow}>
        <Pressable
          onPress={() => goToPage(0)}
          hitSlop={10}
          accessibilityLabel="Show Daily Updates"
        >
          <Animated.View style={[styles.pagerDot, dot0Style]} />
        </Pressable>
        <Pressable
          onPress={() => goToPage(1)}
          hitSlop={10}
          accessibilityLabel="Show Tasks"
        >
          <Animated.View style={[styles.pagerDot, dot1Style]} />
        </Pressable>
      </View>
    </AnimatedSection>
  );
}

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

  const isOwnCockpitTask = (task: TaskItem) =>
    user?.role === 'founder' &&
    Boolean(task.created_by_name) &&
    task.created_by_name.trim().toLowerCase() === user.name.trim().toLowerCase();

  const handleCycleTask = async (task: TaskItem) => {
    if (!token || !isOwnCockpitTask(task)) return;
    const next = TASK_NEXT_STATUS[task.status];
    try {
      const res = await gladApi.updateTask(task.id, { status: next }, token);
      setData((prev) => {
        if (!prev || prev.role !== 'founder') return prev;
        return {
          ...prev,
          recentTasks: (prev.recentTasks ?? []).map((t) =>
            t.id === task.id ? res.task : t
          ),
        };
      });
      toast.success(`Task marked ${next.replace('_', ' ')}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update task');
    }
  };

  if (!user) return null;

  const firstName = user.name.split(' ')[0];
  const founderPortrait = getFounderPortrait(user.name, user.email);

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
                {founderPortrait ? (
                  <View pointerEvents="none" style={styles.heroPortraitAnchor}>
                    <Image
                      source={founderPortrait.source}
                      resizeMode="contain"
                      style={[
                        styles.heroPortraitCutout,
                        {
                          height: founderPortrait.heightPct,
                          aspectRatio: founderPortrait.aspectRatio,
                          transform: [
                            { translateX: -founderPortrait.right },
                            { translateY: -founderPortrait.bottom },
                          ],
                        },
                      ]}
                    />
                  </View>
                ) : null}
                <View style={styles.heroContentLayer}>
                  <View style={styles.bentoTopRow}>
                    <StatusPill label="Inbound SLA" tone="dark" />
                    <View style={styles.arrowBadgeDark}>
                      <Ionicons
                        name="arrow-up"
                        size={15}
                        color="#FFFFFF"
                        style={{ transform: [{ rotate: '45deg' }] }}
                      />
                    </View>
                  </View>
                  <Text style={styles.heroBigNum}>{data.metrics.newLeads}</Text>
                  <Text style={styles.heroBigLabel}>
                    {data.metrics.newLeads === 0
                      ? 'Queue clear\n<24h SLA active'
                      : data.metrics.newLeads === 1
                      ? '1 inquiry needs\n<24h reply'
                      : 'Leads waiting\n<24h reply'}
                  </Text>
                </View>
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

            {/* Illustrated Operations Hub Bento */}
            <AnimatedSection delay={85} style={styles.hubBentoSection}>
              <View style={styles.hubBentoTopRow}>
                {/* Left Tall Card: Tasks */}
                <ScalePressable
                  onPress={() => router.push('/tasks')}
                  style={[styles.artCardTall, { backgroundColor: '#EAF6EC' }]}
                >
                  <Image
                    source={CARD_ART.tasks}
                    resizeMode="contain"
                    style={styles.artImgTall}
                  />
                  <View style={styles.artCardHeader}>
                    <Text style={styles.artCardTitleLg}>Tasks</Text>
                    <View style={styles.artCountPill}>
                      <Text style={styles.artCountText}>
                        {data.metrics.openTasks ?? 0}
                      </Text>
                    </View>
                  </View>
                  <Text style={styles.artCardSub}>Open sprint items</Text>
                </ScalePressable>

                {/* Right Stacked Column: Daily Updates + GitHub Repos */}
                <View style={styles.hubBentoRightCol}>
                  <ScalePressable
                    onPress={() => router.push('/daily-updates')}
                    style={[styles.artCardCompact, { backgroundColor: '#FAF0F1' }]}
                  >
                    <Image
                      source={CARD_ART.updates}
                      resizeMode="contain"
                      style={styles.artImgCompact}
                    />
                    <View style={styles.artCardContent}>
                      <View style={styles.artCardHeader}>
                        <Text style={styles.artCardTitleSm} numberOfLines={1}>
                          Daily Updates
                        </Text>
                        <View style={styles.artCountPill}>
                          <Text style={styles.artCountText}>
                            {data.metrics.todayStandups ?? 0}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.artCardSubCompact} numberOfLines={1}>
                        Standups today
                      </Text>
                    </View>
                  </ScalePressable>

                  <ScalePressable
                    onPress={() => router.push('/github')}
                    style={[styles.artCardCompact, { backgroundColor: '#ECEEFA' }]}
                  >
                    <Image
                      source={CARD_ART.github}
                      resizeMode="contain"
                      style={styles.artImgCompact}
                    />
                    <View style={styles.artCardContent}>
                      <View style={styles.artCardHeader}>
                        <Text style={styles.artCardTitleSm} numberOfLines={1}>
                          GitHub Repos
                        </Text>
                        <View style={styles.artCountPill}>
                          <Text style={styles.artCountText}>
                            {data.metrics.syncedRepos ?? 0}
                          </Text>
                        </View>
                      </View>
                      <Text style={styles.artCardSubCompact} numberOfLines={1}>
                        GLAD-Startup
                      </Text>
                    </View>
                  </ScalePressable>
                </View>
              </View>

              {/* Second Row: Studio Mail + Team & Clients */}
              <View style={styles.hubBentoBottomRow}>
                <ScalePressable
                  onPress={() => router.push('/mail')}
                  style={[styles.artCardBottomWide, { backgroundColor: '#FCF5E3' }]}
                >
                  <Image
                    source={CARD_ART.mail}
                    resizeMode="contain"
                    style={styles.artImgMail}
                  />
                  <View style={styles.artCardContent}>
                    <Text style={styles.artCardTitleSm}>Studio Mail</Text>
                    <Text style={styles.artCardSubCompact} numberOfLines={1}>
                      hello@ &amp; contact@
                    </Text>
                  </View>
                </ScalePressable>

                <ScalePressable
                  onPress={() => router.push('/people')}
                  style={[styles.artCardBottomNarrow, { backgroundColor: '#F0EEFB' }]}
                >
                  <Image
                    source={CARD_ART.people}
                    resizeMode="contain"
                    style={styles.artImgPeople}
                  />
                  <View style={styles.artCardContent}>
                    <Text style={styles.artCardTitleSm} numberOfLines={1}>
                      Team &amp; Clients
                    </Text>
                    <Text style={styles.artCardSubCompact} numberOfLines={1}>
                      Founders &amp; orgs
                    </Text>
                  </View>
                </ScalePressable>
              </View>
            </AnimatedSection>

            {/* Stacked Daily Updates & Tasks Widget */}
            <DailyTasksStackSection
              updates={data.recentDailyUpdates ?? []}
              tasks={data.recentTasks ?? []}
              taskBadgeCount={data.metrics.openTasks ?? (data.recentTasks ?? []).length}
              onOpenUpdates={() => router.push('/daily-updates')}
              onOpenTasks={() => router.push('/tasks')}
              onCycleTask={(t) => void handleCycleTask(t)}
              canEditTask={isOwnCockpitTask}
              delay={95}
            />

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
                style={[styles.clientQuickTile, { backgroundColor: '#EAF6EC' }]}
              >
                <Image
                  source={CARD_ART.tasks}
                  resizeMode="contain"
                  style={styles.artImgCompact}
                />
                <View style={styles.artCardContent}>
                  <Text style={styles.clientQuickTitle}>
                    Tasks ({data.tasks?.length ?? 0})
                  </Text>
                  <Text style={styles.artCardSubCompact}>Project board</Text>
                </View>
              </ScalePressable>
              <ScalePressable
                onPress={() => router.push('/daily-updates')}
                style={[styles.clientQuickTile, { backgroundColor: '#FAF0F1' }]}
              >
                <Image
                  source={CARD_ART.updates}
                  resizeMode="contain"
                  style={styles.artImgCompact}
                />
                <View style={styles.artCardContent}>
                  <Text style={styles.clientQuickTitle}>
                    Updates ({data.recentDailyUpdates?.length ?? 0})
                  </Text>
                  <Text style={styles.artCardSubCompact}>Daily standups</Text>
                </View>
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

            <DailyTasksStackSection
              updates={data.recentDailyUpdates ?? []}
              tasks={data.tasks ?? []}
              taskBadgeCount={(data.tasks ?? []).length}
              onOpenUpdates={() => router.push('/daily-updates')}
              onOpenTasks={() => router.push('/tasks')}
              delay={180}
            />

            <AnimatedSection delay={210} style={styles.section}>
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
    minHeight: 196,
    position: 'relative',
    overflow: 'hidden',
    ...GladShadows.card,
  },
  heroPortraitAnchor: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'flex-end',
    justifyContent: 'flex-end',
  },
  heroPortraitCutout: {
    opacity: 0.74,
  },
  heroContentLayer: {
    flex: 1,
    justifyContent: 'space-between',
    zIndex: 2,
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
    fontFamily: GladFonts.semibold,
    fontSize: 12.5,
    lineHeight: 17,
    color: 'rgba(6, 9, 20, 0.82)',
    maxWidth: '58%',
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
  hubBentoSection: {
    gap: 10,
  },
  hubBentoTopRow: {
    flexDirection: 'row',
    gap: 10,
  },
  hubBentoRightCol: {
    flex: 1.05,
    gap: 10,
  },
  hubBentoBottomRow: {
    flexDirection: 'row',
    gap: 10,
  },
  artCardTall: {
    flex: 0.95,
    minHeight: 196,
    borderRadius: GladRadii.lg,
    padding: 15,
    overflow: 'hidden',
    position: 'relative',
    ...GladShadows.card,
  },
  artCardCompact: {
    flex: 1,
    minHeight: 93,
    borderRadius: GladRadii.lg,
    padding: 14,
    overflow: 'hidden',
    position: 'relative',
    ...GladShadows.card,
  },
  artCardBottomWide: {
    flex: 1.1,
    minHeight: 106,
    borderRadius: GladRadii.lg,
    padding: 15,
    overflow: 'hidden',
    position: 'relative',
    ...GladShadows.card,
  },
  artCardBottomNarrow: {
    flex: 0.9,
    minHeight: 106,
    borderRadius: GladRadii.lg,
    padding: 15,
    overflow: 'hidden',
    position: 'relative',
    ...GladShadows.card,
  },
  artCardContent: {
    zIndex: 2,
    gap: 3,
  },
  artCardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    zIndex: 2,
  },
  artCardTitleLg: {
    fontFamily: GladFonts.bold,
    fontSize: 16.5,
    letterSpacing: -0.3,
    color: GladColors.fg,
  },
  artCardTitleSm: {
    fontFamily: GladFonts.bold,
    fontSize: 14,
    letterSpacing: -0.2,
    color: GladColors.fg,
    flexShrink: 1,
  },
  artCardSub: {
    fontFamily: GladFonts.medium,
    fontSize: 12,
    color: 'rgba(11, 17, 32, 0.62)',
    marginTop: 2,
    zIndex: 2,
  },
  artCardSubCompact: {
    fontFamily: GladFonts.medium,
    fontSize: 11.5,
    color: 'rgba(11, 17, 32, 0.62)',
    maxWidth: '64%',
    zIndex: 2,
  },
  artCountPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.82)',
    borderRadius: GladRadii.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  artCountText: {
    fontFamily: GladFonts.bold,
    fontSize: 12,
    color: GladColors.fg,
  },
  artImgTall: {
    position: 'absolute',
    right: -12,
    bottom: -10,
    width: '108%',
    height: '78%',
    zIndex: 1,
  },
  artImgCompact: {
    position: 'absolute',
    right: -8,
    bottom: -8,
    width: '74%',
    height: '92%',
    zIndex: 1,
  },
  artImgMail: {
    position: 'absolute',
    right: -10,
    bottom: -10,
    width: '74%',
    height: '96%',
    zIndex: 1,
  },
  artImgPeople: {
    position: 'absolute',
    right: -10,
    bottom: -10,
    width: '82%',
    height: '88%',
    zIndex: 1,
  },
  clientQuickRow: {
    flexDirection: 'row',
    gap: 10,
  },
  clientQuickTile: {
    flex: 1,
    minHeight: 88,
    borderRadius: GladRadii.lg,
    padding: 14,
    overflow: 'hidden',
    position: 'relative',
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
    overflow: 'hidden',
    ...GladShadows.card,
  },
  stackHeaderLinkBtn: {
    flexShrink: 0,
  },
  pagerBleedWrap: {
    marginHorizontal: -4,
  },
  pagerScrollContent: {
    alignItems: 'flex-start',
  },
  pagerPage: {
    paddingHorizontal: 4,
    paddingTop: 2,
    paddingBottom: 6,
    gap: 10,
  },
  pagerDotsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingTop: 4,
    paddingBottom: 6,
  },
  pagerDot: {
    height: 7,
    borderRadius: 4,
    backgroundColor: GladColors.dark,
  },
  emptyRowCompact: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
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
