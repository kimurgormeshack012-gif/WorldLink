
import React, { useEffect, useState, useCallback, useRef } from 'react';

import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Alert,
  RefreshControl,
  Image,
  ScrollView,
} from 'react-native';

import * as ImagePicker from 'expo-image-picker';
import { supabase } from './supabase';

const STORY_BUCKET = 'worldlink-stories';

export default function MessagesScreen({ currentUserId }) {
  const [tab, setTab] = useState('Messages');

  const [searchName, setSearchName] = useState('');
  const [otherUser, setOtherUser] = useState(null);
  const [conversationId, setConversationId] = useState(null);

  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState('');

  const [stories, setStories] = useState([]);
  const [notes, setNotes] = useState([]);
  const [newNote, setNewNote] = useState('');

  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  const listRef = useRef(null);

  // LOAD REAL MESSAGES
  const loadMessages = useCallback(async () => {
    if (!conversationId) return;

    const { data, error } = await supabase
      .from('messages')
      .select('id, conversation_id, sender_id, content, created_at')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true });

    if (error) {
      console.log('Messages error:', error.message);
      return;
    }

    setMessages(data || []);
  }, [conversationId]);

  // LIVE MESSAGE UPDATES
  useEffect(() => {
    if (!conversationId) return;

    loadMessages();

    const channel = supabase
      .channel('worldlink-chat-' + conversationId)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        loadMessages
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId, loadMessages]);

  useEffect(() => {
    if (messages.length > 0) {
      listRef.current?.scrollToEnd({ animated: true });
    }
  }, [messages]);

  // LOAD STORIES
  const loadStories = useCallback(async () => {
    const { data, error } = await supabase
      .from('stories')
      .select('id, user_id, media_url, media_type, created_at, expires_at')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false });

    if (error) {
      console.log('Stories error:', error.message);
      return;
    }

    setStories(data || []);
  }, []);

  // LOAD NOTES
  const loadNotes = useCallback(async () => {
    const { data, error } = await supabase
      .from('notes')
      .select('id, user_id, content, created_at, expires_at')
      .gt('expires_at', new Date().toISOString())
      .order('created_at', { ascending: false });

    if (error) {
      console.log('Notes error:', error.message);
      return;
    }

    setNotes(data || []);
  }, []);

  // LIVE STORIES AND NOTES
  useEffect(() => {
    loadStories();
    loadNotes();

    const channel = supabase
      .channel('worldlink-social-updates')
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'stories' },
        loadStories
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'notes' },
        loadNotes
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadStories, loadNotes]);

  // CREATE OR FIND A DIRECT CONVERSATION
  async function startConversation() {
    if (!currentUserId) {
      Alert.alert('Login required', 'Please log in first.');
      return;
    }

    if (!searchName.trim()) {
      Alert.alert('Required', 'Enter a display name.');
      return;
    }

    setLoading(true);

    try {
      const { data: profile, error: profileError } =
        await supabase
          .from('profiles')
          .select('id, display_name')
          .eq('display_name', searchName.trim())
          .maybeSingle();

      if (profileError) throw profileError;

      if (!profile) {
        Alert.alert('Not found', 'WorldLink user not found.');
        return;
      }

      if (profile.id === currentUserId) {
        Alert.alert('Invalid user', 'You cannot message yourself.');
        return;
      }

      // Find conversations belonging to the current user.
      const { data: mine, error: mineError } = await supabase
        .from('conversation_participants')
        .select('conversation_id')
        .eq('user_id', currentUserId);

      if (mineError) throw mineError;

      const { data: theirs, error: theirsError } = await supabase
        .from('conversation_participants')
        .select('conversation_id')
        .eq('user_id', profile.id);

      if (theirsError) throw theirsError;

      const otherIds = new Set(
        (theirs || []).map(item => item.conversation_id)
      );

      const existing = (mine || []).find(item =>
        otherIds.has(item.conversation_id)
      );

      let selectedId;

      if (existing) {
        selectedId = existing.conversation_id;
      } else {
        const { data: conversation, error: conversationError } =
          await supabase
            .from('conversations')
            .insert({})
            .select('id')
            .single();

        if (conversationError) throw conversationError;

        selectedId = conversation.id;

        const { error: participantError } = await supabase
          .from('conversation_participants')
          .insert([
            {
              conversation_id: selectedId,
              user_id: currentUserId,
            },
            {
              conversation_id: selectedId,
              user_id: profile.id,
            },
          ]);

        if (participantError) throw participantError;
      }

      setOtherUser(profile);
      setConversationId(selectedId);
      setMessages([]);

    } catch (error) {
      Alert.alert('Conversation error', error.message);
    } finally {
      setLoading(false);
    }
  }

  // SEND MESSAGE
  async function sendMessage() {
    const content = message.trim();

    if (!content || !conversationId || sending) return;

    setSending(true);

    try {
      const { error } = await supabase
        .from('messages')
        .insert({
          conversation_id: conversationId,
          sender_id: currentUserId,
          content,
        });

      if (error) throw error;

      setMessage('');
      await loadMessages();

    } catch (error) {
      Alert.alert('Send failed', error.message);
    } finally {
      setSending(false);
    }
  }

  // PUBLISH PHOTO OR VIDEO STORY
  async function createStory() {
    if (!currentUserId) {
      Alert.alert('Login required', 'Please log in first.');
      return;
    }

    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Permission required',
          'Allow photo and video library access to publish a story.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images', 'videos'],
        allowsEditing: false,
        quality: 0.8,
        videoMaxDuration: 60,
      });

      if (result.canceled || !result.assets?.length) return;

      const asset = result.assets[0];
      const isVideo = asset.type === 'video';

      const extension = isVideo
        ? 'mp4'
        : (asset.uri.split('.').pop()?.split('?')[0] || 'jpg');

      const path =
        `${currentUserId}/${Date.now()}.${extension}`;

      const fileData = await fetch(asset.uri).then(response => {
        if (!response.ok) throw new Error('Could not read selected media.');
        return response.arrayBuffer();
      });

      const { error: uploadError } = await supabase.storage
        .from(STORY_BUCKET)
        .upload(path, fileData, {
          contentType: isVideo
            ? 'video/mp4'
            : (asset.mimeType || 'image/jpeg'),
          upsert: false,
        });

      if (uploadError) throw uploadError;

      const { data: publicData } = supabase.storage
        .from(STORY_BUCKET)
        .getPublicUrl(path);

      const { error: storyError } = await supabase
        .from('stories')
        .insert({
          user_id: currentUserId,
          media_url: publicData.publicUrl,
          media_type: isVideo ? 'video' : 'image',
          expires_at: new Date(
            Date.now() + 24 * 60 * 60 * 1000
          ).toISOString(),
        });

      if (storyError) throw storyError;

      await loadStories();

      Alert.alert('Success', 'Your story has been published.');

    } catch (error) {
      Alert.alert('Story failed', error.message);
    }
  }

  // PUBLISH NOTE
  async function publishNote() {
    const content = newNote.trim();

    if (!content || !currentUserId) return;

    try {
      const { error } = await supabase
        .from('notes')
        .insert({
          user_id: currentUserId,
          content,
          expires_at: new Date(
            Date.now() + 24 * 60 * 60 * 1000
          ).toISOString(),
        });

      if (error) throw error;

      setNewNote('');
      await loadNotes();

      Alert.alert('Success', 'Your note has been published.');

    } catch (error) {
      Alert.alert('Note failed', error.message);
    }
  }

  async function refreshAll() {
    setRefreshing(true);

    await Promise.all([
      loadMessages(),
      loadStories(),
      loadNotes(),
    ]);

    setRefreshing(false);
  }

  function renderMessage({ item }) {
    const mine = item.sender_id === currentUserId;

    return (
      <View
        style={[
          styles.bubble,
          mine ? styles.mine : styles.theirs,
        ]}
      >
        <Text style={styles.messageText}>{item.content}</Text>
        <Text style={styles.time}>
          {new Date(item.created_at).toLocaleTimeString([], {
            hour: '2-digit',
            minute: '2-digit',
          })}
        </Text>
      </View>
    );
  }

  function renderStory({ item }) {
    const isVideo = item.media_type === 'video';

    return (
      <TouchableOpacity
        style={styles.storyCard}
        onPress={() => {
          Alert.alert(
            isVideo ? 'Video Story' : 'Photo Story',
            'Story media URL:\n' + item.media_url
          );
        }}
      >
        {isVideo ? (
          <View style={styles.videoPlaceholder}>
            <Text style={styles.playIcon}>▶</Text>
            <Text style={styles.videoText}>VIDEO STORY</Text>
          </View>
        ) : (
          <Image
            source={{ uri: item.media_url }}
            style={styles.storyImage}
          />
        )}

        <Text style={styles.storyUser}>
          {item.user_id === currentUserId ? 'Your story' : 'WorldLink user'}
        </Text>
      </TouchableOpacity>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.header}>
        <Text style={styles.logo}>WORLDLINK</Text>
        <Text style={styles.tagline}>Connect beyond boundaries</Text>
      </View>

      <View style={styles.tabs}>
        {['Messages', 'Stories', 'Notes'].map(item => (
          <TouchableOpacity
            key={item}
            style={[
              styles.tab,
              tab === item && styles.activeTab,
            ]}
            onPress={() => setTab(item)}
          >
            <Text
              style={[
                styles.tabText,
                tab === item && styles.activeTabText,
              ]}
            >
              {item}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.content}>
        {tab === 'Messages' && (
          conversationId ? (
            <>
              <View style={styles.chatHeader}>
                <TouchableOpacity
                  onPress={() => {
                    setConversationId(null);
                    setOtherUser(null);
                    setMessages([]);
                  }}
                >
                  <Text style={styles.back}>‹ Back</Text>
                </TouchableOpacity>

                <Text style={styles.chatName}>
                  {otherUser?.display_name}
                </Text>
              </View>

              <FlatList
                ref={listRef}
                style={styles.list}
                data={messages}
                keyExtractor={item => String(item.id)}
                renderItem={renderMessage}
                refreshControl={
                  <RefreshControl
                    refreshing={refreshing}
                    onRefresh={refreshAll}
                    tintColor="#FFFFFF"
                  />
                }
                ListEmptyComponent={
                  <Text style={styles.empty}>
                    No messages yet. Say hello!
                  </Text>
                }
              />

              <View style={styles.sendArea}>
                <TextInput
                  style={styles.messageInput}
                  placeholder="Write a message..."
                  placeholderTextColor="#8C9AAF"
                  value={message}
                  onChangeText={setMessage}
                  multiline
                  maxLength={5000}
                />

                <TouchableOpacity
                  style={styles.sendButton}
                  onPress={sendMessage}
                  disabled={sending || !message.trim()}
                >
                  {sending ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text style={styles.sendText}>Send</Text>
                  )}
                </TouchableOpacity>
              </View>
            </>
          ) : (
            <ScrollView
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={refreshAll}
                  tintColor="#FFFFFF"
                />
              }
            >
              <Text style={styles.sectionTitle}>Private Messages</Text>
              <Text style={styles.description}>
                Find a WorldLink user to start chatting.
              </Text>

              <TextInput
                style={styles.input}
                placeholder="Enter display name"
                placeholderTextColor="#8C9AAF"
                value={searchName}
                onChangeText={setSearchName}
              />

              <TouchableOpacity
                style={styles.primaryButton}
                onPress={startConversation}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text style={styles.buttonText}>
                    Open Conversation
                  </Text>
                )}
              </TouchableOpacity>
            </ScrollView>
          )
        )}

        {tab === 'Stories' && (
          <View style={styles.flex}>
            <Text style={styles.sectionTitle}>WorldLink Stories</Text>

            <TouchableOpacity
              style={styles.primaryButton}
              onPress={createStory}
            >
              <Text style={styles.buttonText}>
                + Add Photo or Video Story
              </Text>
            </TouchableOpacity>

            <Text style={styles.description}>
              Stories disappear after 24 hours.
            </Text>

            <FlatList
              data={stories}
              keyExtractor={item => String(item.id)}
              renderItem={renderStory}
              numColumns={2}
              contentContainerStyle={styles.storyGrid}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={refreshAll}
                  tintColor="#FFFFFF"
                />
              }
              ListEmptyComponent={
                <Text style={styles.empty}>No active stories yet.</Text>
              }
            />
          </View>
        )}

        {tab === 'Notes' && (
          <View style={styles.flex}>
            <Text style={styles.sectionTitle}>WorldLink Notes</Text>

            <TextInput
              style={styles.noteInput}
              placeholder="What's on your mind?"
              placeholderTextColor="#8C9AAF"
              value={newNote}
              onChangeText={setNewNote}
              multiline
              maxLength={500}
            />

            <TouchableOpacity
              style={styles.primaryButton}
              onPress={publishNote}
            >
              <Text style={styles.buttonText}>Publish Note</Text>
            </TouchableOpacity>

            <FlatList
              data={notes}
              keyExtractor={item => String(item.id)}
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={refreshAll}
                  tintColor="#FFFFFF"
                />
              }
              renderItem={({ item }) => (
                <View style={styles.noteCard}>
                  <Text style={styles.noteAuthor}>
                    {item.user_id === currentUserId
                      ? 'You'
                      : 'WorldLink user'}
                  </Text>

                  <Text style={styles.noteContent}>
                    {item.content}
                  </Text>

                  <Text style={styles.time}>
                    {new Date(item.created_at).toLocaleString()}
                  </Text>
                </View>
              )}
              ListEmptyComponent={
                <Text style={styles.empty}>No notes published yet.</Text>
              }
            />
          </View>
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#101827',
  },
  flex: {
    flex: 1,
  },
  header: {
    padding: 20,
    backgroundColor: '#17243B',
  },
  logo: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#FFFFFF',
    letterSpacing: 2,
  },
  tagline: {
    color: '#9DB4D5',
    marginTop: 4,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: '#17243B',
  },
  tab: {
    flex: 1,
    padding: 15,
    alignItems: 'center',
  },
  activeTab: {
    borderBottomWidth: 3,
    borderBottomColor: '#3478F6',
  },
  tabText: {
    color: '#9DB4D5',
    fontWeight: '600',
  },
  activeTabText: {
    color: '#FFFFFF',
  },
  content: {
    flex: 1,
    padding: 14,
  },
  sectionTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  description: {
    color: '#9DB4D5',
    marginBottom: 15,
  },
  input: {
    backgroundColor: '#26364F',
    color: '#FFFFFF',
    padding: 15,
    borderRadius: 12,
    marginBottom: 12,
  },
  primaryButton: {
    backgroundColor: '#3478F6',
    padding: 15,
    borderRadius: 12,
    alignItems: 'center',
    marginBottom: 14,
  },
  buttonText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  chatHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 20,
    padding: 12,
    backgroundColor: '#17243B',
  },
  back: {
    color: '#72A5FF',
    fontSize: 18,
  },
  chatName: {
    color: '#FFFFFF',
    fontWeight: 'bold',
    fontSize: 18,
  },
  list: {
    flex: 1,
  },
  bubble: {
    maxWidth: '82%',
    padding: 12,
    borderRadius: 14,
    marginVertical: 5,
  },
  mine: {
    alignSelf: 'flex-end',
    backgroundColor: '#3478F6',
  },
  theirs: {
    alignSelf: 'flex-start',
    backgroundColor: '#26364F',
  },
  messageText: {
    color: '#FFFFFF',
    fontSize: 16,
  },
  time: {
    color: '#C4D0E0',
    fontSize: 10,
    marginTop: 5,
  },
  sendArea: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 8,
    backgroundColor: '#17243B',
  },
  messageInput: {
    flex: 1,
    backgroundColor: '#26364F',
    color: '#FFFFFF',
    borderRadius: 12,
    padding: 12,
    maxHeight: 100,
  },
  sendButton: {
    backgroundColor: '#3478F6',
    padding: 14,
    borderRadius: 12,
    marginLeft: 8,
  },
  sendText: {
    color: '#FFFFFF',
    fontWeight: 'bold',
  },
  storyGrid: {
    paddingBottom: 20,
  },
  storyCard: {
    flex: 1,
    margin: 5,
    backgroundColor: '#26364F',
    borderRadius: 12,
    overflow: 'hidden',
  },
  storyImage: {
    width: '100%',
    height: 170,
  },
  videoPlaceholder: {
    height: 170,
    backgroundColor: '#26364F',
    justifyContent: 'center',
    alignItems: 'center',
  },
  playIcon: {
    fontSize: 38,
    color: '#FFFFFF',
  },
  videoText: {
    color: '#FFFFFF',
    marginTop: 8,
    fontSize: 11,
  },
  storyUser: {
    color: '#FFFFFF',
    padding: 10,
  },
  noteInput: {
    minHeight: 90,
    backgroundColor: '#26364F',
    color: '#FFFFFF',
    padding: 14,
    borderRadius: 12,
    marginBottom: 12,
    textAlignVertical: 'top',
  },
  noteCard: {
    backgroundColor: '#26364F',
    borderRadius: 12,
    padding: 15,
    marginVertical: 7,
  },
  noteAuthor: {
    color: '#72A5FF',
    fontWeight: 'bold',
    marginBottom: 8,
  },
  noteContent: {
    color: '#FFFFFF',
    fontSize: 16,
  },
  empty: {
    color: '#9DB4D5',
    textAlign: 'center',
    marginTop: 30,
  },
});
