
import React, { useState } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  TextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  StatusBar,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ActivityIndicator,
} from 'react-native';

const C = {
  bg: '#080D20',
  surface: '#111A33',
  card: '#151F3D',
  border: '#263455',
  blue: '#287BFF',
  purple: '#8B4DFF',
  white: '#FFFFFF',
  muted: '#9BA8C7',
  green: '#27C995',
  red: '#FF637D',
};

const NAV_ITEMS = [
  { name: 'Home', icon: '⌂' },
  { name: 'Discover', icon: '◎' },
  { name: 'Create', icon: '+' },
  { name: 'Messages', icon: '✉' },
  { name: 'Profile', icon: '◉' },
];

function Button({ title, onPress, secondary = false }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      style={[styles.button, secondary && styles.secondaryButton]}
    >
      <Text style={[styles.buttonText, secondary && styles.secondaryButtonText]}>
        {title}
      </Text>
    </TouchableOpacity>
  );
}

function Avatar({ name = 'WorldLink', size = 46 }) {
  const initials = name
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map(part => part[0].toUpperCase())
    .join('');

  return (
    <View style={[styles.avatar, {
      width: size,
      height: size,
      borderRadius: size / 2
    }]}>
      <Text style={[styles.avatarText, { fontSize: size * 0.34 }]}>
        {initials || 'W'}
      </Text>
    </View>
  );
}

function Badge({ label, color = C.blue }) {
  return (
    <View style={[styles.badge, { borderColor: color }]}>
      <Text style={[styles.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

function SectionTitle({ title, action, onPress }) {
  return (
    <View style={styles.sectionHeading}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {action ? (
        <TouchableOpacity onPress={onPress}>
          <Text style={styles.linkText}>{action}</Text>
        </TouchableOpacity>
      ) : null}
    </View>
  );
}

// BUY DATA AND M-PESA SCREEN
function BuyDataScreen({ onBack }) {
  const [phone, setPhone] = useState('');
  const [amount, setAmount] = useState('10');
  const [loading, setLoading] = useState(false);

  const requestPayment = async () => {
    if (!phone.trim() || !amount.trim()) {
      Alert.alert(
        'Missing details',
        'Enter your phone number and amount.'
      );
      return;
    }

    const numericAmount = Number(amount);

    if (!Number.isSafeInteger(numericAmount) || numericAmount < 1) {
      Alert.alert(
        'Invalid amount',
        'Enter a whole-number amount greater than zero.'
      );
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        'https://worldlink-2.onrender.com/api/mpesa/stkpush',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({
            phone: phone.trim(),
            amount: numericAmount,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || 'Payment request failed.'
        );
      }

      Alert.alert(
        'Request submitted',
        'The M-Pesa STK Push request was submitted. Follow the phone prompt if one arrives. This does not confirm payment.'
      );

    } catch (error) {
      Alert.alert(
        'Connection error',
        error.message || 'Could not connect to WorldLink backend.'
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <ScrollView
      style={styles.buyDataContainer}
      contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }}
      keyboardShouldPersistTaps="handled"
    >
      <Text style={styles.buyDataTitle}>WorldLink Buy Data</Text>

      <Text style={styles.buyDataDescription}>
        Enter your M-Pesa number and a test amount.
      </Text>

      <Text style={styles.buyDataLabel}>M-Pesa phone number</Text>

      <TextInput
        style={styles.buyDataInput}
        placeholder="07XXXXXXXX"
        placeholderTextColor={C.muted}
        keyboardType="phone-pad"
        value={phone}
        onChangeText={setPhone}
      />

      <Text style={styles.buyDataLabel}>Test amount (KES)</Text>

      <TextInput
        style={styles.buyDataInput}
        placeholder="10"
        placeholderTextColor={C.muted}
        keyboardType="numeric"
        value={amount}
        onChangeText={setAmount}
      />

      <TouchableOpacity
        style={[
          styles.buyDataButton,
          loading && { opacity: 0.6 }
        ]}
        onPress={requestPayment}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color={C.white} />
            Image,
        ) : (
          <Text style={styles.buyDataButtonText}>
            TEST M-PESA STK PUSH
          </Text>
        )}
      </TouchableOpacity>

      <Text style={styles.buyDataNotice}>
        Sandbox testing only. A submitted request is not proof of successful payment. No data bundle is delivered by this test.
      </Text>

      <TouchableOpacity onPress={onBack}>
        <Text style={styles.buyDataBack}>← Go Back</Text>
      </TouchableOpacity>
    </ScrollView>
  );
}

function App() {
  const [screen, setScreen] = useState('Login');
  const [tab, setTab] = useState('Home');
  const [name, setName] = useState('WorldLink Member');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [caption, setCaption] = useState('');
  const [search, setSearch] = useState('');
  const [privateAccount, setPrivateAccount] = useState(false);

  const [posts, setPosts] = useState([
    {
      id: '1',
      name: 'Amina Kenya',
      text: 'Welcome to WorldLink! Connecting people and communities.',
      likes: 24,
      liked: false,
      time: '2 hours ago',
    },
    {
      id: '2',
      name: 'David Ochieng',
      text: 'Sharing ideas, meeting new people and building connections.',
      likes: 16,
      liked: false,
      time: '4 hours ago',
    },
  ]);

  const [following, setFollowing] = useState([]);
  const [blocked, setBlocked] = useState([]);

  const goTab = value => {
    setTab(value);
    setScreen('App');
  };

  const register = () => {
    if (!name.trim() || !email.trim() || !password.trim()) {
      Alert.alert('Missing details', 'Please complete all fields.');
      return;
    }

    if (!email.includes('@') || password.length < 6) {
      Alert.alert(
        'Check your details',
        'Enter a valid email and a password with at least 6 characters.'
      );
      return;
    }

    Alert.alert('Demo account', 'Your local demo profile is ready.');
    setScreen('App');
    setTab('Home');
  };

  const login = () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Missing details', 'Enter your email and password.');
      return;
    }

    setName(email.split('@')[0] || 'WorldLink Member');
    setScreen('App');
    setTab('Home');
  };

  const logout = () => {
    setScreen('Login');
    setPassword('');
  };

  const toggleLike = id => {
    setPosts(current =>
      current.map(post =>
        post.id === id
          ? {
              ...post,
              liked: !post.liked,
              likes: post.likes + (post.liked ? -1 : 1),
            }
          : post
      )
    );
  };

  const addPost = () => {
    if (!caption.trim()) {
      Alert.alert('Empty post', 'Write something before publishing.');
      return;
    }

    setPosts(current => [
      {
        id: String(Date.now()),
        name,
        text: caption.trim(),
        likes: 0,
        liked: false,
        time: 'Just now',
      },
      ...current,
    ]);

    setCaption('');
    setTab('Home');
  };

  const toggleFollow = person => {
    setFollowing(current =>
      current.includes(person)
        ? current.filter(item => item !== person)
        : [...current, person]
    );
  };

  const Header = () => (
    <View style={styles.header}>
      <View style={styles.brandRow}>
        <View style={styles.logo}>
          <Text style={styles.logoText}>W</Text>
        </View>
        <View>
          <Text style={styles.brand}>WorldLink</Text>
          <Text style={styles.tagline}>Connect beyond borders</Text>
        </View>
      </View>

      <TouchableOpacity
        style={styles.notificationButton}
        onPress={() => goTab('Notifications')}
      >
        <Text style={styles.notificationIcon}>♢</Text>
        <View style={styles.notificationDot} />
      </TouchableOpacity>
    </View>
  );

  const BottomNav = () => (
    <View style={styles.bottomNav}>
      {NAV_ITEMS.map(item => {
        const active = tab === item.name;

        return (
          <TouchableOpacity
            key={item.name}
            style={styles.navItem}
            onPress={() => goTab(item.name)}
          >
            <Text style={[styles.navIcon, active && styles.activeNavText]}>
              {item.icon}
            </Text>
            <Text style={[styles.navLabel, active && styles.activeNavText]}>
              {item.name}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  const PostCard = ({ post }) => (
    <View style={styles.postCard}>
      <View style={styles.postHeader}>
        <Avatar name={post.name} />

        <View style={styles.postIdentity}>
          <Text style={styles.personName}>{post.name}</Text>
          <Text style={styles.mutedText}>{post.time}</Text>
        </View>

        <Text style={styles.moreIcon}>•••</Text>
      </View>

      <Text style={styles.postText}>{post.text}</Text>

      <View style={styles.postActions}>
        <TouchableOpacity onPress={() => toggleLike(post.id)}>
          <Text style={[styles.actionText, post.liked && { color: C.red }]}>
            {post.liked ? '♥' : '♡'} {post.likes} Likes
          </Text>
        </TouchableOpacity>

        <Text style={styles.actionText}>◯ Comment</Text>
        <Text style={styles.actionText}>↗ Share</Text>
      </View>
    </View>
  );

  const HomeScreen = () => (
    <ScrollView showsVerticalScrollIndicator={false}>
      <View style={styles.welcomeCard}>
        <Text style={styles.welcomeSmall}>YOUR COMMUNITY</Text>
        <Text style={styles.welcomeTitle}>Welcome to WorldLink</Text>

        <Text style={styles.welcomeDescription}>
          Discover people, share your moments and build meaningful connections.
        </Text>

        <Button
          title="Explore community"
          onPress={() => goTab('Discover')}
        />
      </View>

      <View style={styles.buyDataCard}>
        <View style={styles.buyDataInfo}>
          <Text style={styles.buyDataIcon}>◈</Text>

          <View style={{ flex: 1 }}>
            <Text style={styles.buyDataTitle}>Buy Data</Text>
            <Text style={styles.buyDataDescription}>
              Data bundle services in one convenient place.
            </Text>
          </View>
        </View>

        <Button
          title="Explore data bundles →"
          onPress={() => goTab('Buy Data')}
        />
      </View>

      <SectionTitle title="Community stories" />

      <ScrollView horizontal showsHorizontalScrollIndicator={false}>
        {['Your Story', 'Amina', 'David', 'Grace', 'Brian'].map(person => (
          <TouchableOpacity
            key={person}
            style={styles.storyItem}
            onPress={() =>
              Alert.alert(
                person,
                'Stories will be available in a future update.'
              )
            }
          >
            <View style={styles.storyRing}>
              <Avatar name={person} size={54} />
            </View>
            <Text style={styles.storyName}>{person}</Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <SectionTitle
        title="Latest posts"
        action="Create post"
        onPress={() => goTab('Create')}
      />

      {posts.map(post => (
        <PostCard key={post.id} post={post} />
      ))}
    </ScrollView>
  );

  const DiscoverScreen = () => {
    const people = [
      'Amina Kenya',
      'David Ochieng',
      'Grace Wanjiku',
      'Brian Otieno',
    ];

    const filtered = people.filter(person =>
      person.toLowerCase().includes(search.toLowerCase())
    );

    return (
      <ScrollView>
        <Text style={styles.pageTitle}>Discover</Text>
        <Text style={styles.pageSubtitle}>
          Find people and communities.
        </Text>

        <TextInput
          style={styles.input}
          placeholder="Search people..."
          placeholderTextColor={C.muted}
          value={search}
          onChangeText={setSearch}
        />

        {filtered.map(person => (
          <View style={styles.personCard} key={person}>
            <Avatar name={person} />

            <View style={styles.personIdentity}>
              <Text style={styles.personName}>{person}</Text>
              <Text style={styles.mutedText}>
                WorldLink community member
              </Text>
            </View>

            <TouchableOpacity
              style={[
                styles.followButton,
                following.includes(person) && styles.followingButton,
              ]}
              onPress={() => toggleFollow(person)}
            >
              <Text style={styles.followButtonText}>
                {following.includes(person) ? 'Following' : 'Follow'}
              </Text>
            </TouchableOpacity>
          </View>
        ))}

        {filtered.length === 0 && (
          <Text style={styles.emptyText}>No matching people found.</Text>
        )}
      </ScrollView>
    );
  };

  const CreateScreen = () => (
    <ScrollView>
      <Text style={styles.pageTitle}>Create a post</Text>
      <Text style={styles.pageSubtitle}>
        Share something with your community.
      </Text>

      <View style={styles.createCard}>
        <View style={styles.postHeader}>
          <Avatar name={name} />
          <Text style={styles.personName}>{name}</Text>
        </View>

        <TextInput
          style={styles.captionInput}
          placeholder="What would you like to share?"
          placeholderTextColor={C.muted}
          multiline
          value={caption}
          onChangeText={setCaption}
        />

        <Button title="Publish post" onPress={addPost} />
      </View>
    </ScrollView>
  );

  const MessagesScreen = () => (
    <View>
      <Text style={styles.pageTitle}>Messages</Text>
      <Text style={styles.pageSubtitle}>Your conversations.</Text>

      <View style={styles.emptyCard}>
        <Text style={styles.emptyIcon}>✉</Text>
        <Text style={styles.cardTitle}>Messages coming soon</Text>
        <Text style={styles.mutedText}>
          Private messaging will be available when the messaging service is connected.
        </Text>
      </View>
    </View>
  );

  const NotificationsScreen = () => (
    <View>
      <Text style={styles.pageTitle}>Notifications</Text>
      <Text style={styles.pageSubtitle}>
        Stay updated with your community.
      </Text>

      <View style={styles.emptyCard}>
        <Text style={styles.emptyIcon}>♢</Text>
        <Text style={styles.cardTitle}>You're all caught up</Text>
        <Text style={styles.mutedText}>
          New activity notifications will appear here.
        </Text>
      </View>
    </View>
  );

  const ProfileScreen = () => (
    <ScrollView>
      <Text style={styles.pageTitle}>My Profile</Text>

      <View style={styles.profileCard}>
        <Avatar name={name} size={82} />
        <Text style={styles.profileName}>{name}</Text>
        <Text style={styles.mutedText}>
          {email || 'WorldLink member'}
        </Text>

        <View style={styles.badgeRow}>
          <Badge label="MEMBER" color={C.blue} />
          <Badge label="CREATOR" color={C.purple} />
          <Badge label="COMMUNITY" color={C.green} />
        </View>

        <View style={styles.statsRow}>
          <View style={styles.stat}>
            <Text style={styles.statNumber}>
              {posts.filter(p => p.name === name).length}
            </Text>
            <Text style={styles.mutedText}>Posts</Text>
          </View>

          <View style={styles.stat}>
            <Text style={styles.statNumber}>{following.length}</Text>
            <Text style={styles.mutedText}>Following</Text>
          </View>

          <View style={styles.stat}>
            <Text style={styles.statNumber}>0</Text>
            <Text style={styles.mutedText}>Followers</Text>
          </View>
        </View>
      </View>

      <SectionTitle title="Account settings" />

      <TouchableOpacity
        style={styles.settingRow}
        onPress={() => setPrivateAccount(!privateAccount)}
      >
        <Text style={styles.settingText}>Private account</Text>
        <Text style={styles.settingValue}>
          {privateAccount ? 'ON' : 'OFF'}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.settingRow}
        onPress={() =>
          Alert.alert(
            'Blocked accounts',
            blocked.length ? blocked.join(', ') : 'No blocked accounts.'
          )
        }
      >
        <Text style={styles.settingText}>Blocked accounts</Text>
        <Text style={styles.settingValue}>{blocked.length} ›</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.settingRow}
        onPress={() =>
          Alert.alert(
            'About WorldLink',
            'WorldLink — Connect beyond borders.'
          )
        }
      >
        <Text style={styles.settingText}>About WorldLink</Text>
        <Text style={styles.settingValue}>›</Text>
      </TouchableOpacity>

      <Button title="Log out" secondary onPress={logout} />
    </ScrollView>
  );

  const renderScreen = () => {
    if (tab === 'Home') return <HomeScreen />;
    if (tab === 'Discover') return <DiscoverScreen />;
    if (tab === 'Create') return <CreateScreen />;
    if (tab === 'Messages') return <MessagesScreen />;
    if (tab === 'Profile') return <ProfileScreen />;
    if (tab === 'Notifications') return <NotificationsScreen />;

    if (tab === 'Buy Data') {
      return <BuyDataScreen onBack={() => goTab('Home')} />;
    }

    return <HomeScreen />;
  };

  if (screen === 'Login') {
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar barStyle="light-content" backgroundColor={C.bg} />

        <KeyboardAvoidingView
          style={styles.loginContainer}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        
