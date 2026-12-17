
import React, { useEffect, useState, useCallback } from 'react';
import {
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { supabase } from './supabase';

export default function HomeScreen({ navigation }) {
  const [posts, setPosts] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [username, setUsername] = useState('Explorer');

  const loadHome = useCallback(async () => {
    try {
      const { data: authData } = await supabase.auth.getUser();
      const user = authData?.user;

      if (user) {
        const name =
          user.user_metadata?.display_name ||
          user.user_metadata?.username ||
          user.email?.split('@')[0] ||
          'Explorer';

        setUsername(name);
      }

      const { data, error } = await supabase
        .from('posts')
        .select('id, author_id, author_name, body, created_at')
        .order('created_at', { ascending: false })
        .limit(50);

      if (error) throw error;

      setPosts(data || []);
    } catch (error) {
      console.log('Home loading error:', error.message);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadHome();

    const channel = supabase
      .channel('worldlink-home-posts')
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'posts',
        },
        () => loadHome()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [loadHome]);

  const openScreen = (screen) => {
    if (navigation?.navigate) {
      navigation.navigate(screen);
    } else {
      console.log(`Connect ${screen} to your navigation.`);
    }
  };

  const timeAgo = (date) => {
    if (!date) return '';

    const seconds = Math.floor(
      (Date.now() - new Date(date).getTime()) / 1000
    );

    if (seconds < 60) return 'Just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;

    return new Date(date).toLocaleDateString();
  };

  const features = [
    {
      title: 'Stories',
      subtitle: 'Moments',
      icon: 'add-circle',
      colors: ['#FF4D8D', '#FF8A42'],
      screen: 'Stories',
    },
    {
      title: 'Reels',
      subtitle: 'Discover',
      icon: 'play-circle',
      colors: ['#754BFF', '#C34BFF'],
      screen: 'Reels',
    },
    {
      title: 'Messages',
      subtitle: 'Connect',
      icon: 'chatbubble-ellipses',
      colors: ['#00BFA6', '#00A5E8'],
      screen: 'Messages',
    },
    {
      title: 'Explore',
      subtitle: 'Discover more',
      icon: 'compass',
      colors: ['#FF9D24', '#F04E65'],
      screen: 'Discover',
    },
  ];

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor="#100B2D" />

      <ScrollView
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => {
              setRefreshing(true);
              loadHome();
            }}
            tintColor="#fff"
          />
        }
      >
        {/* TOP HEADER */}
        <LinearGradient
          colors={['#100B2D', '#25206C', '#472A91']}
          style={styles.hero}
        >
          <View style={styles.topBar}>
            <View>
              <Text style={styles.brand}>WORLDLINK</Text>
              <Text style={styles.tagline}>Your world. Your people.</Text>
            </View>

            <View style={styles.headerActions}>
              <TouchableOpacity
                style={styles.headerIcon}
                onPress={() => openScreen('Search')}
              >
                <Ionicons name="search" size={22} color="#fff" />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.headerIcon}
                onPress={() => openScreen('Notifications')}
              >
                <Ionicons name="notifications-outline" size={22} color="#fff" />
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.headerIcon}
                onPress={() => openScreen('Profile')}
              >
                <Ionicons name="person-circle-outline" size={25} color="#fff" />
              </TouchableOpacity>
            </View>
          </View>

          <View style={styles.welcomeArea}>
            <Text style={styles.welcomeSmall}>WELCOME TO WORLDLINK</Text>

            <Text style={styles.welcomeTitle}>
              Hello, {username}!
            </Text>

            <Text style={styles.welcomeDescription}>
              Discover people, share your moments and connect with the world.
            </Text>

            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => openScreen('Create')}
            >
              <LinearGradient
                colors={['#FF6A88', '#FF9A44', '#FFD166']}
                start={{ x: 0, y: 0 }}
                end={{ x: 1, y: 0 }}
                style={styles.createButton}
              >
                <Ionicons name="add-circle" size={22} color="#21123D" />
                <Text style={styles.createButtonText}>Create a post</Text>
                <Ionicons name="arrow-forward" size={19} color="#21123D" />
              </LinearGradient>
            </TouchableOpacity>
          </View>

          <View style={styles.decorCircleOne} />
          <View style={styles.decorCircleTwo} />
        </LinearGradient>

        {/* QUICK FEATURES */}
        <View style={styles.section}>
          <View style={styles.sectionHeading}>
            <Text style={styles.sectionTitle}>Your World</Text>
            <Text style={styles.sectionSubtitle}>Explore WorldLink</Text>
          </View>

          <View style={styles.featureGrid}>
            {features.map((item) => (
              <TouchableOpacity
                key={item.title}
                activeOpacity={0.85}
                style={styles.featureWrapper}
                onPress={() => openScreen(item.screen)}
              >
                <LinearGradient
                  colors={item.colors}
                  style={styles.featureCard}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 1 }}
                >
                  <Ionicons
                    name={item.icon}
                    size={31}
                    color="#fff"
                  />
                  <Text style={styles.featureTitle}>{item.title}</Text>
                  <Text style={styles.featureSubtitle}>
                    {item.subtitle}
                  </Text>
                </LinearGradient>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {/* LIVE FEED */}
        <View style={styles.feedSection}>
          <View style={styles.feedHeading}>
            <View>
              <Text style={styles.sectionTitle}>Community Feed</Text>
              <Text style={styles.sectionSubtitle}>
                What's happening around WorldLink
              </Text>
            </View>

            <TouchableOpacity onPress={loadHome}>
              <Ionicons name="refresh" size={23} color="#9B7CFF" />
            </TouchableOpacity>
          </View>

          {loading ? (
            <ActivityIndicator
              size="large"
              color="#9B7CFF"
              style={{ marginTop: 35 }}
            />
          ) : posts.length === 0 ? (
            <View style={styles.emptyFeed}>
              <Ionicons
                name="planet-outline"
                size={48}
                color="#9B7CFF"
              />
              <Text style={styles.emptyTitle}>
                Your community starts here
              </Text>
              <Text style={styles.emptyDescription}>
                Be the first to share something with WorldLink.
              </Text>

              <TouchableOpacity
                style={styles.emptyButton}
                onPress={() => openScreen('Create')}
              >
                <Text style={styles.emptyButtonText}>Create your first post</Text>
              </TouchableOpacity>
            </View>
          ) : (
            posts.map((post) => (
              <View key={post.id} style={styles.postCard}>
                <View style={styles.postHeader}>
                  <LinearGradient
                    colors={['#FF6688', '#8656FF', '#24C8C8']}
                    style={styles.postAvatar}
                  >
                    <Ionicons name="person" size={22} color="#fff" />
                  </LinearGradient>

                  <View style={{ flex: 1 }}>
                    <Text style={styles.authorName}>
                      {post.author_name || 'WorldLink member'}
                    </Text>
                    <Text style={styles.postTime}>
                      {timeAgo(post.created_at)}
                    </Text>
                  </View>

                  <Ionicons
                    name="ellipsis-horizontal"
                    size={22}
                    color="#aaa"
                  />
                </View>

                <Text style={styles.postBody}>{post.body}</Text>

                <View style={styles.postActions}>
                  <View style={styles.postAction}>
                    <Ionicons
                      name="heart-outline"
                      size={21}
                      color="#FF6688"
                    />
                    <Text style={styles.actionText}>Like</Text>
                  </View>

                  <View style={styles.postAction}>
                    <Ionicons
                      name="chatbubble-outline"
                      size={20}
                      color="#9B7CFF"
                    />
                    <Text style={styles.actionText}>Comment</Text>
                  </View>

                  <View style={styles.postAction}>
                    <Ionicons
                      name="share-social-outline"
                      size={20}
                      color="#35CDB8"
                    />
                    <Text style={styles.actionText}>Share</Text>
                  </View>
                </View>
              </View>
            ))
          )}
        </View>

        {/* FOOTER */}
        <View style={styles.footer}>
          <LinearGradient
            colors={['#FF6688', '#8956FF', '#21BFC9']}
            style={styles.footerLine}
          />
          <Text style={styles.footerBrand}>WORLDLINK</Text>
          <Text style={styles.footerText}>
            Bringing your world together.
          </Text>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#0B0918',
  },
  hero: {
    paddingTop: 20,
    paddingHorizontal: 20,
    paddingBottom: 35,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
    overflow: 'hidden',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  brand: {
    color: '#fff',
    fontSize: 22,
    fontWeight: '900',
    letterSpacing: 2,
  },
  tagline: {
    color: '#C5B9FF',
    fontSize: 11,
    marginTop: 4,
  },
  headerActions: {
    flexDirection: 'row',
    gap: 9,
  },
  headerIcon: {
    width: 39,
    height: 39,
    borderRadius: 20,
    backgroundColor: '#FFFFFF20',
    justifyContent: 'center',
    alignItems: 'center',
  },
  welcomeArea: {
    marginTop: 42,
    zIndex: 2,
  },
  welcomeSmall: {
    color: '#FFD166',
    fontWeight: 'bold',
    letterSpacing: 2,
    fontSize: 11,
  },
  welcomeTitle: {
    color: '#fff',
    fontSize: 33,
    fontWeight: '900',
    marginTop: 10,
  },
  welcomeDescription: {
    color: '#E0D9FF',
    fontSize: 14,
    lineHeight: 23,
    marginTop: 9,
    maxWidth: 300,
  },
  createButton: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 10,
    paddingHorizontal: 17,
    paddingVertical: 13,
    borderRadius: 13,
    marginTop: 24,
  },
  createButtonText: {
    color: '#21123D',
    fontWeight: '900',
    fontSize: 14,
  },
  decorCircleOne: {
    position: 'absolute',
    width: 190,
    height: 190,
    borderRadius: 100,
    backgroundColor: '#9C6BFF25',
    right: -70,
    top: 120,
  },
  decorCircleTwo: {
    position: 'absolute',
    width: 100,
    height: 100,
    borderRadius: 60,
    backgroundColor: '#FF668820',
    right: 70,
    top: 35,
  },
  section: {
    paddingHorizontal: 17,
    paddingTop: 27,
  },
  sectionHeading: {
    marginBottom: 17,
  },
  sectionTitle: {
    color: '#fff',
    fontSize: 20,
    fontWeight: '900',
  },
  sectionSubtitle: {
    color: '#9992B5',
    fontSize: 12,
    marginTop: 5,
  },
  featureGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    gap: 12,
  },
  featureWrapper: {
    width: '48%',
  },
  featureCard: {
    minHeight: 125,
    borderRadius: 18,
    padding: 15,
    justifyContent: 'center',
  },
  featureTitle: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '900',
    marginTop: 10,
  },
  featureSubtitle: {
    color: '#FFFFFFD9',
    fontSize: 11,
    marginTop: 3,
  },
  feedSection: {
    paddingHorizontal: 17,
    paddingTop: 32,
  },
  feedHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 18,
  },
  postCard: {
    backgroundColor: '#19152B',
    borderWidth: 1,
    borderColor: '#30284B',
    borderRadius: 17,
    padding: 16,
    marginBottom: 14,
  },
  postHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 11,
  },
  postAvatar: {
    width: 43,
    height: 43,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  authorName: {
    color: '#fff',
    fontSize: 14,
    fontWeight: 'bold',
  },
  postTime: {
    color: '#9992B5',
    fontSize: 11,
    marginTop: 4,
  },
  postBody: {
    color: '#F0EDFA',
    fontSize: 15,
    lineHeight: 23,
    marginTop: 17,
  },
  postActions: {
    borderTopWidth: 1,
    borderTopColor: '#30284B',
    marginTop: 17,
    paddingTop: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  postAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  actionText: {
    color: '#C5BEDA',
    fontSize: 12,
  },
  emptyFeed: {
    backgroundColor: '#19152B',
    borderRadius: 18,
    alignItems: 'center',
    padding: 28,
    marginTop: 5,
  },
  emptyTitle: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
    marginTop: 14,
  },
  emptyDescription: {
    color: '#9992B5',
    textAlign: 'center',
    fontSize: 12,
    marginTop: 8,
    lineHeight: 19,
  },
  emptyButton: {
    backgroundColor: '#7653E8',
    paddingHorizontal: 17,
    paddingVertical: 11,
    borderRadius: 9,
    marginTop: 17,
  },
  emptyButtonText: {
    color: '#fff',
    fontWeight: 'bold',
    fontSize: 12,
  },
  footer: {
    alignItems: 'center',
    paddingVertical: 35,
  },
  footerLine: {
    width: 65,
    height: 4,
    borderRadius: 5,
    marginBottom: 14,
  },
  footerBrand: {
    color: '#fff',
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: 3,
  },
  footerText: {
    color: '#9992B5',
    fontSize: 11,
    marginTop: 6,
  },
});
