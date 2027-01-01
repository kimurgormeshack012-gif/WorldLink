
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  View,
  Text as NativeText,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  Alert,
  ActivityIndicator,
  Modal,
  TextInput as NativeTextInput,
  RefreshControl,
  Image,
} from 'react-native';
import { LocalizedText as Text, LocalizedTextInput as TextInput } from './translations';

import { Ionicons } from '@expo/vector-icons';
import { supabase } from './supabase';

const COLORS = {
  background: '#05050A',
  card: '#0B0B18',
  cardLight: '#15152A',
  border: '#46306F',
  blue: '#168CFF',
  purple: '#A52CFF',
  text: '#FFFFFF',
  muted: '#A6A6BC',
  green: '#21C77A',
  gold: '#F5B942',
  red: '#FF6262',
};

const MENU_SECTIONS = [
  {
    title: 'YOUR ACCOUNT',
    items: [
      { label: 'Profile', subtitle: 'View and edit your profile', icon: 'person-outline', route: 'Profile' },
      { label: 'Accounts Center', subtitle: 'Manage your WorldLink accounts', icon: 'people-outline', route: 'AccountsCenter' },
      { label: 'Add Account', subtitle: 'Add or switch a WorldLink account', icon: 'person-add-outline', route: 'AccountsCenter' },
      { label: 'Settings and Privacy', subtitle: 'Account preferences, privacy and controls', icon: 'settings-outline', route: 'Settings' },
      { label: 'QR Code', subtitle: 'View and share your WorldLink profile QR code', icon: 'qr-code-outline', route: 'QRCode' },
    ],
  },
  {
    title: 'PRIVACY AND SECURITY',
    items: [
      { label: 'Privacy', subtitle: 'Control who can see your content', icon: 'lock-closed-outline', route: 'Privacy' },
      { label: 'Security', subtitle: 'Protect your account', icon: 'shield-checkmark-outline', route: 'Security' },
      { label: 'Blocked Accounts', subtitle: 'Manage blocked accounts', icon: 'person-remove-outline', route: 'BlockedAccounts' },
      { label: 'Close Friends', subtitle: 'Manage your close friends', icon: 'heart-outline', route: 'CloseFriends' },
      { label: 'Supervision', subtitle: 'Family safety and account supervision information', icon: 'people-circle-outline', route: 'Supervision' },
      { label: 'Hidden Words', subtitle: 'Manage words and comment filters', icon: 'eye-off-outline', route: 'HiddenWords' },
      { label: 'Tags and Mentions', subtitle: 'Choose who can tag or mention you', icon: 'at-outline', route: 'TagsMentions' },
    ],
  },
  {
    title: 'YOUR WORLDLINK',
    items: [
      { label: 'Notifications', subtitle: 'Your notifications', icon: 'notifications-outline', route: 'Notifications' },
      { label: 'Saved', subtitle: 'Posts you have saved', icon: 'bookmark-outline', route: 'Saved' },
      { label: 'Notes', subtitle: 'Write short notes that expire after 24 hours', icon: 'document-text-outline', route: 'Notes' },
      { label: 'Archive', subtitle: 'Your archived content', icon: 'archive-outline', route: 'Archive' },
      { label: 'Your Activity', subtitle: 'Review your activity', icon: 'time-outline', route: 'YourActivity' },
      { label: 'Badges and Trophies', subtitle: 'Your achievements and progress', icon: 'trophy-outline', route: 'Badges' },
      { label: 'Saved', subtitle: 'Posts and reels you have bookmarked', icon: 'bookmark-outline', route: 'Saved' },
      { label: 'Share Profile', subtitle: 'Share your profile or copy your profile link', icon: 'share-social-outline', route: 'Profile' },
      { label: 'Discover People', subtitle: 'Find people and creators on WorldLink', icon: 'person-add-outline', route: 'DiscoverPeople' },
    ],
  },
  {
    title: 'CREATOR TOOLS',
    items: [
      { label: 'Verification', subtitle: 'Apply for an official badge', icon: 'checkmark-circle-outline', route: 'Verification' },
      { label: 'Live Settings', subtitle: 'Manage live preferences', icon: 'radio-outline', route: 'LiveSettings' },
      { label: 'Link AI Settings', subtitle: 'Manage your Link AI preferences', icon: 'sparkles-outline', route: 'LinkAISettings' },
      { label: 'Link', subtitle: 'Your WorldLink links and connected destinations', icon: 'link-outline', route: 'Link' },
      { label: 'Digital Collectibles', subtitle: 'Explore your digital collection', icon: 'diamond-outline', route: 'DigitalCollectibles' },
      { label: 'Ad Tools', subtitle: 'Promotion and creator insights', icon: 'stats-chart-outline', route: 'AdTools' },
      { label: 'Orders and Payments', subtitle: 'View order and payment information', icon: 'card-outline', route: 'OrdersPayments' },
    ],
  },
  {
    title: 'MORE INFORMATION',
    items: [
      { label: 'Help', subtitle: 'Get help with WorldLink', icon: 'help-circle-outline', route: 'Help' },
      { label: 'Terms & Conditions', subtitle: 'Read WorldLink rules and terms', icon: 'document-text-outline', route: 'Terms' },
      { label: 'About', subtitle: 'About WorldLink', icon: 'information-circle-outline', route: 'About' },
      { label: 'Dark Mode', subtitle: 'WorldLink display appearance', icon: 'moon-outline', route: 'DarkMode' },
    ],
  },
];

const FEATURE_INFO = {
  QRCode: { title: 'WorldLink QR Code', description: 'Open your profile and use Share Profile to display, save or share your personal WorldLink QR code.', relatedRoute: 'Profile', action: 'Open Profile' },
  Saved: { title: 'Saved content', description: 'Your saved posts and reels will be collected here. Bookmark a post or reel to keep it for later.', relatedRoute: 'Home', action: 'Browse Home' },
  Supervision: { title: 'Supervision', description: 'WorldLink account supervision and family safety tools. Review the available privacy and security controls.', relatedRoute: 'Security', action: 'Open Security' },
  HiddenWords: { title: 'Hidden Words', description: 'Controls for filtering unwanted words and comments are part of the WorldLink safety settings.', relatedRoute: 'Settings', action: 'Open Settings' },
  TagsMentions: { title: 'Tags and Mentions', description: 'Manage how other members can tag or mention your account in WorldLink settings.', relatedRoute: 'Settings', action: 'Open Settings' },
  DiscoverPeople: { title: 'Discover People', description: 'Find WorldLink members and creators, then open their profiles from Discover.', relatedRoute: 'Discover', action: 'Discover Members' },
  Link: { title: 'Link', description: 'Your WorldLink link hub. Profile sharing and profile links are available from your profile screen.', relatedRoute: 'Profile', action: 'Open Profile' },
  DigitalCollectibles: { title: 'Digital Collectibles', description: 'Your WorldLink digital collectibles area. Collection features will appear here when enabled for your account.', relatedRoute: 'Profile', action: 'Open Profile' },
  AdTools: { title: 'Ad Tools', description: 'Creator promotion and performance tools. No advertising campaign will be created from this menu.', relatedRoute: 'Profile', action: 'Open Profile' },
  OrdersPayments: { title: 'Orders and Payments', description: 'Order and payment history will be shown here when a supported WorldLink transaction service is connected.', relatedRoute: 'Profile', action: 'Back to Profile' },
  DarkMode: { title: 'Dark Mode', description: 'WorldLink currently uses its dark appearance. Additional appearance controls can be added to Settings.', relatedRoute: 'Settings', action: 'Open Settings' },
};

const VERIFICATION_TYPES = [
  { label: 'Creator', value: 'creator', free: true },
  { label: 'Business', value: 'business', free: false },
  { label: 'Public figure', value: 'public_figure', free: false },
  { label: 'Community', value: 'community', free: false },
];

const TROPHY_LEVELS = [
  { id: 'first_post', title: 'First Post', description: 'Publish your first post', icon: 'document-text-outline', stat: 'posts', target: 1 },
  { id: 'active_creator', title: 'Active Creator', description: 'Publish 10 posts', icon: 'create-outline', stat: 'posts', target: 10 },
  { id: 'content_star', title: 'Content Star', description: 'Publish 50 posts', icon: 'star-outline', stat: 'posts', target: 50 },
  { id: 'first_likes', title: 'Appreciated', description: 'Receive 10 likes on your posts', icon: 'heart-outline', stat: 'likesReceived', target: 10 },
  { id: 'popular_creator', title: 'Popular Creator', description: 'Receive 100 likes on your posts', icon: 'heart', stat: 'likesReceived', target: 100 },
  { id: 'community_favorite', title: 'Community Favorite', description: 'Receive 500 likes on your posts', icon: 'ribbon-outline', stat: 'likesReceived', target: 500 },
  { id: 'first_followers', title: 'Growing Community', description: 'Reach 10 followers', icon: 'people-outline', stat: 'followers', target: 10 },
  { id: 'community_builder', title: 'Community Builder', description: 'Reach 100 followers', icon: 'people', stat: 'followers', target: 100 },
  { id: 'reel_creator', title: 'Reel Creator', description: 'Publish your first reel', icon: 'videocam-outline', stat: 'reels', target: 1 },
  { id: 'reel_pro', title: 'Reel Pro', description: 'Publish 10 reels', icon: 'film-outline', stat: 'reels', target: 10 },
  { id: 'story_creator', title: 'Story Creator', description: 'Publish your first story', icon: 'albums-outline', stat: 'stories', target: 1 },
];

const DEFAULT_SETTINGS = {
  private_account: false,
  show_activity_status: true,
  allow_messages_from: 'everyone',
  allow_tags_from: 'everyone',
  push_notifications: true,
  email_notifications: false,
  link_ai_enabled: true,
  link_ai_save_history: true,
  link_ai_personalization: true,
};

export default function MenuScreen({
  navigation,
  onNavigate,
  onClose,
  currentUser,
  onLogout,
  onLanguageChange,
}) {
  const [user, setUser] = useState(currentUser || null);
  const [activeModal, setActiveModal] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [menuSearch, setMenuSearch] = useState('');

  const [verifiedBadge, setVerifiedBadge] = useState(null);
  const [verificationRequest, setVerificationRequest] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);

  const [selectedType, setSelectedType] = useState('creator');
  const [applicationName, setApplicationName] = useState('');
  const [applicationReason, setApplicationReason] = useState('');
  const [evidenceUrl, setEvidenceUrl] = useState('');

  const [stats, setStats] = useState({
    posts: 0,
    likesReceived: 0,
    followers: 0,
    following: 0,
    reels: 0,
    stories: 0,
  });

  const [statsError, setStatsError] = useState('');

  const userId = user?.id || currentUser?.id;

  const displayName =
    user?.user_metadata?.display_name ||
    user?.user_metadata?.full_name ||
    user?.display_name ||
    user?.email?.split('@')[0] ||
    'WorldLink Member';

  const avatarUrl =
    user?.user_metadata?.avatar_url ||
    user?.user_metadata?.picture ||
    null;

  const selectedVerification = VERIFICATION_TYPES.find(
    item => item.value === selectedType
  );

  const isCreatorApplication = selectedType === 'creator';

  const loadUser = useCallback(async () => {
    const { data, error } = await supabase.auth.getUser();

    if (!error && data?.user) {
      setUser(data.user);
      return data.user;
    }

    if (currentUser?.id) {
      setUser(currentUser);
      return currentUser;
    }

    return null;
  }, [currentUser]);

  const loadVerification = useCallback(async id => {
    if (!id) return;

    const [badgeResult, requestResult] = await Promise.all([
      supabase
        .from('verified_profiles')
        .select('user_id, badge_type, approved_at')
        .eq('user_id', id)
        .maybeSingle(),

      supabase
        .from('verification_requests')
        .select('*')
        .eq('user_id', id)
        .order('submitted_at', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    if (badgeResult.error) {
      console.warn('Badge loading error:', badgeResult.error.message);
    } else {
      setVerifiedBadge(badgeResult.data || null);
    }

    if (requestResult.error) {
      console.warn('Verification loading error:', requestResult.error.message);
    } else {
      setVerificationRequest(requestResult.data || null);
    }
  }, []);

  const loadStats = useCallback(async id => {
    if (!id) return;

    setStatsError('');

    try {
      const [
        postCountResult,
        postIdsResult,
        followerResult,
        followingResult,
        reelResult,
        storyResult,
      ] = await Promise.all([
        supabase.from('posts').select('id', { count: 'exact', head: true })
          .or(`author_id.eq.${id},user_id.eq.${id}`),

        supabase.from('posts').select('id')
          .or(`author_id.eq.${id},user_id.eq.${id}`).limit(1000),

        supabase.from('follows').select('id', { count: 'exact', head: true })
          .eq('following_id', id),

        supabase.from('follows').select('id', { count: 'exact', head: true })
          .eq('follower_id', id),

        supabase.from('reels').select('id', { count: 'exact', head: true })
          .eq('user_id', id),

        supabase.from('stories').select('id', { count: 'exact', head: true })
          .eq('user_id', id),
      ]);

      const errors = [
        postCountResult.error,
        postIdsResult.error,
        followerResult.error,
        followingResult.error,
        reelResult.error,
        storyResult.error,
      ].filter(Boolean);

      if (errors.length) throw errors[0];

      const postIds = (postIdsResult.data || []).map(post => post.id);
      let likesReceived = 0;

      if (postIds.length > 0) {
        const likesResult = await supabase
          .from('likes')
          .select('id', { count: 'exact', head: true })
          .in('post_id', postIds);

        if (likesResult.error) throw likesResult.error;
        likesReceived = likesResult.count || 0;
      }

      setStats({
        posts: postCountResult.count || 0,
        likesReceived,
        followers: followerResult.count || 0,
        following: followingResult.count || 0,
        reels: reelResult.count || 0,
        stories: storyResult.count || 0,
      });
    } catch (error) {
      console.warn('WorldLink statistics error:', error.message);
      setStatsError('Some statistics could not be loaded. Check your Supabase permissions.');
    }
  }, []);

  const loadAdminAccess = useCallback(async () => {
    try {
      const { data, error } = await supabase.functions.invoke(
        'verification-admin',
        { body: { action: 'list' } }
      );
      if (error || data?.error) throw error || new Error(data.error);
      setIsAdmin(Array.isArray(data?.requests));
    } catch {
      setIsAdmin(false);
    }
  }, []);

  const loadEverything = useCallback(async () => {
    setLoading(true);

    const activeUser = await loadUser();
    const id = activeUser?.id || currentUser?.id;

    if (!id) {
      setLoading(false);
      return;
    }

    await Promise.all([
      loadVerification(id),
      loadStats(id),
      loadAdminAccess(),
    ]);

    setLoading(false);
  }, [loadUser, currentUser, loadVerification, loadStats, loadAdminAccess]);

  useEffect(() => {
    loadEverything();
  }, [loadEverything]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    const id = user?.id || currentUser?.id;

    if (id) {
      await Promise.all([
        loadVerification(id),
        loadStats(id),
        loadAdminAccess(),
      ]);
    }

    setRefreshing(false);
  }, [user, currentUser, loadVerification, loadStats, loadAdminAccess]);

  const handleNavigation = route => {
    if (route === 'Verification') {
      setActiveModal('verification');
      return;
    }

    if (route === 'Badges') {
      setActiveModal('badges');
      return;
    }

    if ([
      'Settings',
      'AccountsCenter',
      'Privacy',
      'CloseFriends',
      'LinkAISettings',
    ].includes(route)) {
      setActiveModal(route);
      return;
    }

    if (FEATURE_INFO[route]) {
      setActiveModal(`feature:${route}`);
      return;
    }

    if (onNavigate) {
      onNavigate(route);
      return;
    }

    if (navigation?.navigate) {
      navigation.navigate(route);
      return;
    }

    Alert.alert('Navigation', `${route} is not connected in App.js yet.`);
  };

  const submitVerification = async () => {
    if (!userId) {
      Alert.alert('Sign in required', 'Please sign in before applying.');
      return;
    }

    if (!isCreatorApplication) {
      Alert.alert(
        'Paid verification',
        'This verification category requires payment. Payment processing is not connected yet, so no payment will be requested or accepted here.'
      );
      return;
    }

    if (!applicationName.trim()) {
      Alert.alert('Missing name', 'Enter the name you want displayed on your verification request.');
      return;
    }

    if (applicationReason.trim().length < 20) {
      Alert.alert('More information needed', 'Please explain why you are applying in at least 20 characters.');
      return;
    }

    if (verificationRequest?.status === 'pending') {
      Alert.alert('Application pending', 'You already have a verification application waiting for review.');
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        user_id: userId,
        request_type: 'creator',
        display_name: applicationName.trim(),
        profile_username: user?.user_metadata?.username || user?.username || null,
        reason: applicationReason.trim(),
        evidence_url: evidenceUrl.trim() || null,
        status: 'pending',
      };

      const { error } = await supabase
        .from('verification_requests')
        .insert(payload);

      if (error) throw error;

      Alert.alert(
        'Application submitted',
        'Your free creator verification application has been sent for review.'
      );

      setApplicationName('');
      setApplicationReason('');
      setEvidenceUrl('');

      await loadVerification(userId);
    } catch (error) {
      console.warn('Verification submission error:', error.message);
      Alert.alert('Could not submit', error.message || 'Please try again later.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleLogout = async () => {
    Alert.alert('Log out', 'Are you sure you want to log out of WorldLink?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Log out',
        style: 'destructive',
        onPress: async () => {
          const { error } = await supabase.auth.signOut();

          if (error) {
            Alert.alert('Logout failed', error.message);
            return;
          }

          if (onLogout) {
            onLogout();
          } else if (navigation?.reset) {
            navigation.reset({
              index: 0,
              routes: [{ name: 'Login' }],
            });
          }
        },
      },
    ]);
  };

  const trophyList = useMemo(() => {
    return TROPHY_LEVELS.map(trophy => ({
      ...trophy,
      current: stats[trophy.stat] || 0,
      unlocked: (stats[trophy.stat] || 0) >= trophy.target,
    }));
  }, [stats]);

  const unlockedTrophies = trophyList.filter(item => item.unlocked).length;

  const renderMenuItem = item => (
    <TouchableOpacity
      key={item.route}
      style={styles.menuItem}
      activeOpacity={0.75}
      onPress={() => handleNavigation(item.route)}
    >
      <View style={styles.menuIcon}>
        <Ionicons name={item.icon} size={21} color={COLORS.blue} />
      </View>

      <View style={styles.menuItemText}>
        <Text style={styles.menuItemTitle}>{item.label}</Text>
        <Text style={styles.menuItemSubtitle}>{item.subtitle}</Text>
      </View>

      {item.route === 'Badges' && unlockedTrophies > 0 ? (
        <View style={styles.smallCount}>
          <Text style={styles.smallCountText}>{unlockedTrophies}</Text>
        </View>
      ) : null}

      {item.route === 'Verification' && verifiedBadge ? (
        <Ionicons name="checkmark-circle" size={19} color={COLORS.blue} />
      ) : null}

      <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
    </TouchableOpacity>
  );

  const renderFeatureModal = () => {
    const featureKey = activeModal?.startsWith('feature:') ? activeModal.slice(8) : null;
    const feature = featureKey ? FEATURE_INFO[featureKey] : null;
    return (
      <Modal
        visible={!!feature}
        transparent
        animationType="fade"
        onRequestClose={() => setActiveModal(null)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.featureModal}>
            <View style={styles.featureIcon}>
              <Ionicons name="sparkles-outline" size={30} color="#FFFFFF" />
            </View>
            <Text style={styles.modalTitle}>{feature?.title}</Text>
            <Text style={styles.featureDescription}>{feature?.description}</Text>
            <TouchableOpacity
              style={styles.featureAction}
              activeOpacity={0.8}
              onPress={() => {
                const nextRoute = feature?.relatedRoute;
                setActiveModal(null);
                if (nextRoute) {
                  if (onNavigate) onNavigate(nextRoute);
                  else if (navigation?.navigate) navigation.navigate(nextRoute);
                }
              }}
            >
              <Text style={styles.featureActionText}>{feature?.action || 'Continue'}</Text>
              <Ionicons name="arrow-forward" size={18} color="#FFFFFF" />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setActiveModal(null)} style={styles.featureClose}>
              <Text style={styles.featureCloseText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    );
  };

  const renderVerificationModal = () => (
    <Modal
      visible={activeModal === 'verification'}
      animationType="slide"
      transparent
      onRequestClose={() => setActiveModal(null)}
    >
      <View style={styles.modalBackdrop}>
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <View>
              <Text style={styles.modalTitle}>WorldLink Verification</Text>
              <Text style={styles.modalSubtitle}>Official profile verification</Text>
            </View>
            <TouchableOpacity onPress={() => setActiveModal(null)} style={styles.closeButton}>
              <Ionicons name="close" size={24} color={COLORS.text} />
            </TouchableOpacity>
          </View>

          <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
            {verifiedBadge ? (
              <View style={styles.successCard}>
                <Ionicons name="checkmark-circle" size={42} color={COLORS.blue} />
                <Text style={styles.successTitle}>Officially verified</Text>
                <Text style={styles.mutedText}>Your WorldLink profile has an official verification badge.</Text>
                <Text style={styles.badgeTypeText}>Badge type: {verifiedBadge.badge_type}</Text>
              </View>
            ) : null}

            {!verifiedBadge && verificationRequest?.status === 'pending' ? (
              <View style={styles.statusCard}>
                <Ionicons name="time-outline" size={30} color={COLORS.gold} />
                <Text style={styles.statusTitle}>Application under review</Text>
                <Text style={styles.mutedText}>Your application has been received and is waiting for review.</Text>
                <Text style={styles.statusDate}>
                  Submitted: {new Date(verificationRequest.submitted_at).toLocaleDateString()}
                </Text>
              </View>
            ) : null}

            {!verifiedBadge && verificationRequest?.status === 'rejected' ? (
              <View style={styles.rejectedCard}>
                <Ionicons name="alert-circle-outline" size={30} color={COLORS.red} />
                <Text style={styles.statusTitle}>Application not approved</Text>
                <Text style={styles.mutedText}>
                  {verificationRequest.review_note || 'Your previous application was not approved. You may submit a new creator application.'}
                </Text>
              </View>
            ) : null}

            {!verifiedBadge && verificationRequest?.status === 'approved' ? (
              <View style={styles.statusCard}>
                <Ionicons name="hourglass-outline" size={30} color={COLORS.gold} />
                <Text style={styles.statusTitle}>Approval being processed</Text>
                <Text style={styles.mutedText}>
                  Your request is approved, but the official badge has not appeared on your profile yet.
                </Text>
              </View>
            ) : null}

            {!verifiedBadge && verificationRequest?.status !== 'pending' &&
              verificationRequest?.status !== 'approved' ? (
              <>
                <Text style={styles.sectionHeading}>Choose verification type</Text>

                {VERIFICATION_TYPES.map(type => {
                  const selected = selectedType === type.value;

                  return (
                    <TouchableOpacity
                      key={type.value}
                      style={[styles.typeOption, selected && styles.typeOptionSelected]}
                      onPress={() => setSelectedType(type.value)}
                    >
                      <View style={styles.typeOptionLeft}>
                        <Ionicons
                          name={selected ? 'radio-button-on' : 'radio-button-off'}
                          size={21}
                          color={selected ? COLORS.blue : COLORS.muted}
                        />
                        <Text style={styles.typeOptionText}>{type.label}</Text>
                      </View>

                      <Text style={[styles.priceLabel, type.free ? styles.freeLabel : styles.paidLabel]}>
                        {type.free ? 'FREE' : 'PAID'}
                      </Text>
                    </TouchableOpacity>
                  );
                })}

                {isCreatorApplication ? (
                  <View style={styles.freeInfo}>
                    <Ionicons name="checkmark-circle" size={20} color={COLORS.green} />
                    <Text style={styles.freeInfoText}>
                      Creator verification applications are free. Approval is still subject to review.
                    </Text>
                  </View>
                ) : (
                  <View style={styles.paidInfo}>
                    <Ionicons name="card-outline" size={22} color={COLORS.gold} />
                    <Text style={styles.paidInfoText}>
                      {selectedVerification?.label} verification requires payment. A secure payment provider and server-side payment confirmation must be connected before applications can be submitted.
                    </Text>
                  </View>
                )}

                {isCreatorApplication ? (
                  <>
                    <Text style={styles.inputLabel}>Display name</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="Your creator name"
                      placeholderTextColor={COLORS.muted}
                      value={applicationName}
                      onChangeText={setApplicationName}
                      maxLength={80}
                    />

                    <Text style={styles.inputLabel}>Why should your account be verified?</Text>
                    <TextInput
                      style={[styles.textInput, styles.multilineInput]}
                      placeholder="Tell us about your creator work..."
                      placeholderTextColor={COLORS.muted}
                      value={applicationReason}
                      onChangeText={setApplicationReason}
                      multiline
                      maxLength={1000}
                    />

                    <Text style={styles.inputLabel}>Public evidence link (optional)</Text>
                    <TextInput
                      style={styles.textInput}
                      placeholder="https://..."
                      placeholderTextColor={COLORS.muted}
                      value={evidenceUrl}
                      onChangeText={setEvidenceUrl}
                      autoCapitalize="none"
                      keyboardType="url"
                    />

                    <TouchableOpacity
                      style={[styles.primaryButton, submitting && styles.disabledButton]}
                      disabled={submitting}
                      onPress={submitVerification}
                    >
                      {submitting ? (
                        <ActivityIndicator color="#FFFFFF" />
                      ) : (
                        <Text style={styles.primaryButtonText}>Submit free creator application</Text>
                      )}
                    </TouchableOpacity>
                  </>
                ) : null}
              </>
            ) : null}

            <Text style={styles.disclaimer}>
              WorldLink staff review applications. Submitting an application does not guarantee approval. Never share your password or private account credentials as verification evidence.
            </Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );

  const renderBadgesModal = () => (
    <Modal
      visible={activeModal === 'badges'}
      animationType="slide"
      transparent
      onRequestClose={() => setActiveModal(null)}
    >
      <View style={styles.modalBackdrop}>
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <View>
              <Text style={styles.modalTitle}>Badges and Trophies</Text>
              <Text style={styles.modalSubtitle}>Your WorldLink achievements</Text>
            </View>
            <TouchableOpacity onPress={() => setActiveModal(null)} style={styles.closeButton}>
              <Ionicons name="close" size={24} color={COLORS.text} />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.blue} />
            }
          >
            <View style={styles.achievementSummary}>
              <View style={styles.trophyCircle}>
                <Ionicons name="trophy" size={30} color={COLORS.gold} />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.summaryTitle}>Your achievements</Text>
                <Text style={styles.summarySubtitle}>
                  {unlockedTrophies} of {trophyList.length} trophies unlocked
                </Text>
              </View>
            </View>

            {verifiedBadge ? (
              <View style={styles.officialBadgeCard}>
                <Ionicons name="checkmark-circle" size={27} color={COLORS.blue} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.officialBadgeTitle}>Official WorldLink badge</Text>
                  <Text style={styles.mutedText}>{verifiedBadge.badge_type} verification</Text>
                </View>
                <Text style={styles.earnedLabel}>EARNED</Text>
              </View>
            ) : (
              <TouchableOpacity
                style={styles.verificationPrompt}
                onPress={() => setActiveModal('verification')}
              >
                <Ionicons name="shield-checkmark-outline" size={25} color={COLORS.blue} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.officialBadgeTitle}>Get an official badge</Text>
                  <Text style={styles.mutedText}>Creator verification applications are free.</Text>
                </View>
                <Ionicons name="chevron-forward" size={18} color={COLORS.muted} />
              </TouchableOpacity>
            )}

            <Text style={styles.sectionHeading}>Your statistics</Text>

            <View style={styles.statsGrid}>
              <StatBox label="Posts" value={stats.posts} icon="images-outline" />
              <StatBox label="Likes received" value={stats.likesReceived} icon="heart-outline" />
              <StatBox label="Followers" value={stats.followers} icon="people-outline" />
              <StatBox label="Following" value={stats.following} icon="person-add-outline" />
              <StatBox label="Reels" value={stats.reels} icon="videocam-outline" />
              <StatBox label="Stories" value={stats.stories} icon="albums-outline" />
            </View>

            {statsError ? <Text style={styles.errorText}>{statsError}</Text> : null}

            <Text style={styles.sectionHeading}>Trophy collection</Text>

            {trophyList.map(trophy => (
              <View
                key={trophy.id}
                style={[styles.trophyItem, trophy.unlocked && styles.trophyItemUnlocked]}
              >
                <View style={[styles.trophyIcon, trophy.unlocked && styles.trophyIconUnlocked]}>
                  <Ionicons
                    name={trophy.icon}
                    size={23}
                    color={trophy.unlocked ? COLORS.gold : COLORS.muted}
                  />
                </View>

                <View style={styles.trophyText}>
                  <Text style={styles.trophyTitle}>{trophy.title}</Text>
                  <Text style={styles.mutedText}>{trophy.description}</Text>
                  <Text style={styles.progressText}>
                    {Math.min(trophy.current, trophy.target)} / {trophy.target}
                  </Text>
                  <View style={styles.progressTrack}>
                    <View
                      style={[
                        styles.progressFill,
                        {
                          width: `${Math.min(100, (trophy.current / trophy.target) * 100)}%`,
                        },
                      ]}
                    />
                  </View>
                </View>

                {trophy.unlocked ? (
                  <Ionicons name="checkmark-circle" size={22} color={COLORS.green} />
                ) : (
                  <Ionicons name="lock-closed-outline" size={19} color={COLORS.muted} />
                )}
              </View>
            ))}

            <Text style={styles.disclaimer}>
              Trophies are calculated from available WorldLink activity records. View-count trophies are not shown because the current database does not yet contain a verified post or reel view counter.
            </Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer}>
        <StatusBar barStyle="light-content" backgroundColor={COLORS.background} />
        <ActivityIndicator size="large" color={COLORS.blue} />
        <Text style={styles.loadingText}>Loading WorldLink menu...</Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.background} />

      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => {
            if (onClose) onClose();
            else if (navigation?.goBack) navigation.goBack();
          }}
          style={styles.headerBack}
        >
          <Ionicons name="arrow-back" size={23} color={COLORS.text} />
        </TouchableOpacity>

        <View style={{ flex: 1, marginLeft: 8 }}><Text style={styles.headerTitle}>WorldLink</Text><Text style={{ color: COLORS.muted, fontSize: 10, marginTop: 2 }}>Your menu</Text></View>

        <TouchableOpacity onPress={onRefresh} style={styles.headerBack}>
          <Ionicons name="refresh-outline" size={22} color={COLORS.text} />
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={COLORS.blue} />
        }
      >
        <TouchableOpacity
          style={styles.profileCard}
          activeOpacity={0.8}
          onPress={() => handleNavigation('Profile')}
        >
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.avatar} />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Ionicons name="person" size={30} color={COLORS.text} />
            </View>
          )}

          <View style={styles.profileInfo}>
            <View style={styles.nameRow}>
              <Text style={styles.profileName}>{displayName}</Text>
              {verifiedBadge ? (
                <Ionicons name="checkmark-circle" size={19} color={COLORS.blue} />
              ) : null}
            </View>
            <Text style={styles.profileEmail}>
              {user?.email || currentUser?.email || 'WorldLink account'}
            </Text>
            <Text style={styles.viewProfile}>View profile</Text>
          </View>

          <Ionicons name="chevron-forward" size={20} color={COLORS.muted} />
        </TouchableOpacity>

        <View style={styles.quickStats}>
          <QuickStat label="Posts" value={stats.posts} />
          <QuickStat label="Followers" value={stats.followers} />
          <QuickStat label="Likes" value={stats.likesReceived} />
        </View>

        <View style={{ marginHorizontal: 16, marginTop: 14, marginBottom: 3 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', backgroundColor: COLORS.card, borderRadius: 13, borderWidth: 1, borderColor: COLORS.border, paddingHorizontal: 13, minHeight: 47 }}>
            <Ionicons name="search-outline" size={19} color={COLORS.muted} />
            <TextInput value={menuSearch} onChangeText={setMenuSearch} placeholder="Search WorldLink settings and tools" placeholderTextColor={COLORS.muted} style={{ flex: 1, color: COLORS.text, paddingVertical: 10, paddingHorizontal: 9, fontSize: 13 }} />
            {!!menuSearch && <TouchableOpacity onPress={() => setMenuSearch('')}><Ionicons name="close-circle" size={19} color={COLORS.muted} /></TouchableOpacity>}
          </View>
        </View>

        <View style={{ marginHorizontal: 16, marginTop: 14 }}>
          <Text style={styles.sectionTitle}>QUICK ACCESS</Text>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {[
              { label: 'Home', icon: 'home-outline', route: 'Home' },
              { label: 'Reels', icon: 'play-outline', route: 'Reels' },
              { label: 'Messages', icon: 'paper-plane-outline', route: 'Messages' },
              { label: 'Discover', icon: 'compass-outline', route: 'Discover' },
            ].map(item => (
              <TouchableOpacity key={item.route} onPress={() => handleNavigation(item.route)} style={{ flex: 1, minHeight: 67, borderRadius: 13, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, alignItems: 'center', justifyContent: 'center', gap: 5 }}>
                <Ionicons name={item.icon} size={21} color={COLORS.blue} />
                <Text style={{ color: COLORS.text, fontSize: 10, fontWeight: '700' }}>{item.label}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {[...MENU_SECTIONS, ...(isAdmin ? [{
          title: 'ADMINISTRATION',
          items: [
            { label: 'Verification review', subtitle: 'Review and manage badge applications', icon: 'shield-checkmark-outline', route: 'AdminVerification' },
          ],
        }] : [])].map(section => ({
          ...section,
          items: section.items.filter(item =>
            !menuSearch.trim() ||
            item.label.toLowerCase().includes(menuSearch.trim().toLowerCase()) ||
            item.subtitle.toLowerCase().includes(menuSearch.trim().toLowerCase())
          ),
        })).filter(section => section.items.length > 0).map(section => (
          <View key={section.title} style={styles.section}>
            <Text style={styles.sectionTitle}>{section.title}</Text>
            <View style={styles.sectionCard}>
              {section.items.map(renderMenuItem)}
            </View>
          </View>
        ))}
        {!!menuSearch && ![...MENU_SECTIONS, ...(isAdmin ? [{ title: 'ADMINISTRATION', items: [{ label: 'Verification review', subtitle: 'Review and manage badge applications' }] }] : [])].some(section => section.items.some(item => item.label.toLowerCase().includes(menuSearch.trim().toLowerCase()) || item.subtitle.toLowerCase().includes(menuSearch.trim().toLowerCase()))) && (
          <Text style={{ color: COLORS.muted, textAlign: 'center', marginHorizontal: 20, marginTop: 18 }}>No matching WorldLink menu items.</Text>
        )}

        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout} activeOpacity={0.8}>
          <Ionicons name="log-out-outline" size={21} color={COLORS.red} />
          <Text style={styles.logoutText}>Log out</Text>
        </TouchableOpacity>

        <Text style={styles.versionText}>WorldLink · Version 1.0.0</Text>
        <View style={{ height: 35 }} />
      </ScrollView>

      {renderVerificationModal()}
      {renderBadgesModal()}
      {renderFeatureModal()}

      <WorldLinkConnectionModal
        visible={[
          'Settings',
          'AccountsCenter',
          'Privacy',
          'CloseFriends',
          'LinkAISettings',
        ].includes(activeModal)}
        route={activeModal}
        userId={userId}
        onClose={() => setActiveModal(null)}
      />
    </SafeAreaView>
  );
}

function WorldLinkConnectionModal({ visible, route, userId, onClose }) {
  const [settings, setSettings] = useState(DEFAULT_SETTINGS);
  const [profile, setProfile] = useState({
    display_name: '',
    username: '',
    bio: '',
  });
  const [friends, setFriends] = useState([]);
  const [search, setSearch] = useState('');
  const [results, setResults] = useState([]);
  const [busy, setBusy] = useState(false);
  const [saving, setSaving] = useState(false);

  const loadFriends = useCallback(async () => {
    if (!userId) return;

    const { data, error } = await supabase
      .from('worldlink_close_friends')
      .select('friend_id')
      .eq('user_id', userId);

    if (error) throw error;

    const ids = (data || []).map(item => item.friend_id);

    if (!ids.length) {
      setFriends([]);
      return;
    }

    const { data: profiles, error: profileError } = await supabase
      .from('profiles')
      .select('id, username, display_name, avatar_url')
      .in('id', ids);

    if (profileError) throw profileError;
    setFriends(profiles || []);
  }, [userId]);

  const loadData = useCallback(async () => {
    if (!userId) return;

    setBusy(true);

    try {
      const { data: settingData, error: settingError } = await supabase
        .from('worldlink_user_settings')
        .select('*')
        .eq('user_id', userId)
        .maybeSingle();

      if (settingError) throw settingError;

      if (settingData) {
        setSettings({ ...DEFAULT_SETTINGS, ...settingData });
      } else {
        const { error } = await supabase
          .from('worldlink_user_settings')
          .upsert({ user_id: userId });

        if (error) throw error;
        setSettings(DEFAULT_SETTINGS);
      }

      const { data: profileData, error: profileError } = await supabase
        .from('profiles')
        .select('display_name, username, bio')
        .eq('id', userId)
        .maybeSingle();

      if (profileError) throw profileError;

      if (profileData) {
        setProfile({
          display_name: profileData.display_name || '',
          username: profileData.username || '',
          bio: profileData.bio || '',
        });
      }

      await loadFriends();
    } catch (error) {
      Alert.alert('Loading error', error.message || 'Could not load your settings.');
    } finally {
      setBusy(false);
    }
  }, [userId, loadFriends]);

  useEffect(() => {
    if (visible) loadData();
  }, [visible, loadData]);

  const saveSetting = async (key, value) => {
    if (!userId || saving) return;

    const previous = settings;
    setSettings(old => ({ ...old, [key]: value }));
    setSaving(true);

    try {
      const { error } = await supabase
        .from('worldlink_user_settings')
        .upsert({
          user_id: userId,
          [key]: value,
          updated_at: new Date().toISOString(),
        });

      if (error) throw error;
    } catch (error) {
      setSettings(previous);
      Alert.alert('Save failed', error.message || 'Your setting could not be saved.');
    } finally {
      setSaving(false);
    }
  };

  const saveProfile = async () => {
    if (!userId || saving) return;

    const cleanUsername = profile.username.trim().replace(/^@/, '').toLowerCase();

    if (!profile.display_name.trim() || !cleanUsername) {
      Alert.alert('Missing information', 'Display name and username are required.');
      return;
    }

    if (!/^[a-z0-9_.]{3,30}$/.test(cleanUsername)) {
      Alert.alert('Invalid username', 'Use 3–30 characters: letters, numbers, underscores or periods.');
      return;
    }

    setSaving(true);

    try {
      const { error } = await supabase
        .from('profiles')
        .upsert({
          id: userId,
          display_name: profile.display_name.trim(),
          username: cleanUsername,
          bio: profile.bio.trim(),
        }, { onConflict: 'id' });

      if (error) throw error;

      setProfile(old => ({ ...old, username: cleanUsername }));
      Alert.alert('Saved', 'Your profile information has been updated.');
    } catch (error) {
      Alert.alert('Save failed', error.message || 'Could not update your profile.');
    } finally {
      setSaving(false);
    }
  };

  const searchProfiles = async () => {
    const term = search.trim();

    if (!userId || term.length < 2) {
      Alert.alert('Search', 'Enter at least two characters.');
      return;
    }

    setBusy(true);

    try {
      const [usernameResult, nameResult] = await Promise.all([
        supabase.from('profiles')
          .select('id, username, display_name, avatar_url')
          .ilike('username', `%${term}%`)
          .neq('id', userId)
          .limit(15),

        supabase.from('profiles')
          .select('id, username, display_name, avatar_url')
          .ilike('display_name', `%${term}%`)
          .neq('id', userId)
          .limit(15),
      ]);

      if (usernameResult.error) throw usernameResult.error;
      if (nameResult.error) throw nameResult.error;

      const combined = [
        ...(usernameResult.data || []),
        ...(nameResult.data || []),
      ];

      const unique = Array.from(
        new Map(combined.map(item => [item.id, item])).values()
      );

      const existingIds = new Set(friends.map(item => item.id));
      setResults(unique.filter(item => !existingIds.has(item.id)));
    } catch (error) {
      Alert.alert('Search failed', error.message || 'Could not search profiles.');
    } finally {
      setBusy(false);
    }
  };

  const addFriend = async friendId => {
    if (!userId) return;

    try {
      const { error } = await supabase
        .from('worldlink_close_friends')
        .insert({ user_id: userId, friend_id: friendId });

      if (error) throw error;

      await loadFriends();
      setResults(old => old.filter(item => item.id !== friendId));
    } catch (error) {
      Alert.alert('Could not add friend', error.message || 'Please try again.');
    }
  };

  const removeFriend = async friendId => {
    try {
      const { error } = await supabase
        .from('worldlink_close_friends')
        .delete()
        .eq('user_id', userId)
        .eq('friend_id', friendId);

      if (error) throw error;

      await loadFriends();
    } catch (error) {
      Alert.alert('Could not remove friend', error.message || 'Please try again.');
    }
  };

  const toggle = (label, key) => (
    <TouchableOpacity
      key={key}
      style={styles.settingRow}
      onPress={() => saveSetting(key, !settings[key])}
      disabled={saving}
    >
      <Text style={styles.settingLabel}>{label}</Text>
      <Ionicons
        name={settings[key] ? 'toggle' : 'toggle-outline'}
        size={30}
        color={settings[key] ? COLORS.green : COLORS.muted}
      />
    </TouchableOpacity>
  );

  const choice = (label, key, values) => (
    <View style={{ marginTop: 17 }}>
      <Text style={styles.settingLabel}>{label}</Text>
      <View style={styles.choiceRow}>
        {values.map(value => (
          <TouchableOpacity
            key={value}
            disabled={saving}
            onPress={() => saveSetting(key, value)}
            style={[
              styles.choiceButton,
              settings[key] === value && styles.choiceButtonSelected,
            ]}
          >
            <Text style={styles.choiceText}>{value}</Text>
          </TouchableOpacity>
        ))}
      </View>
    </View>
  );

  const profileInput = (label, key, multiline = false) => (
    <View style={{ marginTop: 15 }}>
      <Text style={styles.inputLabel}>{label}</Text>
      <TextInput
        value={profile[key]}
        onChangeText={value => setProfile(old => ({ ...old, [key]: value }))}
        placeholder={label}
        placeholderTextColor={COLORS.muted}
        multiline={multiline}
        maxLength={key === 'bio' ? 250 : 80}
        style={[
          styles.textInput,
          multiline && styles.multilineInput,
        ]}
      />
    </View>
  );

  if (!visible) return null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
    >
      <View style={styles.modalBackdrop}>
        <View style={styles.modalContainer}>
          <View style={styles.modalHeader}>
            <View>
              <Text style={styles.modalTitle}>
                {route === 'Settings' ? 'Settings and activity' : route === 'AccountsCenter' ? 'Accounts Center' :
                  route === 'LinkAISettings' ? 'Link AI Settings' :
                    route === 'CloseFriends' ? 'Close Friends' : route}
              </Text>
              <Text style={styles.modalSubtitle}>WorldLink account preferences</Text>
            </View>

            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <Ionicons name="close" size={24} color={COLORS.text} />
            </TouchableOpacity>
          </View>

          {busy ? (
            <ActivityIndicator color={COLORS.blue} style={{ marginBottom: 12 }} />
          ) : null}

          <ScrollView keyboardShouldPersistTaps="handled">
            {route === 'Settings' && (
              <>
                {[
                  {
                    title: 'How you use WorldLink',
                    items: [
                      ['Blocked', 'ban-outline', 'Manage accounts you have blocked.'],
                      ['Story, live and location', 'eye-off-outline', 'Manage story visibility, live preferences and location permissions.'],
                      ['Language', 'language-outline', 'Choose the language WorldLink should use.'],
                      ['Activity in Friends feed', 'people-outline', 'Manage which of your activities appear in the friends feed.'],
                    ],
                  },
                  {
                    title: 'How others can interact with you',
                    items: [
                      ['Messages and story replies', 'paper-plane-outline', 'Manage who can message you and reply to your stories.'],
                      ['Tags and mentions', 'at-outline', 'Manage who can tag or mention your account.'],
                      ['Comments', 'chatbubble-outline', 'Manage comment permissions and controls.'],
                      ['Sharing', 'repeat-outline', 'Manage sharing and resharing permissions.'],
                      ['Avatar interactions', 'happy-outline', 'Manage avatar interaction preferences.'],
                      ['Restricted', 'person-remove-outline', 'Manage restricted accounts.'],
                      ['Limit interactions', 'alert-circle-outline', 'Manage temporary limits on interactions.'],
                      ['Hidden words', 'text-outline', 'Manage words and phrases you want filtered.'],
                      ['Follow and invite friends', 'person-add-outline', 'Manage friend invitations and follow suggestions.'],
                    ],
                  },
                  {
                    title: 'What you see',
                    items: [
                      ['Favourites', 'star-outline', 'Manage favourite accounts and content.'],
                      ['Muted', 'volume-mute-outline', 'Manage accounts and content you have muted.'],
                    ],
                  },
                ].map(section => (
                  <View key={section.title} style={{ marginBottom: 18 }}>
                    <Text style={styles.sectionHeading}>{section.title}</Text>
                    {section.items.map(([label, icon, description]) => (
                      <TouchableOpacity
                        key={label}
                        style={{
                          minHeight: 66,
                          flexDirection: 'row',
                          alignItems: 'center',
                          paddingVertical: 10,
                          borderBottomWidth: 1,
                          borderBottomColor: COLORS.border,
                          gap: 15,
                        }}
                        onPress={() => label === 'Language' ? Alert.alert('Choose language', 'Select your preferred WorldLink language.', [
                          { text: 'English (US)', onPress: () => onLanguageChange?.('en-US') },
                          { text: 'English (UK)', onPress: () => onLanguageChange?.('en-GB') },
                          { text: 'Português', onPress: () => onLanguageChange?.('pt') },
                          { text: 'Español', onPress: () => onLanguageChange?.('es') },
                          { text: 'Français', onPress: () => onLanguageChange?.('fr') },
                          { text: 'Kiswahili', onPress: () => onLanguageChange?.('sw') },
                          { text: 'العربية', onPress: () => onLanguageChange?.('ar') },
                          { text: 'Deutsch', onPress: () => onLanguageChange?.('de') },
                          { text: 'हिन्दी', onPress: () => onLanguageChange?.('hi') },
                          { text: '中文', onPress: () => onLanguageChange?.('zh') },
                          { text: 'Cancel', style: 'cancel' },
                        ]) : Alert.alert(label, description)}
                        activeOpacity={0.7}
                      >
                        <Ionicons name={icon} size={25} color={COLORS.text} />
                        <Text style={{ color: COLORS.text, fontSize: 14, fontWeight: '600', flex: 1 }}>
                          {label}
                        </Text>
                        <Ionicons name="chevron-forward" size={21} color={COLORS.muted} />
                      </TouchableOpacity>
                    ))}
                  </View>
                ))}
                <Text style={styles.sectionHeading}>Notifications</Text>
                {toggle('Push notifications preference', 'push_notifications')}
                {toggle('Email notifications preference', 'email_notifications')}
              </>
            )}

            {route === 'Privacy' && (
              <>
                <Text style={styles.sectionHeading}>Account privacy</Text>
                {toggle('Private account', 'private_account')}
                {toggle('Show activity status', 'show_activity_status')}
                {choice('Who can message you?', 'allow_messages_from', ['everyone', 'followers', 'none'])}
                {choice('Who can tag you?', 'allow_tags_from', ['everyone', 'followers', 'none'])}
                <Text style={styles.disclaimer}>
                  Private-account content visibility and message preferences are enforced by the current database policies. Activity-status and tag preferences still need integration in their respective app features.
                </Text>
              </>
            )}

            {route === 'LinkAISettings' && (
              <>
                <Text style={styles.sectionHeading}>Link AI preferences</Text>
                {toggle('Enable Link AI', 'link_ai_enabled')}
                {toggle('Save conversation history', 'link_ai_save_history')}
                {toggle('Personalized responses', 'link_ai_personalization')}
                <Text style={styles.disclaimer}>
                  These preferences are read by the Link AI backend. Disabling history prevents new message content from being stored by that backend.
                </Text>
              </>
            )}

            {route === 'AccountsCenter' && (
              <>
                <Text style={styles.sectionHeading}>Profile information</Text>
                {profileInput('Display name', 'display_name')}
                {profileInput('Username', 'username')}
                {profileInput('Bio', 'bio', true)}

                <TouchableOpacity
                  style={[styles.primaryButton, saving && styles.disabledButton]}
                  onPress={saveProfile}
                  disabled={saving}
                >
                  {saving ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryButtonText}>Save profile information</Text>
                  )}
                </TouchableOpacity>
              </>
            )}

            {route === 'CloseFriends' && (
              <>
                <Text style={styles.sectionHeading}>Find close friends</Text>
                <Text style={styles.mutedText}>
                  Search public WorldLink profiles and add people to your close friends list.
                </Text>

                <TextInput
                  value={search}
                  onChangeText={setSearch}
                  placeholder="Search username or display name"
                  placeholderTextColor={COLORS.muted}
                  style={[styles.textInput, { marginTop: 13 }]}
                />

                <TouchableOpacity
                  style={styles.primaryButton}
                  onPress={searchProfiles}
                  disabled={busy}
                >
                  <Text style={styles.primaryButtonText}>Search profiles</Text>
                </TouchableOpacity>

                {results.length > 0 && (
                  <>
                    <Text style={styles.sectionHeading}>Search results</Text>
                    {results.map(item => (
                      <TouchableOpacity
                        key={item.id}
                        onPress={() => addFriend(item.id)}
                        style={styles.menuItem}
                      >
                        <View style={styles.menuItemText}>
                          <Text style={styles.menuItemTitle}>
                            {item.display_name || item.username}
                          </Text>
                          <Text style={styles.menuItemSubtitle}>@{item.username}</Text>
                        </View>
                        <Ionicons name="person-add-outline" color={COLORS.green} size={22} />
                      </TouchableOpacity>
                    ))}
                  </>
                )}

                <Text style={styles.sectionHeading}>
                  Your close friends ({friends.length})
                </Text>

                {friends.map(item => (
                  <TouchableOpacity
                    key={item.id}
                    onPress={() => removeFriend(item.id)}
                    style={styles.menuItem}
                  >
                    <View style={styles.menuItemText}>
                      <Text style={styles.menuItemTitle}>
                        {item.display_name || item.username}
                      </Text>
                      <Text style={styles.menuItemSubtitle}>@{item.username}</Text>
                    </View>
                    <Ionicons name="person-remove-outline" color={COLORS.red} size={22} />
                  </TouchableOpacity>
                ))}

                {friends.length === 0 && (
                  <Text style={styles.disclaimer}>You have not added any close friends yet.</Text>
                )}
                <Text style={styles.disclaimer}>
                  A story must be published with the close-friends audience setting for this list to control who can see it.
                </Text>
              </>
            )}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function QuickStat({ label, value }) {
  return (
    <View style={styles.quickStat}>
      <Text style={styles.quickStatValue}>{value}</Text>
      <Text style={styles.quickStatLabel}>{label}</Text>
    </View>
  );
}

function StatBox({ label, value, icon }) {
  return (
    <View style={styles.statBox}>
      <Ionicons name={icon} size={20} color={COLORS.blue} />
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: COLORS.background },
  loadingContainer: {
    flex: 1,
    backgroundColor: COLORS.background,
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: { color: COLORS.muted, marginTop: 14, fontSize: 14 },
  header: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  headerBack: { width: 40, height: 40, justifyContent: 'center', alignItems: 'center' },
  headerTitle: { color: COLORS.text, fontSize: 20, fontWeight: '800' },
  profileCard: {
    marginHorizontal: 16,
    marginTop: 18,
    padding: 15,
    backgroundColor: COLORS.card,
    borderRadius: 20,
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1.5,
    borderColor: COLORS.blue,
    shadowColor: COLORS.purple,
    shadowOpacity: 0.24,
    shadowRadius: 12,
    elevation: 7,
  },
  avatar: { width: 58, height: 58, borderRadius: 29, backgroundColor: COLORS.cardLight },
  avatarPlaceholder: {
    width: 58,
    height: 58,
    borderRadius: 29,
    backgroundColor: COLORS.blue,
    justifyContent: 'center',
    alignItems: 'center',
  },
  profileInfo: { flex: 1, marginLeft: 13 },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  profileName: { color: COLORS.text, fontSize: 16, fontWeight: '800' },
  profileEmail: { color: COLORS.muted, fontSize: 12, marginTop: 4 },
  viewProfile: { color: COLORS.blue, fontSize: 12, fontWeight: '700', marginTop: 5 },
  quickStats: {
    flexDirection: 'row',
    marginHorizontal: 16,
    marginTop: 12,
    marginBottom: 5,
    paddingVertical: 14,
    backgroundColor: COLORS.card,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  quickStat: { flex: 1, alignItems: 'center' },
  quickStatValue: { color: COLORS.text, fontSize: 17, fontWeight: '800' },
  quickStatLabel: { color: COLORS.muted, fontSize: 11, marginTop: 4 },
  section: { marginTop: 23, marginHorizontal: 16 },
  sectionTitle: {
    color: COLORS.muted,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 10,
    marginLeft: 3,
  },
  sectionCard: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    borderWidth: 1.5,
    borderColor: COLORS.purple,
    overflow: 'hidden',
    shadowColor: COLORS.blue,
    shadowOpacity: 0.18,
    shadowRadius: 10,
    elevation: 5,
  },
  menuItem: {
    minHeight: 69,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },
  menuIcon: {
    width: 39,
    height: 39,
    borderRadius: 12,
    backgroundColor: '#15132B',
    borderWidth: 1,
    borderColor: '#3C2D73',
    justifyContent: 'center',
    alignItems: 'center',
  },
  menuItemText: { flex: 1, marginLeft: 12 },
  menuItemTitle: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  menuItemSubtitle: { color: COLORS.muted, fontSize: 11, marginTop: 4 },
  smallCount: {
    backgroundColor: COLORS.blue,
    borderRadius: 10,
    minWidth: 22,
    paddingHorizontal: 6,
    paddingVertical: 3,
    alignItems: 'center',
    marginRight: 8,
  },
  smallCountText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  logoutButton: {
    marginHorizontal: 16,
    marginTop: 28,
    height: 53,
    borderRadius: 26,
    borderWidth: 1.5,
    borderColor: COLORS.purple,
    backgroundColor: '#100A20',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },
  logoutText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  featureModal: {
    marginHorizontal: 24,
    padding: 22,
    borderRadius: 24,
    backgroundColor: '#0A0A16',
    borderWidth: 1.5,
    borderColor: COLORS.purple,
    alignItems: 'center',
  },
  featureIcon: {
    width: 62,
    height: 62,
    borderRadius: 20,
    backgroundColor: '#171338',
    borderWidth: 1,
    borderColor: COLORS.blue,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  featureDescription: {
    color: COLORS.muted,
    fontSize: 14,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 12,
  },
  featureAction: {
    width: '100%',
    minHeight: 48,
    marginTop: 22,
    paddingHorizontal: 16,
    borderRadius: 24,
    backgroundColor: '#34205D',
    borderWidth: 1,
    borderColor: COLORS.blue,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },
  featureActionText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  featureClose: { padding: 13, marginTop: 4 },
  featureCloseText: { color: COLORS.muted, fontSize: 13, fontWeight: '700' },
  versionText: { color: '#64718D', fontSize: 11, textAlign: 'center', marginTop: 18 },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.78)',
    justifyContent: 'flex-end',
  },
  modalContainer: {
    height: '91%',
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 23,
    borderTopRightRadius: 23,
    paddingHorizontal: 17,
    paddingTop: 18,
    paddingBottom: 25,
  },
  modalHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 17,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    marginBottom: 17,
  },
  modalTitle: { color: COLORS.text, fontSize: 19, fontWeight: '800' },
  modalSubtitle: { color: COLORS.muted, fontSize: 12, marginTop: 4 },
  closeButton: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: COLORS.card,
    justifyContent: 'center',
    alignItems: 'center',
  },
  sectionHeading: {
    color: COLORS.text,
    fontSize: 15,
    fontWeight: '800',
    marginTop: 20,
    marginBottom: 12,
  },
  typeOption: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 12,
    padding: 14,
    marginBottom: 9,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  typeOptionSelected: { borderColor: COLORS.blue, backgroundColor: '#14264A' },
  typeOptionLeft: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  typeOptionText: { color: COLORS.text, fontSize: 14, fontWeight: '700' },
  priceLabel: { fontSize: 11, fontWeight: '900' },
  freeLabel: { color: COLORS.green },
  paidLabel: { color: COLORS.gold },
  freeInfo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    padding: 13,
    borderRadius: 12,
    backgroundColor: '#102D29',
    marginTop: 5,
    marginBottom: 12,
  },
  freeInfoText: { color: '#B9F1D9', flex: 1, fontSize: 12, lineHeight: 18 },
  paidInfo: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    padding: 14,
    borderRadius: 12,
    backgroundColor: '#302819',
    marginTop: 5,
    marginBottom: 14,
  },
  paidInfoText: { color: '#F6DDAA', flex: 1, fontSize: 12, lineHeight: 18 },
  inputLabel: { color: COLORS.text, fontSize: 12, fontWeight: '700', marginTop: 13, marginBottom: 7 },
  textInput: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 11,
    paddingHorizontal: 13,
    paddingVertical: 12,
    color: COLORS.text,
    fontSize: 13,
  },
  multilineInput: { height: 110, textAlignVertical: 'top' },
  primaryButton: {
    height: 50,
    borderRadius: 12,
    backgroundColor: COLORS.blue,
    justifyContent: 'center',
    alignItems: 'center',
    marginTop: 20,
  },
  primaryButtonText: { color: '#FFFFFF', fontSize: 13, fontWeight: '800' },
  disabledButton: { opacity: 0.6 },
  disclaimer: { color: COLORS.muted, fontSize: 11, lineHeight: 17, marginTop: 20, marginBottom: 20 },
  successCard: {
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: 15,
    borderWidth: 1,
    borderColor: COLORS.border,
    padding: 22,
  },
  successTitle: { color: COLORS.text, fontSize: 18, fontWeight: '800', marginTop: 10 },
  badgeTypeText: { color: COLORS.blue, fontWeight: '800', fontSize: 12, marginTop: 10, textTransform: 'capitalize' },
  statusCard: {
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: 15,
    padding: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  rejectedCard: {
    alignItems: 'center',
    backgroundColor: '#2A1922',
    borderRadius: 15,
    padding: 20,
    borderWidth: 1,
    borderColor: '#67303A',
  },
  statusTitle: { color: COLORS.text, fontSize: 16, fontWeight: '800', marginTop: 9, marginBottom: 7 },
  statusDate: { color: COLORS.muted, fontSize: 11, marginTop: 10 },
  mutedText: { color: COLORS.muted, fontSize: 12, lineHeight: 18, textAlign: 'center' },
  achievementSummary: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    padding: 16,
    borderRadius: 15,
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  trophyCircle: {
    width: 55,
    height: 55,
    borderRadius: 28,
    backgroundColor: '#3B301B',
    justifyContent: 'center',
    alignItems: 'center',
  },
  summaryTitle: { color: COLORS.text, fontSize: 15, fontWeight: '800' },
  summarySubtitle: { color: COLORS.muted, fontSize: 12, marginTop: 5 },
  officialBadgeCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 14,
    backgroundColor: COLORS.card,
    borderRadius: 13,
    marginTop: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  officialBadgeTitle: { color: COLORS.text, fontSize: 13, fontWeight: '800' },
  earnedLabel: { color: COLORS.green, fontSize: 10, fontWeight: '900' },
  verificationPrompt: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    padding: 14,
    backgroundColor: COLORS.card,
    borderRadius: 13,
    marginTop: 13,
    borderWidth: 1,
    borderColor: COLORS.border,
  },
  statsGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 9 },
  statBox: {
    width: '31.5%',
    minHeight: 91,
    backgroundColor: COLORS.card,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: COLORS.border,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 9,
  },
  statValue: { color: COLORS.text, fontSize: 17, fontWeight: '900', marginTop: 5 },
  statLabel: { color: COLORS.muted, fontSize: 10, marginTop: 3, textAlign: 'center' },
  trophyItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    borderRadius: 13,
    padding: 12,
    marginBottom: 9,
    gap: 11,
  },
  trophyItemUnlocked: { borderColor: '#65532D' },
  trophyIcon: {
    width: 43,
    height: 43,
    borderRadius: 12,
    backgroundColor: COLORS.cardLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  trophyIconUnlocked: { backgroundColor: '#3B301B' },
  trophyText: { flex: 1 },
  trophyTitle: { color: COLORS.text, fontSize: 13, fontWeight: '800', marginBottom: 4 },
  progressText: { color: COLORS.blue, fontSize: 10, fontWeight: '800', marginTop: 7, marginBottom: 5 },
  progressTrack: { height: 5, borderRadius: 5, backgroundColor: '#263454', overflow: 'hidden' },
  progressFill: { height: 5, borderRadius: 5, backgroundColor: COLORS.blue },
  errorText: { color: COLORS.red, fontSize: 11, marginTop: 10 },

  // New settings styles
  settingRow: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    gap: 12,
  },
  settingLabel: { color: COLORS.text, fontSize: 13, flex: 1 },
  choiceRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  choiceButton: {
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 9,
    borderWidth: 1,
    borderColor: COLORS.border,
    backgroundColor: COLORS.card,
  },
  choiceButtonSelected: { borderColor: COLORS.blue, backgroundColor: '#14264A' },
  choiceText: { color: COLORS.text, fontSize: 12, textTransform: 'capitalize' },
});
