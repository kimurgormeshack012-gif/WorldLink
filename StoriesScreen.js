
import React, { useEffect, useState, useCallback } from 'react';

import {
  View,
  Text,
  Image,
  TouchableOpacity,
  FlatList,
  Modal,
  TextInput,
  ActivityIndicator,
  StyleSheet,
  Alert,
  StatusBar,
  ScrollView,
  SafeAreaView,
  Linking,
} from 'react-native';

import { VideoView, useVideoPlayer } from 'expo-video';

import {
  useAudioPlayer,
  useAudioPlayerStatus,
} from 'expo-audio';

import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';

import { Ionicons } from '@expo/vector-icons';
import { supabase } from './supabase';

const BUCKET = 'worldlink-stories';
const AUDIO_BUCKET = 'worldlink-audio';
const STORY_DURATION = 24 * 60 * 60 * 1000;
const MUSIC_SEARCH_URL = 'https://itunes.apple.com/search';

// VIDEO PLAYER
function StoryVideo({ uri }) {
  const player = useVideoPlayer(uri, (player) => {
    player.loop = true;
    player.play();
  });

  return (
    <VideoView
      player={player}
      style={styles.media}
      contentFit="contain"
      nativeControls
    />
  );
}

// AUDIO PLAYER
function AudioPreview({ uri, title, onStop }) {
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);

  useEffect(() => {
    return () => {
      player.pause();
    };
  }, [player]);

  return (
    <View style={styles.audioPreview}>
      <Ionicons
        name="musical-notes"
        size={25}
        color="#55A5FF"
      />

      <Text style={styles.audioName} numberOfLines={1}>
        {title || 'Audio'}
      </Text>

      <TouchableOpacity
        onPress={() => {
          if (status.playing) {
            player.pause();
          } else {
            player.play();
          }
        }}
      >
        <Ionicons
          name={status.playing ? 'pause-circle' : 'play-circle'}
          size={34}
          color="#55A5FF"
        />
      </TouchableOpacity>

      {onStop && (
        <TouchableOpacity
          onPress={() => {
            player.pause();
            onStop();
          }}
        >
          <Ionicons
            name="close-circle"
            size={25}
            color="#aaa"
          />
        </TouchableOpacity>
      )}
    </View>
  );
}

// MAIN STORIES SCREEN
export default function StoriesScreen({ currentUserId, navigation }) {
  const [stories, setStories] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [audioUploading, setAudioUploading] = useState(false);

  const [caption, setCaption] = useState('');
  const [selectedAssets, setSelectedAssets] = useState([]);
  const [storyLikes, setStoryLikes] = useState([]);
  const [storyViewers, setStoryViewers] = useState([]);
  const [storyLiked, setStoryLiked] = useState(false);
  const [replyText, setReplyText] = useState('');

  const [audioUri, setAudioUri] = useState(null);
  const [audioName, setAudioName] = useState('');

  const [musicSearch, setMusicSearch] = useState('');
  const [musicResults, setMusicResults] = useState([]);
  const [musicLoading, setMusicLoading] = useState(false);
  const [musicError, setMusicError] = useState('');
  const [selectedTrack, setSelectedTrack] = useState(null);

  const [viewerVisible, setViewerVisible] = useState(false);
  const [selectedStory, setSelectedStory] = useState(null);

  // LOAD STORIES
  const loadStories = useCallback(async () => {
    try {
      const { data: userData, error: userError } =
        await supabase.auth.getUser();

      if (userError) throw userError;

      const user = userData?.user;

      setCurrentUser(user || null);

      if (!user) {
        setStories([]);
        return;
      }

      const { data, error } = await supabase
        .from('stories')
        .select('*')
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false });

      if (error) throw error;

      setStories(data || []);
    } catch (error) {
      console.log('Stories loading error:', error.message);
      Alert.alert('Stories', error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // REALTIME UPDATES
  useEffect(() => {
    loadStories();

    const channel = supabase
      .channel('live-stories')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'stories',
        },
        () => loadStories()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadStories]);

  // SEARCH MUSIC CATALOGUE
  const searchMusic = async () => {
    const term = musicSearch.trim();

    if (!term) {
      Alert.alert('Music', 'Enter a song or artist name.');
      return;
    }

    setMusicLoading(true);
    setMusicError('');
    setMusicResults([]);

    try {
      const url =
        MUSIC_SEARCH_URL +
        '?term=' + encodeURIComponent(term) +
        '&media=music&entity=song&limit=20&country=KE';

      const response = await fetch(url);

      if (!response.ok) {
        throw new Error('Music catalogue is unavailable.');
      }

      const data = await response.json();

      const tracks = (data.results || []).filter(
        item => item.trackId && item.trackName && item.artistName
      );

      setMusicResults(tracks);

      if (!tracks.length) {
        setMusicError('No tracks found. Try another search.');
      }
    } catch (error) {
      setMusicError(error.message);
    } finally {
      setMusicLoading(false);
    }
  };

  // SELECT CATALOGUE TRACK
  const selectTrack = (track) => {
    // Catalogue tracks are preview-only; never upload or republish them.
    // Keep selection feedback inline so it does not interrupt the composer.
    setSelectedTrack(track);
  };

  // PICK PERSONAL AUDIO
  const pickAudio = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: ['audio/*'],
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (result.canceled || !result.assets?.length) return;

      const asset = result.assets[0];

      setAudioUri(asset.uri);
      setAudioName(asset.name || 'My original audio');
    } catch (error) {
      Alert.alert('Audio selection failed', error.message);
    }
  };

  // UPLOAD PERSONAL AUDIO
  const uploadAudio = async () => {
    if (!currentUser || !audioUri) return null;

    if (audioUri.startsWith('https://')) {
      return audioUri;
    }

    try {
      setAudioUploading(true);

      const response = await fetch(audioUri);

      if (!response.ok) {
        throw new Error('Could not read selected audio.');
      }

      const audioData = await response.arrayBuffer();

      const extension =
        audioName.match(/\.([a-z0-9]+)$/i)?.[1]?.toLowerCase() || 'mp3';

      const mimeTypes = {
        mp3: 'audio/mpeg',
        m4a: 'audio/mp4',
        wav: 'audio/wav',
        aac: 'audio/aac',
        ogg: 'audio/ogg',
      };

      const fileName =
        `${currentUser.id}/${Date.now()}.${extension}`;

      const { error } = await supabase.storage
        .from(AUDIO_BUCKET)
        .upload(fileName, audioData, {
          contentType:
            mimeTypes[extension] || 'application/octet-stream',
          upsert: false,
        });

      if (error) throw error;

      const { data } = supabase.storage
        .from(AUDIO_BUCKET)
        .getPublicUrl(fileName);

      setAudioUri(data.publicUrl);

      return data.publicUrl;
    } catch (error) {
      Alert.alert('Audio upload failed', error.message);
      throw error;
    } finally {
      setAudioUploading(false);
    }
  };

  // PICK MULTIPLE STORY PHOTOS OR VIDEOS
  const pickStoryMedia = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission required', 'Allow access to your photos and videos.');
        return;
      }
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsEditing: false,
        allowsMultipleSelection: true,
        selectionLimit: 10,
        quality: 0.8,
        videoMaxDuration: 60,
      });
      if (!result.canceled && result.assets?.length) {
        setSelectedAssets(result.assets.slice(0, 10));
      }
    } catch (error) {
      Alert.alert('Media selection failed', error.message);
    }
  };

  // PUBLISH ALL SELECTED STORY ITEMS
  const uploadStory = async () => {
    if (!currentUser) {
      Alert.alert('Login required', 'Please sign in first.');
      return;
    }
    if (uploading || audioUploading) return;
    if (!selectedAssets.length) {
      await pickStoryMedia();
      return;
    }
    setUploading(true);
    const uploadedPaths = [];
    try {
      let finalAudioUrl = null;
      if (audioUri) finalAudioUrl = await uploadAudio();
      const rows = [];
      for (const asset of selectedAssets) {
        const isVideo = asset.type === 'video' || asset.mimeType?.startsWith('video/');
        const extension = (asset.fileName?.split('.').pop() || (isVideo ? 'mp4' : 'jpg')).toLowerCase();
        const contentType = asset.mimeType || (isVideo ? 'video/mp4' : 'image/jpeg');
        const mediaPath = `${currentUser.id}/${Date.now()}-${Math.random().toString(36).slice(2,8)}.${extension}`;
        const response = await fetch(asset.uri);
        if (!response.ok) throw new Error('Could not read selected media.');
        const fileData = await response.arrayBuffer();
        const { error: uploadError } = await supabase.storage.from(BUCKET).upload(mediaPath, fileData, { contentType, upsert: false });
        if (uploadError) throw uploadError;
        uploadedPaths.push(mediaPath);
        const { data: publicData } = supabase.storage.from(BUCKET).getPublicUrl(mediaPath);
        rows.push({
          user_id: currentUser.id,
          media_url: publicData.publicUrl,
          media_type: isVideo ? 'video' : 'photo',
          caption: caption.trim(),
          audio_url: finalAudioUrl,
          audio_name: finalAudioUrl ? audioName : null,
          expires_at: new Date(Date.now() + STORY_DURATION).toISOString(),
        });
      }
      const { data: inserted, error: insertError } = await supabase.from('stories').insert(rows).select('id');
      if (insertError) throw insertError;

      // Resolve @username mentions and associate them with every story in this batch.
      const handles = [...new Set((caption.match(/@([a-zA-Z0-9_]{3,20})/g) || []).map(x => x.slice(1).toLowerCase()))];
      if (handles.length && inserted?.length) {
        const { data: mentionedProfiles, error: mentionLookupError } = await supabase.from('profiles').select('id,username').in('username', handles);
        if (mentionLookupError) throw mentionLookupError;
        const mentionRows = (inserted || []).flatMap(story => (mentionedProfiles || []).filter(p => p.id !== currentUser.id).map(p => ({
          story_id: story.id, mentioned_user_id: p.id, mentioned_by: currentUser.id,
        })));
        if (mentionRows.length) {
          const { error: mentionError } = await supabase.from('story_mentions').insert(mentionRows);
          if (mentionError) throw mentionError;
        }
      }
      setCaption('');
      setSelectedAssets([]);
      setAudioUri(null);
      setAudioName('');
      setSelectedTrack(null);
      setMusicResults([]);
      Alert.alert('Success', `${rows.length} story item(s) published. Each expires after 24 hours.`);
      await loadStories();
    } catch (error) {
      console.log('Story upload error:', error.message);
      if (uploadedPaths.length) await supabase.storage.from(BUCKET).remove(uploadedPaths);
      Alert.alert('Upload failed', error.message);
    } finally {
      setUploading(false);
    }
  };

  // OPEN STORY AND RECORD VIEW
  const openStory = async (story) => {
    setSelectedStory(story);
    setStoryLikes([]);
    setStoryViewers([]);
    setStoryLiked(false);
    setViewerVisible(true);
    if (!currentUser?.id) return;
    if (story.user_id !== currentUser.id) {
      await supabase.from('story_views').upsert(
        { story_id: story.id, viewer_id: currentUser.id },
        { onConflict: 'story_id,viewer_id', ignoreDuplicates: true }
      );
    }
    const [{ data: likes }, { data: viewers }, { data: mine }] = await Promise.all([
      supabase.from('story_likes').select('user_id,created_at').eq('story_id', story.id),
      story.user_id === currentUser.id
        ? supabase.from('story_views').select('viewer_id,viewed_at').eq('story_id', story.id).order('viewed_at', { ascending: false })
        : Promise.resolve({ data: [] }),
      supabase.from('story_likes').select('id').eq('story_id', story.id).eq('user_id', currentUser.id).maybeSingle(),
    ]);
    const participantIds = [...new Set([
      ...(likes || []).map(row => row.user_id),
      ...(viewers || []).map(row => row.viewer_id),
    ])];
    let participantProfiles = [];
    if (participantIds.length) {
      const { data: profiles } = await supabase
        .from('profiles')
        .select('id,username,display_name')
        .in('id', participantIds);
      participantProfiles = profiles || [];
    }
    const profileById = Object.fromEntries(participantProfiles.map(profile => [
      profile.id, profile.username ? `@${profile.username}` : (profile.display_name || 'WorldLink member')
    ]));
    setStoryLikes((likes || []).map(row => ({ ...row, displayName: profileById[row.user_id] || 'WorldLink member' })));
    setStoryViewers((viewers || []).map(row => ({ ...row, displayName: profileById[row.viewer_id] || 'WorldLink member' })));
    setStoryLiked(!!mine);
  };

  const sendStoryReply = async () => {
    const body = replyText.trim();
    if (!body || !selectedStory || !currentUser?.id) return;
    try {
      const { error } = await supabase.from('story_replies').insert({
        story_id: selectedStory.id, user_id: currentUser.id, body,
      });
      if (error) throw error;
      await supabase.from('notifications').insert({
        recipient_id: selectedStory.user_id,
        actor_id: currentUser.id,
        type: 'story_reply',
        message: `replied to your story: ${body.slice(0, 120)}`,
      });
      setReplyText('');
      Alert.alert('Sent', 'Your story reply was sent.');
    } catch (error) {
      Alert.alert('Reply failed', error.message);
    }
  };

  const toggleStoryLike = async () => {
    if (!selectedStory || !currentUser?.id || selectedStory.user_id === currentUser.id) return;
    try {
      if (storyLiked) {
        const { error } = await supabase.from('story_likes').delete().eq('story_id', selectedStory.id).eq('user_id', currentUser.id);
        if (error) throw error;
        setStoryLikes(rows => rows.filter(row => row.user_id !== currentUser.id));
        setStoryLiked(false);
      } else {
        const { data, error } = await supabase.from('story_likes').insert({ story_id: selectedStory.id, user_id: currentUser.id }).select('user_id,created_at').single();
        if (error) throw error;
        setStoryLikes(rows => [...rows, data]);
        setStoryLiked(true);
      }
    } catch (error) {
      Alert.alert('Story like failed', error.message);
    }
  };

  // CLOSE STORY
  const closeStory = () => {
    setViewerVisible(false);
    setSelectedStory(null);
  };

  // DELETE STORY
  const deleteStory = async () => {
    if (
      !selectedStory ||
      selectedStory.user_id !== currentUser?.id
    ) return;

    Alert.alert(
      'Delete story',
      'Are you sure you want to delete this story?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const mediaPath = selectedStory.media_url
                .split(`/${BUCKET}/`)[1]
                ?.split('?')[0];

              const audioPath = selectedStory.audio_url
                ?.split(`/${AUDIO_BUCKET}/`)[1]
                ?.split('?')[0];

              const { error } = await supabase
                .from('stories')
                .delete()
                .eq('id', selectedStory.id)
                .eq('user_id', currentUser.id);

              if (error) throw error;

              if (mediaPath) {
                await supabase.storage
                  .from(BUCKET)
                  .remove([decodeURIComponent(mediaPath)]);
              }

              if (audioPath) {
                await supabase.storage
                  .from(AUDIO_BUCKET)
                  .remove([decodeURIComponent(audioPath)]);
              }

              closeStory();
              await loadStories();
            } catch (error) {
              Alert.alert('Delete failed', error.message);
            }
          },
        },
      ]
    );
  };

  // GROUP STORIES
  const groupedStories = Object.values(
    stories.reduce((groups, story) => {
      if (!groups[story.user_id]) {
        groups[story.user_id] = {
          user_id: story.user_id,
          stories: [],
        };
      }

      groups[story.user_id].stories.push(story);

      return groups;
    }, {})
  );

  const myStories = groupedStories.find(
    group => group.user_id === currentUser?.id
  );

  const otherStories = groupedStories.filter(
    group => group.user_id !== currentUser?.id
  );

  // STORY CIRCLES
  const renderStory = ({ item }) => {
    const latestStory = item.stories[0];
    const isMine = item.user_id === currentUser?.id;

    return (
      <TouchableOpacity
        style={styles.storyItem}
        onPress={() => openStory(latestStory)}
      >
        <View style={styles.storyRing}>
          <Image
            source={{ uri: latestStory.media_url }}
            style={styles.storyImage}
          />

          {isMine && (
            <View style={styles.addBadge}>
              <Ionicons name="add" size={17} color="#fff" />
            </View>
          )}
        </View>

        <View style={styles.storyLabel}>
          <Text style={styles.storyName} numberOfLines={1}>
            {isMine ? 'Your story' : item.user_id.slice(0, 9)}
          </Text>
          <Text style={styles.storySubtitle}>{isMine ? 'Add to story' : 'Recent update'}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#55A5FF" />
        <Text style={styles.loadingText}>Loading stories...</Text>
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />

      <View style={styles.header}>
        <Text style={styles.title}>Stories</Text>

        <TouchableOpacity onPress={loadStories}>
          <Ionicons name="refresh" size={23} color="#fff" />
        </TouchableOpacity>
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* STORY COMPOSER */}
        <View style={styles.uploadBox}>
          <Text style={styles.uploadTitle}>
            Share a story
          </Text>

          <TextInput
            style={styles.input}
            placeholder="Write a caption... Use @username to mention people"
            placeholderTextColor="#888"
            value={caption}
            onChangeText={setCaption}
            maxLength={300}
            multiline
          />

          {/* VISUAL MUSIC CAPTION */}
          <View style={styles.musicCaption}>
            <Ionicons
              name="musical-notes"
              size={22}
              color="#55A5FF"
            />

            <Text style={styles.musicCaptionText}>
              Keep the Music Coming
            </Text>
          </View>

          {/* MUSIC CATALOGUE */}
          <View style={styles.musicBox}>
            <View style={styles.musicHeading}>
              <Ionicons
                name="musical-notes"
                size={22}
                color="#55A5FF"
              />

              <Text style={styles.musicTitle}>
                Music catalogue
              </Text>
            </View>

            <View style={styles.searchRow}>
              <TextInput
                style={styles.musicInput}
                placeholder="Search songs or artists..."
                placeholderTextColor="#888"
                value={musicSearch}
                onChangeText={setMusicSearch}
                onSubmitEditing={searchMusic}
                returnKeyType="search"
              />

              <TouchableOpacity
                style={styles.searchButton}
                onPress={searchMusic}
                disabled={musicLoading}
              >
                <Ionicons
                  name="search"
                  size={20}
                  color="#fff"
                />
              </TouchableOpacity>
            </View>

            {musicLoading && (
              <ActivityIndicator
                color="#55A5FF"
                style={{ margin: 12 }}
              />
            )}

            {!!musicError && (
              <Text style={styles.musicInfo}>
                {musicError}
              </Text>
            )}

            {selectedTrack && (
              <View style={styles.selectedTrack}>
                <Ionicons
                  name="checkmark-circle"
                  color="#55A5FF"
                  size={21}
                />

                <View style={{ flex: 1 }}>
                  <Text style={styles.selectedTrackText}>
                    {selectedTrack.trackName} — {selectedTrack.artistName}
                  </Text>
                  <Text style={styles.musicInfo}>
                    Preview selected. To publish audio, choose a file you own or are licensed to use.
                  </Text>
                </View>
              </View>
            )}

            {musicResults.map(track => (
              <View
                key={String(track.trackId)}
                style={styles.trackRow}
              >
                <Image
                  source={{ uri: track.artworkUrl100 }}
                  style={styles.trackArtwork}
                />

                <View style={styles.trackInfo}>
                  <Text style={styles.trackName} numberOfLines={1}>
                    {track.trackName}
                  </Text>

                  <Text style={styles.trackArtist} numberOfLines={1}>
                    {track.artistName}
                  </Text>

                  <View style={styles.trackActions}>
                    {track.previewUrl && (
                      <TouchableOpacity
                        onPress={() => Linking.openURL(track.previewUrl)}
                      >
                        <Text style={styles.trackAction}>
                          <Ionicons name="play" size={13} />
                          {' '}Preview
                        </Text>
                      </TouchableOpacity>
                    )}

                    <TouchableOpacity
                      onPress={() => selectTrack(track)}
                    >
                      <Text style={styles.trackAction}>
                        Select preview
                      </Text>
                    </TouchableOpacity>
                  </View>
                </View>
              </View>
            ))}

            <Text style={styles.musicInfo}>
              Catalogue previews are for listening. Use audio
              you own or are licensed to upload in published stories.
            </Text>

            {/* PERSONAL AUDIO */}
            <TouchableOpacity
              style={styles.audioButton}
              onPress={pickAudio}
            >
              <Ionicons
                name="folder-open"
                size={20}
                color="#fff"
              />

              <Text style={styles.buttonText}>
                Choose my own audio
              </Text>
            </TouchableOpacity>

            {audioUri && (
              <>
                <Text style={styles.selectedAudio}>
                  Selected: {audioName}
                </Text>

                <AudioPreview
                  key={audioUri}
                  uri={audioUri}
                  title={audioName}
                  onStop={() => {
                    setAudioUri(null);
                    setAudioName('');
                  }}
                />
              </>
            )}
          </View>

          <TouchableOpacity style={styles.audioButton} onPress={pickStoryMedia}>
            <Ionicons name="images-outline" size={20} color="#fff" />
            <Text style={styles.buttonText}>Choose multiple photos/videos (up to 10)</Text>
          </TouchableOpacity>
          {!!selectedAssets.length && (
            <Text style={styles.selectedAudio}>{selectedAssets.length} item(s) selected</Text>
          )}

          {/* PUBLISH STORY */}
          <TouchableOpacity
            style={styles.uploadButton}
            onPress={uploadStory}
            disabled={uploading || audioUploading}
          >
            {uploading || audioUploading ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons
                  name="add-circle"
                  size={21}
                  color="#fff"
                />

                <Text style={styles.buttonText}>
                  Add story
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>

        {/* STORY CIRCLES */}
        <View style={styles.storiesContainer}>
          <FlatList
            horizontal
            data={[
              ...(myStories ? [myStories] : []),
              ...otherStories,
            ]}
            keyExtractor={item => item.user_id}
            renderItem={renderStory}
            showsHorizontalScrollIndicator={false}
            ListEmptyComponent={
              <Text style={styles.emptyText}>
                No stories yet. Share your first story!
              </Text>
            }
          />

          <View style={styles.sectionHeader}>
            <Text style={styles.sectionTitle}>
              Recent stories
            </Text>

            <Text style={styles.count}>
              {stories.length}
            </Text>
          </View>

          {stories.map(story => (
            <TouchableOpacity
              key={story.id}
              style={styles.storyRow}
              onPress={() => openStory(story)}
            >
              <Image
                source={{ uri: story.media_url }}
                style={styles.rowImage}
              />

              <View style={{ flex: 1 }}>
                <Text style={styles.rowName}>
                  {story.user_id === currentUser?.id
                    ? 'Your story'
                    : `User ${story.user_id.slice(0, 8)}`}
                </Text>

                <Text
                  style={styles.rowCaption}
                  numberOfLines={1}
                >
                  {story.caption || 'Shared a story'}
                </Text>
              </View>

              <Ionicons
                name={
                  story.media_type === 'video'
                    ? 'videocam'
                    : 'image'
                }
                size={20}
                color="#aaa"
              />

              {story.audio_url && (
                <Ionicons
                  name="musical-notes"
                  size={19}
                  color="#55A5FF"
                />
              )}
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {/* STORY VIEWER */}
      <Modal
        visible={viewerVisible}
        animationType="fade"
        onRequestClose={closeStory}
      >
        <View style={styles.viewer}>
          {selectedStory && (
            <>
              <View style={styles.viewerProgressTrack}>
                <View style={styles.viewerProgressFill} />
              </View>
              <View style={styles.viewerHeader}>
                <View style={styles.viewerIdentity}>
                  <View style={styles.viewerAvatar}>
                    <Ionicons name="person" size={18} color="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.viewerName}>
                      {selectedStory.user_id === currentUser?.id
                        ? 'Your story'
                        : `User ${selectedStory.user_id.slice(0, 8)}`}
                    </Text>
                    <Text style={styles.viewerTime}>WorldLink story</Text>
                  </View>
                </View>
                <View style={styles.viewerActions}>
                  {selectedStory.user_id === currentUser?.id && (
                    <TouchableOpacity onPress={deleteStory} style={{ marginRight: 20 }}>
                      <Ionicons name="trash-outline" size={23} color="#fff" />
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity onPress={closeStory}>
                    <Ionicons name="close" size={29} color="#fff" />
                  </TouchableOpacity>
                </View>
              </View>
              <View style={styles.viewerMediaStage}>
                {selectedStory.media_type === 'video' ? (
                  <StoryVideo uri={selectedStory.media_url} />
                ) : (
                  <Image source={{ uri: selectedStory.media_url }} style={styles.media} resizeMode="contain" />
                )}
                {!!selectedStory.caption && (
                  <View style={styles.viewerCaptionWrap}>
                    <Text style={styles.viewerCaption}>{selectedStory.caption}</Text>
                  </View>
                )}
              </View>
              {!!selectedStory.audio_url && (
                <View style={styles.storyAudioControl}>
                  <AudioPreview key={selectedStory.audio_url} uri={selectedStory.audio_url} title={selectedStory.audio_name} />
                </View>
              )}
              <View style={styles.viewerBottomBar}>
                {selectedStory.user_id !== currentUser?.id ? (
                  <>
                    <View style={styles.viewerReplyInput}>
                      <TextInput value={replyText} onChangeText={setReplyText} placeholder="Send message" placeholderTextColor="#C7C7C7" maxLength={500} style={styles.viewerReplyText} returnKeyType="send" onSubmitEditing={sendStoryReply} />
                    </View>
                    <TouchableOpacity onPress={toggleStoryLike} style={styles.viewerActionButton}>
                      <Ionicons name={storyLiked ? 'heart' : 'heart-outline'} size={28} color={storyLiked ? '#FF365F' : '#FFFFFF'} />
                    </TouchableOpacity>
                    <TouchableOpacity onPress={sendStoryReply} style={styles.viewerActionButton} disabled={!replyText.trim()}>
                      <Ionicons name="paper-plane-outline" size={27} color="#FFFFFF" />
                    </TouchableOpacity>
                  </>
                ) : (
                  <View style={styles.viewerOwnerStats}>
                    <Text style={styles.viewerStatsText}>{storyLikes.length} likes · {storyViewers.length} viewers</Text>
                    {storyViewers.slice(0, 8).map(view => <Text key={view.viewer_id} style={styles.viewerViewerName}>Viewer {view.viewer_id.slice(0, 8)}</Text>)}
                  </View>
                )}
              </View>
            </>
          )}
        </View>
      </Modal>
    </SafeAreaView>
  );
}

// STYLES
const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#080808',
  },

  center: {
    flex: 1,
    backgroundColor: '#080808',
    justifyContent: 'center',
    alignItems: 'center',
  },

  loadingText: {
    color: '#fff',
    marginTop: 12,
  },

  header: {
    paddingHorizontal: 18,
    paddingVertical: 13,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: '#080808',
  },

  title: {
    fontSize: 23,
    fontWeight: 'bold',
    color: '#fff',
  },

  uploadBox: {
    padding: 15,
    marginHorizontal: 12,
    backgroundColor: '#181818',
    borderRadius: 13,
  },

  uploadTitle: {
    color: '#fff',
    fontSize: 17,
    fontWeight: 'bold',
    marginBottom: 10,
  },

  input: {
    backgroundColor: '#262626',
    borderRadius: 9,
    color: '#fff',
    padding: 12,
    marginBottom: 12,
    minHeight: 48,
  },

  musicCaption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#172B45',
    borderRadius: 12,
    padding: 14,
    marginBottom: 12,
    gap: 9,
  },

  musicCaptionText: {
    color: '#55A5FF',
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.5,
  },

  uploadButton: {
    backgroundColor: '#0095f6',
    padding: 13,
    borderRadius: 9,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
  },

  buttonText: {
    color: '#fff',
    fontWeight: 'bold',
  },

  musicBox: {
    backgroundColor: '#202020',
    borderRadius: 12,
    padding: 12,
    marginTop: 8,
  },

  musicHeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 9,
    marginBottom: 12,
  },

  musicTitle: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },

  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#292929',
    borderRadius: 9,
    marginBottom: 10,
  },

  musicInput: {
    flex: 1,
    color: '#fff',
    padding: 12,
  },

  searchButton: {
    backgroundColor: '#1769d2',
    padding: 12,
    borderRadius: 9,
    marginRight: 4,
  },

  musicInfo: {
    color: '#aaa',
    fontSize: 11,
    lineHeight: 17,
    marginVertical: 10,
  },

  selectedTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    backgroundColor: '#172B45',
    borderRadius: 9,
  },

  selectedTrackText: {
    flex: 1,
    color: '#fff',
    fontSize: 12,
  },

  trackRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#333',
  },

  trackArtwork: {
    width: 48,
    height: 48,
    borderRadius: 7,
  },

  trackInfo: {
    flex: 1,
  },

  trackName: {
    color: '#fff',
    fontSize: 13,
    fontWeight: 'bold',
  },

  trackArtist: {
    color: '#aaa',
    fontSize: 11,
    marginTop: 3,
  },

  trackActions: {
    flexDirection: 'row',
    gap: 18,
    marginTop: 7,
  },

  trackAction: {
    color: '#55A5FF',
    fontSize: 12,
    fontWeight: 'bold',
  },

  audioButton: {
    backgroundColor: '#333',
    padding: 12,
    borderRadius: 9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },

  selectedAudio: {
    color: '#fff',
    marginTop: 12,
    fontSize: 12,
  },

  audioPreview: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#292929',
    borderRadius: 10,
    padding: 10,
    marginTop: 10,
    gap: 10,
  },

  audioName: {
    color: '#fff',
    flex: 1,
  },

  storiesContainer: {
    paddingVertical: 15,
    paddingHorizontal: 12,
  },

  storyItem: {
    alignItems: 'center',
    marginHorizontal: 10,
    width: 75,
  },

  storyRing: {
    width: 66,
    height: 66,
    borderRadius: 33,
    borderWidth: 3,
    borderColor: '#55A5FF',
    padding: 3,
  },

  storyImage: {
    width: '100%',
    height: '100%',
    borderRadius: 30,
  },

  addBadge: {
    position: 'absolute',
    bottom: -3,
    right: -3,
    backgroundColor: '#0095f6',
    borderRadius: 15,
    width: 23,
    height: 23,
    justifyContent: 'center',
    alignItems: 'center',
  },

  storyLabel: { alignItems: 'center', width: '100%', marginTop: 6 },
  storyName: { color: '#fff', fontSize: 12, fontWeight: '700' },
  storySubtitle: { color: '#888', fontSize: 9, marginTop: 2 },

  emptyText: {
    color: '#aaa',
    padding: 15,
  },

  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 25,
    marginBottom: 12,
  },

  sectionTitle: {
    color: '#fff',
    fontSize: 17,
    fontWeight: 'bold',
  },

  count: {
    color: '#55A5FF',
    fontWeight: 'bold',
  },

  storyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#181818',
    padding: 10,
    borderRadius: 10,
    marginBottom: 9,
    gap: 11,
  },

  rowImage: {
    width: 49,
    height: 49,
    borderRadius: 8,
    backgroundColor: '#333',
  },

  rowName: { color: '#fff', fontWeight: '800', fontSize: 14 },


  rowCaption: { color: '#999', fontSize: 11, marginTop: 4, lineHeight: 15 },

  viewer: {
    flex: 1,
    backgroundColor: '#080808',
    paddingTop: 10,
    paddingBottom: 12,
  },

  viewerProgressTrack: {
    height: 3,
    marginHorizontal: 10,
    borderRadius: 3,
    backgroundColor: 'rgba(255,255,255,0.35)',
    overflow: 'hidden',
  },
  viewerProgressFill: { width: '100%', height: '100%', backgroundColor: '#FFFFFF', borderRadius: 3 },
  viewerIdentity: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  viewerAvatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: '#343434', borderWidth: 1, borderColor: '#777777', alignItems: 'center', justifyContent: 'center' },
  viewerTime: { color: '#C8C8C8', fontSize: 11, marginTop: 2 },
  viewerMediaStage: { flex: 1, justifyContent: 'center', backgroundColor: '#080808' },
  viewerCaptionWrap: { position: 'absolute', left: 18, right: 18, bottom: 18, alignItems: 'center' },
  storyAudioControl: { paddingHorizontal: 14, paddingTop: 4 },
  viewerBottomBar: { minHeight: 64, paddingHorizontal: 12, paddingTop: 10, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: '#080808' },
  viewerReplyInput: { flex: 1, minHeight: 44, borderWidth: 1, borderColor: '#777777', borderRadius: 24, justifyContent: 'center', paddingHorizontal: 15 },
  viewerReplyText: { color: '#FFFFFF', fontSize: 14, paddingVertical: 8 },
  viewerActionButton: { width: 38, height: 44, alignItems: 'center', justifyContent: 'center' },
  viewerOwnerStats: { flex: 1, paddingVertical: 8 },
  viewerStatsText: { color: '#FFFFFF', fontWeight: '700' },
  viewerViewerName: { color: '#BBBBBB', fontSize: 11, marginTop: 4 },

  viewerHeader: {
    position: 'absolute',
    top: 45,
    left: 18,
    right: 18,
    zIndex: 10,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },

  viewerName: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },

  viewerActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  media: {
    width: '100%',
    height: '75%',
    backgroundColor: '#000',
  },

  viewerCaption: {
    color: '#fff',
    textAlign: 'center',
    fontSize: 16,
    fontWeight: '600',
    padding: 16,
  },
});

