
import React, { useEffect, useState, useCallback } from 'react';

import {
  View,
  Text as NativeText,
  TextInput as NativeTextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Image,
  ActivityIndicator,
  Alert,
  Modal,
  FlatList,
  Share,
} from 'react-native';
import { LocalizedText as Text, LocalizedTextInput as TextInput } from './translations';

import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import * as MediaLibrary from 'expo-media-library';
import * as Clipboard from 'expo-clipboard';
import { LinearGradient } from 'expo-linear-gradient';
import { decode } from 'base64-arraybuffer';

import { supabase } from './supabase';

const C = {
  background: '#080D20',
  surface: '#111A33',
  card: '#151F3D',
  border: '#263455',
  blue: '#287BFF',
  purple: '#8B4DFF',
  white: '#FFFFFF',
  muted: '#9BA8C7',
};

const AVATAR_BUCKET = 'avatars';

const TABS = [
  { name: 'Posts', icon: 'grid-outline' },
  { name: 'Reels', icon: 'play-outline' },
  { name: 'Reposts', icon: 'repeat-outline' },
  { name: 'Tagged', icon: 'person-outline' },
];

function EditProfileModal({ editVisible, setEditVisible, saving, saveProfile, editForm, avatar, selectAvatar, updateField }) {
  return (
    <Modal
      visible={editVisible}
      animationType="slide"
      onRequestClose={() => setEditVisible(false)}
    >
      <View style={styles.editScreen}>
        <View style={styles.editHeader}>
          <TouchableOpacity
            onPress={() => setEditVisible(false)}
          >
            <Ionicons name="close" size={27} color={C.white} />
          </TouchableOpacity>

          <Text style={styles.editTitle}>
            Edit profile
          </Text>

          <TouchableOpacity
            onPress={saveProfile}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color={C.blue} />
            ) : (
              <Text style={styles.saveText}>Save</Text>
            )}
          </TouchableOpacity>
        </View>

        <ScrollView
          contentContainerStyle={styles.editContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.photoEditor}>
            <TouchableOpacity onPress={selectAvatar}>
              {avatar ? (
                <Image
                  source={{ uri: avatar }}
                  style={styles.editAvatar}
                />
              ) : (
                <View style={styles.editAvatarPlaceholder}>
                  <Ionicons
                    name="person"
                    size={45}
                    color={C.muted}
                  />
                </View>
              )}
            </TouchableOpacity>

            <TouchableOpacity onPress={selectAvatar}>
              <Text style={styles.changePhoto}>
                Edit picture or avatar
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.inputLabel}>Name</Text>
          <TextInput
            style={styles.editInput}
            value={editForm.full_name}
            onChangeText={(v) => updateField('full_name', v)}
            placeholder="Your name"
            placeholderTextColor={C.muted}
          />

          <Text style={styles.inputLabel}>Username</Text>
          <TextInput
            style={styles.editInput}
            value={editForm.username}
            onChangeText={(v) => updateField('username', v)}
            placeholder="username"
            placeholderTextColor={C.muted}
            autoCapitalize="none"
          />

          <Text style={styles.inputLabel}>Bio</Text>
          <TextInput
            style={[styles.editInput, styles.bioInput]}
            value={editForm.bio}
            onChangeText={(v) => updateField('bio', v)}
            placeholder="Write something about yourself"
            placeholderTextColor={C.muted}
            multiline
            maxLength={150}
          />

          <Text style={styles.inputLabel}>Website</Text>
          <TextInput
            style={styles.editInput}
            value={editForm.website}
            onChangeText={(v) => updateField('website', v)}
            placeholder="https://yourwebsite.com"
            placeholderTextColor={C.muted}
            autoCapitalize="none"
          />

          <Text style={styles.inputLabel}>Pronouns</Text>
          <TextInput
            style={styles.editInput}
            value={editForm.pronouns}
            onChangeText={(v) => updateField('pronouns', v)}
            placeholder="Optional"
            placeholderTextColor={C.muted}
          />

          <Text style={styles.inputLabel}>Gender</Text>
          <TextInput
            style={styles.editInput}
            value={editForm.gender}
            onChangeText={(v) => updateField('gender', v)}
            placeholder="Optional"
            placeholderTextColor={C.muted}
          />

          <TouchableOpacity
            style={styles.saveButton}
            onPress={saveProfile}
            disabled={saving}
          >
            {saving ? (
              <ActivityIndicator color={C.white} />
            ) : (
              <Text style={styles.saveButtonText}>
                Save changes
              </Text>
            )}
          </TouchableOpacity>
        </ScrollView>
      </View>
    </Modal>
  );
}

export default function ProfileScreen({
  currentUserId,
  navigation,
  onSwitchAccount,
  onAvatarChange,
}) {
  const [liveClock, setLiveClock] = useState(() => new Date());
  useEffect(() => {
    const clockTimer = setInterval(() => setLiveClock(new Date()), 1000);
    return () => clearInterval(clockTimer);
  }, []);

  const liveTime = liveClock.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const [profile, setProfile] = useState(null);
  const [verifiedBadge, setVerifiedBadge] = useState(null);
  const [posts, setPosts] = useState([]);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [activeTab, setActiveTab] = useState('Posts');

  const [editVisible, setEditVisible] = useState(false);
  const [menuVisible, setMenuVisible] = useState(false);
  const [accountMenuVisible, setAccountMenuVisible] = useState(false);
  const [shareProfileVisible, setShareProfileVisible] = useState(false);
  const [shareColorIndex, setShareColorIndex] = useState(0);
  const [shareBusy, setShareBusy] = useState(false);

  const [followers, setFollowers] = useState(0);
  const [following, setFollowing] = useState(0);

  const [avatar, setAvatar] = useState(null);
  const [storyHighlights, setStoryHighlights] = useState([]);

  const [editForm, setEditForm] = useState({
    full_name: '',
    username: '',
    bio: '',
    website: '',
    pronouns: '',
    gender: '',
  });

  // ----------------------------------
  // PROFILE DATA
  // ----------------------------------

  const loadProfile = useCallback(async () => {
    if (!currentUserId) return;

    try {
      setLoading(true);

      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .eq('id', currentUserId)
        .maybeSingle();

      if (error) throw error;

      const loadedProfile = data || {
        id: currentUserId,
        display_name: '',
        username: '',
        bio: '',
        website: '',
        pronouns: '',
        gender: '',
        avatar_url: null,
      };

      setProfile(loadedProfile);

      const { data: badgeData, error: badgeError } = await supabase
        .from('verified_profiles')
        .select('user_id, badge_type, approved_at')
        .eq('user_id', currentUserId)
        .maybeSingle();

      if (badgeError) {
        console.log('Verification badge loading error:', badgeError.message);
        setVerifiedBadge(null);
      } else {
        setVerifiedBadge(badgeData || null);
      }

      setEditForm({
        full_name: loadedProfile.display_name || '',
        username: loadedProfile.username || '',
        bio: loadedProfile.bio || '',
        website: loadedProfile.website || '',
        pronouns: loadedProfile.pronouns || '',
        gender: loadedProfile.gender || '',
      });

      setAvatar(loadedProfile.avatar_url || null);
      onAvatarChange?.(loadedProfile.avatar_url || null);

      await Promise.all([
        loadPosts(),
        loadFollowCounts(),
      ]);
    } catch (error) {
      console.log('Profile loading error:', error.message);

      Alert.alert(
        'Profile error',
        error.message || 'Could not load your profile.'
      );
    } finally {
      setLoading(false);
    }
  }, [currentUserId]);

  // ----------------------------------
  // POSTS
  // ----------------------------------

  const loadPosts = async () => {
    try {
      const { data, error } = await supabase
        .from('posts')
        .select('*')
        .eq('user_id', currentUserId)
        .order('created_at', { ascending: false });

      if (error) throw error;

      setPosts(data || []);
      const { data: highlightData, error: highlightError } = await supabase
        .from('story_highlights')
        .select('id,title,cover_url,story_ids,created_at')
        .eq('user_id', currentUserId)
        .order('created_at', { ascending: false });
      if (highlightError) throw highlightError;
      setStoryHighlights(highlightData || []);
    } catch (error) {
      console.log('Posts loading error:', error.message);
    }
  };

  // ----------------------------------
  // FOLLOW COUNTS
  // ----------------------------------

  const loadFollowCounts = async () => {
    try {
      const { count: followerCount, error: followerError } =
        await supabase
          .from('follows')
          .select('*', { count: 'exact', head: true })
          .eq('following_id', currentUserId)
          .eq('status', 'accepted');

      if (followerError) throw followerError;

      const { count: followingCount, error: followingError } =
        await supabase
          .from('follows')
          .select('*', { count: 'exact', head: true })
          .eq('follower_id', currentUserId)
          .eq('status', 'accepted');

      if (followingError) throw followingError;

      setFollowers(followerCount || 0);
      setFollowing(followingCount || 0);
    } catch (error) {
      console.log('Follow count error:', error.message);
    }
  };

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  // ----------------------------------
  // UPDATE EDIT FORM
  // ----------------------------------

  const updateField = (field, value) => {
    setEditForm((previous) => ({
      ...previous,
      [field]: value,
    }));
  };

  // ----------------------------------
  // SELECT PROFILE PHOTO
  // ----------------------------------

  const selectAvatar = async () => {
    try {
      const permission =
        await ImagePicker.requestMediaLibraryPermissionsAsync();

      if (!permission.granted) {
        Alert.alert(
          'Permission required',
          'Allow access to your photos to select a profile picture.'
        );
        return;
      }

      const result =
        await ImagePicker.launchImageLibraryAsync({
          mediaTypes: ['images'],
          allowsEditing: true,
          aspect: [1, 1],
          quality: 0.85,
        });

      if (result.canceled || !result.assets?.length) return;

      setAvatar(result.assets[0].uri);
    } catch (error) {
      Alert.alert('Photo error', error.message);
    }
  };

  // ----------------------------------
  // UPLOAD PROFILE PHOTO
  // ----------------------------------

  const uploadAvatar = async (uri) => {
    if (!uri || uri === profile?.avatar_url) {
      return uri;
    }

    const extension =
      uri.split('.').pop()?.split('?')[0] || 'jpg';

    const path =
      `${currentUserId}/${Date.now()}.${extension}`;

    const base64 =
      await FileSystem.readAsStringAsync(uri, {
        encoding: 'base64',
      });

    const binary = decode(base64);

    const { data, error } = await supabase.storage
      .from(AVATAR_BUCKET)
      .upload(path, binary, {
        contentType: 'image/jpeg',
        upsert: false,
      });

    if (error) throw error;

    const { data: publicData } = supabase.storage
      .from(AVATAR_BUCKET)
      .getPublicUrl(data.path);

    return publicData.publicUrl;
  };

  // ----------------------------------
  // SAVE PROFILE
  // ----------------------------------

  const saveProfile = async () => {
    if (!editForm.full_name.trim()) {
      Alert.alert('Missing name', 'Enter your display name.');
      return;
    }

    const cleanUsername = editForm.username
      .trim()
      .replace(/^@/, '');

    if (!/^[a-zA-Z0-9_]{3,20}$/.test(cleanUsername)) {
      Alert.alert(
        'Invalid username',
        'Use 3–20 letters, numbers or underscores.'
      );
      return;
    }

    setSaving(true);

    try {
      const avatarUrl = await uploadAvatar(avatar);

      const updatedProfile = {
        id: currentUserId,
        display_name: editForm.full_name.trim(),
        username: cleanUsername,
        bio: editForm.bio.trim(),
        avatar_url: avatarUrl,

      };

      const { data, error } = await supabase
        .from('profiles')
        .upsert(updatedProfile, {
          onConflict: 'id',
        })
        .select()
        .single();

      if (error) throw error;

      setProfile(data);
      setAvatar(data.avatar_url);
      onAvatarChange?.(data.avatar_url || null);
      setEditVisible(false);

      Alert.alert(
        'Profile updated',
        'Your WorldLink profile has been saved.'
      );
    } catch (error) {
      console.log('Profile save error:', error.message);

      Alert.alert(
        'Save failed',
        error.message || 'Could not save your profile.'
      );
    } finally {
      setSaving(false);
    }
  };

  // ----------------------------------
  // CREATE CONTENT
  // ----------------------------------

  const openCreate = (type) => {
    setMenuVisible(false);

    navigation?.navigate('Create', {
      initialType: type,
    });
  };

  // ----------------------------------
  // FILTER POSTS
  // ----------------------------------

  const filteredPosts = posts.filter((post) => {
    if (activeTab === 'Posts') {
      return post.content_type !== 'reel';
    }

    if (activeTab === 'Reels') {
      return (
        post.content_type === 'reel' ||
        post.media_type === 'video'
      );
    }

    if (activeTab === 'Reposts') {
      return post.is_repost === true;
    }

    if (activeTab === 'Tagged') {
      return post.is_tagged === true;
    }

    return true;
  });

  // ----------------------------------
  // EDIT PROFILE SCREEN
  // ----------------------------------



  // ----------------------------------
  // PROFILE MENU
  // ----------------------------------

  const ProfileMenu = () => (
    <Modal
      visible={menuVisible}
      transparent
      animationType="slide"
      onRequestClose={() => setMenuVisible(false)}
    >
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={() => setMenuVisible(false)}
      >
        <View style={styles.menuSheet}>
          <View style={styles.handle} />

          <Text style={styles.menuTitle}>
            WorldLink
          </Text>

          {[
            { title: 'Settings and privacy', icon: 'settings-outline', screen: 'Menu' },
            { title: 'Your activity', icon: 'time-outline', screen: 'Menu' },
            { title: 'Archive', icon: 'archive-outline', screen: 'Menu' },
            { title: 'Saved', icon: 'bookmark-outline', screen: 'Menu' },
            { title: 'QR code', icon: 'qr-code-outline', screen: 'Menu' },
            { title: 'Security', icon: 'shield-checkmark-outline', screen: 'Security' },
            { title: 'Messages', icon: 'chatbubble-outline', screen: 'Messages' },
          ].map((item) => (
            <TouchableOpacity
              key={item.title}
              style={styles.menuItem}
              onPress={() => {
                setMenuVisible(false);
                navigation?.navigate(item.screen);
              }}
            >
              <Ionicons
                name={item.icon}
                size={22}
                color={C.white}
              />

              <Text style={styles.menuItemText}>
                {item.title}
              </Text>

              <Ionicons
                name="chevron-forward"
                size={18}
                color={C.muted}
              />
            </TouchableOpacity>
          ))}

          <TouchableOpacity
            style={styles.cancelButton}
            onPress={() => setMenuVisible(false)}
          >
            <Text style={styles.cancelText}>Close</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </Modal>
  );

  // ----------------------------------
  // LOADING
  // ----------------------------------

  if (loading) {
    return (
      <View style={styles.loading}>
        <ActivityIndicator size="large" color={C.blue} />
        <Text style={styles.loadingText}>
          Loading your profile...
        </Text>
      </View>
    );
  }

  // ----------------------------------
  // MAIN PROFILE
  // ----------------------------------

  return (
    <View style={styles.container}>
      <ScrollView
        showsVerticalScrollIndicator={false}
      >
        {/* WORLDLINK PROFILE TOP BAR */}
        <View style={styles.topBar}>
          <Text style={styles.topUsername}>
            {profile?.username ? `@${profile.username}` : 'WorldLink'}
          </Text>
          <View style={styles.topBarActions}>
            <TouchableOpacity
              style={styles.topBarIconButton}
              onPress={() => openCreate('Post')}
              accessibilityRole="button"
              accessibilityLabel="Create a post"
            >
              <Ionicons name="add" size={27} color={C.white} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.topBarIconButton}
              onPress={() => setMenuVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Open profile menu"
            >
              <Ionicons name="menu" size={27} color={C.white} />
            </TouchableOpacity>
          </View>
        </View>

        {/* PROFILE INFORMATION */}
        <View style={styles.profileHeader}>
          <View style={styles.profileIdentityRow}>
            <View style={styles.avatarColumn}>
              <LinearGradient
                colors={['#08B9FF', '#713BFF', '#D000E8']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.liveClockFrame}
              >
                <View style={styles.liveClockInner} accessibilityRole="timer" accessibilityLabel={`Current local time ${liveTime}`}>
                  <NativeText style={styles.liveClockText}>{liveTime}</NativeText>
                </View>
              </LinearGradient>

              <LinearGradient
                colors={['#08B9FF', '#713BFF', '#D000E8']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 1 }}
                style={styles.avatarRing}
              >
                <View style={styles.avatarInner}>
                  {profile?.avatar_url ? (
                    <Image source={{ uri: profile.avatar_url }} style={styles.avatar} />
                  ) : (
                    <View style={styles.avatarPlaceholder}>
                      <Ionicons name="person" size={42} color={C.muted} />
                    </View>
                  )}
                </View>
              </LinearGradient>

              <TouchableOpacity
                style={styles.addNote}
                accessibilityRole="button"
                accessibilityLabel="Add a story"
                onPress={() => navigation?.navigate?.('Create', { initialType: 'Story' })}
              >
                <Ionicons name="add" size={17} color={C.white} />
              </TouchableOpacity>
            </View>

            <View style={styles.profileDetails}>
              <View style={styles.profileNameRow}>
                <Text style={styles.displayName}>{profile?.full_name || 'Your name'}</Text>
                {verifiedBadge ? (
                  <Ionicons name="checkmark-circle" size={19} color="#2990FF" accessibilityLabel="WorldLink verified" />
                ) : null}
              </View>
              <Text style={styles.memberTagline}>WorldLink Member <Text style={styles.memberV}>V</Text></Text>
              {!!profile?.bio?.trim() && <Text style={styles.profileBio} numberOfLines={4}>{profile.bio}</Text>}
              {!!profile?.pronouns && <Text style={styles.pronouns}>{profile.pronouns}</Text>}
              {!!profile?.website && <Text style={styles.website}>{profile.website}</Text>}
            </View>
          </View>

          <View style={styles.stats}>
            <View style={styles.stat}>
              <Text style={styles.statNumber}>{posts.length}</Text>
              <Text style={styles.statLabel}>Posts</Text>
            </View>
            <TouchableOpacity
              style={styles.stat}
              onPress={() => navigation?.navigate('FollowersFollowing', { userId: currentUserId, initialTab: 'Followers' })}
            >
              <Text style={styles.statNumber}>{followers}</Text>
              <Text style={styles.statLabel}>Followers</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.stat}
              onPress={() => navigation?.navigate('FollowersFollowing', { userId: currentUserId, initialTab: 'Following' })}
            >
              <Text style={styles.statNumber}>{following}</Text>
              <Text style={styles.statLabel}>Following</Text>
            </TouchableOpacity>
          </View>

          {/* PROFILE ACTIONS */}
          <View style={styles.actionRow}>
            <TouchableOpacity style={styles.editButton} onPress={() => setEditVisible(true)}>
              <Ionicons name="create-outline" size={19} color={C.white} />
              <Text style={styles.actionText}>Edit Profile</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.personButton}
              onPress={() => setAccountMenuVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Find or switch accounts"
            >
              <Ionicons name="person-add-outline" size={21} color={C.white} />
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.personButton}
              onPress={() => setShareProfileVisible(true)}
              accessibilityRole="button"
              accessibilityLabel="Share profile"
            >
              <Ionicons name="share-social-outline" size={20} color={C.white} />
            </TouchableOpacity>
          </View>
        </View>

        {/* STORY HIGHLIGHTS */}
        <View style={styles.highlightIntro}>
          <Text style={styles.highlightTitle}>Story highlights</Text>
          <Text style={styles.highlightSubtitle}>Keep your favourite stories on your profile</Text>
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.highlightList}>
          <TouchableOpacity style={styles.highlightItem} onPress={() => openCreate('Highlight')}>
            <View style={styles.addHighlightCircle}><Ionicons name="add" size={30} color={C.white} /></View>
            <Text style={styles.highlightItemLabel}>New</Text>
          </TouchableOpacity>
          {storyHighlights.map(item => (
            <TouchableOpacity key={item.id} style={styles.highlightItem} onPress={() => Alert.alert(item.title, `${item.story_ids?.length || 0} stories saved in this highlight.`)}>
              {item.cover_url ? <Image source={{ uri: item.cover_url }} style={styles.highlightCircle} /> : <View style={styles.highlightCircle}><Ionicons name="images-outline" size={25} color={C.white} /></View>}
              <Text style={styles.highlightItemLabel} numberOfLines={1}>{item.title}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>

        {/* PROFILE TABS */}

        <View style={styles.tabs}>
          {TABS.map((tab) => (
            <TouchableOpacity
              key={tab.name}
              style={[
                styles.tab,
                activeTab === tab.name && styles.activeTab,
              ]}
              onPress={() => setActiveTab(tab.name)}
            >
              <Ionicons
                name={tab.icon}
                size={23}
                color={
                  activeTab === tab.name
                    ? C.white
                    : C.muted
                }
              />
            </TouchableOpacity>
          ))}
        </View>

        {/* POSTS GRID */}

        {filteredPosts.length > 0 ? (
          <FlatList
            data={filteredPosts}
            scrollEnabled={false}
            numColumns={3}
            keyExtractor={(item, index) =>
              String(item.id || index)
            }
            renderItem={({ item }) => (
              <TouchableOpacity
                style={styles.gridItem}
                onPress={() =>
                  Alert.alert(
                    'WorldLink post',
                    item.caption || 'Your published content.'
                  )
                }
              >
                {item.media_url ? (
                  <Image
                    source={{ uri: item.media_url }}
                    style={styles.gridImage}
                  />
                ) : (
                  <View style={styles.gridPlaceholder}>
                    <Ionicons
                      name="image-outline"
                      size={30}
                      color={C.muted}
                    />
                  </View>
                )}

                {item.media_type === 'video' && (
                  <View style={styles.videoBadge}>
                    <Ionicons
                      name="play"
                      size={17}
                      color={C.white}
                    />
                  </View>
                )}
              </TouchableOpacity>
            )}
          />
        ) : (
          <View style={styles.emptyState}>
            <Ionicons
              name={
                activeTab === 'Reels'
                  ? 'play-circle-outline'
                  : activeTab === 'Reposts'
                  ? 'repeat-outline'
                  : 'camera-outline'
              }
              size={48}
              color={C.muted}
            />

            <Text style={styles.emptyTitle}>
              {activeTab === 'Posts'
                ? 'Share your first post'
                : `No ${activeTab.toLowerCase()} yet`}
            </Text>

            <Text style={styles.emptyDescription}>
              Your WorldLink content will appear here.
            </Text>

            {activeTab === 'Posts' && (
              <TouchableOpacity
                style={styles.firstPostButton}
                onPress={() => openCreate('Post')}
              >
                <Text style={styles.firstPostText}>
                  Create post
                </Text>
              </TouchableOpacity>
            )}
          </View>
        )}

        {!!profile?.bio?.trim() && (
          <View style={{ paddingHorizontal: 14, paddingVertical: 14, borderTopWidth: 1, borderColor: C.border }}>
            <Text style={styles.bio}>{profile.bio}</Text>
          </View>
        )}
      </ScrollView>

      <EditProfileModal
        editVisible={editVisible}
        setEditVisible={setEditVisible}
        saving={saving}
        saveProfile={saveProfile}
        editForm={editForm}
        avatar={avatar}
        selectAvatar={selectAvatar}
        updateField={updateField}
      />
      <ProfileMenu />

      {/* WORLDLINK ACCOUNT SWITCHER */}
      <Modal
        visible={accountMenuVisible}
        transparent
        animationType="slide"
        statusBarTranslucent
        onRequestClose={() => setAccountMenuVisible(false)}
      >
        <View style={styles.accountOverlay}>
          <TouchableOpacity
            style={styles.accountBackdrop}
            activeOpacity={1}
            onPress={() => setAccountMenuVisible(false)}
            accessibilityRole="button"
            accessibilityLabel="Close account switcher"
          />
          <View style={styles.accountSheet}>
            <View style={styles.accountHandle} />
            <View style={styles.accountList}>
              <TouchableOpacity
                style={styles.accountRow}
                activeOpacity={0.8}
                onPress={() => setAccountMenuVisible(false)}
                accessibilityRole="button"
                accessibilityLabel="Current WorldLink account"
              >
                {profile?.avatar_url ? (
                  <Image source={{ uri: profile.avatar_url }} style={styles.accountAvatar} />
                ) : (
                  <View style={styles.accountAvatarPlaceholder}>
                    <Ionicons name="person" size={25} color={C.muted} />
                  </View>
                )}
                <View style={styles.accountRowText}>
                  <Text style={styles.accountName}>
                    {profile?.display_name || profile?.username || 'Your WorldLink account'}
                  </Text>
                  {!!profile?.username && (
                    <Text style={styles.accountHandleText}>@{profile.username}</Text>
                  )}
                </View>
                <View style={styles.accountSelected}>
                  <Ionicons name="checkmark" size={19} color="#06111F" />
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.accountRow}
                activeOpacity={0.8}
                onPress={() => {
                  setAccountMenuVisible(false);
                  onSwitchAccount?.();
                }}
                accessibilityRole="button"
                accessibilityLabel="Add or switch WorldLink account"
              >
                <View style={styles.accountAddIcon}>
                  <Ionicons name="add" size={31} color={C.white} />
                </View>
                <View style={styles.accountRowText}>
                  <Text style={styles.accountName}>Add or switch WorldLink account</Text>
                  <Text style={styles.accountHandleText}>Use another account</Text>
                </View>
              </TouchableOpacity>
            </View>

            <Text style={styles.accountSectionLabel}>WORLDLINK SETTINGS</Text>
            <TouchableOpacity
              style={styles.accountSettingsButton}
              activeOpacity={0.8}
              onPress={() => {
                setAccountMenuVisible(false);
                navigation?.navigate('Menu');
              }}
              accessibilityRole="button"
              accessibilityLabel="Open WorldLink account settings"
            >
              <Ionicons name="settings-outline" size={21} color={C.white} />
              <Text style={styles.accountSettingsText}>Account settings</Text>
              <Ionicons name="chevron-forward" size={18} color={C.muted} />
            </TouchableOpacity>
          </View>
        </View>
      </Modal>

      {/* FULL-SCREEN WORLDLINK PROFILE QR SHARE */}
      <Modal
        visible={shareProfileVisible}
        animationType="fade"
        statusBarTranslucent
        navigationBarTranslucent
        onRequestClose={() => setShareProfileVisible(false)}
      >
        {(() => {
          const palettes = [
            { gradient: ['#078EF0', '#2565F5', '#6739F5'], qr: '2563EB' },
            { gradient: ['#FF7A45', '#F04478', '#853DDB'], qr: '7C3AED' },
            { gradient: ['#08A88A', '#087BCB', '#493CEB'], qr: '087BCB' },
            { gradient: ['#151B36', '#303A83', '#693CF2'], qr: '4338CA' },
          ];
          const palette = palettes[shareColorIndex % palettes.length];
          const handle = profile?.username || 'worldlink-member';
          const profileLink = `worldlink://profile/${encodeURIComponent(handle)}`;
          const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=640x640&format=png&margin=10&color=${palette.qr}&bgcolor=ffffff&data=${encodeURIComponent(profileLink)}`;
          const shareProfile = async () => {
            try {
              await Share.share({ title: 'My WorldLink profile', message: `Find me on WorldLink: @${handle}\n${profileLink}` });
            } catch (error) {
              Alert.alert('Sharing unavailable', 'Please try sharing your profile again.');
            }
          };
          const copyProfileLink = async () => {
            try {
              await Clipboard.setStringAsync(profileLink);
              Alert.alert('Link copied', 'Your WorldLink profile link is ready to paste.');
            } catch (error) {
              Alert.alert('Copy unavailable', 'Please try again.');
            }
          };
          const downloadQr = async () => {
            if (shareBusy) return;
            setShareBusy(true);
            try {
              const permission = await MediaLibrary.requestPermissionsAsync();
              if (!permission.granted) {
                Alert.alert('Permission required', 'Allow photo access to save your profile QR code.');
                return;
              }
              const fileUri = `${FileSystem.cacheDirectory}worldlink-profile-${handle}.png`;
              const result = await FileSystem.downloadAsync(qrUrl, fileUri);
              await MediaLibrary.saveToLibraryAsync(result.uri);
              Alert.alert('QR code saved', 'Your WorldLink profile QR code is in your photo gallery.');
            } catch (error) {
              Alert.alert('Download failed', error?.message || 'Could not save your QR code.');
            } finally {
              setShareBusy(false);
            }
          };
          return (
            <LinearGradient colors={palette.gradient} style={styles.shareScreen}>
              <View style={styles.shareTopBar}>
                <TouchableOpacity onPress={() => setShareProfileVisible(false)} style={styles.shareTopIcon} accessibilityRole="button" accessibilityLabel="Close profile sharing">
                  <Ionicons name="close" size={35} color="#FFFFFF" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.shareColorButton}
                  onPress={() => setShareColorIndex(value => (value + 1) % palettes.length)}
                  accessibilityRole="button"
                  accessibilityLabel="Change profile QR colours"
                >
                  <NativeText style={styles.shareColorText}>COLOUR</NativeText>
                </TouchableOpacity>
                <View style={styles.shareTopIcon} accessibilityLabel="WorldLink QR code">
                  <Ionicons name="scan-outline" size={31} color="#FFFFFF" />
                </View>
              </View>

              <View style={styles.shareCardsWrap}>
                <View style={styles.shareQrCard}>
                  <View style={styles.shareQrImageWrap}>
                    <Image source={{ uri: qrUrl }} style={styles.shareQrImage} resizeMode="contain" />
                    <View style={styles.shareQrCenterMark}>
                      <Image
                        source={require('./assets/icon.png')}
                        style={styles.shareQrBrandLogo}
                        resizeMode="contain"
                        accessibilityLabel="WorldLink logo"
                      />
                    </View>
                  </View>
                  <NativeText numberOfLines={1} style={[styles.shareUsername, { color: palette.gradient[1] }]}>@{handle}</NativeText>
                </View>

                <View style={styles.shareActionsCard}>
                  <TouchableOpacity style={styles.shareAction} onPress={shareProfile} accessibilityRole="button">
                    <View style={styles.shareActionCircle}><Ionicons name="share-social-outline" size={31} color="#111111" /></View>
                    <NativeText style={styles.shareActionLabel}>Share profile</NativeText>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.shareAction} onPress={copyProfileLink} accessibilityRole="button">
                    <View style={styles.shareActionCircle}><Ionicons name="link-outline" size={32} color="#111111" /></View>
                    <NativeText style={styles.shareActionLabel}>Copy link</NativeText>
                  </TouchableOpacity>
                  <TouchableOpacity style={styles.shareAction} onPress={downloadQr} disabled={shareBusy} accessibilityRole="button">
                    <View style={styles.shareActionCircle}>
                      {shareBusy ? <ActivityIndicator color="#111111" /> : <Ionicons name="download-outline" size={32} color="#111111" />}
                    </View>
                    <NativeText style={styles.shareActionLabel}>{shareBusy ? 'Saving...' : 'Download'}</NativeText>
                  </TouchableOpacity>
                </View>
              </View>
            </LinearGradient>
          );
        })()}
      </Modal>
    </View>
  );
}

// ----------------------------------
// STYLES
// ----------------------------------

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#05050A',
  },

  loading: {
    flex: 1,
    backgroundColor: C.background,
    alignItems: 'center',
    justifyContent: 'center',
  },

  loadingText: {
    color: C.white,
    marginTop: 12,
  },

  topBar: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    backgroundColor: '#05050A',
  },
  topBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
  },
  topBarIconButton: {
    width: 40,
    height: 40,
    borderRadius: 13,
    borderWidth: 1.5,
    borderColor: C.purple,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#101020',
  },
  topUsername: {
    color: C.white,
    fontSize: 17,
    fontWeight: '900',
  },
  profileHeader: {
    paddingHorizontal: 15,
    paddingTop: 12,
    paddingBottom: 15,
    backgroundColor: '#05050A',
  },
  profileIdentityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 15,
  },
  avatarColumn: {
    width: 116,
    alignItems: 'center',
    flexShrink: 0,
    gap: 9,
    position: 'relative',
  },
  liveClockFrame: {
    width: 116,
    height: 34,
    borderRadius: 18,
    padding: 1.5,
    shadowColor: '#713BFF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.65,
    shadowRadius: 10,
    elevation: 8,
  },
  liveClockInner: {
    flex: 1,
    borderRadius: 16.5,
    backgroundColor: '#05050A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  liveClockText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '900',
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.5,
  },
  avatarRing: {
    width: 112,
    height: 112,
    borderRadius: 56,
    padding: 3,
    shadowColor: '#8B4DFF',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.65,
    shadowRadius: 13,
    elevation: 10,
  },
  avatarInner: {
    flex: 1,
    borderRadius: 53,
    padding: 2,
    backgroundColor: '#05050A',
    overflow: 'hidden',
  },
  avatar: {
    width: '100%',
    height: '100%',
    borderRadius: 50,
  },
  avatarPlaceholder: {
    flex: 1,
    borderRadius: 50,
    backgroundColor: C.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileDetails: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  memberTagline: {
    color: '#D7D7E4',
    fontSize: 13,
    marginTop: 5,
    fontWeight: '600',
  },
  memberV: {
    color: '#A85BFF',
    fontWeight: '900',
    fontSize: 17,
  },
  profileBio: {
    color: '#F1F1F6',
    fontSize: 12,
    lineHeight: 17,
    marginTop: 9,
  },

  addNote: {
    position: 'absolute',
    bottom: 2,
    right: 0,
    width: 27,
    height: 27,
    borderRadius: 15,
    backgroundColor: C.blue,
    borderWidth: 2,
    borderColor: C.background,
    alignItems: 'center',
    justifyContent: 'center',
  },

  stats: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    marginTop: 22,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: 'rgba(139, 77, 255, 0.22)',
  },

  stat: {
    alignItems: 'center',
  },

  statNumber: {
    color: C.white,
    fontSize: 23,
    fontWeight: '900',
  },

  statLabel: {
    color: C.muted,
    fontSize: 12,
    marginTop: 4,
  },

  profileNameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginTop: 2,
  },

  displayName: {
    color: C.white,
    fontSize: 15,
    fontWeight: '900',
  },

  pronouns: {
    color: C.muted,
    fontSize: 12,
    marginTop: 3,
  },

  bio: {
    color: C.white,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 7,
  },

  website: {
    color: '#65A5FF',
    fontSize: 13,
    fontWeight: '800',
    marginTop: 6,
  },

  actionRow: {
    flexDirection: 'row',
    gap: 9,
    marginTop: 16,
    alignItems: 'center',
  },

  editButton: {
    flex: 1,
    minHeight: 48,
    backgroundColor: '#080D20',
    borderWidth: 1.5,
    borderColor: C.purple,
    paddingHorizontal: 12,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 9,
  },

  actionText: {
    color: C.white,
    fontWeight: '900',
    fontSize: 14,
  },

  personButton: {
    width: 48,
    height: 48,
    backgroundColor: '#080D20',
    borderWidth: 1.5,
    borderColor: C.purple,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },

  notesCard: {
    marginHorizontal: 14,
    marginBottom: 14,
    padding: 13,
    borderRadius: 14,
    backgroundColor: C.card,
    borderWidth: 1,
    borderColor: C.border,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  noteIcon: {
    width: 40,
    height: 40,
    borderRadius: 22,
    backgroundColor: C.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },

  highlightList: { paddingHorizontal: 12, paddingVertical: 8, gap: 16 },
  highlightItem: { width: 68, alignItems: 'center', gap: 6 },
  addHighlightCircle: { width: 62, height: 62, borderRadius: 31, backgroundColor: '#080D20', borderWidth: 2, borderColor: C.purple, alignItems: 'center', justifyContent: 'center' },
  highlightCircle: { width: 62, height: 62, borderRadius: 31, backgroundColor: C.surface, borderWidth: 2, borderColor: C.purple },
  highlightItemLabel: { color: C.white, fontSize: 11, maxWidth: 68 },
  highlightIntro: { marginTop: 18, marginBottom: 8, paddingHorizontal: 12 },
  highlightTitle: { color: C.white, fontSize: 15, fontWeight: '800' },
  highlightSubtitle: { color: C.muted, fontSize: 11, marginTop: 3 },
  notesTitle: {
    color: C.white,
    fontWeight: '900',
    fontSize: 13,
  },

  notesDescription: {
    color: C.muted,
    fontSize: 11,
    marginTop: 4,
  },

  tabs: {
    height: 54,
    flexDirection: 'row',
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    backgroundColor: '#05050A',
  },

  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  activeTab: {
    borderBottomWidth: 3,
    borderBottomColor: '#A24DFF',
  },

  gridItem: {
    width: '33.333%',
    aspectRatio: 1,
    padding: 1,
  },

  gridImage: {
    width: '100%',
    height: '100%',
    backgroundColor: C.surface,
  },

  gridPlaceholder: {
    flex: 1,
    backgroundColor: C.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },

  videoBadge: {
    position: 'absolute',
    right: 7,
    top: 7,
  },

  emptyState: {
    alignItems: 'center',
    padding: 35,
  },

  emptyTitle: {
    color: C.white,
    fontSize: 17,
    fontWeight: '900',
    marginTop: 12,
  },

  emptyDescription: {
    color: C.muted,
    fontSize: 12,
    marginTop: 7,
    textAlign: 'center',
  },

  firstPostButton: {
    backgroundColor: C.blue,
    borderRadius: 10,
    paddingHorizontal: 20,
    paddingVertical: 11,
    marginTop: 17,
  },

  firstPostText: {
    color: C.white,
    fontWeight: '900',
  },

  editScreen: {
    flex: 1,
    backgroundColor: C.background,
  },

  editHeader: {
    height: 60,
    paddingHorizontal: 16,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },

  editTitle: {
    color: C.white,
    fontSize: 18,
    fontWeight: '900',
  },

  saveText: {
    color: C.blue,
    fontSize: 15,
    fontWeight: '900',
  },

  editContent: {
    padding: 18,
    paddingBottom: 40,
  },

  photoEditor: {
    alignItems: 'center',
    marginBottom: 25,
  },

  editAvatar: {
    width: 95,
    height: 95,
    borderRadius: 50,
  },

  editAvatarPlaceholder: {
    width: 95,
    height: 95,
    borderRadius: 50,
    backgroundColor: C.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },

  changePhoto: {
    color: C.blue,
    fontWeight: '900',
    marginTop: 10,
  },

  inputLabel: {
    color: C.white,
    fontSize: 13,
    fontWeight: '800',
    marginBottom: 8,
    marginTop: 15,
  },

  editInput: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 11,
    padding: 14,
    color: C.white,
    fontSize: 14,
  },

  bioInput: {
    height: 100,
    textAlignVertical: 'top',
  },

  saveButton: {
    backgroundColor: C.blue,
    padding: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 25,
  },

  saveButtonText: {
    color: C.white,
    fontWeight: '900',
    fontSize: 14,
  },

  overlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },

  menuSheet: {
    backgroundColor: C.card,
    borderTopLeftRadius: 25,
    borderTopRightRadius: 25,
    padding: 20,
    paddingBottom: 35,
  },

  handle: {
    width: 45,
    height: 5,
    borderRadius: 5,
    backgroundColor: C.muted,
    alignSelf: 'center',
    marginBottom: 18,
  },

  menuTitle: {
    color: C.white,
    fontSize: 21,
    fontWeight: '900',
    marginBottom: 12,
  },

  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 13,
    paddingVertical: 16,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },

  menuItemText: {
    flex: 1,
    color: C.white,
    fontSize: 14,
    fontWeight: '700',
  },

  cancelButton: {
    backgroundColor: C.surface,
    padding: 14,
    borderRadius: 11,
    alignItems: 'center',
    marginTop: 18,
  },

  cancelText: {
    color: C.white,
    fontWeight: '900',
  },

  accountOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    backgroundColor: 'rgba(0,0,0,0.58)',
  },

  accountBackdrop: {
    ...StyleSheet.absoluteFillObject,
  },

  accountSheet: {
    backgroundColor: '#242526',
    borderTopLeftRadius: 27,
    borderTopRightRadius: 27,
    paddingTop: 12,
    paddingHorizontal: 18,
    paddingBottom: 28,
    borderWidth: 1,
    borderColor: '#3A3B3C',
  },

  accountHandle: {
    width: 42,
    height: 5,
    borderRadius: 4,
    backgroundColor: '#68696B',
    alignSelf: 'center',
    marginBottom: 22,
  },

  accountList: {
    borderWidth: 1,
    borderColor: '#454648',
    borderRadius: 22,
    overflow: 'hidden',
  },

  accountRow: {
    minHeight: 78,
    paddingHorizontal: 15,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: '#414244',
    gap: 13,
  },

  accountAvatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: C.surface,
  },

  accountAvatarPlaceholder: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#111214',
    alignItems: 'center',
    justifyContent: 'center',
  },

  accountRowText: {
    flex: 1,
    justifyContent: 'center',
  },

  accountName: {
    color: '#F5F5F5',
    fontSize: 15,
    fontWeight: '800',
  },

  accountHandleText: {
    color: '#AEB0B3',
    fontSize: 13,
    marginTop: 4,
  },

  accountSelected: {
    width: 29,
    height: 29,
    borderRadius: 15,
    backgroundColor: '#168BF2',
    alignItems: 'center',
    justifyContent: 'center',
  },

  accountAddIcon: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#111214',
    alignItems: 'center',
    justifyContent: 'center',
  },

  accountSectionLabel: {
    color: '#AEB0B3',
    fontSize: 12,
    fontWeight: '800',
    marginTop: 22,
    marginBottom: 12,
  },

  accountSettingsButton: {
    minHeight: 58,
    borderWidth: 1,
    borderColor: '#454648',
    borderRadius: 18,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },

  accountSettingsText: {
    flex: 1,
    color: C.white,
    fontSize: 14,
    fontWeight: '800',
  },
  shareScreen: {
    flex: 1,
    paddingTop: 20,
    paddingHorizontal: 0,
    paddingBottom: 26,
    justifyContent: 'space-between',
  },
  shareTopBar: {
    height: 58,
    paddingHorizontal: 22,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  shareTopIcon: {
    width: 48,
    height: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareColorButton: {
    minWidth: 124,
    height: 43,
    borderRadius: 24,
    borderWidth: 1.7,
    borderColor: 'rgba(255,255,255,0.95)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareColorText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 1.1,
  },
  shareCardsWrap: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 34,
    gap: 22,
    marginTop: -12,
  },
  shareQrCard: {
    width: '100%',
    maxWidth: 500,
    backgroundColor: '#FFFFFF',
    borderRadius: 27,
    paddingHorizontal: 20,
    paddingTop: 22,
    paddingBottom: 24,
    alignItems: 'center',
    shadowColor: '#07122D',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.18,
    shadowRadius: 18,
    elevation: 8,
  },
  shareQrImageWrap: {
    width: '100%',
    aspectRatio: 1,
    maxWidth: 340,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  shareQrImage: {
    width: '100%',
    height: '100%',
  },
  shareQrCenterMark: {
    position: 'absolute',
    width: 72,
    height: 72,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareQrBrandLogo: {
    width: 58,
    height: 58,
  },
  shareUsername: {
    marginTop: 17,
    fontSize: 27,
    fontWeight: '500',
    letterSpacing: 0.2,
  },
  shareActionsCard: {
    width: '100%',
    maxWidth: 500,
    minHeight: 142,
    borderRadius: 25,
    backgroundColor: '#FFFFFF',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 8,
    paddingVertical: 18,
  },
  shareAction: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  shareActionCircle: {
    width: 72,
    height: 72,
    borderRadius: 38,
    borderWidth: 1.5,
    borderColor: '#E6E6E6',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shareActionLabel: {
    color: '#111111',
    fontSize: 13,
    fontWeight: '500',
    textAlign: 'center',
  },
});
