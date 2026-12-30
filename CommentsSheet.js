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
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LocalizedText as Text } from './translations';
import { supabase } from './supabase';

export default function CommentsSheet({ visible, targetType, targetId, userId, onClose }) {
  const [comments, setComments] = useState([]);
  const [reactions, setReactions] = useState([]);
  const [profiles, setProfiles] = useState({});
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
      const ids = [...new Set(rows.map(row => row.user_id).filter(Boolean))];
      if (ids.length) {
        const { data: people, error: peopleError } = await supabase
          .from('profiles').select('id,display_name,username,avatar_url').in('id', ids);
        if (peopleError) throw peopleError;
        setProfiles(Object.fromEntries((people || []).map(person => [person.id, person])));
      } else {
        setProfiles({});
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
  }, [visible, targetId, table, isReel, reactionKey]);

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
      setSuccessMessage(type === 'like' ? 'Reaction updated.' : 'Feedback updated.');
      await loadComments();
    } catch (error) {
      setSuccessMessage('');
      console.log('WorldLink comment reaction:', error.message);
    }
  };

  const countFor = (commentId, type) => reactions.filter(item => item[reactionKey] === commentId && item.reaction_type === type).length;
  const mine = (commentId) => reactions.find(item => item[reactionKey] === commentId && item.user_id === userId)?.reaction_type;
  const timeAgo = (date) => {
    const minutes = Math.max(0, Math.floor((Date.now() - new Date(date).getTime()) / 60000));
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return minutes + 'm ago';
    if (minutes < 1440) return Math.floor(minutes / 60) + 'h ago';
    return new Date(date).toLocaleDateString();
  };

  const renderComment = (comment, nested = false) => {
    const profile = profiles[comment.user_id] || {};
    const displayName = comment.user_id === userId ? 'You' : (profile.display_name || (profile.username ? '@' + profile.username : 'WorldLink member'));
    const reaction = mine(comment.id);
    return (
      <View key={comment.id} style={[styles.commentRow, nested && styles.nestedComment]}>
        <View style={styles.avatar}>
          <Ionicons name="person" size={15} color="#FFFFFF" />
        </View>
        <View style={styles.commentContent}>
          <View style={styles.commentBubble}>
            <Text style={styles.author}>{displayName}</Text>
            <Text style={styles.body}>{comment.body}</Text>
          </View>
          <View style={styles.commentActions}>
            <Text style={styles.time}>{timeAgo(comment.created_at)}</Text>
            <TouchableOpacity onPress={() => toggleReaction(comment, 'like')} style={styles.action}>
              <Ionicons name={reaction === 'like' ? 'thumbs-up' : 'thumbs-up-outline'} size={15} color={reaction === 'like' ? '#8D70FF' : '#A9A5B8'} />
              <Text style={[styles.actionText, reaction === 'like' && styles.activeText]}>{countFor(comment.id, 'like') || 'Like'}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => { setReplyTarget(comment); setBody(''); }} style={styles.action}>
              <Ionicons name="return-down-forward-outline" size={15} color="#A9A5B8" />
              <Text style={styles.actionText}>Reply</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => toggleReaction(comment, 'dislike')} style={styles.action}>
              <Ionicons name={reaction === 'dislike' ? 'thumbs-down' : 'thumbs-down-outline'} size={15} color={reaction === 'dislike' ? '#FF7188' : '#A9A5B8'} />
              <Text style={[styles.actionText, reaction === 'dislike' && styles.dislikeText]}>{countFor(comment.id, 'dislike') || 'Dislike'}</Text>
            </TouchableOpacity>
          </View>
          {comments.filter(child => child.reply_to_comment_id === comment.id).map(child => renderComment(child, true))}
        </View>
      </View>
    );
  };

  const topLevel = comments.filter(comment => !comment.reply_to_comment_id);

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView style={styles.backdrop} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <View>
              <Text style={styles.title}>Comments</Text>
              <Text style={styles.subtitle}>{comments.length} contributions to the conversation</Text>
            </View>
            <TouchableOpacity onPress={onClose} style={styles.closeButton}>
              <Ionicons name="close" size={23} color="#FFFFFF" />
            </TouchableOpacity>
          </View>
          {successMessage ? (
            <View style={styles.successBanner}>
              <Ionicons name="checkmark-circle" size={19} color="#49D6B0" />
              <Text style={styles.successText}>{successMessage}</Text>
            </View>
          ) : null}
          <ScrollView style={styles.list} keyboardShouldPersistTaps="handled">
            {loading ? <ActivityIndicator color="#9B7CFF" style={{ marginTop: 32 }} /> :
              topLevel.length ? topLevel.map(comment => renderComment(comment)) :
                <View style={styles.empty}>
                  <Ionicons name="chatbubbles-outline" size={35} color="#8F86AA" />
                  <Text style={styles.emptyTitle}>Start the conversation</Text>
                  <Text style={styles.emptyText}>Be the first to share a thoughtful comment.</Text>
                </View>}
          </ScrollView>
          {replyTarget ? (
            <View style={styles.replying}>
              <Text style={styles.replyingText}>Replying to {profiles[replyTarget.user_id]?.username || 'member'}</Text>
              <TouchableOpacity onPress={() => setReplyTarget(null)}><Ionicons name="close" size={18} color="#FFFFFF" /></TouchableOpacity>
            </View>
          ) : null}
          <View style={styles.composer}>
            <TextInput
              style={styles.input}
              placeholder={replyTarget ? 'Write your reply...' : 'Write a comment...'}
              placeholderTextColor="#938BA8"
              value={body}
              onChangeText={setBody}
              maxLength={2000}
              multiline
            />
            <TouchableOpacity style={[styles.send, (!body.trim() || sending) && styles.disabled]} onPress={sendComment} disabled={!body.trim() || sending}>
              {sending ? <ActivityIndicator color="#FFFFFF" /> : <Ionicons name="send" size={19} color="#FFFFFF" />}
            </TouchableOpacity>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.68)' },
  sheet: { height: '78%', backgroundColor: '#11152A', borderTopLeftRadius: 25, borderTopRightRadius: 25, padding: 17, borderTopWidth: 1, borderColor: '#303653' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 14, borderBottomWidth: 1, borderColor: '#303653' },
  title: { color: '#FFFFFF', fontSize: 20, fontWeight: '900' },
  subtitle: { color: '#9DA6C0', fontSize: 11, marginTop: 4 },
  closeButton: { width: 37, height: 37, borderRadius: 19, backgroundColor: '#202945', alignItems: 'center', justifyContent: 'center' },
  successBanner: { flexDirection: 'row', alignItems: 'center', gap: 9, backgroundColor: '#12342F', borderColor: '#246A5A', borderWidth: 1, padding: 11, borderRadius: 12, marginTop: 12 },
  successText: { color: '#D9FFF4', fontSize: 12, fontWeight: '700', flex: 1 },
  list: { flex: 1, paddingTop: 12 },
  empty: { alignItems: 'center', justifyContent: 'center', padding: 30, marginTop: 24 },
  emptyTitle: { color: '#FFFFFF', fontSize: 16, fontWeight: '800', marginTop: 12 },
  emptyText: { color: '#9DA6C0', textAlign: 'center', fontSize: 12, marginTop: 6 },
  commentRow: { flexDirection: 'row', gap: 9, paddingVertical: 9 },
  nestedComment: { marginTop: 7, marginLeft: 5, paddingLeft: 9, borderLeftWidth: 1, borderColor: '#494267' },
  avatar: { width: 31, height: 31, borderRadius: 16, backgroundColor: '#5542A0', alignItems: 'center', justifyContent: 'center' },
  commentContent: { flex: 1 },
  commentBubble: { backgroundColor: '#1D2340', borderRadius: 13, paddingHorizontal: 12, paddingVertical: 9 },
  author: { color: '#FFFFFF', fontSize: 12, fontWeight: '800', marginBottom: 4 },
  body: { color: '#E9EAF4', fontSize: 13, lineHeight: 19 },
  commentActions: { flexDirection: 'row', alignItems: 'center', gap: 13, flexWrap: 'wrap', paddingHorizontal: 5, paddingTop: 7 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  actionText: { color: '#A9A5B8', fontSize: 10, fontWeight: '700' },
  activeText: { color: '#A58DFF' },
  dislikeText: { color: '#FF8799' },
  time: { color: '#818BA7', fontSize: 10 },
  replying: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#202945', borderRadius: 10, paddingHorizontal: 11, paddingVertical: 8, marginTop: 8 },
  replyingText: { color: '#D4C9FF', fontSize: 11, fontWeight: '700' },
  composer: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingTop: 12 },
  input: { flex: 1, minHeight: 44, maxHeight: 90, backgroundColor: '#202945', color: '#FFFFFF', borderRadius: 13, paddingHorizontal: 13, paddingVertical: 10, textAlignVertical: 'top' },
  send: { width: 44, height: 44, borderRadius: 13, backgroundColor: '#7653E8', alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.45 },
});
