
import React, { useState } from 'react';
import {
  View, Text as NativeText, TextInput as NativeTextInput, TouchableOpacity,
  ScrollView, StyleSheet, ActivityIndicator,
  KeyboardAvoidingView, Platform, Alert
} from 'react-native';
import { LocalizedText as Text, LocalizedTextInput as TextInput } from './translations';

import { Ionicons } from '@expo/vector-icons';
import { supabase } from './supabase';

export default function LinkAIScreen({ navigation }) {
  const [message, setMessage] = useState('');
  const [conversationId, setConversationId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(false);

  const sendMessage = async () => {
    const cleanMessage = message.trim();

    if (!cleanMessage || loading) return;

    setMessage('');
    setMessages(old => [
      ...old,
      { role: 'user', content: cleanMessage }
    ]);

    setLoading(true);

    try {
      const { data: sessionData, error: sessionError } =
        await supabase.auth.getSession();

      if (sessionError) throw sessionError;
      if (!sessionData.session) {
        throw new Error('Please log in to use Link AI.');
      }

      const { data, error } = await supabase.functions.invoke(
        'link-ai',
        {
          body: {
            message: cleanMessage,
            conversationId,
            mode: 'chat'
          }
        }
      );

      if (error) throw error;
      if (!data?.reply) {
        throw new Error('Link AI returned an empty response.');
      }

      setConversationId(data.conversationId);

      setMessages(old => [
        ...old,
        { role: 'assistant', content: data.reply }
      ]);

    } catch (error) {
      Alert.alert(
        'Link AI connection error',
        error.message || 'Could not connect to Link AI.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Ionicons name="arrow-back" size={25} color="#FFFFFF" />
        </TouchableOpacity>

        <View style={{ flex: 1, marginLeft: 15 }}>
          <Text style={styles.title}>Link AI</Text>
          <Text style={styles.subtitle}>Your WorldLink assistant</Text>
        </View>

        <Ionicons name="sparkles" size={26} color="#8B4DFF" />
      </View>

      <ScrollView
        style={styles.chat}
        contentContainerStyle={{ padding: 16 }}
        keyboardShouldPersistTaps="handled"
      >
        {messages.length === 0 && (
          <View style={styles.welcome}>
            <Ionicons name="sparkles" size={45} color="#8B4DFF" />
            <Text style={styles.welcomeTitle}>Welcome to Link AI</Text>
            <Text style={styles.subtitle}>
              Ask questions, brainstorm ideas, or get help
              writing captions for your posts.
            </Text>
          </View>
        )}

        {messages.map((item, index) => (
          <View
            key={index}
            style={[
              styles.bubble,
              item.role === 'user'
                ? styles.userBubble
                : styles.aiBubble
            ]}
          >
            <Text style={styles.role}>
              {item.role === 'user' ? 'You' : 'Link AI'}
            </Text>
            <Text style={styles.message}>{item.content}</Text>
          </View>
        ))}

        {loading && (
          <View style={styles.loading}>
            <ActivityIndicator color="#8B4DFF" />
            <Text style={styles.subtitle}>Link AI is thinking...</Text>
          </View>
        )}
      </ScrollView>

      {message.trim().length > 0 && (
        <View style={{ marginHorizontal: 14, marginBottom: 8, paddingHorizontal: 14, paddingVertical: 10, maxHeight: 112, borderRadius: 15, backgroundColor: '#171D2A', borderWidth: 1, borderColor: '#394765' }}>
          <Text style={{ color: '#9BA8C7', fontSize: 11, fontWeight: '700', marginBottom: 5 }}>MESSAGE PREVIEW</Text>
          <ScrollView nestedScrollEnabled>
            <Text selectable style={{ color: '#FFFFFF', fontSize: 15, lineHeight: 21 }}>{message}</Text>
          </ScrollView>
        </View>
      )}
      <View style={styles.inputArea}>
        <TextInput
          style={styles.input}
          value={message}
          onChangeText={setMessage}
          placeholder="Message Link AI..."
          placeholderTextColor="#8992A5"
          multiline
          maxLength={12000}
        />

        <TouchableOpacity
          style={styles.send}
          onPress={sendMessage}
          disabled={loading || !message.trim()}
        >
          <Ionicons name="send" size={21} color="#FFFFFF" />
        </TouchableOpacity>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#080B10'
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderBottomWidth: 1,
    borderColor: '#292F38'
  },
  title: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '900'
  },
  subtitle: {
    color: '#A7AFBC',
    fontSize: 12,
    marginTop: 4
  },
  chat: { flex: 1 },
  welcome: {
    alignItems: 'center',
    marginTop: 65,
    padding: 20
  },
  welcomeTitle: {
    color: '#FFFFFF',
    fontSize: 22,
    fontWeight: '900',
    marginTop: 15,
    marginBottom: 8
  },
  bubble: {
    padding: 14,
    borderRadius: 16,
    marginBottom: 12,
    maxWidth: '90%'
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: '#263D68'
  },
  aiBubble: {
    alignSelf: 'flex-start',
    backgroundColor: '#20252D'
  },
  role: {
    color: '#8B4DFF',
    fontWeight: '800',
    marginBottom: 6
  },
  message: {
    color: '#FFFFFF',
    fontSize: 15,
    lineHeight: 22
  },
  loading: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'center',
    padding: 12
  },
  inputArea: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    padding: 12,
    borderTopWidth: 1,
    borderColor: '#292F38',
    gap: 9
  },
  input: {
    flex: 1,
    backgroundColor: '#171B22',
    color: '#FFFFFF',
    borderRadius: 17,
    padding: 13,
    maxHeight: 110,
    borderWidth: 1,
    borderColor: '#292F38'
  },
  send: {
    backgroundColor: '#287BFF',
    width: 46,
    height: 46,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center'
  }
});
