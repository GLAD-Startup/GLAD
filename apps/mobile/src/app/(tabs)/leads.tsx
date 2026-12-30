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
  ModalSheetScrollView,
  ScalePressable,
  StatusPill,
  useCollapsingHeader,
} from '@/components/GladUi';
import { CompanyLogo } from '@/components/CompanyLogo';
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
import { gladApi, LeadItem } from '@/lib/api';

const LEAD_FILTERS: ('all' | LeadItem['status'])[] = [
  'all',
  'new',
  'contacted',
  'scoped',
  'won',
  'archived',
];

const LEAD_STATUSES: LeadItem['status'][] = [
  'new',
  'contacted',
  'scoped',
  'won',
  'archived',
];

const LEAD_RADAR_ART =
  require('../../../assets/images/cards/leads-radar.jpg') as ImageSourcePropType;

const BUDGET_TIERS = [
  'MVP Sprint (3-4 wks)',
  'Dedicated Build (4-8 wks)',
  'Full Lifecycle Partnership',
  '$15k – $40k',
  '$40k – $100k',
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
  const { user, token } = useAuth();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const { scrollY, headerHeight, setHeaderHeight } = useCollapsingHeader();

  const [leads, setLeads] = useState<LeadItem[]>([]);
  const [filter, setFilter] = useState<'all' | LeadItem['status']>('all');
  const [selectedLead, setSelectedLead] = useState<LeadItem | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const [composerOpen, setComposerOpen] = useState(false);
  const [editingLead, setEditingLead] = useState<LeadItem | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [company, setCompany] = useState('');
  const [budget, setBudget] = useState(BUDGET_TIERS[1]);
  const [timeline, setTimeline] = useState('Within 4 weeks');
  const [assignedPartner, setAssignedPartner] = useState(PARTNERS[0]);
  const [leadStatus, setLeadStatus] = useState<LeadItem['status']>('new');
  const [description, setDescription] = useState('');
  const [scopeNotes, setScopeNotes] = useState('');
  const [logoUrl, setLogoUrl] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const isOwnLead = useCallback(
    (lead: LeadItem) => {
      const owner = (lead.assigned_partner ?? '').trim().toLowerCase();
      if (!owner || owner === 'unassigned') return true;
      return owner === (user?.name ?? '').trim().toLowerCase();
    },
    [user?.name]
  );

  const load = useCallback(
    async (isRefresh = false) => {
      if (!token || user?.role !== 'founder') return;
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
    [token, user?.role, toast]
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

  const openCreateLeadSheet = () => {
    setEditingLead(null);
    setConfirmDelete(false);
    setName('');
    setEmail('');
    setCompany('');
    setBudget(BUDGET_TIERS[1]);
    setTimeline('Within 4 weeks');
    setAssignedPartner(user?.name || PARTNERS[0]);
    setLeadStatus('new');
    setDescription('');
    setScopeNotes('');
    setLogoUrl('');
    setComposerOpen(true);
  };

  const openEditLeadSheet = (lead: LeadItem) => {
    if (!isOwnLead(lead)) return;
    setSelectedLead(null);
    setConfirmDelete(false);
    setEditingLead(lead);
    setName(lead.name);
    setEmail(lead.email);
    setCompany(lead.company ?? '');
    setBudget(lead.budget_range || BUDGET_TIERS[1]);
    setTimeline(lead.desired_timeline || 'Flexible');
    setAssignedPartner(lead.assigned_partner || user?.name || PARTNERS[0]);
    setLeadStatus(lead.status);
    setDescription(lead.project_description ?? '');
    setScopeNotes(lead.scope_notes ?? '');
    setLogoUrl(lead.logo_url ?? '');
    setComposerOpen(true);
  };

  const handleLeadUpdate = async (
    lead: LeadItem,
    patch: { status?: LeadItem['status']; assignedPartner?: string }
  ) => {
    if (!token || !isOwnLead(lead)) return;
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

  const handleSaveLead = async () => {
    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanCompany = company.trim();
    const cleanDesc = description.trim();
    const cleanBudget = budget.trim() || 'Not sure yet';
    const cleanTimeline = timeline.trim() || 'Flexible';
    const cleanLogoUrl = logoUrl.trim();

    if (cleanName.length < 2 || !cleanEmail.includes('@') || cleanDesc.length < 4) {
      toast.error(
        'Incomplete lead',
        'Add contact name, valid email, and scope details.'
      );
      return;
    }

    if (cleanLogoUrl && !/^https?:\/\/.+/i.test(cleanLogoUrl)) {
      toast.error('Invalid logo URL', 'Use a full https:// or http:// image URL.');
      return;
    }

    setSubmitting(true);
    try {
      if (editingLead) {
        if (!token) return;
        const res = await gladApi.updateLead(
          editingLead.id,
          {
            name: cleanName,
            email: cleanEmail,
            company: cleanCompany,
            budgetRange: cleanBudget,
            desiredTimeline: cleanTimeline,
            projectDescription: cleanDesc,
            status: leadStatus,
            assignedPartner,
            scopeNotes: scopeNotes.trim(),
            logoUrl: cleanLogoUrl,
          },
          token
        );
        setLeads((prev) =>
          prev.map((l) => (l.id === editingLead.id ? res.lead : l))
        );
        setEditingLead(null);
        setComposerOpen(false);
        toast.success('Lead updated');
      } else {
        const res = await gladApi.createLead(
          {
            name: cleanName,
            email: cleanEmail,
            company: cleanCompany,
            budgetRange: cleanBudget,
            desiredTimeline: cleanTimeline,
            projectDescription: cleanDesc,
            source: 'manual',
            assignedPartner,
            logoUrl: cleanLogoUrl,
          },
          token ?? undefined
        );
        setLeads((prev) => [res.lead, ...prev]);
        setComposerOpen(false);
        toast.success(`Added lead ${res.lead.company || res.lead.name}`);
      }
    } catch (err) {
      toast.error(
        err instanceof Error
          ? err.message
          : editingLead
          ? 'Unable to update lead'
          : 'Unable to submit lead'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteLead = async (lead: LeadItem) => {
    if (!token || !isOwnLead(lead)) return;
    setDeleting(true);
    try {
      await gladApi.deleteLead(lead.id, token);
      setLeads((prev) => prev.filter((l) => l.id !== lead.id));
      setSelectedLead(null);
      setConfirmDelete(false);
      toast.success('Lead deleted');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to delete lead');
    } finally {
      setDeleting(false);
    }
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
          eyebrow="Inbound Pipeline"
          title="Lead Radar"
          subtitle="Triage client inquiries and assign founding partners within 24h."
          rightAction={{
            icon: 'add',
            onPress: openCreateLeadSheet,
            variant: 'primary',
            accessibilityLabel: 'Add lead',
          }}
        />
        <KeyboardAwareScrollView
          scrollY={scrollY}
          basePaddingBottom={144}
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
              <TappingHandLoader />
            </View>
          ) : visibleLeads.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="radio-outline" size={20} color={GladColors.fgDim} />
              <Text style={styles.emptyText}>No leads in this stage yet.</Text>
            </View>
          ) : (
            visibleLeads.map((lead, idx) => {
              const badge = getSlaBadge(lead.sla_deadline_at, lead.status);
              const ownerFirst = lead.assigned_partner
                ? lead.assigned_partner.split(' ')[0]
                : 'Unassigned';

              return (
                <AnimatedSection key={lead.id} delay={idx * 45} style={styles.card}>
                  <View style={styles.leadHeaderRow}>
                    <CompanyLogo
                      company={lead.company || lead.name}
                      email={lead.email}
                      logoUrl={lead.logo_url}
                      size={46}
                    />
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
                    <CardDetailsButton
                      onPress={() => {
                        setConfirmDelete(false);
                        setSelectedLead(lead);
                      }}
                    />
                  </View>
                </AnimatedSection>
              );
            })
          )}
        </KeyboardAwareScrollView>
      </View>

      {/* Create / Edit Lead Bottom Sheet */}
      <BottomSheetModal
        visible={composerOpen}
        onClose={() => {
          setComposerOpen(false);
          setEditingLead(null);
        }}
        paddingBottom={Math.max(insets.bottom, 24) + 12}
      >
        <View style={styles.rowBetween}>
          <View style={styles.sheetHeaderIdentity}>
            <CompanyLogo
              company={company || name || 'New Lead'}
              email={email}
              logoUrl={logoUrl}
              size={38}
            />
            <Text style={styles.sheetTitle}>
              {editingLead ? 'Edit Lead' : 'New Inbound Lead'}
            </Text>
          </View>
          <Pressable
            onPress={() => {
              setComposerOpen(false);
              setEditingLead(null);
            }}
            style={styles.closeBtn}
          >
            <Ionicons name="close" size={20} color={GladColors.fg} />
          </Pressable>
        </View>

        <ModalSheetScrollView contentContainerStyle={styles.sheetBody}>
          <View style={styles.sheetBody}>
            <Text style={styles.fieldLabel}>Company / Firm</Text>
            <TextInput
              value={company}
              onChangeText={setCompany}
              placeholder="e.g. Shri Vrinda Group"
              placeholderTextColor={GladColors.fgDim}
              style={styles.input}
            />

            <Text style={styles.fieldLabel}>Contact Name</Text>
            <TextInput
              value={name}
              onChangeText={setName}
              placeholder="Contact Name"
              placeholderTextColor={GladColors.fgDim}
              style={styles.input}
            />

            <Text style={styles.fieldLabel}>Email</Text>
            <TextInput
              value={email}
              onChangeText={setEmail}
              placeholder="contact@company.com"
              placeholderTextColor={GladColors.fgDim}
              autoCapitalize="none"
              keyboardType="email-address"
              style={styles.input}
            />

            <Text style={styles.fieldLabel}>Budget / Engagement Tier</Text>
            <View style={styles.chipWrap}>
              {BUDGET_TIERS.map((tier) => {
                const active = budget === tier;
                return (
                  <Pressable
                    key={tier}
                    onPress={() => setBudget(tier)}
                    style={[styles.selectChip, active && styles.selectChipActive]}
                  >
                    <Text
                      style={[
                        styles.selectChipText,
                        active && styles.selectChipTextActive,
                      ]}
                    >
                      {tier}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <TextInput
              value={budget}
              onChangeText={setBudget}
              placeholder="Or custom budget range"
              placeholderTextColor={GladColors.fgDim}
              style={styles.input}
            />

            <Text style={styles.fieldLabel}>Desired Timeline</Text>
            <TextInput
              value={timeline}
              onChangeText={setTimeline}
              placeholder="e.g. Within 4 weeks"
              placeholderTextColor={GladColors.fgDim}
              style={styles.input}
            />

            <Text style={styles.fieldLabel}>Owner</Text>
            <View style={styles.chipWrap}>
              {PARTNERS.map((partner) => {
                const active = assignedPartner === partner;
                return (
                  <Pressable
                    key={partner}
                    onPress={() => setAssignedPartner(partner)}
                    style={[styles.selectChip, active && styles.selectChipActive]}
                  >
                    <Text
                      style={[
                        styles.selectChipText,
                        active && styles.selectChipTextActive,
                      ]}
                    >
                      {partner.split(' ')[0]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            {editingLead ? (
              <>
                <Text style={styles.fieldLabel}>Stage</Text>
                <View style={styles.chipWrap}>
                  {LEAD_STATUSES.map((st) => {
                    const active = leadStatus === st;
                    return (
                      <Pressable
                        key={st}
                        onPress={() => setLeadStatus(st)}
                        style={[styles.selectChip, active && styles.selectChipActive]}
                      >
                        <Text
                          style={[
                            styles.selectChipText,
                            active && styles.selectChipTextActive,
                          ]}
                        >
                          {st}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </>
            ) : null}

            <Text style={styles.fieldLabel}>Scope &amp; Requirements</Text>
            <TextInput
              value={description}
              onChangeText={setDescription}
              placeholder="Scope & requirements..."
              placeholderTextColor={GladColors.fgDim}
              multiline
              style={[styles.input, styles.textArea]}
            />

            <Text style={styles.fieldLabel}>Internal Scope Notes</Text>
            <TextInput
              value={scopeNotes}
              onChangeText={setScopeNotes}
              placeholder="Call notes, next steps, risks..."
              placeholderTextColor={GladColors.fgDim}
              multiline
              style={[styles.input, styles.textArea]}
            />

            <Text style={styles.fieldLabel}>Logo URL (optional)</Text>
            <TextInput
              value={logoUrl}
              onChangeText={setLogoUrl}
              placeholder="https://company.com/logo.png (auto-matched if blank)"
              placeholderTextColor={GladColors.fgDim}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
              style={styles.input}
            />

            <ScalePressable
              onPress={() => {
                Keyboard.dismiss();
                void handleSaveLead();
              }}
              disabled={submitting}
              style={styles.primaryBtn}
            >
              {submitting ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={styles.primaryBtnText}>
                  {editingLead ? 'Save Changes' : 'Save Lead'}
                </Text>
              )}
            </ScalePressable>
          </View>
        </ModalSheetScrollView>
      </BottomSheetModal>

      {/* Lead Detail Bottom Sheet */}
      <BottomSheetModal
        visible={selectedLead !== null}
        onClose={() => {
          setSelectedLead(null);
          setConfirmDelete(false);
        }}
        paddingBottom={Math.max(insets.bottom, 24) + 12}
      >
        {selectedLead ? (
          <>
            <View style={styles.rowBetween}>
              <View style={styles.sheetHeaderIdentity}>
                <CompanyLogo
                  company={selectedLead.company || selectedLead.name}
                  email={selectedLead.email}
                  logoUrl={selectedLead.logo_url}
                  size={46}
                />
                <View style={styles.sheetHeaderCopy}>
                  <Text style={styles.sheetTitle} numberOfLines={2}>
                    {selectedLead.company || selectedLead.name}
                  </Text>
                  <StatusPill
                    label={
                      getSlaBadge(selectedLead.sla_deadline_at, selectedLead.status)
                        .label
                    }
                    tone={
                      getSlaBadge(selectedLead.sla_deadline_at, selectedLead.status)
                        .tone
                    }
                  />
                </View>
              </View>
              <Pressable
                onPress={() => {
                  setSelectedLead(null);
                  setConfirmDelete(false);
                }}
                style={styles.closeBtn}
              >
                <Ionicons name="close" size={20} color={GladColors.fg} />
              </Pressable>
            </View>

            <ScrollView
              bounces={false}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.sheetScroll}
            >
              <View style={styles.detailCardBox}>
                <DetailRow label="Contact" value={selectedLead.name} />
                <DetailRow label="Email" value={selectedLead.email} />
                <DetailRow
                  label="Owner"
                  value={selectedLead.assigned_partner || 'Unassigned'}
                />
                <DetailRow label="Budget" value={selectedLead.budget_range} />
                <DetailRow label="Timeline" value={selectedLead.desired_timeline} />
                <DetailRow label="Source" value={selectedLead.source.replace('_', ' ')} />
              </View>

              <View style={styles.scopeBox}>
                <Text style={styles.fieldLabel}>Scope &amp; Requirements</Text>
                <Text style={styles.bodyText}>{selectedLead.project_description}</Text>
              </View>

              {selectedLead.scope_notes ? (
                <View style={styles.scopeBox}>
                  <Text style={styles.fieldLabel}>Scope Notes</Text>
                  <Text style={styles.bodyText}>{selectedLead.scope_notes}</Text>
                </View>
              ) : null}

              {isOwnLead(selectedLead) ? (
                <>
                  <View style={styles.partnerRow}>
                    <Text style={styles.partnerLabel}>Owner</Text>
                    {PARTNERS.map((partner) => {
                      const first = partner.split(' ')[0];
                      const selected = selectedLead.assigned_partner === partner;
                      return (
                        <Pressable
                          key={partner}
                          onPress={() =>
                            void handleLeadUpdate(selectedLead, {
                              assignedPartner: partner,
                            })
                          }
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
                    {LEAD_STATUSES.map((nextStatus) => {
                      const isCurrent = selectedLead.status === nextStatus;
                      return (
                        <ScalePressable
                          key={nextStatus}
                          disabled={isCurrent}
                          onPress={() =>
                            void handleLeadUpdate(selectedLead, { status: nextStatus })
                          }
                          style={[
                            styles.actionChip,
                            isCurrent && styles.actionChipActive,
                          ]}
                        >
                          <Text
                            style={[
                              styles.actionChipText,
                              isCurrent && styles.actionChipTextActive,
                            ]}
                          >
                            {isCurrent ? nextStatus : `Mark ${nextStatus}`}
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
                          onPress={() => void handleDeleteLead(selectedLead)}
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
                          onPress={() => openEditLeadSheet(selectedLead)}
                          style={styles.editBtn}
                        >
                          <Ionicons
                            name="create-outline"
                            size={15}
                            color={GladColors.primary}
                          />
                          <Text style={styles.editBtnText}>Edit Lead</Text>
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
                    Owned by {selectedLead.assigned_partner || 'another founder'} · View only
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
  container: { paddingHorizontal: GladSpacing.lg, gap: 14 },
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
  emptyCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: GladColors.surface,
    padding: 18,
    borderRadius: GladRadii.lg,
  },
  emptyText: { fontFamily: GladFonts.medium, fontSize: 13.5, color: GladColors.fgMuted },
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
  leadHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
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
  sheetHeaderIdentity: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    flex: 1,
    minWidth: 0,
  },
  sheetHeaderCopy: {
    flex: 1,
    minWidth: 0,
    gap: 6,
    alignItems: 'flex-start',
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
  sheetScroll: { gap: 14, paddingBottom: 18 },
  sheetBody: { gap: 10, paddingBottom: 8 },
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
  bodyText: {
    fontFamily: GladFonts.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: GladColors.fgMuted,
  },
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
  actionChipActive: { backgroundColor: GladColors.dark },
  actionChipText: {
    fontFamily: GladFonts.semibold,
    fontSize: 12,
    color: GladColors.fg,
    textTransform: 'capitalize',
  },
  actionChipTextActive: { color: '#FFFFFF' },
  chipWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  selectChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: GladRadii.pill,
    backgroundColor: GladColors.surface2,
  },
  selectChipActive: { backgroundColor: GladColors.primary },
  selectChipText: {
    fontFamily: GladFonts.semibold,
    fontSize: 12,
    color: GladColors.fgMuted,
    textTransform: 'capitalize',
  },
  selectChipTextActive: { color: '#FFFFFF' },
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
  fieldLabel: { fontFamily: GladFonts.semibold, fontSize: 12.5, color: GladColors.fg, marginTop: 4 },
  input: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.md,
    paddingHorizontal: 14,
    paddingVertical: 12,
    fontFamily: GladFonts.regular,
    fontSize: 14,
    color: GladColors.fg,
  },
  textArea: { minHeight: 84, textAlignVertical: 'top' },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: GladColors.primary,
    borderRadius: GladRadii.pill,
    paddingVertical: 14,
    marginTop: 6,
  },
  primaryBtnText: { fontFamily: GladFonts.bold, color: '#FFFFFF', fontSize: 14.5 },
});
