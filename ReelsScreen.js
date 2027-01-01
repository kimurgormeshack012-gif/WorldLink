
import React, { useEffect, useState, useCallback } from 'react';

import {
  View,
  Text as NativeText,
  Dimensions,
  TouchableOpacity,
  TextInput as NativeTextInput,
  FlatList,
  StyleSheet,
  ActivityIndicator,
  Alert,
  StatusBar,
} from 'react-native';
import { LocalizedText as Text, LocalizedTextInput as TextInput } from './translations';

import { VideoView, useVideoPlayer } from 'expo-video';
import { useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import * as ImagePicker from 'expo-image-picker';
import * as FileSystem from 'expo-file-system/legacy';
import { decode } from 'base64-arraybuffer';
import { Ionicons } from '@expo/vector-icons';

import { supabase } from './supabase';
import CommentsSheet from './CommentsSheet';

const BUCKET = 'reels';

// The soundtrack control belongs to the reel video, so starting it also starts the reel.
function ReelVideo({ videoUrl, musicUrl, musicName, musicProvider }) {
  const [muted, setMuted] = useState(true);
  const player = useVideoPlayer(
    { uri: videoUrl },
    videoPlayer => {
      videoPlayer.loop = true;
      videoPlayer.muted = true;
    }
  );
  const soundtrackPlayer = useAudioPlayer(musicUrl || null);
  const soundtrackStatus = useAudioPlayerStatus(soundtrackPlayer);

  useEffect(() => () => {
    soundtrackPlayer.pause();
  }, [soundtrackPlayer]);

  const toggleSound = () => {
    if (musicUrl) {
      if (soundtrackStatus.playing) {
        soundtrackPlayer.pause();
      } else {
        player.muted = true;
        player.play();
        soundtrackPlayer.play();
      }
      return;
    }
    const nextMuted = !muted;
    setMuted(nextMuted);
    player.muted = nextMuted;
  };

  const soundtrackPlaying = !!musicUrl && soundtrackStatus.playing;
  const isMuted = musicUrl ? !soundtrackPlaying : muted;

  return (
    <View style={styles.videoFrame}>
      <VideoView
        player={player}
        style={styles.video}
        contentFit="cover"
        nativeControls
      />
      <TouchableOpacity
        style={styles.reelSoundButton}
        onPress={toggleSound}
        accessibilityRole="button"
        accessibilityLabel={musicUrl
          ? (soundtrackPlaying ? 'Pause reel soundtrack' : 'Play reel with soundtrack')
          : (muted ? 'Turn reel sound on' : 'Mute reel')}
      >
        <Ionicons
          name={musicUrl
            ? (soundtrackPlaying ? 'pause-circle' : 'musical-notes')
            : (isMuted ? 'volume-mute' : 'volume-high')}
          size={22}
          color="#fff"
        />
      </TouchableOpacity>
      {!!musicUrl && !!musicName && (
        <View style={{ position: 'absolute', left: 12, right: 56, bottom: 14, paddingHorizontal: 10, paddingVertical: 7, borderRadius: 10, backgroundColor: 'rgba(0,0,0,0.62)' }}>
          <Text numberOfLines={1} style={{ color: '#FFFFFF', fontSize: 11, fontWeight: '700' }}>♫ {musicProvider === 'itunes' ? 'Preview · ' : 'Original audio · '}{musicName}</Text>
        </View>
      )}
    </View>
  );
}

export default function ReelsScreen({ currentUserId, navigation }) {
  const [userId, setUserId] = useState(currentUserId || null);
  const [reels, setReels] = useState([]);
  const [caption, setCaption] = useState('');
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [commentsVisible, setCommentsVisible] = useState(false);
  const [selectedReel, setSelectedReel] = useState(null);
  const [pollResults, setPollResults] = useState({});
  const [pollBusy, setPollBusy] = useState({});

  // Get authenticated user
  useEffect(() => {
    let mounted = true;

    async function getUser() {
      const { data, error } = await supabase.auth.getUser();

      if (error) {
        console.log('User error:', error.message);
        return;
      }

      if (mounted && data.user) {
        setUserId(data.user.id);
      }
    }

    getUser();

    return () => {
      mounted = false;
    };
  }, []);

  // Load real reels from Supabase
  const loadReels = useCallback(async () => {
    try {
      const { data, error } = await supabase
        .from('reels')
        .select('*')
        .order('created_at', { ascending: false });

      if (error) throw error;

      const rows = data || [];
      const taggedIds = rows.flatMap(item => Array.isArray(item.editor_data?.taggedPeople)
        ? item.editor_data.taggedPeople.map(person => typeof person === 'string' ? null : person?.id)
        : []).filter(Boolean);
      const profileIds = [...new Set([...rows.map(item => item.user_id).filter(Boolean), ...taggedIds])];
      let profileMap = {};

      if (profileIds.length) {
        const { data: profiles, error: profileError } = await supabase
          .from('profiles')
          .select('id, display_name, username, avatar_url, created_at')
          .in('id', profileIds);

        if (profileError) throw profileError;
        profileMap = Object.fromEntries((profiles || []).map(profile => [profile.id, profile]));
      }

      const pollIds = rows.filter(item => item.editor_data?.pollQuestion && Array.isArray(item.editor_data?.pollOptions)).map(item => item.id);
      if (pollIds.length) {
        const { data: totalsRows, error: totalsError } = await supabase
          .from('reel_poll_totals')
          .select('reel_id, option_index, vote_count')
          .in('reel_id', pollIds);
        if (totalsError) {
          console.log('Poll totals unavailable:', totalsError.message);
        } else {
          const totals = {};
          (totalsRows || []).forEach(row => {
            if (!totals[row.reel_id]) totals[row.reel_id] = [0, 0];
            if (row.option_index === 0 || row.option_index === 1) totals[row.reel_id][row.option_index] = Number(row.vote_count) || 0;
          });
          setPollResults(totals);
        }
      } else {
        setPollResults({});
      }

      setReels(rows.map(item => ({
        ...item,
        author: profileMap[item.user_id] || null,
        taggedProfiles: Array.isArray(item.editor_data?.taggedPeople)
          ? item.editor_data.taggedPeople.map(person => {
              if (typeof person === 'string') return person;
              const profile = profileMap[person?.id] || person;
              return profile?.username || person?.username || profile?.display_name || person?.displayName || '';
            }).filter(Boolean)
          : [],
      })));
    } catch (error) {
      console.log('Reels loading error:', error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  // Initial loading and realtime updates
  useEffect(() => {
    loadReels();

    const channel = supabase
      .channel('worldlink-reels-feed')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'reels',
        },
        () => {
          loadReels();
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'reel_poll_totals',
        },
        () => {
          loadReels();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadReels]);

  // Pick and upload video
  const uploadReel = async () => {
    if (!userId) {
      Alert.alert('Login required', 'Please log in first.');
      return;
    }

    const permission =
      await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permission.granted) {
      Alert.alert(
        'Permission required',
        'Allow access to your videos.'
      );
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Videos,
      allowsEditing: false,
      quality: 1,
    });

    if (result.canceled || !result.assets?.length) return;

    const asset = result.assets[0];

    if (!asset.uri) return;

    try {
      setUploading(true);

      const extension =
        asset.fileName?.split('.').pop() ||
        asset.mimeType?.split('/').pop() ||
        'mp4';

      const filePath = `${userId}/${Date.now()}.${extension}`;

      // Read video as binary data
      const base64 = await FileSystem.readAsStringAsync(
        asset.uri,
        {
          encoding: FileSystem.EncodingType.Base64,
        }
      );

      const fileData = decode(base64);

      // Upload video to Supabase Storage
      const { error: uploadError } = await supabase.storage
        .from(BUCKET)
        .upload(filePath, fileData, {
          contentType: asset.mimeType || 'video/mp4',
          upsert: false,
        });

      if (uploadError) throw uploadError;

      const { data: publicData } = supabase.storage
        .from(BUCKET)
        .getPublicUrl(filePath);

      const videoUrl = publicData.publicUrl;

      // Save reel in Supabase database
      const { data, error: insertError } = await supabase
        .from('reels')
        .insert({
          user_id: userId,
          video_url: videoUrl,
          caption: caption.trim(),
        })
        .select()
        .single();

      if (insertError) throw insertError;

      setReels(previous => [data, ...previous]);
      setCaption('');

      Alert.alert(
        'Success',
        'Your reel has been published!'
      );

    } catch (error) {
      console.log('Upload error:', error);

      Alert.alert(
        'Upload failed',
        error.message || 'Could not upload your reel.'
      );
    } finally {
      setUploading(false);
    }
  };

  const handlePollVote = async (reel, optionIndex) => {
    if (!userId) {
      Alert.alert('Sign in required', 'Sign in to vote in this poll.');
      return;
    }
    if (pollBusy[reel.id]) return;
    const options = reel.editor_data?.pollOptions;
    if (!Array.isArray(options) || options.length !== 2) return;
    setPollBusy(current => ({ ...current, [reel.id]: true }));
    try {
      const { error: removeError } = await supabase
        .from('reel_poll_votes')
        .delete()
        .eq('reel_id', reel.id)
        .eq('voter_id', userId);
      if (removeError) throw removeError;

      const { error: insertError } = await supabase
        .from('reel_poll_votes')
        .insert({ reel_id: reel.id, voter_id: userId, option_index: optionIndex });
      if (insertError) throw insertError;

      const { data: totalsRows, error: countError } = await supabase
        .from('reel_poll_totals')
        .select('option_index, vote_count')
        .eq('reel_id', reel.id);
      if (countError) throw countError;
      const totals = [0, 0];
      (totalsRows || []).forEach(row => {
        if (row.option_index === 0 || row.option_index === 1) totals[row.option_index] = Number(row.vote_count) || 0;
      });
      setPollResults(current => ({ ...current, [reel.id]: totals }));
    } catch (error) {
      Alert.alert('Vote not saved', error?.message || 'Please try again.');
    } finally {
      setPollBusy(current => ({ ...current, [reel.id]: false }));
    }
  };

  // Full-screen reel card with Instagram-style overlay controls.
  const [likedReels, setLikedReels] = useState({});
  const [savedReels, setSavedReels] = useState({});
  const [followedCreators, setFollowedCreators] = useState({});
  const [friendsTab, setFriendsTab] = useState(false);

  const renderReel = ({ item }) => {
    const liked = !!likedReels[item.id];
    const saved = !!savedReels[item.id];
    const followed = !!followedCreators[item.user_id];
    const likeCount = Number(item.like_count || item.likes_count || 0) + (liked ? 1 : 0);
    const commentCount = Number(item.comment_count || item.comments_count || 0);
    const shareCount = Number(item.share_count || item.shares_count || 0);
    const shortCount = value => value >= 1000000 ? (value / 1000000).toFixed(1).replace('.0','') + 'M' : value >= 1000 ? (value / 1000).toFixed(value >= 10000 ? 0 : 1).replace('.0','') + 'K' : String(value);
    return (
      <View style={styles.reelPage}>
        <ReelVideo videoUrl={item.video_url} musicUrl={item.audio_url || item.music_preview_url || null} musicName={item.audio_name || item.music_title || item.music_artist || 'Reel soundtrack'} musicProvider={item.music_provider} />
        <View pointerEvents="box-none" style={styles.topOverlay}>
          <TouchableOpacity onPress={uploadReel} style={styles.topIconButton} accessibilityLabel="Create a reel">
            <Ionicons name="add" size={36} color="#fff" />
          </TouchableOpacity>
          <View style={styles.feedTabs}>
            <TouchableOpacity onPress={() => setFriendsTab(false)}><Text style={[styles.feedTabText, !friendsTab && styles.feedTabActive]}>Reels</Text></TouchableOpacity>
            <TouchableOpacity onPress={() => setFriendsTab(true)}><Text style={[styles.feedTabText, friendsTab && styles.feedTabActive]}>Friends</Text></TouchableOpacity>
            <View style={styles.friendAvatars}>
              {[0,1,2].map(n => <View key={n} style={[styles.friendAvatar, {marginLeft:n===0?0:-8}]}><Ionicons name="person" size={13} color="#fff"/></View>)}
            </View>
          </View>
          <TouchableOpacity onPress={() => Alert.alert('Reels preferences','Your Reels preferences are ready to customise.')} style={styles.topIconButton} accessibilityLabel="Reels preferences">
            <Ionicons name="options-outline" size={29} color="#fff" />
          </TouchableOpacity>
        </View>
        <View style={styles.rightActions}>
          <TouchableOpacity style={styles.actionItem} onPress={() => setLikedReels(v => ({...v,[item.id]:!v[item.id]}))}>
            <Ionicons name={liked ? 'heart' : 'heart-outline'} size={39} color={liked ? '#ff3040' : '#fff'} />
            <Text style={styles.actionCount}>{shortCount(likeCount)}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionItem} onPress={() => {setSelectedReel(item);setCommentsVisible(true);}}>
            <Ionicons name="chatbubble-outline" size={38} color="#fff" />
            <Text style={styles.actionCount}>{shortCount(commentCount)}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionItem} onPress={() => Alert.alert('Repost','Repost this reel to your WorldLink feed?',[{text:'Cancel',style:'cancel'},{text:'Repost',onPress:()=>Alert.alert('Repost','Repost action will be connected to your account.') }])}>
            <Ionicons name="repeat-outline" size={38} color="#fff" />
            <Text style={styles.actionCount}>{shortCount(shareCount)}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionItem} onPress={() => Alert.alert('Share reel','Choose how you want to share this reel.')}>
            <Ionicons name="paper-plane-outline" size={37} color="#fff" />
            <Text style={styles.actionCount}>{shortCount(Number(item.share_count || 0))}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionItem} onPress={() => setSavedReels(v => ({...v,[item.id]:!v[item.id]}))}>
            <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={37} color="#fff" />
            <Text style={styles.actionCount}>{saved ? 'Saved' : shortCount(Number(item.save_count || 0))}</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.actionItem} onPress={() => Alert.alert('More options','More reel options')}>
            <Ionicons name="menu-outline" size={35} color="#fff" />
          </TouchableOpacity>
        </View>
        <View style={styles.creatorOverlay}>
          <View style={styles.creatorIdentity}>
            <View style={styles.creatorAvatar}><Ionicons name="person" size={20} color="#fff"/></View>
            <Text numberOfLines={1} style={styles.creatorName}>{item.author?.username ? '@'+item.author.username : item.author?.display_name || 'worldlink.member'}</Text>
            <TouchableOpacity onPress={() => setFollowedCreators(v => ({...v,[item.user_id]:!v[item.user_id]}))} style={styles.followButton}>
              <Text style={styles.followText}>{followed ? 'Following' : 'Follow'}</Text>
            </TouchableOpacity>
          </View>
          {!!item.caption && <Text numberOfLines={3} style={styles.creatorCaption}>{item.caption}</Text>}
          {!!item.editor_data?.location && <Text style={styles.creatorMeta}><Ionicons name="location-outline" size={13} color="#fff"/> {item.editor_data.location}</Text>}
          {!!item.music_title && <Text style={styles.creatorMeta}>♫ {item.music_title}</Text>}
        </View>
      </View>
    );
  };

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" translucent backgroundColor="transparent" />
      {loading ? <ActivityIndicator size="large" color="#fff" style={{flex:1}} /> : (
        <FlatList
          data={friendsTab ? [] : reels}
          renderItem={renderReel}
          keyExtractor={item => String(item.id)}
          pagingEnabled
          snapToInterval={Dimensions.get('window').height - (StatusBar.currentHeight || 0) - 72}
          snapToAlignment="start"
          disableIntervalMomentum
          decelerationRate="fast"
          nestedScrollEnabled
          showsVerticalScrollIndicator={false}
          overScrollMode="never"
          contentContainerStyle={styles.feed}
          refreshing={loading}
          onRefresh={loadReels}
          ListEmptyComponent={<Text style={styles.empty}>{friendsTab ? 'Friends reels will appear here when people you follow share videos.' : 'No reels yet. Be the first to share a video!'}</Text>}
        />
      )}
      <View style={styles.bottomNavigation}>
        {[
          {name:'home-outline',label:'Home',tab:'Home'},
          {name:'play-circle',label:'Reels',tab:'Reels'},
          {name:'paper-plane-outline',label:'Messages',tab:'Messages'},
          {name:'search-outline',label:'Search',tab:'Discover'},
          {name:'person-circle-outline',label:'Profile',tab:'Profile'},
        ].map((nav,index) => (
          <TouchableOpacity key={nav.tab} style={styles.bottomNavItem} onPress={() => {
            if (nav.tab === 'Reels') return;
            if (navigation?.navigate) navigation.navigate(nav.tab);
            else Alert.alert('Navigation', nav.label);
          }}>
            <Ionicons name={nav.name} size={index===1?30:29} color="#fff" />
          </TouchableOpacity>
        ))}
      </View>
      <CommentsSheet visible={commentsVisible} targetType="reel" targetId={selectedReel?.id} userId={userId} onClose={() => setCommentsVisible(false)} />
    </View>
  );
}

const styles = StyleSheet.create({
  container:{flex:1,backgroundColor:'#000'},
  feed:{flexGrow:1},
  reelPage:{width:'100%',height:Dimensions.get('window').height-(StatusBar.currentHeight||0)-72,backgroundColor:'#000',justifyContent:'center'},
  videoFrame:{...StyleSheet.absoluteFillObject},
  video:{width:'100%',height:'100%',backgroundColor:'#000'},
  reelSoundButton:{position:'absolute',right:15,bottom:155,width:40,height:40,borderRadius:20,backgroundColor:'rgba(0,0,0,.38)',alignItems:'center',justifyContent:'center',zIndex:6},
  topOverlay:{position:'absolute',top:8,left:0,right:0,zIndex:10,flexDirection:'row',alignItems:'center',justifyContent:'space-between',paddingHorizontal:14},
  topIconButton:{width:42,height:46,alignItems:'center',justifyContent:'center'},
  feedTabs:{flex:1,flexDirection:'row',alignItems:'center',justifyContent:'center',gap:22},
  feedTabText:{fontSize:20,fontWeight:'800',color:'rgba(255,255,255,.68)'},
  feedTabActive:{color:'#fff'},
  friendAvatars:{flexDirection:'row',alignItems:'center',marginLeft:-12},
  friendAvatar:{width:27,height:27,borderRadius:14,borderWidth:1.5,borderColor:'#fff',backgroundColor:'#48566d',alignItems:'center',justifyContent:'center'},
  rightActions:{position:'absolute',right:10,bottom:105,alignItems:'center',gap:19,zIndex:9},
  actionItem:{alignItems:'center',justifyContent:'center',minWidth:48},
  actionCount:{color:'#fff',fontSize:12,fontWeight:'700',marginTop:4,textShadowColor:'#000',textShadowRadius:4},
  creatorOverlay:{position:'absolute',left:16,right:82,bottom:100,zIndex:8},
  creatorIdentity:{flexDirection:'row',alignItems:'center',gap:9,marginBottom:10},
  creatorAvatar:{width:38,height:38,borderRadius:20,backgroundColor:'#4d5b4d',alignItems:'center',justifyContent:'center',borderWidth:1,borderColor:'#fff'},
  creatorName:{color:'#fff',fontSize:14,fontWeight:'800',flexShrink:1,textShadowColor:'#000',textShadowRadius:5},
  followButton:{borderWidth:1,borderColor:'#fff',borderRadius:7,paddingHorizontal:13,paddingVertical:6,marginLeft:3},
  followText:{color:'#fff',fontWeight:'800',fontSize:12},
  creatorCaption:{color:'#fff',fontSize:13,lineHeight:19,textShadowColor:'#000',textShadowRadius:5},
  creatorMeta:{color:'#fff',fontSize:11,marginTop:6,textShadowColor:'#000',textShadowRadius:4},
  bottomNavigation:{position:'absolute',left:0,right:0,bottom:0,height:72,backgroundColor:'#050505',flexDirection:'row',alignItems:'center',justifyContent:'space-around',paddingHorizontal:18,zIndex:20},
  bottomNavItem:{flex:1,height:60,alignItems:'center',justifyContent:'center'},
  empty:{color:'#fff',textAlign:'center',marginTop:100,padding:24,fontSize:14},
});
