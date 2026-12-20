import React, { useEffect, useState, useCallback } from 'react';
import {
  View, Text, TouchableOpacity, TextInput, FlatList, StyleSheet,
  ActivityIndicator, Alert, StatusBar, RefreshControl,
} from 'react-native';
import { VideoView, useVideoPlayer } from 'expo-video';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from './supabase';
import { uploadWorldLinkMedia } from './MediaStorage';

function ReelVideo({ videoUrl }) {
  const player = useVideoPlayer({ uri: videoUrl }, player => {
    player.loop = true;
  });
  return (
    <VideoView player={player} style={styles.video} contentFit="cover" nativeControls />
  );
}

export default function ReelsScreen({ currentUserId }) {
  const [userId, setUserId] = useState(currentUserId || null);
  const [reels, setReels] = useState([]);
  const [caption, setCaption] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let mounted = true;
    supabase.auth.getUser().then(({ data, error: authError }) => {
      if (authError) console.log('Reels auth:', authError.message);
      if (mounted && data?.user) setUserId(data.user.id);
    });
    return () => { mounted = false; };
  }, []);

  const loadReels = useCallback(async (refresh = false) => {
    if (refresh) setRefreshing(true);
    try {
      setError('');
      const { data, error: queryError } = await supabase
        .from('reels')
        .select('id,user_id,video_url,caption,created_at')
        .order('created_at', { ascending: false })
        .limit(60);
      if (queryError) throw queryError;

      const rows = data || [];
      const ids = [...new Set(rows.map(row => row.user_id).filter(Boolean))];
      let profileMap = {};
      if (ids.length) {
        const { data: profiles, error: profileError } = await supabase
          .from('profiles')
          .select('id,display_name,full_name,username,avatar_url')
          .in('id', ids);
        if (profileError) throw profileError;
        (profiles || []).forEach(profile => { profileMap[profile.id] = profile; });
      }
      setReels(rows.map(row => ({
        ...row,
        author: profileMap[row.user_id]?.display_name ||
          profileMap[row.user_id]?.full_name ||
          profileMap[row.user_id]?.username || 'WorldLink Member',
      })));
    } catch (err) {
      console.log('Reels loading error:', err.message);
      setError(err.message || 'Could not load reels.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadReels();
    const channel = supabase.channel('worldlink-reels-feed')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'reels' }, () => loadReels())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [loadReels]);

  const uploadReel = async () => {
    if (uploading) return;
    if (!userId) {
      Alert.alert('Login required', 'Please sign in before publishing a reel.');
      return;
    }

    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Permission required', 'Allow photo and video access to select a reel.');
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ImagePicker.MediaTypeOptions.Videos,
        allowsEditing: false,
        quality: 1,
      });
      if (result.canceled || !result.assets?.length) return;

      const asset = result.assets[0];
      if (!asset.uri) throw new Error('The selected video could not be opened.');
      if (asset.fileSize && asset.fileSize > 150 * 1024 * 1024) {
        throw new Error('Please choose a video smaller than 150 MB.');
      }

      setUploading(true);
      const uploaded = await uploadWorldLinkMedia({
        uri: asset.uri,
        folder: 'reels',
        contentType: asset.mimeType || 'video/mp4',
      });
      if (!uploaded.success) throw new Error(uploaded.error);

      const { data, error: insertError } = await supabase
        .from('reels')
        .insert({
          user_id: userId,
          video_url: uploaded.url,
          caption: caption.trim().slice(0, 2200),
        })
        .select('id,user_id,video_url,caption,created_at')
        .single();
      if (insertError) throw insertError;

      setReels(previous => [{ ...data, author: 'You' }, ...previous]);
      setCaption('');
      Alert.alert('Reel published', 'Your video is now available in WorldLink Reels.');
    } catch (err) {
      console.log('Reel upload error:', err);
      Alert.alert('Upload failed', err.message || 'Could not publish your reel.');
    } finally {
      setUploading(false);
    }
  };

  const renderReel = ({ item }) => (
    <View style={styles.reelContainer}>
      {item.video_url ? (
        <ReelVideo videoUrl={item.video_url} />
      ) : (
        <View style={styles.videoError}>
          <Ionicons name="videocam-off-outline" size={32} color="#9BA8C7" />
          <Text style={styles.empty}>Video unavailable</Text>
        </View>
      )}
      <View style={styles.reelInfo}>
        <Text style={styles.username}>{item.author || 'WorldLink Member'}</Text>
        {!!item.caption && <Text style={styles.caption}>{item.caption}</Text>}
        <Text style={styles.date}>
          {item.created_at ? new Date(item.created_at).toLocaleString() : ''}
        </Text>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Reels</Text>
        <TouchableOpacity onPress={uploadReel} disabled={uploading} style={styles.createButton}>
          <Ionicons name="add-circle" size={25} color="#fff" />
          <Text style={styles.createText}>Create</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.uploadBox}>
        <TextInput
          style={styles.input}
          placeholder="Write a caption..."
          placeholderTextColor="#888"
          value={caption}
          onChangeText={setCaption}
          maxLength={2200}
          editable={!uploading}
        />
        <TouchableOpacity style={styles.uploadButton} onPress={uploadReel} disabled={uploading}>
          {uploading ? <ActivityIndicator color="#fff" /> : (
            <>
              <Ionicons name="cloud-upload-outline" size={21} color="#fff" />
              <Text style={styles.uploadText}>Upload Reel</Text>
            </>
          )}
        </TouchableOpacity>
        <Text style={styles.helper}>Videos up to 150 MB. Choose a video you have permission to share.</Text>
      </View>

      {loading ? (
        <ActivityIndicator size="large" color="#287BFF" style={{ marginTop: 40 }} />
      ) : error && reels.length === 0 ? (
        <View style={styles.emptyState}>
          <Ionicons name="cloud-offline-outline" size={42} color="#9BA8C7" />
          <Text style={styles.emptyTitle}>Could not load Reels</Text>
          <Text style={styles.empty}>{error}</Text>
          <TouchableOpacity style={styles.retryButton} onPress={() => loadReels()}>
            <Text style={styles.retryText}>Try again</Text>
          </TouchableOpacity>
        </View>
      ) : (
        <FlatList
          data={reels}
          renderItem={renderReel}
          keyExtractor={item => String(item.id)}
          contentContainerStyle={styles.feed}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => loadReels(true)} tintColor="#287BFF" />}
          ListEmptyComponent={<Text style={styles.empty}>No reels yet. Be the first to share a video!</Text>}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#080D20' },
  header: { height: 60, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16 },
  headerTitle: { color: '#fff', fontSize: 23, fontWeight: 'bold' },
  createButton: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#287BFF', padding: 10, borderRadius: 20 },
  createText: { color: '#fff', marginLeft: 5, fontWeight: 'bold' },
  uploadBox: { padding: 12, backgroundColor: '#111A33', margin: 10, borderRadius: 12 },
  input: { color: '#fff', padding: 12, backgroundColor: '#151F3D', borderRadius: 8, marginBottom: 10 },
  uploadButton: { backgroundColor: '#287BFF', padding: 12, borderRadius: 8, alignItems: 'center', flexDirection: 'row', justifyContent: 'center' },
  uploadText: { color: '#fff', fontWeight: 'bold', marginLeft: 8 },
  helper: { color: '#929BB5', fontSize: 11, marginTop: 9, textAlign: 'center' },
  feed: { paddingBottom: 30 },
  reelContainer: { backgroundColor: '#111A33', marginBottom: 15 },
  video: { width: '100%', height: 480, backgroundColor: '#000' },
  videoError: { height: 220, alignItems: 'center', justifyContent: 'center', backgroundColor: '#080D20' },
  reelInfo: { padding: 14 },
  username: { color: '#fff', fontWeight: 'bold', fontSize: 15 },
  caption: { color: '#fff', marginTop: 7, fontSize: 14, lineHeight: 20 },
  date: { color: '#888', marginTop: 7, fontSize: 11 },
  empty: { color: '#aaa', textAlign: 'center', marginTop: 35, padding: 20 },
  emptyState: { alignItems: 'center', padding: 25, marginTop: 50 },
  emptyTitle: { color: '#fff', fontSize: 17, fontWeight: 'bold', marginTop: 12 },
  retryButton: { backgroundColor: '#287BFF', paddingHorizontal: 25, paddingVertical: 11, borderRadius: 9, marginTop: 18 },
  retryText: { color: '#fff', fontWeight: 'bold' },
});
