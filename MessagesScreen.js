
import React, { useEffect, useState, useRef, useCallback } from 'react';
import {
  View,
  Text as NativeText,
  Image,
  TextInput as NativeTextInput,
  TouchableOpacity,
  FlatList,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  PermissionsAndroid,
  Alert,
  RefreshControl,
  Modal,
  PanResponder,
} from 'react-native';
import { LocalizedText as Text, LocalizedTextInput as TextInput } from './translations';

import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as ImagePicker from 'expo-image-picker';
import * as Notifications from 'expo-notifications';
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';
import { AudioModule, RecordingPresets, setAudioModeAsync, useAudioPlayer, useAudioRecorder } from 'expo-audio';
import { supabase } from './supabase';
import CallOverlay from './CallOverlay';

Notifications.setNotificationHandler({
  handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
});

export default function MessagesScreen({ currentUserId, navigation }) {
  const audioRecorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);
  const audioPlayer = useAudioPlayer(null);
  const [recording, setRecording] = useState(false);
  const [uploadingMedia, setUploadingMedia] = useState(false);
  const [bubbleTheme, setBubbleTheme] = useState('#6154f5');
  const [conversations, setConversations] = useState([]);
  const [messages, setMessages] = useState([]);
  const [selectedConversation, setSelectedConversation] = useState(null);
  const [groupStartVisible, setGroupStartVisible] = useState(false);
  const [newMessageVisible, setNewMessageVisible] = useState(false);
  const [newMessageSearch, setNewMessageSearch] = useState('');
  const [newMessageResults, setNewMessageResults] = useState([]);
  const [suggestedProfiles, setSuggestedProfiles] = useState([]);
  const [dismissedSuggestedIds, setDismissedSuggestedIds] = useState([]);
  const [newMessageSearching, setNewMessageSearching] = useState(false);
  const [followingProfiles, setFollowingProfiles] = useState([]);
  const [groupSearch, setGroupSearch] = useState('');
  const [selectedGroupMembers, setSelectedGroupMembers] = useState([]);
  const [groupLoading, setGroupLoading] = useState(false);
  const [attachmentVisible, setAttachmentVisible] = useState(false);
  const [stickerVisible, setStickerVisible] = useState(false);
  const [callSession, setCallSession] = useState(null);
  const [incomingCall, setIncomingCall] = useState(null);
  const [callChannelReady, setCallChannelReady] = useState(false);
  const callChannelRef = useRef(null);
  const callSessionRef = useRef(null);
  callSessionRef.current = callSession;

  const [search, setSearch] = useState('');
  const [users, setUsers] = useState([]);
  const [headerNotes, setHeaderNotes] = useState([]);
  const [headerStories, setHeaderStories] = useState([]);
  const [headerProfile, setHeaderProfile] = useState(null);
  const [onlineUserIds, setOnlineUserIds] = useState([]);
  const [messageText, setMessageText] = useState('');
  const [remoteTyping, setRemoteTyping] = useState(false);
  const typingChannelRef = useRef(null);
  const typingStopTimerRef = useRef(null);
  const [activeMessage, setActiveMessage] = useState(null);
  const [conversationMenu, setConversationMenu] = useState(null);
  const [replyTarget, setReplyTarget] = useState(null);
  const sheetDragY = useRef(0);
  const sheetPanResponder = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => gesture.dy > 7,
    onPanResponderMove: (_, gesture) => { sheetDragY.current = Math.max(0, gesture.dy); },
    onPanResponderRelease: (_, gesture) => {
      if (gesture.dy > 85 || gesture.vy > 0.8) {
        setActiveMessage(null); setConversationMenu(null);
      }
      sheetDragY.current = 0;
    },
  })).current;

  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [viewingProfile, setViewingProfile] = useState(false);
  const [publicProfile, setPublicProfile] = useState(null);
  const [publicPosts, setPublicPosts] = useState([]);
  const [profileLoading, setProfileLoading] = useState(false);

  const listRef = useRef(null);
  const searchTimer = useRef(null);

  // Register this device for high-priority incoming-call notifications.
  useEffect(() => {
    if (!currentUserId) return;
    let active = true;
    const openIncomingCall = notification => {
      const data = notification?.request?.content?.data;
      if (data?.type !== 'call-invite' || data.toUserId !== currentUserId) return;
      const invitation = {
        callId: data.callId,
        conversationId: data.conversationId,
        fromUserId: data.fromUserId,
        toUserId: data.toUserId,
        fromName: data.fromName || 'WorldLink member',
        callType: data.callType === 'video' ? 'video' : 'audio',
      };
      setSelectedConversation({
        id: invitation.conversationId,
        otherUserId: invitation.fromUserId,
        username: invitation.fromName,
        displayName: invitation.fromName,
      });
      setIncomingCall(invitation);
    };
    const received = Notifications.addNotificationReceivedListener(openIncomingCall);
    const response = Notifications.addNotificationResponseReceivedListener(event => openIncomingCall(event.notification));
    (async () => {
      try {
        if (Platform.OS === 'android') {
          await Notifications.setNotificationChannelAsync('incoming-calls', {
            name: 'Incoming calls',
            importance: Notifications.AndroidImportance.MAX,
            sound: 'default',
            vibrationPattern: [0, 500, 250, 500],
            lockscreenVisibility: Notifications.AndroidNotificationVisibility.PUBLIC,
          });
        }
        let permission = await Notifications.getPermissionsAsync();
        if (!permission.granted) permission = await Notifications.requestPermissionsAsync();
        if (!permission.granted || !active) return;
        const tokenResult = await Notifications.getExpoPushTokenAsync({ projectId: '55b67bb5-eddc-43e3-98b6-e76a30f11bec' });
        if (!active || !tokenResult?.data) return;
        const { error } = await supabase.from('worldlink_push_tokens').upsert({
          user_id: currentUserId,
          expo_push_token: tokenResult.data,
          platform: Platform.OS,
          updated_at: new Date().toISOString(),
        }, { onConflict: 'expo_push_token' });
        if (error) console.warn('Call notification registration failed:', error.message);
        const last = await Notifications.getLastNotificationResponseAsync();
        if (last?.notification) openIncomingCall(last.notification);
      } catch (error) {
        console.warn('Incoming call notification setup failed:', error?.message || error);
      }
    })();
    return () => {
      active = false;
      received.remove();
      response.remove();
    };
  }, [currentUserId]);


  // Load actual conversations from Supabase
  const loadConversations = useCallback(async () => {
    if (!currentUserId) return;

    try {
      const { data: memberships, error: membershipError } =
        await supabase
          .from('conversation_participants')
          .select('conversation_id')
          .eq('user_id', currentUserId);

      if (membershipError) throw membershipError;

      const ids = [
        ...new Set((memberships || []).map(item => item.conversation_id))
      ];

      if (!ids.length) {
        setConversations([]);
        return;
      }

      const { data: participants, error: participantError } =
        await supabase
          .from('conversation_participants')
          .select('conversation_id, user_id')
          .in('conversation_id', ids);

      if (participantError) throw participantError;

      const otherUserIds = [
        ...new Set(
          (participants || [])
            .filter(p => p.user_id !== currentUserId)
            .map(p => p.user_id)
        )
      ];

      let profiles = [];

      if (otherUserIds.length) {
        const { data, error } = await supabase
          .from('profiles')
          .select('id, display_name, username, avatar_url, created_at')
          .in('id', otherUserIds);

        if (error) throw error;
        profiles = data || [];
      }

      const { data: recentMessages, error: messageError } =
        await supabase
          .from('messages')
          .select('id, conversation_id, sender_id, content, created_at')
          .in('conversation_id', ids)
          .order('created_at', { ascending: false });

      if (messageError) throw messageError;

      const result = ids.map(id => {
        const memberIds = participants.filter(p => p.conversation_id === id && p.user_id !== currentUserId).map(p => p.user_id);
        const memberProfiles = profiles.filter(p => memberIds.includes(p.id));
        const participant = participants.find(p => p.conversation_id === id && p.user_id !== currentUserId);
        const profile = memberProfiles[0];
        const latestMessage = recentMessages?.find(message => message.conversation_id === id);
        const isGroup = memberIds.length > 1;
        const groupTitle = memberProfiles.map(person => person.display_name || person.username || 'Member').slice(0, 3).join(', ') + (memberProfiles.length > 3 ? ` +${memberProfiles.length - 3}` : '');
        return {
          id,
          otherUserId: isGroup ? null : participant?.user_id,
          memberIds,
          groupMembers: memberProfiles,
          isGroup,
          username: isGroup ? groupTitle : profile?.username || 'Unknown user',
          displayName: isGroup ? groupTitle : profile?.display_name || profile?.username || 'WorldLink member',
          avatarUrl: profile?.avatar_url || null,
          joinedAt: profile?.created_at || null,
          lastMessage: latestMessage?.content || 'Start a conversation',
          lastMessageTime: latestMessage?.created_at || null,
        };
      });

      result.sort((a, b) =>
        new Date(b.lastMessageTime || 0) -
        new Date(a.lastMessageTime || 0)
      );

      setConversations(result);
    } catch (error) {
      console.error('Conversation loading error:', error.message);
      Alert.alert('Messaging error', error.message);
    }
  }, [currentUserId]);


  // Keep online indicators fresh for people in search and conversations.
  const refreshOnlineUsers = useCallback(async () => {
    const ids = [...new Set([
      ...conversations.map(item => item.otherUserId).filter(Boolean),
      ...users.map(item => item.id).filter(Boolean),
      selectedConversation?.otherUserId,
    ].filter(id => id && id !== currentUserId))];
    if (!ids.length) {
      setOnlineUserIds([]);
      return;
    }
    const cutoff = new Date(Date.now() - 2 * 60 * 1000).toISOString();
    const { data, error } = await supabase.from('worldlink_presence')
      .select('user_id,is_online,last_seen')
      .in('user_id', ids).eq('is_online', true).gte('last_seen', cutoff);
    if (error) {
      console.warn('Online users could not be loaded:', error.message);
      return;
    }
    setOnlineUserIds((data || []).map(row => row.user_id));
  }, [currentUserId, conversations, users, selectedConversation?.otherUserId]);

  useEffect(() => {
    refreshOnlineUsers();
    const channel = supabase.channel('worldlink-online-status-' + currentUserId)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'worldlink_presence',
      }, refreshOnlineUsers).subscribe();
    const staleCheck = setInterval(refreshOnlineUsers, 60000);
    return () => {
      clearInterval(staleCheck);
      supabase.removeChannel(channel);
    };
  }, [currentUserId, refreshOnlineUsers]);

  const isUserOnline = userId => !!userId && onlineUserIds.includes(userId);

  // Load Notes and Stories for the Instagram-style Messages header.
  const loadSocialHeader = useCallback(async () => {
    if (!currentUserId) return;
    try {
      const now = new Date().toISOString();
      const [notesResult, storiesResult, ownProfileResult] = await Promise.all([
        supabase.from('notes').select('id, user_id, content, created_at, expires_at')
          .gt('expires_at', now).order('created_at', { ascending: false }).limit(60),
        supabase.from('stories').select('id, user_id, media_url, media_type, created_at, expires_at')
          .gt('expires_at', now).order('created_at', { ascending: false }).limit(100),
        supabase.from('profiles').select('id, display_name, username, avatar_url').eq('id', currentUserId).maybeSingle(),
      ]);
      if (notesResult.error) throw notesResult.error;
      if (storiesResult.error) throw storiesResult.error;
      if (ownProfileResult.error) throw ownProfileResult.error;

      const noteRows = notesResult.data || [];
      const storyRows = storiesResult.data || [];
      const userIds = [...new Set([currentUserId, ...noteRows.map(x => x.user_id), ...storyRows.map(x => x.user_id)])];
      let profiles = [];
      if (userIds.length) {
        const { data, error } = await supabase.from('profiles')
          .select('id, display_name, username, avatar_url').in('id', userIds);
        if (error) throw error;
        profiles = data || [];
      }
      const profileMap = new Map(profiles.map(profile => [profile.id, profile]));
      const ownProfile = ownProfileResult.data || profileMap.get(currentUserId) || {};
      setHeaderProfile(ownProfile);
      setHeaderNotes(noteRows.map(note => ({ ...note, profile: profileMap.get(note.user_id) || {} })));

      const latestByUser = new Map();
      storyRows.forEach(story => {
        if (!latestByUser.has(story.user_id)) latestByUser.set(story.user_id, story);
      });
      setHeaderStories([...latestByUser.values()].map(story => ({
        ...story, profile: profileMap.get(story.user_id) || {},
      })));
    } catch (error) {
      console.warn('Messages Notes/Stories header could not load:', error.message);
    }
  }, [currentUserId]);

  useEffect(() => {
    if (!currentUserId) return;
    loadSocialHeader();
    const channel = supabase.channel(`messages-social-header-${currentUserId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'notes' }, loadSocialHeader)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'stories' }, loadSocialHeader)
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, [currentUserId, loadSocialHeader]);

  // Load actual messages
  const loadMessages = useCallback(async (conversationId) => {
    if (!conversationId) return;

    const { data, error } = await supabase
      .from('messages')
      .select('id, conversation_id, sender_id, content, created_at, media_path, media_type, mime_type, reply_to_message_id')
      .eq('conversation_id', conversationId)
      .order('created_at', { ascending: true });

    if (error) {
      console.error('Message loading error:', error.message);
      return;
    }

    const withMediaUrls = await Promise.all((data || []).map(async message => {
      if (!message.media_path) return message;
      const { data: signed, error: signedError } = await supabase.storage.from('worldlink-chat').createSignedUrl(message.media_path, 3600);
      if (signedError) return message;
      return { ...message, mediaUrl: signed.signedUrl };
    }));
    const messageIds = (withMediaUrls || []).map(message => message.id);
    let reactionRows = [];
    if (messageIds.length) {
      const { data: reactions, error: reactionError } = await supabase.from('message_reactions')
        .select('id, message_id, user_id, emoji').in('message_id', messageIds);
      if (reactionError) console.warn('Message reactions could not be loaded:', reactionError.message);
      reactionRows = reactions || [];
    }
    setMessages((withMediaUrls || []).map(message => ({
      ...message,
      reactions: reactionRows.filter(reaction => reaction.message_id === message.id),
    })));

    setTimeout(() => {
      listRef.current?.scrollToEnd({ animated: true });
    }, 100);
  }, []);

  // Search real registered users
  const searchUsers = async (value) => {
    setSearch(value);

    if (searchTimer.current) {
      clearTimeout(searchTimer.current);
    }

    if (!value.trim()) {
      setUsers([]);
      return;
    }

    searchTimer.current = setTimeout(async () => {
      const { data, error } = await supabase
        .from('profiles')
         .select('id, display_name, username, avatar_url, created_at')
        .ilike('username', `%${value.trim()}%`)
        .neq('id', currentUserId)
        .limit(20);

      if (error) {
        console.error('User search error:', error.message);
        return;
      }

      setUsers(data || []);
    }, 350);
  };


  // Load suggested recipients from the signed-in user's accepted follows.
  const loadSuggestedProfiles = async () => {
    if (!currentUserId) return;
    try {
      const { data: relationships, error: relationError } = await supabase
        .from('follows').select('following_id')
        .eq('follower_id', currentUserId).eq('status', 'accepted').limit(30);
      if (relationError) throw relationError;
      const ids = [...new Set((relationships || []).map(row => row.following_id).filter(id => id && id !== currentUserId))];
      if (!ids.length) { setSuggestedProfiles([]); return; }
      const { data, error } = await supabase.from('profiles')
        .select('id, display_name, username, avatar_url, created_at')
        .in('id', ids).limit(30);
      if (error) throw error;
      setSuggestedProfiles(data || []);
    } catch (error) {
      console.warn('Suggested message recipients could not be loaded:', error.message);
    }
  };

  useEffect(() => {
    if (!newMessageVisible) return;
    loadSuggestedProfiles();
    setNewMessageSearch('');
    setNewMessageResults([]);
    setDismissedSuggestedIds([]);
  }, [newMessageVisible, currentUserId]);

  useEffect(() => {
    if (!newMessageVisible) return;
    const query = newMessageSearch.trim();
    if (!query) { setNewMessageResults([]); setNewMessageSearching(false); return; }
    setNewMessageSearching(true);
    const timer = setTimeout(async () => {
      try {
        const safe = query.replace(/[,%()]/g, ' ').trim();
        const { data, error } = await supabase.from('profiles')
          .select('id, display_name, username, avatar_url, created_at')
          .neq('id', currentUserId)
          .or(`username.ilike.%${safe}%,display_name.ilike.%${safe}%`)
          .limit(30);
        if (error) throw error;
        setNewMessageResults(data || []);
      } catch (error) {
        console.warn('New message member search failed:', error.message);
        setNewMessageResults([]);
      } finally {
        setNewMessageSearching(false);
      }
    }, 300);
    return () => clearTimeout(timer);
  }, [newMessageSearch, newMessageVisible, currentUserId]);

  const openNewMessageRecipient = async person => {
    setNewMessageVisible(false);
    await openUserChat(person);
  };

  const openGroupStart = async () => {
    setGroupStartVisible(true);
    setGroupSearch('');
    setSelectedGroupMembers([]);
    setGroupLoading(true);
    try {
      const { data: relationships, error: relationError } = await supabase.from('follows')
        .select('following_id').eq('follower_id', currentUserId).eq('status', 'accepted');
      if (relationError) throw relationError;
      const ids = [...new Set((relationships || []).map(row => row.following_id).filter(id => id && id !== currentUserId))];
      if (!ids.length) { setFollowingProfiles([]); return; }
      const { data, error } = await supabase.from('profiles')
        .select('id, display_name, username, avatar_url').in('id', ids).order('username', { ascending: true });
      if (error) throw error;
      setFollowingProfiles(data || []);
    } catch (error) {
      Alert.alert('Could not load people', error.message || 'Please try again.');
    } finally { setGroupLoading(false); }
  };

  const toggleGroupMember = person => setSelectedGroupMembers(previous =>
    previous.some(item => item.id === person.id) ? previous.filter(item => item.id !== person.id) : [...previous, person]
  );

  // Open or create a direct conversation using the server-checked RPC.
  const openUserChat = async (user) => {
    try {
      const { data: conversationId, error } = await supabase.rpc('worldlink_start_conversation', {
        p_other_user_id: user.id,
      });
      if (error) throw error;
      if (!conversationId) throw new Error('The conversation could not be created.');

      setSelectedConversation({
        id: conversationId,
        username: user.username,
        displayName: user.display_name || user.username,
        avatarUrl: user.avatar_url || null,
        joinedAt: user.created_at || null,
        otherUserId: user.id,
      });
      await loadMessages(conversationId);
      setSearch('');
      setUsers([]);
      await loadConversations();
    } catch (error) {
      Alert.alert('Could not open chat', error.message || 'Please try again.');
    }
  };

  const openPublicProfile = async () => {
    const userId = selectedConversation?.otherUserId;
    if (!userId) return;
    setViewingProfile(true);
    setProfileLoading(true);
    setPublicProfile(null);
    setPublicPosts([]);
    try {
      const [{ data: profile, error: profileError }, { data: posts, error: postsError }] = await Promise.all([
        supabase.from('profiles').select('id, display_name, username, avatar_url, bio, created_at').eq('id', userId).maybeSingle(),
        supabase.from('posts').select('id, caption, body, media_url, media_type, created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(24),
      ]);
      if (profileError) throw profileError;
      if (postsError) throw postsError;
      setPublicProfile(profile);
      setPublicPosts(posts || []);
    } catch (error) {
      Alert.alert('Profile unavailable', error.message || 'Could not load this profile.');
      setViewingProfile(false);
    } finally {
      setProfileLoading(false);
    }
  };

  // Ephemeral typing status uses Supabase Realtime Broadcast; no draft text is shared or stored.
  useEffect(() => {
    setRemoteTyping(false);
    if (!selectedConversation?.id || !currentUserId) return;
    const channel = supabase.channel(`worldlink-typing-${selectedConversation.id}`);
    typingChannelRef.current = channel;
    channel.on('broadcast', { event: 'typing' }, ({ payload }) => {
      if (!payload || payload.userId === currentUserId) return;
      setRemoteTyping(payload.isTyping === true);
    }).subscribe();
    return () => {
      if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
      channel.send({ type: 'broadcast', event: 'typing', payload: { userId: currentUserId, isTyping: false } }).catch(() => {});
      if (typingChannelRef.current === channel) typingChannelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [selectedConversation?.id, currentUserId]);

  const handleMessageTextChange = value => {
    setMessageText(value);
    const channel = typingChannelRef.current;
    if (!channel) return;
    channel.send({ type: 'broadcast', event: 'typing', payload: { userId: currentUserId, isTyping: !!value.trim() } }).catch(() => {});
    if (typingStopTimerRef.current) clearTimeout(typingStopTimerRef.current);
    if (value.trim()) {
      typingStopTimerRef.current = setTimeout(() => {
        channel.send({ type: 'broadcast', event: 'typing', payload: { userId: currentUserId, isTyping: false } }).catch(() => {});
      }, 1800);
    }
  };

  // Send a real message
  const sendMessage = async () => {
    const content = messageText.trim();

    if (!content || !selectedConversation || sending) return;

    setSending(true);

    try {
      const { data, error } = await supabase
        .from('messages')
        .insert({
          conversation_id: selectedConversation.id,
          sender_id: currentUserId,
          content,
          reply_to_message_id: replyTarget?.id || null,
        })
        .select('id, conversation_id, sender_id, content, created_at, reply_to_message_id')
        .single();

      if (error) throw error;

      setMessageText('');
      typingChannelRef.current?.send({ type: 'broadcast', event: 'typing', payload: { userId: currentUserId, isTyping: false } }).catch(() => {});
      setReplyTarget(null);

      setMessages(previous => {
        if (previous.some(item => item.id === data.id)) {
          return previous;
        }
        return [...previous, data];
      });

      await loadConversations();

      setTimeout(() => {
        listRef.current?.scrollToEnd({ animated: true });
      }, 100);
    } catch (error) {
      Alert.alert('Message not sent', error.message);
    } finally {
      setSending(false);
    }
  };

  const uploadAndSendAttachment = async (uri, mediaType, mimeType, extension) => {
    if (!uri || !selectedConversation || uploadingMedia) return;
    setUploadingMedia(true);
    try {
      const base64 = await FileSystem.readAsStringAsync(uri, { encoding: 'base64' });
      const binary = decode(base64);
      const path = `${currentUserId}/${selectedConversation.id}/${Date.now()}.${extension}`;
      const { data: uploaded, error: uploadError } = await supabase.storage.from('worldlink-chat').upload(path, binary, { contentType: mimeType, upsert: false });
      if (uploadError) throw uploadError;
      const { data: message, error: messageError } = await supabase.from('messages').insert({
        conversation_id: selectedConversation.id,
        sender_id: currentUserId,
        content: mediaType === 'audio' ? 'Voice message' : 'Photo',
        media_path: uploaded.path,
        media_type: mediaType,
        mime_type: mimeType,
      }).select('id, conversation_id, sender_id, content, created_at, media_path, media_type, mime_type').single();
      if (messageError) throw messageError;
      const { data: signed } = await supabase.storage.from('worldlink-chat').createSignedUrl(uploaded.path, 3600);
      setMessages(previous => [...previous, { ...message, mediaUrl: signed?.signedUrl }]);
      await loadConversations();
      setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 120);
    } catch (error) {
      Alert.alert('Attachment not sent', error.message || 'Please try again.');
    } finally {
      setUploadingMedia(false);
    }
  };

  const chooseFromGallery = async () => {
    try {
      const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) return Alert.alert('Gallery permission', 'Allow WorldLink to access your photos.');
      const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, quality: 0.85 });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      const mime = asset.mimeType || 'image/jpeg';
      await uploadAndSendAttachment(asset.uri, 'image', mime, mime.split('/')[1]?.replace('jpeg','jpg') || 'jpg');
    } catch (error) { Alert.alert('Gallery error', error.message); }
  };

  const takePhoto = async () => {
    try {
      const permission = await ImagePicker.requestCameraPermissionsAsync();
      if (!permission.granted) return Alert.alert('Camera permission', 'Allow WorldLink to use your camera.');
      const result = await ImagePicker.launchCameraAsync({ mediaTypes: ['images'], allowsEditing: true, quality: 0.85 });
      if (result.canceled || !result.assets?.length) return;
      const asset = result.assets[0];
      const mime = asset.mimeType || 'image/jpeg';
      await uploadAndSendAttachment(asset.uri, 'image', mime, mime.split('/')[1]?.replace('jpeg','jpg') || 'jpg');
    } catch (error) { Alert.alert('Camera error', error.message); }
  };

  const toggleVoiceRecording = async () => {
    try {
      if (!recording) {
        const permission = await AudioModule.requestRecordingPermissionsAsync();
        if (!permission.granted) return Alert.alert('Microphone permission', 'Allow WorldLink to record a voice message.');
        await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
        await audioRecorder.prepareToRecordAsync();
        audioRecorder.record();
        setRecording(true);
      } else {
        await audioRecorder.stop();
        setRecording(false);
        if (audioRecorder.uri) await uploadAndSendAttachment(audioRecorder.uri, 'audio', 'audio/mp4', 'm4a');
        await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false });
      }
    } catch (error) {
      setRecording(false);
      Alert.alert('Voice message error', error.message || 'Could not record audio.');
    }
  };

  const openThemePicker = () => Alert.alert('Chat theme', 'Choose your message bubble colour.', [
    { text: 'Purple', onPress: () => setBubbleTheme('#6154f5') },
    { text: 'Blue', onPress: () => setBubbleTheme('#287bff') },
    { text: 'Pink', onPress: () => setBubbleTheme('#d63384') },
    { text: 'Green', onPress: () => setBubbleTheme('#168a68') },
    { text: 'Cancel', style: 'cancel' },
  ]);

  const openStickerPicker = () => setStickerVisible(true);
  const openAttachments = () => setAttachmentVisible(true);

  useEffect(() => {
    setAudioModeAsync({ playsInSilentMode: true, allowsRecording: false }).catch(() => {});
  }, []);

  // Initial loading
  useEffect(() => {
    if (!currentUserId) {
      setLoading(false);
      return;
    }

    loadConversations().finally(() => setLoading(false));
  }, [currentUserId, loadConversations]);

  // Live incoming messages
  useEffect(() => {
    if (!selectedConversation?.id) return;

    const channel = supabase
      .channel(`messages-${selectedConversation.id}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messages',
          filter: `conversation_id=eq.${selectedConversation.id}`,
        },
        () => {
          loadMessages(selectedConversation.id);
          loadConversations();
        }
      )
      .subscribe();

    loadMessages(selectedConversation.id);

    return () => {
      supabase.removeChannel(channel);
    };
  }, [selectedConversation?.id, loadMessages, loadConversations]);

  // Listen for incoming calls across all of the user's conversations, even when
  // they are on the conversations list rather than inside a particular chat.
  useEffect(() => {
    if (!currentUserId || !conversations.length) return;

    const channels = conversations
      .filter(conversation => conversation.id && conversation.id !== selectedConversation?.id)
      .map(conversation => {
        const channel = supabase.channel(`conversation:${conversation.id}:calls`, {
          config: { private: true, broadcast: { self: false } },
        });

        channel
          .on('broadcast', { event: 'call-invite' }, ({ payload }) => {
            if (
              payload?.conversationId === conversation.id &&
              payload?.toUserId === currentUserId &&
              payload?.fromUserId !== currentUserId &&
              !callSessionRef.current
            ) {
              callChannelRef.current = channel;
              setCallChannelReady(true);
              setIncomingCall(payload);
            }
          })
          .subscribe(status => {
            if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
              console.warn('Incoming call listener unavailable:', status);
            }
          });

        return channel;
      });

    return () => {
      channels.forEach(channel => supabase.removeChannel(channel));
    };
  }, [currentUserId, conversations, selectedConversation?.id]);

  // Private, conversation-scoped call signalling.
  useEffect(() => {
    if (!currentUserId || !selectedConversation?.id) return;

    setCallChannelReady(false);
    const channel = supabase.channel(`conversation:${selectedConversation.id}:calls`, {
      config: { private: true, broadcast: { self: false } },
    });
    callChannelRef.current = channel;

    channel
      .on('broadcast', { event: 'call-invite' }, ({ payload }) => {
        if (
          payload?.toUserId === currentUserId &&
          payload?.fromUserId !== currentUserId &&
          !callSessionRef.current
        ) {
          setIncomingCall(payload);
        }
      })
      .on('broadcast', { event: 'call-accepted' }, ({ payload }) => {
        setCallSession(current => current?.callId === payload?.callId
          ? { ...current, phase: 'active' }
          : current);
      })
      .on('broadcast', { event: 'call-rejected' }, ({ payload }) => {
        setCallSession(current => {
          if (current?.callId !== payload?.callId) return current;
          Alert.alert('Call declined', 'The other person is unavailable right now.');
          return null;
        });
      })
      .on('broadcast', { event: 'call-ended' }, ({ payload }) => {
        setCallSession(current => current?.callId === payload?.callId ? null : current);
        setIncomingCall(current => current?.callId === payload?.callId ? null : current);
      })
      .subscribe(status => {
        setCallChannelReady(status === 'SUBSCRIBED');
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          console.warn('Call signalling channel unavailable:', status);
        }
      });

    return () => {
      setCallChannelReady(false);
      callChannelRef.current = null;
      supabase.removeChannel(channel);
    };
  }, [currentUserId, selectedConversation?.id]);

  const sendCallSignal = async (event, payload) => {
    const channel = callChannelRef.current;
    if (!channel || !callChannelReady) {
      Alert.alert('Calling unavailable', 'The secure call connection is not ready. Please try again.');
      return false;
    }
    const result = await channel.send({ type: 'broadcast', event, payload });
    if (result !== 'ok') {
      Alert.alert('Call connection error', 'Could not send the call invitation. Please try again.');
      return false;
    }
    return true;
  };

  const requestCallPermissions = async (type) => {
    if (Platform.OS !== 'android') return true;
    const requested = [PermissionsAndroid.PERMISSIONS.RECORD_AUDIO];
    if (type === 'video') requested.push(PermissionsAndroid.PERMISSIONS.CAMERA);
    try {
      const result = await PermissionsAndroid.requestMultiple(requested);
      const denied = requested.some(permission => result[permission] !== PermissionsAndroid.RESULTS.GRANTED);
      if (denied) {
        Alert.alert('Permission needed', type === 'video'
          ? 'Allow camera and microphone access in Android settings to make video calls.'
          : 'Allow microphone access in Android settings to make voice calls.');
        return false;
      }
      return true;
    } catch (error) {
      Alert.alert('Permission error', error?.message || 'Could not request call permissions.');
      return false;
    }
  };

  const startCall = async (type) => {
    const permissionsGranted = await requestCallPermissions(type);
    if (!permissionsGranted) return;
    if (!selectedConversation?.otherUserId || callSession || incomingCall) return;
    const callId = `${currentUserId}-${Date.now()}`;
    const invitation = {
      callId,
      conversationId: selectedConversation.id,
      fromUserId: currentUserId,
      toUserId: selectedConversation.otherUserId,
      fromName: selectedConversation.displayName || selectedConversation.username || 'WorldLink member',
      callType: type,
    };
    const sent = await sendCallSignal('call-invite', invitation);
    if (sent) {
      const { error: pushError } = await supabase.functions.invoke('worldlink-call-push', { body: invitation });
      if (pushError) console.warn('Incoming call push notification could not be sent:', pushError.message);
      const { error } = await supabase.from('worldlink_call_history').insert({
        call_id: callId,
        conversation_id: selectedConversation.id,
        caller_id: currentUserId,
        callee_id: selectedConversation.otherUserId,
        call_type: type,
        channel_name: `wl_${callId}`,
        status: 'initiated',
      });
      if (error) console.warn('Call history could not be saved:', error.message);
      setCallSession({ ...invitation, peerName: selectedConversation.displayName || selectedConversation.username, phase: 'ringing' });
    }
  };

  const acceptIncomingCall = async () => {
    if (!incomingCall) return;
    const permissionsGranted = await requestCallPermissions(incomingCall.callType);
    if (!permissionsGranted) return;
    const accepted = await sendCallSignal('call-accepted', {
      callId: incomingCall.callId,
      fromUserId: currentUserId,
      toUserId: incomingCall.fromUserId,
    });
    if (accepted) {
      setCallSession({
        ...incomingCall,
        peerName: incomingCall.fromName || 'WorldLink member',
        phase: 'active',
      });
      await supabase.from('worldlink_call_history').update({ status: 'answered' }).eq('call_id', incomingCall.callId);
      setIncomingCall(null);
    }
  };

  const declineIncomingCall = async () => {
    if (!incomingCall) return;
    await sendCallSignal('call-rejected', {
      callId: incomingCall.callId,
      fromUserId: currentUserId,
      toUserId: incomingCall.fromUserId,
    });
    await supabase.from('worldlink_call_history').update({ status: 'declined', ended_at: new Date().toISOString() }).eq('call_id', incomingCall.callId);
    setIncomingCall(null);
  };

  const endCall = async () => {
    if (callSession?.callId) {
      await sendCallSignal('call-ended', {
        callId: callSession.callId,
        fromUserId: currentUserId,
        toUserId: callSession.toUserId || callSession.fromUserId,
      });
    }
    if (callSession?.callId) {
      await supabase.from('worldlink_call_history').update({ status: 'ended', ended_at: new Date().toISOString() }).eq('call_id', callSession.callId);
    }
    setCallSession(null);
    setIncomingCall(null);
  };

  // Live conversation list updates
  useEffect(() => {
    if (!currentUserId) return;

    const channel = supabase
      .channel(`my-conversations-${currentUserId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'messages',
        },
        () => loadConversations()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [currentUserId, loadConversations]);

  // Remove this conversation only from the signed-in user's inbox.
  // Messages and the other participant's membership remain untouched.
  const removeConversationFromInbox = (conversation) => {
    if (!conversation?.id || !currentUserId) return;
    Alert.alert(
      'Remove conversation?',
      'This removes the conversation from your inbox only. The other participant keeps their chat and messages.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Remove',
          style: 'destructive',
          onPress: async () => {
            try {
              const { error } = await supabase
                .from('conversation_participants')
                .delete()
                .eq('conversation_id', conversation.id)
                .eq('user_id', currentUserId);
              if (error) throw error;
              setConversations(previous => previous.filter(item => item.id !== conversation.id));
              if (selectedConversation?.id === conversation.id) {
                setSelectedConversation(null);
                setMessages([]);
              }
            } catch (error) {
              Alert.alert('Could not remove conversation', error.message || 'Please try again.');
            }
          },
        },
      ]
    );
  };

  const reactToMessage = async (message, emoji) => {
    if (!message?.id) return;
    try {
      const existing = (message.reactions || []).find(reaction => reaction.user_id === currentUserId);
      if (existing?.emoji === emoji) {
        const { error } = await supabase.from('message_reactions').delete().eq('id', existing.id).eq('user_id', currentUserId);
        if (error) throw error;
      } else if (existing) {
        const { error } = await supabase.from('message_reactions').update({ emoji }).eq('id', existing.id).eq('user_id', currentUserId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('message_reactions').insert({ message_id: message.id, user_id: currentUserId, emoji });
        if (error) throw error;
      }
      setActiveMessage(null);
      await loadMessages(selectedConversation?.id);
    } catch (error) {
      Alert.alert('Reaction not saved', error.message || 'Please try again.');
    }
  };

  const unsendMessage = async (message) => {
    if (!message || message.sender_id !== currentUserId) return;
    Alert.alert('Unsend message?', 'This removes your message from the conversation for everyone.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Unsend', style: 'destructive', onPress: async () => {
        try {
          const { error } = await supabase.from('messages').delete()
            .eq('id', message.id).eq('sender_id', currentUserId);
          if (error) throw error;
          setActiveMessage(null);
          await loadMessages(selectedConversation?.id);
          await loadConversations();
        } catch (error) {
          Alert.alert('Could not unsend', error.message || 'Please try again.');
        }
      }},
    ]);
  };

  const copyMessage = async (message) => {
    if (!message?.content) return;
    try {
      await Clipboard.setStringAsync(message.content);
      setActiveMessage(null);
    } catch (_) {
      Alert.alert('Copy unavailable', 'Clipboard access is not available in this build.');
    }
  };

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([loadConversations(), loadSocialHeader()]);

    if (selectedConversation?.id) {
      await loadMessages(selectedConversation.id);
    }

    setRefreshing(false);
  };

  const formatTime = (date) => {
    if (!date) return '';

    return new Date(date).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  if (!currentUserId) {
    return (
      <View style={styles.center}>
        <Text style={styles.errorText}>
          Please sign in to use messaging.
        </Text>
      </View>
    );
  }

  if (loading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator size="large" color="#3797F0" />
        <Text style={styles.muted}>Loading your messages...</Text>
      </View>
    );
  }

  return (
    <SafeAreaWrapper>
      <KeyboardAvoidingView
        style={styles.container}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 85 : 0}
      >
        {selectedConversation ? (
          <>
            <View style={styles.chatHeader}>
              <TouchableOpacity
                onPress={() => {
                  setSelectedConversation(null);
                  setMessages([]);
                  loadConversations();
                }}
                style={styles.backButton}
              >
                <Ionicons name="arrow-back" size={26} color="#fff" />
              </TouchableOpacity>

              <TouchableOpacity onPress={() => selectedConversation.isGroup ? Alert.alert('Group members', (selectedConversation.groupMembers || []).map(person => '@' + (person.username || 'member')).join('\n')) : openPublicProfile()} activeOpacity={0.8}>
                {selectedConversation.isGroup ? (
                  <View style={{ width: 42, height: 42, borderRadius: 21, backgroundColor: '#263455', alignItems: 'center', justifyContent: 'center' }}>
                    <Ionicons name="people" size={22} color="#fff" />
                  </View>
                ) : (
                  <Avatar uri={selectedConversation.avatarUrl} label={selectedConversation.displayName || selectedConversation.username} size={42} />
                )}
              </TouchableOpacity>

              <View style={styles.chatHeaderText}>
                <TouchableOpacity onPress={() => selectedConversation.isGroup ? Alert.alert('Group members', (selectedConversation.groupMembers || []).map(person => '@' + (person.username || 'member')).join('\n')) : openPublicProfile()}>
                  <Text style={styles.headerName} numberOfLines={1}>{selectedConversation.displayName || selectedConversation.username}</Text>
                </TouchableOpacity>
                <View style={styles.chatPresenceLine}>
                  <Text style={styles.headerHandle} numberOfLines={1}>
                    {remoteTyping ? 'typing…' : selectedConversation.isGroup ? `Group · ${(selectedConversation.groupMembers || []).length + 1} members` : isUserOnline(selectedConversation.otherUserId) ? 'Active now' : 'Offline'}
                  </Text>
                </View>
              </View>

              <TouchableOpacity style={styles.headerAction} onPress={() => startCall('audio')}>
                <Ionicons name="call-outline" size={24} color="#fff" />
              </TouchableOpacity>
              <TouchableOpacity style={styles.headerAction} onPress={() => startCall('video')}>
                <Ionicons name="videocam-outline" size={26} color="#fff" />
              </TouchableOpacity>
              <TouchableOpacity style={styles.headerAction} onPress={openGroupStart} accessibilityLabel="Start a group conversation">
                <Ionicons name="people-outline" size={25} color="#fff" />
              </TouchableOpacity>
            </View>

            <FlatList
              ref={listRef}
              data={messages}
              keyExtractor={item => item.id}
              contentContainerStyle={styles.messageList}
              ListHeaderComponent={
                <View style={styles.profileIntro}>
                  {selectedConversation.isGroup ? (
                    <View style={{ width: 100, height: 100, borderRadius: 50, backgroundColor: '#263455', alignItems: 'center', justifyContent: 'center' }}>
                      <Ionicons name="people" size={46} color="#fff" />
                    </View>
                  ) : (
                    <Avatar uri={selectedConversation.avatarUrl} label={selectedConversation.displayName || selectedConversation.username} size={124} />
                  )}
                  <Text style={styles.profileDisplayName}>{selectedConversation.displayName || selectedConversation.username}</Text>
                  <Text style={styles.profileUsername}>{selectedConversation.isGroup ? `Group · ${(selectedConversation.groupMembers || []).length + 1} members` : '@' + selectedConversation.username}</Text>
                  {!selectedConversation.isGroup && <Text style={styles.profileJoined}>
                    {selectedConversation.joinedAt ? `WorldLink member · Joined ${new Date(selectedConversation.joinedAt).toLocaleDateString([], { month: 'short', year: 'numeric' })}` : 'WorldLink member'}
                  </Text>}
                  {!selectedConversation.isGroup && <View style={styles.profileActions}>
                    <TouchableOpacity
                      style={styles.profileAction}
                      onPress={openPublicProfile}
                    >
                      <Ionicons name="person-outline" size={23} color="#fff" />
                      <Text style={styles.profileActionText}>Profile</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.profileAction}
                      onPress={() => Alert.alert('Safety tips', 'Keep personal information private. Never share passwords or verification codes, and report messages that make you uncomfortable.')}
                    >
                      <Ionicons name="shield-checkmark-outline" size={23} color="#fff" />
                      <Text style={styles.profileActionText}>Safety tips</Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.profileAction}
                      onPress={() => Alert.alert('Block account', 'Account blocking is not enabled yet in WorldLink.')}
                    >
                      <Ionicons name="ban-outline" size={23} color="#fff" />
                      <Text style={styles.profileActionText}>Block</Text>
                    </TouchableOpacity>
                  </View>}
                  <View style={styles.dayDivider}>
                    <Text style={styles.dayDividerText}>MESSAGES</Text>
                  </View>
                </View>
              }
              renderItem={({ item, index }) => {
                const mine = item.sender_id === currentUserId;

                const previous = messages[index - 1];
                const showDay = !previous ||
                  new Date(previous.created_at).toDateString() !== new Date(item.created_at).toDateString();

                return (
                  <>
                    {showDay && (
                      <View style={styles.dayDivider}>
                        <Text style={styles.dayDividerText}>
                          {new Date(item.created_at).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' }).toUpperCase()}
                        </Text>
                      </View>
                    )}
                  <View
                    style={[
                      styles.messageRow,
                      mine ? styles.myRow : styles.theirRow,
                    ]}
                  >
                    <TouchableOpacity
                      activeOpacity={0.9}
                      delayLongPress={380}
                      onLongPress={() => setActiveMessage(item)}
                      style={[
                        styles.bubble,
                        mine ? [styles.myBubble, { backgroundColor: bubbleTheme }] : styles.theirBubble,
                      ]}
                    >
                      {item.reply_to_message_id && messages.find(message => message.id === item.reply_to_message_id) ? (
                        <View style={{ backgroundColor: 'rgba(0,0,0,0.18)', borderLeftWidth: 3, borderLeftColor: '#9EBBFF', padding: 7, borderRadius: 7, marginBottom: 7 }}>
                          <Text style={{ color: '#D7DDF0', fontSize: 11 }} numberOfLines={1}>Replying to {messages.find(message => message.id === item.reply_to_message_id)?.content}</Text>
                        </View>
                      ) : null}
                      {item.media_type === 'image' && item.mediaUrl ? (
                        <Image source={{ uri: item.mediaUrl }} style={styles.messageImage} resizeMode="cover" />
                      ) : item.media_type === 'audio' ? (
                        <TouchableOpacity style={styles.voiceMessage} onPress={() => { audioPlayer.replace(item.mediaUrl); audioPlayer.play(); }}>
                          <Ionicons name="play-circle" size={27} color="#fff" />
                          <Text style={styles.messageText}>Play voice message</Text>
                        </TouchableOpacity>
                      ) : (
                        <Text style={styles.messageText}>{item.content}</Text>
                      )}

                      <Text style={styles.timeText}>
                        {formatTime(item.created_at)}
                      </Text>
                      {(item.reactions || []).length > 0 && (
                        <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginTop: 5, gap: 4 }}>
                          {[...new Set(item.reactions.map(reaction => reaction.emoji))].map(emoji => (
                            <View key={emoji} style={{ backgroundColor: '#27334B', borderRadius: 12, paddingHorizontal: 7, paddingVertical: 3 }}>
                              <Text style={{ color: '#fff', fontSize: 12 }}>{emoji} {item.reactions.filter(reaction => reaction.emoji === emoji).length}</Text>
                            </View>
                          ))}
                        </View>
                      )}
                    </TouchableOpacity>
                  </View>
                  </>
                );
              }}
            />

            {replyTarget && (
              <View style={{ marginHorizontal: 12, padding: 9, borderLeftWidth: 3, borderLeftColor: '#8B7CFF', backgroundColor: '#1B2438', borderRadius: 8, flexDirection: 'row', alignItems: 'center' }}>
                <View style={{ flex: 1 }}>
                  <Text style={{ color: '#AEBBDA', fontSize: 11 }}>Replying to {replyTarget.sender_id === currentUserId ? 'yourself' : (selectedConversation.displayName || 'member')}</Text>
                  <Text style={{ color: '#fff', fontSize: 13 }} numberOfLines={1}>{replyTarget.content || 'Attachment'}</Text>
                </View>
                <TouchableOpacity onPress={() => setReplyTarget(null)}><Ionicons name="close-circle" size={21} color="#AEBBDA" /></TouchableOpacity>
              </View>
            )}
            {remoteTyping && (
              <View style={{
                marginHorizontal: 12,
                marginBottom: 7,
                paddingHorizontal: 12,
                paddingVertical: 8,
                borderRadius: 12,
                backgroundColor: '#202B42',
                borderWidth: 1,
                borderColor: '#354563',
                flexDirection: 'row',
                alignItems: 'center',
              }}>
                <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: '#8B7CFF', marginRight: 8 }} />
                <Text style={{ color: '#C8D2EA', fontSize: 12 }}>
                  {selectedConversation.displayName || 'Someone'} is typing…
                </Text>
              </View>
            )}
            {messageText.trim().length > 0 && (
              <View style={{ marginHorizontal: 12, marginBottom: 8, paddingHorizontal: 14, paddingVertical: 10, maxHeight: 112, borderRadius: 15, backgroundColor: '#202638', borderWidth: 1, borderColor: '#394765' }}>
                <Text style={{ color: '#9BA8C7', fontSize: 11, fontWeight: '700', marginBottom: 5 }}>MESSAGE PREVIEW</Text>
                <ScrollView nestedScrollEnabled>
                  <Text selectable style={{ color: '#FFFFFF', fontSize: 15, lineHeight: 21 }}>{messageText}</Text>
                </ScrollView>
              </View>
            )}
            <View style={styles.inputContainer}>
              {uploadingMedia && <ActivityIndicator color="#3797F0" style={{ marginRight: 6 }} />}
              <TouchableOpacity style={styles.composerCamera} onPress={openAttachments} disabled={uploadingMedia}>
                <Ionicons name="add" size={28} color="#fff" />
              </TouchableOpacity>
              <TextInput
                style={styles.messageInput}
                placeholder="Message..."
                placeholderTextColor="#AAB1BE"
                value={messageText}
                onChangeText={handleMessageTextChange}
                multiline
                textAlignVertical="center"
              />
              <TouchableOpacity style={styles.composerIcon} onPress={toggleVoiceRecording} disabled={uploadingMedia}>
                <Ionicons name={recording ? 'stop-circle' : 'mic-outline'} size={25} color={recording ? '#ff5b64' : '#fff'} />
              </TouchableOpacity>
              <TouchableOpacity
                onPress={sendMessage}
                disabled={!messageText.trim() || sending}
                style={[
                  styles.sendButton,
                  (!messageText.trim() || sending) && styles.disabledButton,
                ]}
              >
                {sending ? <ActivityIndicator color="#fff" /> : <Ionicons name="arrow-up" size={23} color="#fff" />}
              </TouchableOpacity>
            </View>
          </>
        ) : (
          <>
            <View style={styles.topHeader}>
              <Text style={styles.title}>Messages</Text>
              <TouchableOpacity onPress={() => setNewMessageVisible(true)} activeOpacity={0.75} accessibilityRole="button" accessibilityLabel="New message" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Ionicons name="create-outline" size={25} color="#fff" />
              </TouchableOpacity>
            </View>

            <View style={styles.searchContainer}>
              <Ionicons name="search" size={20} color="#999" />

              <TextInput
                style={styles.searchInput}
                placeholder="Search people by username"
                placeholderTextColor="#888"
                value={search}
                onChangeText={searchUsers}
                autoCapitalize="none"
              />
            </View>

            {users.length > 0 && (
              <View style={styles.searchResults}>
                <Text style={styles.sectionTitle}>People</Text>

                {users.map(user => (
                  <TouchableOpacity
                    key={user.id}
                    style={styles.userRow}
                    onPress={() => openUserChat(user)}
                  >
                    <AvatarWithStatus uri={user.avatar_url} label={user.display_name || user.username} size={48} online={isUserOnline(user.id)} />

                    <Text style={styles.username}>
                      {user.username}
                    </Text>

                    <Ionicons
                      name="chatbubble-outline"
                      size={21}
                      color="#3797F0"
                    />
                  </TouchableOpacity>
                ))}
              </View>
            )}

            <FlatList
              data={conversations}
              keyExtractor={item => item.id}
              ListHeaderComponent={
                <View>
                  <View style={styles.socialSection}>
                    <View style={styles.socialSectionHeading}>
                      <Text style={styles.sectionTitle}>Stories & notes</Text>
                      <TouchableOpacity onPress={() => navigation?.navigate?.('Stories')}>
                        <Text style={styles.socialSeeAll}>See all</Text>
                      </TouchableOpacity>
                    </View>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.socialRail}>
                      {(() => {
                        const people = new Map();
                        people.set(currentUserId, {
                          user_id: currentUserId,
                          profile: headerProfile || {},
                          note: headerNotes.find(note => note.user_id === currentUserId) || null,
                          story: headerStories.find(story => story.user_id === currentUserId) || null,
                        });
                        headerNotes.filter(note => note.user_id !== currentUserId).forEach(note => {
                          const person = people.get(note.user_id) || { user_id: note.user_id, profile: note.profile || {}, note: null, story: null };
                          person.note = note;
                          person.profile = note.profile || person.profile;
                          people.set(note.user_id, person);
                        });
                        headerStories.filter(story => story.user_id !== currentUserId).forEach(story => {
                          const person = people.get(story.user_id) || { user_id: story.user_id, profile: story.profile || {}, note: null, story: null };
                          person.story = story;
                          person.profile = story.profile || person.profile;
                          people.set(story.user_id, person);
                        });
                        return [...people.values()].map(person => (
                          <TouchableOpacity key={person.user_id} style={styles.storyRailItem} onPress={() => person.note && !person.story ? navigation?.navigate?.('Notes') : navigation?.navigate?.('Stories')}>
                            <View style={[styles.storyRing, { borderColor: person.story ? '#D62976' : '#44506B', borderWidth: person.story ? 2.5 : 1.5, padding: 3 }]}>
                              <Avatar uri={person.profile?.avatar_url} label={person.profile?.display_name || person.profile?.username || (person.user_id === currentUserId ? 'You' : 'Member')} size={56} />
                              {person.user_id === currentUserId && <View style={styles.storyAddBadge}><Ionicons name="add" size={16} color="#fff" /></View>}
                            </View>
                            {person.note?.content ? (
                              <View style={{ position: 'absolute', top: -3, left: 2, maxWidth: 72, backgroundColor: '#F0F0F0', borderRadius: 12, paddingHorizontal: 6, paddingVertical: 4, zIndex: 2 }}>
                                <Text numberOfLines={2} style={{ color: '#202020', fontSize: 9, textAlign: 'center' }}>{person.note.content}</Text>
                              </View>
                            ) : null}
                            <Text style={styles.socialName} numberOfLines={1}>{person.user_id === currentUserId ? 'Your story & note' : (person.profile?.username || person.profile?.display_name || 'Member')}</Text>
                          </TouchableOpacity>
                        ));
                      })()}
                    </ScrollView>
                  </View>
                  <Text style={styles.sectionTitle}>Messages</Text>
                </View>
              }
              refreshControl={
                <RefreshControl
                  refreshing={refreshing}
                  onRefresh={refresh}
                  tintColor="#3797F0"
                />
              }
              ListEmptyComponent={
                <View style={styles.empty}>
                  <Ionicons
                    name="chatbubbles-outline"
                    size={55}
                    color="#666"
                  />
                  <Text style={styles.emptyTitle}>
                    No conversations yet
                  </Text>
                  <Text style={styles.muted}>
                    Search for a username to start chatting.
                  </Text>
                </View>
              }
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.conversationRow}
                  onPress={() => {
                    setSelectedConversation(item);
                    loadMessages(item.id);
                  }}
                  onLongPress={() => setConversationMenu(item)}
                  delayLongPress={400}
                >
                  <AvatarWithStatus uri={item.avatarUrl} label={item.displayName || item.username} size={54} online={isUserOnline(item.otherUserId)} />

                  <View style={styles.conversationInfo}>
                    <Text style={styles.username}>
                      {item.username}
                    </Text>
                    <Text style={styles.lastMessage} numberOfLines={1}>
                      {item.lastMessage}
                    </Text>
                  </View>

                  <Text style={styles.timeText}>
                    {formatTime(item.lastMessageTime)}
                  </Text>
                </TouchableOpacity>
              )}
            />
          </>
        )}

        {callSession?.phase === 'active' && (
          <CallOverlay
            conversationId={selectedConversation?.id || callSession.conversationId}
            callId={callSession.callId}
            callType={callSession.callType}
            peerName={callSession.peerName || 'WorldLink member'}
            onEnd={endCall}
          />
        )}


        <Modal
          visible={newMessageVisible}
          animationType="slide"
          statusBarTranslucent
          onRequestClose={() => setNewMessageVisible(false)}
        >
          <View style={{ flex: 1, backgroundColor: '#0B0D12', paddingTop: Platform.OS === 'android' ? 30 : 52 }}>
            <View style={{ height: 64, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18 }}>
              <TouchableOpacity onPress={() => setNewMessageVisible(false)} style={{ width: 42, height: 48, justifyContent: 'center' }} accessibilityLabel="Back">
                <Ionicons name="arrow-back" size={29} color="#F5F5F7" />
              </TouchableOpacity>
              <Text style={{ color: '#F5F5F7', fontSize: 23, fontWeight: '800', marginLeft: 16 }}>New message</Text>
            </View>

            <View style={{ minHeight: 62, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20 }}>
              <Text style={{ color: '#9A9CA5', fontSize: 16, fontWeight: '700', marginRight: 24 }}>To:</Text>
              <TextInput
                value={newMessageSearch}
                onChangeText={setNewMessageSearch}
                placeholder="Search"
                placeholderTextColor="#9A9CA5"
                autoCapitalize="none"
                autoCorrect={false}
                style={{ flex: 1, color: '#F5F5F7', fontSize: 16, paddingVertical: 12 }}
              />
              {!!newMessageSearch && (
                <TouchableOpacity onPress={() => setNewMessageSearch('')} style={{ padding: 8 }}>
                  <Ionicons name="close-circle" size={19} color="#8C8F98" />
                </TouchableOpacity>
              )}
            </View>

            {!newMessageSearch.trim() && (
              <TouchableOpacity
                onPress={() => { setNewMessageVisible(false); openGroupStart(); }}
                activeOpacity={0.75}
                style={{ height: 104, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 28 }}
              >
                <View style={{ width: 100, height: 100, borderRadius: 50, backgroundColor: '#22252D', alignItems: 'center', justifyContent: 'center' }}>
                  <Ionicons name="people-outline" size={38} color="#F5F5F7" />
                </View>
                <Text style={{ color: '#F5F5F7', fontSize: 17, fontWeight: '700', marginLeft: 22 }}>Group chat</Text>
              </TouchableOpacity>
            )}

            <Text style={{ color: '#F5F5F7', fontSize: 17, fontWeight: '800', marginHorizontal: 28, marginTop: 24, marginBottom: 12 }}>
              {newMessageSearch.trim() ? 'People' : 'Suggested'}
            </Text>

            {newMessageSearching ? (
              <ActivityIndicator color="#D8D9DE" style={{ marginTop: 25 }} />
            ) : (
              <FlatList
                keyboardShouldPersistTaps="handled"
                data={newMessageSearch.trim()
                  ? newMessageResults
                  : suggestedProfiles.filter(person => !dismissedSuggestedIds.includes(person.id))}
                keyExtractor={person => person.id}
                ListEmptyComponent={
                  <Text style={{ color: '#9A9CA5', fontSize: 14, textAlign: 'center', marginTop: 28, paddingHorizontal: 24 }}>
                    {newMessageSearch.trim() ? 'No WorldLink members found.' : 'No suggested members yet.'}
                  </Text>
                }
                renderItem={({ item }) => (
                  <View style={{ minHeight: 129, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 28 }}>
                    <TouchableOpacity onPress={() => openNewMessageRecipient(item)} activeOpacity={0.8} style={{ flex: 1, flexDirection: 'row', alignItems: 'center' }}>
                      <Avatar uri={item.avatar_url} label={item.display_name || item.username} size={100} />
                      <View style={{ flex: 1, marginLeft: 22 }}>
                        <Text numberOfLines={1} style={{ color: '#F5F5F7', fontSize: 16, fontWeight: '800' }}>
                          {item.display_name || item.username || 'WorldLink member'}
                        </Text>
                        <Text numberOfLines={1} style={{ color: '#A2A4AD', fontSize: 15, marginTop: 2 }}>
                          {item.username || 'member'}
                        </Text>
                      </View>
                    </TouchableOpacity>
                    {!newMessageSearch.trim() && (
                      <TouchableOpacity
                        onPress={() => setDismissedSuggestedIds(previous => [...previous, item.id])}
                        accessibilityLabel="Dismiss suggestion"
                        style={{ width: 34, height: 48, alignItems: 'center', justifyContent: 'center', marginLeft: 8 }}
                      >
                        <Ionicons name="close" size={24} color="#858892" />
                      </TouchableOpacity>
                    )}
                  </View>
                )}
              />
            )}
          </View>
        </Modal>

        <Modal visible={!!activeMessage} transparent animationType="slide" onRequestClose={() => setActiveMessage(null)}>
          <TouchableOpacity activeOpacity={1} onPress={() => setActiveMessage(null)} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.58)' }}>
            <TouchableOpacity activeOpacity={1} style={{ backgroundColor: '#111A33', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 30, borderTopWidth: 1, borderColor: '#263455' }} {...sheetPanResponder.panHandlers}>
              <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 4, backgroundColor: '#8B4DFF', marginBottom: 18 }} />
              <Text style={{ color: '#9BA8C7', fontSize: 12, fontWeight: '700', marginBottom: 12 }}>React to this message</Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 18 }}>
                {['❤️','😂','😮','😢','👍','🔥'].map(emoji => <TouchableOpacity key={emoji} onPress={() => reactToMessage(activeMessage, emoji)} style={{ padding: 7 }}><Text style={{ fontSize: 27 }}>{emoji}</Text></TouchableOpacity>)}
              </View>
              {[
                { label: 'Reply', icon: 'return-down-back', action: () => { setReplyTarget(activeMessage); setActiveMessage(null); } },
                { label: 'Copy', icon: 'copy-outline', action: () => copyMessage(activeMessage) },
                ...(activeMessage?.sender_id === currentUserId ? [{ label: 'Unsend', icon: 'trash-outline', danger: true, action: () => unsendMessage(activeMessage) }] : []),
              ].map(option => (
                <TouchableOpacity key={option.label} onPress={option.action} style={{ minHeight: 51, flexDirection: 'row', alignItems: 'center', gap: 14, borderTopWidth: 1, borderTopColor: '#263455' }}>
                  <Ionicons name={option.icon} size={21} color={option.danger ? '#FF6B78' : '#8B4DFF'} />
                  <Text style={{ color: option.danger ? '#FF6B78' : '#FFFFFF', fontSize: 15, fontWeight: '600' }}>{option.label}</Text>
                </TouchableOpacity>
              ))}
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>

        <Modal visible={!!conversationMenu} transparent animationType="slide" onRequestClose={() => setConversationMenu(null)}>
          <TouchableOpacity activeOpacity={1} onPress={() => setConversationMenu(null)} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.58)' }}>
            <TouchableOpacity activeOpacity={1} style={{ backgroundColor: '#111A33', borderTopLeftRadius: 26, borderTopRightRadius: 26, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 30, borderTopWidth: 1, borderColor: '#263455' }} {...sheetPanResponder.panHandlers}>
              <View style={{ alignSelf: 'center', width: 44, height: 5, borderRadius: 4, backgroundColor: '#8B4DFF', marginBottom: 18 }} />
              <Text style={{ color: '#fff', fontSize: 16, fontWeight: '800', marginBottom: 12 }}>{conversationMenu?.displayName || conversationMenu?.username || 'Conversation'}</Text>
              <TouchableOpacity onPress={() => { const target = conversationMenu; setConversationMenu(null); removeConversationFromInbox(target); }} style={{ minHeight: 52, flexDirection: 'row', alignItems: 'center', gap: 13, borderTopWidth: 1, borderTopColor: '#26334A' }}>
                <Ionicons name="trash-outline" size={22} color="#FF6B78" />
                <Text style={{ color: '#FF6B78', fontSize: 15, fontWeight: '700' }}>Remove conversation</Text>
              </TouchableOpacity>
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>

        <Modal visible={groupStartVisible} animationType="slide" onRequestClose={() => setGroupStartVisible(false)}>
          <View style={{ flex: 1, backgroundColor: '#080D20', paddingTop: 18 }}>
            <View style={{ height: 56, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18 }}>
              <TouchableOpacity onPress={() => setGroupStartVisible(false)} style={{ padding: 6 }}><Ionicons name="arrow-back" size={25} color="#fff" /></TouchableOpacity>
              <Text style={{ color: '#fff', fontSize: 19, fontWeight: '700', marginLeft: 18 }}>Start a conversation</Text>
            </View>
            <View style={{ marginHorizontal: 18, marginTop: 12, marginBottom: 14, height: 48, borderRadius: 13, backgroundColor: '#202638', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14 }}>
              <Ionicons name="search" size={20} color="#9BA8C7" />
              <TextInput value={groupSearch} onChangeText={setGroupSearch} placeholder="Search" placeholderTextColor="#9BA8C7" autoCapitalize="none" style={{ color: '#fff', flex: 1, marginLeft: 10, fontSize: 15 }} />
            </View>
            {selectedGroupMembers.length > 0 && <View style={{ paddingHorizontal: 18, paddingBottom: 12 }}>
              <Text style={{ color: '#9BA8C7', fontSize: 12 }}>{selectedGroupMembers.length} selected</Text>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
                {selectedGroupMembers.map(person => <TouchableOpacity key={person.id} onPress={() => toggleGroupMember(person)} style={{ alignItems: 'center', marginRight: 13 }}>
                  <Avatar uri={person.avatar_url} label={person.display_name || person.username} size={48} />
                  <Text style={{ color: '#fff', fontSize: 11, marginTop: 4 }} numberOfLines={1}>{person.username}</Text>
                </TouchableOpacity>)}
              </ScrollView>
            </View>}
            <Text style={{ color: '#fff', fontSize: 14, fontWeight: '700', marginHorizontal: 18, marginBottom: 8 }}>WorldLink users you follow</Text>
            {groupLoading ? <ActivityIndicator color="#8B4DFF" style={{ marginTop: 28 }} /> : <FlatList
              data={followingProfiles.filter(person => { const q = groupSearch.trim().toLowerCase(); return !q || (person.username || '').toLowerCase().includes(q) || (person.display_name || '').toLowerCase().includes(q); })}
              keyExtractor={person => person.id} keyboardShouldPersistTaps="handled"
              ListEmptyComponent={<Text style={{ color: '#9BA8C7', textAlign: 'center', marginTop: 35 }}>{groupSearch ? 'No matching people you follow.' : 'You are not following any WorldLink users yet.'}</Text>}
              renderItem={({ item }) => { const selected = selectedGroupMembers.some(person => person.id === item.id); return <TouchableOpacity onPress={() => toggleGroupMember(item)} style={{ minHeight: 70, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18 }}>
                <Avatar uri={item.avatar_url} label={item.display_name || item.username} size={48} />
                <View style={{ flex: 1, marginLeft: 12 }}>
                  <Text style={{ color: '#fff', fontSize: 14, fontWeight: '700' }}>{item.display_name || item.username || 'WorldLink member'}</Text>
                  <Text style={{ color: '#9BA8C7', fontSize: 12, marginTop: 3 }}>@{item.username || 'member'}</Text>
                </View>
                <Ionicons name={selected ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={selected ? '#8B4DFF' : '#77809A'} />
              </TouchableOpacity>; }}
            />}
            <View style={{ padding: 16, borderTopWidth: 1, borderTopColor: '#263455' }}>
              <TouchableOpacity disabled={selectedGroupMembers.length < 2 || groupLoading} onPress={async () => {
                setGroupLoading(true);
                try {
                  const { data: conversationId, error } = await supabase.rpc('worldlink_create_group_conversation', {
                    p_member_ids: selectedGroupMembers.map(person => person.id),
                  });
                  if (error) throw error;
                  if (!conversationId) throw new Error('Group conversation could not be created.');
                  const groupMembers = selectedGroupMembers.slice();
                  const groupTitle = groupMembers.map(person => person.display_name || person.username || 'Member').slice(0, 3).join(', ') + (groupMembers.length > 3 ? ` +${groupMembers.length - 3}` : '');
                  setSelectedConversation({ id: conversationId, isGroup: true, groupMembers, displayName: groupTitle, username: groupTitle, avatarUrl: groupMembers[0]?.avatar_url || null });
                  setGroupStartVisible(false);
                  await loadMessages(conversationId);
                  await loadConversations();
                } catch (error) {
                  Alert.alert('Could not create group', error.message || 'Please try again.');
                } finally { setGroupLoading(false); }
              }} style={{ height: 48, borderRadius: 13, backgroundColor: selectedGroupMembers.length < 2 ? '#303447' : '#287BFF', alignItems: 'center', justifyContent: 'center' }}>
                {groupLoading ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontSize: 15, fontWeight: '700' }}>Next</Text>}
              </TouchableOpacity>
            </View>
          </View>
        </Modal>

        <Modal visible={attachmentVisible} transparent animationType="slide" onRequestClose={() => setAttachmentVisible(false)}>
          <TouchableOpacity activeOpacity={1} onPress={() => setAttachmentVisible(false)} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' }}>
            <TouchableOpacity activeOpacity={1} onPress={() => {}} style={{ backgroundColor: '#242426', borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingHorizontal: 22, paddingTop: 12, paddingBottom: 30 }}>
              <View style={{ width: 42, height: 5, borderRadius: 3, backgroundColor: '#9A9AA0', alignSelf: 'center', marginBottom: 20 }} />
              <Text style={{ color: '#fff', fontSize: 19, fontWeight: '700', marginBottom: 8 }}>Add to message</Text>
              <Text style={{ color: '#D2D2D7', fontSize: 14, marginBottom: 22 }}>Choose an attachment.</Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                {[
                  { label: 'Take a photo', icon: 'camera-outline', action: () => { setAttachmentVisible(false); takePhoto(); } },
                  { label: 'Gallery', icon: 'images-outline', action: () => { setAttachmentVisible(false); chooseFromGallery(); } },
                  { label: 'Voice message', icon: 'mic-outline', action: () => { setAttachmentVisible(false); toggleVoiceRecording(); } },
                ].map(item => <TouchableOpacity key={item.label} onPress={item.action} style={{ alignItems: 'center', flex: 1, paddingVertical: 8 }}>
                  <View style={{ width: 54, height: 54, borderRadius: 27, backgroundColor: '#34343A', alignItems: 'center', justifyContent: 'center', marginBottom: 9 }}>
                    <Ionicons name={item.icon} size={25} color="#fff" />
                  </View>
                  <Text style={{ color: '#fff', fontSize: 11, textAlign: 'center' }}>{item.label}</Text>
                </TouchableOpacity>)}
              </View>
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>

        <Modal visible={stickerVisible} transparent animationType="slide" onRequestClose={() => setStickerVisible(false)}>
          <TouchableOpacity activeOpacity={1} onPress={() => setStickerVisible(false)} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.55)' }}>
            <TouchableOpacity activeOpacity={1} onPress={() => {}} style={{ height: 330, backgroundColor: '#242426', borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 20 }}>
              <View style={{ width: 42, height: 5, borderRadius: 3, backgroundColor: '#9A9AA0', alignSelf: 'center', marginBottom: 18 }} />
              <TextInput placeholder="Search stickers" placeholderTextColor="#92929A" style={{ backgroundColor: '#34343A', color: '#fff', borderRadius: 12, paddingHorizontal: 14, height: 46, marginBottom: 18 }} />
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-around' }}>
                {['❤️','😂','🥰','🌸','👍','✨','🔥','👏','😭','😍','⚽','🎉'].map(emoji => <TouchableOpacity key={emoji} onPress={() => { setMessageText(value => value + ' ' + emoji); setStickerVisible(false); }} style={{ width: '24%', height: 62, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontSize: 31 }}>{emoji}</Text>
                </TouchableOpacity>)}
              </View>
            </TouchableOpacity>
          </TouchableOpacity>
        </Modal>

        <Modal visible={viewingProfile} animationType="slide" onRequestClose={() => setViewingProfile(false)}>
          <View style={styles.publicProfileScreen}>
            <View style={styles.publicProfileHeader}>
              <TouchableOpacity onPress={() => setViewingProfile(false)}>
                <Ionicons name="arrow-back" size={26} color="#fff" />
              </TouchableOpacity>
              <Text style={styles.publicProfileTitle}>Profile</Text>
              <View style={{ width: 26 }} />
            </View>
            {profileLoading ? (
              <ActivityIndicator color="#3797F0" size="large" style={{ marginTop: 40 }} />
            ) : publicProfile ? (
              <FlatList
                data={publicPosts}
                keyExtractor={item => String(item.id)}
                numColumns={3}
                contentContainerStyle={{ paddingBottom: 30 }}
                ListHeaderComponent={
                  <View style={styles.publicProfileIntro}>
                    <Avatar uri={publicProfile.avatar_url} label={publicProfile.display_name || publicProfile.username} size={104} />
                    <Text style={styles.publicProfileName}>{publicProfile.display_name || publicProfile.username || 'WorldLink member'}</Text>
                    <Text style={styles.publicProfileHandle}>@{publicProfile.username || 'member'}</Text>
                    {!!publicProfile.bio && <Text style={styles.publicProfileBio}>{publicProfile.bio}</Text>}
                    <Text style={styles.publicProfileJoined}>
                      Joined WorldLink {publicProfile.created_at ? new Date(publicProfile.created_at).toLocaleDateString([], { month: 'long', year: 'numeric' }) : 'date unavailable'}
                    </Text>
                    <Text style={styles.publicProfilePostsLabel}>POSTS</Text>
                  </View>
                }
                renderItem={({ item }) => (
                  <View style={styles.publicPostTile}>
                    {item.media_url ? (
                      <Image source={{ uri: item.media_url }} style={styles.publicPostImage} resizeMode="cover" />
                    ) : (
                      <View style={styles.publicPostTextTile}><Text style={styles.publicPostCaption} numberOfLines={5}>{item.caption || item.body || 'Post'}</Text></View>
                    )}
                  </View>
                )}
                ListEmptyComponent={<Text style={styles.publicProfileEmpty}>No public posts yet.</Text>}
              />
            ) : (
              <Text style={styles.publicProfileEmpty}>Profile not available.</Text>
            )}
          </View>
        </Modal>

        <Modal
          visible={Boolean(callSession?.phase === 'ringing' || incomingCall)}
          transparent
          animationType="fade"
          onRequestClose={callSession?.phase === 'ringing' ? endCall : declineIncomingCall}
        >
          <View style={styles.callModalBackdrop}>
            <View style={styles.callModalCard}>
              <View style={styles.callModalIcon}>
                <Ionicons name={incomingCall?.callType === 'video' || callSession?.callType === 'video' ? 'videocam' : 'call'} size={34} color="#fff" />
              </View>
              <Text style={styles.callModalTitle}>
                {incomingCall ? (incomingCall.callType === 'video' ? 'Incoming video call' : 'Incoming voice call') : 'Calling…'}
              </Text>
              <Text style={styles.callModalName}>
                {incomingCall?.fromName || callSession?.peerName || 'WorldLink member'}
              </Text>
              <Text style={styles.callModalHint}>
                {incomingCall ? 'Accept only if you recognize and want to speak with this person.' : 'Waiting for the other person to answer.'}
              </Text>
              <View style={styles.callModalActions}>
                {incomingCall ? (
                  <>
                    <TouchableOpacity style={styles.callDeclineButton} onPress={declineIncomingCall}>
                      <Ionicons name="close" size={24} color="#fff" />
                      <Text style={styles.callModalButtonText}>Decline</Text>
                    </TouchableOpacity>
                    <TouchableOpacity style={[styles.callAcceptButton, !callChannelReady && { opacity: 0.55 }]} onPress={acceptIncomingCall} disabled={!callChannelReady}>
                      <Ionicons name="call" size={24} color="#fff" />
                      <Text style={styles.callModalButtonText}>{callChannelReady ? 'Accept' : 'Connecting…'}</Text>
                    </TouchableOpacity>
                  </>
                ) : (
                  <TouchableOpacity style={styles.callDeclineButton} onPress={endCall}>
                    <Ionicons name="close" size={24} color="#fff" />
                    <Text style={styles.callModalButtonText}>Cancel call</Text>
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </View>
        </Modal>
      </KeyboardAvoidingView>
    </SafeAreaWrapper>
  );
}

// Keeps content below the Android status bar
function AvatarWithStatus({ uri, label, size = 48, online = false }) {
  return (
    <View style={{ width: size, height: size }}>
      <Avatar uri={uri} label={label} size={size} />
      <View style={[
        styles.onlineDot,
        styles.avatarOnlineDot,
        { width: Math.max(11, size * 0.23), height: Math.max(11, size * 0.23), borderRadius: size },
        !online && styles.offlineDot,
      ]} />
    </View>
  );
}

function Avatar({ uri, label, size = 48 }) {
  const initials = (label || '?').trim().slice(0, 1).toUpperCase();
  return (
    <View style={[styles.avatarFrame, { width: size, height: size, borderRadius: size / 2 }]}>
      {uri ? (
        <Image source={{ uri }} style={{ width: size, height: size, borderRadius: size / 2 }} />
      ) : (
        <Text style={[styles.avatarText, { fontSize: Math.max(16, size * 0.38) }]}>{initials}</Text>
      )}
    </View>
  );
}

function SafeAreaWrapper({ children }) {
  return (
    <View style={styles.safeArea}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  callModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.72)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
  },
  callModalCard: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 24,
    backgroundColor: '#101827',
    padding: 25,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#2b3d59',
  },
  callModalIcon: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: '#287bff',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 17,
  },
  callModalTitle: { color: '#fff', fontSize: 21, fontWeight: '800' },
  callModalName: { color: '#dbeafe', fontSize: 16, marginTop: 7 },
  callModalHint: { color: '#aab7ca', fontSize: 12, textAlign: 'center', marginTop: 13, lineHeight: 18 },
  callModalActions: { flexDirection: 'row', justifyContent: 'center', gap: 16, marginTop: 24 },
  callDeclineButton: { minWidth: 112, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: '#dc3545', paddingVertical: 13, paddingHorizontal: 15, borderRadius: 14 },
  callAcceptButton: { minWidth: 112, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 7, backgroundColor: '#159b62', paddingVertical: 13, paddingHorizontal: 15, borderRadius: 14 },
  callModalButtonText: { color: '#fff', fontWeight: '800', fontSize: 13 },
  safeArea: {
    flex: 1,
    backgroundColor: '#000',
    paddingTop: Platform.OS === 'android' ? 25 : 0,
  },
  container: {
    flex: 1,
    backgroundColor: '#000',
  },
  center: {
    flex: 1,
    backgroundColor: '#000',
    justifyContent: 'center',
    alignItems: 'center',
  },
  muted: {
    color: '#999',
    marginTop: 8,
    fontSize: 13,
  },
  errorText: {
    color: '#fff',
    fontSize: 16,
  },
  topHeader: {
    height: 60,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 0.5,
    borderBottomColor: '#333',
  },
  title: {
    color: '#fff',
    fontSize: 25,
    fontWeight: 'bold',
  },
  socialSection: { marginTop: 2, marginBottom: 4 },
  socialSectionHeading: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingRight: 18 },
  socialSeeAll: { color: '#8c9cff', fontSize: 12, fontWeight: '700' },
  socialRail: { paddingHorizontal: 12, paddingTop: 5, paddingBottom: 12, alignItems: 'flex-start' },
  noteRailItem: { width: 92, alignItems: 'center', marginRight: 5 },
  noteBubble: { minHeight: 42, maxWidth: 88, paddingHorizontal: 8, paddingVertical: 7, borderRadius: 13, backgroundColor: '#292932', justifyContent: 'center', marginBottom: -5, zIndex: 1, borderWidth: 1, borderColor: '#3a3a46' },
  noteBubbleText: { color: '#f2f2f7', fontSize: 10, textAlign: 'center', lineHeight: 13 },
  noteAvatarWrap: { position: 'relative' },
  noteAddBadge: { position: 'absolute', right: -1, bottom: -1, width: 19, height: 19, borderRadius: 10, backgroundColor: '#287BFF', borderWidth: 2, borderColor: '#000', alignItems: 'center', justifyContent: 'center' },
  storyRailItem: { width: 76, alignItems: 'center', marginRight: 7 },
  storyRing: { width: 66, height: 66, borderRadius: 33, borderWidth: 2, borderColor: '#D62976', padding: 3, alignItems: 'center', justifyContent: 'center' },
  storyAddBadge: { position: 'absolute', right: -1, bottom: -1, width: 21, height: 21, borderRadius: 11, backgroundColor: '#287BFF', borderWidth: 2, borderColor: '#000', alignItems: 'center', justifyContent: 'center' },
  socialName: { color: '#eee', fontSize: 11, marginTop: 7, maxWidth: 84, textAlign: 'center' },
  searchContainer: {
    margin: 14,
    paddingHorizontal: 14,
    height: 45,
    borderRadius: 12,
    backgroundColor: '#1c1c1e',
    flexDirection: 'row',
    alignItems: 'center',
  },
  searchInput: {
    flex: 1,
    marginLeft: 10,
    color: '#fff',
    fontSize: 15,
  },
  sectionTitle: {
    color: '#aaa',
    fontWeight: '600',
    marginHorizontal: 16,
    marginVertical: 12,
    fontSize: 14,
  },
  searchResults: {
    maxHeight: 230,
  },
  userRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 12,
    marginHorizontal: 10,
  },
  avatar: {
    height: 52,
    width: 52,
    borderRadius: 26,
    backgroundColor: '#303030',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerAvatar: {
    height: 40,
    width: 40,
    borderRadius: 20,
    backgroundColor: '#303030',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12,
  },
  avatarText: {
    color: '#fff',
    fontSize: 20,
    fontWeight: 'bold',
  },
  username: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 15,
  },
  conversationRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 13,
    borderBottomWidth: 0.5,
    borderBottomColor: '#222',
  },
  conversationInfo: {
    flex: 1,
    marginLeft: 12,
  },
  lastMessage: {
    color: '#999',
    fontSize: 13,
    marginTop: 5,
  },
  empty: {
    alignItems: 'center',
    marginTop: 80,
    padding: 20,
  },
  emptyTitle: {
    color: '#fff',
    fontSize: 18,
    fontWeight: '600',
    marginTop: 15,
  },
  publicProfileScreen: { flex: 1, backgroundColor: '#000', paddingTop: Platform.OS === 'android' ? 28 : 48 },
  publicProfileHeader: { height: 54, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, borderBottomWidth: 0.5, borderBottomColor: '#292929' },
  publicProfileTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },
  publicProfileIntro: { alignItems: 'center', paddingVertical: 25, paddingHorizontal: 18 },
  publicProfileName: { color: '#fff', fontSize: 20, fontWeight: '800', marginTop: 12 },
  publicProfileHandle: { color: '#aaa', fontSize: 14, marginTop: 4 },
  publicProfileBio: { color: '#eee', textAlign: 'center', marginTop: 12, lineHeight: 20 },
  publicProfileJoined: { color: '#999', fontSize: 12, marginTop: 10 },
  publicProfilePostsLabel: { color: '#fff', fontWeight: '800', marginTop: 22, alignSelf: 'flex-start' },
  publicProfileEmpty: { color: '#999', textAlign: 'center', padding: 28, width: '100%' },
  publicPostTile: { width: '33.333%', aspectRatio: 1, padding: 1 },
  publicPostImage: { width: '100%', height: '100%', backgroundColor: '#222' },
  publicPostTextTile: { flex: 1, backgroundColor: '#171717', padding: 7, justifyContent: 'center' },
  publicPostCaption: { color: '#eee', fontSize: 10 },
  chatHeader: {
    height: 62,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderBottomWidth: 0.5,
    borderBottomColor: '#333',
  },
  backButton: {
    marginRight: 14,
  },
  headerName: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 17,
  },
  messageList: {
    padding: 12,
    flexGrow: 1,
  },
  messageRow: {
    flexDirection: 'row',
    marginVertical: 5,
  },
  myRow: {
    justifyContent: 'flex-end',
  },
  theirRow: {
    justifyContent: 'flex-start',
  },
  bubble: {
    maxWidth: '82%',
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 17,
  },
  myBubble: {
    backgroundColor: '#3797F0',
    borderBottomRightRadius: 4,
  },
  theirBubble: {
    backgroundColor: '#262626',
    borderBottomLeftRadius: 4,
  },
  messageText: {
    color: '#fff',
    fontSize: 15,
  },
  timeText: {
    color: '#aaa',
    fontSize: 10,
    marginTop: 5,
    alignSelf: 'flex-end',
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 10,
    borderTopWidth: 0.5,
    borderTopColor: '#333',
  },
  messageInput: {
    flex: 1,
    maxHeight: 110,
    minHeight: 43,
    backgroundColor: '#202020',
    borderRadius: 22,
    paddingHorizontal: 16,
    paddingVertical: 10,
    color: '#fff',
    fontSize: 15,
  },
  sendButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#287BFF',
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 1,
  },
  disabledButton: {
    opacity: 0.45,
  },
  onlineDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: '#35D16D' },
  offlineDot: { backgroundColor: '#707780' },
  avatarOnlineDot: { position: 'absolute', right: -1, bottom: -1, borderWidth: 2, borderColor: '#000' },
  chatPresenceLine: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  avatarFrame: {
    backgroundColor: '#2c2c32',
    borderWidth: 1,
    borderColor: '#444',
    justifyContent: 'center',
    alignItems: 'center',
    overflow: 'hidden',
  },
  chatHeader: {
    height: 66,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderBottomWidth: 0.5,
    borderBottomColor: '#292929',
    backgroundColor: '#000',
  },
  chatHeaderText: {
    flex: 1,
    marginLeft: 10,
  },
  headerName: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 16,
  },
  headerHandle: {
    color: '#aaa',
    fontSize: 12,
    marginTop: 2,
  },
  headerAction: {
    width: 38,
    height: 42,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 5,
  },
  profileIntro: {
    alignItems: 'center',
    paddingTop: 28,
    paddingBottom: 16,
  },
  profileDisplayName: {
    color: '#fff',
    fontSize: 19,
    fontWeight: '700',
    marginTop: 16,
  },
  profileUsername: {
    color: '#aaa',
    fontSize: 14,
    marginTop: 5,
  },
  profileJoined: {
    color: '#aaa',
    fontSize: 13,
    marginTop: 8,
  },
  profileActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    marginTop: 22,
    paddingHorizontal: 12,
  },
  profileAction: {
    alignItems: 'center',
    justifyContent: 'center',
    minWidth: 82,
    paddingVertical: 8,
  },
  profileActionText: {
    color: '#fff',
    fontSize: 12,
    fontWeight: '600',
    marginTop: 7,
  },
  dayDivider: {
    width: '100%',
    alignItems: 'center',
    marginVertical: 18,
  },
  dayDividerText: {
    color: '#888',
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  inputContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderTopWidth: 0.5,
    borderTopColor: '#292f3a',
    backgroundColor: '#080D20',
    gap: 7,
  },
  composerCamera: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#263B60',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 1,
  },
  composerIcon: {
    width: 31,
    height: 42,
    justifyContent: 'center',
    alignItems: 'center',
    marginLeft: 5,
  },
  messageImage: {
    width: 220,
    height: 190,
    borderRadius: 13,
    marginBottom: 5,
    backgroundColor: '#303038',
  },
  voiceMessage: {
    minWidth: 165,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 5,
  },
  messageInput: {
    flex: 1,
    maxHeight: 112,
    minHeight: 46,
    backgroundColor: '#17233A',
    borderRadius: 23,
    borderWidth: 1,
    borderColor: '#31476B',
    paddingHorizontal: 16,
    paddingVertical: 10,
    color: '#fff',
    fontSize: 15,
  },
});
