import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ImageSourcePropType,
  Keyboard,
  Linking,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useRouter } from 'expo-router';
import Animated from 'react-native-reanimated';
import { Ionicons } from '@expo/vector-icons';
import {
  AnimatedProgressBar,
  AnimatedSection,
  BottomSheetModal,
  BrandHeader,
  CardDetailsButton,
  DetailRow,
  ModalSheetScrollView,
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
import { gladApi, ProjectSummary } from '@/lib/api';

const STATUS_FILTERS: ('all' | ProjectSummary['status'])[] = [
  'all',
  'scoping',
  'prototype',
  'staging',
  'launched',
];

const BUILD_STATUSES: ProjectSummary['status'][] = [
  'scoping',
  'prototype',
  'staging',
  'launched',
];

const PARTNERS = [
  'Arjun Singh Rajput',
  'Jatin Khetan',
  'Parth Garg',
  'Somesh Rajput',
];

const STAGE_VISUALS: Record<
  'all' | ProjectSummary['status'],
  { label: string; bg: string; image: ImageSourcePropType }
> = {
  all: {
    label: 'All Builds',
    bg: '#EAF3FC',
    image: require('../../../assets/images/cards/stage-all.jpg') as ImageSourcePropType,
  },
  scoping: {
    label: 'Scoping',
    bg: '#EAF6EC',
    image: require('../../../assets/images/cards/stage-scoping.jpg') as ImageSourcePropType,
  },
  prototype: {
    label: 'Prototype',
    bg: '#EFEDFA',
    image: require('../../../assets/images/cards/stage-prototype.jpg') as ImageSourcePropType,
  },
  staging: {
    label: 'Staging',
    bg: '#E7F6F3',
    image: require('../../../assets/images/cards/stage-staging.jpg') as ImageSourcePropType,
  },
  launched: {
    label: 'Launched',
    bg: '#E8F3EB',
    image: require('../../../assets/images/cards/stage-launched.jpg') as ImageSourcePropType,
  },
};

export default function ProjectsScreen() {
  const { token, user } = useAuth();
  const toast = useToast();
  const isFounder = user?.role === 'founder';
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [filter, setFilter] = useState<'all' | ProjectSummary['status']>('all');
  const [selectedProject, setSelectedProject] = useState<ProjectSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const { scrollY, scrollRef, scrollHandler, headerHeight, setHeaderHeight } = useCollapsingHeader();

  const [composerOpen, setComposerOpen] = useState(false);
  const [editingProject, setEditingProject] = useState<ProjectSummary | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [name, setName] = useState('');
  const [clientOrg, setClientOrg] = useState('');
  const [clientEmail, setClientEmail] = useState('');
  const [tier, setTier] = useState<ProjectSummary['tier']>('Dedicated Build');
  const [buildStatus, setBuildStatus] = useState<ProjectSummary['status']>('scoping');
  const [currentWeek, setCurrentWeek] = useState('Week 01');
  const [leadPartnerName, setLeadPartnerName] = useState(PARTNERS[0]);
  const [stagingUrl, setStagingUrl] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [summary, setSummary] = useState('');
  const [saving, setSaving] = useState(false);

  const isOwnBuild = useCallback(
    (project: ProjectSummary) => {
      const lead = (project.lead_partner_name ?? '').trim().toLowerCase();
      if (!lead) return true;
      return lead === (user?.name ?? '').trim().toLowerCase();
    },
    [user?.name]
  );

  const openCreateProjectSheet = () => {
    setEditingProject(null);
    setConfirmDelete(false);
    setName('');
    setClientOrg('');
    setClientEmail('');
    setTier('Dedicated Build');
    setBuildStatus('scoping');
    setCurrentWeek('Week 01');
    setLeadPartnerName(user?.name || PARTNERS[0]);
    setStagingUrl('');
    setRepoUrl('');
    setSummary('');
    setComposerOpen(true);
  };

  const openEditProjectSheet = (project: ProjectSummary) => {
    if (!isOwnBuild(project)) return;
    setSelectedProject(null);
    setConfirmDelete(false);
    setEditingProject(project);
    setName(project.name);
    setClientOrg(project.client_org);
    setClientEmail(project.client_email);
    setTier(project.tier);
    setBuildStatus(project.status);
    setCurrentWeek(project.current_week || 'Week 01');
    setLeadPartnerName(project.lead_partner_name || user?.name || PARTNERS[0]);
    setStagingUrl(project.staging_url ?? '');
    setRepoUrl(project.repo_url ?? '');
    setSummary(project.summary ?? '');
    setComposerOpen(true);
  };

  const handleSaveProject = async () => {
    if (!token || !isFounder) return;
    if (name.trim().length < 2 || clientOrg.trim().length < 2 || !clientEmail.includes('@')) {
      toast.error('Missing fields', 'Enter project name, client org, and a valid email.');
      return;
    }
    setSaving(true);
    try {
      if (editingProject) {
        const res = await gladApi.updateProject(
          editingProject.id,
          {
            name: name.trim(),
            clientOrg: clientOrg.trim(),
            clientEmail: clientEmail.trim().toLowerCase(),
            tier,
            status: buildStatus,
            currentWeek: currentWeek.trim() || 'Week 01',
            leadPartnerName,
            stagingUrl: stagingUrl.trim() || null,
            repoUrl: repoUrl.trim() || null,
            summary: summary.trim(),
          },
          token
        );
        setProjects((prev) =>
          prev.map((p) =>
            p.id === editingProject.id ? { ...p, ...res.project } : p
          )
        );
        setEditingProject(null);
        setComposerOpen(false);
        toast.success(`Updated ${res.project.name}`);
      } else {
        const res = await gladApi.createProject(
          {
            name: name.trim(),
            clientOrg: clientOrg.trim(),
            clientEmail: clientEmail.trim().toLowerCase(),
            tier,
            status: buildStatus,
            currentWeek: currentWeek.trim() || 'Week 01',
            leadPartnerName,
            stagingUrl: stagingUrl.trim() || undefined,
            repoUrl: repoUrl.trim() || undefined,
            summary: summary.trim(),
          },
          token
        );
        setProjects((prev) => [
          { ...res.project, approved_gates: 0, total_gates: 4, open_feedback: 0 },
          ...prev,
        ]);
        setComposerOpen(false);
        toast.success(`Created ${res.project.name}`);
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : editingProject
          ? 'Unable to update build'
          : 'Unable to create project'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleUpdateBuildStage = async (
    project: ProjectSummary,
    nextStatus: ProjectSummary['status']
  ) => {
    if (!token || !isOwnBuild(project) || project.status === nextStatus) return;
    try {
      const res = await gladApi.updateProject(
        project.id,
        { status: nextStatus },
        token
      );
      setProjects((prev) =>
        prev.map((p) => (p.id === project.id ? { ...p, ...res.project } : p))
      );
      setSelectedProject((curr) =>
        curr?.id === project.id ? { ...curr, ...res.project } : curr
      );
      toast.success(`Build moved to ${nextStatus}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update build');
    }
  };

  const handleDeleteProject = async (project: ProjectSummary) => {
    if (!token || !isOwnBuild(project)) return;
    setDeleting(true);
    try {
      await gladApi.deleteProject(project.id, token);
      setProjects((prev) => prev.filter((p) => p.id !== project.id));
      setSelectedProject(null);
      setConfirmDelete(false);
      toast.success('Build deleted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete build');
    } finally {
      setDeleting(false);
    }
  };

  const load = useCallback(
    async (isRefresh = false) => {
      if (!token) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await gladApi.getProjects(token);
        setProjects(res.projects);
        if (isRefresh) {
          toast.success('Builds synced');
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Unable to load builds');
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

  const visibleProjects = useMemo(() => {
    if (filter === 'all') return projects;
    return projects.filter((p) => p.status === filter);
  }, [projects, filter]);

  const toneForStatus = (status: ProjectSummary['status']) => {
    if (status === 'launched') return 'success' as const;
    if (status === 'staging') return 'warning' as const;
    if (status === 'prototype') return 'violet' as const;
    return 'neutral' as const;
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.body}>
        <BrandHeader
          fixed
          scrollY={scrollY}
          onHeightChange={setHeaderHeight}
          onSync={() => void load(true)}
          isSyncing={refreshing}
          eyebrow="Delivery Pipeline"
          title="Client Builds"
          subtitle="Weekly milestone gates, live staging previews & QA status."
          rightAction={{
            icon: 'add',
            onPress: openCreateProjectSheet,
            variant: 'primary',
            accessibilityLabel: 'Create project',
          }}
        />
        <Animated.ScrollView
          ref={scrollRef}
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

        <ScrollView
          horizontal
          style={styles.filterScroll}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.stageGalleryRow}
        >
          {STATUS_FILTERS.map((s) => {
            const active = filter === s;
            const visual = STAGE_VISUALS[s];
            const count =
              s === 'all'
                ? projects.length
                : projects.filter((p) => p.status === s).length;
            return (
              <ScalePressable
                key={s}
                onPress={() => setFilter(s)}
                style={[
                  styles.stageCard,
                  { backgroundColor: visual.bg },
                  active && styles.stageCardActive,
                ]}
              >
                <Image
                  source={visual.image}
                  resizeMode="contain"
                  style={styles.stageCardImg}
                />
                <View style={styles.stageCardTop}>
                  <Text style={styles.stageCardTitle} numberOfLines={1}>
                    {visual.label}
                  </Text>
                  <View
                    style={[
                      styles.stageCountPill,
                      active && styles.stageCountPillActive,
                    ]}
                  >
                    <Text
                      style={[
                        styles.stageCountText,
                        active && styles.stageCountTextActive,
                      ]}
                    >
                      {count}
                    </Text>
                  </View>
                </View>
              </ScalePressable>
            );
          })}
        </ScrollView>

        {loading && projects.length === 0 ? (
          <View style={styles.loadingWrap}>
            <TappingHandLoader />
          </View>
        ) : visibleProjects.length === 0 ? (
          <AnimatedSection style={styles.emptyBox}>
            <Ionicons name="layers-outline" size={20} color={GladColors.fgMuted} />
            <Text style={styles.emptyText}>No projects match &ldquo;{filter}&rdquo;.</Text>
          </AnimatedSection>
        ) : (
          visibleProjects.map((project, idx) => {
            const approved = project.approved_gates ?? 0;
            const total = project.total_gates ?? 4;
            const progress = total > 0 ? approved / total : 0;

            return (
              <AnimatedSection key={project.id} delay={idx * 55}>
                <ScalePressable
                  onPress={() =>
                    router.push({
                      pathname: '/project/[id]',
                      params: { id: project.id },
                    })
                  }
                  style={styles.card}
                >
                  <View style={styles.topRow}>
                    <StatusPill label={project.status} tone={toneForStatus(project.status)} />
                    <View style={styles.weekPill}>
                      <Text style={styles.weekText}>{project.current_week}</Text>
                    </View>
                  </View>

                  <View style={styles.titleBlock}>
                    <Text style={styles.projectName} numberOfLines={1}>
                      {project.name}
                    </Text>
                    <Text style={styles.clientOrg} numberOfLines={1}>
                      {project.client_org} · {project.tier}
                    </Text>
                  </View>

                  <View style={styles.progressWrap}>
                    <View style={styles.progressHeader}>
                      <Text style={styles.progressLabel}>
                        Gates {approved}/{total}
                      </Text>
                      <Text style={styles.qaLabel}>
                        {project.open_feedback ?? 0} Open QA
                      </Text>
                    </View>
                    <AnimatedProgressBar progress={progress} height={7} />
                  </View>

                  <View style={styles.footerRow}>
                    <Text style={styles.partnerText}>
                      Lead: {project.lead_partner_name.split(' ')[0]}
                    </Text>
                    <CardDetailsButton
                      onPress={() => {
                        setConfirmDelete(false);
                        setSelectedProject(project);
                      }}
                    />
                  </View>
                </ScalePressable>
              </AnimatedSection>
            );
          })
        )}
        </Animated.ScrollView>
      </View>

      <BottomSheetModal
        visible={composerOpen}
        onClose={() => {
          setComposerOpen(false);
          setEditingProject(null);
        }}
        paddingBottom={Math.max(insets.bottom, 24) + 12}
      >
        <View style={styles.topRow}>
          <Text style={styles.sheetTitle}>
            {editingProject ? 'Edit Build' : 'New Build'}
          </Text>
          <Pressable
            onPress={() => {
              setComposerOpen(false);
              setEditingProject(null);
            }}
            style={styles.closeBtn}
          >
            <Ionicons name="close" size={20} color={GladColors.fg} />
          </Pressable>
        </View>
        <ModalSheetScrollView contentContainerStyle={styles.sheetBody}>
          <View style={styles.sheetBody}>
            <Text style={styles.fieldLabel}>Build Name</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Project name"
              placeholderTextColor={GladColors.fgDim}
              style={styles.input}
            />

            <Text style={styles.fieldLabel}>Client Organization</Text>
            <TextInput
              value={clientOrg}
              onChangeText={setClientOrg}
              placeholder="Client organization"
              placeholderTextColor={GladColors.fgDim}
              style={styles.input}
            />

            <Text style={styles.fieldLabel}>Client Stakeholder Email</Text>
            <TextInput
              value={clientEmail}
              onChangeText={setClientEmail}
              placeholder="Client stakeholder email"
              placeholderTextColor={GladColors.fgDim}
              autoCapitalize="none"
              keyboardType="email-address"
              style={styles.input}
            />

            <Text style={styles.fieldLabel}>Engagement Tier</Text>
            <View style={styles.tierWrap}>
              {(['MVP Sprint', 'Dedicated Build', 'Full Lifecycle'] as const).map((t) => (
                <Pressable
                  key={t}
                  onPress={() => setTier(t)}
                  style={[styles.tierChip, tier === t && styles.tierChipActive]}
                >
                  <Text
                    style={[styles.tierChipText, tier === t && styles.tierChipTextActive]}
                  >
                    {t}
                  </Text>
                </Pressable>
              ))}
            </View>

            {editingProject ? (
              <>
                <Text style={styles.fieldLabel}>Stage</Text>
                <View style={styles.tierWrap}>
                  {BUILD_STATUSES.map((st) => (
                    <Pressable
                      key={st}
                      onPress={() => setBuildStatus(st)}
                      style={[
                        styles.tierChip,
                        buildStatus === st && styles.tierChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.tierChipText,
                          buildStatus === st && styles.tierChipTextActive,
                          { textTransform: 'capitalize' },
                        ]}
                      >
                        {st}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              </>
            ) : null}

            <Text style={styles.fieldLabel}>Phase / Week</Text>
            <TextInput
              value={currentWeek}
              onChangeText={setCurrentWeek}
              placeholder="e.g. Week 01"
              placeholderTextColor={GladColors.fgDim}
              style={styles.input}
            />

            <Text style={styles.fieldLabel}>Build Lead</Text>
            <View style={styles.tierWrap}>
              {PARTNERS.map((partner) => (
                <Pressable
                  key={partner}
                  onPress={() => setLeadPartnerName(partner)}
                  style={[
                    styles.tierChip,
                    leadPartnerName === partner && styles.tierChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.tierChipText,
                      leadPartnerName === partner && styles.tierChipTextActive,
                    ]}
                  >
                    {partner.split(' ')[0]}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.fieldLabel}>Staging URL (optional)</Text>
            <TextInput
              value={stagingUrl}
              onChangeText={setStagingUrl}
              placeholder="https://staging.example.com"
              placeholderTextColor={GladColors.fgDim}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              style={styles.input}
            />

            <Text style={styles.fieldLabel}>Repository URL (optional)</Text>
            <TextInput
              value={repoUrl}
              onChangeText={setRepoUrl}
              placeholder="https://github.com/GLAD-Startup/..."
              placeholderTextColor={GladColors.fgDim}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              style={styles.input}
            />

            <Text style={styles.fieldLabel}>Scope Summary</Text>
            <TextInput
              value={summary}
              onChangeText={setSummary}
              placeholder="Project scope summary..."
              placeholderTextColor={GladColors.fgDim}
              multiline
              style={[styles.input, styles.textArea]}
            />

            <ScalePressable
              onPress={() => {
                Keyboard.dismiss();
                void handleSaveProject();
              }}
              disabled={saving}
              style={styles.saveBtn}
            >
              {saving ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.saveBtnText}>
                  {editingProject ? 'Save Changes' : 'Create Build'}
                </Text>
              )}
            </ScalePressable>
          </View>
        </ModalSheetScrollView>
      </BottomSheetModal>

      <BottomSheetModal
        visible={selectedProject !== null}
        onClose={() => {
          setSelectedProject(null);
          setConfirmDelete(false);
        }}
        paddingBottom={Math.max(insets.bottom, 24) + 12}
      >
        {selectedProject ? (
          <>
            <View style={styles.topRow}>
              <View style={{ flex: 1, gap: 6, marginRight: 8 }}>
                <StatusPill
                  label={selectedProject.status}
                  tone={toneForStatus(selectedProject.status)}
                />
                <Text style={styles.sheetTitle} numberOfLines={2}>
                  {selectedProject.name}
                </Text>
              </View>
              <Pressable onPress={() => setSelectedProject(null)} style={styles.closeBtn}>
                <Ionicons name="close" size={20} color={GladColors.fg} />
              </Pressable>
            </View>

            <ScrollView
              bounces={false}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.sheetBody}
            >
              <View style={styles.detailCardBox}>
                <DetailRow label="Client" value={selectedProject.client_org} />
                <DetailRow label="Tier" value={selectedProject.tier} />
                <DetailRow label="Phase" value={selectedProject.current_week} />
                <DetailRow label="Lead" value={selectedProject.lead_partner_name} />
                <DetailRow
                  label="Gates"
                  value={`${selectedProject.approved_gates ?? 0}/${selectedProject.total_gates ?? 4} approved`}
                />
                <DetailRow
                  label="Open QA"
                  value={`${selectedProject.open_feedback ?? 0} items`}
                />
              </View>

              {selectedProject.summary ? (
                <View style={styles.detailSummaryBox}>
                  <Text style={styles.detailSummaryText}>{selectedProject.summary}</Text>
                </View>
              ) : null}

              <View style={styles.linkActionsRow}>
                {selectedProject.staging_url ? (
                  <ScalePressable
                    onPress={() => Linking.openURL(selectedProject.staging_url!)}
                    style={styles.detailLinkBtn}
                  >
                    <Ionicons name="globe-outline" size={14} color={GladColors.primary} />
                    <Text style={styles.detailLinkText}>Staging</Text>
                  </ScalePressable>
                ) : null}
                {selectedProject.prototype_url ? (
                  <ScalePressable
                    onPress={() => Linking.openURL(selectedProject.prototype_url!)}
                    style={styles.detailLinkBtn}
                  >
                    <Ionicons name="phone-portrait-outline" size={14} color={GladColors.primary} />
                    <Text style={styles.detailLinkText}>Prototype</Text>
                  </ScalePressable>
                ) : null}
                {selectedProject.repo_url ? (
                  <ScalePressable
                    onPress={() => Linking.openURL(selectedProject.repo_url!)}
                    style={styles.detailLinkBtn}
                  >
                    <Ionicons name="logo-github" size={14} color={GladColors.fg} />
                    <Text style={[styles.detailLinkText, { color: GladColors.fg }]}>Repo</Text>
                  </ScalePressable>
                ) : null}
              </View>

              <ScalePressable
                onPress={() => {
                  const targetId = selectedProject.id;
                  setSelectedProject(null);
                  setConfirmDelete(false);
                  router.push({
                    pathname: '/project/[id]',
                    params: { id: targetId },
                  });
                }}
                style={styles.saveBtn}
              >
                <Text style={styles.saveBtnText}>Open Delivery Room</Text>
              </ScalePressable>

              {isOwnBuild(selectedProject) ? (
                <>
                  <Text style={styles.fieldLabel}>Update Stage</Text>
                  <View style={styles.tierWrap}>
                    {BUILD_STATUSES.map((st) => {
                      const active = selectedProject.status === st;
                      return (
                        <ScalePressable
                          key={st}
                          disabled={active}
                          onPress={() => void handleUpdateBuildStage(selectedProject, st)}
                          style={[
                            styles.tierChip,
                            active && styles.stageActiveChip,
                          ]}
                        >
                          <Text
                            style={[
                              styles.tierChipText,
                              active && styles.tierChipTextActive,
                              { textTransform: 'capitalize' },
                            ]}
                          >
                            {st}
                          </Text>
                        </ScalePressable>
                      );
                    })}
                  </View>

                  <View style={styles.ownerActionsWrap}>
                    {confirmDelete ? (
                      <View style={styles.confirmDeleteRow}>
                        <ScalePressable
                          onPress={() => setConfirmDelete(false)}
                          disabled={deleting}
                          style={styles.cancelDeleteBtn}
                        >
                          <Text style={styles.cancelDeleteText}>Cancel</Text>
                        </ScalePressable>
                        <ScalePressable
                          onPress={() => void handleDeleteProject(selectedProject)}
                          disabled={deleting}
                          style={styles.confirmDeleteBtn}
                        >
                          {deleting ? (
                            <ActivityIndicator size="small" color="#FFFFFF" />
                          ) : (
                            <>
                              <Ionicons name="trash-outline" size={15} color="#FFFFFF" />
                              <Text style={styles.confirmDeleteText}>Confirm Delete</Text>
                            </>
                          )}
                        </ScalePressable>
                      </View>
                    ) : (
                      <View style={styles.ownerButtonsRow}>
                        <ScalePressable
                          onPress={() => openEditProjectSheet(selectedProject)}
                          style={styles.editBtn}
                        >
                          <Ionicons
                            name="create-outline"
                            size={15}
                            color={GladColors.primary}
                          />
                          <Text style={styles.editBtnText}>Edit Build</Text>
                        </ScalePressable>
                        <ScalePressable
                          onPress={() => setConfirmDelete(true)}
                          style={styles.deleteBtn}
                        >
                          <Ionicons
                            name="trash-outline"
                            size={15}
                            color={GladColors.danger}
                          />
                          <Text style={styles.deleteBtnText}>Delete</Text>
                        </ScalePressable>
                      </View>
                    )}
                  </View>
                </>
              ) : (
                <View style={styles.readOnlyNote}>
                  <Ionicons
                    name="lock-closed-outline"
                    size={14}
                    color={GladColors.fgMuted}
                  />
                  <Text style={styles.readOnlyText}>
                    Led by {selectedProject.lead_partner_name} · Read-only
                  </Text>
                </View>
              )}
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
  container: {
    paddingHorizontal: GladSpacing.lg,
    paddingBottom: 144,
    gap: 14,
  },
  filterScroll: { flexGrow: 0, flexShrink: 0 },
  stageGalleryRow: { gap: 10, paddingVertical: 6, paddingHorizontal: 2 },
  stageCard: {
    width: 122,
    height: 112,
    borderRadius: 20,
    padding: 12,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 2,
    borderColor: 'transparent',
    ...GladShadows.card,
  },
  stageCardActive: {
    borderColor: GladColors.dark,
  },
  stageCardImg: {
    position: 'absolute',
    right: -16,
    bottom: -14,
    width: '132%',
    height: '112%',
    zIndex: 1,
  },
  stageCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    zIndex: 2,
  },
  stageCardTitle: {
    fontFamily: GladFonts.bold,
    fontSize: 13,
    color: GladColors.fg,
    flexShrink: 1,
  },
  stageCountPill: {
    backgroundColor: 'rgba(255, 255, 255, 0.86)',
    borderRadius: GladRadii.pill,
    paddingHorizontal: 7,
    paddingVertical: 2,
  },
  stageCountPillActive: {
    backgroundColor: GladColors.dark,
  },
  stageCountText: {
    fontFamily: GladFonts.bold,
    fontSize: 11,
    color: GladColors.fg,
  },
  stageCountTextActive: {
    color: '#FFFFFF',
  },
  loadingWrap: { paddingVertical: 48, alignItems: 'center' },
  emptyBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: GladColors.surface,
    padding: 18,
    borderRadius: GladRadii.lg,
    ...GladShadows.card,
  },
  emptyText: { fontFamily: GladFonts.medium, fontSize: 13.5, color: GladColors.fgMuted },
  card: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.xl,
    padding: 18,
    gap: 12,
    overflow: 'hidden',
    ...GladShadows.card,
  },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  weekPill: {
    backgroundColor: GladColors.surface2,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: GladRadii.pill,
  },
  weekText: { fontFamily: GladFonts.semibold, fontSize: 11.5, color: GladColors.fg },
  titleBlock: { gap: 3 },
  projectName: {
    fontFamily: GladFonts.bold,
    fontSize: 20,
    color: GladColors.fg,
    letterSpacing: -0.5,
  },
  clientOrg: {
    fontFamily: GladFonts.semibold,
    fontSize: 12.5,
    color: GladColors.primary,
  },
  summary: {
    fontFamily: GladFonts.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: GladColors.fgMuted,
  },
  progressWrap: { gap: 6 },
  progressHeader: { flexDirection: 'row', justifyContent: 'space-between' },
  progressLabel: { fontFamily: GladFonts.semibold, fontSize: 12, color: GladColors.fg },
  qaLabel: { fontFamily: GladFonts.medium, fontSize: 12, color: GladColors.fgMuted },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: GladColors.line,
  },
  partnerText: {
    fontFamily: GladFonts.medium,
    fontSize: 12.5,
    color: GladColors.fgMuted,
    flex: 1,
    minWidth: 0,
  },
  stagingBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: GladColors.primarySoft,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: GladRadii.pill,
  },
  stagingLinkText: { fontFamily: GladFonts.bold, fontSize: 12, color: GladColors.primary },
  addProjectBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: GladColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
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
    maxHeight: '86%',
    gap: 12,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: GladColors.lineSolid,
    alignSelf: 'center',
  },
  sheetTitle: { fontFamily: GladFonts.bold, fontSize: 20, color: GladColors.fg },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: GladColors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetBody: { gap: 10, paddingBottom: 18 },
  input: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: GladFonts.medium,
    fontSize: 14,
    color: GladColors.fg,
  },
  textArea: { minHeight: 74, textAlignVertical: 'top' },
  tierWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  tierChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: GladRadii.pill,
    backgroundColor: GladColors.surface,
  },
  tierChipActive: { backgroundColor: GladColors.primary },
  tierChipText: { fontFamily: GladFonts.semibold, fontSize: 12, color: GladColors.fgMuted },
  tierChipTextActive: { color: '#FFFFFF' },
  saveBtn: {
    height: 48,
    borderRadius: GladRadii.pill,
    backgroundColor: GladColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  saveBtnText: { fontFamily: GladFonts.bold, fontSize: 14.5, color: '#FFFFFF' },
  detailCardBox: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.lg,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  detailSummaryBox: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.lg,
    padding: 14,
  },
  detailSummaryText: {
    fontFamily: GladFonts.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: GladColors.fgMuted,
  },
  linkActionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  detailLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.pill,
    paddingHorizontal: 13,
    paddingVertical: 8,
  },
  detailLinkText: {
    fontFamily: GladFonts.semibold,
    fontSize: 12.5,
    color: GladColors.primary,
  },
  fieldLabel: {
    fontFamily: GladFonts.semibold,
    fontSize: 12.5,
    color: GladColors.fg,
    marginTop: 2,
  },
  stageActiveChip: { backgroundColor: GladColors.dark },
  ownerActionsWrap: {
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: GladColors.line,
  },
  ownerButtonsRow: {
    flexDirection: 'row',
    gap: 10,
  },
  editBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: GladColors.primarySoft,
    borderRadius: GladRadii.pill,
    paddingVertical: 11,
  },
  editBtnText: {
    fontFamily: GladFonts.bold,
    fontSize: 13.5,
    color: GladColors.primary,
  },
  deleteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: GladColors.dangerSoft,
    borderRadius: GladRadii.pill,
    paddingHorizontal: 18,
    paddingVertical: 11,
  },
  deleteBtnText: {
    fontFamily: GladFonts.bold,
    fontSize: 13.5,
    color: GladColors.danger,
  },
  confirmDeleteRow: {
    flexDirection: 'row',
    gap: 10,
  },
  cancelDeleteBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: GladColors.surface2,
    borderRadius: GladRadii.pill,
    paddingVertical: 11,
  },
  cancelDeleteText: {
    fontFamily: GladFonts.semibold,
    fontSize: 13.5,
    color: GladColors.fg,
  },
  confirmDeleteBtn: {
    flex: 1.4,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: GladColors.danger,
    borderRadius: GladRadii.pill,
    paddingVertical: 11,
  },
  confirmDeleteText: {
    fontFamily: GladFonts.bold,
    fontSize: 13.5,
    color: '#FFFFFF',
  },
  readOnlyNote: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: GladColors.line,
  },
  readOnlyText: {
    fontFamily: GladFonts.medium,
    fontSize: 12.5,
    color: GladColors.fgMuted,
  },
});
