import React, { useCallback, useState } from 'react';
import {
  Keyboard,
  Linking,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AnimatedProgressBar,
  AnimatedSection,
  BottomEdgeFade,
  BrandHeader,
  KeyboardAwareScrollView,
  KeyboardField,
  ScalePressable,
  StatusPill,
  useCollapsingHeader,
} from '@/components/GladUi';
import { TappingHandLoader } from '@/components/TappingHandLoader';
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
  FeedbackItem,
  GithubRepoItem,
  gladApi,
  MilestoneItem,
  PartnerUpdate,
  ProjectSummary,
  TaskItem,
  VaultItem,
} from '@/lib/api';

export default function ProjectDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { user, token } = useAuth();
  const toast = useToast();
  const router = useRouter();
  const { scrollY, headerHeight, setHeaderHeight } = useCollapsingHeader();

  const [project, setProject] = useState<ProjectSummary | null>(null);
  const [milestones, setMilestones] = useState<MilestoneItem[]>([]);
  const [feedback, setFeedback] = useState<FeedbackItem[]>([]);
  const [vault, setVault] = useState<VaultItem[]>([]);
  const [updates, setUpdates] = useState<PartnerUpdate[]>([]);
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [dailyUpdates, setDailyUpdates] = useState<DailyUpdateItem[]>([]);
  const [linkedRepo, setLinkedRepo] = useState<GithubRepoItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [fbKind, setFbKind] = useState<'bug' | 'change' | 'question'>('change');
  const [fbScreenRef, setFbScreenRef] = useState('');
  const [fbTitle, setFbTitle] = useState('');
  const [fbNotes, setFbNotes] = useState('');
  const [submittingFb, setSubmittingFb] = useState(false);

  const [updateText, setUpdateText] = useState('');
  const [submittingUpdate, setSubmittingUpdate] = useState(false);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!token || !id) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await gladApi.getProjectDetail(id, token);
        setProject(res.project);
        setMilestones(res.milestones);
        setFeedback(res.feedback);
        setVault(res.vault);
        setUpdates(res.updates);
        setTasks(res.tasks ?? []);
        setDailyUpdates(res.dailyUpdates ?? []);
        setLinkedRepo(res.linkedRepo ?? null);
        if (isRefresh) {
          toast.success('Project synced');
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Unable to load project');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [id, token, toast]
  );

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load])
  );

  const handleMilestoneTransition = async (
    m: MilestoneItem,
    nextStatus: 'pending' | 'in_review' | 'approved'
  ) => {
    if (!token) return;
    try {
      const res = await gladApi.updateMilestoneStatus(m.id, nextStatus, token);
      setMilestones((prev) => prev.map((item) => (item.id === m.id ? res.milestone : item)));
      toast.success(`Gate marked ${nextStatus.replace('_', ' ')}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update milestone');
    }
  };

  const handleCreateFeedback = async () => {
    if (!token || !id) return;
    if (fbTitle.trim().length < 3 || fbScreenRef.trim().length < 1) {
      toast.error('Missing details', 'Enter both a screen reference and a title.');
      return;
    }
    setSubmittingFb(true);
    try {
      const res = await gladApi.createFeedback(
        id,
        {
          kind: fbKind,
          screenRef: fbScreenRef.trim(),
          title: fbTitle.trim(),
          notes: fbNotes.trim() || 'Logged via GLAD mobile delivery room.',
        },
        token
      );
      setFeedback((prev) => [res.feedback, ...prev]);
      setFbScreenRef('');
      setFbTitle('');
      setFbNotes('');
      toast.success('Feedback logged');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not log feedback');
    } finally {
      setSubmittingFb(false);
    }
  };

  const handleCycleFeedback = async (item: FeedbackItem) => {
    if (!token || user?.role !== 'founder') return;
    const nextMap: Record<FeedbackItem['status'], FeedbackItem['status']> = {
      open: 'in_progress',
      in_progress: 'resolved',
      resolved: 'open',
    };
    const nextStatus = nextMap[item.status];
    try {
      const res = await gladApi.updateFeedbackStatus(item.id, nextStatus, token);
      setFeedback((prev) => prev.map((f) => (f.id === item.id ? res.feedback : f)));
      toast.success(`Feedback marked ${nextStatus.replace('_', ' ')}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update feedback');
    }
  };

  const handleToggleVault = async (item: VaultItem) => {
    if (!token || user?.role !== 'founder') return;
    try {
      const res = await gladApi.toggleVaultItem(item.id, token);
      setVault((prev) => prev.map((v) => (v.id === item.id ? res.vaultItem : v)));
      toast.success(
        res.vaultItem.completed ? 'Handover item completed' : 'Handover item reopened'
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update handover item');
    }
  };

  const handlePostUpdate = async () => {
    if (!token || !id) return;
    if (updateText.trim().length < 4) {
      toast.error('Update too short', 'Write at least 4 characters for the update.');
      return;
    }
    setSubmittingUpdate(true);
    try {
      const res = await gladApi.postUpdate(id, updateText.trim(), token);
      setUpdates((prev) => [res.update, ...prev]);
      setUpdateText('');
      toast.success('Studio update posted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not post update');
    } finally {
      setSubmittingUpdate(false);
    }
  };

  const isOwnBuild = Boolean(
    project &&
      user?.role === 'founder' &&
      (!project.lead_partner_name.trim() ||
        project.lead_partner_name.trim().toLowerCase() ===
          (user?.name ?? '').trim().toLowerCase())
  );

  const completedVaultCount = vault.filter((v) => v.completed).length;
  const approvedGates = milestones.filter((m) => m.status === 'approved').length;
  const gateProgress = milestones.length > 0 ? approvedGates / milestones.length : 0;

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <View style={styles.body}>
        <BrandHeader
          fixed
          onBack={() => router.back()}
          scrollY={scrollY}
          onHeightChange={setHeaderHeight}
          onSync={() => void load(true)}
          isSyncing={refreshing}
          eyebrow={project ? `${project.client_org} · ${project.tier}` : 'Delivery Room'}
          title={project ? project.name : 'Delivery Room'}
          subtitle={project ? `${project.current_week} · Lead: ${project.lead_partner_name}` : 'Loading project workspace...'}
        />
        <KeyboardAwareScrollView
          scrollY={scrollY}
          style={styles.screen}
          basePaddingBottom={112}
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
        {loading && !project ? (
          <View style={styles.loadingWrap}>
            <TappingHandLoader />
          </View>
        ) : project ? (
          <>
            <AnimatedSection style={styles.heroCard}>
              <View style={styles.rowBetween}>
                <StatusPill label={project.tier} tone="primary" />
                <StatusPill label={project.current_week} tone="dark" />
              </View>
              <Text style={styles.projectTitle}>{project.name}</Text>
              <Text style={styles.metaText}>
                {project.client_org} · Partner: {project.lead_partner_name}
              </Text>
              <Text style={styles.bodyText}>{project.summary}</Text>

              <View style={styles.progressWrap}>
                <View style={styles.rowBetween}>
                  <Text style={styles.progressLabel}>Gate Progress</Text>
                  <Text style={styles.progressPct}>
                    {approvedGates}/{milestones.length || 4}
                  </Text>
                </View>
                <AnimatedProgressBar progress={gateProgress} />
              </View>

              <View style={styles.linksRow}>
                {project.staging_url ? (
                  <ScalePressable
                    onPress={() => Linking.openURL(project.staging_url!)}
                    style={styles.linkPillDark}
                  >
                    <Text style={styles.linkPillDarkText}>Live Staging</Text>
                    <Ionicons name="open-outline" size={13} color="#FFFFFF" />
                  </ScalePressable>
                ) : null}
                {project.prototype_url ? (
                  <ScalePressable
                    onPress={() => Linking.openURL(project.prototype_url!)}
                    style={styles.linkPill}
                  >
                    <Text style={styles.linkPillText}>Prototype</Text>
                  </ScalePressable>
                ) : null}
                {project.repo_url ? (
                  <ScalePressable
                    onPress={() => Linking.openURL(project.repo_url!)}
                    style={styles.linkPill}
                  >
                    <Text style={styles.linkPillText}>GitHub</Text>
                  </ScalePressable>
                ) : null}
              </View>

              {!isOwnBuild ? (
                <View style={styles.readOnlyBanner}>
                  <Ionicons name="lock-closed-outline" size={14} color={GladColors.fgMuted} />
                  <Text style={styles.readOnlyBannerText}>
                    Led by {project.lead_partner_name} · Read-only view
                  </Text>
                </View>
              ) : null}
            </AnimatedSection>

            {/* Linked GitHub Repo Status (Founder) */}
            {user?.role === 'founder' && linkedRepo ? (
              <AnimatedSection delay={45} style={styles.section}>
                <View style={styles.rowBetween}>
                  <Text style={styles.sectionTitle}>Linked GitHub Repository</Text>
                  <ScalePressable onPress={() => router.push('/github')}>
                    <Text style={styles.linkActionText}>All repos</Text>
                  </ScalePressable>
                </View>
                <View style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{linkedRepo.full_name}</Text>
                    <StatusPill
                      label={`CI ${linkedRepo.ci_status}`}
                      tone={
                        linkedRepo.ci_status === 'passing'
                          ? 'success'
                          : linkedRepo.ci_status === 'failing'
                          ? 'danger'
                          : 'neutral'
                      }
                    />
                  </View>
                  <Text style={styles.metaText}>
                    {linkedRepo.default_branch} · {linkedRepo.open_prs_count} PRs ·{' '}
                    {linkedRepo.open_issues_count} Issues
                  </Text>
                  {linkedRepo.last_commit_message ? (
                    <Text style={styles.bodyText} numberOfLines={2}>
                      {linkedRepo.last_commit_sha}: {linkedRepo.last_commit_message}
                    </Text>
                  ) : null}
                </View>
              </AnimatedSection>
            ) : null}

            {/* Project Tasks */}
            <AnimatedSection delay={50} style={styles.section}>
              <View style={styles.rowBetween}>
                <Text style={styles.sectionTitle}>Project Tasks ({tasks.length})</Text>
                <ScalePressable onPress={() => router.push('/tasks')}>
                  <Text style={styles.linkActionText}>Manage tasks</Text>
                </ScalePressable>
              </View>
              {tasks.length === 0 ? (
                <View style={styles.card}>
                  <Text style={styles.metaText}>No tasks linked to this project yet.</Text>
                </View>
              ) : (
                tasks.slice(0, 4).map((t) => (
                  <View key={t.id} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <StatusPill label={t.priority} tone={t.priority === 'urgent' ? 'danger' : 'primary'} />
                      <StatusPill
                        label={t.status.replace('_', ' ')}
                        tone={t.status === 'done' ? 'success' : 'neutral'}
                      />
                    </View>
                    <Text style={styles.cardTitle}>{t.title}</Text>
                    <Text style={styles.metaText}>Assignee: {t.assignee_name}</Text>
                  </View>
                ))
              )}
            </AnimatedSection>

            {/* Daily Standup Updates for Project */}
            {dailyUpdates.length > 0 ? (
              <AnimatedSection delay={55} style={styles.section}>
                <View style={styles.rowBetween}>
                  <Text style={styles.sectionTitle}>Daily Updates</Text>
                  <ScalePressable onPress={() => router.push('/daily-updates')}>
                    <Text style={styles.linkActionText}>All standups</Text>
                  </ScalePressable>
                </View>
                {dailyUpdates.slice(0, 3).map((d) => (
                  <View key={d.id} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.cardTitle}>{d.author_name}</Text>
                      <StatusPill
                        label={d.mood.replace('_', ' ')}
                        tone={d.mood === 'shipping' ? 'success' : 'primary'}
                      />
                    </View>
                    <Text style={styles.bodyText}>{d.today_plan}</Text>
                  </View>
                ))}
              </AnimatedSection>
            ) : null}

            {/* Milestone Gates */}
            <AnimatedSection delay={60} style={styles.section}>
              <Text style={styles.sectionTitle}>Milestone Gates</Text>
              {milestones.map((m, idx) => {
                const tone =
                  m.status === 'approved'
                    ? 'success'
                    : m.status === 'in_review'
                    ? 'warning'
                    : 'neutral';
                return (
                  <View key={m.id} style={styles.card}>
                    <View style={styles.rowBetween}>
                      <View style={styles.gateHeaderLeft}>
                        <View
                          style={[
                            styles.gateIndex,
                            m.status === 'approved' && styles.gateIndexApproved,
                          ]}
                        >
                          <Text
                            style={[
                              styles.gateIndexText,
                              m.status === 'approved' && styles.gateIndexTextApproved,
                            ]}
                          >
                            0{idx + 1}
                          </Text>
                        </View>
                        <Text style={styles.eyebrow}>{m.phase_label}</Text>
                      </View>
                      <StatusPill label={m.status.replace('_', ' ')} tone={tone} />
                    </View>
                    <Text style={styles.cardTitle}>{m.title}</Text>
                    <Text style={styles.bodyText}>{m.description}</Text>
                    {m.approved_by_name ? (
                      <Text style={styles.approvedMeta}>
                        Signed off by {m.approved_by_name}
                      </Text>
                    ) : null}

                    <View style={styles.actionsWrap}>
                      {m.deliverable_url ? (
                        <ScalePressable
                          onPress={() => Linking.openURL(m.deliverable_url!)}
                          style={styles.smallOutlineBtn}
                        >
                          <Text style={styles.smallOutlineBtnText}>Deliverable ↗</Text>
                        </ScalePressable>
                      ) : null}

                      {isOwnBuild && m.status === 'in_review' ? (
                        <ScalePressable
                          onPress={() => handleMilestoneTransition(m, 'approved')}
                          style={styles.smallPrimaryBtn}
                        >
                          <Text style={styles.smallPrimaryBtnText}>Approve Gate</Text>
                        </ScalePressable>
                      ) : null}

                      {isOwnBuild && m.status === 'pending' ? (
                        <ScalePressable
                          onPress={() => handleMilestoneTransition(m, 'in_review')}
                          style={styles.smallPrimaryBtn}
                        >
                          <Text style={styles.smallPrimaryBtnText}>Send for Sign-off</Text>
                        </ScalePressable>
                      ) : null}
                    </View>
                  </View>
                );
              })}
            </AnimatedSection>

            {/* Staging Feedback */}
            <AnimatedSection delay={120} style={styles.section}>
              <Text style={styles.sectionTitle}>Staging Feedback ({feedback.length})</Text>
              {isOwnBuild ? (
              <View style={styles.card}>
                <Text style={styles.subLabel}>Log review item against current build</Text>
                <View style={styles.kindRow}>
                  {(['change', 'bug', 'question'] as const).map((k) => (
                    <Pressable
                      key={k}
                      onPress={() => setFbKind(k)}
                      style={[styles.kindChip, fbKind === k && styles.kindChipActive]}
                    >
                      <Text style={[styles.kindChipText, fbKind === k && styles.kindChipTextActive]}>
                        {k.charAt(0).toUpperCase() + k.slice(1)}
                      </Text>
                    </Pressable>
                  ))}
                </View>
                <KeyboardField>
                  {(onFieldFocus) => (
                    <TextInput
                      value={fbScreenRef}
                      onFocus={onFieldFocus}
                      onChangeText={setFbScreenRef}
                      placeholder="Screen / route (e.g. /checkout)"
                      placeholderTextColor={GladColors.fgDim}
                      style={styles.input}
                    />
                  )}
                </KeyboardField>
                <KeyboardField>
                  {(onFieldFocus) => (
                    <TextInput
                      value={fbTitle}
                      onFocus={onFieldFocus}
                      onChangeText={setFbTitle}
                      placeholder="Short summary of change or issue"
                      placeholderTextColor={GladColors.fgDim}
                      style={styles.input}
                    />
                  )}
                </KeyboardField>
                <KeyboardField>
                  {(onFieldFocus) => (
                    <TextInput
                      value={fbNotes}
                      onFocus={onFieldFocus}
                      onChangeText={setFbNotes}
                      placeholder="Context or expected behaviour"
                      placeholderTextColor={GladColors.fgDim}
                      multiline
                      style={[styles.input, styles.textArea]}
                    />
                  )}
                </KeyboardField>
                <ScalePressable
                  onPress={() => {
                    Keyboard.dismiss();
                    void handleCreateFeedback();
                  }}
                  disabled={submittingFb}
                  style={styles.submitBtn}
                >
                  <Text style={styles.submitBtnText}>
                    {submittingFb ? 'Sending…' : 'Log Staging Feedback'}
                  </Text>
                </ScalePressable>
              </View>
              ) : null}

              {feedback.map((item) => (
                <ScalePressable
                  key={item.id}
                  onPress={() => handleCycleFeedback(item)}
                  disabled={!isOwnBuild}
                  style={styles.card}
                >
                  <View style={styles.rowBetween}>
                    <StatusPill
                      label={`${item.kind} · ${item.screen_ref}`}
                      tone={item.kind === 'bug' ? 'danger' : 'neutral'}
                    />
                    <StatusPill
                      label={item.status.replace('_', ' ')}
                      tone={
                        item.status === 'resolved'
                          ? 'success'
                          : item.status === 'in_progress'
                          ? 'warning'
                          : 'dark'
                      }
                    />
                  </View>
                  <Text style={styles.cardTitle}>{item.title}</Text>
                  <Text style={styles.bodyText}>{item.notes}</Text>
                  <Text style={styles.metaText}>
                    {item.author_name}
                    {isOwnBuild ? ' · Tap card to advance status' : ''}
                  </Text>
                </ScalePressable>
              ))}
            </AnimatedSection>

            {/* Studio Updates */}
            <AnimatedSection delay={160} style={styles.section}>
              <Text style={styles.sectionTitle}>Studio Updates</Text>
              {isOwnBuild && (
                <View style={styles.card}>
                  <KeyboardField>
                    {(onFieldFocus) => (
                      <TextInput
                        value={updateText}
                        onFocus={onFieldFocus}
                        onChangeText={setUpdateText}
                        placeholder="Post progress update to client feed..."
                        placeholderTextColor={GladColors.fgDim}
                        multiline
                        style={[styles.input, styles.textArea]}
                      />
                    )}
                  </KeyboardField>
                  <ScalePressable
                    onPress={() => {
                      Keyboard.dismiss();
                      void handlePostUpdate();
                    }}
                    disabled={submittingUpdate}
                    style={styles.submitBtn}
                  >
                    <Text style={styles.submitBtnText}>
                      {submittingUpdate ? 'Publishing…' : 'Publish Update'}
                    </Text>
                  </ScalePressable>
                </View>
              )}
              {updates.map((upd) => (
                <View key={upd.id} style={styles.card}>
                  <View style={styles.rowBetween}>
                    <Text style={styles.cardTitle}>{upd.author_name}</Text>
                    <Text style={styles.metaText}>{upd.author_role}</Text>
                  </View>
                  <Text style={styles.bodyText}>{upd.summary}</Text>
                </View>
              ))}
            </AnimatedSection>

            {/* IP Handover Vault */}
            <AnimatedSection delay={200} style={styles.section}>
              <View style={styles.rowBetween}>
                <Text style={styles.sectionTitle}>100% IP Handover Vault</Text>
                <StatusPill
                  label={`${completedVaultCount}/${vault.length} Verified`}
                  tone={completedVaultCount === vault.length ? 'success' : 'neutral'}
                />
              </View>
              {vault.map((v) => (
                <ScalePressable
                  key={v.id}
                  onPress={() => {
                    if (isOwnBuild) {
                      handleToggleVault(v);
                    } else if (v.value_url) {
                      Linking.openURL(v.value_url);
                    }
                  }}
                  style={styles.vaultRow}
                >
                  <Ionicons
                    name={v.completed ? 'checkmark-circle' : 'ellipse-outline'}
                    size={22}
                    color={v.completed ? GladColors.success : GladColors.fgDim}
                  />
                  <View style={{ flex: 1 }}>
                    <Text style={styles.vaultLabel}>{v.label}</Text>
                    <Text style={styles.metaText}>
                      {v.category.toUpperCase()}
                      {v.value_url ? ` · ${v.value_url}` : ''}
                    </Text>
                  </View>
                  {v.value_url ? (
                    <Pressable onPress={() => Linking.openURL(v.value_url!)}>
                      <Ionicons name="open-outline" size={18} color={GladColors.fgMuted} />
                    </Pressable>
                  ) : null}
                </ScalePressable>
              ))}
            </AnimatedSection>
          </>
        ) : null}
        </KeyboardAwareScrollView>
        <BottomEdgeFade />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: GladColors.bg },
  body: { flex: 1 },
  container: { paddingHorizontal: GladSpacing.lg, gap: 20 },
  loadingWrap: { paddingVertical: 64, alignItems: 'center' },
  heroCard: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.xl,
    padding: 20,
    gap: 12,
    ...GladShadows.card,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  projectTitle: {
    fontFamily: GladFonts.bold,
    fontSize: 24,
    color: GladColors.fg,
    letterSpacing: -0.7,
  },
  metaText: { fontFamily: GladFonts.medium, fontSize: 12, color: GladColors.fgMuted },
  bodyText: { fontFamily: GladFonts.regular, fontSize: 13.5, lineHeight: 20, color: GladColors.fgMuted },
  progressWrap: { gap: 6, paddingTop: 2 },
  progressLabel: { fontFamily: GladFonts.semibold, fontSize: 12, color: GladColors.fgMuted },
  progressPct: { fontFamily: GladFonts.bold, fontSize: 12.5, color: GladColors.primary },
  linksRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  linkPillDark: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: GladColors.primary,
    borderRadius: GladRadii.pill,
    paddingHorizontal: 15,
    paddingVertical: 9,
  },
  linkPillDarkText: { fontFamily: GladFonts.bold, color: '#FFFFFF', fontSize: 12.5 },
  linkPill: {
    backgroundColor: GladColors.surface2,
    borderRadius: GladRadii.pill,
    paddingHorizontal: 15,
    paddingVertical: 9,
  },
  linkPillText: { fontFamily: GladFonts.semibold, color: GladColors.fg, fontSize: 12.5 },
  section: { gap: 10 },
  sectionTitle: {
    fontFamily: GladFonts.bold,
    fontSize: 17.5,
    letterSpacing: -0.3,
    color: GladColors.fg,
  },
  linkActionText: {
    fontFamily: GladFonts.semibold,
    fontSize: 13,
    color: GladColors.primary,
  },
  card: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.xl,
    padding: 16,
    gap: 8,
    ...GladShadows.card,
  },
  gateHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 8, flex: 1, minWidth: 0 },
  gateIndex: {
    width: 26,
    height: 26,
    borderRadius: 9,
    backgroundColor: GladColors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  gateIndexApproved: { backgroundColor: GladColors.successSoft },
  gateIndexText: { fontFamily: GladFonts.bold, fontSize: 11, color: GladColors.fgMuted },
  gateIndexTextApproved: { color: GladColors.success },
  eyebrow: {
    fontFamily: GladFonts.bold,
    fontSize: 11.5,
    color: GladColors.primary,
    letterSpacing: 0.4,
  },
  cardTitle: { fontFamily: GladFonts.bold, fontSize: 15.5, color: GladColors.fg, flex: 1, minWidth: 0 },
  approvedMeta: { fontFamily: GladFonts.semibold, fontSize: 12, color: GladColors.success },
  actionsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 4 },
  smallOutlineBtn: {
    backgroundColor: GladColors.surface2,
    borderRadius: GladRadii.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  smallOutlineBtnText: { fontFamily: GladFonts.semibold, fontSize: 12, color: GladColors.fg },
  smallPrimaryBtn: {
    backgroundColor: GladColors.primary,
    borderRadius: GladRadii.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  smallPrimaryBtnText: { fontFamily: GladFonts.bold, fontSize: 12, color: '#FFFFFF' },
  subLabel: { fontFamily: GladFonts.semibold, fontSize: 13, color: GladColors.fg },
  kindRow: { flexDirection: 'row', gap: 8 },
  kindChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: GladRadii.pill,
    backgroundColor: GladColors.surface2,
  },
  kindChipActive: { backgroundColor: GladColors.dark },
  kindChipText: { fontFamily: GladFonts.semibold, fontSize: 12, color: GladColors.fgMuted },
  kindChipTextActive: { color: '#FFFFFF' },
  input: {
    backgroundColor: GladColors.bg,
    borderRadius: GladRadii.md,
    paddingHorizontal: 14,
    paddingVertical: 11,
    fontFamily: GladFonts.regular,
    fontSize: 14,
    color: GladColors.fg,
  },
  textArea: { minHeight: 78, textAlignVertical: 'top' },
  submitBtn: {
    backgroundColor: GladColors.primary,
    borderRadius: GladRadii.pill,
    paddingVertical: 12,
    alignItems: 'center',
  },
  submitBtnText: { fontFamily: GladFonts.bold, color: '#FFFFFF', fontSize: 13.5 },
  vaultRow: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.lg,
    padding: 14,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    ...GladShadows.card,
  },
  vaultLabel: { fontFamily: GladFonts.semibold, fontSize: 14, color: GladColors.fg },
  readOnlyBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: GladColors.line,
  },
  readOnlyBannerText: {
    fontFamily: GladFonts.medium,
    fontSize: 12.5,
    color: GladColors.fgMuted,
  },
});
