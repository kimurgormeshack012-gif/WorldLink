import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { ActivityIndicator, Animated, FlatList, Image, PanResponder, SafeAreaView, StyleSheet, TextInput, TouchableOpacity, View } from 'react-native';
import { LocalizedText as Text } from './translations';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from './supabase';

const TABS = ['For you', 'Trending', 'Saved', 'Artist music'];

export default function MusicSearchScreen({ navigation, onSelectTrack }) {
  const [query, setQuery] = useState('');
  const [activeTab, setActiveTab] = useState('For you');
  const [tracks, setTracks] = useState([]);
  const [savedTracks, setSavedTracks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searched, setSearched] = useState(false);
  const [playingTrack, setPlayingTrack] = useState(null);
  const sheetY = useRef(new Animated.Value(0)).current;
  const previewPlayer = useAudioPlayer(null);

  const closeSheet = useCallback(() => {
    Animated.timing(sheetY, { toValue: 900, duration: 190, useNativeDriver: true }).start(() => navigation?.goBack?.());
  }, [navigation, sheetY]);

  const panResponder = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => gesture.dy > 7 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
    onPanResponderMove: (_, gesture) => { if (gesture.dy > 0) sheetY.setValue(gesture.dy); },
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dy > 105 || gesture.vy > 1.1) closeSheet();
      else Animated.spring(sheetY, { toValue: 0, useNativeDriver: true, bounciness: 3 }).start();
    },
  }), [closeSheet, sheetY]);

  const search = useCallback(async (searchTerm = query) => {
    const term = searchTerm.trim();
    setLoading(true); setError(''); setSearched(true);
    try {
      const [{ data: providerResult, error: providerError }, { data: artistRows, error: artistError }] = await Promise.all([
        supabase.functions.invoke('worldlink-music-catalog', {
          body: { action: 'search', term: term || 'popular music', limit: 30 },
        }),
        supabase.from('worldlink_music_tracks')
          .select('id,source,provider,provider_track_id,title,artist_name,album_name,artwork_url,preview_url,audio_url,duration_ms')
          .eq('status', 'active').eq('source', 'artist_submission')
          .contains('territories', ['*']).overlaps('allowed_surfaces', ['post','reel','story'])
          .order('title', { ascending: true }).limit(40),
      ]);

      if (providerError) throw providerError;
      if (artistError) throw artistError;
      if (providerResult?.error) throw new Error(providerResult.error);

      const providerTracks = providerResult?.data?.tracks || providerResult?.data?.results || [];
      const epidemic = providerTracks.map(track => ({
        catalogId: 'epidemic:' + track.id,
        trackId: track.id,
        trackName: track.title || track.name || 'Untitled track',
        artistName: track.artistName || track.artist?.name || track.artist || 'Epidemic Sound artist',
        collectionName: track.albumName || track.album?.title || 'Epidemic Sound',
        artworkUrl100: track.coverArt?.url || track.artworkUrl || track.imageUrl || track.coverArtUrl || null,
        previewUrl: null,
        trackTimeMillis: track.duration ? Number(track.duration) * 1000 : track.durationMs || null,
        provider: 'epidemic_sound',
        isPreviewOnly: track.isPreviewOnly === true,
      }));

      const artists = (artistRows || []).map(track => ({
        catalogId: track.id, trackId: track.provider_track_id || track.id,
        trackName: track.title, artistName: track.artist_name,
        collectionName: track.album_name, artworkUrl100: track.artwork_url,
        previewUrl: track.preview_url || track.audio_url,
        trackTimeMillis: track.duration_ms, provider: 'artist',
      }));
      const filteredEpidemic = term
        ? epidemic
        : epidemic;
      setTracks([...filteredEpidemic, ...artists]);
    } catch (e) {
      setError(e.message || 'The live music catalogue is unavailable. Please try again.');
      setTracks([]);
    } finally { setLoading(false); }
  }, [query]);

  useEffect(() => { search('popular music'); }, []);

  const playPreview = async item => {
    try {
      await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'doNotMix' });
      if (playingTrack?.trackId === item.trackId) {
        previewPlayer.pause(); setPlayingTrack(null); return;
      }

      let streamUrl = item.previewUrl;
      if (item.provider === 'epidemic_sound') {
        const { data, error: streamError } = await supabase.functions.invoke('worldlink-music-catalog', {
          body: { action: 'stream', trackId: item.trackId },
        });
        if (streamError) throw streamError;
        if (data?.error) throw new Error(data.error);
        streamUrl = data?.data?.url || data?.data?.streamUrl || data?.data?.manifestUrl;
      }
      if (!streamUrl) throw new Error('No preview stream is available for this track.');
      previewPlayer.replace(streamUrl);
      previewPlayer.play();
      setPlayingTrack(item);
    } catch (e) {
      setError(e.message || 'Preview could not be played.');
    }
  };

  const selectTrack = async item => {
    try {
      let previewUrl = item.previewUrl;
      if (item.provider === 'epidemic_sound' && !previewUrl) {
        const { data, error: streamError } = await supabase.functions.invoke('worldlink-music-catalog', {
          body: { action: 'stream', trackId: item.trackId },
        });
        if (streamError) throw streamError;
        if (data?.error) throw new Error(data.error);
        previewUrl = data?.data?.url || data?.data?.streamUrl || data?.data?.manifestUrl || null;
      }
      onSelectTrack?.({ ...item, previewUrl });
      closeSheet();
    } catch (e) {
      setError(e.message || 'Could not load this music preview.');
    }
  };

  const toggleSaved = item => setSavedTracks(current =>
    current.some(track => track.trackId === item.trackId)
      ? current.filter(track => track.trackId !== item.trackId)
      : [...current, item]
  );

  const visibleTracks = activeTab === 'Saved' ? savedTracks : tracks;

  const renderTrack = ({ item }) => {
    const isSaved = savedTracks.some(track => track.trackId === item.trackId);
    return (
      <View style={styles.track}>
        <Image source={{ uri: item.artworkUrl100 }} style={styles.artwork} />
        <View style={styles.trackInfo}>
          <Text style={styles.trackName} numberOfLines={2}>{item.trackName}</Text>
          <Text style={styles.artist} numberOfLines={1}>{item.artistName} · {item.collectionName || 'Single'}</Text>
          <View style={styles.actions}>
            {item.previewUrl ? (
              <TouchableOpacity style={styles.preview} onPress={() => playPreview(item)}>
                <Ionicons name={playingTrack?.trackId === item.trackId ? 'pause' : 'play'} size={15} color="#fff" />
                <Text style={styles.previewText}>{playingTrack?.trackId === item.trackId ? 'Pause' : 'Preview'}</Text>
              </TouchableOpacity>
            ) : <Text style={styles.noPreview}>No preview available</Text>}
            <Text style={styles.store}>{item.provider === 'artist' ? 'Artist-cleared' : 'Licensed'}</Text>
            {onSelectTrack ? <TouchableOpacity onPress={() => selectTrack(item)}><Text style={styles.store}>Select</Text></TouchableOpacity> : null}
          </View>
        </View>
        <TouchableOpacity onPress={() => toggleSaved(item)} style={styles.saveButton}>
          <Ionicons name={isSaved ? 'bookmark' : 'bookmark-outline'} size={23} color={isSaved ? '#54B8FF' : '#fff'} />
        </TouchableOpacity>
      </View>
    );
  };

  return (
    <SafeAreaView style={styles.screen}>
      <Animated.View style={[styles.sheet, { transform: [{ translateY: sheetY }] }]}>
        <View {...panResponder.panHandlers} style={styles.dragArea}>
          <View style={styles.handle} />
          <View style={styles.topLine}>
            <TouchableOpacity onPress={closeSheet} style={styles.headerIcon}><Ionicons name="close" size={25} color="#fff" /></TouchableOpacity>
            <Text style={styles.heading}>Add music</Text>
            <View style={{ width: 38 }} />
          </View>
          <Text style={styles.subheading}>Search Epidemic Sound and artist-submitted music</Text>
        </View>

        <View style={styles.searchRow}>
          <Ionicons name="search" size={20} color="#aab4c8" />
          <TextInput value={query} onChangeText={setQuery} onSubmitEditing={() => search()} placeholder="Search songs, artists or albums" placeholderTextColor="#aab4c8" returnKeyType="search" style={styles.input} />
          <TouchableOpacity onPress={() => search()} disabled={loading || !query.trim()} style={styles.searchButton}><Text style={styles.searchButtonText}>Search</Text></TouchableOpacity>
        </View>

        <View style={styles.tabs}>
          {TABS.map(tab => (
            <TouchableOpacity key={tab} onPress={() => {
              setActiveTab(tab);
              if (tab === 'Trending' || tab === 'For you' || tab === 'Artist music') { setQuery(''); search(''); }
            }} style={[styles.tab, activeTab === tab && styles.activeTab]}>
              <Text style={[styles.tabText, activeTab === tab && styles.activeTabText]}>{tab}</Text>
            </TouchableOpacity>
          ))}
        </View>

        {loading ? <ActivityIndicator style={{ marginTop: 24 }} size="large" color="#3797F0" /> : null}
        {error ? <Text style={styles.message}>{error}</Text> : null}
        {!loading && activeTab === 'Saved' && savedTracks.length === 0 ? <Text style={styles.message}>Your saved songs will appear here.</Text> : null}
        {!loading && searched && activeTab !== 'Saved' && !error && tracks.length === 0 ? <Text style={styles.message}>No tracks found. Try another search.</Text> : null}
        <FlatList data={visibleTracks} keyExtractor={item => String(item.catalogId || item.trackId)} renderItem={renderTrack} contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled" />
        {playingTrack ? (
          <View style={styles.miniPlayer}>
            <Image source={{ uri: playingTrack.artworkUrl100 }} style={styles.miniArtwork} />
            <View style={{ flex: 1 }}>
              <Text style={styles.miniTitle} numberOfLines={1}>{playingTrack.trackName}</Text>
              <Text style={styles.miniArtist} numberOfLines={1}>{playingTrack.artistName}</Text>
            </View>
            <TouchableOpacity onPress={() => playPreview(playingTrack)} style={styles.miniControl}><Ionicons name="pause" size={22} color="#fff" /></TouchableOpacity>
            {onSelectTrack ? <TouchableOpacity onPress={() => selectTrack(playingTrack)} style={styles.miniControl}><Ionicons name="arrow-forward-circle" size={30} color="#fff" /></TouchableOpacity> : null}
          </View>
        ) : null}
        <Text style={styles.disclaimer}>Epidemic Sound previews are streamed live. Publishing tracks in posts, Reels or Stories requires the correct commercial UGC licence. Artist submissions appear only after approval.</Text>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'rgba(0,0,0,0.78)', justifyContent: 'flex-end' },
  sheet: { height: '96%', backgroundColor: '#101316', borderTopLeftRadius: 25, borderTopRightRadius: 25, overflow: 'hidden', borderWidth: 1, borderColor: '#252a32' },
  dragArea: { paddingTop: 9, paddingHorizontal: 18, paddingBottom: 10, backgroundColor: '#101316' },
  handle: { width: 42, height: 5, borderRadius: 4, backgroundColor: '#777e89', alignSelf: 'center', marginBottom: 12 },
  topLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  headerIcon: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#20252c', alignItems: 'center', justifyContent: 'center' },
  heading: { fontSize: 20, fontWeight: '800', color: '#fff' },
  subheading: { color: '#a6acb7', fontSize: 12, marginTop: 3, textAlign: 'center' },
  searchRow: { marginHorizontal: 15, marginTop: 9, marginBottom: 12, backgroundColor: '#252a31', borderRadius: 14, paddingLeft: 13, paddingRight: 7, minHeight: 51, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: '#343b46' },
  input: { flex: 1, color: '#fff', paddingVertical: 12, fontSize: 14 },
  searchButton: { backgroundColor: '#287BFF', paddingHorizontal: 15, paddingVertical: 10, borderRadius: 11 },
  searchButtonText: { color: '#fff', fontWeight: '800' },
  tabs: { flexDirection: 'row', paddingHorizontal: 14, paddingBottom: 12, gap: 7 },
  tab: { backgroundColor: '#252a31', borderRadius: 11, paddingHorizontal: 12, paddingVertical: 9 },
  activeTab: { backgroundColor: '#fff' },
  tabText: { color: '#e1e5eb', fontSize: 12, fontWeight: '700' },
  activeTabText: { color: '#16191e' },
  list: { paddingHorizontal: 14, paddingBottom: 10 },
  track: { backgroundColor: '#1a1f25', borderRadius: 13, padding: 10, marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 11, borderWidth: 1, borderColor: '#292f38' },
  artwork: { width: 62, height: 62, borderRadius: 8, backgroundColor: '#30343b' },
  trackInfo: { flex: 1, justifyContent: 'center' },
  trackName: { color: '#fff', fontWeight: '800', fontSize: 13 },
  artist: { color: '#aeb5c0', fontSize: 11, marginTop: 4 },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginTop: 8 },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#287BFF', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  previewText: { color: '#fff', fontWeight: '700', fontSize: 10 },
  store: { color: '#78b7ff', fontSize: 10, fontWeight: '700' },
  noPreview: { color: '#aab4c8', fontSize: 10 },
  saveButton: { width: 32, alignItems: 'center', justifyContent: 'center' },
  message: { textAlign: 'center', color: '#aab4c8', margin: 24 },
  miniPlayer: { marginHorizontal: 12, marginBottom: 6, borderRadius: 14, padding: 9, backgroundColor: '#29384a', flexDirection: 'row', alignItems: 'center', gap: 10 },
  miniArtwork: { width: 40, height: 40, borderRadius: 7 },
  miniTitle: { color: '#fff', fontSize: 12, fontWeight: '800' },
  miniArtist: { color: '#d1d9e5', fontSize: 10, marginTop: 2 },
  miniControl: { width: 34, height: 38, alignItems: 'center', justifyContent: 'center' },
  disclaimer: { color: '#9ba4b2', fontSize: 9, lineHeight: 13, paddingHorizontal: 16, paddingVertical: 9, borderTopWidth: 1, borderTopColor: '#282e37' },
});
