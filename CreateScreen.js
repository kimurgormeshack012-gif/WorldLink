
import React, { useState, useEffect } from 'react';

import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Image,
  Alert,
  ActivityIndicator,
  StatusBar,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';
import { supabase } from './supabase';

const C = {
  background: '#080D20',
  surface: '#111A33',
  card: '#151F3D',
  border: '#263455',
  blue: '#287BFF',
  purple: '#8B4DFF',
  white: '#FFFFFF',
  muted: '#9BA8C7',
};

const BUCKET = 'media';
const MAX_CAPTION_LENGTH = 1000;

export default function CreateScreen({
  currentUserId,
  navigation,
  initialType,
  createType,
}) {
  const [type, setType] = useState(
    createType || initialType || 'Post'
  );

  const [caption, setCaption] = useState('');
  const [media, setMedia] = useState(null);
  const [mediaType, setMediaType] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [location, setLocation] = useState('');

  useEffect(() => {
    const selected = createType || initialType;

    if (selected) {
      const normalized =
        selected.charAt(0).toUpperCase() +
        selected.slice(1).toLowerCase();

      setType(normalized);
      setMedia(null);
      setMediaType(null);
      setCaption('');
      setLocation('');
    }
  }, [initialType, createType]);

  // SELECT MEDIA

  const chooseMedia = async (requestedType = 'all') => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Permission required',
          'Allow WorldLink to access your media.'
        );
        return;
      }

      const options = {
        mediaTypes:
          requestedType === 'video'
            ? ['videos']
            : requestedType === 'image'
            ? ['images']
            : ['images', 'videos'],
        allowsEditing: true,
        quality: 0.85,
        videoMaxDuration: 180,
      };

      const result =
        await ImagePicker.launchImageLibraryAsync(options);

      if (result.canceled || !result.assets?.length) return;

      const asset = result.assets[0];

      const isVideo =
        asset.type === 'video' ||
        asset.mimeType?.startsWith('video/');

      if (type === 'Reel' && !isVideo) {
        Alert.alert(
          'Video required',
          'Please select a video for your Reel.'
        );
        return;
      }

      setMedia(asset.uri);
      setMediaType(isVideo ? 'video' : 'image');
    } catch (error) {
      Alert.alert(
        'Media error',
        error.message || 'Could not select media.'
      );
    }
  };

  // UPLOAD MEDIA

  const uploadMedia = async () => {
    if (!media || !currentUserId) {
      throw new Error('Select media and sign in first.');
    }

    const extensionMatch = media.match(/\.([a-zA-Z0-9]+)(?:\?|$)/);

    const extension = extensionMatch
      ? extensionMatch[1].toLowerCase()
      : mediaType === 'video'
      ? 'mp4'
      : 'jpg';

    const fileName =
      `${currentUserId}/${Date.now()}.${extension}`;

    const mimeType =
      mediaType === 'video'
        ? 'video/mp4'
        : 'image/jpeg';

    const fileBase64 =
      await FileSystem.readAsStringAsync(media, {
        encoding: 'base64',
      });

    const binary = decode(fileBase64);

    const { data, error } = await supabase.storage
      .from(BUCKET)
      .upload(fileName, binary, {
        contentType: mimeType,
        upsert: false,
      });

    if (error) throw error;

    const { data: publicData } = supabase.storage
      .from(BUCKET)
      .getPublicUrl(data.path);

    if (!publicData?.publicUrl) {
      throw new Error('Could not create media URL.');
    }

    return publicData.publicUrl;
  };

  // PUBLISH POST

  const publishPost = async (mediaUrl) => {
    const { error } = await supabase
      .from('posts')
      .insert({
        user_id: currentUserId,
        caption: caption.trim() || null,
        media_url: mediaUrl,
        media_type: mediaType,
        content_type: 'post',
        location: location.trim() || null,
      });

    if (error) throw error;
  };

  // PUBLISH STORY

  const publishStory = async (mediaUrl) => {
    const { error } = await supabase
      .from('stories')
      .insert({
        user_id: currentUserId,
        media_url: mediaUrl,
        media_type:
          mediaType === 'video' ? 'video' : 'photo',
        caption: caption.trim() || null,
      });

    if (error) throw error;
  };

  // PUBLISH REEL

  const publishReel = async (mediaUrl) => {
    if (mediaType !== 'video') {
      throw new Error('A Reel must contain a video.');
    }

    const { error } = await supabase
      .from('reels')
      .insert({
        user_id: currentUserId,
        video_url: mediaUrl,
        caption: caption.trim() || null,
      });

    if (error) throw error;
  };

  // PUBLISH CONTENT

  const handlePublish = async () => {
    if (uploading) return;

    if (!currentUserId) {
      Alert.alert(
        'Sign in required',
        'Please sign in first.'
      );
      return;
    }

    if (type === 'Live') {
      Alert.alert(
        'Live streaming',
        'Live streaming is not connected yet. A streaming provider and broadcasting implementation are required.'
      );
      return;
    }

    if (!media) {
      Alert.alert(
        'Select media',
        'Choose a photo or video first.'
      );
      return;
    }

    if (
      type === 'Reel' &&
      mediaType !== 'video'
    ) {
      Alert.alert(
        'Video required',
        'Choose a video for your Reel.'
      );
      return;
    }

    if (caption.trim().length > MAX_CAPTION_LENGTH) {
      Alert.alert(
        'Caption too long',
        `Captions must be ${MAX_CAPTION_LENGTH} characters or fewer.`
      );
      return;
    }

    setUploading(true);

    try {
      const mediaUrl = await uploadMedia();

      if (type === 'Post') {
        await publishPost(mediaUrl);
      } else if (type === 'Reel') {
        await publishReel(mediaUrl);
      } else if (type === 'Story') {
        await publishStory(mediaUrl);
      }

      Alert.alert(
        'Published successfully',
        `Your ${type.toLowerCase()} was saved to WorldLink.`
      );

      setCaption('');
      setMedia(null);
      setMediaType(null);
      setLocation('');

      navigation?.navigate('Home');
    } catch (error) {
      console.log('WorldLink publishing error:', error);

      Alert.alert(
        'Publishing failed',
        error.message || 'Something went wrong.'
      );
    } finally {
      setUploading(false);
    }
  };

  // TYPE SELECTOR

  const types = [
    { name: 'Post', icon: 'images-outline' },
    { name: 'Reel', icon: 'play-circle-outline' },
    { name: 'Story', icon: 'add-circle-outline' },
    { name: 'Live', icon: 'radio-outline' },
  ];

  // MEDIA PREVIEW

  const MediaPreview = () => {
    if (!media) {
      return (
        <TouchableOpacity
          style={styles.mediaPlaceholder}
          onPress={() =>
            chooseMedia(type === 'Reel' ? 'video' : 'all')
          }
        >
          <Ionicons
            name="cloud-upload-outline"
            size={55}
            color={C.blue}
          />

          <Text style={styles.mediaTitle}>
            Add photos or videos
          </Text>

          <Text style={styles.mediaDescription}>
            Select media from your device
          </Text>

          <View style={styles.selectButton}>
            <Text style={styles.selectButtonText}>
              Select from gallery
            </Text>
          </View>
        </TouchableOpacity>
      );
    }

    return (
      <View style={styles.previewContainer}>
        {mediaType === 'image' ? (
          <Image
            source={{ uri: media }}
            style={styles.preview}
            resizeMode="cover"
          />
        ) : (
          <View style={styles.videoPreview}>
            <Ionicons
              name="videocam"
              size={55}
              color={C.white}
            />

            <Text style={styles.videoText}>
              Video selected
            </Text>
          </View>
        )}

        <TouchableOpacity
          style={styles.removeMedia}
          onPress={() => {
            setMedia(null);
            setMediaType(null);
          }}
        >
          <Ionicons
            name="close-circle"
            size={30}
            color="#FFFFFF"
          />
        </TouchableOpacity>
      </View>
    );
  };

  // LIVE SCREEN

  if (type === 'Live') {
    return (
      <ScrollView style={styles.container}>
        <StatusBar barStyle="light-content" />

        <Text style={styles.heading}>Go Live</Text>

        <View style={styles.liveCard}>
          <Ionicons
            name="radio-outline"
            size={65}
            color="#FF5252"
          />

          <Text style={styles.liveTitle}>
            Start a live broadcast
          </Text>

          <Text style={styles.description}>
            Connect with your audience through live video.
          </Text>

          <TouchableOpacity
            style={styles.publishButton}
            onPress={() =>
              Alert.alert(
                'Live streaming setup',
                'A streaming provider must be connected before broadcasting can begin.'
              )
            }
          >
            <Text style={styles.publishText}>
              Live streaming setup
            </Text>
          </TouchableOpacity>
        </View>
      </ScrollView>
    );
  }

  // MAIN CREATE SCREEN

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      <View style={styles.header}>
        <TouchableOpacity
          onPress={() => navigation?.goBack()}
        >
          <Ionicons
            name="close"
            size={28}
            color={C.white}
          />
        </TouchableOpacity>

        <Text style={styles.heading}>
          Create {type}
        </Text>

        <TouchableOpacity
          onPress={handlePublish}
          disabled={uploading}
        >
          {uploading ? (
            <ActivityIndicator color={C.blue} />
          ) : (
            <Text style={styles.nextText}>
              Share
            </Text>
          )}
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.typeSelector}
        >
          {types.map((item) => (
            <TouchableOpacity
              key={item.name}
              style={[
                styles.typeButton,
                type === item.name && styles.activeType,
              ]}
              onPress={() => {
                setType(item.name);
                setMedia(null);
                setMediaType(null);
              }}
            >
              <Ionicons
                name={item.icon}
                size={19}
                color={
                  type === item.name ? C.white : C.muted
                }
              />

              <Text
                style={[
                  styles.typeText,
                  type === item.name && styles.activeTypeText,
                ]}
              >
                {item.name}
              </Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        <MediaPreview />

        <View style={styles.form}>
          <Text style={styles.label}>
            Write a caption
          </Text>

          <TextInput
            style={styles.captionInput}
            placeholder="What's happening in your world?"
            placeholderTextColor={C.muted}
            value={caption}
            onChangeText={setCaption}
            multiline
            maxLength={MAX_CAPTION_LENGTH}
            textAlignVertical="top"
          />

          <Text style={styles.counter}>
            {caption.length}/{MAX_CAPTION_LENGTH}
          </Text>

          <Text style={styles.label}>
            Add location
          </Text>

          <View style={styles.inputRow}>
            <Ionicons
              name="location-outline"
              size={21}
              color={C.muted}
            />

            <TextInput
              style={styles.locationInput}
              placeholder="Add a location"
              placeholderTextColor={C.muted}
              value={location}
              onChangeText={setLocation}
            />
          </View>

          <Text style={styles.label}>
            Audience
          </Text>

          <View style={styles.audienceRow}>
            <Ionicons
              name="globe-outline"
              size={20}
              color={C.blue}
            />

            <Text style={styles.audienceText}>
              Public
            </Text>
          </View>

          <TouchableOpacity
            style={[
              styles.publishButton,
              uploading && { opacity: 0.6 },
            ]}
            onPress={handlePublish}
            disabled={uploading}
          >
            {uploading ? (
              <ActivityIndicator color={C.white} />
            ) : (
              <Text style={styles.publishText}>
                Publish {type}
              </Text>
            )}
          </TouchableOpacity>
        </View>
      </ScrollView>
    </View>
  );
}

// STYLES

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: C.background,
  },

  header: {
    height: 60,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    paddingHorizontal: 15,
  },

  heading: {
    color: C.white,
    fontSize: 20,
    fontWeight: '900',
  },

  nextText: {
    color: C.blue,
    fontSize: 16,
    fontWeight: '900',
  },

  typeSelector: {
    flexGrow: 0,
    marginVertical: 15,
    paddingHorizontal: 10,
  },

  typeButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    backgroundColor: C.surface,
    borderRadius: 12,
    paddingHorizontal: 15,
    paddingVertical: 11,
    marginRight: 9,
  },

  activeType: {
    backgroundColor: C.blue,
  },

  typeText: {
    color: C.muted,
    fontWeight: '700',
  },

  activeTypeText: {
    color: C.white,
  },

  mediaPlaceholder: {
    height: 290,
    marginHorizontal: 15,
    borderRadius: 20,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: C.blue,
    backgroundColor: C.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },

  mediaTitle: {
    color: C.white,
    fontSize: 17,
    fontWeight: '800',
    marginTop: 15,
  },

  mediaDescription: {
    color: C.muted,
    fontSize: 12,
    marginTop: 7,
  },

  selectButton: {
    backgroundColor: C.blue,
    paddingHorizontal: 20,
    paddingVertical: 11,
    borderRadius: 10,
    marginTop: 17,
  },

  selectButtonText: {
    color: C.white,
    fontWeight: '800',
  },

  previewContainer: {
    height: 290,
    marginHorizontal: 15,
    borderRadius: 20,
    overflow: 'hidden',
    backgroundColor: C.surface,
  },

  preview: {
    width: '100%',
    height: '100%',
  },

  videoPreview: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
  },

  videoText: {
    color: C.white,
    marginTop: 12,
    fontWeight: '800',
  },

  removeMedia: {
    position: 'absolute',
    top: 10,
    right: 10,
  },

  form: {
    padding: 16,
  },

  label: {
    color: C.white,
    fontWeight: '800',
    fontSize: 14,
    marginTop: 17,
    marginBottom: 10,
  },

  captionInput: {
    minHeight: 120,
    backgroundColor: C.surface,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: C.border,
    padding: 14,
    color: C.white,
    fontSize: 14,
  },

  counter: {
    color: C.muted,
    textAlign: 'right',
    marginTop: 5,
    fontSize: 11,
  },

  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.surface,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 13,
  },

  locationInput: {
    flex: 1,
    color: C.white,
    padding: 13,
  },

  audienceRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: C.surface,
    borderRadius: 12,
    padding: 14,
  },

  audienceText: {
    color: C.white,
    fontWeight: '700',
  },

  publishButton: {
    backgroundColor: C.blue,
    borderRadius: 13,
    padding: 16,
    alignItems: 'center',
    marginTop: 24,
    marginBottom: 25,
  },

  publishText: {
    color: C.white,
    fontSize: 15,
    fontWeight: '900',
  },

  liveCard: {
    margin: 18,
    padding: 25,
    backgroundColor: C.card,
    borderRadius: 20,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: C.border,
  },

  liveTitle: {
    color: C.white,
    fontSize: 20,
    fontWeight: '900',
    marginTop: 20,
  },

  description: {
    color: C.muted,
    textAlign: 'center',
    marginTop: 12,
    lineHeight: 21,
  },
});
