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
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Modal,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';

import { supabase } from './supabase';

// EXISTING WORLDLINK SCREENS
import HomeScreen from './HomeScreen';
import StoriesScreen from './StoriesScreen';
import ReelsScreen from './ReelsScreen';
import CreateScreen from './CreateScreen';
import DiscoverScreen from './DiscoverScreen';
import ProfileScreen from './ProfileScreen';
import MessagesScreen from './MessagesScreen';
import NotificationScreen from './NotificationScreen';
import MenuScreen from './MenuScreen';
import BuydataScreen from './BuydataScreen';
import SecurityScreen from './SecurityScreen';
import ActivityScreen from './ActivityScreen';
import AdminVerificationScreen from './AdminVerificationScreen';
import TermsScreen from './TermsScreen';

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

const NAV_ITEMS = [
  { name: 'Home', icon: 'home-outline', activeIcon: 'home' },
  { name: 'Reels', icon: 'play-outline', activeIcon: 'play' },
  { name: 'Messages', icon: 'chatbubble-outline', activeIcon: 'chatbubble' },
  { name: 'Discover', icon: 'search-outline', activeIcon: 'search' },
  { name: 'Profile', icon: 'person-circle-outline', activeIcon: 'person-circle' },
];

export default function App() {
  const [session, setSession] = useState(null);
  const [currentUserId, setCurrentUserId] = useState(null);

  const [screen, setScreen] = useState('Login');
  const [tab, setTab] = useState('Home');

  const [loading, setLoading] = useState(true);
  const [authLoading, setAuthLoading] = useState(false);

  const [authMode, setAuthMode] = useState('login');

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const [createMenuVisible, setCreateMenuVisible] = useState(false);
  const [createType, setCreateType] = useState('Post');

  const [activityInitialTab, setActivityInitialTab] = useState('ai');

  // ----------------------------------
  // SUPABASE AUTHENTICATION
  // ----------------------------------

  useEffect(() => {
    let mounted = true;

    const initializeAuth = async () => {
      try {
        const { data, error } = await supabase.auth.getSession();

        if (error) throw error;
        if (!mounted) return;

        const activeSession = data.session;

        setSession(activeSession);
        setCurrentUserId(activeSession?.user?.id || null);

        setScreen(activeSession?.user ? 'App' : 'Login');
      } catch (error) {
        console.log('WorldLink authentication error:', error.message);

        if (mounted) {
          setScreen('Login');
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    initializeAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (!mounted) return;

      setSession(newSession);
      setCurrentUserId(newSession?.user?.id || null);

      setScreen(newSession?.user ? 'App' : 'Login');
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);

  // ----------------------------------
  // LOGIN
  // ----------------------------------

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      Alert.alert('Missing information', 'Enter your email and password.');
      return;
    }

    setAuthLoading(true);

    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (error) throw error;

      setSession(data.session);
      setCurrentUserId(data.user.id);
      setScreen('App');
      setTab('Home');

      Alert.alert('Welcome to WorldLink', 'Login successful.');
    } catch (error) {
      Alert.alert('Login failed', error.message);
    } finally {
      setAuthLoading(false);
    }
  };

  // ----------------------------------
  // REGISTRATION
  // ----------------------------------

  const handleRegister = async () => {
    const cleanUsername = username.trim().replace(/^@/, '');

    if (
      !name.trim() ||
      !cleanUsername ||
      !phone.trim() ||
      !email.trim() ||
      !password
    ) {
      Alert.alert('Missing information', 'Complete all registration fields.');
      return;
    }

    if (!/^[a-zA-Z0-9_]{3,20}$/.test(cleanUsername)) {
      Alert.alert(
        'Invalid username',
        'Username must contain 3–20 letters, numbers or underscores.'
      );
      return;
    }

    if (password.length < 6) {
      Alert.alert(
        'Password error',
        'Password must contain at least 6 characters.'
      );
      return;
    }

    setAuthLoading(true);

    try {
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          data: {
            display_name: name.trim(),
            username: cleanUsername,
            phone: phone.trim(),
          },
        },
      });

      if (error) throw error;

      if (data.session) {
        setSession(data.session);
        setCurrentUserId(data.user.id);
        setScreen('App');
        setTab('Home');
      } else {
        Alert.alert(
          'Registration successful',
          'Check your email to verify your account before logging in.'
        );

        setAuthMode('login');
      }
    } catch (error) {
      Alert.alert('Registration failed', error.message);
    } finally {
      setAuthLoading(false);
    }
  };

  // ----------------------------------
  // LOGOUT
  // ----------------------------------

  const handleLogout = async () => {
    Alert.alert(
      'Log out',
      'Are you sure you want to log out of WorldLink?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Log out',
          style: 'destructive',
          onPress: async () => {
            try {
              const { error } = await supabase.auth.signOut();

              if (error) throw error;

              setSession(null);
              setCurrentUserId(null);
              setScreen('Login');
              setTab('Home');
              setPassword('');
            } catch (error) {
              Alert.alert('Logout failed', error.message);
            }
          },
        },
      ]
    );
  };

  // ----------------------------------
  // NAVIGATION
  // ----------------------------------

  const navigate = (destination, params = {}) => {
    if (destination === 'Create') {
      setCreateMenuVisible(true);
      return;
    }

    if (destination === 'Activity') {
      setActivityInitialTab(params?.initialTab || 'ai');
    }

    setCreateMenuVisible(false);
    setScreen('App');
    setTab(destination);
  };

  const goBack = () => {
    setCreateMenuVisible(false);
    setScreen('App');
    setTab('Home');
  };

  const openCreate = (type) => {
    setCreateMenuVisible(false);
    setTab('Create');
    setScreen('App');
    setCreateType(type);
  };

  const navigation = {
    navigate: (destination, params) => navigate(destination, params),
    goBack: () => goBack(),
    replace: (destination, params) => navigate(destination, params),
  };

  // ----------------------------------
  // HEADER
  // ----------------------------------

  const Header = () => (
    <View style={styles.header}>
      <TouchableOpacity
        style={styles.brandContainer}
        onPress={() => navigate('Home')}
      >
        <Text style={styles.logo}>🌍</Text>

        <View>
          <Text style={styles.brand}>
            World<Text style={{ color: C.purple }}>Link</Text>
          </Text>

          <Text style={styles.tagline}>
            CONNECT BEYOND BORDERS
          </Text>
        </View>
      </TouchableOpacity>

      <View style={styles.headerActions}>
        <TouchableOpacity
          style={styles.headerButton}
          onPress={() => navigate('Buy Data')}
        >
          <Ionicons name="cellular-outline" size={23} color="#55A5FF" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.headerButton}
          onPress={() => navigate('Notifications')}
        >
          <Ionicons name="heart-outline" size={24} color={C.white} />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.headerButton}
          onPress={() => navigate('Menu')}
        >
          <Ionicons name="menu-outline" size={26} color={C.white} />
        </TouchableOpacity>
      </View>
    </View>
  );

  // ----------------------------------
  // CREATE MENU
  // ----------------------------------

  const CreateMenu = () => (
    <Modal
      visible={createMenuVisible}
      transparent
      animationType="slide"
      onRequestClose={() => setCreateMenuVisible(false)}
    >
      <TouchableOpacity
        style={styles.modalOverlay}
        activeOpacity={1}
        onPress={() => setCreateMenuVisible(false)}
      >
        <View style={styles.createMenu}>
          <View style={styles.modalHandle} />

          <Text style={styles.createTitle}>Create</Text>

          {[
            { name: 'Post', icon: 'images-outline' },
            { name: 'Reel', icon: 'play-circle-outline' },
            { name: 'Story', icon: 'add-circle-outline' },
            { name: 'Live', icon: 'radio-outline' },
          ].map((item) => (
            <TouchableOpacity
              key={item.name}
              style={styles.createOption}
              onPress={() => openCreate(item.name)}
            >
              <Ionicons
                name={item.icon}
                size={25}
                color={C.white}
              />

              <Text style={styles.createOptionText}>
                Create {item.name}
              </Text>

              <Ionicons
                name="chevron-forward"
                size={20}
                color={C.muted}
              />
            </TouchableOpacity>
          ))}

          <TouchableOpacity
            style={styles.cancelButton}
            onPress={() => setCreateMenuVisible(false)}
          >
            <Text style={styles.cancelText}>Cancel</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </Modal>
  );

  // ----------------------------------
  // BOTTOM NAVIGATION
  // ----------------------------------

  const BottomNavigation = () => (
    <View style={styles.bottomNav}>
      {NAV_ITEMS.map((item) => {
        const active = tab === item.name;

        return (
          <TouchableOpacity
            key={item.name}
            style={styles.navItem}
            onPress={() => navigate(item.name)}
          >
            <Ionicons
              name={active ? item.activeIcon : item.icon}
              size={27}
              color={active ? '#65A5FF' : C.white}
            />
          </TouchableOpacity>
        );
      })}

      <TouchableOpacity
        style={styles.navItem}
        onPress={() => navigate('Create')}
      >
        <Ionicons name="add-circle-outline" size={27} color={C.white} />
      </TouchableOpacity>
    </View>
  );

  // ----------------------------------
  // SCREEN ROUTER
  // ----------------------------------

  const renderScreen = () => {
    switch (tab) {
      case 'Home':
        return (
          <HomeScreen
            currentUserId={currentUserId}
            navigation={navigation}
          />
        );

      case 'Stories':
        return (
          <StoriesScreen
            currentUserId={currentUserId}
            navigation={navigation}
          />
        );

      case 'Reels':
        return (
          <ReelsScreen
            currentUserId={currentUserId}
            navigation={navigation}
          />
        );

      case 'Create':
        return (
          <CreateScreen
            currentUserId={currentUserId}
            navigation={navigation}
            initialType={createType}
            createType={createType}
          />
        );

      case 'Discover':
        return (
          <DiscoverScreen
            currentUserId={currentUserId}
            navigation={navigation}
          />
        );

      case 'Profile':
        return (
          <ProfileScreen
            currentUserId={currentUserId}
            navigation={navigation}
          />
        );

      case 'Messages':
        return (
          <MessagesScreen
            currentUserId={currentUserId}
            navigation={navigation}
          />
        );

      case 'Notifications':
        return (
          <NotificationScreen
            currentUserId={currentUserId}
            navigation={navigation}
          />
        );

      case 'Menu':
        return (
          <MenuScreen
            currentUserId={currentUserId}
            navigation={navigation}
            onLogout={handleLogout}
          />
        );

      case 'Buy Data':
        return (
          <BuydataScreen
            currentUserId={currentUserId}
            navigation={navigation}
          />
        );

      case 'Security':
        return (
          <SecurityScreen
            currentUserId={currentUserId}
            navigation={navigation}
          />
        );

      case 'AdminVerification':
        return <AdminVerificationScreen navigation={navigation} />;

      case 'Terms':
        return <TermsScreen navigation={navigation} readOnly />;

      case 'Activity':
        return (
          <ActivityScreen
            currentUserId={currentUserId}
            navigation={navigation}
            initialTab={activityInitialTab}
          />
        );

      default:
        return (
          <HomeScreen
            currentUserId={currentUserId}
            navigation={navigation}
          />
        );
    }
  };

  // ----------------------------------
  // AUTHENTICATION SCREEN
  // ----------------------------------

  const AuthenticationScreen = () => (
    <SafeAreaView style={styles.safe}>
      <StatusBar
        barStyle="light-content"
        backgroundColor={C.background}
      />

      <KeyboardAvoidingView
        style={styles.authContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.authContent}
        >
          <Text style={styles.authLogo}>🌍</Text>

          <Text style={styles.authBrand}>
            World<Text style={{ color: C.purple }}>Link</Text>
          </Text>

          <Text style={styles.authTagline}>
            CONNECT BEYOND BORDERS
          </Text>

          <View style={styles.authCard}>
            <Text style={styles.authTitle}>
              {authMode === 'login'
                ? 'Welcome Back'
                : 'Create Your Account'}
            </Text>

            <Text style={styles.authDescription}>
              {authMode === 'login'
                ? 'Sign in and reconnect with your world.'
                : 'Join the WorldLink community.'}
            </Text>

            {authMode === 'register' && (
              <>
                <TextInput
                  style={styles.input}
                  placeholder="Full name"
                  placeholderTextColor={C.muted}
                  value={name}
                  onChangeText={setName}
                />

                <TextInput
                  style={styles.input}
                  placeholder="Username"
                  placeholderTextColor={C.muted}
                  autoCapitalize="none"
                  value={username}
                  onChangeText={setUsername}
                />

                <TextInput
                  style={styles.input}
                  placeholder="Phone number"
                  placeholderTextColor={C.muted}
                  keyboardType="phone-pad"
                  value={phone}
                  onChangeText={setPhone}
                />
              </>
            )}

            <TextInput
              style={styles.input}
              placeholder="Email address"
              placeholderTextColor={C.muted}
              keyboardType="email-address"
              autoCapitalize="none"
              value={email}
              onChangeText={setEmail}
            />

            <TextInput
              style={styles.input}
              placeholder="Password"
              placeholderTextColor={C.muted}
              secureTextEntry
              value={password}
              onChangeText={setPassword}
            />

            <TouchableOpacity
              style={[styles.authButton, authLoading && { opacity: 0.6 }]}
              onPress={authMode === 'login' ? handleLogin : handleRegister}
              disabled={authLoading}
            >
              {authLoading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.authButtonText}>
                  {authMode === 'login' ? 'LOG IN' : 'CREATE ACCOUNT'}
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.switchAuth}
              onPress={() =>
                setAuthMode(authMode === 'login' ? 'register' : 'login')
              }
            >
              <Text style={styles.switchAuthText}>
                {authMode === 'login'
                  ? 'New to WorldLink? Create account'
                  : 'Already registered? Log in'}
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.footerText}>
            WORLDLINK • CONNECT • SHARE • BELONG
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );

  // ----------------------------------
  // LOADING
  // ----------------------------------

  if (loading) {
    return (
      <SafeAreaView style={styles.loadingScreen}>
        <StatusBar barStyle="light-content" />

        <ActivityIndicator size="large" color={C.blue} />

        <Text style={styles.loadingText}>
          Connecting to WorldLink...
        </Text>
      </SafeAreaView>
    );
  }

  // ----------------------------------
  // AUTHENTICATION ROUTE
  // ----------------------------------

  if (!session || !currentUserId || screen === 'Login') {
    return AuthenticationScreen();
  }

  // ----------------------------------
  // MAIN APPLICATION
  // ----------------------------------

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar
        barStyle="light-content"
        backgroundColor={C.background}
      />

      <Header />

      <View style={styles.screenContainer}>
        {renderScreen()}
      </View>

      {tab !== 'Buy Data' &&
        tab !== 'Notifications' &&
        tab !== 'Security' &&
        tab !== 'AdminVerification' &&
        tab !== 'Menu' &&
        tab !== 'Terms' && (
          <BottomNavigation />
        )}

      <CreateMenu />
    </SafeAreaView>
  );
}

// ----------------------------------
// WORLDLINK STYLES
// ----------------------------------

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: C.background,
  },

  header: {
    height: 70,
    paddingHorizontal: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: C.background,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },

  brandContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },

  logo: {
    fontSize: 31,
    marginRight: 7,
  },

  brand: {
    color: C.white,
    fontSize: 21,
    fontWeight: '900',
  },

  tagline: {
    color: C.muted,
    fontSize: 8,
    letterSpacing: 1,
  },

  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },

  headerButton: {
    width: 39,
    height: 39,
    borderRadius: 12,
    backgroundColor: C.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },

  screenContainer: {
    flex: 1,
    paddingHorizontal: 12,
    paddingTop: 12,
  },

  bottomNav: {
    height: 65,
    backgroundColor: C.surface,
    borderTopWidth: 1,
    borderTopColor: C.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },

  navItem: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
  },

  loadingScreen: {
    flex: 1,
    backgroundColor: C.background,
    alignItems: 'center',
    justifyContent: 'center',
  },

  loadingText: {
    color: C.white,
    marginTop: 15,
    fontSize: 14,
  },

  authContainer: {
    flex: 1,
  },

  authContent: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 22,
  },

  authLogo: {
    fontSize: 65,
    textAlign: 'center',
  },

  authBrand: {
    color: C.white,
    fontSize: 35,
    fontWeight: '900',
    textAlign: 'center',
  },

  authTagline: {
    color: C.muted,
    textAlign: 'center',
    fontSize: 10,
    letterSpacing: 2,
    marginBottom: 25,
  },

  authCard: {
    backgroundColor: C.card,
    padding: 20,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: C.border,
  },

  authTitle: {
    color: C.white,
    fontSize: 25,
    fontWeight: '900',
  },

  authDescription: {
    color: C.muted,
    fontSize: 12,
    marginTop: 7,
    marginBottom: 20,
  },

  input: {
    backgroundColor: C.surface,
    borderColor: C.border,
    borderWidth: 1,
    borderRadius: 13,
    padding: 15,
    color: C.white,
    marginBottom: 13,
    fontSize: 14,
  },

  authButton: {
    backgroundColor: C.blue,
    padding: 16,
    borderRadius: 13,
    alignItems: 'center',
    marginTop: 5,
  },

  authButtonText: {
    color: C.white,
    fontSize: 14,
    fontWeight: '900',
  },

  switchAuth: {
    padding: 17,
    alignItems: 'center',
  },

  switchAuthText: {
    color: '#65A5FF',
    fontWeight: '800',
    fontSize: 12,
  },

  footerText: {
    color: C.muted,
    textAlign: 'center',
    fontSize: 9,
    marginTop: 20,
  },

  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'flex-end',
  },

  createMenu: {
    backgroundColor: C.card,
    borderTopLeftRadius: 25,
    borderTopRightRadius: 25,
    borderWidth: 1,
    borderColor: C.border,
    paddingHorizontal: 20,
    paddingTop: 12,
    paddingBottom: 30,
  },

  modalHandle: {
    width: 45,
    height: 5,
    borderRadius: 5,
    backgroundColor: C.muted,
    alignSelf: 'center',
    marginBottom: 20,
  },

  createTitle: {
    color: C.white,
    fontSize: 23,
    fontWeight: '900',
    marginBottom: 15,
  },

  createOption: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 17,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
    gap: 15,
  },

  createOptionText: {
    flex: 1,
    color: C.white,
    fontSize: 15,
    fontWeight: '700',
  },

  cancelButton: {
    marginTop: 18,
    backgroundColor: C.surface,
    borderRadius: 12,
    padding: 15,
    alignItems: 'center',
  },

  cancelText: {
    color: C.white,
    fontWeight: '800',
  },
});
