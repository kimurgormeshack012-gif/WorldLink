
import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text as NativeText,
  Dimensions,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  ActivityIndicator,
  RefreshControl,
  Image,
  TextInput as NativeTextInput,
  Modal,
  Alert,
  Share,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';
import { LocalizedText as Text, LocalizedTextInput as TextInput } from './translations';

import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import * as Clipboard from 'expo-clipboard';
import { supabase } from './supabase';
import { VideoView, useVideoPlayer } from 'expo-video';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';

const COLORS = {
  background: '#0B0918',
  card: '#19152B',
  border: '#30284B',
  white: '#FFFFFF',
  muted: '#9992B5',
  purple: '#9B7CFF',
  pink: '#FF6688',
  teal: '#35CDB8',
};

const STORY_GRADIENT = ['#FFB347', '#FF4081', '#9B5CFF'];

function FeedPostAudio({ audioUrl, audioName, compact = false }) {
  const player = useAudioPlayer(audioUrl);
  const status = useAudioPlayerStatus(player);

  useEffect(() => () => { player.pause(); }, [player]);

  return (
    <View style={{
      ...(compact ? { position: 'absolute', right: 12, bottom: 12, width: 42, height: 42, padding: 0, borderRadius: 22, backgroundColor: 'rgba(0,0,0,0.72)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.35)', alignItems: 'center', justifyContent: 'center', zIndex: 5 } : { marginHorizontal: 12, marginTop: 10, padding: 10, borderRadius: 12, backgroundColor: '#151515', borderWidth: 1, borderColor: '#303030', flexDirection: 'row', alignItems: 'center', gap: 10 }),
    }}>
      {!compact && <>
        <View style={{ width: 40, height: 40, borderRadius: 8, backgroundColor: '#242424', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="musical-notes" size={21} color="#FFFFFF" /></View>
        <View style={{ flex: 1 }}><Text style={{ color: '#AFAFAF', fontSize: 10, fontWeight: '700', letterSpacing: 0.6 }}>AUDIO TRACK</Text><Text numberOfLines={1} style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '600', marginTop: 3 }}>{audioName || 'Original audio'}</Text></View>
      </>}
      <TouchableOpacity
        onPress={() => status.playing ? player.pause() : player.play()}
        accessibilityRole="button"
        accessibilityLabel={status.playing ? 'Pause attached audio' : 'Play attached audio'}
        style={{
          width: 36,
          height: 36,
          borderRadius: 18,
          backgroundColor: compact ? 'transparent' : '#FFFFFF',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <Ionicons name={status.playing ? 'pause' : (compact ? 'musical-notes' : 'play')} size={compact ? 21 : 17} color={compact ? '#FFFFFF' : '#111111'} />
      </TouchableOpacity>
    </View>
  );
}

function FeedPostVideo({ videoUrl }) {
  const [muted, setMuted] = useState(true);
  const [playing, setPlaying] = useState(false);
  const player = useVideoPlayer({ uri: videoUrl }, instance => {
    instance.loop = true;
    instance.muted = true;
  });

  const togglePlayback = () => {
    if (playing) {
      player.pause();
      setPlaying(false);
    } else {
      player.play();
      setPlaying(true);
    }
  };

  const toggleSound = () => {
    const nextMuted = !muted;
    setMuted(nextMuted);
    player.muted = nextMuted;
    if (!playing) {
      player.play();
      setPlaying(true);
    }
  };

  return (
    <View style={styles.videoFrame}>
      <VideoView
        player={player}
        style={styles.postVideo}
        contentFit="cover"
        nativeControls={false}
      />
      <TouchableOpacity style={styles.videoPlaybackOverlay} onPress={togglePlayback} activeOpacity={0.85}>
        {!playing && <Ionicons name="play-circle" size={58} color="#fff" />}
      </TouchableOpacity>
      <TouchableOpacity
        style={styles.soundToggle}
        onPress={toggleSound}
        accessibilityRole="button"
        accessibilityLabel={muted ? 'Turn video sound on' : 'Mute video'}
      >
        <Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={21} color="#fff" />
      </TouchableOpacity>
    </View>
  );
}

export default function HomeScreen({ navigation, currentUserId: appCurrentUserId, profileAvatarUrl }) {
  const [posts, setPosts] = useState([]);
  const [stories, setStories] = useState([]);
  const [myStory, setMyStory] = useState(null);
  const [loading, setLoading] = useState(true);
  const [storiesLoading, setStoriesLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [username, setUsername] = useState('Explorer');
  const [currentUserId, setCurrentUserId] = useState(null);
  const [myAvatar, setMyAvatar] = useState(null);
  const [feedMode, setFeedMode] = useState('all');
  const [feedModeMenuVisible, setFeedModeMenuVisible] = useState(false);
  const [unreadNotifications, setUnreadNotifications] = useState(0);

  const [commentModal, setCommentModal] = useState(false);
  const [selectedPost, setSelectedPost] = useState(null);
  const [comments, setComments] = useState([]);
  const [commentText, setCommentText] = useState('');
  const [commentLoading, setCommentLoading] = useState(false);
  const [reportModalVisible, setReportModalVisible] = useState(false);
  const [reportingPost, setReportingPost] = useState(null);
  const [reportReason, setReportReason] = useState('spam');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSubmitting, setReportSubmitting] = useState(false);
  const [postMenuVisible, setPostMenuVisible] = useState(false);
  const [menuPost, setMenuPost] = useState(null);
  const [storyViewerVisible, setStoryViewerVisible] = useState(false);
  const [storyOptionsVisible, setStoryOptionsVisible] = useState(false);
  const [mutedStoryUserIds, setMutedStoryUserIds] = useState([]);
  const [selectedStory, setSelectedStory] = useState(null);


  const openScreen = (screen, params) => {
    navigation?.navigate?.(screen, params);
  };

  // LOAD STORIES
  const loadStories = useCallback(async (userId) => {
    try {
      setStoriesLoading(true);

      const now = new Date().toISOString();

      const { data: storyRows, error } = await supabase
        .from('stories')
        .select(
          'id,user_id,media_url,media_type,caption,created_at,expires_at,audience,editor_data,music_provider,music_track_id,music_title,music_artist,music_album,music_artwork_url,music_preview_url,music_start_ms,music_duration_ms,music_attribution'
        )
        .gt('expires_at', now)
        .order('created_at', { ascending: false });

      if (error) throw error;

      const rows = storyRows || [];

      if (!rows.length) {
        setStories([]);
        setMyStory(null);
        return;
      }

      const authorIds = [
        ...new Set(rows.map((story) => story.user_id).filter(Boolean)),
      ];

      const { data: profiles, error: profileError } = await supabase
        .from('profiles')
        .select('id,display_name,username,avatar_url')
        .in('id', authorIds);

      if (profileError) throw profileError;

      const profileMap = {};

      (profiles || []).forEach((profile) => {
        profileMap[profile.id] = profile;
      });

      const grouped = {};

      rows.forEach((story) => {
        const authorId = story.user_id;
        if (!authorId) return;

        if (!grouped[authorId]) {
          const profile = profileMap[authorId];

          grouped[authorId] = {
            userId: authorId,
            name:
              profile?.display_name ||
              profile?.username ||
              'WorldLink Member',
            avatar: profile?.avatar_url || null,
            stories: [],
            latestStory: story,
          };
        }

        grouped[authorId].stories.push(story);
      });

      const storyGroups = Object.values(grouped);

      const own = storyGroups.find(
        (group) => group.userId === userId
      );

      setMyStory(own || null);

      setStories(
        storyGroups.filter((group) => group.userId !== userId && !mutedStoryUserIds.includes(group.userId))
      );
    } catch (error) {
      console.log('Stories loading error:', error.message);
    } finally {
      setStoriesLoading(false);
    }
  }, [mutedStoryUserIds]);

  const loadHome = useCallback(async () => {
    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;

      const user = authData?.user;

      if (!user) {
        setPosts([]);
        setStories([]);
        setMyStory(null);
        return;
      }

      setCurrentUserId(user.id);

      const { data: profile } = await supabase
        .from('profiles')
        .select('display_name,username,avatar_url')
        .eq('id', user.id)
        .maybeSingle();

      setUsername(
        profile?.display_name ||
        profile?.username ||
        user.user_metadata?.display_name ||
        user.user_metadata?.username ||
        user.email?.split('@')[0] ||
        'Explorer'
      );

      setMyAvatar(profile?.avatar_url || null);
      const { count: unreadCount, error: unreadError } = await supabase.from('notifications').select('id', { count: 'exact', head: true }).eq('recipient_id', user.id).eq('is_read', false);
      if (unreadError) console.log('Notification badge error:', unreadError.message);
      setUnreadNotifications(unreadCount || 0);

      await loadStories(user.id);

      const { data: postRows, error: postError } = await supabase
        .from('posts')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(50);

      if (postError) throw postError;

      const rows = postRows || [];
      const ids = rows.map((post) => post.id);

      const authorIds = [
        ...new Set(
          rows
            .map((post) => post.author_id || post.user_id)
            .filter(Boolean)
        ),
      ];

      if (!ids.length) {
        setPosts([]);
        return;
      }

      const [
        likesResult,
        commentsResult,
        repostsResult,
        savedResult,
        profilesResult,
        followingResult,
      ] = await Promise.all([
        supabase.from('likes')
          .select('post_id,user_id')
          .in('post_id', ids),

        supabase.from('comments')
          .select('post_id')
          .in('post_id', ids),

        supabase.from('reposts')
          .select('post_id,user_id')
          .in('post_id', ids),

        supabase.from('saved_posts')
          .select('post_id,user_id')
          .eq('user_id', user.id)
          .in('post_id', ids),

        authorIds.length
          ? supabase.from('profiles')
              .select('id,display_name,username,avatar_url')
              .in('id', authorIds)
          : Promise.resolve({ data: [], error: null }),

        supabase.from('follows')
          .select('following_id')
          .eq('follower_id', user.id)
          .in('following_id', authorIds),
      ]);

      const errors = [
        likesResult.error,
        commentsResult.error,
        repostsResult.error,
        savedResult.error,
        profilesResult.error,
        followingResult.error,
      ].filter(Boolean);

      if (errors.length) throw errors[0];

      const likes = likesResult.data || [];
      const commentRows = commentsResult.data || [];
      const reposts = repostsResult.data || [];
      const saved = savedResult.data || [];
      const profiles = profilesResult.data || [];
      const followingIds = new Set(
        (followingResult.data || []).map((item) => item.following_id)
      );

      const profileMap = {};

      profiles.forEach((profile) => {
        profileMap[profile.id] = profile;
      });

      const enrichedPosts = rows.map((post) => {
        const authorId = post.author_id || post.user_id;
        const author = profileMap[authorId];

        const postLikes = likes.filter(
          (item) => String(item.post_id) === String(post.id)
        );

        return {
          ...post,
          displayAuthor:
            author?.display_name ||
            author?.username ||
            post.author_name ||
            'WorldLink Member',
          avatarUrl: author?.avatar_url || null,
          isFollowing: followingIds.has(authorId),
          likeCount: postLikes.length,
          commentCount: commentRows.filter(
            (item) => String(item.post_id) === String(post.id)
          ).length,
          repostCount: reposts.filter(
            (item) => String(item.post_id) === String(post.id)
          ).length,
          liked: postLikes.some(
            (item) => item.user_id === user.id
          ),
          reposted: reposts.some(
            (item) =>
              String(item.post_id) === String(post.id) &&
              item.user_id === user.id
          ),
          saved: saved.some(
            (item) => String(item.post_id) === String(post.id)
          ),
        };
      });

      setPosts(enrichedPosts);
    } catch (error) {
      console.log('WorldLink feed error:', error.message);
      Alert.alert('Feed error', error.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [loadStories]);

  useEffect(() => {
    loadHome();

    const channel = supabase
      .channel('worldlink-home-feed')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'posts' },
        () => loadHome()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'likes' },
        () => loadHome()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'comments' },
        () => loadHome()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'reposts' },
        () => loadHome()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'stories' },
        () => loadHome()
      )
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notifications' }, () => loadHome())
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadHome]);

  const timeAgo = (date) => {
    if (!date) return '';

    const seconds = Math.floor(
      (Date.now() - new Date(date).getTime()) / 1000
    );

    if (seconds < 60) return 'Just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;

    return new Date(date).toLocaleDateString();
  };

  const updatePost = (postId, changes) => {
    setPosts((previous) =>
      previous.map((post) =>
        String(post.id) === String(postId)
          ? { ...post, ...changes }
          : post
      )
    );
  };

  const toggleFollow = async (post) => {
    const targetUserId = post.author_id || post.user_id;
    if (!currentUserId || !targetUserId || targetUserId === currentUserId) return;

    const wasFollowing = !!post.isFollowing;
    setPosts((previous) => previous.map((item) =>
      (item.author_id || item.user_id) === targetUserId
        ? { ...item, isFollowing: !wasFollowing, followBusy: true }
        : item
    ));

    try {
      if (wasFollowing) {
        const { error } = await supabase
          .from('follows')
          .delete()
          .eq('follower_id', currentUserId)
          .eq('following_id', targetUserId);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('follows')
          .insert({
            follower_id: currentUserId,
            following_id: targetUserId,
          });
        if (error) throw error;
      }

      setPosts((previous) => previous.map((item) =>
        (item.author_id || item.user_id) === targetUserId
          ? { ...item, followBusy: false }
          : item
      ));
    } catch (error) {
      setPosts((previous) => previous.map((item) =>
        (item.author_id || item.user_id) === targetUserId
          ? { ...item, isFollowing: wasFollowing, followBusy: false }
          : item
      ));
      Alert.alert('Follow failed', error.message || 'Please try again.');
    }
  };

  const toggleLike = async (post) => {
    if (!currentUserId) return;

    const wasLiked = post.liked;

    updatePost(post.id, {
      liked: !wasLiked,
      likeCount: Math.max(
        0,
        post.likeCount + (wasLiked ? -1 : 1)
      ),
    });

    try {
      if (wasLiked) {
        const { error } = await supabase
          .from('likes')
          .delete()
          .eq('post_id', post.id)
          .eq('user_id', currentUserId);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('likes')
          .insert({
            post_id: post.id,
            user_id: currentUserId,
          });

        if (error) throw error;
      }

      loadHome();
    } catch (error) {
      updatePost(post.id, {
        liked: wasLiked,
        likeCount: post.likeCount,
      });
      Alert.alert('Like failed', error.message);
    }
  };

  const toggleRepost = async (post) => {
    if (!currentUserId) return;

    try {
      if (post.reposted) {
        const { error } = await supabase
          .from('reposts')
          .delete()
          .eq('post_id', post.id)
          .eq('user_id', currentUserId);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('reposts')
          .insert({
            post_id: post.id,
            user_id: currentUserId,
          });

        if (error) throw error;
      }

      await loadHome();
    } catch (error) {
      Alert.alert('Repost failed', error.message);
    }
  };

  const toggleSave = async (post) => {
    if (!currentUserId) return;

    try {
      if (post.saved) {
        const { error } = await supabase
          .from('saved_posts')
          .delete()
          .eq('post_id', post.id)
          .eq('user_id', currentUserId);

        if (error) throw error;
      } else {
        const { error } = await supabase
          .from('saved_posts')
          .insert({
            post_id: post.id,
            user_id: currentUserId,
          });

        if (error) throw error;
      }

      await loadHome();
    } catch (error) {
      Alert.alert('Save failed', error.message);
    }
  };

  const openComments = async (post) => {
    setSelectedPost(post);
    setCommentModal(true);
    setComments([]);

    try {
      const { data, error } = await supabase
        .from('comments')
        .select('id,post_id,user_id,body,created_at')
        .eq('post_id', post.id)
        .order('created_at', { ascending: true });

      if (error) throw error;

      setComments(data || []);
    } catch (error) {
      Alert.alert('Comments error', error.message);
    }
  };

  const sendComment = async () => {
    const body = commentText.trim();

    if (!body || !selectedPost || !currentUserId) return;

    if (body.length > 2000) {
      Alert.alert(
        'Comment too long',
        'Comments must be under 2,000 characters.'
      );
      return;
    }

    setCommentLoading(true);

    try {
      const { data, error } = await supabase
        .from('comments')
        .insert({
          post_id: selectedPost.id,
          user_id: currentUserId,
          body,
        })
        .select('id,post_id,user_id,body,created_at')
        .single();

      if (error) throw error;

      setComments((previous) => [...previous, data]);
      setCommentText('');
      loadHome();
    } catch (error) {
      Alert.alert('Comment failed', error.message);
    } finally {
      setCommentLoading(false);
    }
  };

  const sharePost = async (post) => {
    try {
      const body = post.body || post.caption || '';
      const link = `worldlink://post/${post.id}`;

      await Share.share({
        message: `${body}\n\nView this WorldLink post: ${link}`,
      });
    } catch (error) {
      Alert.alert('Share failed', error.message);
    }
  };

  const chooseReportReason = (post) => {
    setReportingPost(post);
    setReportReason('spam');
    setReportDetails('');
    setReportModalVisible(true);
  };

  const submitPostReport = async () => {
    if (!currentUserId || !reportingPost || reportSubmitting) return;
    setReportSubmitting(true);
    try {
      const { error } = await supabase.from('content_reports').insert({
        reporter_id: currentUserId,
        post_id: reportingPost.id,
        reason: reportReason,
        details: reportDetails.trim() || null,
      });
      if (error) throw error;
      setReportModalVisible(false);
      setReportingPost(null);
      Alert.alert('Report submitted', 'Thank you. WorldLink has received your report for review.');
    } catch (error) {
      Alert.alert('Could not submit report', error.message || 'Please try again later.');
    } finally {
      setReportSubmitting(false);
    }
  };

  const copyPostLink = async (post) => {
    try {
      const link = `worldlink://post/${post.id}`;
      await Clipboard.setStringAsync(link);

      Alert.alert(
        'Copied',
        'The WorldLink post reference has been copied. Opening it from another device requires app deep-link support.'
      );
    } catch (error) {
      Alert.alert('Copy failed', error.message);
    }
  };

  const deletePost = (post) => {
    const ownerId = post.author_id || post.user_id;
    if (!currentUserId || ownerId !== currentUserId) {
      Alert.alert('Not allowed', 'You can only delete your own posts.');
      return;
    }

    Alert.alert(
      'Delete post?',
      'This post will be removed from WorldLink. This action cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              let request = supabase.from('posts').delete().eq('id', post.id);
              request = request.eq(post.author_id ? 'author_id' : 'user_id', currentUserId);
              const { error } = await request;
              if (error) throw error;
              setPosts((previous) => previous.filter((item) => String(item.id) !== String(post.id)));
              Alert.alert('Post deleted', 'Your post has been deleted.');
            } catch (error) {
              Alert.alert('Delete failed', error.message || 'Please try again.');
            }
          },
        },
      ]
    );
  };

  // Open stories directly over the Home feed; the legacy Stories route stays empty.
  const openStory = (group, story) => {
    if (!story) return;
    setSelectedStory({
      ...story,
      storyOwnerName: group?.name || 'WorldLink Member',
      storyOwnerAvatar: group?.avatar || null,
      storyOwnerId: group?.userId || story.user_id,
    });
    setStoryOptionsVisible(false);
    setStoryViewerVisible(true);
  };

  const openStoryOptions = () => {
    if (selectedStory) setStoryOptionsVisible(true);
  };

  const reportSelectedStory = async () => {
    if (!selectedStory?.id || !currentUserId) return;
    setStoryOptionsVisible(false);
    try {
      const { error } = await supabase.from('worldlink_story_reports').insert({
        reporter_id: currentUserId,
        story_id: selectedStory.id,
        reported_user_id: selectedStory.storyOwnerId || selectedStory.user_id,
        reason: 'inappropriate',
      });
      if (error) throw error;
      Alert.alert('Report submitted', 'WorldLink has received this story report.');
    } catch (error) {
      Alert.alert('Report failed', error.message || 'Please try again.');
    }
  };

  const muteSelectedStory = () => {
    const mutedId = selectedStory?.storyOwnerId || selectedStory?.user_id;
    if (!mutedId) return;
    setMutedStoryUserIds(previous => previous.includes(mutedId) ? previous : [...previous, mutedId]);
    setStories(previous => previous.filter(group => group.userId !== mutedId));
    setStoryOptionsVisible(false);
    setStoryViewerVisible(false);
    Alert.alert('Story muted', 'You will no longer see this member’s stories in this session.');
  };

  const openMyStory = () => {
    if (myStory?.stories?.length) {
      openStory(myStory, myStory.stories[0]);
    } else {
      openScreen('Stories', { create: true });
    }
  };

  // INSTAGRAM-STYLE STORY ITEM
  const renderStoryItem = (group, isMine = false) => {
    const avatar = isMine ? myAvatar : group?.avatar;
    const name = isMine ? 'Your Story' : group.name;
    const story = group?.stories?.[0];

    return (
      <TouchableOpacity
        key={isMine ? 'my-story' : group.userId}
        activeOpacity={0.8}
        style={styles.storyItem}
        onPress={() => {
          if (isMine) {
            openMyStory();
          } else {
            openStory(group, story);
          }
        }}
      >
        <View style={styles.storyRingOuter}>
          {isMine && !myStory ? (
            <View style={styles.addStoryCircle}>
              {avatar ? (
                <Image
                  source={{ uri: avatar }}
                  style={styles.storyAvatar}
                />
              ) : (
                <Ionicons
                  name="person"
                  size={31}
                  color="#B9A9E9"
                />
              )}
            </View>
          ) : (
            <LinearGradient
              colors={STORY_GRADIENT}
              start={{ x: 0, y: 0 }}
              end={{ x: 1, y: 1 }}
              style={styles.storyGradientRing}
            >
              <View style={styles.storyInner}>
                {avatar ? (
                  <Image
                    source={{ uri: avatar }}
                    style={styles.storyAvatar}
                  />
                ) : (
                  <View style={styles.storyAvatarFallback}>
                    <Ionicons
                      name="person"
                      size={30}
                      color="#FFFFFF"
                    />
                  </View>
                )}
              </View>
            </LinearGradient>
          )}

          {isMine && (
            <View style={styles.addStoryBadge}>
              <Ionicons name="add" size={17} color="#fff" />
            </View>
          )}
        </View>

        <Text
          style={[
            styles.storyName,
            isMine && styles.myStoryName,
          ]}
          numberOfLines={1}
        >
          {name}
        </Text>
      </TouchableOpacity>
    );
  };

  const features = [
    {
      title: 'Stories',
      subtitle: 'Moments',
      icon: 'add-circle',
      colors: ['#FF4D8D', '#FF8A42'],
      screen: 'Stories',
    },
    {
      title: 'Reels',
      subtitle: 'Discover videos',
      icon: 'play-circle',
      colors: ['#754BFF', '#C34BFF'],
      screen: 'Reels',
    },
    {
      title: 'Messages',
      subtitle: 'Connect',
      icon: 'chatbubble-ellipses',
      colors: ['#00BFA6', '#00A5E8'],
      screen: 'Messages',
    },
    {
      title: 'Explore',
      subtitle: 'Discover more',
      icon: 'compass',
      colors: ['#FF9D24', '#F04E65'],
      screen: 'Discover',
    },
    {
      title: 'AI Instants',
      subtitle: 'Your activity',
      icon: 'sparkles',
      colors: ['#4C55D9', '#B04DFF'],
      screen: 'Activity',
    },
    {
      title: 'Ask AI',
      subtitle: 'AI assistant',
      icon: 'chatbox-ellipses',
      colors: ['#0D9DAD', '#3977D8'],
      screen: 'Activity',
    },
  ];

  const renderPost = (post) => {
    const body = post.body || post.caption || '';
    const mediaUrl = post.media_url;
    const isVideo = post.media_type === 'video';

    return (
      <View key={post.id} style={styles.postCard}>
        <View style={styles.postHeader}>
          <TouchableOpacity activeOpacity={0.8} onPress={() => openScreen('MemberProfile', { userId: post.author_id || post.user_id })} accessibilityRole="button" accessibilityLabel={`View ${post.displayAuthor}'s profile`}>
            {(post.avatarUrl || ((post.author_id || post.user_id) === (appCurrentUserId || currentUserId) ? (profileAvatarUrl || myAvatar) : null)) ? (
              <Image source={{ uri: post.avatarUrl || profileAvatarUrl || myAvatar }} style={styles.postAvatar} />
            ) : (
              <LinearGradient colors={['#FF6688', '#8656FF', '#24C8C8']} style={styles.postAvatar}><Ionicons name="person" size={22} color="#fff" /></LinearGradient>
            )}
          </TouchableOpacity>
          <TouchableOpacity style={{ flex: 1 }} activeOpacity={0.8} onPress={() => openScreen('MemberProfile', { userId: post.author_id || post.user_id })}>
            <Text style={styles.authorName}>
              {post.displayAuthor}
            </Text>
            <Text style={styles.postTime}>
              {timeAgo(post.created_at)}
              {post.location ? ` · ${post.location}` : ''}
            </Text>
          </TouchableOpacity>

          {(post.author_id || post.user_id) !== currentUserId && (
            <TouchableOpacity
              accessibilityRole="button"
              accessibilityLabel={post.isFollowing ? 'Unfollow user' : 'Follow user'}
              disabled={!!post.followBusy}
              onPress={() => toggleFollow(post)}
              style={[
                styles.followButton,
                post.isFollowing && styles.followingButton,
                post.followBusy && { opacity: 0.6 },
              ]}
            >
              {post.followBusy ? (
                <ActivityIndicator size="small" color="#FFFFFF" />
              ) : (
                <Text style={[
                  styles.followButtonText,
                  post.isFollowing && styles.followingButtonText,
                ]}>
                  {post.isFollowing ? 'Following' : 'Follow'}
                </Text>
              )}
            </TouchableOpacity>
          )}

          <TouchableOpacity
            accessibilityRole="button"
            accessibilityLabel="Post options"
            onPress={() => {
              setMenuPost(post);
              setPostMenuVisible(true);
            }}
            style={{ padding: 6 }}
          >
            <View style={styles.postMenuTwoLines}>
              <View style={styles.postMenuLine} />
              <View style={[styles.postMenuLine, styles.postMenuLineShort]} />
            </View>
          </TouchableOpacity>
        </View>

        {!!body && (
          <Text style={styles.postBody}>{body}</Text>
        )}

        {!!mediaUrl && !isVideo && <View style={styles.postMediaWrap}><Image source={{ uri: mediaUrl }} style={styles.postMedia} resizeMode="cover" />{!!post.audio_url && <FeedPostAudio key={`post-audio-${post.id}-${post.audio_url}`} audioUrl={post.audio_url} audioName={post.audio_name} compact />}</View>}
        {!!mediaUrl && isVideo && <View style={styles.postMediaWrap}><FeedPostVideo key={post.id} videoUrl={mediaUrl} />{!!post.audio_url && <FeedPostAudio key={`post-audio-${post.id}-${post.audio_url}`} audioUrl={post.audio_url} audioName={post.audio_name} compact />}</View>}
        {!!post.audio_url && !mediaUrl && <FeedPostAudio key={`post-audio-${post.id}-${post.audio_url}`} audioUrl={post.audio_url} audioName={post.audio_name} />}

        <View style={styles.engagementCounts}>
          <Text style={styles.countText}>
            {post.likeCount} likes
          </Text>
          <Text style={styles.countText}>
            {post.commentCount} comments · {post.repostCount} reposts
          </Text>
        </View>

        <View style={styles.postActions}>
          <TouchableOpacity
            style={styles.postAction}
            onPress={() => toggleLike(post)}
          >
            <Ionicons
              name={post.liked ? 'heart' : 'heart-outline'}
              size={22}
              color={post.liked ? COLORS.pink : '#C5BEDA'}
            />
            <Text
              style={[
                styles.actionText,
                post.liked && { color: COLORS.pink },
              ]}
            >
              Like
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.postAction}
            onPress={() => openComments(post)}
          >
            <Ionicons
              name="chatbubble-outline"
              size={21}
              color={COLORS.purple}
            />
            <Text style={styles.actionText}>Comment</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.postAction}
            onPress={() => toggleRepost(post)}
          >
            <Ionicons
              name="repeat-outline"
              size={22}
              color={post.reposted ? COLORS.teal : '#C5BEDA'}
            />
            <Text style={styles.actionText}>Repost</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.iconAction}
            onPress={() => toggleSave(post)}
          >
            <Ionicons
              name={post.saved ? 'bookmark' : 'bookmark-outline'}
              size={22}
              color={post.saved ? COLORS.purple : '#C5BEDA'}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.iconAction}
            onPress={() => sharePost(post)}
          >
            <Ionicons
              name="share-social-outline"
              size={21}
              color={COLORS.teal}
            />
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.iconAction}
            onPress={() => copyPostLink(post)}
          >
            <Ionicons
              name="copy-outline"
              size={20}
              color="#C5BEDA"
            />
          </TouchableOpacity>
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar
        barStyle="light-content"
        backgroundColor="#100B2D"
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadHome();
            }}
            tintColor="#fff"
          />
        }
      >
        <View style={styles.instagramTopBar}>
          <View style={styles.leftHeaderActions}>
            <TouchableOpacity onPress={() => openScreen('Create')} accessibilityRole="button" accessibilityLabel="Create post" style={styles.instagramCreateButton}>
              <Ionicons name="add" size={29} color="#FFFFFF" />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => openScreen('LinkAI')} accessibilityRole="button" accessibilityLabel="Open Link AI assistant" style={styles.linkAiButton}>
              <LinearGradient colors={['#38D6D0', '#397BFF', '#985BFF']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.linkAiMark}>
                <Ionicons name="git-network" size={19} color="#FFFFFF" />
                <View style={styles.linkAiSparkle}><Ionicons name="sparkles" size={10} color="#FFFFFF" /></View>
              </LinearGradient>
            </TouchableOpacity>
          </View>
          <View style={styles.brandDropdownAnchor}>
            <TouchableOpacity style={styles.instagramBrandGroup} onPress={() => setFeedModeMenuVisible(value => !value)} accessibilityRole="button">
              <Text style={styles.instagramWordmark}>WorldLink</Text><Ionicons name="chevron-down" size={20} color="#FFFFFF" />
            </TouchableOpacity>
            {feedModeMenuVisible && <View style={styles.feedModeMenu}>
              <TouchableOpacity style={styles.feedModeOption} onPress={() => { setFeedMode('following'); setFeedModeMenuVisible(false); }}><Ionicons name="people-outline" size={23} color="#FFFFFF" /><Text style={styles.feedModeOptionText}>Following</Text>{feedMode === 'following' && <Ionicons name="checkmark" size={18} color="#9B7CFF" />}</TouchableOpacity>
              <TouchableOpacity style={styles.feedModeOption} onPress={() => { setFeedMode('favourites'); setFeedModeMenuVisible(false); }}><Ionicons name="star-outline" size={23} color="#FFFFFF" /><Text style={styles.feedModeOptionText}>Favourites</Text>{feedMode === 'favourites' && <Ionicons name="checkmark" size={18} color="#9B7CFF" />}</TouchableOpacity>
              <TouchableOpacity style={styles.feedModeOption} onPress={() => { setFeedMode('all'); setFeedModeMenuVisible(false); }}><Ionicons name="globe-outline" size={23} color="#FFFFFF" /><Text style={styles.feedModeOptionText}>For you</Text>{feedMode === 'all' && <Ionicons name="checkmark" size={18} color="#9B7CFF" />}</TouchableOpacity>
            </View>}
          </View>
          <View style={styles.instagramTopActions}>
            <TouchableOpacity onPress={() => openScreen('Notifications')} accessibilityLabel="Notifications" style={styles.notificationBellButton}>
              <Ionicons name="heart-outline" size={27} color="#FFFFFF" />
              {unreadNotifications > 0 && <View style={styles.notificationRedDot} />}
            </TouchableOpacity>
          </View>
        </View>

        {/* INSTAGRAM-STYLE HORIZONTAL STORIES */}
        <View style={styles.storiesSection}>
          {storiesLoading ? (
            <View style={styles.storiesLoading}>
              <ActivityIndicator
                size="small"
                color={COLORS.purple}
              />
              <Text style={styles.storiesLoadingText}>
                Loading stories...
              </Text>
            </View>
          ) : (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.storiesScroll}
              decelerationRate="fast"
            >
              {renderStoryItem(myStory, true)}

              {stories.map((group) =>
                renderStoryItem(group, false)
              )}

              {stories.length === 0 && !myStory && (
                <View style={styles.noStoriesHint}>
                  <Text style={styles.noStoriesText}>
                    Be the first to share a moment.
                  </Text>
                </View>
              )}
            </ScrollView>
          )}
        </View>

        <View style={styles.feedSection}>
          <View style={styles.feedHeading}>
            <View>
              <Text style={styles.sectionTitle}>
                Community Feed
              </Text>
              <Text style={styles.sectionSubtitle}>
                Posts shared by WorldLink members
              </Text>
            </View>

            <TouchableOpacity onPress={loadHome}>
              <Ionicons
                name="refresh"
                size={23}
                color={COLORS.purple}
              />
            </TouchableOpacity>
          </View>

          {loading ? (
            <ActivityIndicator
              size="large"
              color={COLORS.purple}
              style={{ marginTop: 35 }}
            />
          ) : (feedMode === 'following' ? posts.filter(post => post.isFollowing) : feedMode === 'favourites' ? posts.filter(post => post.saved) : posts).length === 0 ? (
            <View style={styles.emptyFeed}>
              <Ionicons
                name="planet-outline"
                size={48}
                color={COLORS.purple}
              />
              <Text style={styles.emptyTitle}>
                Your community starts here
              </Text>
              <Text style={styles.emptyDescription}>
                Share something and let other members see it in their feeds.
              </Text>
              <TouchableOpacity
                style={styles.emptyButton}
                onPress={() => openScreen('Create')}
              >
                <Text style={styles.emptyButtonText}>
                  Create your first post
                </Text>
              </TouchableOpacity>
            </View>
          ) : (
            (feedMode === 'following' ? posts.filter(post => post.isFollowing) : feedMode === 'favourites' ? posts.filter(post => post.saved) : posts).map(renderPost)
          )}
        </View>

        <View style={styles.footer}>
          <LinearGradient
            colors={['#FF6688', '#8956FF', '#21BFC9']}
            style={styles.footerLine}
          />
          <Text style={styles.footerBrand}>WORLDLINK</Text>
          <Text style={styles.footerText}>
            Bringing your world together.
          </Text>
        </View>
      </ScrollView>

      <Modal
        visible={commentModal}
        animationType="slide"
        transparent
        onRequestClose={() => setCommentModal(false)}
      >
        <KeyboardAvoidingView
          style={styles.modalBackdrop}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <View style={styles.commentSheet}>
            <View style={styles.commentHeader}>
              <Text style={styles.commentTitle}>Comments</Text>
              <TouchableOpacity
                onPress={() => setCommentModal(false)}
              >
                <Ionicons name="close" size={25} color="#fff" />
              </TouchableOpacity>
            </View>

            <ScrollView style={styles.commentList}>
              {comments.length === 0 ? (
                <Text style={styles.noComments}>
                  No comments yet. Start the conversation.
                </Text>
              ) : (
                comments.map((comment) => (
                  <View
                    key={comment.id}
                    style={styles.commentItem}
                  >
                    <View style={styles.commentAvatar}>
                      <Ionicons
                        name="person"
                        size={16}
                        color="#fff"
                      />
                    </View>

                    <View style={{ flex: 1 }}>
                      <Text style={styles.commentAuthor}>
                        {comment.user_id === currentUserId
                          ? 'You'
                          : 'WorldLink member'}
                      </Text>
                      <Text style={styles.commentBody}>
                        {comment.body}
                      </Text>
                      <Text style={styles.commentTime}>
                        {timeAgo(comment.created_at)}
                      </Text>
                    </View>
                  </View>
                ))
              )}
            </ScrollView>

            <View style={styles.commentInputRow}>
              <TextInput
                style={styles.commentInput}
                placeholder="Write a comment..."
                placeholderTextColor="#9992B5"
                value={commentText}
                onChangeText={setCommentText}
                maxLength={2000}
                multiline
              />

              <TouchableOpacity
                style={styles.sendButton}
                onPress={sendComment}
                disabled={
                  commentLoading || !commentText.trim()
                }
              >
                {commentLoading ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Ionicons
                    name="send"
                    size={20}
                    color="#fff"
                  />
                )}
              </TouchableOpacity>
            </View>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={postMenuVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setPostMenuVisible(false)}
      >
        <TouchableOpacity
          activeOpacity={1}
          style={styles.postMenuBackdrop}
          onPress={() => setPostMenuVisible(false)}
        >
          <TouchableOpacity activeOpacity={1} style={styles.postMenuSheet} onPress={() => {}}>
            <View style={styles.postMenuHandle} />
            {!!menuPost && (
              <>
                <TouchableOpacity
                  style={styles.postMenuRow}
                  onPress={() => {
                    const p = menuPost;
                    setPostMenuVisible(false);
                    Alert.alert(
                      'Why you’re seeing this',
                      'This post appears in your WorldLink feed because it was shared by a member or account you may discover through the community feed.'
                    );
                  }}
                >
                  <Ionicons name="information-circle-outline" size={27} color="#FFFFFF" />
                  <Text style={styles.postMenuRowText}>Why you’re seeing this</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.postMenuRow}
                  onPress={() => {
                    const id = menuPost.id;
                    setPosts((previous) => previous.map((item) =>
                      String(item.id) === String(id) ? { ...item, interested: true } : item
                    ));
                    setPostMenuVisible(false);
                    Alert.alert('Thanks for your feedback', 'We’ll use this choice to improve your feed during this session.');
                  }}
                >
                  <Ionicons name="checkmark-circle-outline" size={27} color="#FFFFFF" />
                  <Text style={styles.postMenuRowText}>
                    {menuPost.interested ? 'Interested' : 'Interested'}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.postMenuRow}
                  onPress={() => {
                    const id = menuPost.id;
                    setPosts((previous) => previous.filter((item) => String(item.id) !== String(id)));
                    setPostMenuVisible(false);
                  }}
                >
                  <Ionicons name="close-circle-outline" size={27} color="#FFFFFF" />
                  <Text style={styles.postMenuRowText}>Not interested</Text>
                </TouchableOpacity>
                {((menuPost.author_id || menuPost.user_id) === currentUserId) ? (
                  <TouchableOpacity
                    style={styles.postMenuRow}
                    onPress={() => { const p = menuPost; setPostMenuVisible(false); deletePost(p); }}
                  >
                    <Ionicons name="trash-outline" size={25} color="#F07891" />
                    <Text style={[styles.postMenuRowText, { color: '#F07891' }]}>Delete post</Text>
                  </TouchableOpacity>
                ) : (
                  <TouchableOpacity
                    style={styles.postMenuRow}
                    onPress={() => { const p = menuPost; setPostMenuVisible(false); chooseReportReason(p); }}
                  >
                    <Ionicons name="alert-circle-outline" size={27} color="#F07891" />
                    <Text style={[styles.postMenuRowText, { color: '#F07891' }]}>Report</Text>
                  </TouchableOpacity>
                )}
              </>
            )}
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>

      <Modal
        visible={reportModalVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setReportModalVisible(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.reportSheet}>
            <View style={styles.commentHeader}>
              <Text style={styles.commentTitle}>Report post</Text>
              <TouchableOpacity onPress={() => setReportModalVisible(false)}>
                <Ionicons name="close" size={25} color="#fff" />
              </TouchableOpacity>
            </View>
            <Text style={styles.reportPrompt}>Tell us what is wrong with this post.</Text>
            {[
              ['spam', 'Spam'],
              ['harassment', 'Harassment or bullying'],
              ['hate_or_abuse', 'Hate or abuse'],
              ['violence_or_dangerous_content', 'Violence or dangerous content'],
              ['sexual_or_exploitative_content', 'Sexual or exploitative content'],
              ['scam_or_impersonation', 'Scam or impersonation'],
              ['privacy_violation', 'Privacy violation'],
              ['other', 'Other'],
            ].map(([value, label]) => (
              <TouchableOpacity
                key={value}
                style={styles.reportReasonRow}
                onPress={() => setReportReason(value)}
              >
                <Ionicons
                  name={reportReason === value ? 'radio-button-on' : 'radio-button-off'}
                  size={20}
                  color={reportReason === value ? COLORS.purple : COLORS.muted}
                />
                <Text style={styles.reportReasonText}>{label}</Text>
              </TouchableOpacity>
            ))}
            <TextInput
              style={styles.reportDetails}
              value={reportDetails}
              onChangeText={setReportDetails}
              placeholder="Additional details (optional)"
              placeholderTextColor={COLORS.muted}
              multiline
              maxLength={1000}
            />
            <TouchableOpacity
              style={[styles.reportSubmitButton, reportSubmitting && { opacity: 0.6 }]}
              onPress={submitPostReport}
              disabled={reportSubmitting}
            >
              {reportSubmitting ? (
                <ActivityIndicator color="#fff" />
              ) : (
                <Text style={styles.reportSubmitText}>Submit report</Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
      <Modal
        visible={storyViewerVisible}
        animationType="fade"
        onRequestClose={() => setStoryViewerVisible(false)}
        statusBarTranslucent
      >
        <View style={{ flex: 1, backgroundColor: '#000', justifyContent: 'center' }}>
          {selectedStory?.media_type === 'video' ? (
            <StoryFeedVideo uri={selectedStory.media_url} />
          ) : selectedStory?.media_url ? (
            <Image source={{ uri: selectedStory.media_url }} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
          ) : null}
          {selectedStory?.editor_data?.filter && selectedStory.editor_data.filter !== 'none' && <View pointerEvents="none" style={[StyleSheet.absoluteFillObject, { backgroundColor: ({ warm: 'rgba(255,145,65,0.20)', cool: 'rgba(55,135,255,0.18)', mono: 'rgba(25,25,25,0.38)', fade: 'rgba(255,255,255,0.25)' })[selectedStory.editor_data.filter] || 'transparent' }]} />}
          {!!selectedStory?.editor_data?.strokes?.length && <View pointerEvents="none" style={StyleSheet.absoluteFillObject}>{selectedStory.editor_data.strokes.map((stroke, strokeIndex) => stroke.points.slice(1).map((point, pointIndex) => { const previous = stroke.points[pointIndex]; const dx = point.x - previous.x; const dy = point.y - previous.y; const length = Math.sqrt(dx * dx + dy * dy); const angle = Math.atan2(dy, dx) * 180 / Math.PI; return <View key={`${strokeIndex}-${pointIndex}`} style={{ position: 'absolute', left: previous.x, top: previous.y, width: length, height: 4, borderRadius: 3, backgroundColor: stroke.color, transform: [{ rotate: `${angle}deg` }], transformOrigin: 'left center' }} />; }))}</View>}
          <View style={styles.storyProgressTrack}>
            <View style={styles.storyProgressFill} />
          </View>
          {!!selectedStory?.editor_data?.textOverlay && <Text style={{ position: 'absolute', top: '42%', left: 20, right: 20, color: '#FFFFFF', textAlign: 'center', fontSize: 27, fontWeight: '900', textShadowColor: '#000', textShadowRadius: 8 }}>{selectedStory.editor_data.textOverlay}</Text>}
          {!!selectedStory?.editor_data?.sticker && <Text style={{ position: 'absolute', top: '20%', alignSelf: 'center', fontSize: 42 }}>{selectedStory.editor_data.sticker}</Text>}
          {!!selectedStory?.caption && (
            <View style={{ position: 'absolute', bottom: 48, left: 20, right: 20 }}>
              <Text style={{ color: '#fff', textAlign: 'center', fontSize: 16, fontWeight: '600' }}>{selectedStory.caption}</Text>
            </View>
          )}
          {!!selectedStory?.music_title && (
            <View style={{ position: 'absolute', bottom: selectedStory?.caption ? 100 : 42, left: 20, right: 20, alignSelf: 'center', maxWidth: 310, flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(15, 18, 30, 0.88)', borderRadius: 13, padding: 9, borderWidth: 1, borderColor: 'rgba(255,255,255,0.18)' }}>
              {selectedStory.music_artwork_url ? <Image source={{ uri: selectedStory.music_artwork_url }} style={{ width: 38, height: 38, borderRadius: 7, marginRight: 9 }} /> : <Ionicons name="musical-notes" size={25} color="#fff" style={{ marginHorizontal: 8 }} />}
              <View style={{ flex: 1 }}>
                <Text numberOfLines={1} style={{ color: '#fff', fontSize: 12, fontWeight: '800' }}>{selectedStory.music_title}</Text>
                <Text numberOfLines={1} style={{ color: '#D5D9E5', fontSize: 10, marginTop: 2 }}>{selectedStory.music_artist || 'WorldLink music'}</Text>
              </View>
              <Ionicons name="musical-note" size={17} color="#FFFFFF" />
            </View>
          )}
          <View style={styles.storyViewerHeader}>
            <View style={styles.storyHeaderAvatar}>
              {selectedStory?.storyOwnerAvatar ? (
                <Image source={{ uri: selectedStory.storyOwnerAvatar }} style={{ width: 42, height: 42, borderRadius: 21 }} />
              ) : (
                <Ionicons name="person" size={22} color="#fff" />
              )}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.storyHeaderName}>{selectedStory?.storyOwnerName || 'WorldLink Member'}</Text>
              <Text style={styles.storyHeaderTime}>{selectedStory?.created_at ? timeAgo(selectedStory.created_at) : 'WorldLink story'}</Text>
            </View>
            {selectedStory?.user_id === currentUserId && <TouchableOpacity onPress={() => { setStoryOptionsVisible(false); setStoryViewerVisible(false); openScreen('Create', { initialType: 'Story', existingStory: selectedStory }); }} style={{ padding: 10 }}><Ionicons name="create-outline" size={23} color="#FFFFFF" /></TouchableOpacity>}
            <TouchableOpacity onPress={openStoryOptions} style={{ padding: 10 }}>
              <View style={styles.postMenuTwoLines}>
                <View style={styles.postMenuLine} />
                <View style={[styles.postMenuLine, styles.postMenuLineShort]} />
              </View>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => setStoryViewerVisible(false)} style={{ padding: 8 }}>
              <Ionicons name="close" size={25} color="#fff" />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      <Modal
        visible={storyOptionsVisible}
        transparent
        animationType="slide"
        onRequestClose={() => setStoryOptionsVisible(false)}
        statusBarTranslucent
      >
        <TouchableOpacity
          activeOpacity={1}
          style={styles.storyOptionsBackdrop}
          onPress={() => setStoryOptionsVisible(false)}
        >
          <TouchableOpacity activeOpacity={1} style={styles.storyOptionsSheet} onPress={() => {}}>
            <View style={styles.storyOptionsHandle} />
            <Text style={styles.storyOptionsTitle}>About this story</Text>
            <View style={styles.storyOptionsCard}>
              <TouchableOpacity style={styles.storyOptionRow} onPress={reportSelectedStory}>
                <Ionicons name="alert-circle-outline" size={34} color="#F5F7FA" />
                <Text style={styles.storyOptionText}>Report</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.storyOptionRow} onPress={muteSelectedStory}>
                <Ionicons name="notifications-off-outline" size={34} color="#F5F7FA" />
                <Text style={styles.storyOptionText}>Mute</Text>
              </TouchableOpacity>
            </View>
          </TouchableOpacity>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

function StoryFeedVideo({ uri }) {
  const player = useVideoPlayer({ uri }, instance => { instance.loop = true; instance.play(); });
  return <VideoView player={player} style={{ width: '100%', height: '100%' }} contentFit="contain" nativeControls />;
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#000000',
  },

  instagramTopBar: {
    minHeight: 58, paddingHorizontal: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    backgroundColor: '#000000', borderBottomWidth: 0.5, borderBottomColor: '#242424', zIndex: 20, elevation: 8,
  },
  brandDropdownAnchor: { position: 'relative', flex: 1, alignItems: 'center' },
  feedModeMenu: { position: 'absolute', zIndex: 50, elevation: 12, top: 39, left: '50%', marginLeft: -108, width: 216, backgroundColor: '#202126', borderRadius: 20, paddingVertical: 8, shadowColor: '#000', shadowOpacity: 0.35, shadowRadius: 12, shadowOffset: { width: 0, height: 6 } },
  feedModeOption: { minHeight: 58, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, gap: 16 },
  feedModeOptionText: { color: '#FFFFFF', fontSize: 16, fontWeight: '600', flex: 1 },
  notificationBellButton: { width: 34, height: 40, alignItems: 'center', justifyContent: 'center', position: 'relative' },
  notificationRedDot: { position: 'absolute', top: 3, right: 0, width: 10, height: 10, borderRadius: 5, backgroundColor: '#FF3040', borderWidth: 1.5, borderColor: '#000000' },
  legacyHeader: {
    minHeight: 54,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#000000',
    borderBottomWidth: 0.5,
    borderBottomColor: '#242424',
  },

  leftHeaderActions: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  linkAiButton: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  linkAiMark: { width: 31, height: 31, borderRadius: 11, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: '#FFFFFF55', shadowColor: '#6C83FF', shadowOpacity: 0.35, shadowRadius: 7, shadowOffset: { width: 0, height: 2 } },
  linkAiSparkle: { position: 'absolute', top: -4, right: -5, width: 15, height: 15, borderRadius: 8, backgroundColor: '#9B7CFF', borderWidth: 1.5, borderColor: '#000000', alignItems: 'center', justifyContent: 'center' },

  instagramBrandGroup: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },

  instagramCreateButton: { width: 40, height: 40, borderRadius: 20, backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center' },

  instagramWordmark: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '900',
    letterSpacing: -0.8,
  },

  instagramTopActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 19,
  },

  hero: {
    paddingTop: 20,
    paddingHorizontal: 20,
    paddingBottom: 35,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    overflow: 'hidden',
  },

  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  brand: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 2,
  },

  tagline: {
    color: '#C5B9FF',
    fontSize: 11,
    marginTop: 4,
  },

  headerActions: {
    flexDirection: 'row',
    gap: 9,
  },

  headerIcon: {
    width: 39,
    height: 39,
    borderRadius: 20,
    backgroundColor: '#FFFFFF20',
    justifyContent: 'center',
    alignItems: 'center',
  },

  welcomeArea: {
    marginTop: 42,
    zIndex: 2,
  },

  welcomeSmall: {
    color: '#FFD166',
    fontWeight: 'bold',
    letterSpacing: 2,
    fontSize: 11,
  },

  welcomeTitle: {
    color: '#fff',
    fontSize: 33,
    fontWeight: '900',
    marginTop: 10,
  },

  welcomeDescription: {
    color: '#E0D9FF',
    fontSize: 14,
    lineHeight: 23,
    marginTop: 9,
    maxWidth: 300,
  },

  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 10,
    paddingHorizontal: 17,
    paddingVertical: 13,
    borderRadius: 13,
    marginTop: 24,
  },

  createButtonText: {
    color: '#21123D',
    fontWeight: '900',
    fontSize: 14,
  },

  decorCircleOne: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 100,
    backgroundColor: '#9C6BFF25',
    right: -70,
    top: 120,
  },

  decorCircleTwo: {
    position: 'absolute',
    width: 100,
    height: 100,
    borderRadius: 60,
    backgroundColor: '#FF668820',
    right: 70,
    top: 35,
  },

  // STORIES DESIGN
  storiesSection: {
    paddingTop: 12,
    paddingBottom: 8,
    backgroundColor: '#000000',
  },

  storiesHeading: {
    paddingHorizontal: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },

  storiesTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '900',
  },

  storiesSubtitle: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
  },

  seeAllStories: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },

  seeAllText: {
    color: COLORS.purple,
    fontSize: 12,
    fontWeight: '700',
  },

  storiesScroll: {
    paddingHorizontal: 12,
    alignItems: 'flex-start',
    paddingBottom: 7,
  },

  storyItem: {
    width: 76,
    alignItems: 'center',
    marginRight: 8,
  },

  storyRingOuter: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },

  storyGradientRing: {
    width: 68,
    height: 68,
    borderRadius: 34,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 3,
  },

  storyInner: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: COLORS.background,
    padding: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },

  storyAvatar: {
    width: '100%',
    height: '100%',
    borderRadius: 30,
    backgroundColor: '#30284B',
  },

  storyAvatarFallback: {
    width: '100%',
    height: '100%',
    borderRadius: 30,
    backgroundColor: '#30284B',
    alignItems: 'center',
    justifyContent: 'center',
  },

  addStoryCircle: {
    width: 62,
    height: 62,
    borderRadius: 31,
    borderWidth: 1.5,
    borderColor: '#5C5279',
    backgroundColor: '#211B35',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 3,
  },

  addStoryBadge: {
    position: 'absolute',
    right: -1,
    bottom: -1,
    width: 23,
    height: 23,
    borderRadius: 12,
    backgroundColor: '#7653E8',
    borderWidth: 2,
    borderColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
  },

  storyName: {
    color: '#E8E3F5',
    fontSize: 10,
    marginTop: 7,
    maxWidth: 72,
    textAlign: 'center',
  },

  myStoryName: {
    color: '#fff',
    fontWeight: '700',
  },

  storiesLoading: {
    height: 85,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
  },

  storiesLoadingText: {
    color: COLORS.muted,
    fontSize: 11,
  },

  noStoriesHint: {
    justifyContent: 'center',
    paddingLeft: 8,
    height: 65,
  },

  noStoriesText: {
    color: COLORS.muted,
    fontSize: 11,
  },

  section: {
    paddingHorizontal: 17,
    paddingTop: 22,
  },

  sectionHeading: {
    marginBottom: 17,
  },

  sectionTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '900',
  },

  sectionSubtitle: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 5,
  },

  featureGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },

  featureWrapper: {
    width: '48%',
  },

  featureCard: {
    minHeight: 125,
    borderRadius: 18,
    padding: 15,
    justifyContent: 'center',
  },

  featureTitle: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '900',
    marginTop: 10,
  },

  featureSubtitle: {
    color: '#FFFFFFD9',
    fontSize: 11,
    marginTop: 3,
  },

  feedSection: {
    paddingHorizontal: 4,
    paddingTop: 24,
  },

  feedHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },

  postCard: {
    backgroundColor: '#000000',
    borderWidth: 0,
    borderRadius: 0,
    padding: 0,
    marginBottom: 16,
  },

  postHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },

  postAvatar: {
    width: 43,
    height: 43,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },

  authorName: { color: '#fff', fontSize: 15, fontWeight: '800' },

  followButton: {
    minWidth: 78,
    height: 34,
    paddingHorizontal: 14,
    borderRadius: 9,
    backgroundColor: '#28313A',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 2,
  },

  followButtonText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },

  followingButton: {
    backgroundColor: '#202328',
    borderWidth: 1,
    borderColor: '#454B52',
  },

  followingButtonText: {
    color: '#D4D7DA',
  },

  postTime: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 4,
  },

  postBody: {
    color: '#F0EDFA',
    fontSize: 14,
    lineHeight: 20,
    marginTop: 2,
    marginBottom: 8,
    paddingHorizontal: 12,
  },

  postMediaWrap: { width: '100%', position: 'relative' },
  postMedia: {
    width: '100%',
    aspectRatio: 0.8,
    marginTop: 2,
    backgroundColor: '#171717',
  },

  videoFrame: {
    width: '100%',
    aspectRatio: 0.8,
    marginTop: 2,
    overflow: 'hidden',
    backgroundColor: '#000',
  },

  postVideo: {
    width: '100%',
    height: '100%',
  },

  videoPlaybackOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    alignItems: 'center',
    justifyContent: 'center',
  },

  soundToggle: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    width: 42,
    height: 42,
    borderRadius: 22,
    backgroundColor: 'rgba(0,0,0,0.68)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
  },

  engagementCounts: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginTop: 10,
    paddingHorizontal: 12,
    paddingBottom: 8,
    borderBottomWidth: 0,
  },

  countText: {
    color: COLORS.muted,
    fontSize: 11,
  },

  postActions: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingTop: 5,
  },

  postAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },

  iconAction: {
    paddingHorizontal: 2,
    paddingVertical: 4,
  },

  actionText: {
    color: '#C5BEDA',
    fontSize: 11,
  },

  emptyFeed: {
    backgroundColor: COLORS.card,
    borderRadius: 18,
    alignItems: 'center',
    padding: 28,
    marginTop: 5,
  },

  emptyTitle: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    marginTop: 14,
  },

  emptyDescription: {
    color: COLORS.muted,
    textAlign: 'center',
    fontSize: 12,
    marginTop: 8,
    lineHeight: 19,
  },

  emptyButton: {
    backgroundColor: '#7653E8',
    paddingHorizontal: 17,
    paddingVertical: 11,
    borderRadius: 9,
    marginTop: 17,
  },

  emptyButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 12,
  },

  footer: {
    alignItems: 'center',
    paddingVertical: 35,
  },

  footerLine: {
    width: 65,
    height: 4,
    borderRadius: 5,
    marginBottom: 14,
  },

  footerBrand: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 3,
  },

  footerText: {
    color: COLORS.muted,
    fontSize: 11,
    marginTop: 6,
  },

  storyProgressTrack: {
    position: 'absolute',
    top: 12,
    left: 10,
    right: 10,
    height: 3,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.38)',
    overflow: 'hidden',
  },
  storyProgressFill: {
    width: '100%',
    height: '100%',
    backgroundColor: '#FFFFFF',
  },
  storyViewerHeader: {
    position: 'absolute',
    top: 28,
    left: 14,
    right: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  storyHeaderAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#353535',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  storyHeaderName: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '800',
  },
  storyHeaderTime: {
    color: '#D4D4D4',
    fontSize: 12,
    marginTop: 3,
  },
  storyOptionsBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.62)',
  },
  storyOptionsSheet: {
    minHeight: 390,
    backgroundColor: '#181B1E',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 24,
  },
  storyOptionsHandle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 3,
    backgroundColor: '#A4A8AD',
    marginBottom: 44,
  },
  storyOptionsTitle: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
    marginBottom: 28,
  },
  storyOptionsCard: {
    backgroundColor: '#292E34',
    borderRadius: 26,
    paddingHorizontal: 22,
    paddingVertical: 12,
  },
  storyOptionRow: {
    minHeight: 88,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 26,
  },
  storyOptionText: {
    color: '#F4F5F6',
    fontSize: 16,
    fontWeight: '600',
  },

  modalBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.65)',
  },

  postMenuTwoLines: {
    width: 25,
    height: 22,
    alignItems: 'flex-end',
    justifyContent: 'center',
    gap: 6,
  },

  postMenuLine: {
    width: 23,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: '#FFFFFF',
  },

  postMenuLineShort: {
    width: 17,
  },

  postMenuBackdrop: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.58)',
  },

  postMenuSheet: {
    backgroundColor: '#181B1E',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    paddingHorizontal: 24,
    paddingTop: 12,
    paddingBottom: 24,
    borderTopWidth: 1,
    borderColor: '#292D31',
    minHeight: 390,
  },

  postMenuHandle: {
    alignSelf: 'center',
    width: 38,
    height: 4,
    borderRadius: 3,
    backgroundColor: '#A4A8AD',
    marginBottom: 22,
  },

  postMenuHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },

  postMenuTitle: {
    color: '#FFFFFF',
    fontSize: 19,
    fontWeight: '800',
  },

  postMenuSubtitle: {
    color: '#A7A7A7',
    fontSize: 13,
    marginTop: 5,
    marginBottom: 12,
  },

  postMenuRow: {
    minHeight: 78,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 24,
    borderBottomWidth: 0,
    borderBottomColor: 'transparent',
  },

  postMenuRowText: {
    color: '#F4F4F4',
    fontSize: 16,
    fontWeight: '600',
  },

  postMenuCancel: {
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 10,
    borderRadius: 12,
    backgroundColor: '#292929',
  },

  postMenuCancelText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },

  reportSheet: {
    maxHeight: '88%',
    backgroundColor: '#171329',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
  },

  reportPrompt: {
    color: COLORS.muted,
    fontSize: 13,
    marginTop: 14,
    marginBottom: 8,
  },

  reportReasonRow: {
    minHeight: 42,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },

  reportReasonText: {
    color: '#F0EDFA',
    fontSize: 13,
  },

  reportDetails: {
    minHeight: 70,
    maxHeight: 100,
    marginTop: 13,
    padding: 12,
    borderRadius: 11,
    backgroundColor: '#28223D',
    color: '#fff',
    textAlignVertical: 'top',
  },

  reportSubmitButton: {
    minHeight: 48,
    marginTop: 14,
    borderRadius: 12,
    backgroundColor: '#7653E8',
    alignItems: 'center',
    justifyContent: 'center',
  },

  reportSubmitText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '800',
  },

  commentSheet: {
    height: '72%',
    backgroundColor: '#171329',
    borderTopLeftRadius: 22,
    borderTopRightRadius: 22,
    padding: 18,
  },

  commentHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingBottom: 15,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },

  commentTitle: {
    color: '#fff',
    fontSize: 19,
    fontWeight: '900',
  },

  commentList: {
    flex: 1,
    paddingTop: 12,
  },

  noComments: {
    color: COLORS.muted,
    textAlign: 'center',
    marginTop: 35,
  },

  commentItem: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: '#30284B',
  },

  commentAvatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#7653E8',
    justifyContent: 'center',
    alignItems: 'center',
  },

  commentAuthor: {
    color: '#fff',
    fontSize: 12,
    fontWeight: 'bold',
  },

  commentBody: {
    color: '#E8E3F5',
    fontSize: 14,
    marginTop: 4,
  },

  commentTime: {
    color: COLORS.muted,
    fontSize: 10,
    marginTop: 5,
  },

  commentInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    paddingTop: 12,
  },

  commentInput: {
    flex: 1,
    maxHeight: 90,
    minHeight: 45,
    backgroundColor: '#28223D',
    borderRadius: 12,
    color: '#fff',
    paddingHorizontal: 13,
    paddingVertical: 10,
  },

  sendButton: {
    width: 45,
    height: 45,
    borderRadius: 13,
    backgroundColor: '#7653E8',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
