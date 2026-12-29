import React, { useCallback, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ImageSourcePropType,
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
import { useFocusEffect } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import {
  AnimatedSection,
  BottomSheetModal,
  BrandHeader,
  CardDetailsButton,
  DetailRow,
  KeyboardAwareScrollView,
  KeyboardField,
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
import { gladApi, LeadItem } from '@/lib/api';

const LEAD_FILTERS: ('all' | LeadItem['status'])[] = [
  'all',
  'new',
  'contacted',
  'scoped',
  'won',
];

const LEAD_RADAR_ART =
  require('../../../assets/images/cards/leads-radar.jpg') as ImageSourcePropType;

const LEAD_STATUS_THUMBS: Record<
  LeadItem['status'],
  { bg: string; image: ImageSourcePropType }
> = {
  new: {
    bg: '#EAF3FC',
    image: LEAD_RADAR_ART,
  },
  contacted: {
    bg: '#FCF5E3',
    image: require('../../../assets/images/cards/mail-card.jpg') as ImageSourcePropType,
  },
  scoped: {
    bg: '#EFEDFA',
    image: require('../../../assets/images/cards/stage-prototype.jpg') as ImageSourcePropType,
  },
  won: {
    bg: '#E8F3EB',
    image: require('../../../assets/images/cards/stage-launched.jpg') as ImageSourcePropType,
  },
  archived: {
    bg: '#ECEEFA',
    image: require('../../../assets/images/cards/github-card.jpg') as ImageSourcePropType,
  },
};

const BUDGET_TIERS = [
  'MVP Sprint (3-4 wks)',
  'Dedicated Build (4-8 wks)',
  'Full Lifecycle Partnership',
];

const PARTNERS = [
  'Arjun Singh Rajput',
  'Jatin Khetan',
  'Parth Garg',
  'Somesh Rajput',
];

function getSlaBadge(slaIso: string, status: LeadItem['status']) {
  if (status !== 'new') {
    return {
      label: status,
      tone: status === 'won' ? ('success' as const) : ('neutral' as const),
    };
  }
  const diffMs = new Date(slaIso).getTime() - Date.now();
  if (diffMs <= 0) return { label: 'SLA overdue', tone: 'danger' as const };
  const hrs = Math.floor(diffMs / (1000 * 60 * 60));
  return { label: `${hrs}h SLA left`, tone: 'warning' as const };
}

export default function LeadsScreen() {
  const { user, token, refreshAccounts } = useAuth();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const isFounder = user?.role === 'founder';
  const { scrollY, headerHeight, setHeaderHeight } = useCollapsingHeader();

  const [leads, setLeads] = useState<LeadItem[]>([]);
  const [filter, setFilter] = useState<'all' | LeadItem['status']>('all');
  const [selectedLead, setSelectedLead] = useState<LeadItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [showComposer, setShowComposer] = useState(false);
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  const [company, setCompany] = useState(user?.org_name ?? '');
  const [budget, setBudget] = useState(BUDGET_TIERS[1]);
  const [timeline, setTimeline] = useState('Within 4 weeks');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submittedNotice, setSubmittedNotice] = useState<string | null>(null);

  const load = useCallback(
    async (isRefresh = false) => {
      if (!token || !isFounder) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const res = await gladApi.getLeads(token);
        setLeads(res.leads);
        if (isRefresh) {
          toast.success('Leads synced');
        }
      } catch (err) {
        toast.error(err instanceof Error ? err.message : 'Unable to load leads');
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

  const visibleLeads = useMemo(() => {
    if (filter === 'all') return leads;
    return leads.filter((l) => l.status === filter);
  }, [leads, filter]);

  const handleLeadUpdate = async (
    lead: LeadItem,
    patch: { status?: LeadItem['status']; assignedPartner?: string }
  ) => {
    if (!token) return;
    try {
      const res = await gladApi.updateLead(lead.id, patch, token);
      setLeads((prev) => prev.map((l) => (l.id === lead.id ? res.lead : l)));
      setSelectedLead((curr) => (curr?.id === lead.id ? res.lead : curr));
      toast.success(
        patch.status
          ? `Lead moved to ${patch.status}`
          : `Assigned to ${patch.assignedPartner}`
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to update lead');
    }
  };

  const handleCreateBrief = async () => {
    const cleanDesc = description.trim();
    const cleanEmail = (isFounder ? email : user?.email ?? email).trim();
    const cleanName = (isFounder ? name : user?.name ?? name).trim();
    const cleanCompany = (isFounder ? company : user?.org_name ?? company).trim();

    if (!cleanName || !cleanEmail || cleanDesc.length < 10) {
      toast.error('Incomplete brief', 'Add contact details and at least 10 characters on scope.');
      return;
    }

    setSubmitting(true);
    setSubmittedNotice(null);
    try {
      const res = await gladApi.createLead({
        name: cleanName,
        email: cleanEmail,
        company: cleanCompany,
        budgetRange: budget,
        desiredTimeline: timeline,
        projectDescription: cleanDesc,
        source: isFounder ? 'manual' : 'mobile_app',
      });
      if (isFounder) {
        setLeads((prev) => [res.lead, ...prev]);
        setShowComposer(false);
        toast.success(`Added lead ${res.lead.name}`);
      } else {
        setSubmittedNotice(
          'Your scope brief has entered the Vrindavan founder queue. Guaranteed reply in < 24h.'
        );
        toast.success('Scope brief sent');
      }
      setDescription('');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to submit brief');
    } finally {
      setSubmitting(false);
    }
  };

  if (!isFounder) {
    return (
      <SafeAreaView style={styles.safe} edges={['top']}>
        <View style={styles.body}>
          <BrandHeader
            fixed
            scrollY={scrollY}
            onHeightChange={setHeaderHeight}
            onSync={() => {
              setRefreshing(true);
              void refreshAccounts().finally(() => setRefreshing(false));
            }}
            isSyncing={refreshing}
            eyebrow="New Engagement"
            title="Scope a Build"
            subtitle="Direct brief into our founding partner queue — prototype by Week 2."
            rightBadge={{ label: '< 24h Reply', tone: 'primary' }}
          />
          <KeyboardAwareScrollView
            scrollY={scrollY}
            basePaddingBottom={120}
            contentContainerStyle={[
              styles.container,
              { paddingTop: headerHeight + 10 },
            ]}
            showsVerticalScrollIndicator={false}
          >

          {submittedNotice ? (
            <AnimatedSection style={styles.successBanner}>
              <Ionicons name="checkmark-circle" size={18} color={GladColors.success} />
              <Text style={styles.successText}>{submittedNotice}</Text>
            </AnimatedSection>
          ) : (
            <AnimatedSection delay={35} style={styles.spotlightCard}>
              <View style={[styles.spotlightThumb, { backgroundColor: '#EAF3FC' }]}>
                <Image
                  source={LEAD_RADAR_ART}
                  resizeMode="cover"
                  style={styles.spotlightThumbImg}
                />
              </View>
              <View style={styles.spotlightCopy}>
                <Text style={styles.spotlightTitle}>Direct Founder Queue</Text>
                <Text style={styles.spotlightSub} numberOfLines={2}>
                  Clickable prototype by Week 2 · Guaranteed &lt;24h reply
                </Text>
              </View>
            </AnimatedSection>
          )}

          <AnimatedSection delay={60} style={styles.card}>
            <Text style={styles.cardTitle}>Engagement Tier</Text>
            <View style={styles.tierList}>
              {BUDGET_TIERS.map((tier) => {
                const active = budget === tier;
                return (
                  <ScalePressable
                    key={tier}
                    onPress={() => setBudget(tier)}
                    style={[styles.tierChip, active && styles.tierChipActive]}
                  >
                    <Text style={[styles.tierChipText, active && styles.tierChipTextActive]}>
                      {tier}
                    </Text>
                    {active && <Ionicons name="checkmark-circle" size={17} color="#FFFFFF" />}
                  </ScalePressable>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>Target Timeline</Text>
            <KeyboardField>
              {(onFieldFocus) => (
                <TextInput
                  value={timeline}
                  onFocus={onFieldFocus}
                  onChangeText={setTimeline}
                  placeholder="e.g. Q1 launch / Within 4 weeks"
                  placeholderTextColor={GladColors.fgDim}
                  style={styles.input}
                />
              )}
            </KeyboardField>

            <Text style={styles.fieldLabel}>What are we building?</Text>
            <KeyboardField>
              {(onFieldFocus) => (
                <TextInput
                  value={description}
                  onFocus={onFieldFocus}
                  onChangeText={setDescription}
                  placeholder="Describe the mobile workflow, AI assistant, or CRM module..."
                  placeholderTextColor={GladColors.fgDim}
                  multiline
                  style={[styles.input, styles.textArea]}
                />
              )}
            </KeyboardField>

            <ScalePressable
              onPress={() => {
                Keyboard.dismiss();
                void handleCreateBrief();
              }}
              disabled={submitting}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryBtnText}>
                {submitting ? 'Sending to Partners…' : 'Send Scope Brief'}
              </Text>
              <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
            </ScalePressable>
          </AnimatedSection>
          </KeyboardAwareScrollView>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.body}>
        <BrandHeader
          fixed
          scrollY={scrollY}
          onHeightChange={setHeaderHeight}
          onSync={() => void load(true)}
          isSyncing={refreshing}
          eyebrow="Inbound Pipeline"
          title="Lead Radar"
          subtitle="Triage client inquiries and assign founding partners within 24h."
          rightAction={{
            icon: showComposer ? 'close' : 'add',
            onPress: () => setShowComposer((v) => !v),
            variant: 'primary',
            accessibilityLabel: showComposer ? 'Close form' : 'Add lead',
          }}
        />
        <KeyboardAwareScrollView
          scrollY={scrollY}
          basePaddingBottom={120}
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

        {showComposer && (
          <AnimatedSection style={styles.card}>
            <Text style={styles.cardTitle}>Capture Inbound / Referral Lead</Text>
            <KeyboardField>
              {(onFieldFocus) => (
                <TextInput
                  value={name}
                  onFocus={onFieldFocus}
                  onChangeText={setName}
                  placeholder="Contact Name"
                  placeholderTextColor={GladColors.fgDim}
                  style={styles.input}
                />
              )}
            </KeyboardField>
            <KeyboardField>
              {(onFieldFocus) => (
                <TextInput
                  value={email}
                  onFocus={onFieldFocus}
                  onChangeText={setEmail}
                  placeholder="Email"
                  placeholderTextColor={GladColors.fgDim}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  style={styles.input}
                />
              )}
            </KeyboardField>
            <KeyboardField>
              {(onFieldFocus) => (
                <TextInput
                  value={company}
                  onFocus={onFieldFocus}
                  onChangeText={setCompany}
                  placeholder="Company / Firm"
                  placeholderTextColor={GladColors.fgDim}
                  style={styles.input}
                />
              )}
            </KeyboardField>
            <KeyboardField>
              {(onFieldFocus) => (
                <TextInput
                  value={description}
                  onFocus={onFieldFocus}
                  onChangeText={setDescription}
                  placeholder="Scope & requirements..."
                  placeholderTextColor={GladColors.fgDim}
                  multiline
                  style={[styles.input, styles.textArea]}
                />
              )}
            </KeyboardField>
            <ScalePressable
              onPress={() => {
                Keyboard.dismiss();
                void handleCreateBrief();
              }}
              disabled={submitting}
              style={styles.primaryBtn}
            >
              <Text style={styles.primaryBtnText}>
                {submitting ? 'Saving…' : 'Save Lead'}
              </Text>
            </ScalePressable>
          </AnimatedSection>
        )}

        {!showComposer ? (
          <AnimatedSection delay={30}>
            <ScalePressable
              onPress={() => setFilter((curr) => (curr === 'new' ? 'all' : 'new'))}
              style={styles.radarBannerCard}
            >
              <Image
                source={LEAD_RADAR_ART}
                resizeMode="contain"
                style={styles.radarBannerImg}
              />
              <View style={styles.radarBannerCopy}>
                <StatusPill
                  label={
                    leads.filter((l) => l.status === 'new').length === 0
                      ? 'SLA Clear'
                      : `${leads.filter((l) => l.status === 'new').length} Urgent <24h`
                  }
                  tone={
                    leads.filter((l) => l.status === 'new').length === 0
                      ? 'success'
                      : 'warning'
                  }
                />
                <Text style={styles.radarBannerTitle}>24h Inbound SLA Radar</Text>
                <Text style={styles.radarBannerSub} numberOfLines={1}>
                  Tap to toggle awaiting triage ({leads.length} total)
                </Text>
              </View>
            </ScalePressable>
          </AnimatedSection>
        ) : null}

        <ScrollView
          horizontal
          style={styles.filterScroll}
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.filterRow}
        >
          {LEAD_FILTERS.map((f) => {
            const active = filter === f;
            return (
              <ScalePressable
                key={f}
                onPress={() => setFilter(f)}
                style={[styles.filterChip, active && styles.filterChipActive]}
              >
                <Text style={[styles.filterText, active && styles.filterTextActive]}>
                  {f === 'all' ? 'All' : f.charAt(0).toUpperCase() + f.slice(1)}
                </Text>
              </ScalePressable>
            );
          })}
        </ScrollView>

        {loading && leads.length === 0 ? (
          <View style={styles.loadingWrap}>
            <ActivityIndicator size="large" color={GladColors.primary} />
          </View>
        ) : (
          visibleLeads.map((lead, idx) => {
            const badge = getSlaBadge(lead.sla_deadline_at, lead.status);
            const ownerFirst = lead.assigned_partner
              ? lead.assigned_partner.split(' ')[0]
              : 'Unassigned';

            const thumb = LEAD_STATUS_THUMBS[lead.status] ?? LEAD_STATUS_THUMBS.new;
            return (
              <AnimatedSection key={lead.id} delay={idx * 45} style={styles.card}>
                <View style={styles.leadHeaderRow}>
                  <View style={[styles.leadThumbWrap, { backgroundColor: thumb.bg }]}>
                    <Image
                      source={thumb.image}
                      resizeMode="cover"
                      style={styles.leadThumbImg}
                    />
                  </View>
                  <View style={styles.leadHeaderText}>
                    <View style={styles.rowBetween}>
                      <Text style={styles.cardTitle} numberOfLines={1}>
                        {lead.company || lead.name}
                      </Text>
                      <StatusPill label={badge.label} tone={badge.tone} />
                    </View>

                    <Text style={styles.metaText} numberOfLines={1}>
                      {lead.name} · {lead.budget_range}
                    </Text>
                  </View>
                </View>

                <View style={styles.cardFooter}>
                  <Text style={styles.ownerText} numberOfLines={1}>
                    Owner: {ownerFirst}
                  </Text>
                  <CardDetailsButton onPress={() => setSelectedLead(lead)} />
                </View>
              </AnimatedSection>
            );
          })
        )}
        </KeyboardAwareScrollView>
      </View>

      <BottomSheetModal
        visible={selectedLead !== null}
        onClose={() => setSelectedLead(null)}
        paddingBottom={Math.max(insets.bottom, 24) + 12}
      >
        {selectedLead ? (
          <>
            <View style={styles.rowBetween}>
              <View style={styles.sheetHeaderCopy}>
                <Text style={styles.sheetTitle} numberOfLines={2}>
                  {selectedLead.company || selectedLead.name}
                </Text>
                <StatusPill
                  label={getSlaBadge(selectedLead.sla_deadline_at, selectedLead.status).label}
                  tone={getSlaBadge(selectedLead.sla_deadline_at, selectedLead.status).tone}
                />
              </View>
              <Pressable onPress={() => setSelectedLead(null)} style={styles.closeBtn}>
                <Ionicons name="close" size={20} color={GladColors.fg} />
              </Pressable>
            </View>

            {!showComposer ? (
          <AnimatedSection delay={30}>
            <ScalePressable
              onPress={() => setFilter((curr) => (curr === 'new' ? 'all' : 'new'))}
              style={styles.radarBannerCard}
            >
              <Image
                source={LEAD_RADAR_ART}
                resizeMode="contain"
                style={styles.radarBannerImg}
              />
              <View style={styles.radarBannerCopy}>
                <StatusPill
                  label={
                    leads.filter((l) => l.status === 'new').length === 0
                      ? 'SLA Clear'
                      : `${leads.filter((l) => l.status === 'new').length} Urgent <24h`
                  }
                  tone={
                    leads.filter((l) => l.status === 'new').length === 0
                      ? 'success'
                      : 'warning'
                  }
                />
                <Text style={styles.radarBannerTitle}>24h Inbound SLA Radar</Text>
                <Text style={styles.radarBannerSub} numberOfLines={1}>
                  Tap to toggle awaiting triage ({leads.length} total)
                </Text>
              </View>
            </ScalePressable>
          </AnimatedSection>
        ) : null}

        <ScrollView
              bounces={false}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.sheetScroll}
            >
              <View style={styles.detailCardBox}>
                <DetailRow label="Contact" value={selectedLead.name} />
                <DetailRow label="Email" value={selectedLead.email} />
                <DetailRow label="Budget" value={selectedLead.budget_range} />
                <DetailRow label="Timeline" value={selectedLead.desired_timeline} />
                <DetailRow label="Source" value={selectedLead.source.replace('_', ' ')} />
              </View>

              <View style={styles.scopeBox}>
                <Text style={styles.fieldLabel}>Scope &amp; Requirements</Text>
                <Text style={styles.bodyText}>{selectedLead.project_description}</Text>
              </View>

              <View style={styles.partnerRow}>
                <Text style={styles.partnerLabel}>Owner</Text>
                {PARTNERS.map((partner) => {
                  const first = partner.split(' ')[0];
                  const selected = selectedLead.assigned_partner === partner;
                  return (
                    <Pressable
                      key={partner}
                      onPress={() => handleLeadUpdate(selectedLead, { assignedPartner: partner })}
                      style={[styles.partnerChip, selected && styles.partnerChipActive]}
                    >
                      <Text
                        style={[
                          styles.partnerChipText,
                          selected && styles.partnerChipTextActive,
                        ]}
                      >
                        {first}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>

              <View style={styles.statusActions}>
                {(['contacted', 'scoped', 'won', 'archived'] as const).map((nextStatus) => {
                  if (selectedLead.status === nextStatus) return null;
                  return (
                    <ScalePressable
                      key={nextStatus}
                      onPress={() => handleLeadUpdate(selectedLead, { status: nextStatus })}
                      style={styles.actionChip}
                    >
                      <Text style={styles.actionChipText}>Mark {nextStatus}</Text>
                    </ScalePressable>
                  );
                })}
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
  container: { paddingHorizontal: GladSpacing.lg, gap: 14 },
  circleAddBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: GladColors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...GladShadows.card,
  },
  filterScroll: { flexGrow: 0, flexShrink: 0 },
  filterRow: { gap: 8, paddingVertical: 6, paddingHorizontal: 2 },
  filterChip: {
    paddingHorizontal: 16,
    paddingVertical: 9,
    borderRadius: GladRadii.pill,
    backgroundColor: GladColors.surface,
    ...GladShadows.card,
  },
  filterChipActive: { backgroundColor: GladColors.dark },
  filterText: {
    fontFamily: GladFonts.semibold,
    fontSize: 12.5,
    color: GladColors.fgMuted,
  },
  filterTextActive: { color: '#FFFFFF' },
  loadingWrap: { paddingVertical: 48, alignItems: 'center' },
  radarBannerCard: {
    backgroundColor: '#EAF3FC',
    borderRadius: GladRadii.xl,
    padding: 16,
    minHeight: 108,
    overflow: 'hidden',
    position: 'relative',
    justifyContent: 'center',
    ...GladShadows.card,
  },
  radarBannerImg: {
    position: 'absolute',
    right: -18,
    top: -12,
    bottom: -12,
    width: '54%',
    height: '124%',
    zIndex: 1,
  },
  radarBannerCopy: {
    gap: 5,
    maxWidth: '66%',
    zIndex: 2,
  },
  radarBannerTitle: {
    fontFamily: GladFonts.bold,
    fontSize: 16,
    color: GladColors.fg,
  },
  radarBannerSub: {
    fontFamily: GladFonts.medium,
    fontSize: 12,
    color: 'rgba(11, 17, 32, 0.64)',
  },
  spotlightCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.xl,
    padding: 12,
    ...GladShadows.card,
  },
  spotlightThumb: {
    width: 48,
    height: 48,
    borderRadius: 15,
    overflow: 'hidden',
    flexShrink: 0,
  },
  spotlightThumbImg: {
    width: '100%',
    height: '100%',
  },
  spotlightCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  spotlightTitle: {
    fontFamily: GladFonts.bold,
    fontSize: 14.5,
    color: GladColors.fg,
  },
  spotlightSub: {
    fontFamily: GladFonts.medium,
    fontSize: 12,
    lineHeight: 17,
    color: GladColors.fgMuted,
  },
  leadHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  leadThumbWrap: {
    width: 44,
    height: 44,
    borderRadius: 14,
    overflow: 'hidden',
    position: 'relative',
    flexShrink: 0,
  },
  leadThumbImg: {
    position: 'absolute',
    right: -4,
    bottom: -4,
    width: '135%',
    height: '135%',
  },
  leadHeaderText: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  card: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.xl,
    padding: 18,
    gap: 10,
    overflow: 'hidden',
    ...GladShadows.card,
  },
  rowBetween: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  cardTitle: {
    fontFamily: GladFonts.bold,
    fontSize: 17,
    color: GladColors.fg,
    flex: 1,
  },
  metaText: { fontFamily: GladFonts.medium, fontSize: 12.5, color: GladColors.fgMuted },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 10,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: GladColors.line,
  },
  ownerText: {
    fontFamily: GladFonts.semibold,
    fontSize: 12.5,
    color: GladColors.fgMuted,
    flex: 1,
    minWidth: 0,
  },
  sheetHeaderCopy: {
    flex: 1,
    minWidth: 0,
    gap: 6,
  },
  sheetTitle: {
    fontFamily: GladFonts.bold,
    fontSize: 19,
    color: GladColors.fg,
  },
  closeBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: GladColors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetScroll: { gap: 14, paddingBottom: 8 },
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
    gap: 6,
  },
  bodyText: { fontFamily: GladFonts.regular, fontSize: 13.5, lineHeight: 20, color: GladColors.fgMuted },
  partnerRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: GladColors.line,
  },
  partnerLabel: {
    fontFamily: GladFonts.semibold,
    fontSize: 12,
    color: GladColors.fgMuted,
    marginRight: 4,
  },
  partnerChip: {
    paddingHorizontal: 11,
    paddingVertical: 5,
    borderRadius: GladRadii.pill,
    backgroundColor: GladColors.surface2,
  },
  partnerChipActive: { backgroundColor: GladColors.primarySoft },
  partnerChipText: { fontFamily: GladFonts.medium, fontSize: 12, color: GladColors.fgMuted },
  partnerChipTextActive: { fontFamily: GladFonts.bold, color: GladColors.primary },
  statusActions: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  actionChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: GladRadii.pill,
    backgroundColor: GladColors.surface2,
  },
  actionChipText: { fontFamily: GladFonts.semibold, fontSize: 12, color: GladColors.fg },
  fieldLabel: { fontFamily: GladFonts.semibold, fontSize: 12.5, color: GladColors.fg, marginTop: 4 },
  tierList: { gap: 8 },
  tierChip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderRadius: GladRadii.md,
    backgroundColor: GladColors.surface2,
  },
  tierChipActive: { backgroundColor: GladColors.primary },
  tierChipText: { fontFamily: GladFonts.semibold, fontSize: 13.5, color: GladColors.fg },
  tierChipTextActive: { color: '#FFFFFF' },
  input: {
    backgroundColor: GladColors.bg,
    borderRadius: GladRadii.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: GladFonts.regular,
    fontSize: 14,
    color: GladColors.fg,
  },
  textArea: { minHeight: 96, textAlignVertical: 'top' },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: GladColors.primary,
    borderRadius: GladRadii.pill,
    paddingVertical: 14,
    marginTop: 4,
  },
  primaryBtnText: { fontFamily: GladFonts.bold, color: '#FFFFFF', fontSize: 14.5 },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: GladColors.successSoft,
    borderRadius: GladRadii.lg,
    padding: 14,
  },
  successText: { fontFamily: GladFonts.semibold, color: GladColors.success, fontSize: 13, flex: 1 },
});
