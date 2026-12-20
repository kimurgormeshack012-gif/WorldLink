import React, { useEffect, useState, useCallback, useMemo } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, FlatList, StyleSheet,
  ActivityIndicator, RefreshControl, StatusBar, Image,
} from 'react-native';
import { VideoView, useVideoPlayer } from 'expo-video';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from './supabase';

function DiscoverVideo({ uri }) {
  const player = useVideoPlayer({ uri }, player => { player.muted = true; player.loop = true; });
  return <VideoView player={player} style={styles.postMedia} contentFit="cover" nativeControls={false} />;
}

export default function DiscoverScreen({ navigation, onOpenProfile, onOpenPost }) {
  const [posts, setPosts] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadPosts = useCallback(async (isRefresh = false) => {
    if (isRefresh) setRefreshing(true);
    try {
      setError('');
      const { data, error: postError } = await supabase
        .from('posts')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);
      if (postError) throw postError;

      const rows = data || [];
      const authorIds = [...new Set(rows.map(post => post.author_id || post.user_id).filter(Boolean))];
      let profileMap = {};
      if (authorIds.length) {
        const { data: profiles, error: profileError } = await supabase
          .from('profiles')
          .select('id,display_name,full_name,username,avatar_url')
          .in('id', authorIds);
        if (profileError) throw profileError;
        (profiles || []).forEach(profile => { profileMap[profile.id] = profile; });
      }

      setPosts(rows.map(post => {
        const authorId = post.author_id || post.user_id;
        const profile = profileMap[authorId] || {};
        return {
          ...post,
          authorId,
          displayAuthor: profile.display_name || profile.full_name || profile.username || post.author_name || 'WorldLink Member',
          username: profile.username || '',
          avatarUrl: profile.avatar_url || null,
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
    const channel = supabase.channel('worldlink-discover-posts')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'posts' }, () => loadPosts())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [loadPosts]);

  const filteredPosts = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return posts;
    return posts.filter(post =>
      [post.displayAuthor, post.username, post.body, post.caption, post.location]
        .some(value => String(value || '').toLowerCase().includes(query))
    );
  }, [posts, search]);

  const openProfile = post => {
    if (!post.authorId) return;
    if (onOpenProfile) onOpenProfile(post.authorId);
    else navigation?.navigate?.('Profile', { userId: post.authorId });
  };

  const renderPost = ({ item }) => {
    const body = item.body || item.caption || '';
    const mediaUrl = item.media_url || item.image_url;
    const isVideo = item.media_type === 'video' || item.content_type === 'reel';

    return (
      <View style={styles.postCard}>
        <View style={styles.authorRow}>
          <TouchableOpacity style={styles.avatarButton} onPress={() => openProfile(item)}>
            {item.avatarUrl ? (
              <Image source={{ uri: item.avatarUrl }} style={styles.avatarImage} />
            ) : (
              <View style={styles.avatar}><Ionicons name="person" size={22} color="#fff" /></View>
            )}
          </TouchableOpacity>
          <TouchableOpacity style={styles.authorDetails} onPress={() => openProfile(item)}>
            <Text style={styles.authorName}>{item.displayAuthor}</Text>
            {!!item.username && <Text style={styles.username}>@{item.username}</Text>}
            <Text style={styles.postDate}>
              {item.created_at ? new Date(item.created_at).toLocaleString() : ''}
              {item.location ? ' · ' + item.location : ''}
            </Text>
          </TouchableOpacity>
          <Ionicons name="ellipsis-horizontal" size={22} color="#aaa" />
        </View>

        {!!body && <Text style={styles.postBody}>{body}</Text>}
        {!!mediaUrl && (
          isVideo
            ? <DiscoverVideo uri={mediaUrl} />
            : <Image source={{ uri: mediaUrl }} style={styles.postMedia} resizeMode="cover" />
        )}
        {!body && !mediaUrl && (
          <View style={styles.noContent}>
            <Ionicons name="document-text-outline" size={24} color="#7F8BA8" />
            <Text style={styles.noContentText}>This post has no text or media attached.</Text>
          </View>
        )}

        <TouchableOpacity style={styles.postFooter} onPress={() => onOpenPost?.(item)}>
          <Ionicons name="globe-outline" size={17} color="#4D91FF" />
          <Text style={styles.footerText}>Discover on WorldLink</Text>
          <View style={{ flex: 1 }} />
          <Ionicons name="chatbubble-outline" size={17} color="#929bb5" />
          <Text style={styles.footerText}>Open</Text>
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={styles.header}>
        <Text style={styles.title}>Discover</Text>
        <TouchableOpacity onPress={() => loadPosts(true)} disabled={refreshing}>
          <Ionicons name="refresh-outline" size={25} color="#fff" />
        </TouchableOpacity>
      </View>

      <View style={styles.searchContainer}>
        <Ionicons name="search" size={21} color="#999" />
        <TextInput
          style={styles.searchInput}
          placeholder="Search people and posts..."
          placeholderTextColor="#888"
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
          autoCapitalize="none"
        />
        {search.length > 0 && (
          <TouchableOpacity onPress={() => setSearch('')}>
            <Ionicons name="close-circle" size={20} color="#999" />
          </TouchableOpacity>
        )}
      </View>

      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>Explore posts</Text>
        <Text style={styles.count}>{filteredPosts.length} posts</Text>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#287BFF" style={styles.loader} />
      ) : error && posts.length === 0 ? (
        <View style={styles.emptyContainer}>
          <Ionicons name="cloud-offline-outline" size={45} color="#888" />
          <Text style={styles.emptyTitle}>Could not load posts</Text>
          <Text style={styles.emptyText}>{error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={() => loadPosts()}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={filteredPosts}
          renderItem={renderPost}
          keyExtractor={item => String(item.id)}
          contentContainerStyle={styles.feed}
          showsVerticalScrollIndicator={false}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadPosts(true)} tintColor="#287BFF" />}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons name="compass-outline" size={55} color="#777" />
              <Text style={styles.emptyTitle}>{search ? 'No matching results' : 'Nothing to discover yet'}</Text>
              <Text style={styles.emptyText}>{search ? 'Try another name or keyword.' : 'Posts from the WorldLink community will appear here when members share them.'}</Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#080D20' },
  header: { height: 60, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { color: '#fff', fontSize: 24, fontWeight: 'bold' },
  searchContainer: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#151F3D', marginHorizontal: 15, marginVertical: 12, paddingHorizontal: 14, borderRadius: 12, height: 48 },
  searchInput: { flex: 1, color: '#fff', marginLeft: 10, fontSize: 14 },
  sectionHeader: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 18, marginVertical: 12 },
  sectionTitle: { color: '#fff', fontSize: 17, fontWeight: 'bold' },
  count: { color: '#929bb5', fontSize: 12 },
  feed: { paddingHorizontal: 12, paddingBottom: 30 },
  postCard: { backgroundColor: '#111A33', borderRadius: 14, padding: 15, marginBottom: 12 },
  authorRow: { flexDirection: 'row', alignItems: 'center' },
  avatarButton: { width: 42, height: 42 },
  avatar: { width: 42, height: 42, borderRadius: 22, backgroundColor: '#287BFF', alignItems: 'center', justifyContent: 'center' },
  avatarImage: { width: 42, height: 42, borderRadius: 22 },
  authorDetails: { flex: 1, marginLeft: 11 },
  authorName: { color: '#fff', fontWeight: 'bold', fontSize: 14 },
  username: { color: '#9BA8C7', fontSize: 11, marginTop: 2 },
  postDate: { color: '#929bb5', fontSize: 11, marginTop: 4 },
  postBody: { color: '#fff', fontSize: 15, lineHeight: 23, marginTop: 16 },
  postMedia: { width: '100%', height: 320, borderRadius: 10, marginTop: 13, backgroundColor: '#080D20' },
  noContent: { marginTop: 14, padding: 18, borderRadius: 10, backgroundColor: '#0B1228', flexDirection: 'row', alignItems: 'center', gap: 9 },
  noContentText: { color: '#929bb5', fontSize: 12, flex: 1 },
  postFooter: { flexDirection: 'row', alignItems: 'center', marginTop: 15, borderTopWidth: 1, borderTopColor: '#26314D', paddingTop: 12, gap: 7 },
  footerText: { color: '#929bb5', fontSize: 12 },
  loader: { marginTop: 50 },
  emptyContainer: { alignItems: 'center', paddingHorizontal: 25, marginTop: 75 },
  emptyTitle: { color: '#fff', fontSize: 17, fontWeight: 'bold', marginTop: 15 },
  emptyText: { color: '#929bb5', textAlign: 'center', marginTop: 9, lineHeight: 21 },
  retryButton: { backgroundColor: '#287BFF', paddingHorizontal: 25, paddingVertical: 11, borderRadius: 9, marginTop: 18 },
  retryText: { color: '#fff', fontWeight: 'bold' },
});
