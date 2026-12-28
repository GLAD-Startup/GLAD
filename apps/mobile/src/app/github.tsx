import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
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
import { GithubRepoItem, gladApi, ProjectSummary } from '@/lib/api';

export default function GithubOrgScreen() {
  const { token, user } = useAuth();
  const toast = useToast();
  const isFounder = user?.role === 'founder';
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { scrollY, scrollHandler, headerHeight, setHeaderHeight } = useCollapsingHeader();

  const [org, setOrg] = useState('GLAD-Startup');
  const [hasToken, setHasToken] = useState(false);
  const [repos, setRepos] = useState<GithubRepoItem[]>([]);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [warning, setWarning] = useState<string | null>(null);
  const [selectedRepo, setSelectedRepo] = useState<GithubRepoItem | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!token || !isFounder) return;
      if (!isRefresh) setLoading(true);
      try {
        const [ghRes, projRes] = await Promise.all([
          gladApi.getGithubRepos(token),
          gladApi.getProjects(token),
        ]);
        setOrg(ghRes.org);
        setHasToken(ghRes.hasToken);
        setRepos(ghRes.repos);
        setProjects(projRes.projects);
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Unable to load repositories');
      } finally {
        setLoading(false);
      }
    },
    [token, isFounder, toast]
  );

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const handleSync = async () => {
    if (!token || !isFounder) return;
    setSyncing(true);
    setWarning(null);
    try {
      const res = await gladApi.syncGithubRepos(token);
      setOrg(res.org);
      setHasToken(res.hasToken);
      setRepos(res.repos);
      setWarning(res.warning);
      if (res.warning) {
        toast.info(res.warning);
      } else {
        toast.success(`Synced ${res.repos.length} repositories`);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'GitHub sync failed');
    } finally {
      setSyncing(false);
    }
  };

  const handleLinkProject = async (repo: GithubRepoItem, projectId: string | null) => {
    if (!token) return;
    try {
      const res = await gladApi.linkGithubRepo(repo.id, projectId, token);
      setRepos((prev) => prev.map((r) => (r.id === repo.id ? res.repo : r)));
      setSelectedRepo((curr) => (curr?.id === repo.id ? res.repo : curr));
      toast.success(projectId ? 'Repository linked to build' : 'Repository unlinked');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not link project');
    }
  };

  const ciTone = (status: GithubRepoItem['ci_status']) => {
    if (status === 'passing') return 'success' as const;
    if (status === 'failing') return 'danger' as const;
    if (status === 'running') return 'warning' as const;
    return 'neutral' as const;
  };

  if (!isFounder) {
    return (
      <View style={styles.screen}>
        <View style={styles.restrictedWrap}>
          <Ionicons name="lock-closed-outline" size={28} color={GladColors.fgMuted} />
          <Text style={styles.restrictedTitle}>Founder Access Only</Text>
          <Text style={styles.restrictedSub}>
            Organization repository telemetry is available to GLAD Studio founding partners.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.body}>
        <BrandHeader
          fixed
          onBack={() => router.back()}
          scrollY={scrollY}
          onHeightChange={setHeaderHeight}
          onSync={() => void handleSync()}
          isSyncing={syncing}
          eyebrow={`GitHub · ${org}`}
          title="Repositories"
          subtitle="Branches, latest commits, open PRs & CI workflow status."
          rightBadge={{
            label: `${repos.length} Repos`,
            tone: hasToken ? 'success' : 'warning',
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
              refreshing={syncing}
              onRefresh={handleSync}
              progressViewOffset={headerHeight}
              tintColor={GladColors.primary}
            />
          }
        >

        {(warning || !hasToken) && (
          <AnimatedSection style={styles.warningCard}>
            <Ionicons name="key-outline" size={18} color={GladColors.warning} />
            <Text style={styles.warningText}>
              {warning ??
                `Add GITHUB_TOKEN to the root .env file to sync private repositories under github.com/${org}.`}
            </Text>
          </AnimatedSection>
        )}

        {loading && repos.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={GladColors.primary} />
          </View>
        ) : repos.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="logo-github" size={26} color={GladColors.fgMuted} />
            <Text style={styles.emptyTitle}>No repositories cached yet</Text>
            <Text style={styles.emptySub}>
              Tap Sync GitHub after adding GITHUB_TOKEN in .env to load all {org} repositories.
            </Text>
          </View>
        ) : (
          repos.map((repo, idx) => (
            <AnimatedSection key={repo.id} delay={idx * 45} style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={styles.repoTitleRow}>
                  <Ionicons name="git-branch-outline" size={16} color={GladColors.primary} />
                  <Text style={styles.repoName} numberOfLines={1}>
                    {repo.repo_name}
                  </Text>
                </View>
                <StatusPill label={`CI ${repo.ci_status}`} tone={ciTone(repo.ci_status)} />
              </View>

              <Text style={styles.compactStats} numberOfLines={1}>
                {repo.default_branch}
                {repo.language ? ` · ${repo.language}` : ''}
                {` · ${repo.open_prs_count} PRs · ${repo.open_issues_count} Issues`}
              </Text>

              <View style={styles.footerRow}>
                <View style={styles.linkProjectBadge}>
                  <Ionicons name="link-outline" size={13} color={GladColors.primary} />
                  <Text style={styles.linkProjectText} numberOfLines={1}>
                    {repo.linked_project_name ?? 'Unlinked'}
                  </Text>
                </View>
                <CardDetailsButton onPress={() => setSelectedRepo(repo)} />
              </View>
            </AnimatedSection>
          ))
        )}
        </Animated.ScrollView>
      </View>

      <BottomSheetModal
        visible={selectedRepo !== null}
        onClose={() => setSelectedRepo(null)}
        paddingBottom={Math.max(insets.bottom, 24) + 12}
      >
        {selectedRepo ? (
          <>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1, gap: 6, marginRight: 8 }}>
                <Text style={styles.sheetTitle} numberOfLines={2}>
                  {selectedRepo.repo_name}
                </Text>
                <StatusPill
                  label={`CI ${selectedRepo.ci_status}`}
                  tone={ciTone(selectedRepo.ci_status)}
                />
              </View>
              <Pressable onPress={() => setSelectedRepo(null)} style={styles.closeBtn}>
                <Ionicons name="close" size={20} color={GladColors.fg} />
              </Pressable>
            </View>

            <ScrollView
              bounces={false}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.sheetList}
            >
              {selectedRepo.description ? (
                <View style={styles.detailCardBox}>
                  <Text style={styles.repoDesc}>{selectedRepo.description}</Text>
                </View>
              ) : null}

              <View style={styles.detailCardBox}>
                <DetailRow label="Default Branch" value={selectedRepo.default_branch} />
                <DetailRow label="Language" value={selectedRepo.language || 'Mixed'} />
                <DetailRow label="Open PRs" value={String(selectedRepo.open_prs_count)} />
                <DetailRow label="Open Issues" value={String(selectedRepo.open_issues_count)} />
                <DetailRow
                  label="Linked Build"
                  value={selectedRepo.linked_project_name ?? 'Unlinked'}
                />
              </View>

              {selectedRepo.last_commit_message ? (
                <View style={styles.commitBox}>
                  <Text style={styles.commitSha}>
                    {selectedRepo.last_commit_sha || 'HEAD'}
                  </Text>
                  <Text style={styles.commitMsg}>{selectedRepo.last_commit_message}</Text>
                </View>
              ) : null}

              <View style={styles.repoSheetActions}>
                <ScalePressable
                  onPress={() => Linking.openURL(selectedRepo.html_url)}
                  style={styles.repoActionPrimary}
                >
                  <Ionicons name="logo-github" size={15} color="#FFFFFF" />
                  <Text style={styles.repoActionPrimaryText}>Open on GitHub</Text>
                </ScalePressable>
                {selectedRepo.ci_run_url ? (
                  <ScalePressable
                    onPress={() => Linking.openURL(selectedRepo.ci_run_url!)}
                    style={styles.repoActionSecondary}
                  >
                    <Text style={styles.repoActionSecondaryText}>CI Logs ↗</Text>
                  </ScalePressable>
                ) : null}
              </View>

              <Text style={styles.sectionMiniLabel}>Link to Studio Build</Text>
              <ScalePressable
                onPress={() => void handleLinkProject(selectedRepo, null)}
                style={[
                  styles.projectRow,
                  !selectedRepo.linked_project_id && styles.projectRowActive,
                ]}
              >
                <Text style={styles.projectRowTitle}>Unlinked</Text>
              </ScalePressable>
              {projects.map((p) => {
                const active = selectedRepo.linked_project_id === p.id;
                return (
                  <ScalePressable
                    key={p.id}
                    onPress={() => void handleLinkProject(selectedRepo, p.id)}
                    style={[styles.projectRow, active && styles.projectRowActive]}
                  >
                    <Text style={styles.projectRowTitle}>{p.name}</Text>
                    <Text style={styles.projectRowSub}>{p.client_org}</Text>
                  </ScalePressable>
                );
              })}
            </ScrollView>
          </>
        ) : null}
      </BottomSheetModal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: GladColors.bg },
  body: { flex: 1 },
  container: { paddingHorizontal: GladSpacing.lg, paddingBottom: 40, gap: 14 },
  restrictedWrap: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 8 },
  restrictedTitle: { fontFamily: GladFonts.bold, fontSize: 18, color: GladColors.fg },
  restrictedSub: { fontFamily: GladFonts.regular, fontSize: 13.5, color: GladColors.fgMuted, textAlign: 'center' },
  heroCard: {
    backgroundColor: GladColors.dark,
    borderRadius: GladRadii.xl,
    padding: 18,
    gap: 10,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  heroEyebrow: { fontFamily: GladFonts.bold, fontSize: 10.5, letterSpacing: 1, color: GladColors.cyanAccent },
  heroTitle: { fontFamily: GladFonts.bold, fontSize: 22, color: '#FFFFFF' },
  heroSub: { fontFamily: GladFonts.regular, fontSize: 13, lineHeight: 19, color: GladColors.inkOnDarkMuted },
  heroActions: { flexDirection: 'row', gap: 10, marginTop: 4 },
  syncBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: GladColors.primary,
    borderRadius: GladRadii.pill,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  syncBtnText: { fontFamily: GladFonts.bold, fontSize: 13, color: '#FFFFFF' },
  openOrgBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: GladRadii.pill,
    paddingHorizontal: 16,
    paddingVertical: 10,
  },
  openOrgText: { fontFamily: GladFonts.semibold, fontSize: 13, color: '#FFFFFF' },
  warningCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: GladColors.warningSoft,
    borderRadius: GladRadii.lg,
    padding: 14,
  },
  warningText: { fontFamily: GladFonts.medium, fontSize: 12.5, lineHeight: 18, color: GladColors.warning, flex: 1 },
  loadingWrap: { paddingVertical: 48, alignItems: 'center' },
  emptyCard: {
    alignItems: 'center',
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.xl,
    padding: 28,
    gap: 8,
    ...GladShadows.card,
  },
  emptyTitle: { fontFamily: GladFonts.bold, fontSize: 16, color: GladColors.fg },
  emptySub: { fontFamily: GladFonts.regular, fontSize: 13, lineHeight: 19, color: GladColors.fgMuted, textAlign: 'center' },
  card: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.xl,
    padding: 16,
    gap: 10,
    overflow: 'hidden',
    ...GladShadows.card,
  },
  repoTitleRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flex: 1, minWidth: 0 },
  repoName: { fontFamily: GladFonts.bold, fontSize: 16, color: GladColors.fg, flexShrink: 1 },
  repoDesc: { fontFamily: GladFonts.regular, fontSize: 13, lineHeight: 19, color: GladColors.fgMuted },
  statsRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  statChip: {
    backgroundColor: GladColors.surface2,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: GladRadii.pill,
  },
  statText: { fontFamily: GladFonts.semibold, fontSize: 11.5, color: GladColors.fg },
  commitBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: GladColors.bg,
    borderRadius: GladRadii.sm,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  commitSha: { fontFamily: GladFonts.bold, fontSize: 11.5, color: GladColors.primary },
  commitMsg: { fontFamily: GladFonts.regular, fontSize: 12.5, color: GladColors.fgMuted, flex: 1 },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: GladColors.line,
  },
  linkProjectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: GladColors.primarySoft,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: GladRadii.pill,
  },
  linkProjectText: {
    fontFamily: GladFonts.semibold,
    fontSize: 12,
    color: GladColors.primaryInk,
    flexShrink: 1,
  },
  ghLinkBtn: { paddingHorizontal: 10, paddingVertical: 6 },
  ghLinkText: { fontFamily: GladFonts.bold, fontSize: 12.5, color: GladColors.fg },
  modalBackdrop: { flex: 1, justifyContent: 'flex-end' },
  modalScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(6, 9, 20, 0.58)',
  },
  sheet: {
    backgroundColor: GladColors.bg,
    borderTopLeftRadius: 28,
    borderTopRightRadius: 28,
    paddingTop: 10,
    paddingHorizontal: 20,
    maxHeight: '72%',
    gap: 12,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: GladColors.lineSolid,
    alignSelf: 'center',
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
  sheetList: { gap: 8, paddingBottom: 10 },
  projectRow: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.lg,
    padding: 14,
    gap: 2,
  },
  projectRowActive: {
    borderWidth: 1.5,
    borderColor: GladColors.primary,
  },
  projectRowTitle: { fontFamily: GladFonts.bold, fontSize: 15, color: GladColors.fg },
  projectRowSub: { fontFamily: GladFonts.medium, fontSize: 12, color: GladColors.fgMuted },
  compactStats: {
    fontFamily: GladFonts.medium,
    fontSize: 12.5,
    color: GladColors.fgMuted,
  },
  linkProjectBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: GladColors.surface2,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: GladRadii.pill,
    flexShrink: 1,
    minWidth: 0,
    overflow: 'hidden',
  },
  detailCardBox: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.lg,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  repoSheetActions: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 2,
  },
  repoActionPrimary: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: GladColors.dark,
    borderRadius: GladRadii.pill,
    paddingVertical: 12,
  },
  repoActionPrimaryText: {
    fontFamily: GladFonts.bold,
    fontSize: 13.5,
    color: '#FFFFFF',
  },
  repoActionSecondary: {
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: GladRadii.pill,
    backgroundColor: GladColors.surface,
  },
  repoActionSecondaryText: {
    fontFamily: GladFonts.bold,
    fontSize: 13,
    color: GladColors.fg,
  },
  sectionMiniLabel: {
    fontFamily: GladFonts.semibold,
    fontSize: 12.5,
    color: GladColors.fgMuted,
    marginTop: 6,
  },
});
