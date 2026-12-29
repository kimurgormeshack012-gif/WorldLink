import React, { useEffect, useState, useCallback } from 'react';
import {
  SafeAreaView,
  View,
  Text as NativeText,
  TouchableOpacity,
  ScrollView,
  TextInput as NativeTextInput,
  Image,
  StyleSheet,
  StatusBar,
  ActivityIndicator,
  Alert,
  Modal,
  RefreshControl,
} from 'react-native';
import { LocalizedText as Text, LocalizedTextInput as TextInput } from './translations';

import { Ionicons } from '@expo/vector-icons';
import { supabase } from './supabase';

const COLORS = {
  background: '#080D1C',
  card: '#111A2D',
  card2: '#17233A',
  blue: '#2585FF',
  white: '#FFFFFF',
  muted: '#94A3B8',
  border: '#26344D',
  red: '#FF647C',
};

const TABS = [
  { id: 'highlights', label: 'Highlights', icon: 'albums-outline' },
  { id: 'activity', label: 'Activity', icon: 'time-outline' },
  { id: 'archive', label: 'Archive', icon: 'archive-outline' },
  { id: 'likes', label: 'Likes', icon: 'heart-outline' },
  { id: 'stories', label: 'Stories', icon: 'camera-outline' },
  { id: 'instants', label: 'AI Instants', icon: 'flash-outline' },
  { id: 'ai', label: 'Ask AI', icon: 'sparkles-outline' },
];

const INSTANTS = [
  {
    title: 'Profile Assistant',
    description: 'Get ideas to improve your WorldLink profile.',
    icon: 'person-circle-outline',
    color: '#6C63FF',
    question: 'Help me improve my WorldLink profile.',
  },
  {
    title: 'Post Ideas',
    description: 'Find creative and positive ideas for your next post.',
    icon: 'images-outline',
    color: '#2585FF',
    question: 'Give me five creative ideas for a WorldLink post.',
  },
  {
    title: 'Learning Instant',
    description: 'Discover something interesting and educational.',
    icon: 'school-outline',
    color: '#20BFA9',
    question: 'Teach me something interesting today.',
  },
  {
    title: 'Community Assistant',
    description: 'Find positive ways to engage with your community.',
    icon: 'people-outline',
    color: '#E18A48',
    question: 'Give me ideas for engaging positively with my community.',
  },
];

export default function ActivityScreen({
  navigation,
  onAskAI,
  initialTab = 'ai',
}) {
  const [activeTab, setActiveTab] = useState(initialTab);
  const [user, setUser] = useState(null);

  const [highlights, setHighlights] = useState([]);
  const [posts, setPosts] = useState([]);
  const [likes, setLikes] = useState([]);
  const [stories, setStories] = useState([]);
  const [archives, setArchives] = useState([]);

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const [modalVisible, setModalVisible] = useState(false);
  const [highlightName, setHighlightName] = useState('');
  const [selectedStory, setSelectedStory] = useState(null);
  const [saving, setSaving] = useState(false);

  const [aiQuestion, setAiQuestion] = useState('');
  const [aiLoading, setAiLoading] = useState(false);
  const [aiMessages, setAiMessages] = useState([]);
  const [aiConversationId, setAiConversationId] = useState(null);

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  const loadData = useCallback(async () => {
    try {
      const {
        data: { user: currentUser },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!currentUser) {
        setUser(null);
        return;
      }

      setUser(currentUser);

      const [
        highlightsResult,
        postsResult,
        storiesResult,
        likesResult,
        archivesResult,
      ] = await Promise.all([
        supabase
          .from('story_highlights')
          .select('*')
          .eq('user_id', currentUser.id)
          .order('created_at', { ascending: false }),

        supabase
          .from('posts')
          .select('*')
          .eq('user_id', currentUser.id)
          .order('created_at', { ascending: false }),

        supabase
          .from('stories')
          .select('*')
          .eq('user_id', currentUser.id)
          .order('created_at', { ascending: false }),

        supabase
          .from('likes')
          .select('id, post_id, created_at')
          .eq('user_id', currentUser.id)
          .order('created_at', { ascending: false }),

        supabase
          .from('worldlink_archives')
          .select('*')
          .eq('user_id', currentUser.id)
          .order('created_at', { ascending: false }),
      ]);

      if (!highlightsResult.error) {
        setHighlights(highlightsResult.data || []);
      }

      if (!postsResult.error) {
        setPosts(postsResult.data || []);
      }

      if (!storiesResult.error) {
        setStories(storiesResult.data || []);
      }

      if (!likesResult.error) {
        const likeRows = likesResult.data || [];

        const postIds = [
          ...new Set(
            likeRows.map(item => item.post_id).filter(Boolean)
          ),
        ];

        let likedPosts = [];

        if (postIds.length > 0) {
          const { data, error } = await supabase
            .from('posts')
            .select('*')
            .in('id', postIds);

          if (!error) likedPosts = data || [];
        }

        setLikes(
          likeRows.map(like => ({
            ...like,
            post:
              likedPosts.find(
                post => post.id === like.post_id
              ) || null,
          }))
        );
      }

      if (!archivesResult.error) {
        setArchives(archivesResult.data || []);
      }
    } catch (error) {
      Alert.alert(
        'Activity',
        error?.message || 'Unable to load your activity.'
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const onRefresh = () => {
    setRefreshing(true);
    loadData();
  };

  const getMedia = item =>
    item?.media_url ||
    item?.image_url ||
    item?.avatar_url ||
    null;

  const getCaption = item =>
    item?.caption || item?.title || 'WorldLink content';

  const createHighlight = async () => {
    if (!highlightName.trim()) {
      Alert.alert('Highlight', 'Enter a highlight name.');
      return;
    }

    if (!selectedStory) {
      Alert.alert(
        'Select a Story',
        'Choose a Story to add to this Highlight.'
      );
      return;
    }

    if (!user) return;

    try {
      setSaving(true);

      const { error } = await supabase
        .from('story_highlights')
        .insert({
          user_id: user.id,
          title: highlightName.trim(),
          cover_url: getMedia(selectedStory),
          story_ids: [selectedStory.id],
        });

      if (error) throw error;

      setModalVisible(false);
      setHighlightName('');
      setSelectedStory(null);

      await loadData();

      Alert.alert('Success', 'Your Highlight was created.');
    } catch (error) {
      Alert.alert(
        'Unable to Create Highlight',
        error?.message || 'Please try again.'
      );
    } finally {
      setSaving(false);
    }
  };

  const deleteHighlight = item => {
    Alert.alert(
      'Delete Highlight',
      `Delete "${item.title}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            const { error } = await supabase
              .from('story_highlights')
              .delete()
              .eq('id', item.id)
              .eq('user_id', user.id);

            if (error) {
              Alert.alert('Error', error.message);
            } else {
              loadData();
            }
          },
        },
      ]
    );
  };

  const archivePost = async post => {
    if (!user) return;

    try {
      const { error } = await supabase
        .from('worldlink_archives')
        .insert({
          user_id: user.id,
          item_type: 'post',
          item_id: post.id,
          caption: post.caption || '',
          media_url: getMedia(post),
        });

      if (error) throw error;

      Alert.alert(
        'Archived',
        'Your post has been added to your archive.'
      );

      loadData();
    } catch (error) {
      Alert.alert(
        'Archive Error',
        error?.message || 'Unable to archive this post.'
      );
    }
  };

  const removeArchive = async item => {
    if (!user) return;

    const { error } = await supabase
      .from('worldlink_archives')
      .delete()
      .eq('id', item.id)
      .eq('user_id', user.id);

    if (error) {
      Alert.alert('Error', error.message);
    } else {
      loadData();
    }
  };

  // Keep all await statements inside this async function.
  const sendAIQuestion = async () => {
    const question = aiQuestion.trim();

    if (!question || aiLoading) return;

    try {
      setAiLoading(true);
      setAiQuestion('');

      setAiMessages(previous => [
        ...previous,
        { role: 'user', text: question },
      ]);

      let answer;

      // Use the existing App.js AI callback when supplied.
      if (typeof onAskAI === 'function') {
        answer = await onAskAI(question);
      } else {
        // Otherwise call the secure Supabase Edge Function.
        const { data, error } =
          await supabase.functions.invoke('link-ai', {
            body: {
              message: question,
              mode: 'chat',
              conversationId: aiConversationId,
            },
          });

        if (error) throw error;

        if (data?.error) {
          throw new Error(data.error);
        }

        answer = data?.reply || data?.text;

        if (data?.conversationId) {
          setAiConversationId(data.conversationId);
        }
      }

      const reply =
        typeof answer === 'string'
          ? answer
          : answer?.reply || answer?.text;

      if (!reply) {
        throw new Error(
          'No response was returned by Link AI.'
        );
      }

      setAiMessages(previous => [
        ...previous,
        { role: 'assistant', text: reply },
      ]);
    } catch (error) {
      Alert.alert(
        'Link AI Error',
        error?.message ||
          'Unable to connect to Link AI. Please try again.'
      );
    } finally {
      setAiLoading(false);
    }
  };

  const openInstant = question => {
    setAiQuestion(question);
    setActiveTab('ai');
  };

  const renderHeader = () => (
    <View style={styles.header}>
      <TouchableOpacity
        onPress={() => navigation?.goBack?.()}
        style={styles.headerButton}
      >
        <Ionicons
          name="arrow-back"
          size={25}
          color={COLORS.white}
        />
      </TouchableOpacity>

      <Text style={styles.headerTitle}>Your Activity</Text>

      <TouchableOpacity
        style={styles.headerButton}
        onPress={onRefresh}
      >
        <Ionicons
          name="refresh-outline"
          size={23}
          color={COLORS.white}
        />
      </TouchableOpacity>
    </View>
  );

  const renderTabs = () => (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      contentContainerStyle={styles.tabs}
    >
      {TABS.map(tab => {
        const active = activeTab === tab.id;

        return (
          <TouchableOpacity
            key={tab.id}
            style={[
              styles.tab,
              active && styles.activeTab,
            ]}
            onPress={() => setActiveTab(tab.id)}
          >
            <Ionicons
              name={tab.icon}
              size={17}
              color={
                active ? COLORS.white : COLORS.muted
              }
            />

            <Text
              style={[
                styles.tabText,
                active && styles.activeTabText,
              ]}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </ScrollView>
  );

  const renderSectionTitle = (title, subtitle) => (
    <View style={styles.sectionHeading}>
      <Text style={styles.sectionTitle}>{title}</Text>

      {subtitle ? (
        <Text style={styles.sectionSubtitle}>
          {subtitle}
        </Text>
      ) : null}
    </View>
  );

  const renderEmpty = (icon, title, description) => (
    <View style={styles.empty}>
      <Ionicons
        name={icon}
        size={43}
        color={COLORS.muted}
      />

      <Text style={styles.emptyTitle}>{title}</Text>

      <Text style={styles.emptyText}>
        {description}
      </Text>
    </View>
  );

  const renderHighlights = () => (
    <View>
      {renderSectionTitle(
        'Story Highlights',
        'Keep your favourite Stories on your profile.'
      )}

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.highlightList}
      >
        <TouchableOpacity
          style={styles.highlightItem}
          onPress={() => setModalVisible(true)}
        >
          <View style={styles.addHighlight}>
            <Ionicons
              name="add"
              size={34}
              color={COLORS.blue}
            />
          </View>

          <Text style={styles.highlightName}>New</Text>
        </TouchableOpacity>

        {highlights.map(item => (
          <TouchableOpacity
            key={item.id}
            style={styles.highlightItem}
            onLongPress={() => deleteHighlight(item)}
            onPress={() =>
              Alert.alert(
                item.title,
                'Long-press this Highlight to delete it.'
              )
            }
          >
            <View style={styles.highlightBorder}>
              {item.cover_url ? (
                <Image
                  source={{ uri: item.cover_url }}
                  style={styles.highlightImage}
                />
              ) : (
                <View style={styles.highlightFallback}>
                  <Ionicons
                    name="images-outline"
                    size={27}
                    color={COLORS.blue}
                  />
                </View>
              )}
            </View>

            <Text
              numberOfLines={1}
              style={styles.highlightName}
            >
              {item.title}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <View style={styles.infoCard}>
        <Ionicons
          name="information-circle-outline"
          size={21}
          color={COLORS.blue}
        />

        <Text style={styles.infoText}>
          Your Highlights keep selected Stories available
          on your profile beyond their normal Story lifetime.
        </Text>
      </View>
    </View>
  );

  const renderActivity = () => {
    const events = [
      ...posts.slice(0, 10).map(item => ({
        ...item,
        eventType: 'post',
        eventDate: item.created_at,
      })),

      ...stories.slice(0, 10).map(item => ({
        ...item,
        eventType: 'story',
        eventDate: item.created_at,
      })),
    ].sort(
      (a, b) =>
        new Date(b.eventDate) - new Date(a.eventDate)
    );

    return (
      <View>
        {renderSectionTitle(
          'Your Activity',
          'A record of your recent WorldLink content.'
        )}

        {events.length === 0
          ? renderEmpty(
              'time-outline',
              'No activity yet',
              'Your recent posts and Stories will appear here.'
            )
          : events.map(item => (
              <View
                key={`${item.eventType}-${item.id}`}
                style={styles.activityCard}
              >
                <View style={styles.activityIcon}>
                  <Ionicons
                    name={
                      item.eventType === 'post'
                        ? 'image-outline'
                        : 'camera-outline'
                    }
                    size={22}
                    color={COLORS.blue}
                  />
                </View>

                <View style={styles.activityDetails}>
                  <Text style={styles.activityTitle}>
                    {item.eventType === 'post'
                      ? 'You published a post'
                      : 'You shared a Story'}
                  </Text>

                  <Text
                    style={styles.activityDescription}
                    numberOfLines={2}
                  >
                    {getCaption(item)}
                  </Text>

                  <Text style={styles.activityDate}>
                    {item.eventDate
                      ? new Date(
                          item.eventDate
                        ).toLocaleString()
                      : ''}
                  </Text>
                </View>
              </View>
            ))}
      </View>
    );
  };

  const renderArchive = () => (
    <View>
      {renderSectionTitle(
        'Archive',
        'Your saved archive items.'
      )}

      {archives.length === 0
        ? renderEmpty(
            'archive-outline',
            'Your archive is empty',
            'Posts you archive will appear here.'
          )
        : archives.map(item => (
            <View
              key={item.id}
              style={styles.contentCard}
            >
              {item.media_url ? (
                <Image
                  source={{ uri: item.media_url }}
                  style={styles.contentImage}
                />
              ) : (
                <View style={styles.imageFallback}>
                  <Ionicons
                    name="document-outline"
                    size={30}
                    color={COLORS.muted}
                  />
                </View>
              )}

              <View style={styles.contentDetails}>
                <Text style={styles.contentTitle}>
                  {item.item_type === 'story'
                    ? 'Archived Story'
                    : 'Archived Post'}
                </Text>

                <Text
                  numberOfLines={2}
                  style={styles.contentCaption}
                >
                  {item.caption || 'No caption'}
                </Text>

                <TouchableOpacity
                  onPress={() => removeArchive(item)}
                >
                  <Text style={styles.removeText}>
                    Remove from archive
                  </Text>
                </TouchableOpacity>
              </View>
            </View>
          ))}
    </View>
  );

  const renderLikes = () => (
    <View>
      {renderSectionTitle(
        'Posts You Liked',
        'Content you have liked on WorldLink.'
      )}

      {likes.length === 0
        ? renderEmpty(
            'heart-outline',
            'No liked posts yet',
            'Posts and Reels you like will appear here.'
          )
        : likes.map(item => (
            <View
              key={item.id}
              style={styles.contentCard}
            >
              {getMedia(item.post) ? (
                <Image
                  source={{ uri: getMedia(item.post) }}
                  style={styles.contentImage}
                />
              ) : (
                <View style={styles.imageFallback}>
                  <Ionicons
                    name="image-outline"
                    size={30}
                    color={COLORS.muted}
                  />
                </View>
              )}

              <View style={styles.contentDetails}>
                <Text style={styles.contentTitle}>
                  Liked content
                </Text>

                <Text
                  numberOfLines={2}
                  style={styles.contentCaption}
                >
                  {getCaption(item.post)}
                </Text>

                <Text style={styles.activityDate}>
                  {item.created_at
                    ? new Date(
                        item.created_at
                      ).toLocaleDateString()
                    : ''}
                </Text>
              </View>
            </View>
          ))}
    </View>
  );

  const renderStoryArchive = () => {
    const expiredStories = stories.filter(
      item =>
        item.expires_at &&
        new Date(item.expires_at) <= new Date()
    );

    return (
      <View>
        {renderSectionTitle(
          'Story Archive',
          'Previously shared Stories.'
        )}

        {expiredStories.length === 0
          ? renderEmpty(
              'time-outline',
              'No expired Stories',
              'Your expired Stories will appear here if they are retained in your Stories table.'
            )
          : expiredStories.map(item => (
              <View
                key={item.id}
                style={styles.contentCard}
              >
                {getMedia(item) ? (
                  <Image
                    source={{ uri: getMedia(item) }}
                    style={styles.contentImage}
                  />
                ) : (
                  <View style={styles.imageFallback}>
                    <Ionicons
                      name="images-outline"
                      size={30}
                      color={COLORS.muted}
                    />
                  </View>
                )}

                <View style={styles.contentDetails}>
                  <Text style={styles.contentTitle}>
                    Archived Story
                  </Text>

                  <Text
                    numberOfLines={2}
                    style={styles.contentCaption}
                  >
                    {getCaption(item)}
                  </Text>

                  <Text style={styles.activityDate}>
                    {item.created_at
                      ? new Date(
                          item.created_at
                        ).toLocaleDateString()
                      : ''}
                  </Text>
                </View>
              </View>
            ))}
      </View>
    );
  };

  const renderInstants = () => (
    <View>
      {renderSectionTitle(
        'AI Instants',
        'Quick shortcuts to helpful WorldLink AI prompts.'
      )}

      <View style={styles.instantHero}>
        <View style={styles.instantHeroIcon}>
          <Ionicons
            name="flash"
            size={32}
            color="#FFFFFF"
          />
        </View>

        <Text style={styles.instantHeroTitle}>
          Your daily AI corner
        </Text>

        <Text style={styles.instantHeroText}>
          Choose an Instant to prepare a question for Ask AI.
        </Text>

        <TouchableOpacity
          style={styles.instantMainButton}
          onPress={() => setActiveTab('ai')}
        >
          <Ionicons
            name="sparkles"
            size={17}
            color="#FFFFFF"
          />

          <Text style={styles.instantMainButtonText}>
            Open Ask AI
          </Text>
        </TouchableOpacity>
      </View>

      {INSTANTS.map(item => (
        <TouchableOpacity
          key={item.title}
          style={styles.instantCard}
          onPress={() => openInstant(item.question)}
          activeOpacity={0.85}
        >
          <View
            style={[
              styles.instantIcon,
              { backgroundColor: item.color },
            ]}
          >
            <Ionicons
              name={item.icon}
              size={25}
              color="#FFFFFF"
            />
          </View>

          <View style={styles.instantDetails}>
            <Text style={styles.instantTitle}>
              {item.title}
            </Text>

            <Text style={styles.instantDescription}>
              {item.description}
            </Text>
          </View>

          <Ionicons
            name="chevron-forward"
            size={20}
            color={COLORS.muted}
          />
        </TouchableOpacity>
      ))}
    </View>
  );

  const renderAI = () => (
    <View style={styles.aiContainer}>
      <View style={styles.aiHero}>
        <View style={styles.aiIcon}>
          <Ionicons
            name="sparkles"
            size={34}
            color="#FFFFFF"
          />
        </View>

        <Text style={styles.aiTitle}>
          Ask WorldLink AI
        </Text>

        <Text style={styles.aiSubtitle}>
          Your assistant for questions, ideas and help using WorldLink.
        </Text>
      </View>

      <View style={styles.aiSuggestions}>
        <Text style={styles.suggestionHeading}>
          What can I help you with?
        </Text>

        {[
          'Help me improve my profile',
          'Give me ideas for a post',
          'How do I use WorldLink?',
          'Help me understand my activity',
        ].map((question, index) => (
          <TouchableOpacity
            key={index}
            style={styles.suggestion}
            onPress={() => setAiQuestion(question)}
          >
            <Ionicons
              name="sparkles-outline"
              size={18}
              color={COLORS.blue}
            />

            <Text style={styles.suggestionText}>
              {question}
            </Text>

            <Ionicons
              name="chevron-forward"
              size={17}
              color={COLORS.muted}
            />
          </TouchableOpacity>
        ))}
      </View>

      <View style={styles.chatMessages}>
        {aiMessages.map((message, index) => (
          <View
            key={index}
            style={[
              styles.chatBubble,
              message.role === 'user'
                ? styles.userBubble
                : styles.assistantBubble,
            ]}
          >
            <Text style={styles.chatText}>
              {message.text}
            </Text>
          </View>
        ))}

        {aiLoading ? (
          <ActivityIndicator
            color={COLORS.blue}
            style={{ margin: 15 }}
          />
        ) : null}
      </View>

      <View style={styles.aiInputRow}>
        <TextInput
          style={styles.aiInput}
          placeholder="Ask WorldLink AI..."
          placeholderTextColor={COLORS.muted}
          value={aiQuestion}
          onChangeText={setAiQuestion}
          multiline
        />

        <TouchableOpacity
          style={[
            styles.sendButton,
            aiLoading && { opacity: 0.6 },
          ]}
          onPress={sendAIQuestion}
          disabled={aiLoading}
        >
          <Ionicons
            name="send"
            size={21}
            color="#FFFFFF"
          />
        </TouchableOpacity>
      </View>

      <Text style={styles.aiDisclaimer}>
        AI responses should be checked for accuracy.
        Do not share passwords or private information.
      </Text>
    </View>
  );

  const renderContent = () => {
    switch (activeTab) {
      case 'highlights':
        return renderHighlights();

      case 'activity':
        return renderActivity();

      case 'archive':
        return renderArchive();

      case 'likes':
        return renderLikes();

      case 'stories':
        return renderStoryArchive();

      case 'instants':
        return renderInstants();

      case 'ai':
        return renderAI();

      default:
        return renderHighlights();
    }
  };

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <StatusBar
          barStyle="light-content"
          backgroundColor={COLORS.background}
        />

        <ActivityIndicator
          size="large"
          color={COLORS.blue}
        />

        <Text style={styles.loadingText}>
          Loading your activity...
        </Text>
      </SafeAreaView>
    );
  }

  if (!user) {
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <StatusBar
          barStyle="light-content"
          backgroundColor={COLORS.background}
        />

        <Ionicons
          name="person-circle-outline"
          size={55}
          color={COLORS.muted}
        />

        <Text style={styles.emptyTitle}>
          Sign in required
        </Text>

        <Text style={styles.emptyText}>
          Sign in to view your WorldLink activity.
        </Text>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        barStyle="light-content"
        backgroundColor={COLORS.background}
      />

      {renderHeader()}
      {renderTabs()}

      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.mainContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={COLORS.blue}
          />
        }
      >
        {renderContent()}
      </ScrollView>

      <Modal
        visible={modalVisible}
        animationType="slide"
        transparent
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalBackground}>
          <View style={styles.modal}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>
                New Highlight
              </Text>

              <TouchableOpacity
                onPress={() => setModalVisible(false)}
              >
                <Ionicons
                  name="close"
                  size={26}
                  color={COLORS.white}
                />
              </TouchableOpacity>
            </View>

            <TextInput
              style={styles.nameInput}
              placeholder="Highlight name"
              placeholderTextColor={COLORS.muted}
              value={highlightName}
              onChangeText={setHighlightName}
              maxLength={30}
            />

            <Text style={styles.selectHeading}>
              Select a Story
            </Text>

            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
            >
              {stories.map(item => {
                const selected =
                  selectedStory?.id === item.id;

                return (
                  <TouchableOpacity
                    key={item.id}
                    style={styles.storyOption}
                    onPress={() => setSelectedStory(item)}
                  >
                    {getMedia(item) ? (
                      <Image
                        source={{ uri: getMedia(item) }}
                        style={[
                          styles.storyOptionImage,
                          selected && styles.selectedStory,
                        ]}
                      />
                    ) : (
                      <View style={styles.storyOptionFallback}>
                        <Ionicons
                          name="image-outline"
                          size={25}
                          color={COLORS.blue}
                        />
                      </View>
                    )}

                    {selected ? (
                      <View style={styles.selectedCheck}>
                        <Ionicons
                          name="checkmark"
                          size={15}
                          color="#FFFFFF"
                        />
                      </View>
                    ) : null}
                  </TouchableOpacity>
                );
              })}
            </ScrollView>

            <TouchableOpacity
              style={[
                styles.createButton,
                saving && { opacity: 0.6 },
              ]}
              onPress={createHighlight}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.createButtonText}>
                  Create Highlight
                </Text>
              )}
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },

  loadingScreen: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 25,
  },

  loadingText: {
    color: COLORS.muted,
    marginTop: 15,
  },

  header: {
    height: 58,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 15,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
  },

  headerButton: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },

  headerTitle: {
    color: COLORS.white,
    fontSize: 19,
    fontWeight: '800',
  },

  tabs: {
    paddingHorizontal: 12,
    paddingVertical: 13,
    gap: 9,
  },

  tab: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 13,
    paddingVertical: 10,
    borderRadius: 22,
    backgroundColor: COLORS.card,
    gap: 7,
  },

  activeTab: {
    backgroundColor: COLORS.blue,
  },

  tabText: {
    color: COLORS.muted,
    fontSize: 12,
    fontWeight: '600',
  },

  activeTabText: {
    color: COLORS.white,
  },

  mainContent: {
    padding: 17,
    paddingBottom: 50,
  },

  sectionHeading: {
    marginBottom: 19,
  },

  sectionTitle: {
    color: COLORS.white,
    fontSize: 22,
    fontWeight: '800',
  },

  sectionSubtitle: {
    color: COLORS.muted,
    fontSize: 13,
    marginTop: 6,
    lineHeight: 20,
  },

  highlightList: {
    gap: 18,
    paddingVertical: 10,
  },

  highlightItem: {
    width: 73,
    alignItems: 'center',
  },

  addHighlight: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 2,
    borderColor: COLORS.blue,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.card,
  },

  highlightBorder: {
    width: 70,
    height: 70,
    borderRadius: 35,
    borderWidth: 2,
    borderColor: '#E34D93',
    padding: 3,
  },

  highlightImage: {
    width: '100%',
    height: '100%',
    borderRadius: 35,
  },

  highlightFallback: {
    flex: 1,
    borderRadius: 35,
    backgroundColor: COLORS.card2,
    alignItems: 'center',
    justifyContent: 'center',
  },

  highlightName: {
    color: COLORS.white,
    fontSize: 12,
    marginTop: 8,
    maxWidth: 72,
    textAlign: 'center',
  },

  infoCard: {
    flexDirection: 'row',
    padding: 15,
    backgroundColor: COLORS.card,
    borderRadius: 13,
    marginTop: 20,
    gap: 10,
  },

  infoText: {
    color: COLORS.muted,
    fontSize: 12,
    lineHeight: 19,
    flex: 1,
  },

  activityCard: {
    flexDirection: 'row',
    padding: 14,
    backgroundColor: COLORS.card,
    borderRadius: 14,
    marginBottom: 11,
    alignItems: 'flex-start',
  },

  activityIcon: {
    width: 43,
    height: 43,
    borderRadius: 14,
    backgroundColor: COLORS.card2,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },

  activityDetails: {
    flex: 1,
  },

  activityTitle: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
  },

  activityDescription: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 5,
  },

  activityDate: {
    color: '#71819D',
    fontSize: 10,
    marginTop: 7,
  },

  contentCard: {
    flexDirection: 'row',
    backgroundColor: COLORS.card,
    padding: 10,
    borderRadius: 14,
    marginBottom: 12,
    minHeight: 105,
  },

  contentImage: {
    width: 90,
    height: 90,
    borderRadius: 11,
    backgroundColor: COLORS.card2,
  },

  imageFallback: {
    width: 90,
    height: 90,
    borderRadius: 11,
    backgroundColor: COLORS.card2,
    alignItems: 'center',
    justifyContent: 'center',
  },

  contentDetails: {
    flex: 1,
    paddingLeft: 12,
    justifyContent: 'center',
  },

  contentTitle: {
    color: COLORS.white,
    fontWeight: '700',
    fontSize: 14,
  },

  contentCaption: {
    color: COLORS.muted,
    fontSize: 12,
    marginTop: 7,
    lineHeight: 18,
  },

  removeText: {
    color: COLORS.red,
    fontSize: 12,
    fontWeight: '700',
    marginTop: 8,
  },

  empty: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 65,
    paddingHorizontal: 20,
  },

  emptyTitle: {
    color: COLORS.white,
    fontSize: 17,
    fontWeight: '700',
    marginTop: 15,
  },

  emptyText: {
    color: COLORS.muted,
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 20,
    marginTop: 8,
  },

  instantHero: {
    backgroundColor: COLORS.card,
    borderRadius: 20,
    padding: 22,
    alignItems: 'center',
    marginBottom: 20,
  },

  instantHeroIcon: {
    width: 65,
    height: 65,
    borderRadius: 22,
    backgroundColor: '#7048E8',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },

  instantHeroTitle: {
    color: COLORS.white,
    fontSize: 20,
    fontWeight: '900',
  },

  instantHeroText: {
    color: COLORS.muted,
    textAlign: 'center',
    fontSize: 12,
    lineHeight: 19,
    marginTop: 8,
  },

  instantMainButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: COLORS.blue,
    borderRadius: 12,
    paddingHorizontal: 18,
    paddingVertical: 12,
    gap: 8,
    marginTop: 17,
  },

  instantMainButtonText: {
    color: COLORS.white,
    fontSize: 13,
    fontWeight: '800',
  },

  instantCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: 15,
    padding: 14,
    marginBottom: 11,
  },

  instantIcon: {
    width: 48,
    height: 48,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 13,
  },

  instantDetails: {
    flex: 1,
  },

  instantTitle: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '800',
  },

  instantDescription: {
    color: COLORS.muted,
    fontSize: 11,
    lineHeight: 17,
    marginTop: 5,
  },

  aiContainer: {
    paddingBottom: 20,
  },

  aiHero: {
    alignItems: 'center',
    paddingVertical: 28,
    backgroundColor: COLORS.card,
    borderRadius: 19,
    paddingHorizontal: 20,
  },

  aiIcon: {
    width: 70,
    height: 70,
    borderRadius: 24,
    backgroundColor: '#6246D9',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 15,
  },

  aiTitle: {
    color: COLORS.white,
    fontSize: 23,
    fontWeight: '900',
  },

  aiSubtitle: {
    color: COLORS.muted,
    fontSize: 13,
    lineHeight: 21,
    textAlign: 'center',
    marginTop: 9,
  },

  aiSuggestions: {
    marginTop: 25,
  },

  suggestionHeading: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 12,
  },

  suggestion: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: 12,
    padding: 14,
    marginBottom: 9,
    gap: 10,
  },

  suggestionText: {
    flex: 1,
    color: COLORS.white,
    fontSize: 12,
  },

  chatMessages: {
    marginTop: 20,
  },

  chatBubble: {
    padding: 13,
    borderRadius: 15,
    marginBottom: 10,
    maxWidth: '88%',
  },

  userBubble: {
    backgroundColor: '#185BB0',
    alignSelf: 'flex-end',
  },

  assistantBubble: {
    backgroundColor: COLORS.card2,
    alignSelf: 'flex-start',
  },

  chatText: {
    color: COLORS.white,
    fontSize: 13,
    lineHeight: 20,
  },

  aiInputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.card,
    borderRadius: 16,
    padding: 7,
    marginTop: 20,
    borderWidth: 1,
    borderColor: COLORS.border,
  },

  aiInput: {
    flex: 1,
    color: COLORS.white,
    paddingHorizontal: 12,
    paddingVertical: 10,
    maxHeight: 100,
    fontSize: 13,
  },

  sendButton: {
    width: 43,
    height: 43,
    borderRadius: 13,
    backgroundColor: COLORS.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },

  aiDisclaimer: {
    color: '#71819D',
    fontSize: 10,
    lineHeight: 16,
    textAlign: 'center',
    marginTop: 12,
  },

  modalBackground: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.75)',
    justifyContent: 'flex-end',
  },

  modal: {
    backgroundColor: COLORS.background,
    borderTopLeftRadius: 25,
    borderTopRightRadius: 25,
    padding: 22,
    minHeight: 380,
  },

  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 22,
  },

  modalTitle: {
    color: COLORS.white,
    fontSize: 20,
    fontWeight: '800',
  },

  nameInput: {
    backgroundColor: COLORS.card,
    borderRadius: 12,
    color: COLORS.white,
    padding: 15,
    fontSize: 14,
  },

  selectHeading: {
    color: COLORS.white,
    fontSize: 14,
    fontWeight: '700',
    marginTop: 23,
    marginBottom: 13,
  },

  storyOption: {
    width: 76,
    height: 92,
    marginRight: 12,
    position: 'relative',
  },

  storyOptionImage: {
    width: 72,
    height: 85,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: 'transparent',
  },

  selectedStory: {
    borderColor: COLORS.blue,
  },

  storyOptionFallback: {
    width: 72,
    height: 85,
    borderRadius: 12,
    backgroundColor: COLORS.card2,
    alignItems: 'center',
    justifyContent: 'center',
  },

  selectedCheck: {
    position: 'absolute',
    right: 0,
    top: 0,
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: COLORS.blue,
    alignItems: 'center',
    justifyContent: 'center',
  },

  createButton: {
    height: 53,
    borderRadius: 14,
    backgroundColor: COLORS.blue,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 25,
  },

  createButtonText: {
    color: COLORS.white,
    fontSize: 15,
    fontWeight: '800',
  },
});
