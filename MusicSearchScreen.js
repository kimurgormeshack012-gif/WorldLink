import React, { useCallback, useState } from 'react';
import { useAudioPlayer, setAudioModeAsync } from 'expo-audio';
import { ActivityIndicator, FlatList, Image, Linking, SafeAreaView, StyleSheet, Text as NativeText, TextInput as NativeTextInput, TouchableOpacity, View } from 'react-native';
import { LocalizedText as Text, LocalizedTextInput as TextInput } from './translations';
import { Ionicons } from '@expo/vector-icons';

const SEARCH_URL = 'https://itunes.apple.com/search';

export default function MusicSearchScreen({ navigation, onSelectTrack }) {
  const [query, setQuery] = useState('');
  const [tracks, setTracks] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searched, setSearched] = useState(false);
  const [playingTrackId, setPlayingTrackId] = useState(null);
  const previewPlayer = useAudioPlayer(null);

  const search = useCallback(async () => {
    const term = query.trim();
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
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation?.goBack?.()} style={styles.back}><Ionicons name="arrow-back" size={23} color="#10284b" /></TouchableOpacity>
        <View><Text style={styles.heading}>Music catalogue</Text><Text style={styles.subheading}>Find tracks and listen to available previews</Text></View>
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
      <Text style={styles.disclaimer}>Catalogue results and preview clips are provided by the Apple iTunes Search API. Preview availability varies. Previews are for listening only; they do not grant rights to download, repost, remix or use music in WorldLink videos.</Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f5f8fd' },
  header: { flexDirection: 'row', alignItems: 'center', padding: 18, gap: 12 },
  back: { padding: 7 },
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
