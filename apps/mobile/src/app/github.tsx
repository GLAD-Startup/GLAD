import React, { useCallback, useState } from 'react';
import {
  ActivityIndicator,
  Image,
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
  BottomEdgeFade,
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
import {
  GithubRepoDetailsResponse,
  GithubRepoItem,
  gladApi,
  ProjectSummary,
} from '@/lib/api';

type RepoDetailTab = 'overview' | 'branches' | 'commits' | 'activity';

function formatTimestamp(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString(undefined, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function formatSizeKb(kb: number): string {
  if (kb <= 0) return '0 KB';
  if (kb < 1024) return `${kb} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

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
  const [detailTab, setDetailTab] = useState<RepoDetailTab>('overview');
  const [repoDetails, setRepoDetails] = useState<GithubRepoDetailsResponse | null>(null);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [loadingBranchCommits, setLoadingBranchCommits] = useState(false);
  const [loadingMoreCommits, setLoadingMoreCommits] = useState(false);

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
      setRepoDetails((curr) =>
        curr?.repo.id === repo.id ? { ...curr, repo: res.repo } : curr
      );
      toast.success(projectId ? 'Repository linked to build' : 'Repository unlinked');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not link project');
    }
  };

  const handleOpenDetails = async (repo: GithubRepoItem) => {
    if (!token) return;
    setSelectedRepo(repo);
    setDetailTab('overview');
    setRepoDetails(null);
    setLoadingDetails(true);
    try {
      const res = await gladApi.getGithubRepoDetails(repo.id, token, {
        branch: repo.default_branch,
        page: 1,
      });
      setRepoDetails(res);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to load repository details');
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleSelectBranch = async (branchName: string, jumpToCommits = false) => {
    if (!token || !selectedRepo) return;
    if (jumpToCommits) {
      setDetailTab('commits');
    }
    setLoadingBranchCommits(true);
    try {
      const res = await gladApi.getGithubRepoDetails(selectedRepo.id, token, {
        branch: branchName,
        page: 1,
      });
      setRepoDetails((prev) =>
        prev
          ? {
              ...prev,
              selectedBranch: res.selectedBranch,
              commits: res.commits,
              page: res.page,
              hasMoreCommits: res.hasMoreCommits,
              warning: res.warning ?? prev.warning,
            }
          : res
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : `Unable to load ${branchName} commits`);
    } finally {
      setLoadingBranchCommits(false);
    }
  };

  const handleLoadMoreCommits = async () => {
    if (!token || !selectedRepo || !repoDetails || !repoDetails.hasMoreCommits) return;
    setLoadingMoreCommits(true);
    try {
      const nextPage = repoDetails.page + 1;
      const res = await gladApi.getGithubRepoDetails(selectedRepo.id, token, {
        branch: repoDetails.selectedBranch,
        page: nextPage,
      });
      setRepoDetails((prev) =>
        prev
          ? {
              ...prev,
              page: res.page,
              hasMoreCommits: res.hasMoreCommits,
              commits: [...prev.commits, ...res.commits],
            }
          : prev
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not load older commits');
    } finally {
      setLoadingMoreCommits(false);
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
                <CardDetailsButton onPress={() => void handleOpenDetails(repo)} />
              </View>
            </AnimatedSection>
          ))
        )}
        </Animated.ScrollView>
        <BottomEdgeFade />
      </View>

      <BottomSheetModal
        visible={selectedRepo !== null}
        onClose={() => setSelectedRepo(null)}
        paddingBottom={Math.max(insets.bottom, 24) + 12}
        maxHeight="92%"
      >
        {selectedRepo ? (
          <>
            <View style={styles.sheetHeaderRow}>
              <View style={styles.sheetHeaderCopy}>
                <Text style={styles.sheetTitle} numberOfLines={2}>
                  {selectedRepo.repo_name}
                </Text>
                <View style={styles.badgeWrapRow}>
                  <StatusPill
                    label={`CI ${selectedRepo.ci_status}`}
                    tone={ciTone(selectedRepo.ci_status)}
                  />
                  <StatusPill
                    label={repoDetails?.metadata.visibility || selectedRepo.visibility || 'repo'}
                    tone={selectedRepo.visibility === 'public' ? 'primary' : 'dark'}
                  />
                  {repoDetails?.metadata.archived ? (
                    <StatusPill label="Archived" tone="warning" />
                  ) : null}
                </View>
              </View>
              <Pressable onPress={() => setSelectedRepo(null)} style={styles.closeBtn}>
                <Ionicons name="close" size={20} color={GladColors.fg} />
              </Pressable>
            </View>

            <View style={styles.sheetTabBar}>
              {(
                [
                  { id: 'overview', label: 'Overview' },
                  {
                    id: 'branches',
                    label: repoDetails
                      ? `Branches (${repoDetails.branches.length})`
                      : 'Branches',
                  },
                  {
                    id: 'commits',
                    label: repoDetails
                      ? `History (${repoDetails.commits.length}${repoDetails.hasMoreCommits ? '+' : ''})`
                      : 'History',
                  },
                  {
                    id: 'activity',
                    label: 'PRs & CI',
                  },
                ] as { id: RepoDetailTab; label: string }[]
              ).map((tab) => {
                const active = detailTab === tab.id;
                return (
                  <Pressable
                    key={tab.id}
                    onPress={() => setDetailTab(tab.id)}
                    style={[styles.sheetTabChip, active && styles.sheetTabChipActive]}
                  >
                    <Text
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.78}
                      style={[
                        styles.sheetTabText,
                        active && styles.sheetTabTextActive,
                      ]}
                    >
                      {tab.label}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <ScrollView
              bounces={false}
              style={styles.sheetScrollFlex}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.sheetList}
            >
              {loadingDetails && !repoDetails ? (
                <View style={styles.detailLoadingWrap}>
                  <ActivityIndicator size="small" color={GladColors.primary} />
                  <Text style={styles.emptySub}>
                    Fetching live branches, commits, contributors &amp; CI history...
                  </Text>
                </View>
              ) : null}

              {repoDetails?.warning ? (
                <View style={styles.warningCard}>
                  <Ionicons name="alert-circle-outline" size={16} color={GladColors.warning} />
                  <Text style={styles.warningText}>{repoDetails.warning}</Text>
                </View>
              ) : null}

              {detailTab === 'overview' ? (
                <>
                  {selectedRepo.description ? (
                    <View style={styles.detailCardBox}>
                      <Text style={styles.repoDesc}>{selectedRepo.description}</Text>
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

                  {repoDetails ? (
                    <>
                      <View style={styles.miniMetricGrid}>
                        {[
                          { label: 'Branches', value: String(repoDetails.branches.length) },
                          { label: 'Commits Loaded', value: `${repoDetails.commits.length}${repoDetails.hasMoreCommits ? '+' : ''}` },
                          { label: 'Stars / Forks', value: `${repoDetails.metadata.stars} / ${repoDetails.metadata.forks}` },
                          { label: 'Repo Size', value: formatSizeKb(repoDetails.metadata.sizeKb) },
                        ].map((m) => (
                          <View key={m.label} style={styles.miniMetricBox}>
                            <Text style={styles.miniMetricValue}>{m.value}</Text>
                            <Text style={styles.miniMetricLabel}>{m.label}</Text>
                          </View>
                        ))}
                      </View>

                      {repoDetails.languages.length > 0 ? (
                        <View style={styles.detailCardBox}>
                          <Text style={styles.subBlockLabel}>Languages</Text>
                          <View style={styles.chipWrap}>
                            {repoDetails.languages.map((lang) => (
                              <View key={lang.name} style={styles.statChip}>
                                <Text style={styles.statText}>
                                  {lang.name} · {lang.percent}%
                                </Text>
                              </View>
                            ))}
                          </View>
                        </View>
                      ) : null}

                      {repoDetails.contributors.length > 0 ? (
                        <View style={styles.detailCardBox}>
                          <Text style={styles.subBlockLabel}>Contributors</Text>
                          <View style={styles.contributorList}>
                            {repoDetails.contributors.map((c) => (
                              <ScalePressable
                                key={c.login}
                                onPress={() => c.htmlUrl && Linking.openURL(c.htmlUrl)}
                                style={styles.contributorRow}
                              >
                                {c.avatarUrl ? (
                                  <Image
                                    source={{ uri: c.avatarUrl }}
                                    style={styles.contribAvatar}
                                  />
                                ) : (
                                  <View style={styles.contribAvatarFallback}>
                                    <Text style={styles.contribAvatarText}>
                                      {c.login.slice(0, 2).toUpperCase()}
                                    </Text>
                                  </View>
                                )}
                                <Text style={styles.contribLogin} numberOfLines={1}>
                                  @{c.login}
                                </Text>
                                <Text style={styles.contribCount}>
                                  {c.contributions} commits
                                </Text>
                              </ScalePressable>
                            ))}
                          </View>
                        </View>
                      ) : null}

                      <View style={styles.detailCardBox}>
                        <DetailRow
                          label="Default Branch"
                          value={repoDetails.metadata.defaultBranch}
                        />
                        <DetailRow
                          label="Created"
                          value={formatTimestamp(repoDetails.metadata.createdAt)}
                        />
                        <DetailRow
                          label="Updated"
                          value={formatTimestamp(repoDetails.metadata.updatedAt)}
                        />
                        <DetailRow
                          label="Last Push"
                          value={formatTimestamp(repoDetails.metadata.pushedAt)}
                        />
                        <DetailRow
                          label="Open PRs / Issues"
                          value={`${selectedRepo.open_prs_count} PRs · ${repoDetails.metadata.openIssuesCount} Issues`}
                        />
                        <DetailRow
                          label="License"
                          value={repoDetails.metadata.license ?? 'None specified'}
                        />
                        <DetailRow
                          label="Linked Build"
                          value={selectedRepo.linked_project_name ?? 'Unlinked'}
                        />
                        {repoDetails.metadata.homepage ? (
                          <DetailRow label="Homepage" value={repoDetails.metadata.homepage} />
                        ) : null}
                      </View>

                      {repoDetails.tags.length > 0 ? (
                        <View style={styles.detailCardBox}>
                          <Text style={styles.subBlockLabel}>Tags / Releases</Text>
                          <View style={styles.chipWrap}>
                            {repoDetails.tags.map((tag) => (
                              <View key={tag.name} style={styles.statChip}>
                                <Text style={styles.statText}>
                                  {tag.name} ({tag.commitSha})
                                </Text>
                              </View>
                            ))}
                          </View>
                        </View>
                      ) : null}
                    </>
                  ) : null}

                      <View style={styles.detailCardBox}>
                        <Text style={styles.subBlockLabel}>Link to Studio Build</Text>
                        <View style={styles.linkBuildList}>
                          <ScalePressable
                            onPress={() => void handleLinkProject(selectedRepo, null)}
                            style={[
                              styles.buildOptionRow,
                              !selectedRepo.linked_project_id && styles.buildOptionRowActive,
                            ]}
                          >
                            <View style={{ flex: 1, minWidth: 0 }}>
                              <Text style={styles.projectRowTitle}>Unlinked</Text>
                            </View>
                            {!selectedRepo.linked_project_id ? (
                              <Ionicons
                                name="checkmark-circle"
                                size={18}
                                color={GladColors.primary}
                              />
                            ) : null}
                          </ScalePressable>
                          {projects.map((p) => {
                            const active = selectedRepo.linked_project_id === p.id;
                            return (
                              <ScalePressable
                                key={p.id}
                                onPress={() => void handleLinkProject(selectedRepo, p.id)}
                                style={[
                                  styles.buildOptionRow,
                                  active && styles.buildOptionRowActive,
                                ]}
                              >
                                <View style={{ flex: 1, minWidth: 0 }}>
                                  <Text style={styles.projectRowTitle} numberOfLines={1}>
                                    {p.name}
                                  </Text>
                                  <Text style={styles.projectRowSub} numberOfLines={1}>
                                    {p.client_org}
                                  </Text>
                                </View>
                                {active ? (
                                  <Ionicons
                                    name="checkmark-circle"
                                    size={18}
                                    color={GladColors.primary}
                                  />
                                ) : null}
                              </ScalePressable>
                            );
                          })}
                        </View>
                      </View>
                </>
              ) : null}

              {detailTab === 'branches' && repoDetails ? (
                repoDetails.branches.length === 0 ? (
                  <View style={styles.detailCardBox}>
                    <Text style={styles.emptySub}>No branches found in this repository.</Text>
                  </View>
                ) : (
                  repoDetails.branches.map((branch) => {
                    const isDefault = branch.name === repoDetails.metadata.defaultBranch;
                    const isCurrent = branch.name === repoDetails.selectedBranch;
                    return (
                      <ScalePressable
                        key={branch.name}
                        onPress={() => void handleSelectBranch(branch.name, true)}
                        style={[styles.branchCard, isCurrent && styles.branchCardActive]}
                      >
                        <View style={styles.rowBetween}>
                          <View style={styles.branchNameRow}>
                            <Ionicons
                              name="git-branch-outline"
                              size={15}
                              color={GladColors.primary}
                            />
                            <Text style={styles.branchNameText} numberOfLines={1}>
                              {branch.name}
                            </Text>
                          </View>
                          <View style={styles.branchBadgesWrap}>
                            {isDefault ? <StatusPill label="Default" tone="primary" /> : null}
                            {branch.protected ? (
                              <StatusPill label="Protected" tone="warning" />
                            ) : null}
                          </View>
                        </View>
                        <View style={styles.branchCardFooter}>
                          <Text style={styles.branchShaText} numberOfLines={1}>
                            HEAD {branch.commitSha || '—'}
                          </Text>
                          <View style={styles.branchViewLink}>
                            <Text style={styles.branchViewLinkText}>History</Text>
                            <Ionicons
                              name="chevron-forward"
                              size={13}
                              color={GladColors.primary}
                            />
                          </View>
                        </View>
                      </ScalePressable>
                    );
                  })
                )
              ) : null}

              {detailTab === 'commits' && repoDetails ? (
                <>
                  {repoDetails.branches.length > 0 ? (
                    <View style={styles.branchSelectorWrap}>
                      <Text style={styles.branchSelectorHint}>
                        Branch: {repoDetails.selectedBranch} · {repoDetails.commits.length}
                        {repoDetails.hasMoreCommits ? '+' : ''} commits
                      </Text>
                      <ScrollView
                        horizontal
                        bounces={false}
                        style={styles.horizontalScrollFix}
                        showsHorizontalScrollIndicator={false}
                        contentContainerStyle={styles.branchFilterRow}
                      >
                        {repoDetails.branches.map((b) => {
                          const active = b.name === repoDetails.selectedBranch;
                          return (
                            <Pressable
                              key={b.name}
                              onPress={() => void handleSelectBranch(b.name, false)}
                              style={[
                                styles.branchFilterChip,
                                active && styles.branchFilterChipActive,
                              ]}
                            >
                              <Text
                                style={[
                                  styles.branchFilterText,
                                  active && styles.branchFilterTextActive,
                                ]}
                              >
                                {b.name}
                              </Text>
                            </Pressable>
                          );
                        })}
                      </ScrollView>
                    </View>
                  ) : null}

                  {loadingBranchCommits ? (
                    <View style={styles.detailLoadingWrap}>
                      <ActivityIndicator size="small" color={GladColors.primary} />
                      <Text style={styles.emptySub}>
                        Loading commits on {repoDetails.selectedBranch}...
                      </Text>
                    </View>
                  ) : repoDetails.commits.length === 0 ? (
                    <View style={styles.detailCardBox}>
                      <Text style={styles.emptySub}>
                        No commits recorded on {repoDetails.selectedBranch}.
                      </Text>
                    </View>
                  ) : (
                    <>
                      {repoDetails.commits.map((commit) => (
                        <ScalePressable
                          key={commit.sha}
                          onPress={() => commit.htmlUrl && Linking.openURL(commit.htmlUrl)}
                          style={styles.commitTimelineCard}
                        >
                          <View style={styles.rowBetween}>
                            <View style={styles.shaPill}>
                              <Text style={styles.commitSha}>{commit.shortSha}</Text>
                            </View>
                            <Text style={styles.commitDateText}>
                              {formatTimestamp(commit.authoredAt)}
                            </Text>
                          </View>

                          <Text style={styles.commitHeadline}>{commit.title}</Text>
                          {commit.body ? (
                            <Text style={styles.commitBodyText}>{commit.body}</Text>
                          ) : null}

                          <View style={styles.commitAuthorRow}>
                            {commit.authorAvatarUrl ? (
                              <Image
                                source={{ uri: commit.authorAvatarUrl }}
                                style={styles.commitAvatar}
                              />
                            ) : (
                              <View style={styles.commitAvatarFallback}>
                                <Text style={styles.commitAvatarInitials}>
                                  {commit.authorName.slice(0, 2).toUpperCase()}
                                </Text>
                              </View>
                            )}
                            <Text style={styles.commitAuthorText} numberOfLines={1}>
                              {commit.authorName}
                              {commit.authorLogin ? ` (@${commit.authorLogin})` : ''}
                            </Text>
                            <Ionicons name="open-outline" size={13} color={GladColors.fgDim} />
                          </View>
                        </ScalePressable>
                      ))}

                      {repoDetails.hasMoreCommits ? (
                        <ScalePressable
                          onPress={() => void handleLoadMoreCommits()}
                          disabled={loadingMoreCommits}
                          style={styles.loadMoreBtn}
                        >
                          {loadingMoreCommits ? (
                            <ActivityIndicator size="small" color={GladColors.primary} />
                          ) : (
                            <Text style={styles.loadMoreText}>Load Older Commits</Text>
                          )}
                        </ScalePressable>
                      ) : null}
                    </>
                  )}
                </>
              ) : null}

              {detailTab === 'activity' && repoDetails ? (
                <>
                  <Text style={styles.sectionMiniLabel}>
                    Pull Requests ({repoDetails.pulls.length})
                  </Text>
                  {repoDetails.pulls.length === 0 ? (
                    <View style={styles.detailCardBox}>
                      <Text style={styles.emptySub}>No pull requests on this repository yet.</Text>
                    </View>
                  ) : (
                    repoDetails.pulls.map((pr) => (
                      <ScalePressable
                        key={pr.number}
                        onPress={() => Linking.openURL(pr.htmlUrl)}
                        style={styles.commitTimelineCard}
                      >
                        <View style={styles.rowBetween}>
                          <Text style={styles.commitSha}>#{pr.number}</Text>
                          <StatusPill
                            label={pr.state}
                            tone={
                              pr.state === 'merged'
                                ? 'violet'
                                : pr.state === 'open'
                                ? 'success'
                                : 'neutral'
                            }
                          />
                        </View>
                        <Text style={styles.commitHeadline}>{pr.title}</Text>
                        <Text style={styles.projectRowSub}>
                          {pr.headBranch} → {pr.baseBranch} · @{pr.authorLogin}
                        </Text>
                        <Text style={styles.commitDateText}>
                          Updated {formatTimestamp(pr.updatedAt)}
                        </Text>
                      </ScalePressable>
                    ))
                  )}

                  <Text style={styles.sectionMiniLabel}>
                    CI Workflow Runs ({repoDetails.workflowRuns.length})
                  </Text>
                  {repoDetails.workflowRuns.length === 0 ? (
                    <View style={styles.detailCardBox}>
                      <Text style={styles.emptySub}>No GitHub Actions runs recorded yet.</Text>
                    </View>
                  ) : (
                    repoDetails.workflowRuns.map((run) => (
                      <ScalePressable
                        key={run.id}
                        onPress={() => Linking.openURL(run.htmlUrl)}
                        style={styles.commitTimelineCard}
                      >
                        <View style={styles.rowBetween}>
                          <Text style={styles.runNameText} numberOfLines={1}>
                            {run.name}
                          </Text>
                          <StatusPill label={run.status} tone={ciTone(run.status)} />
                        </View>
                        <Text style={styles.projectRowSub} numberOfLines={1}>
                          Branch: {run.headBranch || '—'}
                          {run.actorLogin ? ` · @${run.actorLogin}` : ''}
                        </Text>
                        <Text style={styles.commitDateText}>
                          {formatTimestamp(run.createdAt)}
                        </Text>
                      </ScalePressable>
                    ))
                  )}
                </>
              ) : null}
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
    paddingVertical: 10,
    overflow: 'hidden',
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
  sheetHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 10,
    flexShrink: 0,
  },
  sheetHeaderCopy: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  sheetScrollFlex: {
    flexShrink: 1,
  },
  badgeWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  sheetTabBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.pill,
    padding: 4,
    gap: 4,
    flexShrink: 0,
  },
  sheetTabChip: {
    flex: 1,
    paddingHorizontal: 8,
    paddingVertical: 9,
    borderRadius: GladRadii.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTabChipActive: {
    backgroundColor: GladColors.dark,
  },
  sheetTabText: {
    fontFamily: GladFonts.semibold,
    fontSize: 11.5,
    color: GladColors.fgMuted,
    textAlign: 'center',
  },
  sheetTabTextActive: {
    color: '#FFFFFF',
  },
  detailLoadingWrap: {
    paddingVertical: 28,
    alignItems: 'center',
    gap: 10,
  },
  miniMetricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
  },
  miniMetricBox: {
    width: '48.5%',
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.lg,
    padding: 12,
    gap: 2,
    overflow: 'hidden',
  },
  miniMetricValue: {
    fontFamily: GladFonts.bold,
    fontSize: 16,
    color: GladColors.fg,
  },
  miniMetricLabel: {
    fontFamily: GladFonts.medium,
    fontSize: 11.5,
    color: GladColors.fgMuted,
  },
  subBlockLabel: {
    fontFamily: GladFonts.bold,
    fontSize: 12.5,
    color: GladColors.fg,
    marginBottom: 8,
  },
  linkBuildList: {
    gap: 6,
  },
  buildOptionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    backgroundColor: GladColors.bg,
    borderRadius: GladRadii.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  buildOptionRowActive: {
    borderWidth: 1.5,
    borderColor: GladColors.primary,
    backgroundColor: GladColors.primarySoft,
  },
  branchCard: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.lg,
    padding: 14,
    gap: 8,
    overflow: 'hidden',
  },
  branchCardActive: {
    borderWidth: 1.5,
    borderColor: GladColors.primary,
  },
  branchBadgesWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
  },
  branchCardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 6,
    borderTopWidth: 1,
    borderTopColor: GladColors.line,
  },
  branchShaText: {
    fontFamily: GladFonts.medium,
    fontSize: 12,
    color: GladColors.fgMuted,
    flex: 1,
    minWidth: 0,
  },
  branchViewLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    flexShrink: 0,
  },
  branchViewLinkText: {
    fontFamily: GladFonts.bold,
    fontSize: 12,
    color: GladColors.primary,
  },
  branchSelectorWrap: {
    gap: 6,
    flexShrink: 0,
  },
  branchSelectorHint: {
    fontFamily: GladFonts.semibold,
    fontSize: 12,
    color: GladColors.fgMuted,
  },
  horizontalScrollFix: {
    flexGrow: 0,
    flexShrink: 0,
  },
  runNameText: {
    fontFamily: GladFonts.bold,
    fontSize: 14,
    color: GladColors.fg,
    flex: 1,
    minWidth: 0,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  contributorList: {
    gap: 8,
  },
  contributorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 4,
  },
  contribAvatar: {
    width: 28,
    height: 28,
    borderRadius: 14,
  },
  contribAvatarFallback: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: GladColors.dark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  contribAvatarText: {
    fontFamily: GladFonts.bold,
    fontSize: 10,
    color: '#FFFFFF',
  },
  contribLogin: {
    fontFamily: GladFonts.semibold,
    fontSize: 13,
    color: GladColors.fg,
    flex: 1,
    minWidth: 0,
  },
  contribCount: {
    fontFamily: GladFonts.medium,
    fontSize: 12,
    color: GladColors.primary,
  },
  branchNameRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  branchNameText: {
    fontFamily: GladFonts.bold,
    fontSize: 14.5,
    color: GladColors.fg,
    flexShrink: 1,
  },
  branchFilterRow: {
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 2,
  },
  branchFilterChip: {
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderRadius: GladRadii.pill,
    backgroundColor: GladColors.surface,
  },
  branchFilterChipActive: {
    backgroundColor: GladColors.primary,
  },
  branchFilterText: {
    fontFamily: GladFonts.semibold,
    fontSize: 12,
    color: GladColors.fgMuted,
  },
  branchFilterTextActive: {
    color: '#FFFFFF',
  },
  commitTimelineCard: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.lg,
    padding: 14,
    gap: 6,
    overflow: 'hidden',
  },
  shaPill: {
    backgroundColor: GladColors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: GladRadii.pill,
  },
  commitDateText: {
    fontFamily: GladFonts.medium,
    fontSize: 11.5,
    color: GladColors.fgMuted,
  },
  commitHeadline: {
    fontFamily: GladFonts.bold,
    fontSize: 14,
    lineHeight: 19,
    color: GladColors.fg,
    flexShrink: 1,
  },
  commitBodyText: {
    fontFamily: GladFonts.regular,
    fontSize: 12.5,
    lineHeight: 18,
    color: GladColors.fgMuted,
  },
  commitAuthorRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 2,
  },
  commitAvatar: {
    width: 20,
    height: 20,
    borderRadius: 10,
  },
  commitAvatarFallback: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: GladColors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  commitAvatarInitials: {
    fontFamily: GladFonts.bold,
    fontSize: 9,
    color: GladColors.fg,
  },
  commitAuthorText: {
    fontFamily: GladFonts.medium,
    fontSize: 12,
    color: GladColors.fgMuted,
    flex: 1,
    minWidth: 0,
  },
  loadMoreBtn: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.pill,
    paddingVertical: 12,
    marginTop: 4,
  },
  loadMoreText: {
    fontFamily: GladFonts.bold,
    fontSize: 13,
    color: GladColors.primary,
  },
});
