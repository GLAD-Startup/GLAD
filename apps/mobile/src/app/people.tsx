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
import { AppUser, gladApi } from '@/lib/api';

const STATUS_CYCLE: ('active' | 'busy' | 'away')[] = ['active', 'busy', 'away'];

export default function PeopleScreen() {
  const { token, refreshAccounts } = useAuth();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { scrollY, scrollHandler, headerHeight, setHeaderHeight } = useCollapsingHeader();

  const [people, setPeople] = useState<AppUser[]>([]);
  const [filter, setFilter] = useState<'all' | 'founder' | 'client'>('all');
  const [selectedPerson, setSelectedPerson] = useState<AppUser | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [composerOpen, setComposerOpen] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'client' | 'founder'>('client');
  const [title, setTitle] = useState('');
  const [orgName, setOrgName] = useState('');
  const [focusArea, setFocusArea] = useState('');
  const [saving, setSaving] = useState(false);

  const formRef = useRef<React.ComponentRef<typeof View> | null>(null);
  const { animatedShiftStyle, registerFocusedView } = useKeyboardShift(18);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!token) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await gladApi.getUsers(token);
        setPeople(res.users);
        if (isRefresh) {
          toast.success('Directory synced');
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Unable to load directory');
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

  const visiblePeople = useMemo(() => {
    if (filter === 'all') return people;
    return people.filter((p) => p.role === filter);
  }, [people, filter]);

  const handleSetStatus = async (
    person: AppUser,
    next: 'active' | 'busy' | 'away'
  ) => {
    if (!token) return;
    if ((person.status ?? 'active') === next) return;
    try {
      const res = await gladApi.updateUser(person.id, { status: next }, token);
      setPeople((prev) =>
        prev.map((p) => (p.id === person.id ? { ...p, ...res.user } : p))
      );
      setSelectedPerson((curr) =>
        curr?.id === person.id ? { ...curr, ...res.user } : curr
      );
      toast.success(`${person.name.split(' ')[0]} marked ${next}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Could not update status');
    }
  };

  const handleCycleStatus = async (person: AppUser) => {
    const current = (person.status ?? 'active') as 'active' | 'busy' | 'away';
    const next = STATUS_CYCLE[(STATUS_CYCLE.indexOf(current) + 1) % STATUS_CYCLE.length];
    await handleSetStatus(person, next);
  };

  const handleCreatePerson = async () => {
    if (!token) return;
    if (name.trim().length < 2 || !email.includes('@')) {
      toast.error('Invalid details', 'Enter a valid name and email address.');
      return;
    }
    setSaving(true);
    try {
      const res = await gladApi.createUser(
        {
          name: name.trim(),
          email: email.trim().toLowerCase(),
          role,
          title: title.trim() || (role === 'founder' ? 'Partner' : 'Client Stakeholder'),
          orgName: orgName.trim() || (role === 'founder' ? 'GLAD Studio' : 'Client Org'),
          focusArea: focusArea.trim(),
        },
        token
      );
      setPeople((prev) => [res.user, ...prev]);
      await refreshAccounts();
      setName('');
      setEmail('');
      setTitle('');
      setOrgName('');
      setFocusArea('');
      setComposerOpen(false);
      toast.success(`Added ${res.user.name}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to add user');
    } finally {
      setSaving(false);
    }
  };

  const statusTone = (status?: AppUser['status']) => {
    if (status === 'active') return 'success' as const;
    if (status === 'busy') return 'warning' as const;
    if (status === 'away') return 'danger' as const;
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
          eyebrow="Directory"
          title="Founders & Clients"
          subtitle={`${people.filter((p) => p.role === 'founder').length} founders · ${people.filter((p) => p.role === 'client').length} clients`}
          rightAction={{
            icon: 'person-add-outline',
            onPress: () => setComposerOpen(true),
            variant: 'primary',
            accessibilityLabel: 'Add member',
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

        <View style={styles.filterRow}>
          {(['all', 'founder', 'client'] as const).map((f) => {
            const active = filter === f;
            return (
              <ScalePressable
                key={f}
                onPress={() => setFilter(f)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {f === 'all' ? 'All' : f === 'founder' ? 'Founders' : 'Clients'}
                </Text>
              </ScalePressable>
            );
          })}
        </View>

        {loading && people.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={GladColors.primary} />
          </View>
        ) : (
          visiblePeople.map((person, idx) => (
            <AnimatedSection key={person.id} delay={idx * 40} style={styles.card}>
              <View style={styles.rowBetween}>
                <View style={styles.personLeft}>
                  <FounderAvatar
                    name={person.name}
                    email={person.email}
                    size={46}
                    borderRadius={15}
                    fallbackBg={
                      person.role === 'founder'
                        ? GladColors.dark
                        : GladColors.primarySoft
                    }
                    fallbackTextColor={
                      person.role === 'founder'
                        ? GladColors.cyanAccent
                        : GladColors.primaryInk
                    }
                  />
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={styles.personName} numberOfLines={1}>
                      {person.name}
                    </Text>
                    <Text style={styles.metaText} numberOfLines={1}>
                      {person.title} · {person.org_name}
                    </Text>
                  </View>
                </View>

                <ScalePressable
                  onPress={() => void handleCycleStatus(person)}
                >
                  <StatusPill
                    label={person.status ?? 'active'}
                    tone={statusTone(person.status)}
                  />
                </ScalePressable>
              </View>

              <View style={styles.footerRow}>
                <Text style={styles.emailText} numberOfLines={1}>
                  {person.email}
                </Text>
                <CardDetailsButton onPress={() => setSelectedPerson(person)} />
              </View>
            </AnimatedSection>
          ))
        )}
        </Animated.ScrollView>
        <BottomEdgeFade />
      </View>

      <BottomSheetModal
        visible={composerOpen}
        onClose={() => setComposerOpen(false)}
        paddingBottom={Math.max(insets.bottom, 24) + 12}
        shiftStyle={animatedShiftStyle}
      >
        <View style={styles.rowBetween}>
              <Text style={styles.sheetTitle}>Add Founder or Client</Text>
              <Pressable onPress={() => setComposerOpen(false)} style={styles.closeBtn}>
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
                <View style={styles.chipWrap}>
                  {(['client', 'founder'] as const).map((r) => (
                    <Pressable
                      key={r}
                      onPress={() => setRole(r)}
                      style={[styles.selectChip, role === r && styles.selectChipActive]}
                    >
                      <Text
                        style={[
                          styles.selectChipText,
                          role === r && styles.selectChipTextActive,
                        ]}
                      >
                        {r}
                      </Text>
                    </Pressable>
                  ))}
                </View>

                <TextInput
                  value={name}
                  onFocus={() => registerFocusedView(formRef.current)}
                  onChangeText={setName}
                  placeholder="Full name"
                  placeholderTextColor={GladColors.fgDim}
                  style={styles.input}
                />
                <TextInput
                  value={email}
                  onFocus={() => registerFocusedView(formRef.current)}
                  onChangeText={setEmail}
                  placeholder="Email address"
                  placeholderTextColor={GladColors.fgDim}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  style={styles.input}
                />
                <TextInput
                  value={title}
                  onFocus={() => registerFocusedView(formRef.current)}
                  onChangeText={setTitle}
                  placeholder="Role / Title (e.g. Product Director)"
                  placeholderTextColor={GladColors.fgDim}
                  style={styles.input}
                />
                <TextInput
                  value={orgName}
                  onFocus={() => registerFocusedView(formRef.current)}
                  onChangeText={setOrgName}
                  placeholder="Organization name"
                  placeholderTextColor={GladColors.fgDim}
                  style={styles.input}
                />
                <TextInput
                  value={focusArea}
                  onFocus={() => registerFocusedView(formRef.current)}
                  onChangeText={setFocusArea}
                  placeholder="Current focus area (optional)"
                  placeholderTextColor={GladColors.fgDim}
                  style={styles.input}
                />

                <ScalePressable
                  onPress={() => {
                    Keyboard.dismiss();
                    void handleCreatePerson();
                  }}
                  disabled={saving}
                  style={styles.saveBtn}
                >
                  {saving ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.saveBtnText}>Add to Workspace</Text>
                  )}
                </ScalePressable>
              </View>
            </ScrollView>
      </BottomSheetModal>

      <BottomSheetModal
        visible={selectedPerson !== null}
        onClose={() => setSelectedPerson(null)}
        paddingBottom={Math.max(insets.bottom, 24) + 12}
      >
        {selectedPerson ? (
          <>
            <View style={styles.rowBetween}>
              <View style={[styles.personLeft, { flex: 1, marginRight: 8 }]}>
                <FounderAvatar
                  name={selectedPerson.name}
                  email={selectedPerson.email}
                  size={48}
                  borderRadius={16}
                  fallbackBg={
                    selectedPerson.role === 'founder'
                      ? GladColors.dark
                      : GladColors.primarySoft
                  }
                  fallbackTextColor={
                    selectedPerson.role === 'founder'
                      ? GladColors.cyanAccent
                      : GladColors.primaryInk
                  }
                />
                <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                  <Text style={styles.sheetTitle} numberOfLines={1}>
                    {selectedPerson.name}
                  </Text>
                  <StatusPill
                    label={selectedPerson.status ?? 'active'}
                    tone={statusTone(selectedPerson.status)}
                  />
                </View>
              </View>
              <Pressable onPress={() => setSelectedPerson(null)} style={styles.closeBtn}>
                <Ionicons name="close" size={20} color={GladColors.fg} />
              </Pressable>
            </View>

            <ScrollView
              bounces={false}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.sheetBody}
            >
              <View style={styles.detailCardBox}>
                <DetailRow label="Role" value={selectedPerson.role} />
                <DetailRow label="Title" value={selectedPerson.title} />
                <DetailRow label="Organization" value={selectedPerson.org_name} />
                <DetailRow label="Email" value={selectedPerson.email} />
                <DetailRow
                  label="Workload"
                  value={`${selectedPerson.open_tasks ?? 0} tasks · ${selectedPerson.project_count ?? 0} builds`}
                />
              </View>

              {selectedPerson.focus_area ? (
                <View style={styles.focusBox}>
                  <Text style={styles.focusText}>
                    Focus: {selectedPerson.focus_area}
                  </Text>
                </View>
              ) : null}

              <View style={styles.chipWrap}>
                {STATUS_CYCLE.map((st) => (
                    <ScalePressable
                      key={st}
                      onPress={() => void handleSetStatus(selectedPerson, st)}
                      style={[
                        styles.selectChip,
                        (selectedPerson.status ?? 'active') === st &&
                          styles.selectChipActive,
                      ]}
                    >
                      <Text
                        style={[
                          styles.selectChipText,
                          (selectedPerson.status ?? 'active') === st &&
                            styles.selectChipTextActive,
                        ]}
                      >
                        {st}
                      </Text>
                    </ScalePressable>
                ))}
              </View>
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
  addBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: GladColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterRow: { flexDirection: 'row', gap: 8 },
  filterChip: {
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: GladRadii.pill,
    backgroundColor: GladColors.surface,
    ...GladShadows.card,
  },
  filterChipActive: { backgroundColor: GladColors.dark },
  filterText: { fontFamily: GladFonts.semibold, fontSize: 12.5, color: GladColors.fgMuted },
  filterTextActive: { color: '#FFFFFF' },
  loadingWrap: { paddingVertical: 48, alignItems: 'center' },
  card: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.xl,
    padding: 16,
    gap: 10,
    overflow: 'hidden',
    ...GladShadows.card,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
  },
  personLeft: { flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1, minWidth: 0 },
  avatar: {
    width: 42,
    height: 42,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarDark: { backgroundColor: GladColors.dark },
  avatarBlue: { backgroundColor: GladColors.primarySoft },
  avatarText: { fontFamily: GladFonts.bold, fontSize: 13.5 },
  avatarTextDark: { color: GladColors.cyanAccent },
  avatarTextBlue: { color: GladColors.primaryInk },
  personName: { fontFamily: GladFonts.bold, fontSize: 15.5, color: GladColors.fg },
  metaText: { fontFamily: GladFonts.medium, fontSize: 12, color: GladColors.fgMuted },
  focusText: { fontFamily: GladFonts.regular, fontSize: 13, color: GladColors.fg },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: GladColors.line,
  },
  emailText: {
    fontFamily: GladFonts.semibold,
    fontSize: 12,
    color: GladColors.primary,
    flex: 1,
    minWidth: 0,
  },
  countsText: { fontFamily: GladFonts.medium, fontSize: 12, color: GladColors.fgMuted },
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
  chipWrap: { flexDirection: 'row', gap: 8 },
  selectChip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: GladRadii.pill,
    backgroundColor: GladColors.surface,
  },
  selectChipActive: { backgroundColor: GladColors.primary },
  selectChipText: {
    fontFamily: GladFonts.semibold,
    fontSize: 12.5,
    color: GladColors.fgMuted,
    textTransform: 'capitalize',
  },
  selectChipTextActive: { color: '#FFFFFF' },
  input: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: GladFonts.medium,
    fontSize: 14,
    color: GladColors.fg,
  },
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
  focusBox: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.lg,
    padding: 14,
  },
});
