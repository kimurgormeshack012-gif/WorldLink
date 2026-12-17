
import React, { useEffect, useState, useRef } from 'react';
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
} from 'react-native';

import { supabase } from './supabase';

export default function MessagesScreen({ currentUserId }) {
  const [username, setUsername] = useState('');
  const [recipientId, setRecipientId] = useState(null);
  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);

  const listRef = useRef(null);

  useEffect(() => {
    if (!conversationId) return;

    loadMessages();

    const channel = supabase
      .channel(`messages-${conversationId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${conversationId}`,
        },
        (payload) => {
          if (payload.eventType === 'INSERT') {
            setMessages(previous => {
              if (previous.some(m => m.id === payload.new.id)) {
                return previous;
              }
              return [...previous, payload.new];
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [conversationId]);

  async function loadMessages() {
    const { data, error } = await supabase
      .from('messages')
      .select('*')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true });

    if (error) {
      Alert.alert('Messages error', error.message);
      return;
    }

    setMessages(data || []);
  }

  async function findUser() {
    if (!username.trim()) return;

    setLoading(true);

    const { data, error } = await supabase
      .from('profiles')
      .select('id, display_name')
      .ilike('display_name', `%${username.trim()}%`)
      .limit(1)
      .maybeSingle();

    setLoading(false);

    if (error || !data) {
      Alert.alert('User not found', 'Check the display name.');
      return;
    }

    if (data.id === currentUserId) {
      Alert.alert('Notice', 'You cannot message yourself.');
      return;
    }

    setRecipientId(data.id);
    Alert.alert('User found', `Ready to message ${data.display_name}`);
  }

  async function startConversation() {
    if (!currentUserId || !recipientId) return;

    setLoading(true);

    const { data: conversation, error } = await supabase
      .from('conversations')
      .insert({})
      .select('id')
      .single();

    if (error) {
      setLoading(false);
      Alert.alert('Conversation error', error.message);
      return;
    }

    const { error: participantError } = await supabase
      .from('conversation_participants')
      .insert([
        {
          conversation_id: conversation.id,
          user_id: currentUserId,
        },
        {
          conversation_id: conversation.id,
          user_id: recipientId,
        },
      ]);

    setLoading(false);

    if (participantError) {
      Alert.alert('Participant error', participantError.message);
      return;
    }

    setConversationId(conversation.id);
  }

  async function sendMessage() {
    if (!message.trim() || !conversationId || sending) return;

    const content = message.trim();
    setMessage('');
    setSending(true);

    const { error } = await supabase
      .from('messages')
      .insert({
        conversation_id: conversationId,
        sender_id: currentUserId,
        content,
      });

    setSending(false);

    if (error) {
      setMessage(content);
      Alert.alert('Send failed', error.message);
    }
  }

  function renderMessage({ item }) {
    const mine = item.sender_id === currentUserId;

    return (
      <View style={[
        styles.message,
        mine ? styles.mine : styles.theirs,
      ]}>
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

  if (!currentUserId) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>Please sign in first</Text>
      </View>
    );
  }

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      {!conversationId ? (
        <View style={styles.center}>
          <Text style={styles.title}>WorldLink Messages</Text>

          <TextInput
            style={styles.input}
            placeholder="Enter user's display name"
            placeholderTextColor="#999"
            value={username}
            onChangeText={setUsername}
          />

          <TouchableOpacity
            style={styles.button}
            onPress={findUser}
            disabled={loading}
          >
            <Text style={styles.buttonText}>Find User</Text>
          </TouchableOpacity>

          {recipientId && (
            <TouchableOpacity
              style={styles.button}
              onPress={startConversation}
              disabled={loading}
            >
              <Text style={styles.buttonText}>
                Start Real Conversation
              </Text>
            </TouchableOpacity>
          )}

          {loading && <ActivityIndicator color="#2196F3" />}
        </View>
      ) : (
        <>
          <View style={styles.header}>
            <Text style={styles.title}>Messages</Text>
            <Text style={styles.online}>Live messaging</Text>
          </View>

          <FlatList
            ref={listRef}
            data={messages}
            keyExtractor={item => item.id}
            renderItem={renderMessage}
            contentContainerStyle={styles.chat}
            onContentSizeChange={() =>
              listRef.current?.scrollToEnd({ animated: true })
            }
            ListEmptyComponent={
              <Text style={styles.empty}>
                Start your conversation.
              </Text>
            }
          />

          <View style={styles.inputRow}>
            <TextInput
              style={styles.messageInput}
              placeholder="Write a message..."
              placeholderTextColor="#999"
              value={message}
              onChangeText={setMessage}
              multiline
            />

            <TouchableOpacity
              style={styles.sendButton}
              onPress={sendMessage}
              disabled={sending}
            >
              <Text style={styles.buttonText}>
                {sending ? '...' : 'Send'}
              </Text>
            </TouchableOpacity>
          </View>
        </>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#101820',
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  header: {
    padding: 18,
    borderBottomWidth: 1,
    borderBottomColor: '#303b45',
  },
  title: {
    color: '#fff',
    fontSize: 22,
    fontWeight: 'bold',
    marginBottom: 12,
  },
  online: {
    color: '#36d98a',
  },
  input: {
    width: '100%',
    backgroundColor: '#25313b',
    color: '#fff',
    padding: 15,
    borderRadius: 10,
    marginBottom: 12,
  },
  button: {
    backgroundColor: '#1685e5',
    padding: 14,
    borderRadius: 10,
    marginTop: 10,
    width: '100%',
    alignItems: 'center',
  },
  buttonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  chat: {
    padding: 15,
    flexGrow: 1,
  },
  message: {
    maxWidth: '82%',
    padding: 12,
    borderRadius: 14,
    marginVertical: 5,
  },
  mine: {
    alignSelf: 'flex-end',
    backgroundColor: '#087ee0',
  },
  theirs: {
    alignSelf: 'flex-start',
    backgroundColor: '#303b45',
  },
  messageText: {
    color: '#fff',
    fontSize: 16,
  },
  time: {
    color: '#d0d0d0',
    fontSize: 10,
    marginTop: 5,
    textAlign: 'right',
  },
  empty: {
    color: '#aaa',
    textAlign: 'center',
    marginTop: 30,
  },
  inputRow: {
    flexDirection: 'row',
    padding: 10,
    alignItems: 'center',
    backgroundColor: '#202b35',
  },
  messageInput: {
    flex: 1,
    color: '#fff',
    backgroundColor: '#303b45',
    padding: 12,
    borderRadius: 20,
    maxHeight: 100,
  },
  sendButton: {
    backgroundColor: '#1685e5',
    padding: 14,
    borderRadius: 20,
    marginLeft: 8,
  },
});
