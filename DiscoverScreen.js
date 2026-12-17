
import React, { useEffect, useState, useCallback, useMemo } from 'react';

import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  RefreshControl,
  StatusBar,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { supabase } from './supabase';

export default function DiscoverScreen({
  navigation,
  onOpenProfile,
  onOpenPost,
}) {
  const [posts, setPosts] = useState([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Load real posts
  const loadPosts = useCallback(async (isRefresh = false) => {
    if (isRefresh) {
      setRefreshing(true);
    }

    try {
      setError('');

      const { data, error } = await supabase
        .from('posts')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);

      if (error) throw error;

      setPosts(data || []);

    } catch (err) {
      console.log('Discover error:', err.message);
      setError(err.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  // Initial load and live updates
  useEffect(() => {
    loadPosts();

    const channel = supabase
      .channel('worldlink-discover-posts')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'posts',
        },
        () => {
          loadPosts();
        }
      )
      .subscribe((status) => {
        console.log('Discover realtime:', status);
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadPosts]);

  // Search real posts
  const filteredPosts = useMemo(() => {
    const query = search.trim().toLowerCase();

    if (!query) return posts;

    return posts.filter(post =>
      (post.author_name || '').toLowerCase().includes(query) ||
      (post.body || '').toLowerCase().includes(query)
    );
  }, [posts, search]);

  const openProfile = (post) => {
    if (onOpenProfile) {
      onOpenProfile(post.author_id);
    } else if (navigation?.navigate) {
      navigation.navigate('Profile', {
        userId: post.author_id,
      });
    }
  };

  const renderPost = ({ item }) => (
    <TouchableOpacity
      style={styles.postCard}
      activeOpacity={0.85}
      onPress={() => onOpenPost?.(item)}
    >
      <TouchableOpacity
        style={styles.authorRow}
        onPress={() => openProfile(item)}
      >
        <View style={styles.avatar}>
          <Ionicons
            name="person"
            size={22}
            color="#fff"
          />
        </View>

        <View style={styles.authorDetails}>
          <Text style={styles.authorName}>
            {item.author_name || 'WorldLink user'}
          </Text>

          <Text style={styles.postDate}>
            {item.created_at
              ? new Date(item.created_at).toLocaleDateString()
              : ''}
          </Text>
        </View>

        <Ionicons
          name="ellipsis-horizontal"
          size={22}
          color="#aaa"
        />
      </TouchableOpacity>

      <Text style={styles.postBody}>
        {item.body || ''}
      </Text>

      <View style={styles.postFooter}>
        <Ionicons
          name="globe-outline"
          size={17}
          color="#4D91FF"
        />

        <Text style={styles.footerText}>
          Discover on WorldLink
        </Text>
      </View>
    </TouchableOpacity>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Discover</Text>

        <TouchableOpacity
          onPress={() => loadPosts(true)}
        >
          <Ionicons
            name="refresh-outline"
            size={25}
            color="#fff"
          />
        </TouchableOpacity>
      </View>

      {/* Search */}
      <View style={styles.searchContainer}>
        <Ionicons
          name="search"
          size={21}
          color="#999"
        />

        <TextInput
          style={styles.searchInput}
          placeholder="Search people and posts..."
          placeholderTextColor="#888"
          value={search}
          onChangeText={setSearch}
          returnKeyType="search"
        />

        {search.length > 0 && (
          <TouchableOpacity
            onPress={() => setSearch('')}
          >
            <Ionicons
              name="close-circle"
              size={20}
              color="#999"
            />
          </TouchableOpacity>
        )}
      </View>

      {/* Feed title */}
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>
          Explore posts
        </Text>

        <Text style={styles.count}>
          {filteredPosts.length} posts
        </Text>
      </View>

      {loading ? (
        <ActivityIndicator
          size="large"
          color="#287BFF"
          style={styles.loader}
        />
      ) : error ? (
        <View style={styles.emptyContainer}>
          <Ionicons
            name="cloud-offline-outline"
            size={45}
            color="#888"
          />

          <Text style={styles.emptyTitle}>
            Could not load posts
          </Text>

          <Text style={styles.emptyText}>
            {error}
          </Text>

          <TouchableOpacity
            style={styles.retryButton}
            onPress={() => loadPosts()}
          >
            <Text style={styles.retryText}>
              Try again
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={filteredPosts}
          renderItem={renderPost}
          keyExtractor={item => String(item.id)}
          contentContainerStyle={styles.feed}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => loadPosts(true)}
              tintColor="#287BFF"
            />
          }
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons
                name="compass-outline"
                size={55}
                color="#777"
              />

              <Text style={styles.emptyTitle}>
                Nothing to discover yet
              </Text>

              <Text style={styles.emptyText}>
                {search
                  ? 'No posts match your search.'
                  : 'Posts from the WorldLink community will appear here.'}
              </Text>
            </View>
          }
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#080D20',
  },

  header: {
    height: 60,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  title: {
    color: '#fff',
    fontSize: 24,
    fontWeight: 'bold',
  },

  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#151F3D',
    marginHorizontal: 15,
    marginVertical: 12,
    paddingHorizontal: 14,
    borderRadius: 12,
    height: 48,
  },

  searchInput: {
    flex: 1,
    color: '#fff',
    marginLeft: 10,
    fontSize: 14,
  },

  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    marginVertical: 12,
  },

  sectionTitle: {
    color: '#fff',
    fontSize: 17,
    fontWeight: 'bold',
  },

  count: {
    color: '#929bb5',
    fontSize: 12,
  },

  feed: {
    paddingHorizontal: 12,
    paddingBottom: 30,
  },

  postCard: {
    backgroundColor: '#111A33',
    borderRadius: 14,
    padding: 15,
    marginBottom: 12,
  },

  authorRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  avatar: {
    width: 42,
    height: 42,
    borderRadius: 22,
    backgroundColor: '#287BFF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  authorDetails: {
    flex: 1,
    marginLeft: 11,
  },

  authorName: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 14,
  },

  postDate: {
    color: '#929bb5',
    fontSize: 11,
    marginTop: 4,
  },

  postBody: {
    color: '#fff',
    fontSize: 15,
    lineHeight: 23,
    marginTop: 16,
  },

  postFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 15,
    borderTopWidth: 1,
    borderTopColor: '#26314D',
    paddingTop: 12,
  },

  footerText: {
    color: '#929bb5',
    fontSize: 12,
    marginLeft: 7,
  },

  loader: {
    marginTop: 50,
  },

  emptyContainer: {
    alignItems: 'center',
    paddingHorizontal: 25,
    marginTop: 75,
  },

  emptyTitle: {
    color: '#fff',
    fontSize: 17,
    fontWeight: 'bold',
    marginTop: 15,
  },

  emptyText: {
    color: '#929bb5',
    textAlign: 'center',
    marginTop: 9,
    lineHeight: 21,
  },

  retryButton: {
    backgroundColor: '#287BFF',
    paddingHorizontal: 25,
    paddingVertical: 11,
    borderRadius: 9,
    marginTop: 18,
  },

  retryText: {
    color: '#fff',
    fontWeight: 'bold',
  },
});
