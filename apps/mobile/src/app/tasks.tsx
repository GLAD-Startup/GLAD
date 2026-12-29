import React, { useCallback, useMemo, useRef, useState } from 'react';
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
  FounderAvatar,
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
import { AppUser, gladApi, ProjectSummary, TaskItem } from '@/lib/api';

const STATUS_FILTERS: ('all' | TaskItem['status'])[] = [
  'all',
  'todo',
  'in_progress',
  'in_review',
  'done',
];

const NEXT_STATUS: Record<TaskItem['status'], TaskItem['status']> = {
  todo: 'in_progress',
  in_progress: 'in_review',
  in_review: 'done',
  done: 'todo',
};

export default function TasksScreen() {
  const { user, token } = useAuth();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { scrollY, scrollHandler, headerHeight, setHeaderHeight } = useCollapsingHeader();

  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [projects, setProjects] = useState<ProjectSummary[]>([]);
  const [founders, setFounders] = useState<AppUser[]>([]);
  const [filter, setFilter] = useState<'all' | TaskItem['status']>('all');
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [composerOpen, setComposerOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<TaskItem['priority']>('medium');
  const [projectId, setProjectId] = useState<string | null>(null);
  const [assigneeId, setAssigneeId] = useState<string | null>(null);
  const [clientVisible, setClientVisible] = useState(true);
  const [saving, setSaving] = useState(false);

  const isOwnTask = useCallback(
    (task: TaskItem) =>
      Boolean(task.created_by_name) &&
      task.created_by_name.trim().toLowerCase() ===
        (user?.name ?? '').trim().toLowerCase(),
    [user?.name]
  );

  const openCreateTaskSheet = () => {
    setEditingTask(null);
    setTitle('');
    setDescription('');
    setPriority('medium');
    setProjectId(null);
    setAssigneeId(null);
    setClientVisible(true);
    setComposerOpen(true);
  };

  const openEditTaskSheet = (task: TaskItem) => {
    setSelectedTask(null);
    setConfirmDelete(false);
    setEditingTask(task);
    setTitle(task.title);
    setDescription(task.description ?? '');
    setPriority(task.priority);
    setProjectId(task.project_id);
    setAssigneeId(task.assignee_id);
    setClientVisible(task.client_visible);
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
        const [taskRes, projRes, usersRes] = await Promise.all([
          gladApi.getTasks(token),
          gladApi.getProjects(token),
          gladApi.getUsers(token),
        ]);
        setTasks(taskRes.tasks);
        setProjects(projRes.projects);
        setFounders(usersRes.users.filter((u) => u.role === 'founder'));
        if (isRefresh) {
          toast.success('Tasks synced');
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Unable to load tasks');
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

  const visibleTasks = useMemo(() => {
    if (filter === 'all') return tasks;
    return tasks.filter((t) => t.status === filter);
  }, [tasks, filter]);

  const handleSetStatus = async (task: TaskItem, next: TaskItem['status']) => {
    if (!token || !isOwnTask(task) || task.status === next) return;
    try {
      const res = await gladApi.updateTask(task.id, { status: next }, token);
      setTasks((prev) => prev.map((t) => (t.id === task.id ? res.task : t)));
      setSelectedTask((curr) => (curr?.id === task.id ? res.task : curr));
      toast.success(`Task marked ${next.replace('_', ' ')}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update task');
    }
  };

  const handleCycleStatus = async (task: TaskItem) => {
    await handleSetStatus(task, NEXT_STATUS[task.status]);
  };

  const handleSaveTask = async () => {
    if (!token) return;
    if (title.trim().length < 2) {
      toast.error('Missing title', 'Enter a task title.');
      return;
    }
    setSaving(true);
    try {
      if (editingTask) {
        const res = await gladApi.updateTask(
          editingTask.id,
          {
            title: title.trim(),
            description: description.trim(),
            priority,
            projectId,
            assigneeId,
            clientVisible,
          },
          token
        );
        setTasks((prev) =>
          prev.map((t) => (t.id === editingTask.id ? res.task : t))
        );
        setEditingTask(null);
        setComposerOpen(false);
        toast.success('Task updated');
      } else {
        const res = await gladApi.createTask(
          {
            title: title.trim(),
            description: description.trim(),
            priority,
            projectId,
            assigneeId,
            clientVisible,
          },
          token
        );
        setTasks((prev) => [res.task, ...prev]);
        setTitle('');
        setDescription('');
        setComposerOpen(false);
        toast.success('Task created');
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : editingTask
          ? 'Unable to update task'
          : 'Unable to create task'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteTask = async (task: TaskItem) => {
    if (!token || !isOwnTask(task)) return;
    setDeleting(true);
    try {
      await gladApi.deleteTask(task.id, token);
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
      setSelectedTask(null);
      setConfirmDelete(false);
      toast.success('Task deleted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete task');
    } finally {
      setDeleting(false);
    }
  };

  const priorityTone = (p: TaskItem['priority']) => {
    if (p === 'urgent') return 'danger' as const;
    if (p === 'high') return 'warning' as const;
    if (p === 'medium') return 'primary' as const;
    return 'neutral' as const;
  };

  const statusTone = (s: TaskItem['status']) => {
    if (s === 'done') return 'success' as const;
    if (s === 'in_review') return 'violet' as const;
    if (s === 'in_progress') return 'primary' as const;
    return 'neutral' as const;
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
          eyebrow="Sprint Board"
          title="Tasks"
          subtitle={`${tasks.filter((t) => t.status !== 'done').length} open tasks · Tap status pills to advance.`}
          rightAction={{
            icon: 'add',
            onPress: openCreateTaskSheet,
            variant: 'primary',
            accessibilityLabel: 'New task',
          }}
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

        <ScrollView
          horizontal
          style={styles.filterScroll}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {STATUS_FILTERS.map((s) => {
            const active = filter === s;
            return (
              <ScalePressable
                key={s}
                onPress={() => setFilter(s)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {s === 'all' ? 'All' : s.replace('_', ' ')}
                </Text>
              </ScalePressable>
            );
          })}
        </ScrollView>

        {loading && tasks.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={GladColors.primary} />
          </View>
        ) : visibleTasks.length === 0 ? (
          <View style={styles.emptyCard}>
            <Ionicons name="checkbox-outline" size={22} color={GladColors.fgDim} />
            <Text style={styles.emptyText}>No tasks in this status yet.</Text>
          </View>
        ) : (
          visibleTasks.map((task, idx) => (
            <AnimatedSection key={task.id} delay={idx * 45} style={styles.card}>
              <View style={styles.rowBetween}>
                <StatusPill label={task.priority} tone={priorityTone(task.priority)} />
                <ScalePressable
                  onPress={() => void handleCycleStatus(task)}
                  disabled={!isOwnTask(task)}
                >
                  <StatusPill
                    label={task.status.replace('_', ' ')}
                    tone={statusTone(task.status)}
                  />
                </ScalePressable>
              </View>

              <Text style={styles.taskTitle} numberOfLines={2}>
                {task.title}
              </Text>

              <View style={styles.metaRow}>
                <View style={styles.assigneeWrap}>
                  <FounderAvatar
                    name={task.assignee_name}
                    size={22}
                    borderRadius={11}
                  />
                  <Text style={styles.metaText} numberOfLines={1}>
                    {task.assignee_name}
                    {task.project_name ? ` · ${task.project_name}` : ' · Studio Internal'}
                  </Text>
                </View>
                <CardDetailsButton
                  onPress={() => {
                    setConfirmDelete(false);
                    setSelectedTask(task);
                  }}
                />
              </View>
            </AnimatedSection>
          ))
        )}
        </Animated.ScrollView>
        <BottomEdgeFade />
      </View>

      {/* New / Edit Task Bottom Sheet */}
      <BottomSheetModal
        visible={composerOpen}
        onClose={() => {
          setComposerOpen(false);
          setEditingTask(null);
        }}
        paddingBottom={Math.max(insets.bottom, 24) + 12}
        shiftStyle={animatedShiftStyle}
      >
        <View style={styles.rowBetween}>
              <Text style={styles.sheetTitle}>
                {editingTask ? 'Edit Task' : 'New Task'}
              </Text>
              <Pressable
                onPress={() => {
                  setComposerOpen(false);
                  setEditingTask(null);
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
                <TextInput
                  value={title}
                  onFocus={() => registerFocusedView(formRef.current)}
                  onChangeText={setTitle}
                  placeholder="Task title"
                  placeholderTextColor={GladColors.fgDim}
                  style={styles.input}
                />
                <TextInput
                  value={description}
                  onFocus={() => registerFocusedView(formRef.current)}
                  onChangeText={setDescription}
                  placeholder="Details or acceptance criteria..."
                  placeholderTextColor={GladColors.fgDim}
                  multiline
                  style={[styles.input, styles.textArea]}
                />

                <Text style={styles.fieldLabel}>Priority</Text>
                <View style={styles.chipWrap}>
                  {(['low', 'medium', 'high', 'urgent'] as const).map((p) => (
                    <Pressable
                      key={p}
                      onPress={() => setPriority(p)}
                      style={[styles.selectChip, priority === p && styles.selectChipActive]}
                    >
                      <Text
                        style={[
                          styles.selectChipText,
                          priority === p && styles.selectChipTextActive,
                        ]}
                      >
                        {p}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <Text style={styles.fieldLabel}>Assignee</Text>
                <View style={styles.chipWrap}>
                  <Pressable
                    onPress={() => setAssigneeId(null)}
                    style={[styles.selectChip, assigneeId === null && styles.selectChipActive]}
                  >
                    <Text
                      style={[
                        styles.selectChipText,
                        assigneeId === null && styles.selectChipTextActive,
                      ]}
                    >
                      Unassigned
                    </Text>
                  </Pressable>
                  {founders.map((f) => (
                    <Pressable
                      key={f.id}
                      onPress={() => setAssigneeId(f.id)}
                      style={[styles.selectChip, assigneeId === f.id && styles.selectChipActive]}
                    >
                      <Text
                        style={[
                          styles.selectChipText,
                          assigneeId === f.id && styles.selectChipTextActive,
                        ]}
                      >
                        {f.name.split(' ')[0]}
                      </Text>
                    </Pressable>
                  ))}
                </View>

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
                      Studio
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
                  <Text style={styles.toggleText}>Visible to client on their portal</Text>
                </Pressable>

                <ScalePressable
                  onPress={() => {
                    Keyboard.dismiss();
                    void handleSaveTask();
                  }}
                  disabled={saving}
                  style={styles.saveBtn}
                >
                  {saving ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.saveBtnText}>
                      {editingTask ? 'Save Changes' : 'Create Task'}
                    </Text>
                  )}
                </ScalePressable>
              </View>
            </ScrollView>
      </BottomSheetModal>

      <BottomSheetModal
        visible={selectedTask !== null}
        onClose={() => {
          setSelectedTask(null);
          setConfirmDelete(false);
        }}
        paddingBottom={Math.max(insets.bottom, 24) + 12}
      >
        {selectedTask ? (
          <>
            <View style={styles.rowBetween}>
              <View style={styles.detailBadgesRow}>
                <StatusPill
                  label={selectedTask.priority}
                  tone={priorityTone(selectedTask.priority)}
                />
                <StatusPill
                  label={selectedTask.status.replace('_', ' ')}
                  tone={statusTone(selectedTask.status)}
                />
                {!selectedTask.client_visible ? (
                  <StatusPill label="Internal" tone="dark" />
                ) : null}
              </View>
              <Pressable onPress={() => setSelectedTask(null)} style={styles.closeBtn}>
                <Ionicons name="close" size={20} color={GladColors.fg} />
              </Pressable>
            </View>

            <ScrollView
              bounces={false}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.sheetBody}
            >
              <Text style={styles.sheetTitle}>{selectedTask.title}</Text>

              {selectedTask.description ? (
                <View style={styles.detailSummaryBox}>
                  <Text style={styles.detailSummaryText}>{selectedTask.description}</Text>
                </View>
              ) : null}

              <View style={styles.detailCardBox}>
                <DetailRow label="Assignee" value={selectedTask.assignee_name} />
                <DetailRow
                  label="Created by"
                  value={selectedTask.created_by_name || 'Studio'}
                />
                <DetailRow
                  label="Project"
                  value={selectedTask.project_name ?? 'Studio Internal'}
                />
                <DetailRow
                  label="Portal"
                  value={selectedTask.client_visible ? 'Client Visible' : 'Internal Only'}
                />
              </View>

              {isOwnTask(selectedTask) ? (
                <>
                  <Text style={styles.fieldLabel}>Update Status</Text>
                  <View style={styles.chipWrap}>
                    {(['todo', 'in_progress', 'in_review', 'done'] as const).map((st) => (
                      <ScalePressable
                        key={st}
                        onPress={() => void handleSetStatus(selectedTask, st)}
                        style={[
                          styles.selectChip,
                          selectedTask.status === st && styles.selectChipActive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.selectChipText,
                            selectedTask.status === st && styles.selectChipTextActive,
                          ]}
                        >
                          {st.replace('_', ' ')}
                        </Text>
                      </ScalePressable>
                    ))}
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
                          onPress={() => void handleDeleteTask(selectedTask)}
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
                          onPress={() => openEditTaskSheet(selectedTask)}
                          style={styles.editBtn}
                        >
                          <Ionicons name="create-outline" size={15} color={GladColors.primary} />
                          <Text style={styles.editBtnText}>Edit Task</Text>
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
                </>
              ) : (
                <View style={styles.readOnlyNote}>
                  <Ionicons name="lock-closed-outline" size={14} color={GladColors.fgMuted} />
                  <Text style={styles.readOnlyText}>
                    Created by {selectedTask.created_by_name || 'another founder'} · View only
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
  screen: { flex: 1, backgroundColor: GladColors.bg },
  body: { flex: 1 },
  container: { paddingHorizontal: GladSpacing.lg, paddingBottom: 40, gap: 14 },
  addCircleBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: GladColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterScroll: { flexGrow: 0, flexShrink: 0 },
  filterRow: { gap: 8, paddingVertical: 6, paddingHorizontal: 2 },
  filterChip: {
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: GladRadii.pill,
    backgroundColor: GladColors.surface,
    ...GladShadows.card,
  },
  filterChipActive: { backgroundColor: GladColors.dark },
  filterText: {
    fontFamily: GladFonts.semibold,
    fontSize: 12.5,
    color: GladColors.fgMuted,
    textTransform: 'capitalize',
  },
  filterTextActive: { color: '#FFFFFF' },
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
    padding: 16,
    gap: 8,
    overflow: 'hidden',
    ...GladShadows.card,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  taskTitle: { fontFamily: GladFonts.bold, fontSize: 16, color: GladColors.fg },
  taskDesc: { fontFamily: GladFonts.regular, fontSize: 13.5, lineHeight: 19, color: GladColors.fgMuted },
  metaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: GladColors.line,
  },
  assigneeWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  metaText: {
    fontFamily: GladFonts.medium,
    fontSize: 12,
    color: GladColors.fgMuted,
    flex: 1,
    minWidth: 0,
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
  textArea: { minHeight: 74, textAlignVertical: 'top' },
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
  detailBadgesRow: {
    flex: 1,
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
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
  ownerActionsWrap: {
    marginTop: 6,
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
