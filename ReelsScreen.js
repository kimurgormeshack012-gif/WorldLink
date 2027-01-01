
import React, { useEffect, useState, useCallback } from 'react';

import {
  View,
  Text as NativeText,
  Dimensions,
  TouchableOpacity,
  TextInput as NativeTextInput,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Alert,
  StatusBar,
} from 'react-native';
import { LocalizedText as Text, LocalizedTextInput as TextInput } from './translations';

import { VideoView, useVideoPlayer } from 'expo-video';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';
import { Ionicons } from '@expo/vector-icons';

import { supabase } from './supabase';
import CommentsSheet from './CommentsSheet';

const BUCKET = 'reels';

// The soundtrack control belongs to the reel video, so starting it also starts the reel.
function ReelVideo({ videoUrl, musicUrl, musicName, musicProvider }) {
  const [muted, setMuted] = useState(true);
  const player = useVideoPlayer(
    { uri: videoUrl },
    videoPlayer => {
      videoPlayer.loop = true;
      videoPlayer.muted = true;
    }
  );
  const soundtrackPlayer = useAudioPlayer(musicUrl || null);
  const soundtrackStatus = useAudioPlayerStatus(soundtrackPlayer);

  useEffect(() => () => {
    soundtrackPlayer.pause();
  }, [soundtrackPlayer]);

  const toggleSound = () => {
    if (musicUrl) {
      if (soundtrackStatus.playing) {
        soundtrackPlayer.pause();
      } else {
        player.muted = true;
        player.play();
        soundtrackPlayer.play();
      }
      return;
    }
    const nextMuted = !muted;
    setMuted(nextMuted);
    player.muted = nextMuted;
  };

  const soundtrackPlaying = !!musicUrl && soundtrackStatus.playing;
  const isMuted = musicUrl ? !soundtrackPlaying : muted;

  return (
    <View style={styles.videoFrame}>
      <VideoView
        player={player}
        style={styles.video}
        contentFit="contain"
        nativeControls
      />
      <TouchableOpacity
        style={styles.reelSoundButton}
        onPress={toggleSound}
        accessibilityRole="button"
        accessibilityLabel={musicUrl
          ? (soundtrackPlaying ? 'Pause reel soundtrack' : 'Play reel with soundtrack')
          : (muted ? 'Turn reel sound on' : 'Mute reel')}
      >
        <Ionicons
          name={musicUrl
            ? (soundtrackPlaying ? 'pause-circle' : 'musical-notes')
            : (isMuted ? 'volume-mute' : 'volume-high')}
          size={22}
          color="#fff"
        />
      </TouchableOpacity>
      {!!musicUrl && !!musicName && (
        <View style={{ position: 'absolute', left: 12, right: 56, bottom: 14, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.62)' }}>
          <Text numberOfLines={1} style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>♫ {musicProvider === 'itunes' ? 'Preview · ' : 'Original audio · '}{musicName}</Text>
        </View>
      )}
    </View>
  );
}

export default function ReelsScreen({ currentUserId }) {
  const [userId, setUserId] = useState(currentUserId || null);
  const [reels, setReels] = useState([]);
  const [caption, setCaption] = useState('');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [commentsVisible, setCommentsVisible] = useState(false);
  const [selectedReel, setSelectedReel] = useState(null);
  const [pollResults, setPollResults] = useState({});
  const [pollBusy, setPollBusy] = useState({});

  // Get authenticated user
  useEffect(() => {
    let mounted = true;

    async function getUser() {
      const { data, error } = await supabase.auth.getUser();

      if (error) {
        console.log('User error:', error.message);
        return;
      }

      if (mounted && data.user) {
        setUserId(data.user.id);
      }
    }

    getUser();

    return () => {
      mounted = false;
    };
  }, []);

  // Load real reels from Supabase
  const loadReels = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('reels')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      const rows = data || [];
      const taggedIds = rows.flatMap(item => Array.isArray(item.editor_data?.taggedPeople)
        ? item.editor_data.taggedPeople.map(person => typeof person === 'string' ? null : person?.id)
        : []).filter(Boolean);
      const profileIds = [...new Set([...rows.map(item => item.user_id).filter(Boolean), ...taggedIds])];
      let profileMap = {};

      if (profileIds.length) {
        const { data: profiles, error: profileError } = await supabase
          .from('profiles')
          .select('id, display_name, username, avatar_url, created_at')
          .in('id', profileIds);

        if (profileError) throw profileError;
        profileMap = Object.fromEntries((profiles || []).map(profile => [profile.id, profile]));
      }

      const pollIds = rows.filter(item => item.editor_data?.pollQuestion && Array.isArray(item.editor_data?.pollOptions)).map(item => item.id);
      if (pollIds.length) {
        const { data: totalsRows, error: totalsError } = await supabase
          .from('reel_poll_totals')
          .select('reel_id, option_index, vote_count')
          .in('reel_id', pollIds);
        if (totalsError) {
          console.log('Poll totals unavailable:', totalsError.message);
        } else {
          const totals = {};
          (totalsRows || []).forEach(row => {
            if (!totals[row.reel_id]) totals[row.reel_id] = [0, 0];
            if (row.option_index === 0 || row.option_index === 1) totals[row.reel_id][row.option_index] = Number(row.vote_count) || 0;
          });
          setPollResults(totals);
        }
      } else {
        setPollResults({});
      }

      setReels(rows.map(item => ({
        ...item,
        author: profileMap[item.user_id] || null,
        taggedProfiles: Array.isArray(item.editor_data?.taggedPeople)
          ? item.editor_data.taggedPeople.map(person => {
              if (typeof person === 'string') return person;
              const profile = profileMap[person?.id] || person;
              return profile?.username || person?.username || profile?.display_name || person?.displayName || '';
            }).filter(Boolean)
          : [],
      })));
    } catch (error) {
      console.log('Reels loading error:', error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial loading and realtime updates
  useEffect(() => {
    loadReels();

    const channel = supabase
      .channel('worldlink-reels-feed')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'reels',
        },
        () => {
          loadReels();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'reel_poll_totals',
        },
        () => {
          loadReels();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadReels]);

  // Pick and upload video
  const uploadReel = async () => {
    if (!userId) {
      Alert.alert('Login required', 'Please log in first.');
      return;
    }

    const permission =
      await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      Alert.alert(
        'Permission required',
        'Allow access to your videos.'
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Videos,
      allowsEditing: false,
      quality: 1,
    });

    if (result.canceled || !result.assets?.length) return;

    const asset = result.assets[0];

    if (!asset.uri) return;

    try {
      setUploading(true);

      const extension =
        asset.fileName?.split('.').pop() ||
        asset.mimeType?.split('/').pop() ||
        'mp4';

      const filePath = `${userId}/${Date.now()}.${extension}`;

      // Read video as binary data
      const base64 = await FileSystem.readAsStringAsync(
        asset.uri,
        {
          encoding: FileSystem.EncodingType.Base64,
        }
      );

      const fileData = decode(base64);

      // Upload video to Supabase Storage
      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(filePath, fileData, {
          contentType: asset.mimeType || 'video/mp4',
          upsert: false,
        });

      if (uploadError) throw uploadError;

      const { data: publicData } = supabase.storage
        .from(BUCKET)
        .getPublicUrl(filePath);

      const videoUrl = publicData.publicUrl;

      // Save reel in Supabase database
      const { data, error: insertError } = await supabase
        .from('reels')
        .insert({
          user_id: userId,
          video_url: videoUrl,
          caption: caption.trim(),
        })
        .select()
        .single();

      if (insertError) throw insertError;

      setReels(previous => [data, ...previous]);
      setCaption('');

      Alert.alert(
        'Success',
        'Your reel has been published!'
      );

    } catch (error) {
      console.log('Upload error:', error);

      Alert.alert(
        'Upload failed',
        error.message || 'Could not upload your reel.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handlePollVote = async (reel, optionIndex) => {
    if (!userId) {
      Alert.alert('Sign in required', 'Sign in to vote in this poll.');
      return;
    }
    if (pollBusy[reel.id]) return;
    const options = reel.editor_data?.pollOptions;
    if (!Array.isArray(options) || options.length !== 2) return;
    setPollBusy(current => ({ ...current, [reel.id]: true }));
    try {
      const { error: removeError } = await supabase
        .from('reel_poll_votes')
        .delete()
        .eq('reel_id', reel.id)
        .eq('voter_id', userId);
      if (removeError) throw removeError;

      const { error: insertError } = await supabase
        .from('reel_poll_votes')
        .insert({ reel_id: reel.id, voter_id: userId, option_index: optionIndex });
      if (insertError) throw insertError;

      const { data: totalsRows, error: countError } = await supabase
        .from('reel_poll_totals')
        .select('option_index, vote_count')
        .eq('reel_id', reel.id);
      if (countError) throw countError;
      const totals = [0, 0];
      (totalsRows || []).forEach(row => {
        if (row.option_index === 0 || row.option_index === 1) totals[row.option_index] = Number(row.vote_count) || 0;
      });
      setPollResults(current => ({ ...current, [reel.id]: totals }));
    } catch (error) {
      Alert.alert('Vote not saved', error?.message || 'Please try again.');
    } finally {
      setPollBusy(current => ({ ...current, [reel.id]: false }));
    }
  };

  // Render individual reel
  const renderReel = ({ item }) => (
    <View style={styles.reelContainer}>

      <ReelVideo videoUrl={item.video_url} musicUrl={item.audio_url || item.music_preview_url || null} musicName={item.audio_name || item.music_title || item.music_artist || 'Reel soundtrack'} musicProvider={item.music_provider} />

      <View style={styles.reelInfo}>
        <View style={styles.reelAuthorBlock}>
          <Text style={styles.username}>
            {item.author?.display_name || (item.author?.username ? '@' + item.author.username : 'WorldLink member')}
          </Text>
          <Text style={styles.authorHandle}>
            {item.author?.username ? '@' + item.author.username : 'WorldLink creator'}
          </Text>
        </View>

        {!!item.caption && (
          <Text style={styles.caption}>
            {item.caption}
          </Text>
        )}

        {!!item.editor_data?.location && (
          <Text style={{ color: '#AFC8FF', fontSize: 11, marginTop: 7 }}>
            <Ionicons name="location-outline" size={12} color="#AFC8FF" /> {item.editor_data.location}
          </Text>
        )}
        {!!item.taggedProfiles?.length && (
          <Text style={{ color: '#D6D9E0', fontSize: 11, marginTop: 6 }}>
            Tagged: {item.taggedProfiles.map(name => '@' + name).join(', ')}
          </Text>
        )}
        {!!item.editor_data?.pollQuestion && Array.isArray(item.editor_data?.pollOptions) && (
          <View style={{ marginTop: 9, padding: 12, borderRadius: 12, backgroundColor: '#17213B' }}>
            <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '800' }}>{item.editor_data.pollQuestion}</Text>
            {(item.editor_data.pollOptions || []).slice(0, 2).map((option, index) => {
              const totals = pollResults[item.id] || [0, 0];
              const total = totals[0] + totals[1];
              const percent = total ? Math.round((totals[index] / total) * 100) : 0;
              return (
                <TouchableOpacity key={index} disabled={!!pollBusy[item.id]} onPress={() => handlePollVote(item, index)} style={{ marginTop: 9, minHeight: 40, borderRadius: 9, borderWidth: 1, borderColor: '#53627E', paddingHorizontal: 10, justifyContent: 'center', overflow: 'hidden' }}>
                  <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: percent + '%', backgroundColor: 'rgba(69,116,230,0.28)' }} />
                  <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                    <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '700', flex: 1 }}>{option}</Text>
                    <Text style={{ color: '#C7D5F4', fontSize: 11 }}>{total ? percent + '%' : 'Vote'}</Text>
                  </View>
                </TouchableOpacity>
              );
            })}
            <Text style={{ color: '#AAB8D4', fontSize: 10, marginTop: 7 }}>{(pollResults[item.id] || [0, 0]).reduce((a, b) => a + b, 0)} votes · Tap an option to vote or change your vote</Text>
          </View>
        )}
        {!!item.editor_data?.prompt && (
          <View style={{ marginTop: 8, padding: 11, borderRadius: 11, backgroundColor: '#17213B' }}>
            <Text style={{ color: '#FFFFFF', fontSize: 12, fontWeight: '800' }}>Prompt</Text>
            <Text style={{ color: '#E7EAF0', fontSize: 12, marginTop: 4 }}>{item.editor_data.prompt}</Text>
          </View>
        )}
        {!!item.editor_data?.aiLabel && (
          <Text style={{ color: '#AFC8FF', fontSize: 10, marginTop: 7 }}>AI-labelled content</Text>
        )}

        <Text style={styles.date}>
          {item.created_at
            ? new Date(item.created_at).toLocaleDateString()
            : ''}
        </Text>

        <TouchableOpacity
          style={styles.commentsButton}
          onPress={() => {
            setSelectedReel(item);
            setCommentsVisible(true);
          }}
          accessibilityRole="button"
          accessibilityLabel="Open reel comments"
        >
          <Ionicons name="chatbubble-ellipses-outline" size={19} color="#FFFFFF" />
          <Text style={styles.commentsButtonText}>Comments</Text>
        </TouchableOpacity>
      </View>

    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      <View style={styles.header}>
        <Text style={styles.headerTitle}>Reels</Text>

        <TouchableOpacity
          onPress={uploadReel}
          disabled={uploading}
          style={styles.createButton}
        >
          <Ionicons
            name="add-circle"
            size={25}
            color="#fff"
          />

          <Text style={styles.createText}>
            Create
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.reelQuickCreate}>
        <TextInput
          style={styles.input}
          placeholder="Add a caption..."
          placeholderTextColor="#888"
          value={caption}
          onChangeText={setCaption}
        />
        <TouchableOpacity onPress={uploadReel} disabled={uploading} style={styles.createButton}>
          {uploading ? <ActivityIndicator color="#fff" /> : <Ionicons name="add-circle" size={22} color="#fff" />}
          <Text style={styles.createText}>Create Reel</Text>
        </TouchableOpacity>
      </View>

      {loading ? (
        <ActivityIndicator
          size="large"
          color="#287BFF"
          style={{ marginTop: 40 }}
        />
      ) : (
        <FlatList
          data={reels}
          renderItem={renderReel}
          keyExtractor={item => String(item.id)}
          contentContainerStyle={styles.feed}
          refreshing={loading}
          onRefresh={loadReels}
          ListEmptyComponent={
            <Text style={styles.empty}>
              No reels yet. Be the first to share a video!
            </Text>
          }
        />
      )}

      <CommentsSheet
        visible={commentsVisible}
        targetType="reel"
        targetId={selectedReel?.id}
        userId={userId}
        onClose={() => setCommentsVisible(false)}
      />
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
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
  },

  headerTitle: {
    color: '#fff',
    fontSize: 23,
    fontWeight: 'bold',
  },

  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#287BFF',
    padding: 10,
    borderRadius: 20,
  },

  createText: {
    color: '#fff',
    marginLeft: 5,
    fontWeight: 'bold',
  },

  uploadBox: {
    padding: 12,
    backgroundColor: '#111A33',
    margin: 10,
    borderRadius: 12,
  },

  input: {
    color: '#fff',
    padding: 12,
    backgroundColor: '#151F3D',
    borderRadius: 8,
    marginBottom: 10,
  },

  uploadButton: {
    backgroundColor: '#287BFF',
    padding: 12,
    borderRadius: 8,
    alignItems: 'center',
    flexDirection: 'row',
    justifyContent: 'center',
  },

  uploadText: {
    color: '#fff',
    fontWeight: 'bold',
    marginLeft: 8,
  },

  feed: {
    paddingBottom: 30,
  },

  reelContainer: {
    width: '100%',
    backgroundColor: '#050914',
    marginBottom: 15,
  },

  videoFrame: {
    position: 'relative',
  },

  reelSoundButton: {
    position: 'absolute',
    right: 14,
    bottom: 14,
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: '#0009',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 5,
  },

  video: {
    width: '100%',
    height: Math.max(620, Math.round(Dimensions.get('window').height * 0.90)),
    backgroundColor: '#000',
  },

  reelInfo: {
    padding: 14,
  },

  reelAuthorBlock: { marginBottom: 3 },
  username: { color: '#fff', fontWeight: '800', fontSize: 16 },
  authorHandle: { color: '#A0A0A0', fontSize: 11, marginTop: 3 },

  caption: { color: '#F2F2F2', marginTop: 7, fontSize: 13, lineHeight: 19 },

  date: { color: '#858585', marginTop: 7, fontSize: 10 },

  commentsButton: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', marginTop: 12, paddingHorizontal: 13, paddingVertical: 9, borderRadius: 18, backgroundColor: '#17213B', borderWidth: 1, borderColor: '#344365' },
  commentsButtonText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },

  empty: {
    color: '#aaa',
    textAlign: 'center',
    marginTop: 50,
    padding: 20,
  },
});
