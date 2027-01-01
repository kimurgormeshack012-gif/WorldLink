import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  View,
  Text as NativeText,
  TextInput as NativeTextInput,
  TouchableOpacity,
  FlatList,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  StatusBar,
  Image,
  Dimensions,
} from 'react-native';
import { LocalizedText as Text, LocalizedTextInput as TextInput } from './translations';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from './supabase';

const SCREEN_WIDTH = Dimensions.get('window').width;
const TILE_GAP = 2;
const TILE_SIZE = (SCREEN_WIDTH - TILE_GAP * 2) / 3;
const TOPICS = ['For you', 'Premier League', 'Cristiano Ronaldo', 'Music', 'News', 'Funny'];

export default function DiscoverScreen({ navigation, onOpenProfile, onOpenPost }) {
  const [posts, setPosts] = useState([]);
  const [search, setSearch] = useState('');
  const [topic, setTopic] = useState('For you');
  const [savedOnly, setSavedOnly] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');
  const [memberResults, setMemberResults] = useState([]);
  const [memberSearchLoading, setMemberSearchLoading] = useState(false);
  const [memberSearchError, setMemberSearchError] = useState('');

  const loadPosts = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      setError('');
      const { data: authData } = await supabase.auth.getUser();
      const userId = authData?.user?.id || null;
      const { data: rows, error: postsError } = await supabase
        .from('posts')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(150);
      if (postsError) throw postsError;

      const list = rows || [];
      const ids = list.map((post) => post.id);
      const authorIds = [...new Set(list.map((post) => post.author_id || post.user_id).filter(Boolean))];

      const [profilesResult, likesResult, savedResult] = await Promise.all([
        authorIds.length
          ? supabase.from('profiles').select('id,display_name,username,avatar_url').in('id', authorIds)
          : Promise.resolve({ data: [], error: null }),
        ids.length
          ? supabase.from('likes').select('post_id').in('post_id', ids)
          : Promise.resolve({ data: [], error: null }),
        userId && ids.length
          ? supabase.from('saved_posts').select('post_id').eq('user_id', userId).in('post_id', ids)
          : Promise.resolve({ data: [], error: null }),
      ]);
      const queryError = profilesResult.error || likesResult.error || savedResult.error;
      if (queryError) throw queryError;

      const profiles = {};
      (profilesResult.data || []).forEach((profile) => { profiles[profile.id] = profile; });
      const likeCounts = {};
      (likesResult.data || []).forEach((like) => {
        const key = String(like.post_id);
        likeCounts[key] = (likeCounts[key] || 0) + 1;
      });
      const savedIds = new Set((savedResult.data || []).map((item) => String(item.post_id)));

      setPosts(list.map((post) => {
        const author = profiles[post.author_id || post.user_id];
        return {
          ...post,
          displayAuthor: author?.display_name || author?.username || post.author_name || 'WorldLink Member',
          avatarUrl: author?.avatar_url || null,
          likeCount: likeCounts[String(post.id)] || 0,
          saved: savedIds.has(String(post.id)),
        };
      }));
    } catch (err) {
      console.log('Discover error:', err.message);
      setError(err.message || 'Could not load posts.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadPosts();
    const channel = supabase
      .channel('worldlink-discover-posts')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, () => loadPosts())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [loadPosts]);

  useEffect(() => {
    const term = search.trim().replace(/[,%()]/g, ' ');
    if (!term) { setMemberResults([]); setMemberSearchError(''); setMemberSearchLoading(false); return undefined; }
    let active = true;
    setMemberSearchLoading(true);
    setMemberSearchError('');
    const timer = setTimeout(async () => {
      try {
        const pattern = '%' + term + '%';
        const { data, error: searchError } = await supabase.from('profiles')
          .select('id,display_name,username,avatar_url')
          .or('username.ilike.' + pattern + ',display_name.ilike.' + pattern)
          .order('display_name', { ascending: true }).limit(40);
        if (searchError) throw searchError;
        if (active) setMemberResults(data || []);
      } catch (err) {
        if (active) { setMemberResults([]); setMemberSearchError(err.message || 'Could not search WorldLink members.'); }
      } finally { if (active) setMemberSearchLoading(false); }
    }, 300);
    return () => { active = false; clearTimeout(timer); };
  }, [search]);

  const filteredPosts = useMemo(() => {
    const query = search.trim().toLowerCase();
    let result = posts;
    if (savedOnly) result = result.filter((post) => post.saved);
    if (topic !== 'For you') {
      const topicQuery = topic.toLowerCase();
      result = result.filter((post) =>
        `${post.body || ''} ${post.caption || ''} ${post.displayAuthor || ''}`.toLowerCase().includes(topicQuery)
      );
    }
    if (query) {
      result = result.filter((post) =>
        `${post.displayAuthor || ''} ${post.body || ''} ${post.caption || ''}`.toLowerCase().includes(query)
      );
    }
    return result;
  }, [posts, search, topic, savedOnly]);

  const openProfile = (post) => {
    const userId = post.author_id || post.user_id;
    if (onOpenProfile) onOpenProfile(userId);
    else if (navigation?.navigate) navigation.navigate('Profile', { userId });
  };

  const openMemberProfile = (member) => {
    if (onOpenProfile) onOpenProfile(member.id);
    else navigation?.navigate?.('MemberProfile', { userId: member.id });
  };

  const toggleSaved = async (post) => {
    const { data: authData } = await supabase.auth.getUser();
    const userId = authData?.user?.id;
    if (!userId) {
      navigation?.navigate?.('Login');
      return;
    }
    try {
      if (post.saved) {
        const { error: deleteError } = await supabase.from('saved_posts')
          .delete().eq('post_id', post.id).eq('user_id', userId);
        if (deleteError) throw deleteError;
      } else {
        const { error: insertError } = await supabase.from('saved_posts')
          .insert({ post_id: post.id, user_id: userId });
        if (insertError) throw insertError;
      }
      setPosts((previous) => previous.map((item) =>
        String(item.id) === String(post.id) ? { ...item, saved: !post.saved } : item
      ));
    } catch (err) {
      console.log('Save post error:', err.message);
    }
  };

  const renderPost = ({ item, index }) => {
    const mediaUrl = item.media_url || item.image_url || null;
    const isVideo = item.media_type === 'video';
    const views = item.views_count ?? item.view_count ?? null;
    const text = item.body || item.caption || '';
    return (
      <TouchableOpacity
        style={styles.tile}
        activeOpacity={0.88}
        onPress={() => onOpenPost?.(item)}
        onLongPress={() => openProfile(item)}
      >
        {mediaUrl && !isVideo ? (
          <Image source={{ uri: mediaUrl }} style={styles.tileImage} resizeMode="cover" />
        ) : (
          <View style={[styles.textTile, isVideo && styles.videoTile]}>
            <Text style={styles.tileText} numberOfLines={6}>{text || 'Discover on WorldLink'}</Text>
            {isVideo && <Ionicons name="play-circle" size={27} color="#fff" style={styles.videoMark} />}
          </View>
        )}
        {isVideo && mediaUrl && (
          <View style={styles.videoBadge}><Ionicons name="play" size={14} color="#fff" /></View>
        )}
        <TouchableOpacity style={styles.saveButton} onPress={() => toggleSaved(item)}>
          <Ionicons name={item.saved ? 'bookmark' : 'bookmark-outline'} size={17} color="#fff" />
        </TouchableOpacity>
        <View style={styles.tileMeta}>
          <Ionicons name={views != null ? "eye" : "heart"} size={13} color="#fff" />
          <Text style={styles.tileMetaText}>{views != null ? String(views) : String(item.likeCount || 0)}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#090D1B" />
      <View style={styles.searchRow}>
        <View style={styles.searchBox}>
          <Ionicons name="search" size={21} color="#E5E7EB" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search"
            placeholderTextColor="#9CA3AF"
            value={search}
            onChangeText={setSearch}
            returnKeyType="search"
          />
          {!!search && (
            <TouchableOpacity onPress={() => setSearch('')}>
              <Ionicons name="close-circle" size={19} color="#9CA3AF" />
            </TouchableOpacity>
          )}
        </View>
        <TouchableOpacity style={styles.bookmarkTop} onPress={() => setSavedOnly((value) => !value)}>
          <Ionicons name={savedOnly ? 'bookmark' : 'bookmark-outline'} size={26} color="#fff" />
        </TouchableOpacity>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.topicRow}
      >
        <TouchableOpacity style={styles.filterButton} onPress={() => { setTopic('For you'); setSavedOnly(false); }}>
          <Ionicons name="options-outline" size={21} color="#fff" />
        </TouchableOpacity>
        {TOPICS.map((item) => (
          <TouchableOpacity
            key={item}
            style={[styles.topicChip, topic === item && !savedOnly && styles.topicChipActive]}
            onPress={() => { setTopic(item); setSavedOnly(false); }}
          >
            <Text style={[styles.topicText, topic === item && !savedOnly && styles.topicTextActive]}>{item}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      {savedOnly && <Text style={styles.sectionTitle}>Saved posts</Text>}
      {!!search.trim() ? (
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.memberResults}>
          <Text style={styles.sectionTitle}>WorldLink members</Text>
          {memberSearchLoading ? (
            <ActivityIndicator size="small" color="#4D91FF" style={styles.loader} />
          ) : memberSearchError ? (
            <Text style={styles.emptyText}>{memberSearchError}</Text>
          ) : memberResults.length ? memberResults.map((member) => (
            <TouchableOpacity key={member.id} style={styles.memberRow} activeOpacity={0.8} onPress={() => openMemberProfile(member)}>
              {member.avatar_url ? <Image source={{ uri: member.avatar_url }} style={styles.memberAvatar} /> :
                <View style={[styles.memberAvatar, styles.memberAvatarFallback]}><Ionicons name="person" size={23} color="#fff" /></View>}
              <View style={styles.memberInfo}>
                <Text style={styles.memberName} numberOfLines={1}>{member.display_name || member.username || 'WorldLink Member'}</Text>
                {!!member.username && <Text style={styles.memberUsername} numberOfLines={1}>@{member.username}</Text>}
              </View>
              <Ionicons name="chevron-forward" size={20} color="#9CA3AF" />
            </TouchableOpacity>
          )) : (
            <View style={styles.emptyState}>
              <Ionicons name="people-outline" size={45} color="#8992A8" />
              <Text style={styles.emptyTitle}>No members found</Text>
              <Text style={styles.emptyText}>Try searching by their name or username.</Text>
            </View>
          )}
        </ScrollView>
      ) : loading ? (
        <ActivityIndicator size="large" color="#4D91FF" style={styles.loader} />
      ) : error ? (
        <View style={styles.emptyState}>
          <Ionicons name="cloud-offline-outline" size={42} color="#9CA3AF" />
          <Text style={styles.emptyTitle}>Could not load posts</Text>
          <Text style={styles.emptyText}>{error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={() => loadPosts()}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          key="discover-grid"
          data={filteredPosts}
          renderItem={renderPost}
          keyExtractor={(item) => String(item.id)}
          numColumns={3}
          extraData={savedOnly}
          contentContainerStyle={styles.grid}
          columnWrapperStyle={styles.gridRow}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadPosts(true)} tintColor="#4D91FF" />}
          ListEmptyComponent={
            <View style={styles.emptyState}>
              <Ionicons name="compass-outline" size={48} color="#8992A8" />
              <Text style={styles.emptyTitle}>Nothing to discover yet</Text>
              <Text style={styles.emptyText}>{search ? 'No posts match your search.' : 'New WorldLink posts will appear here.'}</Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#090D1B' },
  searchRow: {
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14,
    paddingTop: 12, paddingBottom: 10, gap: 12,
  },
  searchBox: {
    flex: 1, height: 50, borderRadius: 17, backgroundColor: '#20232C',
    flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14,
  },
  searchInput: { flex: 1, color: '#fff', fontSize: 15, marginLeft: 12, paddingVertical: 0 },
  bookmarkTop: { width: 34, alignItems: 'center', justifyContent: 'center' },
  topicRow: { alignItems: 'center', paddingHorizontal: 14, paddingBottom: 12, gap: 9 },
  filterButton: {
    width: 45, height: 42, borderRadius: 22, borderWidth: 1,
    borderColor: '#343944', alignItems: 'center', justifyContent: 'center',
  },
  topicChip: {
    height: 42, paddingHorizontal: 17, borderRadius: 22, borderWidth: 1,
    borderColor: '#343944', justifyContent: 'center', backgroundColor: '#11151F',
  },
  topicChipActive: { backgroundColor: '#292D38', borderColor: '#292D38' },
  topicText: { color: '#F3F4F6', fontSize: 13, fontWeight: '700' },
  topicTextActive: { color: '#fff' },
  sectionTitle: { color: '#fff', fontSize: 16, fontWeight: '800', paddingHorizontal: 16, paddingVertical: 8 },
  memberResults: { paddingBottom: 24 },
  memberRow: { minHeight: 72, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#202A3E' },
  memberAvatar: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#27324A' },
  memberAvatarFallback: { alignItems: 'center', justifyContent: 'center' },
  memberInfo: { flex: 1, marginLeft: 13, marginRight: 8 },
  memberName: { color: '#fff', fontSize: 14, fontWeight: '800' },
  memberUsername: { color: '#9CA3AF', fontSize: 12, marginTop: 4 },
  grid: { paddingBottom: 24 },
  gridRow: { gap: TILE_GAP },
  tile: {
    width: TILE_SIZE, height: TILE_SIZE, backgroundColor: '#171D2B',
    marginBottom: TILE_GAP, overflow: 'hidden', position: 'relative',
  },
  tileImage: { width: '100%', height: '100%' },
  textTile: {
    flex: 1, backgroundColor: '#18243D', alignItems: 'center',
    justifyContent: 'center', padding: 9,
  },
  videoTile: { backgroundColor: '#172033' },
  tileText: { color: '#F3F4F6', fontSize: 11, lineHeight: 15, textAlign: 'center', fontWeight: '600' },
  videoMark: { position: 'absolute', alignSelf: 'center', bottom: 9 },
  videoBadge: {
    position: 'absolute', top: 7, right: 7, backgroundColor: '#0009',
    width: 25, height: 25, borderRadius: 13, alignItems: 'center', justifyContent: 'center',
  },
  saveButton: {
    position: 'absolute', top: 6, left: 6, width: 28, height: 28,
    borderRadius: 14, backgroundColor: '#0008', alignItems: 'center', justifyContent: 'center',
  },
  tileMeta: {
    position: 'absolute', bottom: 6, left: 7, flexDirection: 'row',
    alignItems: 'center', gap: 4, backgroundColor: '#0008', paddingHorizontal: 6,
    paddingVertical: 3, borderRadius: 10,
  },
  tileMetaText: { color: '#fff', fontSize: 10, fontWeight: '700' },
  loader: { marginTop: 50 },
  emptyState: { alignItems: 'center', paddingHorizontal: 25, marginTop: 70 },
  emptyTitle: { color: '#fff', fontSize: 17, fontWeight: '800', marginTop: 14 },
  emptyText: { color: '#9CA3AF', textAlign: 'center', marginTop: 8, lineHeight: 20 },
  retryButton: { backgroundColor: '#287BFF', paddingHorizontal: 24, paddingVertical: 10, borderRadius: 9, marginTop: 16 },
  retryText: { color: '#fff', fontWeight: '700' },
});
