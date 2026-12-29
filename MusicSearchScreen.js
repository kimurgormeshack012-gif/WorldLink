import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { ActivityIndicator, Animated, FlatList, Image, Linking, PanResponder, SafeAreaView, StyleSheet, TouchableOpacity, View } from 'react-native';
import { LocalizedText as Text, LocalizedTextInput as TextInput } from './translations';
import { Ionicons } from '@expo/vector-icons';

const SEARCH_URL = 'https://itunes.apple.com/search';

export default function MusicSearchScreen({ navigation, onSelectTrack }) {
  const [query, setQuery] = useState('');
  const sheetY = useRef(new Animated.Value(0)).current;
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
  const [tracks, setTracks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searched, setSearched] = useState(false);
  const [playingTrackId, setPlayingTrackId] = useState(null);
  const previewPlayer = useAudioPlayer(null);

  const search = useCallback(async (searchTerm = query) => {
    const term = searchTerm.trim();
    if (!term) return;
    setLoading(true);
    setError('');
    setSearched(true);
    try {
      const url = SEARCH_URL + '?term=' + encodeURIComponent(term) + '&media=music&entity=song&limit=30';
      const response = await fetch(url);
      if (!response.ok) throw new Error('Music catalogue is temporarily unavailable.');
      const data = await response.json();
      setTracks((data.results || []).filter(item => item.trackId && item.trackName && item.artistName));
    } catch (e) {
      setError(e.message || 'Could not search the music catalogue. Check your connection and try again.');
      setTracks([]);
    } finally {
      setLoading(false);
    }
  }, [query]);

  useEffect(() => { search('top songs'); }, []);

  const playPreview = async item => {
    if (!item.previewUrl) return;
    try {
      await setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'doNotMix' });
      if (playingTrackId === item.trackId) { previewPlayer.pause(); setPlayingTrackId(null); return; }
      previewPlayer.replace(item.previewUrl); previewPlayer.play(); setPlayingTrackId(item.trackId);
    } catch (e) { setError(e.message || 'Preview could not be played.'); }
  };

  const renderTrack = ({ item }) => (
    <View style={styles.track}>
      <Image source={{ uri: item.artworkUrl100 }} style={styles.artwork} />
      <View style={styles.trackInfo}>
        <Text style={styles.trackName} numberOfLines={2}>{item.trackName}</Text>
        <Text style={styles.artist} numberOfLines={1}>{item.artistName} · {item.collectionName || 'Single'}</Text>
        <View style={styles.actions}>
          {item.previewUrl ? (
            <TouchableOpacity style={styles.preview} onPress={() => playPreview(item)}>
              <Ionicons name={playingTrackId === item.trackId ? 'pause' : 'play'} size={15} color="#fff" />
              <Text style={styles.previewText}>{playingTrackId === item.trackId ? 'Pause' : 'Preview'}</Text>
            </TouchableOpacity>
          ) : <Text style={styles.noPreview}>No preview available</Text>}
          <TouchableOpacity onPress={() => Linking.openURL(item.trackViewUrl)}><Text style={styles.store}>View in store</Text></TouchableOpacity>
          {onSelectTrack ? <TouchableOpacity onPress={() => onSelectTrack(item)}><Text style={styles.store}>Select</Text></TouchableOpacity> : null}
        </View>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.screen}>
      <Animated.View style={[styles.sheet, { transform: [{ translateY: sheetY }] }]}>
        <View {...panResponder.panHandlers} style={styles.dragArea}>
          <View style={styles.handle} />
          <View style={styles.sheetHeader}>
            <Text style={styles.heading}>Add music</Text>
            <TouchableOpacity onPress={closeSheet} style={styles.closeButton}><Ionicons name="close" size={22} color="#10284b" /></TouchableOpacity>
          </View>
          <Text style={styles.subheading}>Choose a song for your WorldLink story</Text>
        </View>

      <View style={styles.searchRow}>
        <Ionicons name="search" size={20} color="#64748b" />
        <TextInput value={query} onChangeText={setQuery} onSubmitEditing={search} placeholder="Search songs, artists or albums" placeholderTextColor="#94a3b8" returnKeyType="search" style={styles.input} />
        <TouchableOpacity onPress={search} disabled={loading || !query.trim()} style={styles.searchButton}><Text style={styles.searchButtonText}>Search</Text></TouchableOpacity>
      </View>
      {loading ? <ActivityIndicator style={{ marginTop: 28 }} size="large" color="#1769d2" /> : null}
      {error ? <Text style={styles.message}>{error}</Text> : null}
      {!loading && searched && !error && tracks.length === 0 ? <Text style={styles.message}>No tracks found. Try another search.</Text> : null}
      <FlatList data={tracks} keyExtractor={item => String(item.trackId)} renderItem={renderTrack} contentContainerStyle={styles.list} />
      <Text style={styles.disclaimer}>Song previews are provided by the Apple iTunes Search API. Preview availability varies; previews do not grant rights to repost or use music in videos.</Text>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: 'rgba(5,10,25,0.68)', justifyContent: 'flex-end' },
  sheet: { height: '94%', backgroundColor: '#f5f8fd', borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  dragArea: { paddingTop: 9, paddingHorizontal: 18, paddingBottom: 12, backgroundColor: '#f5f8fd' },
  handle: { width: 42, height: 5, borderRadius: 4, backgroundColor: '#9aa6b7', alignSelf: 'center', marginBottom: 14 },
  sheetHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  closeButton: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#e7edf6', alignItems: 'center', justifyContent: 'center' },
  heading: { fontSize: 21, fontWeight: '800', color: '#10284b' },
  subheading: { color: '#64748b', fontSize: 12, marginTop: 3 },
  searchRow: { marginHorizontal: 16, marginBottom: 10, backgroundColor: '#fff', borderRadius: 15, paddingLeft: 13, paddingRight: 7, minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderColor: '#dce6f3' },
  input: { flex: 1, color: '#10284b', paddingVertical: 12 },
  searchButton: { backgroundColor: '#1769d2', paddingHorizontal: 15, paddingVertical: 10, borderRadius: 11 },
  searchButtonText: { color: '#fff', fontWeight: '700' },
  list: { padding: 16, paddingBottom: 12 },
  track: { backgroundColor: '#fff', borderRadius: 15, padding: 11, marginBottom: 10, flexDirection: 'row', gap: 12, borderWidth: 1, borderColor: '#e3ebf5' },
  artwork: { width: 66, height: 66, borderRadius: 9, backgroundColor: '#e2e8f0' },
  trackInfo: { flex: 1, justifyContent: 'center' },
  trackName: { color: '#10284b', fontWeight: '800', fontSize: 14 },
  artist: { color: '#64748b', fontSize: 12, marginTop: 4 },
  actions: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 12, marginTop: 9 },
  preview: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: '#1769d2', paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8 },
  previewText: { color: '#fff', fontWeight: '700', fontSize: 11 },
  store: { color: '#1769d2', fontSize: 11, fontWeight: '700' },
  noPreview: { color: '#94a3b8', fontSize: 11 },
  message: { textAlign: 'center', color: '#64748b', margin: 25 },
  disclaimer: { color: '#64748b', fontSize: 10, lineHeight: 15, paddingHorizontal: 18, paddingVertical: 12, borderTopWidth: 1, borderTopColor: '#e2e8f0' },
});
