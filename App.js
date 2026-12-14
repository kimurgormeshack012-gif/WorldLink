
import React, { useEffect, useState } from 'react';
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
  Image,
} from 'react-native';

import { supabase } from './supabase';

const WORLDLINK_LOGO_URL =
  'https://raw.githubusercontent.com/kimurgormeshack012-gif/WorldLink/6d49b8bcfcaa61f9d17e03f3d6f0b98e5a83177e/file_00000000f6b48211ae12ede1277c4251.png';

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
  { name: 'Notes', icon: '▤' },
  { name: 'Profile', icon: '◉' },
  { name: 'Notifications', icon: '♢' },
  { name: 'Buy Data', icon: '◈' },
];

function Button({ title, onPress, secondary = false, disabled = false }) {
  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      style={[
        styles.button,
        secondary && styles.secondaryButton,
        disabled && { opacity: 0.5 },
      ]}
    >
      <Text style={[
        styles.buttonText,
        secondary && styles.secondaryButtonText,
      ]}>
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
    <View style={[
      styles.avatar,
      {
        width: size,
        height: size,
        borderRadius: size / 2,
      },
    ]}>
      <Text style={[
        styles.avatarText,
        { fontSize: size * 0.34 },
      ]}>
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

// BUY DATA SCREEN
function BuyDataScreen({ onBack }) {
  const [phone, setPhone] = useState('');
  const [amount, setAmount] = useState('10');
  const [loading, setLoading] = useState(false);

  const requestPayment = async () => {
    if (!phone.trim() || !amount.trim()) {
      Alert.alert('Missing details', 'Enter your phone number and amount.');
      return;
    }

    const numericAmount = Number(amount);

    if (!Number.isSafeInteger(numericAmount) || numericAmount < 1) {
      Alert.alert('Invalid amount', 'Enter a valid whole-number amount.');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(
        'https://worldlink-2.onrender.com/api/mpesa/stkpush',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            phone: phone.trim(),
            amount: numericAmount,
          }),
        }
      );

      const result = await response.json();

      if (!response.ok || !result.success) {
        throw new Error(result.message || 'Payment request failed.');
      }

      Alert.alert(
        'Request submitted',
        'Follow the M-Pesa phone prompt if one arrives. This does not confirm payment.'
      );
    } catch (error) {
      Alert.alert('Connection error', error.message);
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
        Enter your M-Pesa number and amount.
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

      <Text style={styles.buyDataLabel}>Amount (KES)</Text>

      <TextInput
        style={styles.buyDataInput}
        placeholder="10"
        placeholderTextColor={C.muted}
        keyboardType="numeric"
        value={amount}
        onChangeText={setAmount}
      />

      <TouchableOpacity
        style={styles.buyDataButton}
        onPress={requestPayment}
        disabled={loading}
      >
        {loading ? (
          <ActivityIndicator color={C.white} />
        ) : (
          <Text style={styles.buyDataButtonText}>
            REQUEST M-PESA PAYMENT
          </Text>
        )}
      </TouchableOpacity>

      <Text style={styles.buyDataNotice}>
        Payment requests require server-side verification.
        No data bundle is delivered by this screen yet.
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
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [isRegistering, setIsRegistering] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [authBusy, setAuthBusy] = useState(false);

  const [caption, setCaption] = useState('');
  const [search, setSearch] = useState('');
  const [noteText, setNoteText] = useState('');
  const [privateAccount, setPrivateAccount] = useState(false);

  // These features are still local until database integration.
  const [notes, setNotes] = useState([]);
  const [posts, setPosts] = useState([]);
  const [following, setFollowing] = useState([]);
  const [blocked] = useState([]);

  // REAL SUPABASE SESSION
  useEffect(() => {
    let mounted = true;

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;

      if (session?.user) {
        const user = session.user;
        const metadata = user.user_metadata || {};

        setName(
          metadata.username ||
          user.email?.split('@')[0] ||
          'WorldLink Member'
        );

        setEmail(user.email || '');
        setPhone(metadata.phone || '');
        setScreen('App');
        setTab('Home');
      } else {
        setScreen('Login');
      }

      setAuthLoading(false);
    });

    supabase.auth.getSession()
      .then(({ data, error }) => {
        if (!mounted) return;

        if (error) {
          console.warn('Session check:', error.message);
          setScreen('Login');
        } else if (data.session?.user) {
          const user = data.session.user;
          const metadata = user.user_metadata || {};

          setName(
            metadata.username ||
            user.email?.split('@')[0] ||
            'WorldLink Member'
          );
          setEmail(user.email || '');
          setPhone(metadata.phone || '');
          setScreen('App');
        } else {
          setScreen('Login');
        }

        setAuthLoading(false);
      });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  const goTab = value => {
    setTab(value);
    setScreen('App');
    setMenuOpen(false);
  };

  // REAL ACCOUNT REGISTRATION
  const register = async () => {
    if (authBusy) return;

    if (!name.trim() || !phone.trim() || !email.trim() || !password) {
      Alert.alert('Missing details', 'Complete all registration fields.');
      return;
    }

    if (!email.includes('@') || password.length < 6) {
      Alert.alert(
        'Invalid details',
        'Enter a valid email and a password with at least 6 characters.'
      );
      return;
    }

    setAuthBusy(true);

    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim().toLowerCase(),
        password,
        options: {
          data: {
            username: name.trim(),
            phone: phone.trim(),
          },
        },
      });

      if (error) throw error;

      if (data.session) {
        Alert.alert('Welcome!', 'Your WorldLink account is ready.');
      } else {
        Alert.alert(
          'Confirm your email',
          'Check your email for a confirmation link before logging in.'
        );
        setIsRegistering(false);
      }
    } catch (error) {
      Alert.alert('Registration failed', error.message);
    } finally {
      setAuthBusy(false);
    }
  };

  // REAL ACCOUNT LOGIN
  const login = async () => {
    if (authBusy) return;

    if (!email.trim() || !password) {
      Alert.alert('Missing details', 'Enter your email and password.');
      return;
    }

    setAuthBusy(true);

    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });

      if (error) throw error;
    } catch (error) {
      Alert.alert('Login failed', error.message);
    } finally {
      setAuthBusy(false);
    }
  };

  // REAL ACCOUNT LOGOUT
  const logout = async () => {
    try {
      const { error } = await supabase.auth.signOut();

      if (error) throw error;

      setPassword('');
      setMenuOpen(false);
      setScreen('Login');
    } catch (error) {
      Alert.alert('Logout failed', error.message);
    }
  };

  // LOCAL POST FUNCTIONS - DATABASE INTEGRATION COMES NEXT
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

  const addNote = () => {
    if (!noteText.trim()) {
      Alert.alert('Empty note', 'Write something before saving.');
      return;
    }

    setNotes(current => [
      {
        id: String(Date.now()),
        text: noteText.trim(),
        time: new Date().toLocaleString(),
      },
      ...current,
    ]);

    setNoteText('');
    Alert.alert('Saved', 'Your note has been added on this device.');
  };

  const deleteNote = id => {
    Alert.alert('Delete note', 'Are you sure?', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: () =>
          setNotes(current =>
            current.filter(note => note.id !== id)
          ),
      },
    ]);
  };

  const Header = () => (
    <View style={styles.header}>
      <TouchableOpacity
        style={styles.menuButton}
        onPress={() => setMenuOpen(!menuOpen)}
      >
        <Text style={styles.menuIcon}>☰</Text>
      </TouchableOpacity>

      <View style={styles.brandRow}>
        <Image
          source={{ uri: WORLDLINK_LOGO_URL }}
          style={styles.headerLogo}
          resizeMode="contain"
        />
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

  const Menu = () => (
    <View style={styles.menuPanel}>
      <View style={styles.menuTop}>
        <View style={styles.brandRow}>
          <Avatar name={name} size={42} />
          <View style={{ marginLeft: 10 }}>
            <Text style={styles.menuUser}>{name}</Text>
            <Text style={styles.mutedText}>WorldLink member</Text>
          </View>
        </View>

        <TouchableOpacity onPress={() => setMenuOpen(false)}>
          <Text style={styles.closeMenu}>✕</Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.menuHeading}>MAIN MENU</Text>

      {NAV_ITEMS.map(item => (
        <TouchableOpacity
          key={item.name}
          style={[
            styles.menuItem,
            tab === item.name && styles.menuItemActive,
          ]}
          onPress={() => goTab(item.name)}
        >
          <Text style={styles.menuItemIcon}>{item.icon}</Text>
          <Text style={[
            styles.menuItemText,
            tab === item.name && styles.menuItemTextActive,
          ]}>
            {item.name}
          </Text>
        </TouchableOpacity>
      ))}

      <View style={styles.menuDivider} />

      <TouchableOpacity style={styles.menuItem} onPress={logout}>
        <Text style={styles.menuItemIcon}>⇥</Text>
        <Text style={[styles.menuItemText, { color: C.red }]}>
          Log out
        </Text>
      </TouchableOpacity>
    </View>
  );

  const BottomNav = () => (
    <View style={styles.bottomNav}>
      {NAV_ITEMS.filter(item =>
        ['Home', 'Discover', 'Create', 'Messages', 'Profile'].includes(
          item.name
        )
      ).map(item => {
        const active = tab === item.name;

        return (
          <TouchableOpacity
            key={item.name}
            style={styles.navItem}
            onPress={() => goTab(item.name)}
          >
            <Text style={[
              styles.navIcon,
              active && styles.activeNavText,
            ]}>
              {item.icon}
            </Text>
            <Text style={[
              styles.navLabel,
              active && styles.activeNavText,
            ]}>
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
          <Text style={[
            styles.actionText,
            post.liked && { color: C.red },
          ]}>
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
              Alert.alert('Stories', 'Stories are not connected yet.')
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

      {posts.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyIcon}>▤</Text>
          <Text style={styles.cardTitle}>No posts yet</Text>
          <Text style={styles.mutedText}>
            Community posts will appear here when connected to the database.
          </Text>
        </View>
      ) : (
        posts.map(post => (
          <PostCard key={post.id} post={post} />
        ))
      )}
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

  const NotesScreen = () => (
    <ScrollView keyboardShouldPersistTaps="handled">
      <Text style={styles.pageTitle}>My Notes</Text>
      <Text style={styles.pageSubtitle}>
        Write down and keep your important ideas.
      </Text>

      <View style={styles.createCard}>
        <Text style={styles.personName}>Create a new note</Text>
        <TextInput
          style={styles.noteInput}
          placeholder="Write your note here..."
          placeholderTextColor={C.muted}
          multiline
          value={noteText}
          onChangeText={setNoteText}
        />
        <Button title="Save note" onPress={addNote} />
      </View>

      <SectionTitle title={`Saved notes (${notes.length})`} />

      {notes.length === 0 ? (
        <View style={styles.emptyCard}>
          <Text style={styles.emptyIcon}>▤</Text>
          <Text style={styles.cardTitle}>No notes yet</Text>
          <Text style={styles.mutedText}>
            Your notes will appear here.
          </Text>
        </View>
      ) : (
        notes.map(note => (
          <View style={styles.noteCard} key={note.id}>
            <Text style={styles.noteText}>{note.text}</Text>
            <Text style={styles.noteTime}>{note.time}</Text>
            <TouchableOpacity onPress={() => deleteNote(note.id)}>
              <Text style={styles.deleteNote}>Delete note</Text>
            </TouchableOpacity>
          </View>
        ))
      )}
    </ScrollView>
  );

  const MessagesScreen = () => (
    <View>
      <Text style={styles.pageTitle}>Messages</Text>
      <Text style={styles.pageSubtitle}>Your conversations.</Text>
      <View style={styles.emptyCard}>
        <Text style={styles.emptyIcon}>✉</Text>
        <Text style={styles.cardTitle}>Messaging setup pending</Text>
        <Text style={styles.mutedText}>
          Private messaging will be connected to Supabase next.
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
        <Text style={styles.cardTitle}>No notifications yet</Text>
        <Text style={styles.mutedText}>
          Notifications will appear here after backend integration.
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
          @{name.replace(/\s+/g, '')}
        </Text>
        <Text style={styles.mutedText}>{email}</Text>
        <Text style={styles.mutedText}>Phone: {phone || 'Not provided'}</Text>

        <View style={styles.badgeRow}>
          <Badge label="MEMBER" color={C.blue} />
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
            <Text style={styles.statNumber}>{notes.length}</Text>
            <Text style={styles.mutedText}>Notes</Text>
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
        onPress={() => goTab('Notes')}
      >
        <Text style={styles.settingText}>My Notes</Text>
        <Text style={styles.settingValue}>{notes.length} ›</Text>
      </TouchableOpacity>

      <TouchableOpacity
        style={styles.settingRow}
        onPress={() =>
          Alert.alert('About WorldLink', 'WorldLink — Connect beyond borders.')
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
    if (tab === 'Notes') return <NotesScreen />;
    if (tab === 'Profile') return <ProfileScreen />;
    if (tab === 'Notifications') return <NotificationsScreen />;

    if (tab === 'Buy Data') {
      return <BuyDataScreen onBack={() => goTab('Home')} />;
    }

    return <HomeScreen />;
  };

  // WAIT FOR SUPABASE SESSION
  if (authLoading) {
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar barStyle="light-content" backgroundColor={C.bg} />
        <ActivityIndicator
          size="large"
          color={C.blue}
          style={{ flex: 1 }}
        />
      </SafeAreaView>
    );
  }

  // LOGIN AND REGISTRATION
  if (screen === 'Login') {
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar barStyle="light-content" backgroundColor={C.bg} />

        <KeyboardAvoidingView
          style={styles.loginContainer}
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{
              flexGrow: 1,
              justifyContent: 'center',
            }}
          >
            <Image
              source={{ uri: WORLDLINK_LOGO_URL }}
              style={styles.loginLogo}
              resizeMode="contain"
            />

            <Text style={styles.loginBrand}>WorldLink</Text>
            <Text style={styles.loginTagline}>
              Connect beyond borders
            </Text>

            <View style={styles.loginCard}>
              <Text style={styles.loginTitle}>
                {isRegistering ? 'Create your account' : 'Welcome back'}
              </Text>

              <Text style={styles.pageSubtitle}>
                {isRegistering
                  ? 'Join the WorldLink community'
                  : 'Sign in to your community'}
              </Text>

              {isRegistering && (
                <>
                  <Text style={styles.fieldLabel}>Choose a username</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="Your username"
                    placeholderTextColor={C.muted}
                    autoCapitalize="none"
                    value={name}
                    onChangeText={setName}
                  />

                  <Text style={styles.fieldLabel}>Phone number</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="07XXXXXXXX"
                    placeholderTextColor={C.muted}
                    keyboardType="phone-pad"
                    value={phone}
                    onChangeText={setPhone}
                  />
                </>
              )}

              <Text style={styles.fieldLabel}>Email address</Text>
              <TextInput
                style={styles.input}
                placeholder="Email address"
                placeholderTextColor={C.muted}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                value={email}
                onChangeText={setEmail}
              />

              <Text style={styles.fieldLabel}>Password</Text>
              <TextInput
                style={styles.input}
                placeholder="Password"
                placeholderTextColor={C.muted}
                secureTextEntry
                value={password}
                onChangeText={setPassword}
              />

              <TouchableOpacity
                style={[
                  styles.button,
                  authBusy && { opacity: 0.6 },
                ]}
                onPress={isRegistering ? register : login}
                disabled={authBusy}
              >
                {authBusy ? (
                  <ActivityIndicator color={C.white} />
                ) : (
                  <Text style={styles.buttonText}>
                    {isRegistering ? 'Create account' : 'Log in'}
                  </Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setIsRegistering(!isRegistering)}
                style={styles.registerLink}
                disabled={authBusy}
              >
                <Text style={styles.linkText}>
                  {isRegistering
                    ? 'Already have an account? Log in'
                    : 'New to WorldLink? Create an account'}
                </Text>
              </TouchableOpacity>

              <Text style={styles.demoNote}>
                Secure account authentication powered by Supabase.
              </Text>
            </View>
          </ScrollView>
        </KeyboardAvoidingView>
      </SafeAreaView>
    );
  }

  // MAIN APPLICATION
  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor={C.bg} />

      <Header />

      <View style={styles.content}>
        {renderScreen()}
      </View>

      {tab !== 'Buy Data' &&
        tab !== 'Notifications' &&
        tab !== 'Notes' && <BottomNav />}

      {menuOpen && (
        <View style={styles.menuOverlay}>
          <TouchableOpacity
            style={styles.menuBackdrop}
            activeOpacity={1}
            onPress={() => setMenuOpen(false)}
          />
          <Menu />
        </View>
      )}
    </SafeAreaView>
  );
}

// WORLDLINK DESIGN
const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: C.bg,
  },
  header: {
    height: 72,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  menuButton: {
    width: 40,
    height: 42,
    borderRadius: 12,
    backgroundColor: C.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  menuIcon: {
    color: C.white,
    fontSize: 24,
    fontWeight: '900',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  headerLogo: {
    width: 40,
    height: 40,
    marginRight: 7,
  },
  brand: {
    color: C.white,
    fontSize: 18,
    fontWeight: '900',
  },
  tagline: {
    color: C.muted,
    fontSize: 9,
  },
  notificationButton: {
    width: 40,
    height: 42,
    borderRadius: 14,
    backgroundColor: C.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationIcon: {
    color: C.white,
    fontSize: 25,
  },
  notificationDot: {
    position: 'absolute',
    top: 8,
    right: 9,
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: C.red,
  },
  content: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 16,
  },
  menuOverlay: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 10,
    flexDirection: 'row',
  },
  menuBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.65)',
  },
  menuPanel: {
    width: '82%',
    maxWidth: 330,
    height: '100%',
    backgroundColor: C.surface,
    padding: 18,
    borderRightWidth: 1,
    borderRightColor: C.border,
  },
  menuTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 20,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  menuUser: {
    color: C.white,
    fontSize: 14,
    fontWeight: '900',
  },
  closeMenu: {
    color: C.white,
    fontSize: 23,
    padding: 5,
  },
  menuHeading: {
    color: C.muted,
    fontSize: 10,
    fontWeight: '900',
    letterSpacing: 1.5,
    marginTop: 22,
    marginBottom: 10,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 13,
    paddingHorizontal: 12,
    borderRadius: 11,
    marginBottom: 4,
  },
  menuItemActive: {
    backgroundColor: '#20365D',
  },
  menuItemIcon: {
    color: C.blue,
    fontSize: 19,
    width: 35,
  },
  menuItemText: {
    color: C.white,
    fontSize: 14,
    fontWeight: '700',
  },
  menuItemTextActive: {
    color: '#65A5FF',
  },
  menuDivider: {
    height: 1,
    backgroundColor: C.border,
    marginVertical: 12,
  },
  welcomeCard: {
    backgroundColor: C.card,
    borderRadius: 20,
    padding: 20,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: C.border,
  },
  welcomeSmall: {
    color: C.green,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  welcomeTitle: {
    color: C.white,
    fontSize: 23,
    fontWeight: '900',
    marginTop: 8,
  },
  welcomeDescription: {
    color: C.muted,
    fontSize: 13,
    lineHeight: 20,
    marginVertical: 12,
  },
  buyDataCard: {
    backgroundColor: '#172A50',
    borderColor: C.blue,
    borderWidth: 1,
    borderRadius: 18,
    padding: 16,
    marginBottom: 20,
  },
  buyDataInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 14,
    gap: 12,
  },
  buyDataIcon: {
    color: C.green,
    fontSize: 38,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 10,
  },
  buyDataTitle: {
    color: C.white,
    fontSize: 18,
    fontWeight: '900',
  },
  buyDataDescription: {
    color: C.muted,
    fontSize: 12,
    marginTop: 4,
  },
  buyDataContainer: {
    flex: 1,
    backgroundColor: C.bg,
  },
  buyDataLabel: {
    color: C.white,
    fontSize: 15,
    fontWeight: '600',
    marginBottom: 8,
  },
  buyDataInput: {
    borderWidth: 1,
    borderColor: C.border,
    borderRadius: 10,
    padding: 14,
    marginBottom: 18,
    fontSize: 16,
    color: C.white,
    backgroundColor: C.surface,
  },
  buyDataButton: {
    backgroundColor: C.green,
    padding: 16,
    borderRadius: 10,
    alignItems: 'center',
  },
  buyDataButtonText: {
    color: C.white,
    fontWeight: 'bold',
  },
  buyDataNotice: {
    marginTop: 16,
    color: C.muted,
    fontSize: 12,
    lineHeight: 18,
  },
  buyDataBack: {
    marginTop: 22,
    color: C.blue,
    fontWeight: 'bold',
    fontSize: 15,
  },
  sectionHeading: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 12,
    marginBottom: 12,
  },
  sectionTitle: {
    color: C.white,
    fontSize: 17,
    fontWeight: '800',
  },
  linkText: {
    color: '#65A5FF',
    fontSize: 13,
    fontWeight: '800',
  },
  storyItem: {
    alignItems: 'center',
    marginRight: 16,
    marginBottom: 16,
  },
  storyRing: {
    padding: 3,
    borderWidth: 2,
    borderColor: C.purple,
    borderRadius: 40,
  },
  storyName: {
    color: C.muted,
    fontSize: 11,
    marginTop: 6,
  },
  postCard: {
    backgroundColor: C.surface,
    borderRadius: 17,
    padding: 15,
    marginBottom: 13,
    borderWidth: 1,
    borderColor: C.border,
  },
  postHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  postIdentity: {
    flex: 1,
    marginLeft: 10,
  },
  personName: {
    color: C.white,
    fontWeight: '800',
    fontSize: 13,
  },
  mutedText: {
    color: C.muted,
    fontSize: 11,
    marginTop: 4,
    lineHeight: 17,
  },
  moreIcon: {
    color: C.muted,
    fontSize: 18,
  },
  postText: {
    color: '#E2E9FA',
    fontSize: 14,
    lineHeight: 21,
    marginVertical: 16,
  },
  postActions: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: C.border,
    paddingTop: 12,
  },
  actionText: {
    color: C.muted,
    fontSize: 11,
    fontWeight: '700',
  },
  avatar: {
    backgroundColor: '#283F75',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#5C83D7',
  },
  avatarText: {
    color: C.white,
    fontWeight: '900',
  },
  badge: {
    borderWidth: 1,
    borderRadius: 20,
    paddingHorizontal: 9,
    paddingVertical: 5,
    marginHorizontal: 3,
    marginVertical: 4,
    backgroundColor: C.surface,
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 0.5,
  },
  pageTitle: {
    color: C.white,
    fontSize: 24,
    fontWeight: '900',
    marginBottom: 5,
  },
  pageSubtitle: {
    color: C.muted,
    fontSize: 12,
    marginBottom: 17,
  },
  input: {
    backgroundColor: C.surface,
    borderColor: C.border,
    borderWidth: 1,
    borderRadius: 13,
    padding: 14,
    color: C.white,
    marginBottom: 13,
    fontSize: 14,
  },
  fieldLabel: {
    color: C.white,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 7,
  },
  personCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.surface,
    borderRadius: 15,
    padding: 12,
    marginBottom: 10,
    borderWidth: 1,
    borderColor: C.border,
  },
  personIdentity: {
    flex: 1,
    marginLeft: 10,
  },
  followButton: {
    backgroundColor: C.blue,
    paddingHorizontal: 13,
    paddingVertical: 9,
    borderRadius: 10,
  },
  followingButton: {
    backgroundColor: '#253654',
  },
  followButtonText: {
    color: C.white,
    fontSize: 11,
    fontWeight: '800',
  },
  emptyText: {
    color: C.muted,
    textAlign: 'center',
    marginTop: 25,
  },
  createCard: {
    backgroundColor: C.surface,
    borderRadius: 18,
    padding: 15,
    borderWidth: 1,
    borderColor: C.border,
    marginBottom: 15,
  },
  captionInput: {
    minHeight: 150,
    textAlignVertical: 'top',
    color: C.white,
    fontSize: 15,
    marginVertical: 15,
  },
  noteInput: {
    minHeight: 120,
    textAlignVertical: 'top',
    color: C.white,
    fontSize: 15,
    marginTop: 12,
    marginBottom: 10,
    padding: 12,
    backgroundColor: C.bg,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
  },
  noteCard: {
    backgroundColor: C.surface,
    borderRadius: 15,
    padding: 15,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: C.border,
  },
  noteText: {
    color: C.white,
    fontSize: 14,
    lineHeight: 21,
  },
  noteTime: {
    color: C.muted,
    fontSize: 10,
    marginTop: 10,
  },
  deleteNote: {
    color: C.red,
    fontSize: 12,
    fontWeight: '800',
    marginTop: 12,
  },
  emptyCard: {
    backgroundColor: C.surface,
    borderRadius: 18,
    padding: 25,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: C.border,
    marginTop: 15,
  },
  emptyIcon: {
    color: C.blue,
    fontSize: 38,
    marginBottom: 12,
  },
  cardTitle: {
    color: C.white,
    fontSize: 17,
    fontWeight: '900',
    textAlign: 'center',
    marginBottom: 8,
  },
  profileCard: {
    backgroundColor: C.surface,
    borderRadius: 20,
    alignItems: 'center',
    padding: 20,
    marginBottom: 18,
    borderWidth: 1,
    borderColor: C.border,
  },
  profileName: {
    color: C.white,
    fontSize: 20,
    fontWeight: '900',
    marginTop: 10,
  },
  badgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    marginTop: 10,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    width: '100%',
    borderTopWidth: 1,
    borderTopColor: C.border,
    marginTop: 18,
    paddingTop: 16,
  },
  stat: {
    alignItems: 'center',
  },
  statNumber: {
    color: C.white,
    fontSize: 18,
    fontWeight: '900',
  },
  settingRow: {
    backgroundColor: C.surface,
    borderRadius: 13,
    padding: 16,
    marginBottom: 9,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: C.border,
  },
  settingText: {
    color: C.white,
    fontSize: 13,
    fontWeight: '700',
  },
  settingValue: {
    color: C.blue,
    fontWeight: '800',
  },
  button: {
    backgroundColor: C.blue,
    borderRadius: 12,
    paddingVertical: 13,
    paddingHorizontal: 17,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
  },
  buttonText: {
    color: C.white,
    fontWeight: '900',
    fontSize: 13,
  },
  secondaryButton: {
    backgroundColor: C.surface,
    borderWidth: 1,
    borderColor: C.red,
    marginTop: 16,
  },
  secondaryButtonText: {
    color: C.red,
  },
  bottomNav: {
    height: 68,
    backgroundColor: C.surface,
    borderTopWidth: 1,
    borderTopColor: C.border,
    flexDirection: 'row',
    justifyContent: 'space-around',
    alignItems: 'center',
    paddingHorizontal: 4,
  },
  navItem: {
    alignItems: 'center',
    justifyContent: 'center',
    flex: 1,
  },
  navIcon: {
    color: C.muted,
    fontSize: 21,
    fontWeight: '800',
  },
  navLabel: {
    color: C.muted,
    fontSize: 9,
    marginTop: 3,
  },
  activeNavText: {
    color: '#65A5FF',
    fontWeight: '900',
  },
  loginContainer: {
    flex: 1,
    justifyContent: 'center',
    padding: 22,
  },
  loginLogo: {
    width: 88,
    height: 88,
    alignSelf: 'center',
    marginBottom: 4,
  },
  loginBrand: {
    color: C.white,
    fontSize: 30,
    fontWeight: '900',
    textAlign: 'center',
    marginTop: 12,
  },
  loginTagline: {
    color: C.muted,
    fontSize: 12,
    textAlign: 'center',
    marginBottom: 25,
  },
  loginCard: {
    backgroundColor: C.card,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: C.border,
  },
  loginTitle: {
    color: C.white,
    fontSize: 23,
    fontWeight: '900',
    marginBottom: 5,
  },
  registerLink: {
    alignItems: 'center',
    padding: 15,
  },
  demoNote: {
    color: C.muted,
    fontSize: 10,
    textAlign: 'center',
    lineHeight: 15,
  },
});

export default App;
