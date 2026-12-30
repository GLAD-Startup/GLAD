import React, { useCallback, useState } from 'react';
import {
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
  AnimatedSection,
  BottomEdgeFade,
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
import {
  gladApi,
  MailFolderName,
  MailMailboxBinding,
  MailMessageDetail,
  MailMessageSummary,
  StudioMailboxAddress,
} from '@/lib/api';
import {
  EmailBlock,
  EmailInlineSpan,
  parseEmailToBlocks,
} from '@/lib/emailParser';

const MAILBOX_FILTERS: {
  id: 'all' | StudioMailboxAddress;
  label: string;
}[] = [
  { id: 'all', label: 'All Mail' },
  { id: 'hello@gladstudio.net', label: 'hello@' },
  { id: 'contact@gladstudio.net', label: 'contact@' },
];

const FOLDERS: { name: MailFolderName; icon: keyof typeof Ionicons.glyphMap }[] = [
  { name: 'Inbox', icon: 'mail-outline' },
  { name: 'Sent', icon: 'paper-plane-outline' },
  { name: 'Drafts', icon: 'document-text-outline' },
  { name: 'Trash', icon: 'trash-outline' },
];
const SENDERS: StudioMailboxAddress[] = [
  'hello@gladstudio.net',
  'contact@gladstudio.net',
];

function decodeHtmlText(raw: string, collapseSpaces = true): string {
  const decoded = raw
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&#x27;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCharCode(Number(dec)))
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCharCode(parseInt(hex, 16)));
  if (!collapseSpaces) {
    return decoded.replace(/\r\n/g, '\n').trim();
  }
  return decoded.replace(/\s+/g, ' ').trim();
}

function formatMailTime(iso: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}

function extractEmailAddress(raw: string): string {
  const angleMatch = raw.match(/<([^>]+)>/);
  if (angleMatch?.[1]) return angleMatch[1].trim();
  const plainMatch = raw.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i);
  return plainMatch?.[0]?.trim() ?? raw.trim();
}

function extractSenderName(raw: string): string {
  const cleaned = raw.replace(/<[^>]+>/g, '').replace(/"/g, '').trim();
  return cleaned || extractEmailAddress(raw) || 'Sender';
}

function renderInlineSpans(
  spans: EmailInlineSpan[],
  onOpenLink: (url: string) => void
) {
  return spans.map((span, idx) => {
    const style = [
      span.bold && styles.emailBold,
      span.italic && styles.emailItalic,
      span.code && styles.emailCode,
      span.href && styles.emailLink,
    ];
    if (span.href) {
      const targetUrl = span.href;
      return (
        <Text
          key={idx}
          style={style}
          onPress={() => onOpenLink(targetUrl)}
        >
          {span.text}
        </Text>
      );
    }
    return (
      <Text key={idx} style={style}>
        {span.text}
      </Text>
    );
  });
}

function FormattedEmailBody({
  htmlContent,
  textContent,
  onOpenLink,
}: {
  htmlContent?: string | null;
  textContent: string;
  onOpenLink: (url: string) => void;
}) {
  const blocks: EmailBlock[] = React.useMemo(
    () => parseEmailToBlocks(htmlContent, textContent),
    [htmlContent, textContent]
  );

  return (
    <View style={styles.emailBlocksWrap}>
      {blocks.map((block, idx) => {
        if (block.kind === 'divider') {
          return <View key={idx} style={styles.emailDivider} />;
        }
        if (block.kind === 'heading') {
          return (
            <Text
              key={idx}
              style={
                block.level === 1
                  ? styles.emailH1
                  : block.level === 2
                  ? styles.emailH2
                  : styles.emailH3
              }
            >
              {renderInlineSpans(block.spans, onOpenLink)}
            </Text>
          );
        }
        if (block.kind === 'bullet') {
          return (
            <View key={idx} style={styles.emailBulletRow}>
              <Text style={styles.emailBulletDot}>•</Text>
              <Text style={styles.emailBulletText}>
                {renderInlineSpans(block.spans, onOpenLink)}
              </Text>
            </View>
          );
        }
        if (block.kind === 'quote') {
          return (
            <View key={idx} style={styles.emailQuoteBox}>
              <Text style={styles.emailQuoteText}>
                {renderInlineSpans(block.spans, onOpenLink)}
              </Text>
            </View>
          );
        }
        if (block.kind === 'kv') {
          return (
            <View key={idx} style={styles.emailKvRow}>
              <Text style={styles.emailKvLabel} numberOfLines={1}>
                {block.label}
              </Text>
              <Text style={styles.emailKvValue}>
                {renderInlineSpans(block.value, onOpenLink)}
              </Text>
            </View>
          );
        }
        if (block.kind === 'cta') {
          return (
            <ScalePressable
              key={idx}
              onPress={() => onOpenLink(block.href)}
              style={styles.emailCtaBtn}
            >
              <Text style={styles.emailCtaText}>{block.label}</Text>
              <Ionicons name="open-outline" size={14} color={GladColors.primary} />
            </ScalePressable>
          );
        }
        return (
          <Text key={idx} style={styles.emailBodyParagraph}>
            {renderInlineSpans(block.spans, onOpenLink)}
          </Text>
        );
      })}
    </View>
  );
}

export default function StudioMailScreen() {
  const { token } = useAuth();
  const toast = useToast();
  const insets = useSafeAreaInsets();
  const router = useRouter();
  const { scrollY, scrollRef, scrollHandler, headerHeight, setHeaderHeight } = useCollapsingHeader();

  const [mailbox, setMailbox] = useState<'all' | StudioMailboxAddress>('all');
  const [folder, setFolder] = useState<MailFolderName>('Inbox');
  const [searchDraft, setSearchDraft] = useState('');
  const [searchQuery, setSearchQuery] = useState('');

  const [configured, setConfigured] = useState<boolean | null>(null);
  const [region, setRegion] = useState('in');
  const [mailboxes, setMailboxes] = useState<MailMailboxBinding[]>([]);
  const [warning, setWarning] = useState<string | null>(null);
  const [messages, setMessages] = useState<MailMessageSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [selectedMsg, setSelectedMsg] = useState<MailMessageSummary | null>(null);
  const [detail, setDetail] = useState<MailMessageDetail | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [replyFrom, setReplyFrom] = useState<StudioMailboxAddress>('hello@gladstudio.net');
  const [replyBody, setReplyBody] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const [convertingLead, setConvertingLead] = useState(false);

  const [composeOpen, setComposeOpen] = useState(false);
  const [connectingOAuth, setConnectingOAuth] = useState(false);
  const [composeFrom, setComposeFrom] = useState<StudioMailboxAddress>('hello@gladstudio.net');
  const [composeTo, setComposeTo] = useState('');
  const [composeCc, setComposeCc] = useState('');
  const [composeSubject, setComposeSubject] = useState('');
  const [composeContent, setComposeContent] = useState('');
  const [sendingCompose, setSendingCompose] = useState(false);

  const loadMail = useCallback(
    async (isRefresh = false) => {
      if (!token) return;
      if (isRefresh) setRefreshing(true);
      else setLoading(true);
      try {
        const [statusRes, msgRes] = await Promise.all([
          gladApi.getMailStatus(token),
          gladApi.getMailMessages(token, {
            mailbox,
            folder,
            search: searchQuery || undefined,
            limit: 25,
          }),
        ]);
        setConfigured(statusRes.configured);
        setRegion(statusRes.region);
        setMailboxes(statusRes.mailboxes);
        setWarning(msgRes.warning ?? statusRes.warning);
        setMessages(msgRes.messages);
        if (isRefresh) {
          toast.success('Mailbox synced');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to load Zoho Mail';
        setWarning(msg);
        toast.error(msg);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [token, mailbox, folder, searchQuery, toast]
  );

  useFocusEffect(
    useCallback(() => {
      loadMail();
    }, [loadMail])
  );

  const openMessage = async (msg: MailMessageSummary) => {
    if (!token) return;
    setSelectedMsg(msg);
    setDetail(null);
    setReplyBody('');
    setReplyFrom(msg.mailbox);
    setLoadingDetail(true);
    try {
      const res = await gladApi.getMailMessageDetail(
        msg.accountId,
        msg.folderId,
        msg.messageId,
        token
      );
      setDetail(res.message);
      setMessages((prev) =>
        prev.map((m) =>
          m.messageId === msg.messageId ? { ...m, isUnread: false } : m
        )
      );
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to load email');
    } finally {
      setLoadingDetail(false);
    }
  };

  const handleSendReply = async () => {
    if (!token || !selectedMsg) return;
    const active = detail ?? selectedMsg;
    const targetTo = extractEmailAddress(active.fromAddress || active.toAddress);
    if (!targetTo.includes('@') || !replyBody.trim()) {
      toast.error('Enter a reply message first');
      return;
    }

    const subj = active.subject.toLowerCase().startsWith('re:')
      ? active.subject
      : `Re: ${active.subject}`;

    setSendingReply(true);
    try {
      await gladApi.replyMail(
        {
          accountId: active.accountId,
          messageId: active.messageId,
          action: 'Reply',
          fromAddress: replyFrom,
          toAddress: targetTo,
          subject: subj,
          content: replyBody.trim(),
        },
        token
      );
      Keyboard.dismiss();
      setReplyBody('');
      toast.success(`Reply sent from ${replyFrom}`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to send reply');
    } finally {
      setSendingReply(false);
    }
  };

  const handleConvertToLead = async () => {
    if (!token || !selectedMsg) return;
    const active = detail ?? selectedMsg;
    const senderEmail = extractEmailAddress(active.fromAddress);
    const senderName = extractSenderName(active.senderName || active.fromAddress);
    if (!senderEmail.includes('@')) {
      toast.error('Sender email address is missing');
      return;
    }

    setConvertingLead(true);
    try {
      const bodyText = (detail?.textContent || active.summary || active.subject).slice(
        0,
        1400
      );
      await gladApi.createLead({
        name: senderName,
        email: senderEmail,
        company: senderEmail.split('@')[1] ?? '',
        budgetRange: 'Not sure yet',
        desiredTimeline: 'Flexible',
        projectDescription: `[From ${active.mailbox}] ${active.subject}\n\n${bodyText}`,
        source: 'manual',
      });
      toast.success('Added sender to Leads queue');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to create lead');
    } finally {
      setConvertingLead(false);
    }
  };

  const handleConnectZoho = async (targetMailbox?: StudioMailboxAddress) => {
    if (!token) return;
    setConnectingOAuth(true);
    try {
      const res = await gladApi.getMailOAuthUrl(token, targetMailbox);
      await Linking.openURL(res.url);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Unable to start Zoho OAuth');
    } finally {
      setConnectingOAuth(false);
    }
  };

  const handleComposeOpen = () => {
    setComposeFrom(
      mailbox === 'contact@gladstudio.net'
        ? 'contact@gladstudio.net'
        : 'hello@gladstudio.net'
    );
    setComposeTo('');
    setComposeCc('');
    setComposeSubject('');
    setComposeContent('');
    setComposeOpen(true);
  };

  const handleSendCompose = async () => {
    if (!token) return;
    if (
      !composeTo.includes('@') ||
      !composeSubject.trim() ||
      !composeContent.trim()
    ) {
      toast.error('Enter recipient, subject, and message');
      return;
    }
    setSendingCompose(true);
    try {
      await gladApi.sendMail(
        {
          fromAddress: composeFrom,
          toAddress: composeTo.trim(),
          ccAddress: composeCc.trim() || undefined,
          subject: composeSubject.trim(),
          content: composeContent.trim(),
        },
        token
      );
      Keyboard.dismiss();
      setComposeOpen(false);
      toast.success(`Email sent via ${composeFrom}`);
      if (folder === 'Sent') {
        void loadMail(true);
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to send email');
    } finally {
      setSendingCompose(false);
    }
  };

  return (
    <SafeAreaView style={styles.safe} edges={['top']}>
      <View style={styles.body}>
        <BrandHeader
          fixed
          scrollY={scrollY}
          onHeightChange={setHeaderHeight}
          onBack={() => router.back()}
          onSync={() => void loadMail(true)}
          isSyncing={refreshing}
          eyebrow={`Zoho Mail · .${region}`}
          title="Studio Mail"
          subtitle="Unified inbox & replies for hello@ and contact@gladstudio.net."
          rightAction={{
            icon: 'create-outline',
            onPress: handleComposeOpen,
            variant: 'primary',
            accessibilityLabel: 'Compose email',
          }}
        />

        <Animated.ScrollView
          ref={scrollRef}
          onScroll={scrollHandler}
          scrollEventThrottle={16}
          contentContainerStyle={[
            styles.container,
            { paddingTop: headerHeight + 8 },
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadMail(true)}
              progressViewOffset={headerHeight}
              tintColor={GladColors.primary}
            />
          }
        >
          {/* Mailbox Switcher */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            {MAILBOX_FILTERS.map((item) => {
              const active = mailbox === item.id;
              const binding =
                item.id === 'all'
                  ? undefined
                  : mailboxes.find((m) => m.address === item.id);
              const showStatusDot = item.id !== 'all' && configured !== false;
              const isBound = binding?.configured ?? configured === true;
              const dotColor = isBound
                ? active
                  ? '#34D399'
                  : '#10B981'
                : GladColors.warning;

              return (
                <Pressable
                  key={item.id}
                  onPress={() => setMailbox(item.id)}
                  style={[
                    styles.filterChip,
                    active ? styles.filterChipActive : styles.filterChipIdle,
                  ]}
                >
                  {showStatusDot ? (
                    <View
                      style={[
                        styles.mailboxFilterDot,
                        { backgroundColor: dotColor },
                      ]}
                    />
                  ) : null}
                  <Text
                    style={[
                      styles.filterText,
                      active ? styles.filterTextActive : styles.filterTextIdle,
                    ]}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Folder Switcher */}
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.filterRow}
          >
            {FOLDERS.map((item) => {
              const active = folder === item.name;
              return (
                <Pressable
                  key={item.name}
                  onPress={() => setFolder(item.name)}
                  style={[
                    styles.folderChip,
                    active ? styles.folderChipActive : styles.folderChipIdle,
                  ]}
                >
                  <Ionicons
                    name={item.icon}
                    size={13}
                    color={active ? GladColors.primaryInk : GladColors.fgMuted}
                  />
                  <Text
                    style={[
                      styles.folderText,
                      active ? styles.folderTextActive : styles.folderTextIdle,
                    ]}
                  >
                    {item.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          {/* Search Input */}
          <View style={styles.searchBar}>
            <Ionicons name="search-outline" size={17} color={GladColors.fgMuted} />
            <TextInput
              value={searchDraft}
              onChangeText={setSearchDraft}
              onSubmitEditing={() => setSearchQuery(searchDraft.trim())}
              placeholder="Search sender, subject, or keywords..."
              placeholderTextColor={GladColors.fgDim}
              returnKeyType="search"
              style={styles.searchInput}
            />
            {searchDraft || searchQuery ? (
              <Pressable
                onPress={() => {
                  setSearchDraft('');
                  setSearchQuery('');
                }}
                hitSlop={8}
              >
                <Ionicons name="close-circle" size={18} color={GladColors.fgDim} />
              </Pressable>
            ) : null}
          </View>

          {/* Zoho Connection Banner (when OAuth env vars are not set yet) */}
          {configured === false ? (
            <AnimatedSection style={styles.setupCard}>
              <View style={styles.setupHeader}>
                <View style={styles.setupIconWrap}>
                  <Ionicons name="mail-unread-outline" size={20} color={GladColors.primary} />
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.setupTitle}>Connect Zoho Mail OAuth</Text>
                  <Text style={styles.setupSub}>
                    hello@gladstudio.net &amp; contact@gladstudio.net
                  </Text>
                </View>
                <StatusPill label="Setup needed" tone="warning" />
              </View>
              <Text style={styles.setupBody}>
                {warning ||
                  'Authorize Zoho Mail once in your browser to sync and send from hello@gladstudio.net and contact@gladstudio.net.'}
              </Text>
              <ScalePressable
                onPress={() => void handleConnectZoho()}
                disabled={connectingOAuth}
                style={styles.primaryBtn}
              >
                <Ionicons name="link-outline" size={16} color="#FFFFFF" />
                <Text style={styles.primaryBtnText}>
                  {connectingOAuth ? 'Opening Zoho…' : 'Authorize Zoho Mail'}
                </Text>
              </ScalePressable>
              <Text style={styles.setupHint}>
                Zoho DC: .{region} · Scopes: ZohoMail.accounts.READ, folders.READ, messages.ALL
              </Text>
            </AnimatedSection>
          ) : warning && configured ? (
            <View style={styles.warningCard}>
              <Ionicons name="alert-circle-outline" size={18} color={GladColors.warning} />
              <Text style={styles.warningText}>{warning}</Text>
            </View>
          ) : null}

          {/* Reconnect action only if a mailbox is disconnected */}
          {configured && mailboxes.some((mb) => !mb.configured) ? (
            <View style={styles.bindingRow}>
              {mailboxes
                .filter((mb) => !mb.configured)
                .map((mb) => (
                  <ScalePressable
                    key={mb.address}
                    onPress={() => void handleConnectZoho(mb.address)}
                    disabled={connectingOAuth}
                    style={[styles.bindingPill, styles.bindingPillAction]}
                  >
                    <Ionicons
                      name="link-outline"
                      size={13}
                      color={GladColors.primary}
                    />
                    <Text style={[styles.bindingText, { color: GladColors.primary }]}>
                      Connect {mb.address}
                    </Text>
                  </ScalePressable>
                ))}
            </View>
          ) : null}

          {loading ? (
            <View style={styles.loadingWrap}>
              <TappingHandLoader label="Syncing Zoho Mail…" />
            </View>
          ) : messages.length === 0 ? (
            <View style={styles.emptyCard}>
              <Ionicons name="mail-open-outline" size={22} color={GladColors.fgMuted} />
              <Text style={styles.emptyText}>
                {configured === false
                  ? 'Once Zoho OAuth env vars are configured, your emails will appear here.'
                  : `No emails found in ${folder}${searchQuery ? ` for "${searchQuery}"` : ''}.`}
              </Text>
            </View>
          ) : (
            messages.map((msg, idx) => {
              const senderLabel = extractSenderName(
                msg.senderName || msg.fromAddress
              );
              const senderInitial = (senderLabel.trim()[0] ?? 'M').toUpperCase();
              const isContactBox = msg.mailbox === 'contact@gladstudio.net';
              const cleanSubject = decodeHtmlText(msg.subject || '(No subject)');
              const cleanSnippet = msg.summary
                ? decodeHtmlText(msg.summary)
                : '';

              return (
                <AnimatedSection
                  key={`${msg.accountId}-${msg.messageId}-${idx}`}
                  delay={idx * 25}
                >
                  <ScalePressable
                    onPress={() => void openMessage(msg)}
                    style={[styles.card, msg.isUnread && styles.cardUnread]}
                  >
                    <View style={styles.cardHeaderRow}>
                      <View
                        style={[
                          styles.senderAvatar,
                          isContactBox
                            ? styles.senderAvatarViolet
                            : styles.senderAvatarBlue,
                        ]}
                      >
                        <Text
                          style={[
                            styles.senderAvatarText,
                            isContactBox
                              ? styles.senderAvatarTextViolet
                              : styles.senderAvatarTextBlue,
                          ]}
                        >
                          {senderInitial}
                        </Text>
                      </View>

                      <View style={styles.cardHeaderCopy}>
                        <View style={styles.cardTop}>
                          <View style={styles.senderRow}>
                            {msg.isUnread ? <View style={styles.unreadDot} /> : null}
                            <Text
                              style={[
                                styles.senderText,
                                msg.isUnread && styles.senderTextUnread,
                              ]}
                              numberOfLines={1}
                            >
                              {senderLabel}
                            </Text>
                          </View>
                          <Text style={styles.timeText}>
                            {formatMailTime(msg.receivedTime)}
                          </Text>
                        </View>

                        <Text
                          style={[
                            styles.subjectText,
                            msg.isUnread && styles.subjectTextUnread,
                          ]}
                          numberOfLines={1}
                        >
                          {cleanSubject}
                        </Text>
                      </View>
                    </View>

                    {cleanSnippet ? (
                      <Text style={styles.snippetText} numberOfLines={2}>
                        {cleanSnippet}
                      </Text>
                    ) : null}

                    <View style={styles.cardFooter}>
                      <View style={styles.badgeRow}>
                        <View
                          style={[
                            styles.mailboxBadge,
                            isContactBox
                              ? styles.mailboxBadgeViolet
                              : styles.mailboxBadgeBlue,
                          ]}
                        >
                          <Text
                            style={[
                              styles.mailboxBadgeText,
                              isContactBox
                                ? styles.mailboxBadgeTextViolet
                                : styles.mailboxBadgeTextBlue,
                            ]}
                          >
                            {isContactBox ? 'contact@' : 'hello@'}
                          </Text>
                        </View>
                        {msg.hasAttachment ? (
                          <View style={styles.attachBadge}>
                            <Ionicons
                              name="attach"
                              size={13}
                              color={GladColors.fgMuted}
                            />
                          </View>
                        ) : null}
                      </View>
                      <CardDetailsButton
                        onPress={() => void openMessage(msg)}
                        label="Read"
                      />
                    </View>
                  </ScalePressable>
                </AnimatedSection>
              );
            })
          )}
        </Animated.ScrollView>
        <BottomEdgeFade />
      </View>

      {/* Message Detail + Reply Sheet */}
      <BottomSheetModal
        visible={selectedMsg !== null}
        onClose={() => {
          Keyboard.dismiss();
          setSelectedMsg(null);
        }}
        paddingBottom={Math.max(insets.bottom, 20) + 12}
        maxHeight="92%"
      >
        {selectedMsg ? (
          <>
            <View style={styles.sheetHeader}>
              <View style={{ flex: 1, minWidth: 0, gap: 6 }}>
                <View
                  style={[
                    styles.mailboxBadge,
                    selectedMsg.mailbox === 'contact@gladstudio.net'
                      ? styles.mailboxBadgeViolet
                      : styles.mailboxBadgeBlue,
                    { alignSelf: 'flex-start' },
                  ]}
                >
                  <Text
                    style={[
                      styles.mailboxBadgeText,
                      selectedMsg.mailbox === 'contact@gladstudio.net'
                        ? styles.mailboxBadgeTextViolet
                        : styles.mailboxBadgeTextBlue,
                    ]}
                  >
                    {selectedMsg.mailbox}
                  </Text>
                </View>
                <Text style={styles.sheetTitle} numberOfLines={2}>
                  {decodeHtmlText((detail ?? selectedMsg).subject || '(No subject)')}
                </Text>
              </View>
              <Pressable
                onPress={() => {
                  Keyboard.dismiss();
                  setSelectedMsg(null);
                }}
                style={styles.closeBtn}
              >
                <Ionicons name="close" size={20} color={GladColors.fg} />
              </Pressable>
            </View>

            <ModalSheetScrollView contentContainerStyle={styles.sheetScroll}>
              <View style={styles.detailCardBox}>
                <DetailRow
                  label="From"
                  value={(detail ?? selectedMsg).fromAddress || selectedMsg.senderName}
                />
                <DetailRow
                  label="To"
                  value={(detail ?? selectedMsg).toAddress || selectedMsg.mailbox}
                />
                {(detail ?? selectedMsg).ccAddress ? (
                  <DetailRow label="CC" value={(detail ?? selectedMsg).ccAddress} />
                ) : null}
                <DetailRow
                  label="Received"
                  value={
                    selectedMsg.receivedTime
                      ? new Date(selectedMsg.receivedTime).toLocaleString()
                      : '—'
                  }
                />
              </View>

              {loadingDetail ? (
                <View style={styles.detailLoader}>
                  <TappingHandLoader scale={0.76} label="Loading full message…" />
                </View>
              ) : (
                <View style={styles.messageBodyBox}>
                  <FormattedEmailBody
                    htmlContent={detail?.htmlContent}
                    textContent={
                      detail?.textContent ||
                      selectedMsg.summary ||
                      '(Empty message)'
                    }
                    onOpenLink={(url) => {
                      void Linking.openURL(url).catch(() =>
                        toast.error('Unable to open link')
                      );
                    }}
                  />
                  {detail && detail.attachments.length > 0 ? (
                    <View style={styles.attachmentsBox}>
                      <Text style={styles.attachmentsTitle}>
                        Attachments ({detail.attachments.length})
                      </Text>
                      {detail.attachments.map((att, i) => (
                        <Text key={`${att.attachmentId}-${i}`} style={styles.attachmentItem}>
                          • {att.attachmentName}
                        </Text>
                      ))}
                    </View>
                  ) : null}
                </View>
              )}

              <ScalePressable
                onPress={() => void handleConvertToLead()}
                disabled={convertingLead}
                style={styles.leadActionBtn}
              >
                <Ionicons name="flash-outline" size={16} color={GladColors.primary} />
                <Text style={styles.leadActionText}>
                  {convertingLead ? 'Adding to Leads…' : 'Save Sender as Lead'}
                </Text>
              </ScalePressable>

              {/* Quick Reply Box */}
              <View style={styles.replyBox}>
                <Text style={styles.fieldLabel}>Reply From</Text>
                <View style={styles.senderChoices}>
                  {SENDERS.map((addr) => {
                    const active = replyFrom === addr;
                    return (
                      <Pressable
                        key={addr}
                        onPress={() => setReplyFrom(addr)}
                        style={[
                          styles.senderPill,
                          active ? styles.senderPillActive : styles.senderPillIdle,
                        ]}
                      >
                        <Text
                          style={[
                            styles.senderPillText,
                            active
                              ? styles.senderPillTextActive
                              : styles.senderPillTextIdle,
                          ]}
                        >
                          {addr}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <TextInput
                  value={replyBody}
                  onChangeText={setReplyBody}
                  placeholder="Write your reply…"
                  placeholderTextColor={GladColors.fgDim}
                  multiline
                  style={[styles.input, styles.replyInput]}
                />

                <ScalePressable
                  onPress={() => void handleSendReply()}
                  disabled={sendingReply}
                  style={styles.primaryBtn}
                >
                  <Ionicons name="send" size={15} color="#FFFFFF" />
                  <Text style={styles.primaryBtnText}>
                    {sendingReply ? 'Sending…' : 'Send Reply'}
                  </Text>
                </ScalePressable>
              </View>
            </ModalSheetScrollView>
          </>
        ) : null}
      </BottomSheetModal>

      {/* Compose New Email Sheet */}
      <BottomSheetModal
        visible={composeOpen}
        onClose={() => {
          Keyboard.dismiss();
          setComposeOpen(false);
        }}
        paddingBottom={Math.max(insets.bottom, 20) + 12}
        maxHeight="90%"
      >
        <View style={styles.sheetHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.sheetTitle}>New Email</Text>
            <Text style={styles.setupSub}>Send via Zoho Mail</Text>
          </View>
          <Pressable
            onPress={() => {
              Keyboard.dismiss();
              setComposeOpen(false);
            }}
            style={styles.closeBtn}
          >
            <Ionicons name="close" size={20} color={GladColors.fg} />
          </Pressable>
        </View>

        <ModalSheetScrollView contentContainerStyle={styles.sheetScroll}>
          <View style={styles.composeForm}>
            <Text style={styles.fieldLabel}>From</Text>
            <View style={styles.senderChoices}>
              {SENDERS.map((addr) => {
                const active = composeFrom === addr;
                return (
                  <Pressable
                    key={addr}
                    onPress={() => setComposeFrom(addr)}
                    style={[
                      styles.senderPill,
                      active ? styles.senderPillActive : styles.senderPillIdle,
                    ]}
                  >
                    <Text
                      style={[
                        styles.senderPillText,
                        active
                          ? styles.senderPillTextActive
                          : styles.senderPillTextIdle,
                      ]}
                    >
                      {addr}
                    </Text>
                  </Pressable>
                );
              })}
            </View>

            <Text style={styles.fieldLabel}>To</Text>
            <TextInput
              value={composeTo}
              onChangeText={setComposeTo}
              placeholder="client@company.com"
              placeholderTextColor={GladColors.fgDim}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
            />

            <Text style={styles.fieldLabel}>CC (optional)</Text>
            <TextInput
              value={composeCc}
              onChangeText={setComposeCc}
              placeholder="partner@gladstudio.net"
              placeholderTextColor={GladColors.fgDim}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              style={styles.input}
            />

            <Text style={styles.fieldLabel}>Subject</Text>
            <TextInput
              value={composeSubject}
              onChangeText={setComposeSubject}
              placeholder="Project kickoff & weekly sprint plan"
              placeholderTextColor={GladColors.fgDim}
              style={styles.input}
            />

            <Text style={styles.fieldLabel}>Message</Text>
            <TextInput
              value={composeContent}
              onChangeText={setComposeContent}
              placeholder="Write your email…"
              placeholderTextColor={GladColors.fgDim}
              multiline
              style={[styles.input, styles.composeBodyInput]}
            />

            <ScalePressable
              onPress={() => void handleSendCompose()}
              disabled={sendingCompose}
              style={styles.primaryBtn}
            >
              <Ionicons name="send" size={15} color="#FFFFFF" />
              <Text style={styles.primaryBtnText}>
                {sendingCompose ? 'Sending…' : `Send from ${composeFrom}`}
              </Text>
            </ScalePressable>
          </View>
        </ModalSheetScrollView>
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
    gap: 12,
  },
  filterRow: {
    gap: 8,
    paddingVertical: 2,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    paddingHorizontal: 15,
    paddingVertical: 8,
    borderRadius: GladRadii.pill,
  },
  mailboxFilterDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  filterChipActive: {
    backgroundColor: GladColors.dark,
  },
  filterChipIdle: {
    backgroundColor: GladColors.surface,
    borderWidth: 1,
    borderColor: GladColors.lineSolid,
  },
  filterText: {
    fontFamily: GladFonts.semibold,
    fontSize: 13,
  },
  filterTextActive: {
    color: '#FFFFFF',
  },
  filterTextIdle: {
    color: GladColors.fg,
  },
  folderChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: GladRadii.pill,
  },
  folderChipActive: {
    backgroundColor: GladColors.primarySoft,
  },
  folderChipIdle: {
    backgroundColor: GladColors.surface2,
  },
  folderText: {
    fontFamily: GladFonts.semibold,
    fontSize: 12,
  },
  folderTextActive: {
    color: GladColors.primaryInk,
  },
  folderTextIdle: {
    color: GladColors.fgMuted,
  },
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.pill,
    borderWidth: 1,
    borderColor: GladColors.line,
    paddingHorizontal: 15,
    height: 45,
    ...GladShadows.card,
  },
  searchInput: {
    flex: 1,
    fontFamily: GladFonts.regular,
    fontSize: 13.5,
    color: GladColors.fg,
    paddingVertical: 0,
  },
  setupCard: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.lg,
    padding: 16,
    gap: 10,
    borderWidth: 1,
    borderColor: '#DBEAFE',
    ...GladShadows.card,
  },
  setupHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  setupIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: GladColors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  setupTitle: {
    fontFamily: GladFonts.bold,
    fontSize: 15,
    color: GladColors.fg,
  },
  setupSub: {
    fontFamily: GladFonts.medium,
    fontSize: 12,
    color: GladColors.fgMuted,
  },
  setupBody: {
    fontFamily: GladFonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: GladColors.fgMuted,
  },
  envPillBox: {
    backgroundColor: GladColors.dark,
    borderRadius: GladRadii.md,
    padding: 12,
  },
  envCode: {
    fontFamily: GladFonts.medium,
    fontSize: 12,
    lineHeight: 18,
    color: '#E2E8F0',
  },
  setupHint: {
    fontFamily: GladFonts.medium,
    fontSize: 11.5,
    color: GladColors.primary,
  },
  warningCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: GladColors.warningSoft,
    borderRadius: GladRadii.md,
    padding: 12,
  },
  warningText: {
    flex: 1,
    fontFamily: GladFonts.medium,
    fontSize: 12.5,
    color: GladColors.warning,
  },
  bindingRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  bindingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.pill,
    paddingHorizontal: 11,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: GladColors.lineSolid,
  },
  bindingPillAction: {
    backgroundColor: GladColors.primarySoft,
    borderColor: '#BFDBFE',
  },
  bindingText: {
    fontFamily: GladFonts.medium,
    fontSize: 11.5,
    color: GladColors.fg,
  },
  loadingWrap: {
    paddingVertical: 48,
    alignItems: 'center',
    gap: 10,
  },
  emptyCard: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.lg,
    padding: 20,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    ...GladShadows.card,
  },
  emptyText: {
    flex: 1,
    fontFamily: GladFonts.medium,
    fontSize: 13.5,
    lineHeight: 20,
    color: GladColors.fgMuted,
  },
  card: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.xl,
    padding: 16,
    gap: 10,
    ...GladShadows.card,
  },
  cardUnread: {
    borderWidth: 1,
    borderColor: '#DBEAFE',
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  senderAvatar: {
    width: 38,
    height: 38,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  senderAvatarBlue: {
    backgroundColor: GladColors.primarySoft,
  },
  senderAvatarViolet: {
    backgroundColor: GladColors.violetSoft,
  },
  senderAvatarText: {
    fontFamily: GladFonts.bold,
    fontSize: 15,
  },
  senderAvatarTextBlue: {
    color: GladColors.primaryInk,
  },
  senderAvatarTextViolet: {
    color: GladColors.violet,
  },
  cardHeaderCopy: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  senderRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  unreadDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: GladColors.primary,
  },
  senderText: {
    flex: 1,
    fontFamily: GladFonts.semibold,
    fontSize: 14,
    color: GladColors.fg,
  },
  senderTextUnread: {
    fontFamily: GladFonts.bold,
  },
  timeText: {
    fontFamily: GladFonts.medium,
    fontSize: 11.5,
    color: GladColors.fgDim,
  },
  subjectText: {
    fontFamily: GladFonts.medium,
    fontSize: 13.5,
    color: GladColors.fg,
  },
  subjectTextUnread: {
    fontFamily: GladFonts.bold,
  },
  snippetText: {
    fontFamily: GladFonts.regular,
    fontSize: 13,
    lineHeight: 19,
    color: GladColors.fgMuted,
  },
  mailboxBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: GladRadii.pill,
  },
  mailboxBadgeBlue: {
    backgroundColor: GladColors.primarySoft,
  },
  mailboxBadgeViolet: {
    backgroundColor: GladColors.violetSoft,
  },
  mailboxBadgeText: {
    fontFamily: GladFonts.semibold,
    fontSize: 11,
  },
  mailboxBadgeTextBlue: {
    color: GladColors.primaryInk,
  },
  mailboxBadgeTextViolet: {
    color: GladColors.violet,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 4,
  },
  badgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  attachBadge: {
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: GladColors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
  },
  sheetTitle: {
    fontFamily: GladFonts.bold,
    fontSize: 18,
    lineHeight: 24,
    color: GladColors.fg,
  },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: GladColors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetScroll: {
    gap: 12,
    paddingBottom: 18,
  },
  detailCardBox: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.md,
    paddingHorizontal: 14,
    paddingVertical: 4,
  },
  detailLoader: {
    paddingVertical: 24,
    alignItems: 'center',
    gap: 8,
  },
  messageBodyBox: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.lg,
    padding: 16,
    gap: 12,
  },
  emailBlocksWrap: {
    gap: 10,
  },
  emailH1: {
    fontFamily: GladFonts.bold,
    fontSize: 17,
    lineHeight: 23,
    color: GladColors.fg,
  },
  emailH2: {
    fontFamily: GladFonts.bold,
    fontSize: 15.5,
    lineHeight: 21,
    color: GladColors.fg,
  },
  emailH3: {
    fontFamily: GladFonts.semibold,
    fontSize: 14.5,
    lineHeight: 20,
    color: GladColors.fg,
  },
  emailBodyParagraph: {
    fontFamily: GladFonts.regular,
    fontSize: 14,
    lineHeight: 21,
    color: GladColors.fg,
  },
  emailBulletText: {
    flex: 1,
    fontFamily: GladFonts.regular,
    fontSize: 14,
    lineHeight: 21,
    color: GladColors.fg,
  },
  emailBold: {
    fontFamily: GladFonts.bold,
    color: GladColors.fg,
  },
  emailItalic: {
    fontStyle: 'italic',
  },
  emailCode: {
    fontFamily: GladFonts.medium,
    backgroundColor: GladColors.surface2,
    color: GladColors.primaryInk,
  },
  emailLink: {
    fontFamily: GladFonts.semibold,
    color: GladColors.primary,
    textDecorationLine: 'underline',
  },
  emailBulletRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingLeft: 4,
  },
  emailBulletDot: {
    fontFamily: GladFonts.bold,
    fontSize: 15,
    lineHeight: 21,
    color: GladColors.primary,
  },
  emailQuoteBox: {
    borderLeftWidth: 3,
    borderLeftColor: '#CBD5E1',
    paddingLeft: 10,
    paddingVertical: 2,
  },
  emailQuoteText: {
    fontFamily: GladFonts.regular,
    fontSize: 13.5,
    lineHeight: 20,
    color: GladColors.fgMuted,
  },
  emailKvRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: GladColors.line,
  },
  emailKvLabel: {
    fontFamily: GladFonts.semibold,
    fontSize: 12.5,
    color: GladColors.fgMuted,
    maxWidth: '38%',
  },
  emailKvValue: {
    flex: 1,
    fontFamily: GladFonts.semibold,
    fontSize: 13,
    lineHeight: 19,
    color: GladColors.fg,
    textAlign: 'right',
  },
  emailCtaBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: GladColors.primarySoft,
    borderWidth: 1,
    borderColor: '#BFDBFE',
    borderRadius: GladRadii.pill,
    paddingHorizontal: 14,
    paddingVertical: 8,
    marginVertical: 2,
  },
  emailCtaText: {
    fontFamily: GladFonts.bold,
    fontSize: 13,
    color: GladColors.primary,
  },
  emailDivider: {
    height: 1,
    backgroundColor: GladColors.line,
    marginVertical: 4,
  },
  attachmentsBox: {
    borderTopWidth: 1,
    borderTopColor: GladColors.line,
    paddingTop: 10,
    gap: 4,
  },
  attachmentsTitle: {
    fontFamily: GladFonts.bold,
    fontSize: 12,
    color: GladColors.fgMuted,
  },
  attachmentItem: {
    fontFamily: GladFonts.medium,
    fontSize: 12.5,
    color: GladColors.fg,
  },
  leadActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    backgroundColor: GladColors.primarySoft,
    borderRadius: GladRadii.pill,
    paddingVertical: 11,
  },
  leadActionText: {
    fontFamily: GladFonts.bold,
    fontSize: 13,
    color: GladColors.primaryInk,
  },
  replyBox: {
    backgroundColor: GladColors.surface,
    borderRadius: GladRadii.lg,
    padding: 14,
    gap: 10,
  },
  composeForm: {
    gap: 10,
  },
  fieldLabel: {
    fontFamily: GladFonts.semibold,
    fontSize: 12,
    color: GladColors.fgMuted,
  },
  senderChoices: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  senderPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: GladRadii.pill,
  },
  senderPillActive: {
    backgroundColor: GladColors.dark,
  },
  senderPillIdle: {
    backgroundColor: GladColors.surface2,
  },
  senderPillText: {
    fontFamily: GladFonts.semibold,
    fontSize: 12,
  },
  senderPillTextActive: {
    color: '#FFFFFF',
  },
  senderPillTextIdle: {
    color: GladColors.fg,
  },
  input: {
    backgroundColor: GladColors.bg,
    borderWidth: 1,
    borderColor: GladColors.lineSolid,
    borderRadius: GladRadii.md,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontFamily: GladFonts.regular,
    fontSize: 14,
    color: GladColors.fg,
  },
  replyInput: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
  composeBodyInput: {
    minHeight: 120,
    textAlignVertical: 'top',
  },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: GladColors.primary,
    borderRadius: GladRadii.pill,
    paddingVertical: 13,
    marginTop: 2,
  },
  primaryBtnText: {
    fontFamily: GladFonts.bold,
    fontSize: 14,
    color: '#FFFFFF',
  },
});
