import React, { useCallback, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Keyboard,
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
  AnimatedSection,
  BottomEdgeFade,
  BottomSheetModal,
  BrandHeader,
  CardDetailsButton,
  DetailRow,
  ScalePressable,
  StatusPill,
  useCollapsingHeader,
  useKeyboardShift,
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
import { DailyUpdateItem, gladApi, ProjectSummary } from '@/lib/api';

export default function DailyUpdatesScreen() {
  const { user, token } = useAuth();
  const toast = useToast();
  const isFounder = user?.role === 'founder';
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { scrollY, scrollHandler, headerHeight, setHeaderHeight } = useCollapsingHeader();

  const [updates, setUpdates] = useState<DailyUpdateItem[]>([]);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [selectedUpdate, setSelectedUpdate] = useState<DailyUpdateItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [composerOpen, setComposerOpen] = useState(false);
  const [editingUpdate, setEditingUpdate] = useState<DailyUpdateItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [yesterdaySummary, setYesterdaySummary] = useState('');
  const [todayPlan, setTodayPlan] = useState('');
  const [blockers, setBlockers] = useState('');
  const [mood, setMood] = useState<DailyUpdateItem['mood']>('shipping');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [clientVisible, setClientVisible] = useState(true);
  const [saving, setSaving] = useState(false);

  const isOwnUpdate = useCallback(
    (upd: DailyUpdateItem) =>
      isFounder &&
      (upd.author_id
        ? upd.author_id === user?.id
        : upd.author_name.trim().toLowerCase() ===
          (user?.name ?? '').trim().toLowerCase()),
    [isFounder, user?.id, user?.name]
  );

  const openCreateUpdateSheet = () => {
    setEditingUpdate(null);
    setYesterdaySummary('');
    setTodayPlan('');
    setBlockers('');
    setMood('shipping');
    setProjectId(null);
    setClientVisible(true);
    setComposerOpen(true);
  };

  const openEditUpdateSheet = (upd: DailyUpdateItem) => {
    setSelectedUpdate(null);
    setConfirmDelete(false);
    setEditingUpdate(upd);
    setYesterdaySummary(upd.yesterday_summary ?? '');
    setTodayPlan(upd.today_plan);
    setBlockers(upd.blockers ?? '');
    setMood(upd.mood);
    setProjectId(upd.project_id);
    setClientVisible(upd.client_visible);
    setComposerOpen(true);
  };

  const formRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const { animatedShiftStyle, registerFocusedView } = useKeyboardShift(18);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!token) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const [updRes, projRes] = await Promise.all([
          gladApi.getDailyUpdates(token),
          gladApi.getProjects(token),
        ]);
        setUpdates(updRes.updates);
        setProjects(projRes.projects);
        if (isRefresh) {
          toast.success('Updates synced');
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Unable to load daily updates');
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

  const handlePost = async () => {
    if (!token || !isFounder) return;
    if (todayPlan.trim().length < 3) {
      toast.error('Missing update', 'Enter what you are focusing on today.');
      return;
    }
    setSaving(true);
    try {
      if (editingUpdate) {
        const res = await gladApi.updateDailyUpdate(
          editingUpdate.id,
          {
            projectId,
            yesterdaySummary: yesterdaySummary.trim(),
            todayPlan: todayPlan.trim(),
            blockers: blockers.trim(),
            mood,
            clientVisible,
          },
          token
        );
        setUpdates((prev) =>
          prev.map((u) => (u.id === editingUpdate.id ? res.update : u))
        );
        setEditingUpdate(null);
        setComposerOpen(false);
        toast.success('Standup updated');
      } else {
        const res = await gladApi.createDailyUpdate(
          {
            projectId,
            yesterdaySummary: yesterdaySummary.trim(),
            todayPlan: todayPlan.trim(),
            blockers: blockers.trim(),
            mood,
            clientVisible,
          },
          token
        );
        setUpdates((prev) => [res.update, ...prev]);
        setYesterdaySummary('');
        setTodayPlan('');
        setBlockers('');
        setComposerOpen(false);
        toast.success('Standup posted');
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : editingUpdate
          ? 'Unable to update daily update'
          : 'Unable to post daily update'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteUpdate = async (upd: DailyUpdateItem) => {
    if (!token || !isOwnUpdate(upd)) return;
    setDeleting(true);
    try {
      await gladApi.deleteDailyUpdate(upd.id, token);
      setUpdates((prev) => prev.filter((u) => u.id !== upd.id));
      setSelectedUpdate(null);
      setConfirmDelete(false);
      toast.success('Standup deleted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete update');
    } finally {
      setDeleting(false);
    }
  };

  const moodTone = (m: DailyUpdateItem['mood']) => {
    if (m === 'shipping') return 'success' as const;
    if (m === 'blocked') return 'danger' as const;
    return 'primary' as const;
  };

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
          eyebrow="Standup Log"
          title="Daily Updates"
          subtitle={
            isFounder
              ? 'Daily progress, sprint focus & blockers across the studio.'
              : 'Daily progress notes from your GLAD Studio delivery team.'
          }
          rightAction={
            isFounder
              ? {
                  icon: 'add',
                  onPress: openCreateUpdateSheet,
                  variant: 'primary',
                  accessibilityLabel: 'Post daily update',
                }
              : undefined
          }
        />
        <Animated.ScrollView
          onScroll={scrollHandler}
          scrollEventThrottle={16}
          contentContainerStyle={[
            styles.container,
            {
              paddingTop: headerHeight + 10,
              paddingBottom: Math.max(insets.bottom, 24) + 24,
            },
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

        {loading && updates.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={GladColors.primary} />
          </View>
        ) : updates.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="journal-outline" size={22} color={GladColors.fgDim} />
            <Text style={styles.emptyText}>No daily updates logged yet.</Text>
          </View>
        ) : (
          updates.map((u, idx) => {
            const initials = u.author_name
              .trim()
              .split(/\s+/)
              .slice(0, 2)
              .map((p) => p[0] ?? '')
              .join('')
              .toUpperCase();

            return (
              <AnimatedSection key={u.id} delay={idx * 45} style={styles.card}>
                <View style={styles.cardHeader}>
                  <View style={styles.authorWrap}>
                    <View style={styles.avatar}>
                      <Text style={styles.avatarText}>{initials}</Text>
                    </View>
                    <View style={styles.authorMeta}>
                      <Text style={styles.authorName} numberOfLines={1}>
                        {u.author_name}
                      </Text>
                      <Text style={styles.metaText} numberOfLines={1}>
                        {new Date(u.update_date).toLocaleDateString()}
                      </Text>
                    </View>
                  </View>
                  <StatusPill label={u.mood.replace('_', ' ')} tone={moodTone(u.mood)} />
                </View>

                <Text style={styles.previewText} numberOfLines={2}>
                  {u.today_plan}
                </Text>

                <View style={styles.cardFooter}>
                  <View style={styles.cardFooterTags}>
                    <View style={styles.projectTag}>
                      <Ionicons
                        name={u.project_name ? 'layers-outline' : 'business-outline'}
                        size={13}
                        color={GladColors.primary}
                      />
                      <Text style={styles.projectTagText} numberOfLines={1}>
                        {u.project_name ?? 'Studio-wide'}
                      </Text>
                    </View>
                    {u.blockers ? <StatusPill label="Blocker" tone="danger" /> : null}
                  </View>
                  <CardDetailsButton
                    onPress={() => {
                      setConfirmDelete(false);
                      setSelectedUpdate(u);
                    }}
                  />
                </View>
              </AnimatedSection>
            );
          })
        )}
        </Animated.ScrollView>
        <BottomEdgeFade />
      </View>

      <BottomSheetModal
        visible={composerOpen}
        onClose={() => {
          setComposerOpen(false);
          setEditingUpdate(null);
        }}
        paddingBottom={Math.max(insets.bottom, 24) + 12}
        shiftStyle={animatedShiftStyle}
      >
        <View style={styles.rowBetween}>
              <Text style={styles.sheetTitle}>
                {editingUpdate ? 'Edit Daily Update' : 'Post Daily Update'}
              </Text>
              <Pressable
                onPress={() => {
                  setComposerOpen(false);
                  setEditingUpdate(null);
                }}
                style={styles.closeBtn}
              >
                <Ionicons name="close" size={20} color={GladColors.fg} />
              </Pressable>
            </View>

            <ScrollView
              bounces={false}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.sheetBody}
            >
              <View ref={formRef} collapsable={false} style={styles.sheetBody}>
                <Text style={styles.fieldLabel}>Status</Text>
                <View style={styles.chipWrap}>
                  {(['shipping', 'on_track', 'blocked'] as const).map((m) => (
                    <Pressable
                      key={m}
                      onPress={() => setMood(m)}
                      style={[styles.selectChip, mood === m && styles.selectChipActive]}
                    >
                      <Text
                        style={[
                          styles.selectChipText,
                          mood === m && styles.selectChipTextActive,
                        ]}
                      >
                        {m.replace('_', ' ')}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <TextInput
                  value={yesterdaySummary}
                  onFocus={() => registerFocusedView(formRef.current)}
                  onChangeText={setYesterdaySummary}
                  placeholder="Yesterday: what shipped or moved forward?"
                  placeholderTextColor={GladColors.fgDim}
                  multiline
                  style={[styles.input, styles.textArea]}
                />
                <TextInput
                  value={todayPlan}
                  onFocus={() => registerFocusedView(formRef.current)}
                  onChangeText={setTodayPlan}
                  placeholder="Today: main goal & deliverables..."
                  placeholderTextColor={GladColors.fgDim}
                  multiline
                  style={[styles.input, styles.textArea]}
                />
                <TextInput
                  value={blockers}
                  onFocus={() => registerFocusedView(formRef.current)}
                  onChangeText={setBlockers}
                  placeholder="Blockers (optional)"
                  placeholderTextColor={GladColors.fgDim}
                  style={styles.input}
                />

                <Text style={styles.fieldLabel}>Project</Text>
                <View style={styles.chipWrap}>
                  <Pressable
                    onPress={() => setProjectId(null)}
                    style={[styles.selectChip, projectId === null && styles.selectChipActive]}
                  >
                    <Text
                      style={[
                        styles.selectChipText,
                        projectId === null && styles.selectChipTextActive,
                      ]}
                    >
                      Studio-wide
                    </Text>
                  </Pressable>
                  {projects.map((p) => (
                    <Pressable
                      key={p.id}
                      onPress={() => setProjectId(p.id)}
                      style={[styles.selectChip, projectId === p.id && styles.selectChipActive]}
                    >
                      <Text
                        style={[
                          styles.selectChipText,
                          projectId === p.id && styles.selectChipTextActive,
                        ]}
                      >
                        {p.name.split(' ').slice(0, 2).join(' ')}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Pressable
                  onPress={() => setClientVisible((v) => !v)}
                  style={styles.toggleRow}
                >
                  <Ionicons
                    name={clientVisible ? 'checkbox' : 'square-outline'}
                    size={20}
                    color={clientVisible ? GladColors.primary : GladColors.fgMuted}
                  />
                  <Text style={styles.toggleText}>Visible to clients on this project</Text>
                </Pressable>

                <ScalePressable
                  onPress={() => {
                    Keyboard.dismiss();
                    void handlePost();
                  }}
                  disabled={saving}
                  style={styles.saveBtn}
                >
                  {saving ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.saveBtnText}>
                      {editingUpdate ? 'Save Changes' : 'Publish Standup'}
                    </Text>
                  )}
                </ScalePressable>
              </View>
            </ScrollView>
      </BottomSheetModal>

      <BottomSheetModal
        visible={selectedUpdate !== null}
        onClose={() => {
          setSelectedUpdate(null);
          setConfirmDelete(false);
        }}
        paddingBottom={Math.max(insets.bottom, 24) + 12}
      >
        {selectedUpdate ? (
          <>
            <View style={styles.rowBetween}>
              <View style={{ flex: 1, gap: 6, marginRight: 8 }}>
                <Text style={styles.sheetTitle}>{selectedUpdate.author_name}</Text>
                <StatusPill
                  label={selectedUpdate.mood.replace('_', ' ')}
                  tone={moodTone(selectedUpdate.mood)}
                />
              </View>
              <Pressable onPress={() => setSelectedUpdate(null)} style={styles.closeBtn}>
                <Ionicons name="close" size={20} color={GladColors.fg} />
              </Pressable>
            </View>

            <ScrollView
              bounces={false}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.sheetBody}
            >
              <View style={styles.detailCardBox}>
                <DetailRow
                  label="Date"
                  value={new Date(selectedUpdate.update_date).toLocaleDateString()}
                />
                <DetailRow
                  label="Project"
                  value={selectedUpdate.project_name ?? 'Studio-wide'}
                />
              </View>

              {selectedUpdate.yesterday_summary ? (
                <View style={styles.updateBlockMuted}>
                  <Text style={styles.blockLabelMuted}>YESTERDAY</Text>
                  <Text style={styles.blockBody}>{selectedUpdate.yesterday_summary}</Text>
                </View>
              ) : null}

              <View style={styles.updateBlockToday}>
                <Text style={styles.blockLabelToday}>TODAY</Text>
                <Text style={styles.blockBody}>{selectedUpdate.today_plan}</Text>
              </View>

              {selectedUpdate.blockers ? (
                <View style={styles.blockerBox}>
                  <View style={styles.blockerHeader}>
                    <Ionicons name="warning-outline" size={14} color={GladColors.danger} />
                    <Text style={styles.blockerLabel}>BLOCKER</Text>
                  </View>
                  <Text style={styles.blockerBody}>{selectedUpdate.blockers}</Text>
                </View>
              ) : null}

              {isOwnUpdate(selectedUpdate) ? (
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
                        onPress={() => void handleDeleteUpdate(selectedUpdate)}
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
                        onPress={() => openEditUpdateSheet(selectedUpdate)}
                        style={styles.editBtn}
                      >
                        <Ionicons name="create-outline" size={15} color={GladColors.primary} />
                        <Text style={styles.editBtnText}>Edit Update</Text>
                      </ScalePressable>
                      <ScalePressable
                        onPress={() => setConfirmDelete(true)}
                        style={styles.deleteBtn}
                      >
                        <Ionicons name="trash-outline" size={15} color={GladColors.danger} />
                        <Text style={styles.deleteBtnText}>Delete</Text>
                      </ScalePressable>
                    </View>
                  )}
                </View>
              ) : isFounder ? (
                <View style={styles.readOnlyNote}>
                  <Ionicons name="lock-closed-outline" size={14} color={GladColors.fgMuted} />
                  <Text style={styles.readOnlyText}>
                    Posted by {selectedUpdate.author_name} · View only
                  </Text>
                </View>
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
  container: { paddingHorizontal: GladSpacing.lg, gap: 14 },
  addBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: GladColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingWrap: { paddingVertical: 48, alignItems: 'center' },
  emptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: GladColors.surface,
    padding: 18,
    borderRadius: GladRadii.lg,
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
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  authorWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  avatar: {
    width: 38,
    height: 38,
    borderRadius: 13,
    backgroundColor: GladColors.dark,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  avatarText: {
    fontFamily: GladFonts.bold,
    fontSize: 12.5,
    color: GladColors.cyanAccent,
  },
  authorMeta: {
    flex: 1,
    minWidth: 0,
    gap: 1,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  authorName: { fontFamily: GladFonts.bold, fontSize: 15.5, color: GladColors.fg },
  metaText: { fontFamily: GladFonts.medium, fontSize: 12, color: GladColors.fgMuted },
  projectTagRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  projectTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexShrink: 1,
    minWidth: 0,
    overflow: 'hidden',
    backgroundColor: GladColors.bg,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: GladRadii.pill,
  },
  projectTagText: {
    fontFamily: GladFonts.semibold,
    fontSize: 11.5,
    color: GladColors.fg,
    flexShrink: 1,
  },
  updateBlockMuted: {
    borderLeftWidth: 2.5,
    borderLeftColor: GladColors.lineSolid,
    paddingLeft: 11,
    gap: 3,
  },
  updateBlockToday: {
    borderLeftWidth: 2.5,
    borderLeftColor: GladColors.primary,
    paddingLeft: 11,
    gap: 3,
  },
  blockLabelMuted: {
    fontFamily: GladFonts.bold,
    fontSize: 10.5,
    letterSpacing: 0.7,
    color: GladColors.fgMuted,
  },
  blockLabelToday: {
    fontFamily: GladFonts.bold,
    fontSize: 10.5,
    letterSpacing: 0.7,
    color: GladColors.primary,
  },
  blockBody: { fontFamily: GladFonts.regular, fontSize: 13.5, lineHeight: 20, color: GladColors.fg },
  blockerBox: {
    backgroundColor: GladColors.dangerSoft,
    padding: 12,
    borderRadius: GladRadii.md,
    gap: 4,
  },
  blockerHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  blockerLabel: { fontFamily: GladFonts.bold, fontSize: 10.5, letterSpacing: 0.6, color: GladColors.danger },
  blockerBody: { fontFamily: GladFonts.medium, fontSize: 13, lineHeight: 18, color: GladColors.danger },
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
  sheetBody: { gap: 10, paddingBottom: 8 },
  input: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: GladFonts.medium,
    fontSize: 14,
    color: GladColors.fg,
  },
  textArea: { minHeight: 72, textAlignVertical: 'top' },
  fieldLabel: { fontFamily: GladFonts.semibold, fontSize: 12, color: GladColors.fgMuted },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  selectChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: GladRadii.pill,
    backgroundColor: GladColors.surface,
  },
  selectChipActive: { backgroundColor: GladColors.primary },
  selectChipText: {
    fontFamily: GladFonts.semibold,
    fontSize: 12,
    color: GladColors.fgMuted,
    textTransform: 'capitalize',
  },
  selectChipTextActive: { color: '#FFFFFF' },
  toggleRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 },
  toggleText: { fontFamily: GladFonts.medium, fontSize: 13, color: GladColors.fg },
  saveBtn: {
    height: 48,
    borderRadius: GladRadii.pill,
    backgroundColor: GladColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  saveBtnText: { fontFamily: GladFonts.bold, fontSize: 14.5, color: '#FFFFFF' },
  previewText: {
    fontFamily: GladFonts.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: GladColors.fgMuted,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: GladColors.line,
  },
  cardFooterTags: {
    flex: 1,
    minWidth: 0,
    overflow: 'hidden',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  detailCardBox: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.lg,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  ownerActionsWrap: {
    marginTop: 4,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: GladColors.line,
  },
  ownerButtonsRow: {
    flexDirection: 'row',
    gap: 8,
  },
  editBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: GladColors.primarySoft,
    borderRadius: GladRadii.pill,
    paddingVertical: 12,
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
    paddingVertical: 12,
  },
  deleteBtnText: {
    fontFamily: GladFonts.bold,
    fontSize: 13.5,
    color: GladColors.danger,
  },
  confirmDeleteRow: {
    flexDirection: 'row',
    gap: 8,
  },
  cancelDeleteBtn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.pill,
    paddingVertical: 12,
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
    paddingVertical: 12,
  },
  confirmDeleteText: {
    fontFamily: GladFonts.bold,
    fontSize: 13.5,
    color: '#FFFFFF',
  },
  readOnlyNote: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: GladRadii.lg,
    backgroundColor: GladColors.surface,
  },
  readOnlyText: {
    fontFamily: GladFonts.medium,
    fontSize: 12.5,
    color: GladColors.fgMuted,
  },
});
