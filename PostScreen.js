
import React, { useEffect, useState, useCallback } from 'react';

import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Alert,
  RefreshControl,
  StatusBar,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { supabase } from './supabase';

export default function PostScreen({ navigation }) {
  const [user, setUser] = useState(null);
  const [posts, setPosts] = useState([]);
  const [body, setBody] = useState('');
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const getUser = async () => {
    const { data, error } = await supabase.auth.getUser();

    if (error) throw error;

    setUser(data.user);
    return data.user;
  };

  const loadPosts = useCallback(async (showLoader = true) => {
    try {
      if (showLoader) setLoading(true);

      const { data, error } = await supabase
        .from('posts')
        .select('id, authorid, author_name, body, created_at')
        .order('created_at', { ascending: false })
        .limit(100);

      if (error) throw error;

      setPosts(data || []);

    } catch (error) {
      console.log('Posts loading error:', error.message);
      Alert.alert('Feed error', error.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    const initialize = async () => {
      try {
        await getUser();
        await loadPosts();
      } catch (error) {
        setLoading(false);
        Alert.alert('Account error', error.message);
      }
    };

    initialize();

    const channel = supabase
      .channel('worldlink-posts-feed')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'posts',
        },
        () => {
          loadPosts(false);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadPosts]);

  const publishPost = async () => {
    const content = body.trim();

    if (!content) {
      Alert.alert('Empty post', 'Write something before publishing.');
      return;
    }

    if (!user) {
      Alert.alert('Login required', 'Please sign in first.');
      return;
    }

    try {
      setPublishing(true);

      const authorName =
        user.user_metadata?.display_name ||
        user.user_metadata?.full_name ||
        user.email?.split('@')[0] ||
        'Worldlink user';

      const { error } = await supabase
        .from('posts')
        .insert({
          authorid: user.id,
          author_name: authorName,
          body: content,
        });

      if (error) throw error;

      setBody('');

      await loadPosts(false);

      Alert.alert('Published', 'Your post is now live!');

    } catch (error) {
      console.log('Publishing error:', error.message);
      Alert.alert('Publishing failed', error.message);
    } finally {
      setPublishing(false);
    }
  };

  const deletePost = (post) => {
    if (post.authorid !== user?.id) return;

    Alert.alert(
      'Delete post',
      'Are you sure you want to delete this post?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const { error } = await supabase
                .from('posts')
                .delete()
                .eq('id', post.id)
                .eq('authorid', user.id);

              if (error) throw error;

              setPosts(previous =>
                previous.filter(item => item.id !== post.id)
              );

            } catch (error) {
              Alert.alert('Delete failed', error.message);
            }
          },
        },
      ]
    );
  };

  const formatDate = (date) => {
    const time = new Date(date);

    if (isNaN(time.getTime())) return '';

    return time.toLocaleString([], {
      day: 'numeric',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getInitial = (name) => {
    return (name || 'U').trim().charAt(0).toUpperCase();
  };

  const renderPost = ({ item }) => {
    const isMine = item.authorid === user?.id;

    return (
      <View style={styles.postCard}>

        <View style={styles.postHeader}>

          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {getInitial(item.author_name)}
            </Text>
          </View>

          <View style={styles.authorInfo}>
            <Text style={styles.authorName}>
              {item.author_name || 'Worldlink user'}
            </Text>

            <Text style={styles.date}>
              {formatDate(item.created_at)}
            </Text>
          </View>

          {isMine && (
            <TouchableOpacity
              onPress={() => deletePost(item)}
              style={styles.moreButton}
            >
              <Ionicons
                name="ellipsis-horizontal"
                size={23}
                color="#fff"
              />
            </TouchableOpacity>
          )}

        </View>

        <Text style={styles.postBody}>
          {item.body}
        </Text>

        <View style={styles.postFooter}>
          <View style={styles.footerItem}>
            <Ionicons
              name="globe-outline"
              size={17}
              color="#999"
            />
            <Text style={styles.footerText}>Worldlink</Text>
          </View>

          {isMine && (
            <Text style={styles.youLabel}>Your post</Text>
          )}
        </View>

      </View>
    );
  };

  const renderComposer = () => (
    <View style={styles.composer}>

      <Text style={styles.composerTitle}>
        Create a post
      </Text>

      <View style={styles.composerRow}>

        <View style={styles.avatar}>
          <Text style={styles.avatarText}>
            {getInitial(
              user?.user_metadata?.display_name ||
              user?.email?.split('@')[0]
            )}
          </Text>
        </View>

        <TextInput
          style={styles.textInput}
          placeholder="What's happening?"
          placeholderTextColor="#888"
          multiline
          value={body}
          onChangeText={setBody}
          maxLength={2000}
          editable={!publishing}
        />

      </View>

      <View style={styles.composerBottom}>

        <Text style={styles.characterCount}>
          {body.length}/2000
        </Text>

        <TouchableOpacity
          style={[
            styles.publishButton,
            (!body.trim() || publishing) && styles.disabledButton,
          ]}
          onPress={publishPost}
          disabled={!body.trim() || publishing}
        >
          {publishing ? (
            <ActivityIndicator color="#fff" />
          ) : (
            <>
              <Text style={styles.publishText}>Publish</Text>
              <Ionicons
                name="send"
                size={16}
                color="#fff"
              />
            </>
          )}
        </TouchableOpacity>

      </View>

    </View>
  );

  return (
    <View style={styles.container}>

      <StatusBar barStyle="light-content" />

      <View style={styles.header}>

        <TouchableOpacity
          onPress={() => navigation?.goBack()}
        >
          <Ionicons
            name="arrow-back"
            size={25}
            color="#fff"
          />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Worldlink</Text>

        <TouchableOpacity onPress={() => loadPosts()}>
          <Ionicons
            name="refresh"
            size={23}
            color="#fff"
          />
        </TouchableOpacity>

      </View>

      {loading ? (
        <View style={styles.center}>
          <ActivityIndicator
            size="large"
            color="#0095f6"
          />
          <Text style={styles.loadingText}>
            Loading posts...
          </Text>
        </View>
      ) : (
        <FlatList
          data={posts}
          keyExtractor={item => String(item.id)}
          renderItem={renderPost}
          ListHeaderComponent={renderComposer}
          ListEmptyComponent={
            <View style={styles.emptyContainer}>
              <Ionicons
                name="newspaper-outline"
                size={48}
                color="#555"
              />
              <Text style={styles.emptyTitle}>
                No posts yet
              </Text>
              <Text style={styles.emptyText}>
                Be the first to share something with Worldlink.
              </Text>
            </View>
          }
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={() => {
                setRefreshing(true);
                loadPosts(false);
              }}
              tintColor="#0095f6"
            />
          }
          contentContainerStyle={styles.feedContent}
          showsVerticalScrollIndicator={false}
        />
      )}

    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#080808',
  },

  header: {
    height: 58,
    paddingHorizontal: 17,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 0.5,
    borderBottomColor: '#292929',
  },

  headerTitle: {
    color: '#fff',
    fontSize: 21,
    fontWeight: 'bold',
  },

  feedContent: {
    paddingBottom: 30,
  },

  composer: {
    backgroundColor: '#151515',
    margin: 12,
    padding: 15,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#292929',
  },

  composerTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    marginBottom: 15,
  },

  composerRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },

  avatar: {
    width: 43,
    height: 43,
    borderRadius: 22,
    backgroundColor: '#153b5a',
    justifyContent: 'center',
    alignItems: 'center',
  },

  avatarText: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
  },

  textInput: {
    flex: 1,
    color: '#fff',
    fontSize: 16,
    minHeight: 85,
    textAlignVertical: 'top',
    paddingTop: 10,
  },

  composerBottom: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
  },

  characterCount: {
    color: '#888',
    fontSize: 12,
  },

  publishButton: {
    backgroundColor: '#0095f6',
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 22,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },

  disabledButton: {
    opacity: 0.45,
  },

  publishText: {
    color: '#fff',
    fontWeight: 'bold',
  },

  postCard: {
    backgroundColor: '#151515',
    marginHorizontal: 12,
    marginBottom: 12,
    padding: 15,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#292929',
  },

  postHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  authorInfo: {
    flex: 1,
    marginLeft: 11,
  },

  authorName: {
    color: '#fff',
    fontSize: 15,
    fontWeight: 'bold',
  },

  date: {
    color: '#888',
    fontSize: 11,
    marginTop: 4,
  },

  moreButton: {
    padding: 6,
  },

  postBody: {
    color: '#f2f2f2',
    fontSize: 16,
    lineHeight: 25,
    marginTop: 17,
    marginBottom: 17,
  },

  postFooter: {
    borderTopWidth: 0.5,
    borderTopColor: '#333',
    paddingTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  footerItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },

  footerText: {
    color: '#999',
    fontSize: 12,
  },

  youLabel: {
    color: '#0095f6',
    fontSize: 12,
  },

  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  loadingText: {
    color: '#aaa',
    marginTop: 12,
  },

  emptyContainer: {
    alignItems: 'center',
    padding: 35,
  },

  emptyTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: 'bold',
    marginTop: 12,
  },

  emptyText: {
    color: '#888',
    textAlign: 'center',
    marginTop: 8,
    lineHeight: 21,
  },
});
