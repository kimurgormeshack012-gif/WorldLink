
import React, { useState } from 'react';

import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { supabase } from './supabase';

export default function CreateScreen({
  navigation,
  onPostCreated,
  onClose,
}) {
  const [body, setBody] = useState('');
  const [publishing, setPublishing] = useState(false);

  const publishPost = async () => {
    const content = body.trim();

    if (!content) {
      Alert.alert('Empty post', 'Write something before publishing.');
      return;
    }

    if (publishing) return;

    try {
      setPublishing(true);

      // Get authenticated user
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        throw new Error('Please log in before publishing.');
      }

      // Get actual account name
      const authorName =
        user.user_metadata?.display_name ||
        user.user_metadata?.username ||
        user.email?.split('@')[0] ||
        'WorldLink user';

      // Insert real post into Supabase
      const { data, error } = await supabase
        .from('posts')
        .insert({
          author_id: user.id,
          author_name: authorName,
          body: content,
        })
        .select()
        .single();

      if (error) throw error;

      // Notify parent feed
      if (onPostCreated) {
        onPostCreated(data);
      }

      setBody('');

      Alert.alert(
        'Published!',
        'Your post is now on WorldLink.',
        [
          {
            text: 'OK',
            onPress: () => {
              if (onClose) {
                onClose();
              } else {
                navigation?.goBack();
              }
            },
          },
        ]
      );

    } catch (error) {
      console.log('Post publishing error:', error);

      Alert.alert(
        'Publishing failed',
        error.message || 'Could not publish your post.'
      );
    } finally {
      setPublishing(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />

      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        {/* Header */}
        <View style={styles.header}>
          <TouchableOpacity
            onPress={onClose || (() => navigation?.goBack())}
          >
            <Ionicons
              name="close"
              size={28}
              color="#fff"
            />
          </TouchableOpacity>

          <Text style={styles.headerTitle}>
            Create Post
          </Text>

          <TouchableOpacity
            style={[
              styles.publishButton,
              (!body.trim() || publishing) && styles.disabledButton,
            ]}
            onPress={publishPost}
            disabled={!body.trim() || publishing}
          >
            {publishing ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <Text style={styles.publishText}>
                Publish
              </Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Composer */}
        <View style={styles.composer}>
          <View style={styles.userRow}>
            <View style={styles.avatar}>
              <Ionicons
                name="person"
                size={25}
                color="#fff"
              />
            </View>

            <View>
              <Text style={styles.username}>
                WorldLink
              </Text>

              <Text style={styles.visibility}>
                <Ionicons
                  name="globe-outline"
                  size={12}
                  color="#4D91FF"
                />
                {' '}Public post
              </Text>
            </View>
          </View>

          <TextInput
            style={styles.textInput}
            placeholder="What's happening in your world?"
            placeholderTextColor="#7E89A5"
            multiline
            textAlignVertical="top"
            value={body}
            onChangeText={setBody}
            maxLength={5000}
            editable={!publishing}
          />

          <Text style={styles.characterCount}>
            {body.length}/5000
          </Text>

          <View style={styles.divider} />

          {/* Available creation tools */}
          <Text style={styles.toolsTitle}>
            Create something
          </Text>

          <View style={styles.tools}>
            <View style={styles.toolItem}>
              <Ionicons
                name="chatbubble-ellipses-outline"
                size={25}
                color="#4D91FF"
              />
              <Text style={styles.toolText}>
                Text post
              </Text>
            </View>

            <View style={styles.toolItem}>
              <Ionicons
                name="image-outline"
                size={25}
                color="#39C98A"
              />
              <Text style={styles.toolText}>
                Photos coming next
              </Text>
            </View>

            <View style={styles.toolItem}>
              <Ionicons
                name="videocam-outline"
                size={25}
                color="#D77BFF"
              />
              <Text style={styles.toolText}>
                Reels
              </Text>
            </View>
          </View>

        </View>

        {/* Bottom publish */}
        <View style={styles.bottom}>
          <TouchableOpacity
            style={[
              styles.bottomButton,
              (!body.trim() || publishing) && styles.disabledButton,
            ]}
            onPress={publishPost}
            disabled={!body.trim() || publishing}
          >
            {publishing ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <>
                <Ionicons
                  name="cloud-upload-outline"
                  size={21}
                  color="#fff"
                />

                <Text style={styles.bottomButtonText}>
                  Publish to WorldLink
                </Text>
              </>
            )}
          </TouchableOpacity>
        </View>

      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#080D20',
  },

  header: {
    height: 60,
    paddingHorizontal: 17,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#202943',
  },

  headerTitle: {
    color: '#fff',
    fontSize: 19,
    fontWeight: 'bold',
  },

  publishButton: {
    backgroundColor: '#287BFF',
    paddingHorizontal: 18,
    paddingVertical: 9,
    borderRadius: 20,
    minWidth: 75,
    alignItems: 'center',
  },

  publishText: {
    color: '#fff',
    fontWeight: 'bold',
  },

  disabledButton: {
    opacity: 0.45,
  },

  composer: {
    padding: 18,
    flex: 1,
  },

  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 20,
  },

  avatar: {
    width: 48,
    height: 48,
    borderRadius: 25,
    backgroundColor: '#287BFF',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },

  username: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 15,
  },

  visibility: {
    color: '#9BA8C4',
    fontSize: 12,
    marginTop: 4,
  },

  textInput: {
    color: '#fff',
    fontSize: 18,
    minHeight: 180,
    padding: 0,
  },

  characterCount: {
    color: '#8792AB',
    textAlign: 'right',
    fontSize: 12,
    marginTop: 8,
  },

  divider: {
    height: 1,
    backgroundColor: '#26314D',
    marginVertical: 20,
  },

  toolsTitle: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 18,
  },

  tools: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 20,
  },

  toolItem: {
    alignItems: 'center',
    minWidth: 85,
  },

  toolText: {
    color: '#B4BED5',
    fontSize: 11,
    marginTop: 8,
    textAlign: 'center',
  },

  bottom: {
    padding: 18,
    borderTopWidth: 1,
    borderTopColor: '#202943',
  },

  bottomButton: {
    backgroundColor: '#287BFF',
    height: 52,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 10,
  },

  bottomButtonText: {
    color: '#fff',
    fontSize: 15,
    fontWeight: 'bold',
  },
});
