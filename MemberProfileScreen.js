import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, Image, TouchableOpacity, ActivityIndicator, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { supabase } from './supabase';

export default function MemberProfileScreen({ userId, navigation }) {
  const [profile, setProfile] = useState(null);
  const [posts, setPosts] = useState([]);
  const [counts, setCounts] = useState({ followers: 0, following: 0 });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    const load = async () => {
      if (!userId) { setLoading(false); return; }
      setLoading(true);
      try {
        const [profileResult, postsResult, followersResult, followingResult] = await Promise.all([
          supabase.from('profiles').select('id,display_name,username,avatar_url,bio,website,pronouns,gender').eq('id', userId).maybeSingle(),
          supabase.from('posts').select('id,caption,body,media_url,media_type,created_at').or(`author_id.eq.${userId},user_id.eq.${userId}`).order('created_at', { ascending: false }).limit(30),
          supabase.from('follows').select('follower_id', { count: 'exact', head: true }).eq('following_id', userId),
          supabase.from('follows').select('following_id', { count: 'exact', head: true }).eq('follower_id', userId),
        ]);
        if (profileResult.error) throw profileResult.error;
        if (postsResult.error) throw postsResult.error;
        if (active) {
          setProfile(profileResult.data || null);
          setPosts(postsResult.data || []);
          setCounts({ followers: followersResult.count || 0, following: followingResult.count || 0 });
        }
      } catch (error) {
        console.log('Member profile loading error:', error.message);
      } finally {
        if (active) setLoading(false);
      }
    };
    load();
    return () => { active = false; };
  }, [userId]);

  if (loading) return <View style={styles.center}><ActivityIndicator size="large" color="#9B7CFF" /></View>;
  if (!profile) return <View style={styles.center}><Text style={styles.muted}>This member profile is unavailable.</Text><TouchableOpacity onPress={() => navigation?.goBack?.()}><Text style={styles.link}>Go back</Text></TouchableOpacity></View>;

  const displayName = profile.display_name || profile.username || 'WorldLink Member';
  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation?.goBack?.()} style={styles.back}><Ionicons name="arrow-back" size={25} color="#fff" /></TouchableOpacity>
        <Text style={styles.heading}>Member profile</Text>
        <View style={{ width: 32 }} />
      </View>
      <ScrollView>
        <View style={styles.profile}>
          {profile.avatar_url ? <Image source={{ uri: profile.avatar_url }} style={styles.avatar} /> : <View style={[styles.avatar, styles.avatarFallback]}><Ionicons name="person" size={40} color="#fff" /></View>}
          <Text style={styles.name}>{displayName}</Text>
          {!!profile.username && <Text style={styles.username}>@{profile.username}</Text>}
          <View style={styles.stats}>
            <View style={styles.stat}><Text style={styles.statNumber}>{posts.length}</Text><Text style={styles.muted}>Posts</Text></View>
            <View style={styles.stat}><Text style={styles.statNumber}>{counts.followers}</Text><Text style={styles.muted}>Followers</Text></View>
            <View style={styles.stat}><Text style={styles.statNumber}>{counts.following}</Text><Text style={styles.muted}>Following</Text></View>
          </View>
          {!!profile.bio && <Text style={styles.bio}>{profile.bio}</Text>}
          {!!profile.pronouns && <Text style={styles.detail}>Pronouns: {profile.pronouns}</Text>}
          {!!profile.gender && <Text style={styles.detail}>Gender: {profile.gender}</Text>}
          {!!profile.website && <Text style={styles.link}>{profile.website}</Text>}
        </View>
        <Text style={styles.postsTitle}>Posts</Text>
        {posts.length ? posts.map(post => (
          <View key={post.id} style={styles.post}>
            {!!post.media_url && <Image source={{ uri: post.media_url }} style={styles.postImage} />}
            {!!(post.body || post.caption) && <Text style={styles.postText}>{post.body || post.caption}</Text>}
          </View>
        )) : <Text style={styles.mutedEmpty}>No posts shared yet.</Text>}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#080D20' },
  center: { flex: 1, backgroundColor: '#080D20', alignItems: 'center', justifyContent: 'center', gap: 14 },
  header: { height: 56, paddingHorizontal: 15, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#263455' },
  back: { width: 32 },
  heading: { color: '#fff', fontSize: 18, fontWeight: '800' },
  profile: { alignItems: 'center', padding: 22, borderBottomWidth: 1, borderBottomColor: '#263455' },
  avatar: { width: 104, height: 104, borderRadius: 52, borderWidth: 2, borderColor: '#9B7CFF' },
  avatarFallback: { backgroundColor: '#30284B', alignItems: 'center', justifyContent: 'center' },
  name: { color: '#fff', fontSize: 21, fontWeight: '900', marginTop: 12 },
  username: { color: '#9BA8C7', marginTop: 4 },
  stats: { flexDirection: 'row', width: '100%', justifyContent: 'space-around', marginTop: 22 },
  stat: { alignItems: 'center', gap: 4 },
  statNumber: { color: '#fff', fontSize: 18, fontWeight: '900' },
  muted: { color: '#9BA8C7', fontSize: 13 },
  bio: { color: '#fff', textAlign: 'center', marginTop: 18, lineHeight: 21 },
  detail: { color: '#C5BEDA', marginTop: 8 },
  link: { color: '#65A5FF', marginTop: 10, fontWeight: '700' },
  postsTitle: { color: '#fff', fontSize: 17, fontWeight: '900', padding: 16 },
  post: { marginHorizontal: 12, marginBottom: 14, backgroundColor: '#151F3D', borderRadius: 12, overflow: 'hidden' },
  postImage: { width: '100%', aspectRatio: 0.9, backgroundColor: '#111A33' },
  postText: { color: '#fff', padding: 12, lineHeight: 20 },
  mutedEmpty: { color: '#9BA8C7', textAlign: 'center', padding: 28 },
});
