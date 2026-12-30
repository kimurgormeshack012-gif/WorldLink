
import React, { useCallback, useEffect, useState } from 'react';
import {
  View,
  Text as NativeText,
  ScrollView,
  TouchableOpacity,
  Image,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  Alert,
} from 'react-native';
import { LocalizedText as Text } from './translations';

import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from './supabase';

export default function NotificationScreen({ navigation }) {
  const [user, setUser] = useState(null);
  const [tab, setTab] = useState('activity');
  const [notifications, setNotifications] = useState([]);
  const [requests, setRequests] = useState([]);
  const [suggestions, setSuggestions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyIds, setBusyIds] = useState([]);
  const [activityFilter, setActivityFilter] = useState('all');
  const [followingActorIds, setFollowingActorIds] = useState([]);
  const [acceptedRequests, setAcceptedRequests] = useState([]);

  const loadData = useCallback(async () => {
    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;

      const currentUser = authData.user;

      if (!currentUser) {
        setLoading(false);
        return;
      }

      setUser(currentUser);

      const [
        notificationResult,
        requestResult,
        relationshipResult,
        profileResult,
      ] = await Promise.all([
        supabase
          .from('notifications')
          .select('*')
          .eq('recipient_id', currentUser.id)
          .order('created_at', { ascending: false })
          .limit(50),

        supabase
          .from('follows')
          .select('*')
          .eq('following_id', currentUser.id)
          .eq('status', 'pending')
          .order('created_at', { ascending: false }),

        supabase
          .from('follows')
          .select('follower_id, following_id')
          .or(
            `follower_id.eq.${currentUser.id},following_id.eq.${currentUser.id}`
          ),

        supabase
          .from('profiles')
          .select('id, username, display_name, avatar_url')
          .neq('id', currentUser.id)
          .limit(100),
      ]);

      if (notificationResult.error) throw notificationResult.error;
      if (requestResult.error) throw requestResult.error;
      if (relationshipResult.error) throw relationshipResult.error;
      if (profileResult.error) throw profileResult.error;

      const notificationRows = notificationResult.data || [];
      const requestRows = requestResult.data || [];
      const relationships = relationshipResult.data || [];
      setFollowingActorIds(relationships
        .filter(item => item.follower_id === currentUser.id && item.status === 'accepted')
        .map(item => item.following_id));
      const profiles = profileResult.data || [];

      const relatedIds = new Set();

      relationships.forEach((item) => {
        relatedIds.add(item.follower_id);
        relatedIds.add(item.following_id);
      });

      const profileMap = {};
      profiles.forEach((profile) => {
        profileMap[profile.id] = profile;
      });

      const actorIds = [
        ...new Set(
          notificationRows
            .map((item) => item.actor_id)
            .filter(Boolean)
        ),
      ];

      let actorProfiles = [];

      if (actorIds.length > 0) {
        const { data, error } = await supabase
          .from('profiles')
          .select('id, username, display_name, avatar_url')
          .in('id', actorIds);

        if (error) throw error;
        actorProfiles = data || [];
      }

      const actorMap = {};
      actorProfiles.forEach((profile) => {
        actorMap[profile.id] = profile;
      });

      setNotifications(
        notificationRows.map((item) => ({
          ...item,
          actor: actorMap[item.actor_id] || null,
        }))
      );

      setRequests(
        requestRows.map((item) => ({
          ...item,
          profile: profileMap[item.follower_id] || null,
        }))
      );

      setSuggestions(
        profiles
          .filter((profile) => !relatedIds.has(profile.id))
          .slice(0, 20)
      );
    } catch (error) {
      Alert.alert('Notifications error', error.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();

    let channel;

    async function subscribe() {
      const { data } = await supabase.auth.getUser();
      const currentUser = data?.user;

      if (!currentUser) return;

      channel = supabase
        .channel('worldlink-notifications')
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'notifications',
            filter: `recipient_id=eq.${currentUser.id}`,
          },
          () => loadData()
        )
        .on(
          'postgres_changes',
          {
            event: '*',
            schema: 'public',
            table: 'follows',
            filter: `following_id=eq.${currentUser.id}`,
          },
          () => loadData()
        )
        .subscribe();
    }

    subscribe();

    return () => {
      if (channel) supabase.removeChannel(channel);
    };
  }, [loadData]);

  const startBusy = (id) => {
    setBusyIds((previous) => [...previous, id]);
  };

  const stopBusy = (id) => {
    setBusyIds((previous) => previous.filter((item) => item !== id));
  };

  const createNotification = async (
    recipientId,
    type,
    message
  ) => {
    if (!recipientId || !user) return;

    const { error } = await supabase
      .from('notifications')
      .insert({
        recipient_id: recipientId,
        actor_id: user.id,
        type,
        message,
      });

    if (error) throw error;
  };

  async function followPerson(profile) {
    if (!user) return;

    startBusy(profile.id);

    try {
      const { error } = await supabase
        .from('follows')
        .insert({
          follower_id: user.id,
          following_id: profile.id,
          status: 'pending',
        });

      if (error) throw error;

      await createNotification(
        profile.id,
        'follow_request',
        'sent you a follow request.'
      );

      setSuggestions((previous) =>
        previous.filter((item) => item.id !== profile.id)
      );

      Alert.alert('Request sent', 'Your follow request was sent.');
    } catch (error) {
      Alert.alert('Follow failed', error.message);
    } finally {
      stopBusy(profile.id);
    }
  }

  async function acceptRequest(request) {
    startBusy(request.id);

    try {
      const { error } = await supabase
        .from('follows')
        .update({ status: 'accepted' })
        .eq('id', request.id)
        .eq('following_id', user.id)
        .eq('status', 'pending');

      if (error) throw error;

      await createNotification(
        request.follower_id,
        'follow_accepted',
        'accepted your follow request.'
      );

      setRequests((previous) =>
        previous.filter((item) => item.id !== request.id)
      );
      setAcceptedRequests(previous => [...previous.filter(item => item.id !== request.id), request]);

      Alert.alert('Success', 'Follow request accepted.');
    } catch (error) {
      Alert.alert('Could not accept request', error.message);
    } finally {
      stopBusy(request.id);
    }
  }

  async function followBack(request) {
    if (!user || !request?.follower_id) return;
    startBusy(request.id);
    try {
      const { error } = await supabase.from('follows').upsert({
        follower_id: user.id,
        following_id: request.follower_id,
        status: 'accepted',
      }, { onConflict: 'follower_id,following_id' });
      if (error) throw error;
      await createNotification(request.follower_id, 'follow_back', 'followed you back.');
      setAcceptedRequests(previous => previous.filter(item => item.id !== request.id));
      Alert.alert('Following back', 'You are now following this member.');
      await loadData();
    } catch (error) {
      Alert.alert('Could not follow back', error.message || 'Please try again.');
    } finally { stopBusy(request.id); }
  }

  async function declineRequest(request) {
    startBusy(request.id);

    try {
      const { error } = await supabase
        .from('follows')
        .delete()
        .eq('id', request.id)
        .eq('following_id', user.id)
        .eq('status', 'pending');

      if (error) throw error;

      setRequests((previous) =>
        previous.filter((item) => item.id !== request.id)
      );
    } catch (error) {
      Alert.alert('Could not decline request', error.message);
    } finally {
      stopBusy(request.id);
    }
  }

  async function markRead(notification) {
    if (notification.is_read) return;

    const { error } = await supabase
      .from('notifications')
      .update({ is_read: true })
      .eq('id', notification.id)
      .eq('recipient_id', user.id);

    if (error) {
      Alert.alert('Error', error.message);
      return;
    }

    setNotifications((previous) =>
      previous.map((item) =>
        item.id === notification.id
          ? { ...item, is_read: true }
          : item
      )
    );
  }

  function timeAgo(date) {
    if (!date) return '';

    const seconds = Math.floor(
      (Date.now() - new Date(date).getTime()) / 1000
    );

    if (seconds < 60) return 'Just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
    if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;

    return new Date(date).toLocaleDateString();
  }

  function avatar(profile) {
    if (profile?.avatar_url) {
      return (
        <Image
          source={{ uri: profile.avatar_url }}
          style={styles.avatar}
        />
      );
    }

    return (
      <LinearGradient
        colors={['#FF6688', '#8656FF', '#20C6C7']}
        style={styles.avatarPlaceholder}
      >
        <Ionicons name="person" size={22} color="#fff" />
      </LinearGradient>
    );
  }

  const unreadCount = notifications.filter(
    (item) => !item.is_read
  ).length;

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#A17BFF" />
        <Text style={styles.loadingText}>
          Loading WorldLink activity...
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, flex: 1 }}>
          <TouchableOpacity
            onPress={() => navigation?.goBack?.()}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            hitSlop={10}
            style={{ width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center', backgroundColor: '#17152A' }}
          >
            <Ionicons name="arrow-back" size={23} color="#FFFFFF" />
          </TouchableOpacity>
          <Text style={styles.title}>Notifications</Text>
        </View>
        <TouchableOpacity style={styles.requestShortcut} onPress={() => setTab('requests')}>
          <Ionicons name="person-add-outline" size={18} color="#fff" />
          <Text style={styles.requestShortcutText}>Follow requests</Text>
          {requests.length > 0 && <View style={styles.requestShortcutBadge}><Text style={styles.requestBadgeText}>{requests.length}</Text></View>}
        </TouchableOpacity>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.filterScroller} contentContainerStyle={styles.filterRow}>
        {[
          { key: 'all', label: 'All' },
          { key: 'following', label: 'People you follow' },
          { key: 'comments', label: 'Comments' },
          { key: 'follows', label: 'Follows' },
          { key: 'tags', label: 'Tags and mentions' },
        ].map(item => (
          <TouchableOpacity key={item.key} onPress={() => { setTab('activity'); setActivityFilter(item.key); }}
            style={[styles.filterChip, tab === 'activity' && activityFilter === item.key && styles.filterChipActive]}>
            <Text style={[styles.filterChipText, tab === 'activity' && activityFilter === item.key && styles.filterChipTextActive]}>{item.label}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadData();
            }}
            tintColor="#A17BFF"
          />
        }
      >
        {tab === 'activity' && (
          <View style={styles.content}>
            <Text style={styles.sectionTitle}>Today</Text>
            {(() => {
              const visibleNotifications = notifications.filter(item => {
                const kind = String(item.type || '').toLowerCase();
                if (activityFilter === 'following') return followingActorIds.includes(item.actor_id);
                if (activityFilter === 'comments') return kind.includes('comment') || kind.includes('reply');
                if (activityFilter === 'follows') return kind.includes('follow');
                if (activityFilter === 'tags') return kind.includes('tag') || kind.includes('mention');
                return true;
              });
              if (!visibleNotifications.length) return (
                <View style={styles.empty}>
                  <Ionicons name="notifications-off-outline" size={46} color="#8E98B5" />
                  <Text style={styles.emptyTitle}>{activityFilter === 'all' ? "You're all caught up" : 'No activity here yet'}</Text>
                  <Text style={styles.emptyText}>New WorldLink activity will appear here.</Text>
                </View>
              );
              return visibleNotifications.map(item => (
                <TouchableOpacity key={item.id} style={[styles.notificationRow, !item.is_read && styles.unreadRow]} activeOpacity={0.8} onPress={() => markRead(item)}>
                  {avatar(item.actor)}
                  <View style={styles.notificationTextArea}>
                    <Text style={styles.notificationText}>
                      <Text style={styles.actorName}>{item.actor?.display_name || item.actor?.username || 'A WorldLink member'}</Text>
                      {' '}{item.message}
                    </Text>
                    <Text style={styles.time}>{timeAgo(item.created_at)}</Text>
                  </View>
                  {!item.is_read && <View style={styles.unreadDot} />}
                </TouchableOpacity>
              ));
            })()}
          </View>
        )}

        {tab === 'requests' && (
          <View style={styles.content}>
            <Text style={styles.sectionTitle}>
              Follow requests ({requests.length})
            </Text>

            {acceptedRequests.map(request => (
              <View key={'accepted-' + request.id} style={styles.requestRow}>
                {avatar(request.profile)}
                <View style={styles.personInfo}>
                  <Text style={styles.personName}>{request.profile?.display_name || request.profile?.username || 'WorldLink member'}</Text>
                  <Text style={styles.personUsername}>Accepted your follow request</Text>
                </View>
                <TouchableOpacity style={styles.followButton} disabled={busyIds.includes(request.id)} onPress={() => followBack(request)}>
                  {busyIds.includes(request.id) ? <ActivityIndicator color="#fff" size="small" /> : <Text style={styles.followText}>Follow back</Text>}
                </TouchableOpacity>
              </View>
            ))}
            {requests.length === 0 ? (
              <View style={styles.empty}>
                <Ionicons
                  name="people-outline"
                  size={48}
                  color="#8E79CA"
                />
                <Text style={styles.emptyTitle}>
                  No pending requests
                </Text>
                <Text style={styles.emptyText}>
                  New follow requests will appear here.
                </Text>
              </View>
            ) : (
              requests.map((request) => (
                <View key={request.id} style={styles.requestRow}>
                  {avatar(request.profile)}

                  <View style={styles.personInfo}>
                    <Text style={styles.personName}>
                      {request.profile?.display_name ||
                        request.profile?.username ||
                        'WorldLink member'}
                    </Text>
                    <Text style={styles.personUsername}>
                      @{request.profile?.username || 'member'}
                    </Text>
                    <Text style={styles.time}>
                      {timeAgo(request.created_at)}
                    </Text>
                  </View>

                  <View style={styles.requestActions}>
                    <TouchableOpacity
                      style={styles.acceptButton}
                      disabled={busyIds.includes(request.id)}
                      onPress={() => acceptRequest(request)}
                    >
                      {busyIds.includes(request.id) ? (
                        <ActivityIndicator color="#fff" size="small" />
                      ) : (
                        <Text style={styles.acceptText}>Confirm</Text>
                      )}
                    </TouchableOpacity>

                    <TouchableOpacity
                      style={styles.declineButton}
                      disabled={busyIds.includes(request.id)}
                      onPress={() => declineRequest(request)}
                    >
                      <Text style={styles.declineText}>Delete</Text>
                    </TouchableOpacity>
                  </View>
                </View>
              ))
            )}
          </View>
        )}

        {tab === 'suggestions' && (
          <View style={styles.content}>
            <Text style={styles.sectionTitle}>
              People you may know
            </Text>
            <Text style={styles.sectionDescription}>
              Discover and connect with more people.
            </Text>

            {suggestions.length === 0 ? (
              <View style={styles.empty}>
                <Ionicons
                  name="people-circle-outline"
                  size={48}
                  color="#8E79CA"
                />
                <Text style={styles.emptyTitle}>
                  No suggestions right now
                </Text>
                <Text style={styles.emptyText}>
                  Check again later for more people.
                </Text>
              </View>
            ) : (
              suggestions.map((profile) => (
                <View key={profile.id} style={styles.suggestionCard}>
                  {avatar(profile)}

                  <View style={styles.personInfo}>
                    <Text style={styles.personName}>
                      {profile.display_name || profile.username || 'Member'}
                    </Text>
                    <Text style={styles.personUsername}>
                      @{profile.username || 'member'}
                    </Text>
                  </View>

                  <TouchableOpacity
                    style={styles.followButton}
                    disabled={busyIds.includes(profile.id)}
                    onPress={() => followPerson(profile)}
                  >
                    {busyIds.includes(profile.id) ? (
                      <ActivityIndicator color="#fff" size="small" />
                    ) : (
                      <Text style={styles.followText}>Follow</Text>
                    )}
                  </TouchableOpacity>
                </View>
              ))
            )}
          </View>
        )}

        <View style={styles.footer}>
          <Text style={styles.footerBrand}>WORLDLINK</Text>
          <Text style={styles.footerText}>
            Your world. Your connections.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0C0919',
  },
  center: {
    flex: 1,
    backgroundColor: '#0C0919',
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    color: '#aaa',
    marginTop: 12,
  },
  header: {
    minHeight: 66,
    paddingTop: 18,
    paddingHorizontal: 20,
    paddingBottom: 12,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  requestShortcut: { flexDirection: 'row', alignItems: 'center', gap: 7, backgroundColor: '#252B3C', borderRadius: 18, paddingHorizontal: 12, paddingVertical: 9 },
  requestShortcutText: { color: '#fff', fontSize: 12, fontWeight: '700' },
  requestShortcutBadge: { backgroundColor: '#536BFF', minWidth: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4 },
  filterScroller: { flexGrow: 0, marginBottom: 8 },
  filterRow: { paddingHorizontal: 20, gap: 9, alignItems: 'center' },
  filterChip: { paddingHorizontal: 15, height: 39, borderRadius: 12, backgroundColor: '#242936', alignItems: 'center', justifyContent: 'center' },
  filterChipActive: { backgroundColor: '#fff' },
  filterChipText: { color: '#E2E5EC', fontSize: 12, fontWeight: '700' },
  filterChipTextActive: { color: '#151820' },

  brand: {
    color: '#A98AFF',
    fontWeight: '900',
    fontSize: 12,
    letterSpacing: 3,
  },
  title: { color: '#fff', fontWeight: '800', fontSize: 25 },
  subtitle: {
    color: '#A9A1BE',
    fontSize: 12,
    marginTop: 5,
  },
  bell: {
    width: 49,
    height: 49,
    borderRadius: 17,
    backgroundColor: '#292044',
    alignItems: 'center',
    justifyContent: 'center',
  },
  badge: {
    position: 'absolute',
    top: -5,
    right: -5,
    backgroundColor: '#FF557D',
    minWidth: 19,
    height: 19,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  badgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: 'bold',
  },
  tabs: {
    flexDirection: 'row',
    marginHorizontal: 15,
    backgroundColor: '#1A1530',
    borderRadius: 13,
    padding: 4,
    marginBottom: 12,
  },
  tab: {
    flex: 1,
    minHeight: 42,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 10,
    flexDirection: 'row',
    gap: 5,
  },
  activeTab: {
    backgroundColor: '#7652D9',
  },
  tabText: {
    color: '#AFA6C7',
    fontSize: 11,
    fontWeight: '600',
  },
  activeTabText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  requestBadge: {
    backgroundColor: '#FF6688',
    borderRadius: 9,
    minWidth: 17,
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  requestBadgeText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: 'bold',
  },
  content: {
    paddingHorizontal: 17,
    paddingTop: 16,
  },
  sectionTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '900',
    marginBottom: 7,
  },
  sectionDescription: {
    color: '#A9A1BE',
    fontSize: 12,
    marginBottom: 15,
  },
  notificationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 15,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#29223C',
    gap: 12,
  },
  unreadRow: {
    backgroundColor: '#211A37',
    borderRadius: 12,
  },
  avatar: {
    width: 47,
    height: 47,
    borderRadius: 24,
    backgroundColor: '#292044',
  },
  avatarPlaceholder: {
    width: 47,
    height: 47,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationTextArea: {
    flex: 1,
  },
  notificationText: {
    color: '#DAD5E8',
    fontSize: 13,
    lineHeight: 20,
  },
  actorName: {
    color: '#fff',
    fontWeight: 'bold',
  },
  time: {
    color: '#938BA9',
    fontSize: 11,
    marginTop: 5,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 5,
    backgroundColor: '#A17BFF',
  },
  requestRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 15,
    borderBottomWidth: 1,
    borderBottomColor: '#29223C',
    gap: 10,
  },
  personInfo: {
    flex: 1,
  },
  personName: {
    color: '#fff',
    fontSize: 13,
    fontWeight: 'bold',
  },
  personUsername: {
    color: '#A49ABF',
    fontSize: 11,
    marginTop: 4,
  },
  requestActions: {
    gap: 7,
  },
  acceptButton: {
    backgroundColor: '#7652D9',
    paddingVertical: 9,
    paddingHorizontal: 12,
    borderRadius: 8,
    minWidth: 77,
    alignItems: 'center',
  },
  acceptText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 11,
  },
  declineButton: {
    backgroundColor: '#29233B',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
    alignItems: 'center',
  },
  declineText: {
    color: '#D5CDE6',
    fontSize: 11,
  },
  suggestionCard: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    borderBottomWidth: 1,
    borderBottomColor: '#29223C',
    gap: 11,
  },
  followButton: {
    backgroundColor: '#7652D9',
    paddingHorizontal: 17,
    paddingVertical: 10,
    borderRadius: 9,
    minWidth: 76,
    alignItems: 'center',
  },
  followText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 12,
  },
  empty: {
    alignItems: 'center',
    paddingVertical: 55,
    paddingHorizontal: 20,
  },
  emptyTitle: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    marginTop: 15,
  },
  emptyText: {
    color: '#9D95B2',
    textAlign: 'center',
    fontSize: 12,
    marginTop: 7,
    lineHeight: 19,
  },
  footer: {
    alignItems: 'center',
    paddingVertical: 35,
  },
  footerBrand: {
    color: '#A98AFF',
    fontSize: 14,
    fontWeight: '900',
    letterSpacing: 3,
  },
  footerText: {
    color: '#777087',
    fontSize: 11,
    marginTop: 6,
  },
});
