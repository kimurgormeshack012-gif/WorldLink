import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, SafeAreaView, StatusBar, StyleSheet, TouchableOpacity, View } from 'react-native';
import { LocalizedText as Text, LocalizedTextInput as TextInput } from './translations';
import { Ionicons } from '@expo/vector-icons';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { supabase } from './supabase';

const COLORS = {
  bg: '#090B0F',
  white: '#FFFFFF',
  muted: '#A4A7AE',
  pill: '#23252A',
  palette: ['#24262B', '#344B76', '#67477D', '#9B4C57', '#A66B3D', '#47745D', '#D2A94C', '#E8E5DC'],
};

function NoteAudio({ url, name }) {
  const player = useAudioPlayer(url);
  const status = useAudioPlayerStatus(player);
  return (
    <TouchableOpacity style={styles.noteAudio} onPress={() => status.playing ? player.pause() : player.play()}>
      <Ionicons name={status.playing ? 'pause-circle' : 'play-circle'} size={27} color="#FFFFFF" />
      <View style={{ flex: 1 }}>
        <Text numberOfLines={1} style={styles.noteAudioTitle}>{name || 'Audio note'}</Text>
        <Text style={styles.noteAudioSub}>Tap to {status.playing ? 'pause' : 'play'}</Text>
      </View>
      <Ionicons name="musical-notes" size={18} color="#D4D6DB" />
    </TouchableOpacity>
  );
}

export default function NotesScreen({ currentUserId, navigation, selectedMusicFromSearch }) {
  const [notes, setNotes] = useState([]);
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [profile, setProfile] = useState({ username: 'Your note', avatar_url: null });
  const [backgroundColor, setBackgroundColor] = useState('#24262B');
  const [showColors, setShowColors] = useState(false);
  const [audience, setAudience] = useState('followers_back');
  const [selectedMusic, setSelectedMusic] = useState(null);
  const musicPlayer = useAudioPlayer(null);
  const musicStatus = useAudioPlayerStatus(musicPlayer);

  useEffect(() => {
    if (selectedMusicFromSearch?.trackId) {
      setSelectedMusic(selectedMusicFromSearch);
      if (selectedMusicFromSearch.previewUrl) {
        try { musicPlayer.replace(selectedMusicFromSearch.previewUrl); musicPlayer.play(); } catch (_) {}
      }
    }
  }, [selectedMusicFromSearch]);

  useEffect(() => {
    let active = true;
    supabase.from('profiles').select('username,display_name,avatar_url').eq('id', currentUserId).maybeSingle()
      .then(({ data }) => {
        if (active && data) setProfile({ username: data.display_name || data.username || 'Your note', avatar_url: data.avatar_url });
      }).catch(() => {});
    return () => { active = false; };
  }, [currentUserId]);

  const loadNotes = useCallback(async () => {
    if (!currentUserId) { setLoading(false); return; }
    try {
      const { data, error } = await supabase.from('notes')
        .select('id,user_id,content,created_at,expires_at,audio_url,audio_name,is_birthday,background_color,audience,music_title,music_artist,music_artwork_url,music_preview_url')
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false }).limit(100);
      if (error) throw error;
      const userIds = [...new Set((data || []).map(note => note.user_id))];
      let profiles = [];
      if (userIds.length) {
        const { data: profileRows, error: profileError } = await supabase.from('profiles')
          .select('id,display_name,username,avatar_url').in('id', userIds);
        if (profileError) throw profileError;
        profiles = profileRows || [];
      }
      const profileMap = new Map(profiles.map(person => [person.id, person]));
      setNotes((data || []).map(note => ({ ...note, profile: profileMap.get(note.user_id) || {} })));
    } catch (error) {
      Alert.alert('Notes unavailable', error.message || 'Could not load notes.');
    } finally { setLoading(false); }
  }, [currentUserId]);

  useEffect(() => {
    loadNotes();
    const channel = supabase.channel('worldlink-notes-' + currentUserId)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notes' }, loadNotes)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [currentUserId, loadNotes]);

  const shareNote = async () => {
    const text = content.trim();
    if (!text || saving || !currentUserId) return;
    if (text.length > 60) {
      Alert.alert('Note too long', 'Keep your note to 60 characters or fewer.');
      return;
    }
    setSaving(true);
    try {
      const { error } = await supabase.from('notes').insert({
        user_id: currentUserId,
        content: text,
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        background_color: backgroundColor,
        audience,
        music_provider: selectedMusic?.provider || null,
        music_track_id: selectedMusic?.trackId ? String(selectedMusic.trackId) : null,
        music_title: selectedMusic?.trackName || null,
        music_artist: selectedMusic?.artistName || null,
        music_album: selectedMusic?.collectionName || null,
        music_artwork_url: selectedMusic?.artworkUrl100 || null,
        music_preview_url: selectedMusic?.previewUrl || null,
      });
      if (error) throw error;
      musicPlayer.pause();
      setContent('');
      setSelectedMusic(null);
      setBackgroundColor('#24262B');
      setShowColors(false);
      setAudience('followers_back');
      await loadNotes();
      Alert.alert('Note shared', 'Your note is now live for 24 hours.');
    } catch (error) {
      Alert.alert('Could not share note', error.message || 'Please try again.');
    } finally { setSaving(false); }
  };

  const chooseAudience = () => Alert.alert('Share with', 'Choose who can see your note.', [
    { text: 'Followers you follow back', onPress: () => setAudience('followers_back') },
    { text: 'Everyone', onPress: () => setAudience('everyone') },
    { text: 'Close friends', onPress: () => setAudience('close_friends') },
    { text: 'Cancel', style: 'cancel' },
  ]);

  const audienceLabel = audience === 'everyone' ? 'Everyone' : audience === 'close_friends' ? 'Close friends' : 'Followers you follow back';

  const deleteNote = id => Alert.alert('Delete note?', 'This note will be removed.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: async () => {
      const { error } = await supabase.from('notes').delete().eq('id', id).eq('user_id', currentUserId);
      if (error) Alert.alert('Could not delete note', error.message);
      else setNotes(items => items.filter(item => item.id !== id));
    }},
  ]);

  const timeLeft = expiresAt => {
    const hours = Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 3600000));
    return hours ? 'Expires in about ' + hours + 'h' : 'Expiring soon';
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.bg} />
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => navigation?.goBack?.()} style={styles.closeButton}>
          <Ionicons name="close" size={34} color="#FFFFFF" />
        </TouchableOpacity>
        <TouchableOpacity onPress={shareNote} disabled={!content.trim() || saving} style={{ paddingHorizontal: 7, paddingVertical: 9, opacity: !content.trim() || saving ? 0.45 : 1 }}>
          {saving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.shareText}>Share</Text>}
        </TouchableOpacity>
      </View>

      <View style={styles.composer}>
        <View style={styles.previewStack}>
          <View style={[styles.noteBubble, { backgroundColor }]}>
            <TextInput
              value={content}
              onChangeText={value => setContent(value.slice(0, 60))}
              placeholder="Note..."
              placeholderTextColor="#A7A9AF"
              maxLength={60}
              multiline
              autoFocus={false}
              style={styles.noteInput}
            />
          </View>
          {profile.avatar_url
            ? <Image source={{ uri: profile.avatar_url }} style={styles.avatar} />
            : <View style={styles.avatarFallback}><Text style={styles.avatarLetter}>{(profile.username || 'W').slice(0, 1).toUpperCase()}</Text></View>}
          <Text style={styles.counter}>{content.length}/60</Text>
        </View>

        <View style={styles.actionRow}>
          <TouchableOpacity onPress={() => setShowColors(value => !value)} style={styles.actionPill}>
            <Ionicons name="pencil-outline" size={21} color="#FFFFFF" />
            <Text style={styles.actionText}>Add color</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => navigation?.navigate?.('Music')} style={styles.actionPill}>
            <Ionicons name="musical-notes-outline" size={22} color="#FFFFFF" />
            <Text style={styles.actionText}>{selectedMusic ? 'Change song' : 'Add song'}</Text>
          </TouchableOpacity>
        </View>

        {showColors ? (
          <View style={styles.palette}>
            {COLORS.palette.map(color => (
              <TouchableOpacity key={color} onPress={() => setBackgroundColor(color)} style={[styles.colorOption, { backgroundColor: color }, backgroundColor === color && styles.colorSelected]}>
                {backgroundColor === color ? <Ionicons name="checkmark" size={19} color="#FFFFFF" /> : null}
              </TouchableOpacity>
            ))}
          </View>
        ) : null}

        {selectedMusic ? (
          <View style={styles.selectedSong}>
            {selectedMusic.artworkUrl100 ? <Image source={{ uri: selectedMusic.artworkUrl100 }} style={styles.songArtwork} /> : <Ionicons name="musical-note" size={21} color="#FFFFFF" />}
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={styles.songTitle}>{selectedMusic.trackName}</Text>
              <Text numberOfLines={1} style={styles.songArtist}>{selectedMusic.artistName}</Text>
            </View>
            <TouchableOpacity onPress={() => musicStatus.playing ? musicPlayer.pause() : musicPlayer.play()}>
              <Ionicons name={musicStatus.playing ? 'pause-circle' : 'play-circle'} size={27} color="#FFFFFF" />
            </TouchableOpacity>
            <TouchableOpacity onPress={() => { musicPlayer.pause(); setSelectedMusic(null); }}>
              <Ionicons name="close-circle" size={21} color="#C8CBD1" />
            </TouchableOpacity>
          </View>
        ) : null}
      </View>

      <View style={styles.bottomBar}>
        <TouchableOpacity onPress={chooseAudience} style={styles.audienceButton}>
          <Ionicons name="people" size={19} color="#FFFFFF" />
          <Text style={styles.audienceText}>{audienceLabel}</Text>
          <Ionicons name="chevron-down" size={18} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <View style={styles.activeNotes}>
        <FlatList
          data={notes}
          keyExtractor={item => item.id}
          contentContainerStyle={styles.notesList}
          refreshing={loading}
          onRefresh={loadNotes}
          ListHeaderComponent={<Text style={styles.sectionTitle}>Active notes</Text>}
          ListEmptyComponent={<Text style={styles.empty}>{loading ? 'Loading notes…' : 'Your shared notes will appear here.'}</Text>}
          renderItem={({ item }) => (
            <View style={[styles.noteCard, { backgroundColor: item.background_color || '#24262B' }]}>
              <View style={styles.noteCardTop}>
                <View style={styles.authorRow}>
                  {item.profile?.avatar_url ? <Image source={{ uri: item.profile.avatar_url }} style={styles.smallAvatar} /> : <View style={styles.smallAvatarFallback}><Text style={styles.avatarLetter}>{(item.profile?.display_name || item.profile?.username || 'W').slice(0,1).toUpperCase()}</Text></View>}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.authorName}>{item.profile?.display_name || item.profile?.username || 'WorldLink member'}</Text>
                    <Text style={styles.noteTime}>{timeLeft(item.expires_at)}</Text>
                  </View>
                </View>
                {item.user_id === currentUserId ? <TouchableOpacity onPress={() => deleteNote(item.id)}><Ionicons name="trash-outline" size={19} color="#FFFFFF" /></TouchableOpacity> : null}
              </View>
              <Text style={styles.noteText}>{item.content}</Text>
              {item.music_title ? <View style={styles.noteMusic}>
                {item.music_artwork_url ? <Image source={{ uri: item.music_artwork_url }} style={styles.songArtwork} /> : <Ionicons name="musical-notes" size={20} color="#FFFFFF" />}
                <View style={{ flex: 1 }}><Text style={styles.songTitle}>{item.music_title}</Text><Text style={styles.songArtist}>{item.music_artist}</Text></View>
                {item.music_preview_url ? <NoteAudio url={item.music_preview_url} name={item.music_title} /> : null}
              </View> : null}
              {item.audio_url ? <NoteAudio url={item.audio_url} name={item.audio_name} /> : null}
            </View>
          )}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  topBar: { height: 58, paddingHorizontal: 25, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  closeButton: { width: 42, height: 44, justifyContent: 'center' },
  shareText: { color: '#8D929B', fontSize: 17, fontWeight: '500' },
  composer: { minHeight: 420, alignItems: 'center', paddingTop: 83, paddingHorizontal: 16 },
  previewStack: { alignItems: 'center', width: '100%' },
  noteBubble: { minWidth: 190, maxWidth: '84%', minHeight: 72, borderRadius: 28, paddingHorizontal: 25, paddingVertical: 14, zIndex: 2, marginBottom: -9, justifyContent: 'center' },
  noteInput: { color: '#FFFFFF', textAlign: 'center', fontSize: 17, minHeight: 34, maxHeight: 72, padding: 0, textAlignVertical: 'center' },
  avatar: { width: 116, height: 116, borderRadius: 58, backgroundColor: '#272A31' },
  avatarFallback: { width: 116, height: 116, borderRadius: 58, backgroundColor: '#30333A', alignItems: 'center', justifyContent: 'center' },
  avatarLetter: { color: '#FFFFFF', fontSize: 34, fontWeight: '700' },
  counter: { color: '#9EA2AA', fontSize: 15, marginTop: 16 },
  actionRow: { flexDirection: 'row', justifyContent: 'center', gap: 14, marginTop: 24 },
  actionPill: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: COLORS.pill, borderRadius: 28, paddingHorizontal: 17, paddingVertical: 13 },
  actionText: { color: '#FFFFFF', fontSize: 14, fontWeight: '800' },
  palette: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 12, marginTop: 18, maxWidth: 310 },
  colorOption: { width: 34, height: 34, borderRadius: 17, borderWidth: 2, borderColor: 'rgba(255,255,255,0.3)', alignItems: 'center', justifyContent: 'center' },
  colorSelected: { borderColor: '#FFFFFF', borderWidth: 3 },
  selectedSong: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 15, width: '88%', padding: 9, borderRadius: 13, backgroundColor: '#202329' },
  songArtwork: { width: 36, height: 36, borderRadius: 6 },
  songTitle: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  songArtist: { color: '#D0D2D7', fontSize: 10, marginTop: 2 },
  bottomBar: { position: 'absolute', bottom: 8, left: 0, right: 0, alignItems: 'center', zIndex: 3 },
  audienceButton: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 13, paddingHorizontal: 14 },
  audienceText: { color: '#FFFFFF', fontSize: 14, fontWeight: '700' },
  activeNotes: { flex: 1, marginTop: 4 },
  notesList: { paddingHorizontal: 14, paddingBottom: 75, flexGrow: 1 },
  sectionTitle: { color: '#A7AAB1', fontSize: 12, fontWeight: '800', marginBottom: 8 },
  empty: { color: '#8F949D', textAlign: 'center', marginTop: 18, fontSize: 12 },
  noteCard: { borderRadius: 15, padding: 13, marginBottom: 10 },
  noteCardTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 },
  authorRow: { flexDirection: 'row', alignItems: 'center', gap: 9, flex: 1 },
  smallAvatar: { width: 34, height: 34, borderRadius: 17 },
  smallAvatarFallback: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(0,0,0,0.25)', alignItems: 'center', justifyContent: 'center' },
  authorName: { color: '#FFFFFF', fontSize: 12, fontWeight: '800' },
  noteTime: { color: '#D1D3D8', fontSize: 10, marginTop: 2 },
  noteText: { color: '#FFFFFF', fontSize: 15, lineHeight: 21 },
  noteMusic: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10, backgroundColor: 'rgba(0,0,0,0.2)', padding: 8, borderRadius: 10 },
  noteAudio: { flexDirection: 'row', alignItems: 'center', gap: 9, marginTop: 10, padding: 9, backgroundColor: 'rgba(0,0,0,0.22)', borderRadius: 10 },
  noteAudioTitle: { color: '#FFFFFF', fontWeight: '700', fontSize: 12 },
  noteAudioSub: { color: '#D1D3D8', fontSize: 10, marginTop: 2 },
});
