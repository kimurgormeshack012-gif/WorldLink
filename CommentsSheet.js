import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  View,
  Image,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LocalizedText as Text } from './translations';
import { supabase } from './supabase';

const QUICK_REACTIONS = ['❤️', '🙌', '🔥', '👏', '😢', '😍', '😮', '😂'];

export default function CommentsSheet({ visible, targetType, targetId, userId, onClose }) {
  const [comments, setComments] = useState([]);
  const [reactions, setReactions] = useState([]);
  const [profiles, setProfiles] = useState({});
  const [currentProfile, setCurrentProfile] = useState(null);
  const [body, setBody] = useState('');
  const [replyTarget, setReplyTarget] = useState(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [successMessage, setSuccessMessage] = useState('');

  const isReel = targetType === 'reel';
  const table = isReel ? 'reel_comments' : 'comments';
  const reactionKey = isReel ? 'reel_comment_id' : 'comment_id';

  const loadComments = useCallback(async () => {
    if (!visible || !targetId) return;
    setLoading(true);
    try {
      let query = supabase.from(table).select('id,user_id,body,created_at,reply_to_comment_id');
      query = query.eq(isReel ? 'reel_id' : 'post_id', targetId);
      const { data, error } = await query.order('created_at', { ascending: true });
      if (error) throw error;
      const rows = data || [];
      setComments(rows);
      const ids = [...new Set([...rows.map(row => row.user_id), userId].filter(Boolean))];
      if (ids.length) {
        const { data: people, error: peopleError } = await supabase
          .from('profiles').select('id,display_name,username,avatar_url').in('id', ids);
        if (peopleError) throw peopleError;
        setProfiles(Object.fromEntries((people || []).map(person => [person.id, person])));
        setCurrentProfile((people || []).find(person => person.id === userId) || null);
      } else {
        setProfiles({});
        setCurrentProfile(null);
      }
      const commentIds = rows.map(row => row.id);
      if (commentIds.length) {
        const { data: votes, error: votesError } = await supabase
          .from('worldlink_comment_reactions')
          .select('id,user_id,reaction_type,comment_id,reel_comment_id')
          .in(reactionKey, commentIds);
        if (votesError) throw votesError;
        setReactions(votes || []);
      } else {
        setReactions([]);
      }
    } catch (error) {
      setSuccessMessage('');
      console.log('WorldLink comments:', error.message);
    } finally {
      setLoading(false);
    }
  }, [visible, targetId, table, isReel, reactionKey, userId]);

  useEffect(() => { loadComments(); }, [loadComments]);

  useEffect(() => {
    if (!successMessage) return undefined;
    const timer = setTimeout(() => setSuccessMessage(''), 2200);
    return () => clearTimeout(timer);
  }, [successMessage]);

  const sendComment = async () => {
    const text = body.trim();
    if (!text || !userId || !targetId || sending) return;
    setSending(true);
    try {
      const payload = {
        user_id: userId,
        body: text,
        reply_to_comment_id: replyTarget?.id || null,
        ...(isReel ? { reel_id: targetId } : { post_id: targetId }),
      };
      const { error } = await supabase.from(table).insert(payload);
      if (error) throw error;
      setBody('');
      setReplyTarget(null);
      setSuccessMessage(replyTarget ? 'Your reply was posted successfully.' : 'Your comment was posted successfully.');
      await loadComments();
    } catch (error) {
      setSuccessMessage('');
      console.log('WorldLink comment send:', error.message);
    } finally {
      setSending(false);
    }
  };

  const toggleReaction = async (comment, type) => {
    if (!userId) return;
    try {
      const existing = reactions.find(item => item[reactionKey] === comment.id && item.user_id === userId);
      if (existing?.reaction_type === type) {
        const { error } = await supabase.from('worldlink_comment_reactions').delete().eq('id', existing.id).eq('user_id', userId);
        if (error) throw error;
      } else if (existing) {
        const { error } = await supabase.from('worldlink_comment_reactions').update({ reaction_type: type }).eq('id', existing.id).eq('user_id', userId);
        if (error) throw error;
      } else {
        const { error } = await supabase.from('worldlink_comment_reactions').insert({
          [reactionKey]: comment.id,
          user_id: userId,
          reaction_type: type,
        });
        if (error) throw error;
      }
      await loadComments();
    } catch (error) {
      console.log('WorldLink comment reaction:', error.message);
    }
  };

  const countFor = (commentId, type) => reactions.filter(item => item[reactionKey] === commentId && item.reaction_type === type).length;
  const mine = (commentId) => reactions.find(item => item[reactionKey] === commentId && item.user_id === userId)?.reaction_type;
  const timeAgo = (date) => {
    const minutes = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 60000));
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return minutes + 'm';
    if (minutes < 1440) return Math.floor(minutes / 60) + 'h';
    return Math.floor(minutes / 1440) + 'd';
  };

  const addQuickReaction = (emoji) => setBody(value => value + emoji);

  const renderComment = (comment, nested = false) => {
    const profile = profiles[comment.user_id] || {};
    const displayName = comment.user_id === userId
      ? (profile.username ? '@' + profile.username : 'You')
      : (profile.username ? profile.username : (profile.display_name || 'WorldLink member'));
    const liked = mine(comment.id) === 'like';
    return (
      <View key={comment.id} style={[styles.commentRow, nested && styles.nestedComment]}>
        {profile.avatar_url
          ? <Image source={{ uri: profile.avatar_url }} style={styles.avatarImage} />
          : <View style={styles.avatar}><Ionicons name="person" size={19} color="#FFFFFF" /></View>}
        <View style={styles.commentContent}>
          <View style={styles.authorLine}>
            <Text style={styles.author}>{displayName}</Text>
            <Text style={styles.time}>{timeAgo(comment.created_at)}</Text>
          </View>
          <Text style={styles.body}>{comment.body}</Text>
          <View style={styles.commentActions}>
            <TouchableOpacity onPress={() => { setReplyTarget(comment); setBody(''); }}>
              <Text style={styles.replyText}>Reply</Text>
            </TouchableOpacity>
            {!!countFor(comment.id, 'like') && <Text style={styles.reactionCount}>{countFor(comment.id, 'like')}</Text>}
          </View>
          {comments.filter(child => child.reply_to_comment_id === comment.id).map(child => renderComment(child, true))}
        </View>
        <TouchableOpacity
          onPress={() => toggleReaction(comment, 'like')}
          style={styles.heartButton}
          accessibilityRole="button"
          accessibilityLabel={liked ? 'Unlike comment' : 'Like comment'}
        >
          <Ionicons name={liked ? 'heart' : 'heart-outline'} size={25} color={liked ? '#FF426F' : '#A8AAB2'} />
        </TouchableOpacity>
      </View>
    );
  };

  const topLevel = comments.filter(comment => !comment.reply_to_comment_id);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.sheet}>
          <View style={styles.dragHandle} />
          <View style={styles.header}>
            <Text style={styles.title}>Comments</Text>
          </View>
          {successMessage ? (
            <View style={styles.successBanner}>
              <Ionicons name="checkmark-circle" size={17} color="#49D6B0" />
              <Text style={styles.successText}>{successMessage}</Text>
            </View>
          ) : null}
          <ScrollView style={styles.list} contentContainerStyle={styles.listContent} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
            {loading ? <ActivityIndicator color="#FFFFFF" style={{ marginTop: 32 }} /> :
              topLevel.length ? topLevel.map(comment => renderComment(comment)) :
                <View style={styles.empty}>
                  <Ionicons name="chatbubbles-outline" size={35} color="#8F929A" />
                  <Text style={styles.emptyTitle}>Start the conversation</Text>
                  <Text style={styles.emptyText}>Be the first to share a comment.</Text>
                </View>}
          </ScrollView>
          {replyTarget ? (
            <View style={styles.replying}>
              <Text style={styles.replyingText}>Replying to {profiles[replyTarget.user_id]?.username || 'member'}</Text>
              <TouchableOpacity onPress={() => setReplyTarget(null)}><Ionicons name="close" size={18} color="#FFFFFF" /></TouchableOpacity>
            </View>
          ) : null}
          <View style={styles.composerArea}>
            <View style={styles.quickReactions}>
              {QUICK_REACTIONS.map(emoji => (
                <TouchableOpacity key={emoji} onPress={() => addQuickReaction(emoji)} style={styles.quickReaction}>
                  <Text style={styles.quickEmoji}>{emoji}</Text>
                </TouchableOpacity>
              ))}
            </View>
            <View style={styles.composer}>
              {currentProfile?.avatar_url
                ? <Image source={{ uri: currentProfile.avatar_url }} style={styles.currentAvatarImage} />
                : <View style={styles.currentAvatar}><Ionicons name="person" size={18} color="#FFFFFF" /></View>}
              <View style={styles.inputWrap}>
                <TextInput
                  style={styles.input}
                  placeholder={replyTarget ? 'Write a reply...' : 'Add a comment'}
                  placeholderTextColor="#A5A7AF"
                  value={body}
                  onChangeText={setBody}
                  maxLength={2000}
                  multiline
                />
                <TouchableOpacity style={styles.stickerButton} onPress={() => addQuickReaction('😊')} accessibilityLabel="Add emoji">
                  <Ionicons name="happy-outline" size={25} color="#F0F1F4" />
                </TouchableOpacity>
                {!!body.trim() && (
                  <TouchableOpacity style={styles.sendButton} onPress={sendComment} disabled={sending}>
                    {sending ? <ActivityIndicator color="#FFFFFF" size="small" /> : <Ionicons name="send" size={18} color="#FFFFFF" />}
                  </TouchableOpacity>
                )}
              </View>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.56)' },
  sheet: {
    height: '67%',
    backgroundColor: '#181B1E',
    borderTopLeftRadius: 34,
    borderTopRightRadius: 34,
    paddingTop: 12,
    paddingHorizontal: 20,
    paddingBottom: Platform.OS === 'android' ? 13 : 20,
    borderTopWidth: 1,
    borderColor: '#25292D',
  },
  dragHandle: { width: 58, height: 4, borderRadius: 3, backgroundColor: '#A7A9AD', alignSelf: 'center', marginBottom: 18 },
  header: { alignItems: 'center', justifyContent: 'center', paddingBottom: 17 },
  title: { color: '#F7F7F8', fontSize: 19, fontWeight: '700' },
  successBanner: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: '#17352F', padding: 8, borderRadius: 10, marginBottom: 8 },
  successText: { color: '#D9FFF4', fontSize: 11, fontWeight: '600', flex: 1 },
  list: { flex: 1 },
  listContent: { paddingTop: 5, paddingBottom: 16 },
  empty: { alignItems: 'center', justifyContent: 'center', padding: 30, marginTop: 24 },
  emptyTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '700', marginTop: 12 },
  emptyText: { color: '#A5A7AF', textAlign: 'center', fontSize: 12, marginTop: 6 },
  commentRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, paddingVertical: 13 },
  nestedComment: { marginTop: 8, marginLeft: 3, paddingLeft: 8, borderLeftWidth: 1, borderColor: '#45494E' },
  avatarImage: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#30343A' },
  avatar: { width: 44, height: 44, borderRadius: 22, backgroundColor: '#30343A', alignItems: 'center', justifyContent: 'center' },
  commentContent: { flex: 1, paddingTop: 0 },
  authorLine: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 7 },
  author: { color: '#F4F4F5', fontSize: 14, fontWeight: '700' },
  time: { color: '#9DA0A6', fontSize: 13 },
  body: { color: '#ECEDEF', fontSize: 16, lineHeight: 21, fontWeight: '400' },
  commentActions: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingTop: 8 },
  replyText: { color: '#A4A7AD', fontSize: 13, fontWeight: '600' },
  reactionCount: { color: '#A4A7AD', fontSize: 12 },
  heartButton: { width: 34, minHeight: 40, alignItems: 'center', justifyContent: 'center', marginLeft: 2, marginTop: 16 },
  replying: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#292D32', borderRadius: 10, paddingHorizontal: 11, paddingVertical: 8, marginTop: 7 },
  replyingText: { color: '#D5D7DC', fontSize: 11, fontWeight: '700' },
  composerArea: { marginHorizontal: -20, borderTopWidth: 1, borderColor: '#2A2E32', paddingTop: 9, paddingHorizontal: 20 },
  quickReactions: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 2, paddingBottom: 12 },
  quickReaction: { minWidth: 31, minHeight: 38, alignItems: 'center', justifyContent: 'center' },
  quickEmoji: { fontSize: 29 },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingBottom: 2 },
  currentAvatar: { width: 43, height: 43, borderRadius: 22, backgroundColor: '#765A35', alignItems: 'center', justifyContent: 'center' },
  currentAvatarImage: { width: 43, height: 43, borderRadius: 22, backgroundColor: '#30343A' },
  inputWrap: { flex: 1, minHeight: 54, borderRadius: 29, borderWidth: 1.5, borderColor: '#3B4046', flexDirection: 'row', alignItems: 'center', paddingLeft: 17, paddingRight: 9, backgroundColor: '#181B1E' },
  input: { flex: 1, minHeight: 48, maxHeight: 88, color: '#FFFFFF', fontSize: 16, paddingVertical: 9, textAlignVertical: 'center' },
  stickerButton: { width: 36, height: 40, alignItems: 'center', justifyContent: 'center' },
  sendButton: { width: 32, height: 36, alignItems: 'center', justifyContent: 'center' },
});
