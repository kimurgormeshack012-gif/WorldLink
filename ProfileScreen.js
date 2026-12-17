
import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  Image,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';
import { supabase } from './supabase';

export default function ProfileScreen() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [posts, setPosts] = useState([]);
  const [displayName, setDisplayName] = useState('');
  const [bio, setBio] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [editing, setEditing] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    loadProfile();
  }, []);

  async function loadProfile() {
    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError) throw authError;

      const currentUser = authData.user;

      if (!currentUser) {
        setLoading(false);
        Alert.alert('Login required', 'Please sign in first.');
        return;
      }

      setUser(currentUser);

      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', currentUser.id)
        .maybeSingle();

      if (error) throw error;

      if (data) {
        setProfile(data);
        setDisplayName(data.display_name || '');
        setBio(data.bio || '');
        setAvatarUrl(data.avatar_url || '');
      } else {
        setProfile(null);
        setDisplayName(
          currentUser.user_metadata?.display_name || ''
        );
        setBio('');
        setAvatarUrl('');
      }

      await loadPosts(currentUser.id);
    } catch (error) {
      Alert.alert('Profile error', error.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }

  async function loadPosts(userId) {
    const { data, error } = await supabase
      .from('posts')
      .select('*')
      .eq('author_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      console.log('Posts error:', error.message);
      return;
    }

    setPosts(data || []);
  }

  async function chooseAvatar() {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Permission required',
          'Allow photo library access to choose a profile picture.'
        );
        return;
      }

      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ['images'],
        allowsEditing: true,
        aspect: [1, 1],
        quality: 0.8,
      });

      if (result.canceled || !result.assets?.length) return;

      await uploadAvatar(result.assets[0].uri);
    } catch (error) {
      Alert.alert('Photo error', error.message);
    }
  }

  async function uploadAvatar(uri) {
    if (!user) return;

    setUploading(true);

    try {
      const base64 = await FileSystem.readAsStringAsync(uri, {
        encoding: FileSystem.EncodingType.Base64,
      });

      const filePath = `${user.id}/${Date.now()}.jpg`;

      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(filePath, decode(base64), {
          contentType: 'image/jpeg',
          upsert: true,
        });

      if (uploadError) throw uploadError;

      const { data } = supabase.storage
        .from('avatars')
        .getPublicUrl(filePath);

      setAvatarUrl(data.publicUrl);
      Alert.alert('Success', 'Profile picture uploaded.');
    } catch (error) {
      Alert.alert('Upload failed', error.message);
    } finally {
      setUploading(false);
    }
  }

  async function saveProfile() {
    if (!user) return;

    if (!displayName.trim()) {
      Alert.alert('Required', 'Enter your display name.');
      return;
    }

    setSaving(true);

    try {
      const username =
        profile?.username ||
        user.user_metadata?.username ||
        user.email?.split('@')[0] ||
        'user';

      const updates = {
        id: user.id,
        display_name: displayName.trim(),
        username,
        bio: bio.trim(),
        avatar_url: avatarUrl,
      };

      const { data, error } = await supabase
        .from('profiles')
        .upsert(updates, { onConflict: 'id' })
        .select()
        .single();

      if (error) throw error;

      setProfile(data);
      setEditing(false);

      Alert.alert('Success', 'Your profile has been saved.');
    } catch (error) {
      Alert.alert('Save failed', error.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#0095f6" />
        <Text style={styles.loadingText}>Loading profile...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={() => {
            setRefreshing(true);
            loadProfile();
          }}
        />
      }
    >
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Profile</Text>

        <TouchableOpacity onPress={() => setEditing(!editing)}>
          <Ionicons
            name={editing ? 'close' : 'settings-outline'}
            size={25}
            color="#fff"
          />
        </TouchableOpacity>
      </View>

      <View style={styles.profileSection}>
        <TouchableOpacity
          style={styles.avatarContainer}
          onPress={editing ? chooseAvatar : undefined}
          disabled={!editing || uploading}
        >
          {avatarUrl ? (
            <Image source={{ uri: avatarUrl }} style={styles.avatar} />
          ) : (
            <View style={styles.avatarPlaceholder}>
              <Ionicons name="person" size={55} color="#999" />
            </View>
          )}

          {editing && (
            <View style={styles.cameraIcon}>
              <Ionicons name="camera" size={17} color="#fff" />
            </View>
          )}
        </TouchableOpacity>

        {uploading && (
          <ActivityIndicator color="#0095f6" />
        )}

        <Text style={styles.displayName}>
          {displayName || 'Your name'}
        </Text>

        <Text style={styles.username}>
          @{profile?.username || user?.user_metadata?.username || 'user'}
        </Text>

        {!editing && (
          <Text style={styles.bio}>
            {bio || 'Add a bio to tell people about yourself.'}
          </Text>
        )}

        <View style={styles.stats}>
          <View style={styles.stat}>
            <Text style={styles.statNumber}>{posts.length}</Text>
            <Text style={styles.statLabel}>Posts</Text>
          </View>

          <View style={styles.stat}>
            <Text style={styles.statNumber}>—</Text>
            <Text style={styles.statLabel}>Followers</Text>
          </View>

          <View style={styles.stat}>
            <Text style={styles.statNumber}>—</Text>
            <Text style={styles.statLabel}>Following</Text>
          </View>
        </View>

        {!editing && (
          <TouchableOpacity
            style={styles.editButton}
            onPress={() => setEditing(true)}
          >
            <Text style={styles.editButtonText}>Edit profile</Text>
          </TouchableOpacity>
        )}
      </View>

      {editing && (
        <View style={styles.editSection}>
          <Text style={styles.label}>Display name</Text>
          <TextInput
            style={styles.input}
            value={displayName}
            onChangeText={setDisplayName}
            placeholder="Your name"
            placeholderTextColor="#888"
          />

          <Text style={styles.label}>Bio</Text>
          <TextInput
            style={[styles.input, styles.bioInput]}
            value={bio}
            onChangeText={setBio}
            placeholder="Write something about yourself..."
            placeholderTextColor="#888"
            multiline
            maxLength={160}
          />

          <Text style={styles.characterCount}>
            {bio.length}/160
          </Text>

          <TouchableOpacity
            style={styles.saveButton}
            onPress={saveProfile}
            disabled={saving || uploading}
          >
            {saving ? (
              <ActivityIndicator color="#fff" />
            ) : (
              <Text style={styles.saveButtonText}>Save profile</Text>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            style={styles.cancelButton}
            onPress={() => {
              setDisplayName(profile?.display_name || '');
              setBio(profile?.bio || '');
              setAvatarUrl(profile?.avatar_url || '');
              setEditing(false);
            }}
          >
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      )}

      <View style={styles.postsHeader}>
        <Ionicons name="grid-outline" size={23} color="#fff" />
        <Text style={styles.postsTitle}>Your posts</Text>
      </View>

      {posts.length === 0 ? (
        <View style={styles.empty}>
          <Ionicons name="images-outline" size={45} color="#777" />
          <Text style={styles.emptyTitle}>No posts yet</Text>
          <Text style={styles.emptyText}>
            Your published posts will appear here.
          </Text>
        </View>
      ) : (
        posts.map((post) => (
          <View key={post.id} style={styles.post}>
            <Text style={styles.postText}>{post.body}</Text>
            <Text style={styles.postDate}>
              {post.created_at
                ? new Date(post.created_at).toLocaleDateString()
                : ''}
            </Text>
          </View>
        ))
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#080808',
  },
  center: {
    flex: 1,
    backgroundColor: '#080808',
    justifyContent: 'center',
    alignItems: 'center',
  },
  loadingText: {
    color: '#aaa',
    marginTop: 12,
  },
  header: {
    padding: 18,
    paddingTop: 24,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: {
    color: '#fff',
    fontSize: 23,
    fontWeight: 'bold',
  },
  profileSection: {
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingBottom: 22,
  },
  avatarContainer: {
    position: 'relative',
    marginTop: 12,
    marginBottom: 14,
  },
  avatar: {
    width: 112,
    height: 112,
    borderRadius: 56,
    borderWidth: 3,
    borderColor: '#0095f6',
  },
  avatarPlaceholder: {
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: '#252525',
    justifyContent: 'center',
    alignItems: 'center',
  },
  cameraIcon: {
    position: 'absolute',
    bottom: 0,
    right: 0,
    backgroundColor: '#0095f6',
    borderRadius: 18,
    padding: 8,
  },
  displayName: {
    color: '#fff',
    fontSize: 21,
    fontWeight: 'bold',
    marginTop: 5,
  },
  username: {
    color: '#999',
    marginTop: 4,
  },
  bio: {
    color: '#ddd',
    textAlign: 'center',
    marginTop: 13,
    lineHeight: 21,
  },
  stats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    marginTop: 24,
  },
  stat: {
    alignItems: 'center',
  },
  statNumber: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 19,
  },
  statLabel: {
    color: '#aaa',
    marginTop: 5,
  },
  editButton: {
    backgroundColor: '#262626',
    paddingVertical: 11,
    paddingHorizontal: 45,
    borderRadius: 8,
    marginTop: 22,
  },
  editButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  editSection: {
    padding: 18,
  },
  label: {
    color: '#fff',
    marginBottom: 8,
    fontWeight: '600',
  },
  input: {
    backgroundColor: '#202020',
    borderRadius: 9,
    color: '#fff',
    padding: 14,
    marginBottom: 17,
    fontSize: 15,
  },
  bioInput: {
    minHeight: 95,
    textAlignVertical: 'top',
  },
  characterCount: {
    color: '#888',
    textAlign: 'right',
    marginTop: -12,
    marginBottom: 15,
  },
  saveButton: {
    backgroundColor: '#0095f6',
    padding: 14,
    borderRadius: 9,
    alignItems: 'center',
  },
  saveButtonText: {
    color: '#fff',
    fontWeight: 'bold',
  },
  cancelButton: {
    alignItems: 'center',
    padding: 14,
  },
  cancelText: {
    color: '#aaa',
  },
  postsHeader: {
    borderTopWidth: 1,
    borderTopColor: '#292929',
    padding: 18,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  postsTitle: {
    color: '#fff',
    fontSize: 17,
    fontWeight: 'bold',
  },
  empty: {
    alignItems: 'center',
    padding: 35,
  },
  emptyTitle: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 17,
    marginTop: 12,
  },
  emptyText: {
    color: '#888',
    marginTop: 6,
    textAlign: 'center',
  },
  post: {
    marginHorizontal: 15,
    marginBottom: 12,
    padding: 15,
    backgroundColor: '#191919',
    borderRadius: 10,
  },
  postText: {
    color: '#fff',
    fontSize: 15,
  },
  postDate: {
    color: '#888',
    fontSize: 11,
    marginTop: 10,
  },
});
