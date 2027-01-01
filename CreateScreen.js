
import React, { useState, useEffect, useRef } from 'react';

import {
  View,
  Text as NativeText,
  TextInput as NativeTextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Image,
  Alert,
  ActivityIndicator,
  StatusBar,
  PermissionsAndroid,
  Platform,
} from 'react-native';
import { LocalizedText as Text, LocalizedTextInput as TextInput } from './translations';

import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';
import { useAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { VideoView, useVideoPlayer } from 'expo-video';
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
const MAX_AUDIO_SIZE = 15 * 1024 * 1024;
const storyToolStyle = { width: 42, height: 42, borderRadius: 22, backgroundColor: 'rgba(20,20,20,0.65)', alignItems: 'center', justifyContent: 'center' };
const storyPillStyle = { backgroundColor: 'rgba(0,0,0,0.62)', paddingHorizontal: 12, paddingVertical: 10, borderRadius: 12 };

function StoryVideoPreview({ uri }) {
  const player = useVideoPlayer({ uri }, instance => { instance.loop = true; instance.muted = true; });
  useEffect(() => { player.play(); return () => player.pause(); }, [player]);
  return <VideoView player={player} style={{ width: '100%', height: '100%' }} contentFit="cover" nativeControls={false} />;
}


function ReelEditorPreview({ uri, audioUri, musicPreviewUri, textOverlay, sticker, onTogglePlay }) {
  const player = useVideoPlayer({ uri }, instance => { instance.loop = true; instance.muted = false; });
  const soundtrack = useAudioPlayer(null);
  const [playing, setPlaying] = useState(true);
  useEffect(() => {
    player.play();
    const source = audioUri || musicPreviewUri;
    if (source) {
      try { soundtrack.replace(source); soundtrack.play(); } catch (error) { console.log('Reel soundtrack preview error:', error); }
    }
    return () => { try { player.pause(); soundtrack.pause(); } catch (_) {} };
  }, [uri, audioUri, musicPreviewUri, player, soundtrack]);
  const toggle = () => {
    if (playing) { player.pause(); soundtrack.pause(); }
    else { player.play(); if (audioUri || musicPreviewUri) soundtrack.play(); }
    setPlaying(!playing);
    onTogglePlay?.(!playing);
  };
  return (
    <View style={{ flex: 1, backgroundColor: '#080808' }}>
      <VideoView player={player} style={StyleSheet.absoluteFillObject} contentFit="contain" nativeControls={false} />
      {!!textOverlay && <Text style={{ position: 'absolute', top: '42%', left: 20, right: 20, color: '#FFFFFF', fontSize: 27, fontWeight: '900', textAlign: 'center', textShadowColor: '#000000', textShadowRadius: 8 }}>{textOverlay}</Text>}
      {!!sticker && <Text style={{ position: 'absolute', top: '20%', alignSelf: 'center', fontSize: 46 }}>{sticker}</Text>}
      <TouchableOpacity onPress={toggle} style={{ position: 'absolute', alignSelf: 'center', top: '46%', width: 58, height: 58, borderRadius: 30, backgroundColor: 'rgba(0,0,0,0.38)', alignItems: 'center', justifyContent: 'center' }}>
        <Ionicons name={playing ? 'pause' : 'play'} size={30} color="#FFFFFF" />
      </TouchableOpacity>
    </View>
  );
}

export default function CreateScreen({
  currentUserId,
  navigation,
  initialType,
  createType,
  selectedMusicFromSearch,
  existingStoryFromHome,
  storyDraft,
}) {
  const [type, setType] = useState(
    createType || initialType || 'Post'
  );

  const [caption, setCaption] = useState('');
  const [media, setMedia] = useState(null);
  const [mediaType, setMediaType] = useState(null);

  const [audio, setAudio] = useState(null);
  const [selectedMusic, setSelectedMusic] = useState(null);
  const [editingStoryId, setEditingStoryId] = useState(null);
  const [storyTextOverlay, setStoryTextOverlay] = useState('');
  const [storySticker, setStorySticker] = useState('');
  const [storyFilter, setStoryFilter] = useState('none');
  const [storyFit, setStoryFit] = useState('cover');
  const [storyScale, setStoryScale] = useState(1);
  const [storyStrokes, setStoryStrokes] = useState([]);
  const [activeStroke, setActiveStroke] = useState(null);
  const [brushColor, setBrushColor] = useState('#FFFFFF');
  const [audioPlaying, setAudioPlaying] = useState(false);
  const [audioUploading, setAudioUploading] = useState(false);

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [postingProfile, setPostingProfile] = useState({ name: 'Your story', avatar: null });
  const [location, setLocation] = useState('');
  const [liveAudience, setLiveAudience] = useState('Followers');
  const [storyAudience, setStoryAudience] = useState('everyone');
  const [drafts, setDrafts] = useState([]);
  const [draftLoading, setDraftLoading] = useState(false);
  const [storyOptions, setStoryOptions] = useState([]);
  const [selectedStoryIds, setSelectedStoryIds] = useState([]);
  const [reelDetailsVisible, setReelDetailsVisible] = useState(false);
  const [reelAiLabel, setReelAiLabel] = useState(false);
  const [reelTagInputVisible, setReelTagInputVisible] = useState(false);
  const [reelTagSearch, setReelTagSearch] = useState('');
  const [reelTagResults, setReelTagResults] = useState([]);
  const [reelTagLoading, setReelTagLoading] = useState(false);
  const [reelTaggedPeople, setReelTaggedPeople] = useState([]);
  const [reelPollQuestion, setReelPollQuestion] = useState('');
  const [reelPollOptionOne, setReelPollOptionOne] = useState('Yes');
  const [reelPollOptionTwo, setReelPollOptionTwo] = useState('No');
  const [reelPromptText, setReelPromptText] = useState('');


  const audioPlayer = useAudioPlayer(null);

  useEffect(() => {
    let active = true;
    const term = reelTagSearch.trim().replace(/^@/, '');
    if (!reelTagInputVisible || term.length < 2) {
      setReelTagResults([]);
      setReelTagLoading(false);
      return () => { active = false; };
    }
    setReelTagLoading(true);
    const timer = setTimeout(async () => {
      try {
        const { data, error } = await supabase
          .from('profiles')
          .select('id, username, display_name, avatar_url')
          .ilike('username', '%' + term + '%')
          .neq('id', currentUserId)
          .limit(8);
        if (error) throw error;
        if (active) setReelTagResults((data || []).filter(person => !reelTaggedPeople.some(tag => tag.id === person.id)));
      } catch (error) {
        if (active) setReelTagResults([]);
        console.log('Reel tag search error:', error?.message);
      } finally {
        if (active) setReelTagLoading(false);
      }
    }, 250);
    return () => { active = false; clearTimeout(timer); };
  }, [reelTagSearch, reelTagInputVisible, currentUserId, reelTaggedPeople]);


  useEffect(() => {
    let active = true;
    supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      const user = data?.user;
      const metadata = user?.user_metadata || {};
      setPostingProfile({
        name: metadata.username || metadata.full_name || metadata.name || 'Your story',
        avatar: metadata.avatar_url || metadata.picture || null,
      });
    }).catch(() => {});
    return () => { active = false; };
  }, []);
  const initialLibraryOpened = useRef(false);

  useEffect(() => {
    if (existingStoryFromHome?.id) {
      setType('Story'); setEditingStoryId(existingStoryFromHome.id);
      setMedia(existingStoryFromHome.media_url || null);
      setMediaType(existingStoryFromHome.media_type === 'video' ? 'video' : 'image');
      setCaption(existingStoryFromHome.caption || '');
      setStoryTextOverlay(existingStoryFromHome.editor_data?.textOverlay || '');
      setStorySticker(existingStoryFromHome.editor_data?.sticker || '');
      setStoryFilter(existingStoryFromHome.editor_data?.filter || 'none');
      setStoryAudience(existingStoryFromHome.audience || 'everyone');
      setStoryStrokes(Array.isArray(existingStoryFromHome.editor_data?.strokes) ? existingStoryFromHome.editor_data.strokes : []);
      if (existingStoryFromHome.music_track_id) setSelectedMusic({ trackId: existingStoryFromHome.music_track_id, trackName: existingStoryFromHome.music_title, artistName: existingStoryFromHome.music_artist, collectionName: existingStoryFromHome.music_album, artworkUrl100: existingStoryFromHome.music_artwork_url, previewUrl: existingStoryFromHome.music_preview_url, trackTimeMillis: existingStoryFromHome.music_duration_ms });
      if (existingStoryFromHome.audio_url) setAudio({ uri: existingStoryFromHome.audio_url, name: existingStoryFromHome.audio_name || 'Saved audio', mimeType: existingStoryFromHome.audio_mime_type || 'audio/mpeg' });
    }
  }, [existingStoryFromHome]);

  useEffect(() => {
    if (storyDraft?.media) {
      setType('Story');
      setMedia(storyDraft.media);
      setMediaType(storyDraft.mediaType || 'image');
      setCaption(storyDraft.caption || '');
      setStoryTextOverlay(storyDraft.storyTextOverlay || '');
      setStorySticker(storyDraft.storySticker || '');
      setStoryFilter(storyDraft.storyFilter || 'none');
      setStoryAudience(storyDraft.storyAudience || 'everyone');
      setStoryFit(storyDraft.storyFit || 'cover');
      setStoryScale(storyDraft.storyScale || 1);
    }
  }, [storyDraft]);

  useEffect(() => {
    if (selectedMusicFromSearch?.trackId) {
      setSelectedMusic(selectedMusicFromSearch);
      setAudio(null);
      setAudioPlaying(false);
    }
  }, [selectedMusicFromSearch]);

  useEffect(() => {
    const selected = createType || initialType;

    if (selected && !existingStoryFromHome?.id) {
      const normalized =
        selected.charAt(0).toUpperCase() +
        selected.slice(1).toLowerCase();

      setType(normalized === 'Edit story' ? 'Story' : normalized);
      setMedia(null);
      setMediaType(null);
      setCaption('');
      setLocation('');
      clearAudio();
    }
  }, [initialType, createType]);

  useEffect(() => {
    setAudioModeAsync({
      playsInSilentMode: true,
      interruptionMode: 'doNotMix',
    }).catch((error) => {
      console.log('Audio mode error:', error);
    });

    return () => {
      audioPlayer.pause();
    };
  }, []);

  useEffect(() => {
    if (type !== 'Story' || !selectedMusic?.previewUrl) return;
    try { audioPlayer.replace(selectedMusic.previewUrl); audioPlayer.play(); setAudioPlaying(true); }
    catch (error) { console.log('Story music preview error:', error); setAudioPlaying(false); }
  }, [selectedMusic, type]);

  // SELECT PHOTO OR VIDEO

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
      setStoryScale(1);
      setStoryFit('cover');
    } catch (error) {
      Alert.alert(
        'Media error',
        error.message || 'Could not select media.'
      );
    }
  };

  useEffect(() => {
    const requestedType = initialType || createType;
    if (!initialLibraryOpened.current && !existingStoryFromHome?.id && (requestedType === 'Post' || requestedType === 'Reel')) {
      initialLibraryOpened.current = true;
      const timer = setTimeout(() => chooseMedia(requestedType === 'Reel' ? 'video' : 'all'), 350);
      return () => clearTimeout(timer);
    }
  }, [initialType, createType, existingStoryFromHome]);

  const takeCreationPhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) {
        Alert.alert('Camera permission', 'Allow WorldLink to use your camera.');
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: type === 'Reel' ? ['videos'] : ['images', 'videos'],
        allowsEditing: true,
        quality: 0.9,
        videoMaxDuration: 180,
      });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      const isVideo = asset.type === 'video' || asset.mimeType?.startsWith('video/');
      if (type === 'Reel' && !isVideo) {
        Alert.alert('Video required', 'Please record or choose a video for your Reel.');
        return;
      }
      setMedia(asset.uri);
      setMediaType(isVideo ? 'video' : 'image');
      setStoryScale(1);
      setStoryFit('cover');
    } catch (error) {
      Alert.alert('Camera error', error.message || 'Could not open the camera.');
    }
  };

  const loadDrafts = async () => {
    if (!currentUserId) return [];
    setDraftLoading(true);
    try {
      const { data, error } = await supabase
        .from('worldlink_content_drafts')
        .select('*')
        .eq('user_id', currentUserId)
        .order('updated_at', { ascending: false });
      if (error) throw error;
      setDrafts(data || []);
      return data || [];
    } catch (error) {
      Alert.alert('Drafts unavailable', error.message || 'Could not load drafts.');
      return [];
    } finally {
      setDraftLoading(false);
    }
  };

  const openDrafts = async () => {
    const rows = await loadDrafts();
    if (!rows.length) {
      Alert.alert('Drafts', 'You have no saved drafts yet.');
      return;
    }
    Alert.alert('Your drafts', 'Choose a draft to continue editing.', [
      ...rows.slice(0, 4).map(draft => ({
        text: `${draft.content_type} · ${(draft.caption || 'Untitled').slice(0, 25)}`,
        onPress: () => {
          setType(draft.content_type);
          setCaption(draft.caption || '');
          setMedia(draft.media_url || null);
          setMediaType(draft.media_type || null);
          setLocation(draft.location || '');
          setAudio(draft.audio_url ? { uri: draft.audio_url, name: draft.audio_name || 'Saved audio', mimeType: draft.audio_mime_type || 'audio/mpeg' } : null);
          if (draft.audio_url) audioPlayer.replace(draft.audio_url);
        },
      })),
      { text: 'Cancel', style: 'cancel' },
    ]);
  };

  const saveDraft = async () => {
    if (!currentUserId) {
      Alert.alert('Sign in required', 'Sign in to save a draft.');
      return;
    }
    setUploading(true);
    try {
      const mediaUrl = media ? (media.startsWith('http') ? media : await uploadMedia()) : null;
      const audioData = audio ? (audio.uri.startsWith('http') ? {
        audio_url: audio.uri, audio_name: audio.name, audio_mime_type: audio.mimeType,
      } : await uploadAudio()) : null;
      const payload = {
        user_id: currentUserId,
        content_type: type,
        caption: caption.trim() || null,
        media_url: mediaUrl,
        media_type: mediaType,
        location: location.trim() || null,
        audio_url: audioData?.audio_url || null,
        audio_name: audioData?.audio_name || null,
        audio_mime_type: audioData?.audio_mime_type || null,
        updated_at: new Date().toISOString(),
      };
      const { error } = await supabase.from('worldlink_content_drafts').insert(payload);
      if (error) throw error;
      Alert.alert('Draft saved', 'Your work is saved in Drafts.');
      await loadDrafts();
    } catch (error) {
      Alert.alert('Could not save draft', error.message || 'Please try again.');
    } finally {
      setUploading(false);
    }
  };

  const loadOwnStories = async () => {
    if (!currentUserId) return;
    const { data, error } = await supabase
      .from('stories')
      .select('id,media_url,media_type,caption,created_at')
      .eq('user_id', currentUserId)
      .order('created_at', { ascending: false })
      .limit(50);
    if (error) {
      Alert.alert('Stories unavailable', error.message || 'Could not load your stories.');
      return;
    }
    setStoryOptions(data || []);
  };

  useEffect(() => {
    if (type === 'Highlight') loadOwnStories();
  }, [type, currentUserId]);

  // SELECT AUDIO

  const chooseAudio = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: 'audio/*',
        copyToCacheDirectory: true,
        multiple: false,
      });

      if (result.canceled || !result.assets?.length) return;

      const selected = result.assets[0];

      const extensionMatch =
        selected.name.match(/\.([a-zA-Z0-9]+)$/);

      const extension = extensionMatch
        ? extensionMatch[1].toLowerCase()
        : '';

      const allowedExtensions = [
        'mp3',
        'm4a',
        'aac',
        'wav',
        'ogg',
        'flac',
      ];

      const mimeType =
        selected.mimeType ||
        (extension === 'mp3'
          ? 'audio/mpeg'
          : extension === 'wav'
          ? 'audio/wav'
          : extension === 'ogg'
          ? 'audio/ogg'
          : extension === 'aac'
          ? 'audio/aac'
          : 'audio/mp4');

      if (
        !mimeType.startsWith('audio/') &&
        !allowedExtensions.includes(extension)
      ) {
        Alert.alert(
          'Unsupported audio',
          'Please select a supported audio file.'
        );
        return;
      }

      let fileSize = selected.size;

      if (!fileSize) {
        const info = await FileSystem.getInfoAsync(selected.uri);
        fileSize = info.size || 0;
      }

      if (fileSize > MAX_AUDIO_SIZE) {
        Alert.alert(
          'Audio too large',
          'Please choose an audio file smaller than 15 MB.'
        );
        return;
      }

      audioPlayer.pause();

      setAudio({
        uri: selected.uri,
        name: selected.name,
        mimeType,
      });

      setAudioPlaying(false);

      audioPlayer.replace(selected.uri);
    } catch (error) {
      console.log('Audio selection error:', error);

      Alert.alert(
        'Audio error',
        error.message || 'Could not select audio.'
      );
    }
  };

  // PREVIEW AUDIO

  const toggleAudioPreview = () => {
    if (!audio) {
      Alert.alert(
        'No audio selected',
        'Select an audio file first.'
      );
      return;
    }

    try {
      if (audioPlaying) {
        audioPlayer.pause();
        setAudioPlaying(false);
      } else {
        audioPlayer.play();
        setAudioPlaying(true);
      }
    } catch (error) {
      Alert.alert(
        'Playback error',
        error.message || 'Could not play this audio.'
      );
    }
  };

  // REMOVE AUDIO

  const clearAudio = () => {
    try {
      audioPlayer.pause();
    } catch (error) {
      console.log(error);
    }

    setAudio(null);
    setAudioPlaying(false);
  };

  // UPLOAD PHOTO OR VIDEO

  const uploadMedia = async () => {
    if (media?.startsWith('http')) return media;
    if (!media || !currentUserId) {
      throw new Error('Select media and sign in first.');
    }

    const extensionMatch =
      media.match(/\.([a-zA-Z0-9]+)(?:\?|$)/);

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

  // UPLOAD AUDIO

  const uploadAudio = async () => {
    if (!audio) return null;
    if (audio.uri?.startsWith('http')) return { audio_url: audio.uri, audio_name: audio.name, audio_mime_type: audio.mimeType };

    if (!currentUserId) {
      throw new Error('Sign in before uploading audio.');
    }

    setAudioUploading(true);

    try {
      const extensionMatch =
        audio.name.match(/\.([a-zA-Z0-9]+)$/);

      const extension = extensionMatch
        ? extensionMatch[1].toLowerCase()
        : 'mp3';

      const fileName =
        `${currentUserId}/audio/${Date.now()}.${extension}`;

      const fileBase64 =
        await FileSystem.readAsStringAsync(audio.uri, {
          encoding: 'base64',
        });

      const binary = decode(fileBase64);

      const { data, error } = await supabase.storage
        .from(BUCKET)
        .upload(fileName, binary, {
          contentType: audio.mimeType,
          upsert: false,
        });

      if (error) throw error;

      const { data: publicData } = supabase.storage
        .from(BUCKET)
        .getPublicUrl(data.path);

      if (!publicData?.publicUrl) {
        throw new Error('Could not create audio URL.');
      }

      return {
        audio_url: publicData.publicUrl,
        audio_name: audio.name,
        audio_mime_type: audio.mimeType,
      };
    } finally {
      setAudioUploading(false);
    }
  };

  // PUBLISH POST

  const publishPost = async (mediaUrl, audioData) => {
    const { error } = await supabase
      .from('posts')
      .insert({
        user_id: currentUserId,
        caption: caption.trim() || null,
        media_url: mediaUrl,
        media_type: mediaType,
        content_type: 'post',
        location: location.trim() || null,
        audio_url: audioData?.audio_url || null,
        audio_name: audioData?.audio_name || null,
        audio_mime_type: audioData?.audio_mime_type || null,
        music_provider: selectedMusic?.provider || null,
        music_track_id: selectedMusic?.trackId ? String(selectedMusic.trackId) : null,
        music_title: selectedMusic?.trackName || null,
        music_artist: selectedMusic?.artistName || null,
        music_album: selectedMusic?.collectionName || null,
        music_artwork_url: selectedMusic?.artworkUrl100 || null,
        music_preview_url: selectedMusic?.previewUrl || null,
        music_start_ms: selectedMusic ? 0 : null,
        music_duration_ms: selectedMusic?.trackTimeMillis || null,
        music_attribution: selectedMusic ? 'WorldLink cleared catalogue' : null,
        music_license_id: selectedMusic?.catalogId || null,
        music_license_territories: selectedMusic ? ['*'] : [],
      });

    if (error) throw error;
  };

  // PUBLISH STORY

  const publishStory = async (mediaUrl, audioData) => {
    const { error } = await supabase
      .from('stories')
      .insert({
        user_id: currentUserId,
        media_url: mediaUrl,
        media_type:
          mediaType === 'video' ? 'video' : 'photo',
        caption: caption.trim() || null,
        audience: storyAudience,
        audio_url: audioData?.audio_url || null,
        audio_name: audioData?.audio_name || null,
        audio_mime_type: audioData?.audio_mime_type || null,
        music_provider: selectedMusic?.provider || null,
        music_track_id: selectedMusic?.trackId ? String(selectedMusic.trackId) : null,
        music_title: selectedMusic?.trackName || null,
        music_artist: selectedMusic?.artistName || null,
        music_album: selectedMusic?.collectionName || null,
        music_artwork_url: selectedMusic?.artworkUrl100 || null,
        music_preview_url: selectedMusic?.previewUrl || null,
        music_start_ms: selectedMusic ? 0 : null,
        music_duration_ms: selectedMusic?.trackTimeMillis || null,
        music_attribution: selectedMusic ? 'WorldLink cleared catalogue' : null,
        music_license_id: selectedMusic?.catalogId || null,
        music_license_territories: selectedMusic ? ['*'] : [],
        editor_data: { version: 2, textOverlay: storyTextOverlay.trim() || null, sticker: storySticker || null, filter: storyFilter, strokes: storyStrokes,
          musicSticker: selectedMusic ? { provider: selectedMusic.provider, catalogId: selectedMusic.catalogId, trackId: String(selectedMusic.trackId), title: selectedMusic.trackName, artist: selectedMusic.artistName, album: selectedMusic.collectionName || null, artworkUrl: selectedMusic.artworkUrl100 || null, startMs: 0 } : null },
      });

    if (error) throw error;
  };

  // PUBLISH REEL

  const publishReel = async (mediaUrl, audioData) => {
    if (mediaType !== 'video') {
      throw new Error('A Reel must contain a video.');
    }
    if (reelPollQuestion.trim() && (!reelPollOptionOne.trim() || !reelPollOptionTwo.trim() || reelPollOptionOne.trim().toLowerCase() === reelPollOptionTwo.trim().toLowerCase())) {
      throw new Error('Add two different poll options before sharing your reel.');
    }

    const { data: createdReel, error } = await supabase
      .from('reels')
      .insert({
        user_id: currentUserId,
        video_url: mediaUrl,
        caption: caption.trim() || null,
        audio_url: audioData?.audio_url || null,
        audio_name: audioData?.audio_name || null,
        audio_mime_type: audioData?.audio_mime_type || null,
        music_provider: selectedMusic?.provider || (audioData ? 'device' : null),
        music_track_id: selectedMusic?.trackId ? String(selectedMusic.trackId) : null,
        music_title: selectedMusic?.trackName || audioData?.audio_name || null,
        music_artist: selectedMusic?.artistName || null,
        music_album: selectedMusic?.collectionName || null,
        music_artwork_url: selectedMusic?.artworkUrl100 || null,
        music_preview_url: selectedMusic?.previewUrl || null,
        music_start_ms: selectedMusic || audioData ? 0 : null,
        music_duration_ms: selectedMusic?.trackTimeMillis || null,
        music_attribution: selectedMusic ? 'WorldLink cleared catalogue' : (audioData ? 'User-selected audio' : null),
        music_license_id: selectedMusic?.catalogId || null,
        music_license_territories: selectedMusic ? ['*'] : [],
        editor_data: { version: 3, textOverlay: storyTextOverlay.trim() || null, sticker: storySticker || null, location: location.trim() || null, taggedPeople: reelTaggedPeople.map(person => ({ id: person.id, username: person.username, displayName: person.display_name || person.username })), pollQuestion: reelPollQuestion.trim() || null, pollOptions: reelPollQuestion.trim() ? [reelPollOptionOne.trim(), reelPollOptionTwo.trim()] : null, prompt: reelPromptText.trim() || null, aiLabel: reelAiLabel },
      })
      .select('id')
      .single();

    if (error) throw error;

    const taggedUserIds = [...new Set(reelTaggedPeople.map(person => person.id).filter(id => id && id !== currentUserId))];
    if (taggedUserIds.length) {
      const { error: notificationError } = await supabase
        .from('notifications')
        .insert(taggedUserIds.map(recipientId => ({
          recipient_id: recipientId,
          actor_id: currentUserId,
          type: 'reel_tag',
          message: postingProfile.name + ' tagged you in a reel on WorldLink.',
        })));
      if (notificationError) {
        console.log('Reel tag notification error:', notificationError.message);
      }
    }
    return createdReel?.id;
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

    if (type === 'Highlight') {
      if (!selectedStoryIds.length) {
        Alert.alert('Choose stories', 'Select at least one of your stories for this highlight.');
        return;
      }
      const chosen = storyOptions.filter(story => selectedStoryIds.includes(story.id));
      const { error } = await supabase.from('story_highlights').insert({
        user_id: currentUserId,
        title: caption.trim().slice(0, 60) || 'My Highlight',
        cover_url: chosen[0]?.media_url || null,
        story_ids: selectedStoryIds,
      });
      if (error) {
        Alert.alert('Highlight failed', error.message || 'Could not create highlight.');
        return;
      }
      Alert.alert('Highlight created', 'Your selected stories are now saved in a profile highlight.');
      setSelectedStoryIds([]);
      setCaption('');
      navigation?.navigate('Profile');
      return;
    }

    if (type === 'Live') {
      if (Platform.OS === 'android') {
        try {
          const permissions = [
            PermissionsAndroid.PERMISSIONS.CAMERA,
            PermissionsAndroid.PERMISSIONS.RECORD_AUDIO,
          ];
          const result = await PermissionsAndroid.requestMultiple(permissions);
          const denied = permissions.some(permission => result[permission] !== PermissionsAndroid.RESULTS.GRANTED);
          if (denied) {
            Alert.alert('Permissions needed', 'Allow camera and microphone access in Android settings before starting a live broadcast.');
            return;
          }
        } catch (error) {
          Alert.alert('Permission error', error?.message || 'Could not request camera and microphone access.');
          return;
        }
      }
      Alert.alert(
        'Live streaming',
        'Camera and microphone permissions are ready. Live broadcasting still needs its streaming connection before you can go live.'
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

    setUploadProgress(5);
    setUploading(true);

    try {
      audioPlayer.pause();
      setAudioPlaying(false);

      setUploadProgress(45);
      const mediaUrl = await uploadMedia();
      setUploadProgress(72);
      const audioData = await uploadAudio();
      setUploadProgress(88);

      if (type === 'Post') {
        await publishPost(mediaUrl, audioData);
      } else if (type === 'Reel') {
        await publishReel(mediaUrl, audioData);
      } else if (type === 'Story') {
        if (editingStoryId) {
          const { error } = await supabase.from('stories').update({ media_url: mediaUrl, media_type: mediaType === 'video' ? 'video' : 'photo', caption: caption.trim() || null,
            audience: storyAudience,
            audio_url: audioData?.audio_url || null, audio_name: audioData?.audio_name || null, audio_mime_type: audioData?.audio_mime_type || null,
            music_provider: selectedMusic?.provider || null, music_track_id: selectedMusic?.trackId ? String(selectedMusic.trackId) : null,
            music_title: selectedMusic?.trackName || null, music_artist: selectedMusic?.artistName || null, music_album: selectedMusic?.collectionName || null,
            music_artwork_url: selectedMusic?.artworkUrl100 || null, music_preview_url: selectedMusic?.previewUrl || null,
            music_start_ms: selectedMusic ? 0 : null, music_duration_ms: selectedMusic?.trackTimeMillis || null,
            music_attribution: selectedMusic ? 'WorldLink cleared catalogue' : null,
            music_license_id: selectedMusic?.catalogId || null, music_license_territories: selectedMusic ? ['*'] : [],
            editor_data: { version: 2, textOverlay: storyTextOverlay.trim() || null, sticker: storySticker || null, filter: storyFilter, strokes: storyStrokes,
              musicSticker: selectedMusic ? { provider: selectedMusic.provider, catalogId: selectedMusic.catalogId, trackId: String(selectedMusic.trackId), title: selectedMusic.trackName, artist: selectedMusic.artistName, album: selectedMusic.collectionName || null, artworkUrl: selectedMusic.artworkUrl100 || null, startMs: 0 } : null },
          }).eq('id', editingStoryId).eq('user_id', currentUserId);
          if (error) throw error;
        } else await publishStory(mediaUrl, audioData);
      }

      setUploadProgress(100);
      Alert.alert(
        'Published successfully',
        `Your ${type.toLowerCase()} was saved to WorldLink.`
      );

      setCaption('');
      setMedia(null);
      setMediaType(null);
      setLocation('');
      setSelectedMusic(null); setEditingStoryId(null); setStoryTextOverlay(''); setStorySticker('');
      clearAudio();

      navigation?.navigate('Home');
    } catch (error) {
      console.log('WorldLink publishing error:', error);

      Alert.alert(
        'Publishing failed',
        error.message || 'Something went wrong.'
      );
    } finally {
      setUploading(false);
      setUploadProgress(0);
    }
  };

  // TYPE SELECTOR

  const types = [
    { name: 'Post', icon: 'images-outline' },
    { name: 'Reel', icon: 'play-circle-outline' },
    { name: 'Story', icon: 'add-circle-outline' },
    { name: 'Highlight', icon: 'star-outline' },
    { name: 'Live', icon: 'radio-outline' },
  ];

  // MEDIA PREVIEW

  const MediaPreview = () => {
    if (type === 'Highlight') {
      return (
        <View style={styles.highlightPicker}>
          <Text style={styles.highlightTitle}>Choose stories for your highlight</Text>
          <Text style={styles.highlightHint}>Select one or more stories you have shared.</Text>
          {storyOptions.length === 0 ? (
            <Text style={styles.highlightHint}>No stories found yet. Publish a story first.</Text>
          ) : storyOptions.map(story => {
            const selected = selectedStoryIds.includes(story.id);
            return (
              <TouchableOpacity key={story.id} style={styles.highlightStoryRow} onPress={() => setSelectedStoryIds(previous => selected ? previous.filter(id => id !== story.id) : [...previous, story.id])}>
                <Image source={{ uri: story.media_url }} style={styles.highlightStoryThumb} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.highlightStoryText} numberOfLines={1}>{story.caption || 'Your story'}</Text>
                  <Text style={styles.highlightHint}>{new Date(story.created_at).toLocaleDateString()}</Text>
                </View>
                <Ionicons name={selected ? 'checkbox' : 'square-outline'} size={25} color={selected ? C.blue : C.muted} />
              </TouchableOpacity>
            );
          })}
          <Text style={styles.highlightHint}>{selectedStoryIds.length} stories selected</Text>
        </View>
      );
    }
    if (!media) {
      return (
        <View style={styles.galleryEmptyArea}>
          <TouchableOpacity style={styles.galleryCameraTile} onPress={takeCreationPhoto} accessibilityLabel="Open camera">
            <Ionicons name="camera" size={39} color="#FFFFFF" />
          </TouchableOpacity>
          <TouchableOpacity style={styles.galleryOpenPhoneButton} onPress={() => chooseMedia(type === 'Reel' ? 'video' : 'all')}>
            <Ionicons name="images-outline" size={22} color="#FFFFFF" />
            <Text style={styles.galleryOpenPhoneText}>Choose from phone</Text>
          </TouchableOpacity>
          <Text style={styles.mediaDescription}>Your phone's photo and video picker will open.</Text>
        </View>
      );
    }

    return (
      <View style={styles.previewContainer}>
        {mediaType === 'image' ? (
          <View style={{ width: '100%', height: 290 }}>
            <Image source={{ uri: media }} style={styles.preview} resizeMode="cover" />
            {storyFilter !== 'none' && <View pointerEvents="none" style={[StyleSheet.absoluteFillObject, { backgroundColor: ({ warm: 'rgba(255,145,65,0.20)', cool: 'rgba(55,135,255,0.18)', mono: 'rgba(25,25,25,0.38)', fade: 'rgba(255,255,255,0.25)' })[storyFilter] || 'transparent' }]} />}
            <View style={StyleSheet.absoluteFillObject} onTouchStart={(event) => { const { locationX, locationY } = event.nativeEvent; setActiveStroke({ color: brushColor, points: [{ x: locationX, y: locationY }] }); }} onTouchMove={(event) => { const { locationX, locationY } = event.nativeEvent; setActiveStroke(previous => previous ? { ...previous, points: [...previous.points, { x: locationX, y: locationY }] } : null); }} onTouchEnd={() => { if (activeStroke?.points?.length) setStoryStrokes(previous => [...previous, activeStroke]); setActiveStroke(null); }}>
              {[...storyStrokes, ...(activeStroke ? [activeStroke] : [])].map((stroke, strokeIndex) => stroke.points.slice(1).map((point, pointIndex) => { const previous = stroke.points[pointIndex]; const dx = point.x - previous.x; const dy = point.y - previous.y; const length = Math.sqrt(dx * dx + dy * dy); const angle = Math.atan2(dy, dx) * 180 / Math.PI; return <View key={`${strokeIndex}-${pointIndex}`} pointerEvents="none" style={{ position: 'absolute', left: previous.x, top: previous.y, width: length, height: 4, borderRadius: 3, backgroundColor: stroke.color, transform: [{ rotate: `${angle}deg` }], transformOrigin: 'left center' }} />; }))}
            </View>
            {!!storyTextOverlay && <Text style={{ position: 'absolute', top: '42%', left: 16, right: 16, color: '#FFFFFF', fontSize: 27, fontWeight: '900', textAlign: 'center', textShadowColor: '#000', textShadowRadius: 8 }}>{storyTextOverlay}</Text>}
            {!!storySticker && <Text style={{ position: 'absolute', top: '20%', alignSelf: 'center', fontSize: 42 }}>{storySticker}</Text>}
          </View>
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

  // FULL-SCREEN LIVE CREATION UI
  if (type === 'Live') {
    return (
      <View style={styles.liveStudio}>
        <StatusBar barStyle="light-content" backgroundColor="#050507" />
        <View style={styles.liveTopBar}>
          <TouchableOpacity onPress={() => navigation?.goBack()} style={styles.liveTopButton} accessibilityLabel="Close live studio">
            <Ionicons name="close" size={35} color="#FFFFFF" />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => Alert.alert('Live settings', 'Camera and broadcast settings will be available when live streaming is connected.')} style={styles.liveTopButton} accessibilityLabel="Live settings">
            <Ionicons name="settings" size={32} color="#FFFFFF" />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.liveSideMenuButton}
          onPress={() => Alert.alert('Live tools', 'Live effects, moderation and guest controls will appear here.')}
          accessibilityLabel="Open live tools"
        >
          <Ionicons name="menu" size={34} color="#FFFFFF" />
        </TouchableOpacity>

        <View style={styles.liveBottomArea}>
          <TouchableOpacity
            style={styles.liveAudienceButton}
            onPress={() => Alert.alert('Live audience', 'Choose who can view your live broadcast.', [
              { text: 'Followers', onPress: () => setLiveAudience('Followers') },
              { text: 'Everyone', onPress: () => setLiveAudience('Everyone') },
              { text: 'Close friends', onPress: () => setLiveAudience('Close friends') },
              { text: 'Cancel', style: 'cancel' },
            ])}
          >
            <Ionicons name="people" size={23} color="#FFFFFF" />
            <Text style={styles.liveAudienceText}>{liveAudience}</Text>
            <Ionicons name="chevron-down" size={20} color="#FFFFFF" />
          </TouchableOpacity>

          <View style={styles.liveControlRow}>
            <TouchableOpacity style={styles.liveEffectThumb} onPress={() => chooseMedia('image')}>
              <Image source={{ uri: 'https://images.unsplash.com/photo-1490750967868-88aa4486c946?w=160&h=160&fit=crop' }} style={styles.liveEffectImage} />
              <Text style={styles.liveEffectLabel}>Gallery</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.liveEffectThumb} onPress={() => Alert.alert('Effects', 'Camera effects will be available when camera preview is connected.')}>
              <View style={[styles.liveEffectImage, styles.liveEffectPlaceholder]}><Ionicons name="sparkles" size={27} color="#FFFFFF" /></View>
              <Text style={styles.liveEffectLabel}>Effects</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.liveStartButton} onPress={() => Alert.alert('Live streaming not connected', 'The Live screen design is ready, but a live video broadcasting provider must be connected before you can go live.') } accessibilityLabel="Start live broadcast">
              <View style={styles.liveStartInner}><Ionicons name="radio" size={66} color="#080808" /></View>
            </TouchableOpacity>
            <TouchableOpacity style={styles.liveEffectThumb} onPress={() => Alert.alert('Effects', 'More camera effects will appear here.')}>
              <View style={[styles.liveEffectImage, { backgroundColor: '#174C36' }]}><Ionicons name="leaf" size={26} color="#8DE7A9" /></View>
              <Text style={styles.liveEffectLabel}>Nature</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.liveEffectThumb} onPress={() => Alert.alert('Effects', 'More camera effects will appear here.')}>
              <View style={[styles.liveEffectImage, { backgroundColor: '#55545B' }]}><Ionicons name="color-filter" size={25} color="#FFFFFF" /></View>
              <Text style={styles.liveEffectLabel}>Glow</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.liveModeRow}>
            <Text style={styles.liveModeInactive}>POST</Text>
            <Text style={styles.liveModeInactive}>REEL</Text>
            <Text style={styles.liveModeActive}>LIVE</Text>
            <TouchableOpacity style={styles.liveFlipButton} onPress={() => Alert.alert('Camera', 'Camera switching will be available when the live camera preview is connected.')} accessibilityLabel="Switch camera">
              <Ionicons name="camera-reverse-outline" size={34} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  // Reel editing and Instagram-style publishing details remain in one flow.
  if (type === 'Reel' && media && mediaType === 'video' && !uploading) {
    if (reelDetailsVisible) {
      return (
        <View style={{ flex: 1, backgroundColor: '#090B0F' }}>
          <StatusBar barStyle="light-content" backgroundColor="#090B0F" />
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingBottom: 22 }}>
            <View style={{ height: 58, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 17, borderBottomWidth: 1, borderBottomColor: '#202329' }}>
              <TouchableOpacity onPress={() => setReelDetailsVisible(false)} style={{ width: 42 }}>
                <Ionicons name="arrow-back" size={26} color="#FFFFFF" />
              </TouchableOpacity>
              <Text style={{ color: '#FFFFFF', fontSize: 20, fontWeight: '900' }}>New reel</Text>
            </View>
            <View style={{ alignItems: 'center', paddingVertical: 18, backgroundColor: '#090B0F' }}>
              <View style={{ width: 190, height: 330, borderRadius: 19, overflow: 'hidden', backgroundColor: '#17191D' }}>
                <ReelEditorPreview uri={media} audioUri={audio?.uri || null} musicPreviewUri={selectedMusic?.previewUrl || null} textOverlay={storyTextOverlay} sticker={storySticker} />
                <TouchableOpacity onPress={() => setReelDetailsVisible(false)} style={{ position: 'absolute', bottom: 9, left: 12, borderRadius: 20, backgroundColor: 'rgba(0,0,0,0.68)', paddingHorizontal: 16, paddingVertical: 9, flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                  <Ionicons name="pencil" size={15} color="#FFFFFF" />
                  <Text style={{ color: '#FFFFFF', fontSize: 13, fontWeight: '800' }}>Edit cover</Text>
                </TouchableOpacity>
              </View>
            </View>
            <View style={{ borderTopWidth: 1, borderTopColor: '#202329', paddingHorizontal: 17, paddingTop: 17 }}>
              <TextInput value={caption} onChangeText={setCaption} placeholder="Write a caption and add hashtags..." placeholderTextColor="#92969F" multiline maxLength={MAX_CAPTION_LENGTH} style={{ color: '#FFFFFF', fontSize: 15, minHeight: 72, textAlignVertical: 'top' }} />
              <View style={{ flexDirection: 'row', gap: 9, marginTop: 10, marginBottom: 15 }}>
                <TouchableOpacity onPress={() => setCaption(value => value + (value.endsWith(' ') || !value ? '' : ' ') + '#')} style={{ backgroundColor: '#20242C', borderRadius: 12, paddingHorizontal: 13, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                  <Ionicons name="pricetag-outline" size={17} color="#FFFFFF" /><Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Hashtags</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setReelPollQuestion(value => value ? '' : ' ') } style={{ backgroundColor: '#20242C', borderRadius: 12, paddingHorizontal: 13, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                  <Ionicons name="list-outline" size={17} color="#FFFFFF" /><Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Poll</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setReelPromptText(value => value ? '' : ' ') } style={{ backgroundColor: '#20242C', borderRadius: 12, paddingHorizontal: 13, paddingVertical: 11, flexDirection: 'row', alignItems: 'center', gap: 7 }}>
                  <Ionicons name="chatbubble-ellipses-outline" size={17} color="#FFFFFF" /><Text style={{ color: '#FFFFFF', fontWeight: '700' }}>Prompt</Text>
                </TouchableOpacity>
              </View>
              {!!reelPollQuestion && <View style={{ marginBottom: 10 }}>
                <TextInput value={reelPollQuestion.trim() ? reelPollQuestion : ''} onChangeText={setReelPollQuestion} placeholder="Ask a poll question" placeholderTextColor="#92969F" style={{ color: '#FFFFFF', backgroundColor: '#171A20', borderRadius: 11, padding: 13, marginBottom: 8 }} />
                <TextInput value={reelPollOptionOne} onChangeText={setReelPollOptionOne} placeholder="First option" placeholderTextColor="#92969F" maxLength={40} style={{ color: '#FFFFFF', backgroundColor: '#171A20', borderRadius: 11, padding: 12, marginBottom: 7 }} />
                <TextInput value={reelPollOptionTwo} onChangeText={setReelPollOptionTwo} placeholder="Second option" placeholderTextColor="#92969F" maxLength={40} style={{ color: '#FFFFFF', backgroundColor: '#171A20', borderRadius: 11, padding: 12 }} />
              </View>}
              {!!reelPromptText && <TextInput value={reelPromptText.trim() ? reelPromptText : ''} onChangeText={setReelPromptText} placeholder="Write a prompt for viewers" placeholderTextColor="#92969F" style={{ color: '#FFFFFF', backgroundColor: '#171A20', borderRadius: 11, padding: 13, marginBottom: 10 }} />}
              <TouchableOpacity onPress={() => setReelTagInputVisible(value => !value)} style={{ minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 13 }}>
                <Ionicons name="person-add-outline" size={25} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '700', flex: 1 }}>Tag people</Text>
                <Ionicons name="chevron-forward" size={21} color="#9A9EA7" />
              </TouchableOpacity>
              {reelTagInputVisible && <View style={{ marginBottom: 10 }}>
                <TextInput value={reelTagSearch} onChangeText={setReelTagSearch} autoCapitalize="none" placeholder="Search WorldLink usernames" placeholderTextColor="#92969F" style={{ color: '#FFFFFF', backgroundColor: '#171A20', borderRadius: 11, padding: 13, marginBottom: 8 }} />
                {reelTaggedPeople.map(person => <View key={person.id} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 7 }}>
                  <Text style={{ color: '#FFFFFF', flex: 1 }}>@{person.username || person.display_name}</Text>
                  <TouchableOpacity onPress={() => setReelTaggedPeople(items => items.filter(item => item.id !== person.id))}><Ionicons name="close-circle" size={20} color="#A9ADB5" /></TouchableOpacity>
                </View>)}
                {reelTagLoading && <ActivityIndicator color="#FFFFFF" style={{ marginVertical: 8 }} />}
                {reelTagResults.map(person => <TouchableOpacity key={person.id} onPress={() => { setReelTaggedPeople(items => [...items, person]); setReelTagSearch(''); setReelTagResults([]); }} style={{ flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: '#272A30' }}>
                  {person.avatar_url ? <Image source={{ uri: person.avatar_url }} style={{ width: 30, height: 30, borderRadius: 15, marginRight: 10 }} /> : <Ionicons name="person-circle-outline" size={30} color="#A9ADB5" />}
                  <View style={{ flex: 1 }}><Text style={{ color: '#FFFFFF', fontWeight: '700' }}>{person.display_name || person.username}</Text><Text style={{ color: '#A9ADB5', fontSize: 12 }}>@{person.username}</Text></View>
                  <Ionicons name="add-circle-outline" size={21} color="#FFFFFF" />
                </TouchableOpacity>)}
                {!reelTagLoading && reelTagSearch.trim().length >= 2 && reelTagResults.length === 0 && <Text style={{ color: '#A9ADB5', fontSize: 12, paddingVertical: 8 }}>No matching usernames found.</Text>}
              </View>}
              <View style={{ minHeight: 58, flexDirection: 'row', alignItems: 'center', gap: 13 }}>
                <Ionicons name="location-outline" size={25} color="#FFFFFF" />
                <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '700' }}>Add location</Text>
                <TextInput value={location} onChangeText={setLocation} placeholder="Add a location" placeholderTextColor="#92969F" style={{ flex: 1, color: '#FFFFFF', textAlign: 'right' }} />
              </View>
              <View style={{ borderTopWidth: 1, borderTopColor: '#202329', marginTop: 9, paddingTop: 15, paddingBottom: 15 }}>
                <TouchableOpacity onPress={() => setReelAiLabel(value => !value)} style={{ flexDirection: 'row', alignItems: 'center', gap: 13 }}>
                  <Ionicons name="sparkles-outline" size={25} color="#FFFFFF" />
                  <View style={{ flex: 1 }}>
                    <Text style={{ color: '#FFFFFF', fontSize: 15, fontWeight: '800' }}>Add AI label</Text>
                    <Text style={{ color: '#A9ADB5', fontSize: 12, lineHeight: 17, marginTop: 5 }}>Label realistic AI-generated or AI-altered media when applicable.</Text>
                  </View>
                  <Ionicons name={reelAiLabel ? 'toggle' : 'toggle-outline'} size={38} color={reelAiLabel ? '#287BFF' : '#A9ADB5'} />
                </TouchableOpacity>
              </View>
            </View>
          </ScrollView>
          <View style={{ flexDirection: 'row', gap: 12, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 15, backgroundColor: '#090B0F', borderTopWidth: 1, borderTopColor: '#202329' }}>
            <TouchableOpacity onPress={saveDraft} disabled={uploading} style={{ flex: 1, minHeight: 54, borderRadius: 15, backgroundColor: '#292D34', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '900' }}>{uploading ? 'Saving…' : 'Save Draft'}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={handlePublish} disabled={uploading} style={{ flex: 1, minHeight: 54, borderRadius: 15, backgroundColor: '#514BFA', alignItems: 'center', justifyContent: 'center' }}>
              {uploading ? <ActivityIndicator color="#FFFFFF" /> : <Text style={{ color: '#FFFFFF', fontSize: 14, fontWeight: '900' }}>Share</Text>}
            </TouchableOpacity>
          </View>
        </View>
      );
    }
    return (
      <View style={{ flex: 1, backgroundColor: '#000000' }}>
        <StatusBar barStyle="light-content" backgroundColor="#000000" />
        <View style={{ flex: 1, overflow: 'hidden' }}>
          <ReelEditorPreview uri={media} audioUri={audio?.uri || null} musicPreviewUri={selectedMusic?.previewUrl || null} textOverlay={storyTextOverlay} sticker={storySticker} />
          <TouchableOpacity onPress={() => { setMedia(null); setMediaType(null); clearAudio(); setSelectedMusic(null); setReelDetailsVisible(false); }} style={{ position: 'absolute', top: 12, left: 15, width: 46, height: 46, borderRadius: 24, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="close" size={29} color="#FFFFFF" />
          </TouchableOpacity>
          <View style={{ position: 'absolute', right: 12, top: 75, gap: 13 }}>
            <TouchableOpacity onPress={() => navigation?.navigate?.('Music')} style={styles.reelSideTool}><Ionicons name="musical-notes" size={25} color="#FFFFFF" /></TouchableOpacity>
            <TouchableOpacity onPress={() => setStoryTextOverlay(value => value ? '' : 'Your text here')} style={styles.reelSideTool}><Ionicons name="text" size={24} color="#FFFFFF" /></TouchableOpacity>
            <TouchableOpacity onPress={() => Alert.alert('Stickers', 'Choose a sticker.', ['❤️','😂','🔥','⭐','🎉','✨'].map(value => ({ text: value, onPress: () => setStorySticker(value) })).concat([{ text: 'Remove sticker', onPress: () => setStorySticker('') }, { text: 'Cancel', style: 'cancel' }]))} style={styles.reelSideTool}><Ionicons name="happy-outline" size={25} color="#FFFFFF" /></TouchableOpacity>
            <TouchableOpacity onPress={() => Alert.alert('Audio', 'Choose music from the catalogue or select an audio file you own.', [{ text: 'Music catalogue', onPress: () => navigation?.navigate?.('Music') }, { text: 'Audio from phone', onPress: chooseAudio }, { text: 'Cancel', style: 'cancel' }])} style={styles.reelSideTool}><Ionicons name="volume-high" size={25} color="#FFFFFF" /></TouchableOpacity>
          </View>
          <View style={{ position: 'absolute', left: 16, right: 82, bottom: 18 }}>
            <TextInput value={caption} onChangeText={setCaption} placeholder="Add a caption..." placeholderTextColor="#E5E5E5" multiline maxLength={MAX_CAPTION_LENGTH} style={{ color: '#FFFFFF', fontSize: 15, paddingVertical: 8, textShadowColor: '#000000', textShadowRadius: 5 }} />
            {(selectedMusic || audio) ? <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7, marginTop: 8 }}>
              <Ionicons name="musical-note" size={17} color="#FFFFFF" />
              <Text numberOfLines={1} style={{ color: '#FFFFFF', fontSize: 12, flex: 1 }}>{selectedMusic?.trackName || audio?.name} {selectedMusic?.artistName ? '· ' + selectedMusic.artistName : ''}</Text>
              <TouchableOpacity onPress={() => { setSelectedMusic(null); clearAudio(); }}><Ionicons name="close-circle" size={19} color="#FFFFFF" /></TouchableOpacity>
            </View> : null}
          </View>
        </View>
        <View style={{ backgroundColor: '#050505', paddingHorizontal: 14, paddingTop: 12, paddingBottom: 18 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-around', marginBottom: 17 }}>
            {[{label:'Audio',icon:'musical-notes',action:()=>Alert.alert('Add audio','Choose a soundtrack.',[{text:'Music catalogue',onPress:()=>navigation?.navigate?.('Music')},{text:'Audio from phone',onPress:chooseAudio},{text:'Cancel',style:'cancel'}])},{label:'Text',icon:'text',action:()=>setStoryTextOverlay(value=>value?'':'Your text here')},{label:'Voice',icon:'mic',action:()=>Alert.alert('Voiceover','Choose an audio recording you own using Audio from phone.')},{label:'Captions',icon:'closed-captioning',action:()=>Alert.alert('Captions','Add spoken-word captions in the caption field or use the text tool.')},{label:'Stickers',icon:'happy',action:()=>setStorySticker(value=>value?'':'✨')}].map(tool=><TouchableOpacity key={tool.label} onPress={tool.action} style={{ alignItems:'center', gap:5, minWidth:54 }}><View style={{ width:55,height:49,borderRadius:12,backgroundColor:'#202124',alignItems:'center',justifyContent:'center' }}><Ionicons name={tool.icon} size={24} color="#FFFFFF" /></View><Text style={{ color:'#FFFFFF',fontSize:11,fontWeight:'700' }}>{tool.label}</Text></TouchableOpacity>)}
          </View>
          {!!selectedMusic && <Text style={{ color:'#B9C7E8',fontSize:11,marginBottom:9 }} numberOfLines={1}>Selected: {selectedMusic.trackName} · {selectedMusic.artistName} (catalogue preview)</Text>}
          <View style={{ flexDirection:'row',alignItems:'center',justifyContent:'space-between' }}>
            <TouchableOpacity onPress={saveDraft} disabled={uploading} style={{ backgroundColor:'#202124',borderRadius:26,paddingHorizontal:17,paddingVertical:14,flexDirection:'row',alignItems:'center',gap:8 }}><Ionicons name="bookmark-outline" size={18} color="#FFFFFF" /><Text style={{ color:'#FFFFFF',fontWeight:'800' }}>Draft</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => setReelDetailsVisible(true)} disabled={uploading} style={{ backgroundColor:'#514BFA',borderRadius:28,paddingHorizontal:26,paddingVertical:15,flexDirection:'row',alignItems:'center',gap:8 }}><Text style={{ color:'#FFFFFF',fontWeight:'900' }}>Next</Text><Ionicons name="arrow-forward" size={20} color="#FFFFFF" /></TouchableOpacity>
          </View>
        </View>
      </View>
    );
  }

  // Instagram-style upload view shown while a story is being published.
  if (type === 'Story' && uploading) {
    const initials = postingProfile.name.split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]).join('').toUpperCase() || 'W';
    return (
      <View style={{ flex: 1, backgroundColor: '#090B0F' }}>
        <StatusBar barStyle="light-content" backgroundColor="#090B0F" />
        <View style={{ height: 4, marginHorizontal: 6, marginTop: 8, backgroundColor: '#34363B', borderRadius: 4, overflow: 'hidden' }}>
          <View style={{ width: `${Math.max(3, uploadProgress)}%`, height: '100%', backgroundColor: '#D8D9DC' }} />
        </View>
        <View style={{ flex: 1, marginTop: 10, borderRadius: 7, overflow: 'hidden', backgroundColor: '#24272D' }}>
          {mediaType === 'video'
            ? <StoryVideoPreview uri={media} />
            : media
              ? <Image source={{ uri: media }} style={{ width: '100%', height: '100%' }} resizeMode={storyFit} />
              : null}
          {storyFilter !== 'none' && <View pointerEvents="none" style={[StyleSheet.absoluteFillObject, { backgroundColor: ({ warm: 'rgba(255,145,65,0.20)', cool: 'rgba(55,135,255,0.18)', mono: 'rgba(25,25,25,0.38)', fade: 'rgba(255,255,255,0.25)' })[storyFilter] || 'transparent' }]} />}
          <View style={{ position: 'absolute', top: 20, left: 18, right: 18, flexDirection: 'row', alignItems: 'center' }}>
            {postingProfile.avatar
              ? <Image source={{ uri: postingProfile.avatar }} style={{ width: 52, height: 52, borderRadius: 26, borderWidth: 1, borderColor: 'rgba(255,255,255,0.4)' }} />
              : <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: '#5B5144', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 17, fontWeight: '900' }}>{initials}</Text></View>}
            <Text numberOfLines={1} style={{ color: '#fff', fontSize: 16, fontWeight: '800', marginLeft: 12, maxWidth: '70%' }}>{postingProfile.name}</Text>
            <Text style={{ color: '#D2D3D6', fontSize: 13, marginLeft: 10 }}>now</Text>
          </View>
          {!!storyTextOverlay && <Text pointerEvents="none" style={{ position: 'absolute', top: '42%', left: 18, right: 18, color: '#fff', fontSize: 28, fontWeight: '900', textAlign: 'center', textShadowColor: '#000', textShadowRadius: 9 }}>{storyTextOverlay}</Text>}
          {!!storySticker && <Text pointerEvents="none" style={{ position: 'absolute', top: '22%', alignSelf: 'center', fontSize: 44 }}>{storySticker}</Text>}
          <View pointerEvents="none" style={{ position: 'absolute', alignSelf: 'center', top: '46%', width: 116, height: 116, borderRadius: 58, borderWidth: 2, borderColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}>
            <ActivityIndicator size="large" color="rgba(255,255,255,0.78)" />
          </View>
        </View>
        <View style={{ height: 88, paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', backgroundColor: '#090B0F' }}>
          <ActivityIndicator size="large" color="#D9DADD" />
          <Text style={{ color: '#F1F1F2', fontSize: 16, fontWeight: '600', marginLeft: 12, flex: 1 }}>Adding to story • {uploadProgress.toFixed(1)}%</Text>
          <TouchableOpacity onPress={() => Alert.alert('Adding to story', 'Your story is still being uploaded.')} style={{ width: 36, height: 48, alignItems: 'center', justifyContent: 'center' }} accessibilityLabel="Story upload options">
            <Ionicons name="ellipsis-vertical" size={23} color="#FFFFFF" />
          </TouchableOpacity>
        </View>
      </View>
    );
  }


  // Full-screen story composer. The selected media is the canvas; editing,
  // music, audience and publishing controls stay attached to this story.
  if (type === 'Story' && media) {
    return (
      <View style={{ flex: 1, backgroundColor: '#050608' }}>
        <StatusBar barStyle="light-content" backgroundColor="#050608" />
        <View style={{ flex: 1, overflow: 'hidden', backgroundColor: '#050608' }}>
          {mediaType === 'video' ? <StoryVideoPreview uri={media} /> : <Image source={{ uri: media }} style={{ width: '100%', height: '100%', transform: [{ scale: storyScale }] }} resizeMode={storyFit} />}
          {storyFilter !== 'none' && <View pointerEvents="none" style={[StyleSheet.absoluteFillObject, { backgroundColor: ({ warm: 'rgba(255,145,65,0.20)', cool: 'rgba(55,135,255,0.18)', mono: 'rgba(25,25,25,0.38)', fade: 'rgba(255,255,255,0.25)' })[storyFilter] || 'transparent' }]} />}
          {!!storyTextOverlay && <Text pointerEvents="none" style={{ position: 'absolute', top: '42%', left: 18, right: 18, color: '#fff', fontSize: 28, fontWeight: '900', textAlign: 'center', textShadowColor: '#000', textShadowRadius: 9 }}>{storyTextOverlay}</Text>}
          {!!storySticker && <Text pointerEvents="none" style={{ position: 'absolute', top: '22%', alignSelf: 'center', fontSize: 44 }}>{storySticker}</Text>}
          <View style={{ position: 'absolute', top: 0, left: 0, right: 0, paddingTop: 9, paddingHorizontal: 13, paddingBottom: 16, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: 'rgba(0,0,0,0.30)' }}>
            <TouchableOpacity onPress={() => navigation?.goBack()} style={{ width: 42, height: 42, borderRadius: 22, backgroundColor: 'rgba(20,20,20,0.65)', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="arrow-back" size={25} color="#fff" /></TouchableOpacity>
            <View style={{ flexDirection: 'row', gap: 9 }}>
              <TouchableOpacity onPress={() => setStoryFit(value => value === 'cover' ? 'contain' : 'cover')} style={storyToolStyle}><Ionicons name="crop-outline" size={22} color="#fff" /></TouchableOpacity>
              <TouchableOpacity onPress={() => setStoryScale(value => value >= 1.8 ? 1 : Math.min(1.8, value + 0.2))} style={storyToolStyle}><Ionicons name="scan" size={22} color="#fff" /></TouchableOpacity>
              <TouchableOpacity onPress={() => setStoryTextOverlay(value => value ? '' : 'Your story')} style={storyToolStyle}><Text style={{ color: '#fff', fontSize: 20, fontWeight: '800' }}>Aa</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => navigation?.navigate?.('Music', { storyDraft: { media, mediaType, caption, storyTextOverlay, storySticker, storyFilter, storyAudience, storyFit, storyScale } })} style={storyToolStyle}><Ionicons name="musical-notes" size={23} color="#fff" /></TouchableOpacity>
            </View>
          </View>
          {!!selectedMusic && <View style={{ position: 'absolute', top: 68, left: 13, maxWidth: '78%', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(15,18,30,0.86)', padding: 8, borderRadius: 12 }}>
            {selectedMusic.artworkUrl100 ? <Image source={{ uri: selectedMusic.artworkUrl100 }} style={{ width: 35, height: 35, borderRadius: 6 }} /> : <Ionicons name="musical-notes" size={22} color="#fff" />}
            <View style={{ flex: 1 }}><Text numberOfLines={1} style={{ color: '#fff', fontSize: 11, fontWeight: '800' }}>{selectedMusic.trackName}</Text><Text numberOfLines={1} style={{ color: '#ddd', fontSize: 10 }}>{selectedMusic.artistName}</Text></View>
            <TouchableOpacity onPress={toggleAudioPreview}><Ionicons name={audioPlaying ? 'pause' : 'play'} size={20} color="#fff" /></TouchableOpacity>
            <TouchableOpacity onPress={() => { audioPlayer.pause(); setSelectedMusic(null); setAudioPlaying(false); }}><Ionicons name="close" size={20} color="#fff" /></TouchableOpacity>
          </View>}
          <View style={{ position: 'absolute', left: 12, right: 12, bottom: 12, gap: 8 }}>
            <TextInput value={storyTextOverlay} onChangeText={setStoryTextOverlay} placeholder="Add text to your story" placeholderTextColor="#ddd" style={{ color: '#fff', backgroundColor: 'rgba(0,0,0,0.58)', borderRadius: 12, paddingHorizontal: 13, paddingVertical: 9 }} maxLength={100} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 7 }}>
              <TouchableOpacity onPress={() => setStorySticker(value => value ? '' : '✨')} style={storyPillStyle}><Text style={{ color: '#fff', fontWeight: '700' }}>☺ Sticker</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => setStoryFilter(value => ({ none: 'warm', warm: 'cool', cool: 'mono', mono: 'fade', fade: 'none' })[value] || 'none')} style={storyPillStyle}><Text style={{ color: '#fff', fontWeight: '700' }}>✦ Effects</Text></TouchableOpacity>
              <TouchableOpacity onPress={() => Alert.alert('Story audience', 'Choose who can view this story.', [{ text: 'Everyone', onPress: () => setStoryAudience('everyone') }, { text: 'Close friends', onPress: () => setStoryAudience('close_friends') }, { text: 'Cancel', style: 'cancel' }])} style={storyPillStyle}><Text style={{ color: '#fff', fontWeight: '700' }}>{storyAudience === 'close_friends' ? 'Close friends' : 'Your story'} ▾</Text></TouchableOpacity>
            </View>
            <TextInput value={caption} onChangeText={setCaption} placeholder="Add a caption..." placeholderTextColor="#ddd" style={{ color: '#fff', backgroundColor: 'rgba(0,0,0,0.58)', borderRadius: 12, paddingHorizontal: 13, paddingVertical: 9 }} maxLength={MAX_CAPTION_LENGTH} />
            <View style={{ flexDirection: 'row', gap: 9 }}>
              <TouchableOpacity onPress={() => chooseMedia('all')} style={{ width: 50, height: 47, borderRadius: 13, backgroundColor: 'rgba(30,30,30,0.9)', alignItems: 'center', justifyContent: 'center' }}><Ionicons name="images-outline" size={23} color="#fff" /></TouchableOpacity>
              <TouchableOpacity onPress={handlePublish} disabled={uploading} style={{ flex: 1, height: 47, borderRadius: 13, backgroundColor: '#287BFF', alignItems: 'center', justifyContent: 'center' }}>{uploading ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '900', fontSize: 15 }}>Your story</Text>}</TouchableOpacity>
              <TouchableOpacity onPress={() => { setStoryAudience('close_friends'); setTimeout(() => handlePublish(), 0); }} disabled={uploading} style={{ flex: 1, height: 47, borderRadius: 13, backgroundColor: '#12633A', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontWeight: '900', fontSize: 15 }}>★ Close Friends</Text></TouchableOpacity>
            </View>
          </View>
        </View>
      </View>
    );
  }

  // MAIN CREATE SCREEN

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" />

      <View style={styles.galleryHeader}>
        <TouchableOpacity onPress={() => navigation?.goBack()} style={styles.galleryHeaderIcon} accessibilityLabel="Close media picker">
          <Ionicons name="close" size={31} color="#FFFFFF" />
        </TouchableOpacity>
        <Text style={styles.galleryHeading}>New {type.toLowerCase()}</Text>
        <TouchableOpacity onPress={handlePublish} disabled={uploading} style={styles.galleryHeaderAction}>
          {uploading ? <ActivityIndicator color={C.blue} /> : <Text style={styles.nextText}>Share</Text>}
        </TouchableOpacity>
      </View>

      <View style={styles.galleryQuickActions}>
        <TouchableOpacity style={styles.galleryQuickButton} onPress={openDrafts}>
          <Ionicons name="scan-outline" size={27} color="#FFFFFF" />
          <Text style={styles.galleryQuickText}>Drafts</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.galleryQuickButton} onPress={() => navigation?.navigate?.('Music')}>
          <Ionicons name="musical-notes" size={27} color="#FFFFFF" />
          <Text style={styles.galleryQuickText}>Music templates</Text>
        </TouchableOpacity>
      </View>

      <View style={styles.galleryRecentsRow}>
        <TouchableOpacity style={styles.galleryRecentsButton} onPress={() => Alert.alert('Choose media', 'Choose what to browse on your phone.', [
          { text: 'All recent media', onPress: () => chooseMedia('all') },
          { text: 'Photos', onPress: () => chooseMedia('image') },
          { text: 'Videos', onPress: () => chooseMedia('video') },
          { text: 'Cancel', style: 'cancel' },
        ])}>
          <Text style={styles.galleryRecentsText}>{type === 'Highlight' ? 'Your stories' : 'Recents'}</Text>
          <Ionicons name="chevron-down" size={21} color="#FFFFFF" />
        </TouchableOpacity>
        <TouchableOpacity style={styles.gallerySelectButton} onPress={() => chooseMedia(type === 'Reel' ? 'video' : 'all')}>
          <Ionicons name="copy-outline" size={20} color="#FFFFFF" />
          <Text style={styles.gallerySelectText}>Select</Text>
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <MediaPreview />

        {type === 'Story' && <View style={{ marginHorizontal: 14, marginTop: 12, padding: 13, borderRadius: 15, backgroundColor: C.card, borderWidth: 1, borderColor: C.border }}>
          <Text style={{ color: C.white, fontWeight: '900', fontSize: 15, marginBottom: 10 }}>Story editor tools</Text>
          <TextInput value={storyTextOverlay} onChangeText={setStoryTextOverlay} placeholder="Add text to your story" placeholderTextColor={C.muted} style={{ color: C.white, backgroundColor: C.surface, borderRadius: 10, padding: 11, marginBottom: 10 }} maxLength={100} />
          <Text style={{ color: C.muted, fontSize: 11, marginBottom: 7 }}>Stickers</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>{['❤️','😂','🔥','⭐','🎉','🌍','⚽','✨'].map(item => <TouchableOpacity key={item} onPress={() => setStorySticker(item)} style={{ padding: 8, borderRadius: 9, backgroundColor: storySticker === item ? C.blue : C.surface }}><Text style={{ fontSize: 22 }}>{item}</Text></TouchableOpacity>)}<TouchableOpacity onPress={() => setStorySticker('')} style={{ padding: 8, justifyContent: 'center' }}><Text style={{ color: '#FF8888', fontSize: 11 }}>Clear</Text></TouchableOpacity></View>
          <Text style={{ color: C.muted, fontSize: 11, marginBottom: 7 }}>Photo filters</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 7, marginBottom: 12 }}>{[{id:'none',label:'Original'},{id:'warm',label:'Warm'},{id:'cool',label:'Cool'},{id:'mono',label:'B&W'},{id:'fade',label:'Fade'}].map(item => <TouchableOpacity key={item.id} onPress={() => setStoryFilter(item.id)} style={{ paddingHorizontal: 11, paddingVertical: 8, borderRadius: 9, backgroundColor: storyFilter === item.id ? C.blue : C.surface }}><Text style={{ color: C.white, fontSize: 12 }}>{item.label}</Text></TouchableOpacity>)}</View>
          <Text style={{ color: C.muted, fontSize: 11, marginBottom: 7 }}>Draw on your photo</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 9, marginBottom: 10 }}>{['#FFFFFF','#FF4D67','#FFD84D','#38D98B','#48A7FF'].map(color => <TouchableOpacity key={color} onPress={() => setBrushColor(color)} style={{ width: 27, height: 27, borderRadius: 14, backgroundColor: color, borderWidth: brushColor === color ? 3 : 1, borderColor: brushColor === color ? C.blue : '#FFFFFF' }} />)}<TouchableOpacity onPress={() => setStoryStrokes([])}><Text style={{ color: '#FF8888', fontSize: 12 }}>Clear drawing</Text></TouchableOpacity></View>
          <Text style={{ color: C.muted, fontSize: 10 }}>Draw directly on the photo preview. Text, stickers, drawing and filter settings are saved with your story.</Text>
        </View>}

        <View style={styles.galleryTypeDock}>
          {types.filter(item => item.name !== 'Live').map((item) => (
            <TouchableOpacity key={item.name} style={styles.galleryTypeTab} onPress={() => {
              setType(item.name);
              setMedia(null);
              setMediaType(null);
              setCaption('');
            }}>
              <Text style={[styles.galleryTypeText, type === item.name && styles.galleryTypeTextActive]}>{item.name.toUpperCase()}</Text>
              {type === item.name && <View style={styles.galleryTypeUnderline} />}
            </TouchableOpacity>
          ))}
        </View>

        {/* AUDIO SELECTION */}

        <View style={styles.audioSection}>
          <View style={styles.audioHeadingRow}>
            <View style={styles.audioIcon}>
              <Ionicons
                name="musical-notes"
                size={22}
                color={C.white}
              />
            </View>

            <View style={{ flex: 1 }}>
              <Text style={styles.audioTitle}>
                Add music or audio
              </Text>

              <Text style={styles.audioDescription}>
                Add a soundtrack to your {type.toLowerCase()}.
              </Text>
            </View>
          </View>

          <TouchableOpacity
            style={[styles.audioChooseButton, { marginBottom: 10 }]}
            onPress={() => navigation?.navigate?.('Music')}
          >
            <Ionicons name="search" size={20} color={C.white} />
            <Text style={styles.audioChooseText}>Search music catalogue</Text>
          </TouchableOpacity>

          {selectedMusic ? (
            <View style={styles.selectedAudio}>
              <View style={styles.selectedAudioInfo}>
                {selectedMusic.artworkUrl100 ? <Image source={{ uri: selectedMusic.artworkUrl100 }} style={{ width: 44, height: 44, borderRadius: 8 }} /> : <Ionicons name="musical-note" size={24} color={C.blue} />}
                <View style={{ flex: 1 }}>
                  <Text style={styles.selectedAudioName} numberOfLines={1}>{selectedMusic.trackName}</Text>
                  <Text style={styles.audioDescription} numberOfLines={1}>{selectedMusic.artistName} · Music sticker</Text>
                </View>
              </View>
              <TouchableOpacity onPress={() => setSelectedMusic(null)} style={styles.removeAudioButton}>
                <Ionicons name="close-circle-outline" size={20} color="#FF7777" />
                <Text style={styles.removeAudioText}>Remove</Text>
              </TouchableOpacity>
            </View>
          ) : null}

          {!audio ? (
            <TouchableOpacity
              style={styles.audioChooseButton}
              onPress={chooseAudio}
            >
              <Ionicons
                name="add-circle-outline"
                size={22}
                color={C.white}
              />

              <Text style={styles.audioChooseText}>
                Select audio from device
              </Text>
            </TouchableOpacity>
          ) : (
            <View style={styles.selectedAudio}>
              <View style={styles.selectedAudioInfo}>
                <Ionicons
                  name="musical-note"
                  size={24}
                  color={C.blue}
                />

                <View style={{ flex: 1 }}>
                  <Text
                    style={styles.selectedAudioName}
                    numberOfLines={1}
                  >
                    {audio.name}
                  </Text>

                  <Text style={styles.audioDescription}>
                    Audio selected
                  </Text>
                </View>
              </View>

              <View style={styles.audioControls}>
                <TouchableOpacity
                  style={styles.previewAudioButton}
                  onPress={toggleAudioPreview}
                >
                  <Ionicons
                    name={
                      audioPlaying
                        ? 'pause'
                        : 'play'
                    }
                    size={19}
                    color={C.white}
                  />

                  <Text style={styles.audioControlText}>
                    {audioPlaying ? 'Pause' : 'Preview'}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={styles.removeAudioButton}
                  onPress={clearAudio}
                >
                  <Ionicons
                    name="trash-outline"
                    size={19}
                    color="#FF7777"
                  />

                  <Text style={styles.removeAudioText}>
                    Remove
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <Text style={styles.audioFootnote}>
            Use audio you own or have permission to share.
          </Text>
        </View>

        <View style={styles.form}>
          <Text style={styles.label}>
            {type === 'Highlight' ? 'Highlight name' : 'Write a caption'}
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

          <TouchableOpacity style={styles.audienceRow} onPress={() => {
            if (type !== 'Story') {
              Alert.alert('Audience', 'Post and Reel audience settings are managed by your account privacy settings.');
              return;
            }
            Alert.alert('Story audience', 'Choose who can view this story.', [
              { text: 'Everyone', onPress: () => setStoryAudience('everyone') },
              { text: 'Close friends', onPress: () => setStoryAudience('close_friends') },
              { text: 'Cancel', style: 'cancel' },
            ]);
          }}>
            <Ionicons name={storyAudience === 'close_friends' && type === 'Story' ? 'people-outline' : 'globe-outline'} size={20} color={C.blue} />
            <Text style={styles.audienceText}>{type === 'Story' ? (storyAudience === 'close_friends' ? 'Close friends' : 'Everyone') : 'Public'}</Text>
            <Ionicons name="chevron-down" size={17} color={C.muted} />
          </TouchableOpacity>

          {type !== 'Highlight' && (
          <TouchableOpacity style={[styles.saveDraftButton, uploading && { opacity: 0.6 }]} onPress={saveDraft} disabled={uploading}>
            <Ionicons name="bookmark-outline" size={19} color={C.white} />
            <Text style={styles.saveDraftText}>Save to Drafts</Text>
          </TouchableOpacity>
          )}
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
                {type === 'Highlight' ? 'Create Highlight' : `Publish ${type}`}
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

  reelSideTool: { width: 48, height: 48, borderRadius: 25, backgroundColor: 'rgba(20,20,20,0.62)', alignItems: 'center', justifyContent: 'center' },
  galleryHeader: { height: 62, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 17, backgroundColor: '#000000' },
  galleryHeaderIcon: { width: 48, height: 48, alignItems: 'flex-start', justifyContent: 'center' },
  galleryHeading: { color: '#FFFFFF', fontSize: 20, fontWeight: '800' },
  galleryHeaderAction: { minWidth: 48, alignItems: 'flex-end', justifyContent: 'center' },
  galleryQuickActions: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 18, paddingTop: 13, paddingBottom: 19, backgroundColor: '#000000' },
  galleryQuickButton: { minWidth: 145, height: 57, borderRadius: 17, backgroundColor: '#202124', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 13, paddingHorizontal: 16 },
  galleryQuickText: { color: '#FFFFFF', fontSize: 16, fontWeight: '700' },
  galleryRecentsRow: { height: 75, paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#000000' },
  galleryRecentsButton: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  galleryRecentsText: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  gallerySelectButton: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: '#202124', borderRadius: 28, paddingHorizontal: 16, paddingVertical: 11 },
  gallerySelectText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  galleryEmptyArea: { minHeight: 250, marginHorizontal: 2, backgroundColor: '#171A1D', alignItems: 'center', justifyContent: 'center', gap: 15 },
  galleryCameraTile: { width: '100%', minHeight: 210, alignItems: 'center', justifyContent: 'center', backgroundColor: '#171A1D' },
  galleryOpenPhoneButton: { position: 'absolute', bottom: 22, alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: '#287BFF', paddingHorizontal: 18, paddingVertical: 12, borderRadius: 24 },
  galleryOpenPhoneText: { color: '#FFFFFF', fontWeight: '800', fontSize: 14 },
  galleryTypeDock: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-around', minHeight: 56, marginHorizontal: 8, marginTop: 16, marginBottom: 8, borderRadius: 28, backgroundColor: '#171A1D' },
  galleryTypeTab: { minWidth: 75, height: 52, alignItems: 'center', justifyContent: 'center', gap: 5 },
  galleryTypeText: { color: '#777A80', fontSize: 13, fontWeight: '800', letterSpacing: 1.2 },
  galleryTypeTextActive: { color: '#FFFFFF' },
  galleryTypeUnderline: { width: 25, height: 3, borderRadius: 2, backgroundColor: '#FFFFFF' },

  highlightPicker: { marginHorizontal: 14, padding: 16, backgroundColor: '#171A1D', borderRadius: 16, gap: 12 },
  highlightTitle: { color: '#FFFFFF', fontSize: 18, fontWeight: '800' },
  highlightHint: { color: '#A5A9B2', fontSize: 12 },
  highlightStoryRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: '#303238' },
  highlightStoryThumb: { width: 54, height: 66, borderRadius: 8, backgroundColor: '#303238' },
  highlightStoryText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  saveDraftButton: { marginTop: 12, borderRadius: 12, padding: 14, backgroundColor: '#293044', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 },
  saveDraftText: { color: '#FFFFFF', fontWeight: '800' },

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

  audioSection: {
    marginHorizontal: 15,
    marginTop: 20,
    padding: 15,
    borderRadius: 17,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
  },

  audioHeadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 15,
  },

  audioIcon: {
    width: 43,
    height: 43,
    borderRadius: 13,
    backgroundColor: C.purple,
    alignItems: 'center',
    justifyContent: 'center',
  },

  audioTitle: {
    color: C.white,
    fontSize: 15,
    fontWeight: '900',
  },

  audioDescription: {
    color: C.muted,
    fontSize: 11,
    marginTop: 4,
  },

  audioChooseButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 9,
    backgroundColor: C.blue,
    borderRadius: 12,
    padding: 14,
  },

  audioChooseText: {
    color: C.white,
    fontWeight: '800',
  },

  selectedAudio: {
    backgroundColor: C.surface,
    borderRadius: 13,
    borderWidth: 1,
    borderColor: C.border,
    padding: 12,
  },

  selectedAudioInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },

  selectedAudioName: {
    color: C.white,
    fontSize: 13,
    fontWeight: '800',
  },

  audioControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 15,
  },

  previewAudioButton: {
    flex: 1,
    backgroundColor: C.blue,
    borderRadius: 10,
    padding: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },

  audioControlText: {
    color: C.white,
    fontWeight: '800',
    fontSize: 12,
  },

  removeAudioButton: {
    flex: 1,
    backgroundColor: '#302039',
    borderRadius: 10,
    padding: 11,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
  },

  removeAudioText: {
    color: '#FF7777',
    fontWeight: '800',
    fontSize: 12,
  },

  audioFootnote: {
    color: C.muted,
    fontSize: 10,
    marginTop: 12,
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

  liveStudio: { flex: 1, backgroundColor: '#050507', justifyContent: 'space-between' },
  liveTopBar: { height: 78, paddingTop: 13, paddingHorizontal: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  liveTopButton: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  liveSideMenuButton: { position: 'absolute', left: 26, top: '47%', width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  liveBottomArea: { paddingBottom: 26, paddingHorizontal: 18 },
  liveAudienceButton: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9, marginBottom: 70, paddingHorizontal: 14, paddingVertical: 9 },
  liveAudienceText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },
  liveControlRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 62 },
  liveEffectThumb: { width: 55, alignItems: 'center', justifyContent: 'center' },
  liveEffectImage: { width: 48, height: 48, borderRadius: 25, borderWidth: 1.5, borderColor: '#33333A', alignItems: 'center', justifyContent: 'center' },
  liveEffectPlaceholder: { backgroundColor: '#36313E' },
  liveEffectLabel: { color: '#FFFFFF', fontSize: 9, marginTop: 5, fontWeight: '600' },
  liveStartButton: { width: 128, height: 128, borderRadius: 64, borderWidth: 5, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center', backgroundColor: '#050507' },
  liveStartInner: { width: 108, height: 108, borderRadius: 54, backgroundColor: '#F7F7F7', alignItems: 'center', justifyContent: 'center' },
  liveModeRow: { height: 46, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 27, position: 'relative' },
  liveModeInactive: { color: '#66666D', fontSize: 14, fontWeight: '800', letterSpacing: 2 },
  liveModeActive: { color: '#FFFFFF', fontSize: 15, fontWeight: '900', letterSpacing: 2 },
  liveFlipButton: { position: 'absolute', right: 0, width: 45, height: 45, alignItems: 'center', justifyContent: 'center' },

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
