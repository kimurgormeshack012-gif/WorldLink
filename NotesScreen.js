import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, SafeAreaView, StatusBar, StyleSheet, Text as NativeText, TextInput as NativeTextInput, TouchableOpacity, View } from 'react-native';
import { LocalizedText as Text, LocalizedTextInput as TextInput } from './translations';
import { Ionicons } from '@expo/vector-icons';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { supabase } from './supabase';
const BUCKET = 'media';
const MAX_AUDIO_SIZE = 8 * 1024 * 1024;
function NoteAudio({ url, name }) {
 const player = useAudioPlayer(url); const status = useAudioPlayerStatus(player);
 return <TouchableOpacity style={styles.noteAudio} onPress={() => status.playing ? player.pause() : player.play()}>
  <Ionicons name={status.playing ? 'pause-circle' : 'play-circle'} size={28} color={COLORS.blue}/>
  <View style={{flex:1}}><Text numberOfLines={1} style={styles.noteAudioTitle}>{name || 'Audio note'}</Text><Text style={styles.noteAudioSub}>Tap to {status.playing ? 'pause' : 'play'} audio</Text></View>
  <Ionicons name="musical-notes" size={18} color={COLORS.muted}/>
 </TouchableOpacity>;
}

const COLORS = { bg: '#080D20', card: '#111A33', border: '#263455', blue: '#287BFF', white: '#FFFFFF', muted: '#9BA8C7' };

export default function NotesScreen({ currentUserId, navigation }) {
  const [notes, setNotes] = useState([]);
  const [content, setContent] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [audio, setAudio] = useState(null);
  const [birthday, setBirthday] = useState(false);
  const [audioUploading, setAudioUploading] = useState(false);
  const previewPlayer = useAudioPlayer(null);
  const previewStatus = useAudioPlayerStatus(previewPlayer);
  const chooseAudio = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({type:'audio/*',copyToCacheDirectory:true,multiple:false});
      if (result.canceled || !result.assets?.length) return;
      const selected = result.assets[0]; let size = selected.size || 0;
      if (!size) { const info = await FileSystem.getInfoAsync(selected.uri); size = info.size || 0; }
      if (size > MAX_AUDIO_SIZE) { Alert.alert('Audio too large','Choose an audio file smaller than 8 MB.'); return; }
      const mimeType = selected.mimeType || 'audio/mpeg';
      previewPlayer.pause(); previewPlayer.replace(selected.uri);
      setAudio({uri:selected.uri,name:selected.name,mimeType});
    } catch(e) { Alert.alert('Audio unavailable',e.message || 'Could not select audio.'); }
  };
  const uploadAudio = async () => {
    if (!audio) return null; setAudioUploading(true);
    try {
      const ext = (audio.name.match(/\\.([a-zA-Z0-9]+)$/) || [,'mp3'])[1].toLowerCase();
      const path = `${currentUserId}/notes-audio/${Date.now()}.${ext}`;
      const base64 = await FileSystem.readAsStringAsync(audio.uri,{encoding:'base64'});
      const {data,error} = await supabase.storage.from(BUCKET).upload(path,decode(base64),{contentType:audio.mimeType,upsert:false});
      if (error) throw error;
      const {data:publicData} = supabase.storage.from(BUCKET).getPublicUrl(data.path);
      if (!publicData?.publicUrl) throw new Error('Could not create audio URL.');
      return {audio_url:publicData.publicUrl,audio_name:audio.name,audio_mime_type:audio.mimeType};
    } finally { setAudioUploading(false); }
  };

  const loadNotes = useCallback(async () => {
    if (!currentUserId) { setLoading(false); return; }
    try {
      const { data, error } = await supabase.from('notes')
        .select('id, user_id, content, created_at, expires_at, audio_url, audio_name, is_birthday')
        .gt('expires_at', new Date().toISOString())
        .order('created_at', { ascending: false }).limit(100);
      if (error) throw error;
      const userIds = [...new Set((data || []).map(note => note.user_id))];
      let profiles = [];
      if (userIds.length) {
        const { data: profileRows, error: profileError } = await supabase.from('profiles')
          .select('id, display_name, username, avatar_url').in('id', userIds);
        if (profileError) throw profileError;
        profiles = profileRows || [];
      }
      const profileMap = new Map(profiles.map(profile => [profile.id, profile]));
      setNotes((data || []).map(note => ({ ...note, profile: profileMap.get(note.user_id) || {} })));
    } catch (error) {
      Alert.alert('Notes unavailable', error.message);
    } finally {
      setLoading(false);
    }
  }, [currentUserId]);

  useEffect(() => {
    loadNotes();
    if (!currentUserId) return undefined;
    const channel = supabase.channel(`notes-screen-${currentUserId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notes' }, loadNotes)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [currentUserId, loadNotes]);

  const saveNote = async () => {
    const text = content.trim();
    if ((!text && !audio && !birthday) || saving || !currentUserId) return;
    if (text.length > 120) {
      Alert.alert('Note too long', 'Keep your note to 120 characters or fewer.');
      return;
    }
    setSaving(true);
    try {
      const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
      const audioData = await uploadAudio();
      const { error } = await supabase.from('notes').insert({
        user_id: currentUserId,
        content: text || (birthday ? '🎂 It’s my birthday!' : '🎵 Listen to my audio note'),
        expires_at: expiresAt, ...(audioData || {}), is_birthday: birthday,
      });
      if (error) throw error;
      setContent(''); setAudio(null); setBirthday(false); previewPlayer.pause();
      await loadNotes();
    } catch (error) {
      Alert.alert('Could not save note', error.message || 'Please try again.');
    } finally {
      setSaving(false);
    }
  };

  const deleteNote = id => Alert.alert('Delete note?', 'This note will be removed.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Delete', style: 'destructive', onPress: async () => {
      const { error } = await supabase.from('notes').delete().eq('id', id).eq('user_id', currentUserId);
      if (error) Alert.alert('Could not delete note', error.message);
      else setNotes(items => items.filter(item => item.id !== id));
    } },
  ]);

  const timeLeft = expiresAt => {
    const hours = Math.max(0, Math.ceil((new Date(expiresAt).getTime() - Date.now()) / 3600000));
    return hours ? 'Expires in about ' + hours + 'h' : 'Expiring soon';
  };

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.bg} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation?.goBack?.()} style={styles.back}>
          <Ionicons name="arrow-back" size={23} color={COLORS.white} />
        </TouchableOpacity>
        <Text style={styles.title}>Your Notes</Text>
        <View style={{ width: 40 }} />
      </View>
      <View style={styles.editor}>
        <Text style={styles.label}>Share a short note</Text>
        <TextInput
          value={content}
          onChangeText={setContent}
          placeholder="What’s on your mind?"
          placeholderTextColor={COLORS.muted}
          maxLength={120}
          multiline
          style={styles.input}
        />
        <View style={styles.noteOptions}>
          <TouchableOpacity onPress={chooseAudio} style={styles.optionButton}><Ionicons name="musical-notes" size={18} color={COLORS.blue}/><Text style={styles.optionText}>{audio ? 'Change audio' : 'Add audio'}</Text></TouchableOpacity>
          <TouchableOpacity onPress={() => setBirthday(v => !v)} style={[styles.optionButton,birthday && styles.birthdaySelected]}><Text>🎂</Text><Text style={styles.optionText}>Birthday shower</Text></TouchableOpacity>
        </View>
        {audio ? <View style={styles.audioPreview}><Ionicons name="musical-note" size={18} color={COLORS.blue}/><Text numberOfLines={1} style={styles.optionText}>{audio.name}</Text><TouchableOpacity onPress={() => {previewPlayer.pause();setAudio(null);}}><Ionicons name="close-circle" size={20} color={COLORS.muted}/></TouchableOpacity><TouchableOpacity onPress={() => previewStatus.playing ? previewPlayer.pause() : previewPlayer.play()}><Ionicons name={previewStatus.playing ? 'pause-circle' : 'play-circle'} size={25} color={COLORS.blue}/></TouchableOpacity></View> : null}
        <View style={styles.editorFooter}>
          <Text style={styles.counter}>{content.length}/120 · Notes expire after 24 hours</Text>
          <TouchableOpacity onPress={saveNote} disabled={(!content.trim() && !audio && !birthday) || saving} style={[styles.save, ((!content.trim() && !audio && !birthday) || saving) && { opacity: 0.5 }]}>
            {saving || audioUploading ? <ActivityIndicator color="#fff" /> : <Text style={styles.saveText}>Post note</Text>}
          </TouchableOpacity>
        </View>
      </View>
      <FlatList
        data={notes}
        keyExtractor={item => item.id}
        contentContainerStyle={styles.list}
        refreshing={loading}
        onRefresh={loadNotes}
        ListEmptyComponent={<Text style={styles.empty}>{loading ? 'Loading notes…' : 'No active notes yet. Add your first note above.'}</Text>}
        renderItem={({ item }) => (
          <View style={[styles.note,item.is_birthday && styles.birthdayNote]}>
            <View style={styles.noteTop}>
              <View style={styles.noteAuthor}>
                {item.profile?.avatar_url ? <Image source={{ uri: item.profile.avatar_url }} style={styles.noteAvatar} /> : <View style={styles.noteAvatarFallback}><Text style={styles.noteAvatarInitial}>{(item.profile?.display_name || item.profile?.username || 'W').slice(0, 1).toUpperCase()}</Text></View>}
                <View style={{ flex: 1 }}>
                  <Text style={styles.noteAuthorName}>{item.profile?.display_name || item.profile?.username || 'WorldLink member'}</Text>
                  <Text style={styles.noteTime}>{timeLeft(item.expires_at)}</Text>
                </View>
              </View>
              {item.user_id === currentUserId && <TouchableOpacity onPress={() => deleteNote(item.id)} accessibilityLabel="Delete note"><Ionicons name="trash-outline" size={19} color="#F28A8A" /></TouchableOpacity>}
            </View>
            {item.is_birthday ? <Text style={styles.birthdayConfetti}>🎉 🎂 🎈 ✨ 🎊</Text> : null}
            <Text style={styles.noteText}>{item.content}</Text>
            {item.audio_url ? <NoteAudio url={item.audio_url} name={item.audio_name}/> : null}
            {item.is_birthday ? <Text style={styles.birthdayConfetti}>✨ 🎊 🎉 🎈 🎂</Text> : null}
          </View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: COLORS.bg },
  header: { height: 58, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, borderBottomWidth: 1, borderBottomColor: COLORS.border },
  back: { width: 40, height: 40, justifyContent: 'center' },
  title: { color: COLORS.white, fontSize: 19, fontWeight: '800' },
  editor: { margin: 16, padding: 16, borderRadius: 18, backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border },
  label: { color: COLORS.white, fontSize: 15, fontWeight: '700', marginBottom: 10 },
  input: { minHeight: 76, color: COLORS.white, fontSize: 15, textAlignVertical: 'top' },
  editorFooter: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 12, gap: 8 },
  counter: { color: COLORS.muted, fontSize: 10, flex: 1 },
  save: { backgroundColor: COLORS.blue, paddingHorizontal: 16, paddingVertical: 10, borderRadius: 12, minWidth: 90, alignItems: 'center' },
  saveText: { color: '#fff', fontWeight: '800' },
  noteOptions:{flexDirection:'row',flexWrap:'wrap',gap:8,marginTop:12},
  optionButton:{flexDirection:'row',alignItems:'center',gap:6,paddingHorizontal:11,paddingVertical:9,borderRadius:20,backgroundColor:'#0B142B',borderWidth:1,borderColor:COLORS.border},
  optionText:{color:COLORS.white,fontSize:12,fontWeight:'700',flexShrink:1},
  birthdaySelected:{borderColor:'#D9A441',backgroundColor:'#332817'},
  audioPreview:{flexDirection:'row',alignItems:'center',gap:9,marginTop:10,padding:10,backgroundColor:'#0B142B',borderRadius:11},
  noteAudio:{flexDirection:'row',alignItems:'center',gap:10,marginTop:13,padding:10,backgroundColor:'#0B142B',borderRadius:12},
  noteAudioTitle:{color:COLORS.white,fontWeight:'700',fontSize:12},
  noteAudioSub:{color:COLORS.muted,fontSize:10,marginTop:2},
  birthdayNote:{borderColor:'#D9A441',backgroundColor:'#241D2C'},
  birthdayConfetti:{textAlign:'center',fontSize:19,marginVertical:5},
  list: { paddingHorizontal: 16, paddingBottom: 28, flexGrow: 1 },
  empty: { color: COLORS.muted, textAlign: 'center', marginTop: 28, lineHeight: 22 },
  note: { backgroundColor: COLORS.card, borderWidth: 1, borderColor: COLORS.border, borderRadius: 16, padding: 15, marginBottom: 12 },
  noteTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 9 },
  noteAuthor: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: 10 },
  noteAvatar: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#263455' },
  noteAvatarFallback: { width: 38, height: 38, borderRadius: 19, backgroundColor: '#263455', alignItems: 'center', justifyContent: 'center' },
  noteAvatarInitial: { color: '#fff', fontWeight: '800', fontSize: 15 },
  noteAuthorName: { color: COLORS.white, fontSize: 13, fontWeight: '700' },
  noteTime: { color: COLORS.muted, fontSize: 11, marginTop: 2 },
  noteText: { color: COLORS.white, fontSize: 16, lineHeight: 23 },
});
