
import React, {
  useEffect,
  useState,
  useCallback,
} from 'react';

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

// Video player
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

// Audio player
function AudioPreview({ uri, onStop }) {
  const player = useAudioPlayer(uri);
  const status = useAudioPlayerStatus(player);

  useEffect(() => {
    return () => {
      player.pause();
    };
  }, [player]);

  return (
    <View style={styles.audioPreview}>
      <Ionicons name="musical-notes" size={25} color="#0095f6" />

      <Text style={styles.audioName} numberOfLines={1}>
        {status.isLoaded ? 'Audio ready' : 'Loading audio...'}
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
          color="#0095f6"
        />
      </TouchableOpacity>

      <TouchableOpacity
        onPress={() => {
          player.pause();
          onStop();
        }}
      >
        <Ionicons name="close-circle" size={25} color="#aaa" />
      </TouchableOpacity>
    </View>
  );
}

// Main Stories screen
export default function StoriesScreen() {
  const [stories, setStories] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);

  const [caption, setCaption] = useState('');

  const [viewerVisible, setViewerVisible] = useState(false);
  const [selectedStory, setSelectedStory] = useState(null);

  const [audioUri, setAudioUri] = useState(null);
  const [audioName, setAudioName] = useState('');
  const [audioUploading, setAudioUploading] = useState(false);

  const [musicSearch, setMusicSearch] = useState('');

  // Load stories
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

  // Realtime updates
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
        () => {
          loadStories();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadStories]);

  // Select photo or video
  const uploadStory = async () => {
    if (!currentUser) {
      Alert.alert('Login required', 'Please sign in first.');
      return;
    }

    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Permission required',
          'Allow access to your photos and videos.'
        );
        return;
      }

      const result =
        await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images', 'videos'],
          allowsEditing: true,
          quality: 0.8,
          videoMaxDuration: 60,
        });

      if (result.canceled || !result.assets?.length) return;

      const asset = result.assets[0];

      setUploading(true);

      const isVideo = asset.type === 'video';

      const extension = isVideo
        ? (asset.fileName?.split('.').pop() || 'mp4')
        : (asset.fileName?.split('.').pop() || 'jpg');

      const contentType = asset.mimeType ||
        (isVideo ? 'video/mp4' : 'image/jpeg');

      const fileName =
        `${currentUser.id}/${Date.now()}.${extension}`;

      const response = await fetch(asset.uri);

      if (!response.ok) {
        throw new Error('Could not read selected media.');
      }

      const fileData = await response.arrayBuffer();

      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(fileName, fileData, {
          contentType,
          upsert: false,
        });

      if (uploadError) throw uploadError;

      const { data: publicData } = supabase.storage
        .from(BUCKET)
        .getPublicUrl(fileName);

      const { error: insertError } = await supabase
        .from('stories')
        .insert({
          user_id: currentUser.id,
          media_url: publicData.publicUrl,
          media_type: isVideo ? 'video' : 'photo',
          caption: caption.trim(),
          audio_url: null,
          audio_name: null,
          expires_at: new Date(
            Date.now() + STORY_DURATION
          ).toISOString(),
        });

      if (insertError) {
        await supabase.storage.from(BUCKET).remove([fileName]);
        throw insertError;
      }

      setCaption('');

      Alert.alert('Success', 'Your story is now live!');

      await loadStories();

    } catch (error) {
      console.log('Story upload error:', error.message);
      Alert.alert('Upload failed', error.message);
    } finally {
      setUploading(false);
    }
  };

  // Select personal audio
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

  // Upload audio to Supabase
  const uploadAudio = async () => {
    if (!currentUser || !audioUri) return;

    try {
      setAudioUploading(true);

      const response = await fetch(audioUri);

      if (!response.ok) {
        throw new Error('Could not read selected audio.');
      }

      const audioData = await response.arrayBuffer();

      const extension =
        audioName.split('.').pop()?.toLowerCase() || 'mp3';

      const mimeTypes = {
        mp3: 'audio/mpeg',
        m4a: 'audio/mp4',
        wav: 'audio/wav',
        aac: 'audio/aac',
        ogg: 'audio/ogg',
      };

      const contentType =
        mimeTypes[extension] || 'application/octet-stream';

      const fileName =
        `${currentUser.id}/${Date.now()}.${extension}`;

      const { error } = await supabase.storage
        .from(AUDIO_BUCKET)
        .upload(fileName, audioData, {
          contentType,
          upsert: false,
        });

      if (error) throw error;

      const { data } = supabase.storage
        .from(AUDIO_BUCKET)
        .getPublicUrl(fileName);

      setAudioUri(data.publicUrl);

      Alert.alert('Success', 'Your audio is ready to use.');

    } catch (error) {
      Alert.alert('Audio upload failed', error.message);
    } finally {
      setAudioUploading(false);
    }
  };

  // Open story
  const openStory = (story) => {
    setSelectedStory(story);
    setViewerVisible(true);
  };

  const closeStory = () => {
    setViewerVisible(false);
    setSelectedStory(null);
  };

  // Delete story
  const deleteStory = async () => {
    if (
      !selectedStory ||
      selectedStory.user_id !== currentUser?.id
    ) return;

    Alert.alert(
      'Delete story',
      'Are you sure you want to delete this story?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            try {
              const fileName = selectedStory.media_url
                .split(`/${BUCKET}/`)[1]
                ?.split('?')[0];

              const { error } = await supabase
                .from('stories')
                .delete()
                .eq('id', selectedStory.id)
                .eq('user_id', currentUser.id);

              if (error) throw error;

              if (fileName) {
                await supabase.storage
                  .from(BUCKET)
                  .remove([decodeURIComponent(fileName)]);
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

  // Group stories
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

        <Text style={styles.storyName} numberOfLines={1}>
          {isMine ? 'Your story' : item.user_id.slice(0, 9)}
        </Text>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#0095f6" />
        <Text style={styles.loadingText}>
          Loading stories...
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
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

        {/* Story composer */}
        <View style={styles.uploadBox}>
          <Text style={styles.uploadTitle}>
            Share a story
          </Text>

          <TextInput
            style={styles.input}
            placeholder="Write a caption..."
            placeholderTextColor="#888"
            value={caption}
            onChangeText={setCaption}
            maxLength={300}
          />

          {/* Music search interface */}
          <View style={styles.musicBox}>
            <View style={styles.musicHeading}>
              <Ionicons
                name="musical-notes"
                size={22}
                color="#0095f6"
              />

              <Text style={styles.musicTitle}>
                Add music
              </Text>
            </View>

            <TextInput
              style={styles.input}
              placeholder="Search songs by title or artist..."
              placeholderTextColor="#888"
              value={musicSearch}
              onChangeText={setMusicSearch}
            />

            <Text style={styles.musicInfo}>
              Online music search will be connected to a licensed
              music catalog.
            </Text>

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
                  onStop={() => setAudioUri(null)}
                />

                <TouchableOpacity
                  style={styles.audioUploadButton}
                  onPress={uploadAudio}
                  disabled={audioUploading}
                >
                  {audioUploading ? (
                    <ActivityIndicator color="#fff" />
                  ) : (
                    <Text style={styles.buttonText}>
                      Upload audio
                    </Text>
                  )}
                </TouchableOpacity>
              </>
            )}
          </View>

          <TouchableOpacity
            style={styles.uploadButton}
            onPress={uploadStory}
            disabled={uploading}
          >
            {uploading ? (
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

        {/* Story circles */}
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
                  color="#0095f6"
                />
              )}
            </TouchableOpacity>
          ))}
        </View>
      </ScrollView>

      {/* Story viewer */}
      <Modal
        visible={viewerVisible}
        animationType="fade"
        onRequestClose={closeStory}
      >
        <View style={styles.viewer}>
          {selectedStory && (
            <>
              <View style={styles.viewerHeader}>
                <Text style={styles.viewerName}>
                  {selectedStory.user_id === currentUser?.id
                    ? 'Your story'
                    : `User ${selectedStory.user_id.slice(0, 8)}`}
                </Text>

                <View style={styles.viewerActions}>
                  {selectedStory.user_id === currentUser?.id && (
                    <TouchableOpacity
                      onPress={deleteStory}
                      style={{ marginRight: 20 }}
                    >
                      <Ionicons
                        name="trash-outline"
                        size={25}
                        color="#fff"
                      />
                    </TouchableOpacity>
                  )}

                  <TouchableOpacity onPress={closeStory}>
                    <Ionicons
                      name="close"
                      size={30}
                      color="#fff"
                    />
                  </TouchableOpacity>
                </View>
              </View>

              {selectedStory.media_type === 'video' ? (
                <StoryVideo uri={selectedStory.media_url} />
              ) : (
                <Image
                  source={{ uri: selectedStory.media_url }}
                  style={styles.media}
                  resizeMode="contain"
                />
              )}

              {!!selectedStory.caption && (
                <Text style={styles.viewerCaption}>
                  {selectedStory.caption}
                </Text>
              )}

              {!!selectedStory.audio_url && (
                <AudioPreview
                  key={selectedStory.audio_url}
                  uri={selectedStory.audio_url}
                  onStop={() => {}}
                />
              )}
            </>
          )}
        </View>
      </Modal>
    </View>
  );
}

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
    padding: 18,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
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
  },

  uploadButton: {
    backgroundColor: '#0095f6',
    padding: 12,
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

  musicInfo: {
    color: '#aaa',
    fontSize: 12,
    marginBottom: 12,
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

  audioUploadButton: {
    backgroundColor: '#0095f6',
    padding: 11,
    borderRadius: 9,
    alignItems: 'center',
    marginTop: 10,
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
    borderWidth: 2,
    borderColor: '#e1306c',
    padding: 3,
  },

  storyImage: {
    width: '100%',
    height: '100%',
    borderRadius: 30,
  },

  addBadge: {
    position: 'absolute',
    right: -3,
    bottom: -2,
    backgroundColor: '#0095f6',
    borderRadius: 12,
    borderWidth: 2,
    borderColor: '#080808',
  },

  storyName: {
    color: '#fff',
    fontSize: 11,
    marginTop: 6,
  },

  emptyText: {
    color: '#aaa',
    padding: 15,
  },

  sectionHeader: {
    flexDirection: 'row',
    padding: 15,
    alignItems: 'center',
  },

  sectionTitle: {
    color: '#fff',
    fontSize: 17,
    fontWeight: 'bold',
  },

  count: {
    color: '#aaa',
    marginLeft: 8,
  },

  storyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    borderBottomWidth: 0.5,
    borderBottomColor: '#292929',
    gap: 12,
  },

  rowImage: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },

  rowName: {
    color: '#fff',
    fontWeight: 'bold',
  },

  rowCaption: {
    color: '#999',
    marginTop: 4,
  },

  viewer: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'center',
  },

  viewerHeader: {
    position: 'absolute',
    top: 45,
    left: 15,
    right: 15,
    zIndex: 5,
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
    height: '80%',
  },

  viewerCaption: {
    color: '#fff',
    textAlign: 'center',
    padding: 15,
    fontSize: 16,
  },
});
