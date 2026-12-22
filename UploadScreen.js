
import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
  Image,
} from 'react-native';

import { VideoView, useVideoPlayer } from 'expo-video';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from './supabase';

const BUCKET = 'worldlink-stories';

export default function UploadScreen({ navigation, route }) {
  const initialType = route?.params?.type || 'post';

  const [type, setType] = useState(initialType);
  const [asset, setAsset] = useState(null);
  const [caption, setCaption] = useState('');
  const [audioUrl, setAudioUrl] = useState('');
  const [loading, setLoading] = useState(false);

  const videoPlayer = useVideoPlayer(
    asset?.type === 'video' ? asset.uri : null
  );

  const pickMedia = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Permission required',
          'Allow WorldLink to access your photos and videos.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsEditing: type !== 'reel',
        quality: 0.85,
        videoMaxDuration: 90,
      });

      if (result.canceled || !result.assets?.length) return;

      const selected = result.assets[0];

      if (type === 'reel' && selected.type !== 'video') {
        Alert.alert('Video required', 'Please select a video for your reel.');
        return;
      }

      if (
        selected.fileSize &&
        selected.fileSize > 50 * 1024 * 1024
      ) {
        Alert.alert('File too large', 'Choose a file smaller than 50 MB.');
        return;
      }

      setAsset(selected);
    } catch (error) {
      Alert.alert('Picker error', error.message);
    }
  };

  const uploadMedia = async (userId) => {
    if (!asset?.uri) throw new Error('Please select a photo or video.');

    const response = await fetch(asset.uri);
    if (!response.ok) throw new Error('Could not read selected media.');

    const fileData = await response.arrayBuffer();

    if (fileData.byteLength > 50 * 1024 * 1024) {
      throw new Error('File exceeds the 50 MB upload limit.');
    }

    const mimeType =
      asset.mimeType ||
      (asset.type === 'video' ? 'video/mp4' : 'image/jpeg');

    const extension =
      mimeType.split('/')[1]?.replace('quicktime', 'mov') || 'jpg';

    const folder = type === 'post' ? 'posts' : `${type}s`;
    const fileName =
      `${userId}/${folder}/${Date.now()}-${Math.random()
        .toString(36).slice(2)}.${extension}`;

    const { error } = await supabase.storage
      .from(BUCKET)
      .upload(fileName, fileData, {
        contentType: mimeType,
        upsert: false,
      });

    if (error) throw error;

    const { data } = supabase.storage
      .from(BUCKET)
      .getPublicUrl(fileName);

    return {
      url: data.publicUrl,
      mimeType,
      isVideo: asset.type === 'video',
    };
  };

  const publish = async () => {
    if (loading) return;

    if (!asset) {
      Alert.alert('Media required', 'Select a photo or video first.');
      return;
    }

    if (type === 'reel' && asset.type !== 'video') {
      Alert.alert('Video required', 'Reels must contain a video.');
      return;
    }

    if (!caption.trim() && !asset) {
      Alert.alert('Caption required', 'Add a caption or media.');
      return;
    }

    setLoading(true);

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !authData?.user) {
        throw new Error('Please sign in again.');
      }

      const user = authData.user;
      const uploaded = await uploadMedia(user.id);

      let result;

      if (type === 'post') {
        result = await supabase.from('posts').insert({
          user_id: user.id,
          author_id: user.id,
          body: caption.trim(),
          caption: caption.trim(),
          media_url: uploaded.url,
          media_type: uploaded.isVideo ? 'video' : 'image',
          content_type: uploaded.isVideo ? 'video' : 'image',
          audio_url: audioUrl.trim() || null,
        });
      } else if (type === 'story') {
        result = await supabase.from('stories').insert({
          user_id: user.id,
          media_url: uploaded.url,
          media_type: uploaded.isVideo ? 'video' : 'image',
          caption: caption.trim(),
          audio_url: audioUrl.trim() || null,
        });
      } else {
        result = await supabase.from('reels').insert({
          user_id: user.id,
          video_url: uploaded.url,
          caption: caption.trim(),
          audio_url: audioUrl.trim() || null,
        });
      }

      if (result.error) throw result.error;

      Alert.alert(
        'Published successfully',
        `Your WorldLink ${type} has been uploaded.`,
        [
          {
            text: 'OK',
            onPress: () => {
              setAsset(null);
              setCaption('');
              setAudioUrl('');
              if (route?.params?.onUploaded) {
                route.params.onUploaded();
              }
              navigation?.goBack?.();
            },
          },
        ]
      );
    } catch (error) {
      Alert.alert('Upload failed', error.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation?.goBack?.()}>
          <Ionicons name="arrow-back" size={25} color="#FFFFFF" />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Create on WorldLink</Text>
        <View style={{ width: 25 }} />
      </View>

      <Text style={styles.heading}>Create something amazing</Text>
      <Text style={styles.subtitle}>
        Share your moments with the WorldLink community.
      </Text>

      <View style={styles.types}>
        {['post', 'story', 'reel'].map(item => (
          <TouchableOpacity
            key={item}
            onPress={() => {
              setType(item);
              setAsset(null);
            }}
            style={[
              styles.typeButton,
              type === item && styles.activeType,
            ]}
          >
            <Text
              style={[
                styles.typeText,
                type === item && styles.activeTypeText,
              ]}
            >
              {item.toUpperCase()}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <TouchableOpacity style={styles.mediaBox} onPress={pickMedia}>
        {asset?.uri ? (
          asset.type === 'video' ? (
            <VideoView
              player={videoPlayer}
              style={styles.preview}
              contentFit="contain"
              nativeControls
            />
          ) : (
            <Image source={{ uri: asset.uri }} style={styles.preview} />
          )
        ) : (
          <>
            <Ionicons name="cloud-upload-outline" size={48} color="#9B72FF" />
            <Text style={styles.mediaTitle}>Select photo or video</Text>
            <Text style={styles.muted}>
              Maximum file size: 50 MB
            </Text>
          </>
        )}
      </TouchableOpacity>

      <TouchableOpacity style={styles.chooseButton} onPress={pickMedia}>
        <Ionicons name="images-outline" size={20} color="#FFFFFF" />
        <Text style={styles.chooseText}>
          {asset ? 'Change media' : 'Choose from gallery'}
        </Text>
      </TouchableOpacity>

      <Text style={styles.label}>Caption</Text>
      <TextInput
        style={styles.captionInput}
        placeholder="Write something for your community..."
        placeholderTextColor="#858B98"
        multiline
        value={caption}
        onChangeText={setCaption}
        maxLength={2000}
      />

      <Text style={styles.label}>Audio URL (optional)</Text>
      <TextInput
        style={styles.input}
        placeholder="Paste an audio URL"
        placeholderTextColor="#858B98"
        value={audioUrl}
        onChangeText={setAudioUrl}
        autoCapitalize="none"
      />

      <TouchableOpacity
        style={[styles.publishButton, loading && { opacity: 0.6 }]}
        onPress={publish}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color="#FFFFFF" />
        ) : (
          <>
            <Ionicons name="paper-plane" size={20} color="#FFFFFF" />
            <Text style={styles.publishText}>Publish {type}</Text>
          </>
        )}
      </TouchableOpacity>

      <Text style={styles.footer}>
        Your uploads are stored in WorldLink Supabase storage.
      </Text>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#080B13',
  },
  content: {
    padding: 20,
    paddingBottom: 50,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 30,
  },
  headerTitle: {
    color: '#FFFFFF',
    fontSize: 18,
    fontWeight: 'bold',
  },
  heading: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: 'bold',
  },
  subtitle: {
    color: '#A7AFBC',
    marginTop: 8,
    marginBottom: 22,
  },
  types: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 20,
  },
  typeButton: {
    flex: 1,
    padding: 13,
    borderRadius: 12,
    backgroundColor: '#1A1E29',
    alignItems: 'center',
  },
  activeType: {
    backgroundColor: '#7545DC',
  },
  typeText: {
    color: '#B8BDCA',
    fontWeight: 'bold',
  },
  activeTypeText: {
    color: '#FFFFFF',
  },
  mediaBox: {
    height: 260,
    backgroundColor: '#151A26',
    borderWidth: 1,
    borderColor: '#39304F',
    borderStyle: 'dashed',
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  preview: {
    width: '100%',
    height: '100%',
  },
  mediaTitle: {
    color: '#FFFFFF',
    fontSize: 17,
    fontWeight: 'bold',
    marginTop: 12,
  },
  muted: {
    color: '#858B98',
    marginTop: 7,
  },
  chooseButton: {
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#29213F',
    padding: 15,
    borderRadius: 12,
    marginTop: 15,
  },
  chooseText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  label: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    marginTop: 24,
    marginBottom: 10,
  },
  captionInput: {
    minHeight: 115,
    backgroundColor: '#171C27',
    color: '#FFFFFF',
    padding: 15,
    borderRadius: 13,
    textAlignVertical: 'top',
  },
  input: {
    backgroundColor: '#171C27',
    color: '#FFFFFF',
    padding: 15,
    borderRadius: 13,
  },
  publishButton: {
    flexDirection: 'row',
    gap: 10,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#7545DC',
    padding: 17,
    borderRadius: 14,
    marginTop: 30,
  },
  publishText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 16,
  },
  footer: {
    color: '#777F90',
    textAlign: 'center',
    marginTop: 20,
    fontSize: 12,
  },
});
