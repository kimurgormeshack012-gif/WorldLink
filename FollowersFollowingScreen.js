
import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text as NativeText,
  TextInput as NativeTextInput,
  TouchableOpacity,
  FlatList,
  Image,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  ActivityIndicator,
  Alert,
} from 'react-native';
import { LocalizedText as Text, LocalizedTextInput as TextInput } from './translations';

import { Ionicons } from '@expo/vector-icons';
import { supabase } from './supabase';

export default function FollowersFollowingScreen({
  navigation,
  route,
  userId: userIdProp,
}) {
  const targetUserId =
    userIdProp ||
    route?.params?.userId ||
    null;

  const initialTab = route?.params?.initialTab || 'Followers';

  const [activeTab, setActiveTab] = useState(initialTab);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [profiles, setProfiles] = useState([]);
  const [myFollowing, setMyFollowing] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [actionId, setActionId] = useState(null);

  const profileId = targetUserId || currentUserId;
  const isOwnProfile = !targetUserId || targetUserId === currentUserId;

  const loadData = useCallback(async () => {
    try {
      if (!refreshing) setLoading(true);

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        setProfiles([]);
        return;
      }

      setCurrentUserId(user.id);

      const { data: relationships, error: relationError } =
        await supabase
          .from('follows')
          .select('follower_id, following_id, status')
          .eq('status', 'accepted')
          .or(`follower_id.eq.${profileId},following_id.eq.${profileId}`);

      if (relationError) throw relationError;

      const relevantRows = relationships || [];

      const selectedIds =
        activeTab === 'Followers'
          ? relevantRows
              .filter(item => item.following_id === profileId)
              .map(item => item.follower_id)
          : relevantRows
              .filter(item => item.follower_id === profileId)
              .map(item => item.following_id);

      const uniqueIds = [...new Set(selectedIds)];

      if (uniqueIds.length === 0) {
        setProfiles([]);
      } else {
        const { data: userProfiles, error: profileError } =
          await supabase
            .from('profiles')
            .select('id, username, display_name, avatar_url')
            .in('id', uniqueIds);

        if (profileError) throw profileError;

        const orderedProfiles = uniqueIds
          .map(id => userProfiles?.find(item => item.id === id))
          .filter(Boolean);

        setProfiles(orderedProfiles);
      }

      const { data: followingRows, error: followingError } =
        await supabase
          .from('follows')
          .select('following_id')
          .eq('follower_id', user.id)
          .eq('status', 'accepted');

      if (followingError) throw followingError;

      setMyFollowing(
        (followingRows || []).map(item => item.following_id)
      );
    } catch (error) {
      console.error('Followers screen error:', error);
      Alert.alert(
        'Unable to load',
        error.message || 'Could not load followers and following.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [profileId, activeTab]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const toggleFollow = async person => {
    if (!currentUserId || !person?.id) return;

    if (person.id === currentUserId) return;

    const alreadyFollowing = myFollowing.includes(person.id);

    setActionId(person.id);

    try {
      if (alreadyFollowing) {
        const { error } = await supabase
          .from('follows')
          .delete()
          .eq('follower_id', currentUserId)
          .eq('following_id', person.id);

        if (error) throw error;

        setMyFollowing(previous =>
          previous.filter(id => id !== person.id)
        );
      } else {
        const { error } = await supabase
          .from('follows')
          .insert({
            follower_id: currentUserId,
            following_id: person.id,
          });

        if (error) throw error;

        setMyFollowing(previous => [...previous, person.id]);
      }

      if (activeTab === 'Following' && isOwnProfile && alreadyFollowing) {
        setProfiles(previous =>
          previous.filter(item => item.id !== person.id)
        );
      }
    } catch (error) {
      Alert.alert(
        'Follow update failed',
        error.message || 'Please try again.'
      );
    } finally {
      setActionId(null);
    }
  };

  const filteredProfiles = profiles.filter(person => {
    const value = search.trim().toLowerCase();

    if (!value) return true;

    return (
      (person.username || '').toLowerCase().includes(value) ||
      (person.display_name || '').toLowerCase().includes(value)
    );
  });

  const renderPerson = ({ item }) => {
    const following = myFollowing.includes(item.id);
    const isMe = item.id === currentUserId;

    return (
      <View style={styles.personRow}>
        <TouchableOpacity
          style={styles.personInfo}
          activeOpacity={0.8}
          onPress={() => {
            navigation?.navigate?.('Profile', {
              userId: item.id,
            });
          }}
        >
          {item.avatar_url ? (
            <Image
              source={{ uri: item.avatar_url }}
              style={styles.avatar}
            />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Ionicons
                name="person"
                size={25}
                color="#AAB8C9"
              />
            </View>
          )}

          <View style={styles.personDetails}>
            <Text style={styles.username} numberOfLines={1}>
              {item.username || 'user'}
            </Text>

            <Text style={styles.fullName} numberOfLines={1}>
              {item.display_name || 'WorldLink member'}
            </Text>
          </View>
        </TouchableOpacity>

        {!isMe && (
          <TouchableOpacity
            disabled={actionId === item.id}
            style={[
              styles.followButton,
              following && styles.followingButton,
            ]}
            onPress={() => toggleFollow(item)}
          >
            {actionId === item.id ? (
              <ActivityIndicator
                color={following ? '#FFFFFF' : '#FFFFFF'}
                size="small"
              />
            ) : (
              <Text
                style={[
                  styles.followButtonText,
                  following && styles.followingButtonText,
                ]}
              >
                {following ? 'Following' : 'Follow'}
              </Text>
            )}
          </TouchableOpacity>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        backgroundColor="#071426"
        barStyle="light-content"
      />

      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation?.goBack?.()}
          style={styles.backButton}
        >
          <Ionicons
            name="arrow-back"
            size={25}
            color="#FFFFFF"
          />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>
          {isOwnProfile ? 'Connections' : 'Connections'}
        </Text>

        <TouchableOpacity
          onPress={loadData}
          style={styles.refreshButton}
        >
          <Ionicons
            name="refresh-outline"
            size={23}
            color="#FFFFFF"
          />
        </TouchableOpacity>
      </View>

      <View style={styles.tabs}>
        {['Followers', 'Following'].map(tab => (
          <TouchableOpacity
            key={tab}
            style={styles.tab}
            onPress={() => {
              setActiveTab(tab);
              setSearch('');
            }}
          >
            <Text
              style={[
                styles.tabText,
                activeTab === tab && styles.activeTabText,
              ]}
            >
              {tab}
            </Text>

            {activeTab === tab && (
              <View style={styles.activeLine} />
            )}
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.searchContainer}>
        <Ionicons
          name="search"
          size={19}
          color="#8294AA"
        />

        <TextInput
          style={styles.searchInput}
          placeholder={`Search ${activeTab.toLowerCase()}...`}
          placeholderTextColor="#8294AA"
          value={search}
          onChangeText={setSearch}
          autoCapitalize="none"
        />

        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')}>
            <Ionicons
              name="close-circle"
              size={19}
              color="#8294AA"
            />
          </TouchableOpacity>
        )}
      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator
            size="large"
            color="#1877F2"
          />
          <Text style={styles.loadingText}>
            Loading {activeTab.toLowerCase()}...
          </Text>
        </View>
      ) : (
        <FlatList
          data={filteredProfiles}
          keyExtractor={item => item.id}
          renderItem={renderPerson}
          contentContainerStyle={
            filteredProfiles.length === 0
              ? styles.emptyList
              : styles.listContent
          }
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadData();
          }}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <View style={styles.emptyIcon}>
                <Ionicons
                  name={
                    activeTab === 'Followers'
                      ? 'people-outline'
                      : 'person-add-outline'
                  }
                  size={39}
                  color="#AAB8C9"
                />
              </View>

              <Text style={styles.emptyTitle}>
                {search
                  ? 'No members found'
                  : `No ${activeTab.toLowerCase()} yet`}
              </Text>

              <Text style={styles.emptyDescription}>
                {search
                  ? 'Try another username or name.'
                  : 'When members appear here, you will see them in this list.'}
              </Text>
            </View>
          }
        />
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#071426',
  },
  header: {
    height: 58,
    paddingHorizontal: 17,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#172A40',
  },
  backButton: {
    width: 40,
    alignItems: 'flex-start',
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
  },
  refreshButton: {
    width: 40,
    alignItems: 'flex-end',
  },
  tabs: {
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: '#172A40',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    paddingTop: 17,
    paddingBottom: 13,
  },
  tabText: {
    color: '#899BB0',
    fontSize: 15,
    fontWeight: '600',
  },
  activeTabText: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  activeLine: {
    position: 'absolute',
    bottom: 0,
    width: '65%',
    height: 3,
    backgroundColor: '#1877F2',
    borderRadius: 5,
  },
  searchContainer: {
    height: 45,
    marginHorizontal: 16,
    marginTop: 15,
    marginBottom: 8,
    paddingHorizontal: 13,
    borderRadius: 12,
    backgroundColor: '#14263B',
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchInput: {
    flex: 1,
    color: '#FFFFFF',
    fontSize: 14,
    marginLeft: 10,
  },
  listContent: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 30,
  },
  personRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 11,
  },
  personInfo: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#20354B',
  },
  avatarPlaceholder: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: '#20354B',
    alignItems: 'center',
    justifyContent: 'center',
  },
  personDetails: {
    flex: 1,
    marginLeft: 12,
    paddingRight: 8,
  },
  username: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  fullName: {
    color: '#9BACBF',
    fontSize: 12,
    marginTop: 4,
  },
  followButton: {
    minWidth: 100,
    height: 35,
    paddingHorizontal: 13,
    borderRadius: 9,
    backgroundColor: '#1877F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  followingButton: {
    backgroundColor: '#26384D',
    borderWidth: 1,
    borderColor: '#40536A',
  },
  followButtonText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '800',
  },
  followingButtonText: {
    color: '#FFFFFF',
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  loadingText: {
    color: '#AAB8C9',
    marginTop: 12,
  },
  emptyList: {
    flexGrow: 1,
  },
  emptyContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 35,
    paddingBottom: 60,
  },
  emptyIcon: {
    width: 80,
    height: 80,
    borderRadius: 40,
    borderWidth: 1,
    borderColor: '#40536A',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 20,
  },
  emptyTitle: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
    textAlign: 'center',
  },
  emptyDescription: {
    color: '#91A2B6',
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 21,
    marginTop: 9,
  },
});
