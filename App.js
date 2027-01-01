import React, { useEffect, useRef, useState } from 'react';


import {
  View,
  Image,
  AppState,
  SafeAreaView,
  Text as NativeText,
  TextInput as NativeTextInput,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  StatusBar,
  Alert,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Modal,
  Linking,
} from 'react-native';
import { translate, setTranslationLanguage, LocalizedText as Text, LocalizedTextInput as TextInput } from './translations';

import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

import { supabase } from './supabase';
import * as SecureStore from 'expo-secure-store';
import * as Crypto from 'expo-crypto';
import * as LocalAuthentication from 'expo-local-authentication';

// EXISTING WORLDLINK SCREENS
import HomeScreen from './HomeScreen';
import StoriesScreen from './StoriesScreen';
import ReelsScreen from './ReelsScreen';
import CreateScreen from './CreateScreen';
import DiscoverScreen from './DiscoverScreen';
import ProfileScreen from './ProfileScreen';
import MemberProfileScreen from './MemberProfileScreen';
import FollowersFollowingScreen from './FollowersFollowingScreen';
import MessagesScreen from './MessagesScreen';
import NotificationScreen from './NotificationScreen';
import MenuScreen from './MenuScreen';
import BuydataScreen from './BuydataScreen';
import SecurityScreen from './SecurityScreen';
import ActivityScreen from './ActivityScreen';
import AdminVerificationScreen from './AdminVerificationScreen';
import TermsScreen from './TermsScreen';
import MusicSearchScreen from './MusicSearchScreen';
import NotesScreen from './NotesScreen';
import LinkAIScreen from './LinkAIScreen';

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
  { name: 'Home', label: 'Home', icon: 'home-outline', activeIcon: 'home' },
  { name: 'Discover', label: 'Search', icon: 'search-outline', activeIcon: 'search' },
  { name: 'Favourites', label: 'Favourites', icon: 'star-outline', activeIcon: 'star' },
  { name: 'Reels', label: 'Reels', icon: 'play-outline', activeIcon: 'play' },
  { name: 'Messages', label: 'Messages', icon: 'paper-plane-outline', activeIcon: 'paper-plane' },
  { name: 'Profile', label: 'Profile', icon: 'person-outline', activeIcon: 'person' },
];

export default function App() {
  const onboardingInProgress = useRef(false);
  const [session, setSession] = useState(null);
  const [currentUserId, setCurrentUserId] = useState(null);
  const [profileAvatarUrl, setProfileAvatarUrl] = useState(null);
  const [savedLoginEmail, setSavedLoginEmail] = useState('');

  const [screen, setScreen] = useState('Login');
  const [tab, setTab] = useState('Home');
  const [routeParams, setRouteParams] = useState({});
  const [pendingProfileUsername, setPendingProfileUsername] = useState(null);

  const [loading, setLoading] = useState(true);
  const [offline, setOffline] = useState(false);
  const [onboardingPin, setOnboardingPin] = useState('');
  const [onboardingPinConfirm, setOnboardingPinConfirm] = useState('');
  const [unlockPin, setUnlockPin] = useState('');
  const [unlockBusy, setUnlockBusy] = useState(false);
  const [onboardingPinBusy, setOnboardingPinBusy] = useState(false);
  const [selectedLanguage, setSelectedLanguage] = useState('en-US');
  const t = key => translate(selectedLanguage, key);
  useEffect(() => { setTranslationLanguage(selectedLanguage); }, [selectedLanguage]);
  const [contentRulesAccepted, setContentRulesAccepted] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [errorDialog, setErrorDialog] = useState({ visible: false, title: '', message: '', buttons: [] });

  const closeNotice = () => setErrorDialog(current => ({ ...current, visible: false }));

  const showError = (title, message) => {
    setErrorDialog({
      visible: true,
      title,
      message: String(message || 'Something went wrong. Please try again.'),
      buttons: [{ text: 'OK', style: 'default' }],
    });
  };

  // Route every React Native Alert.alert call from every screen through
  // the same branded WorldLink notice modal while preserving button actions.
  useEffect(() => {
    const nativeAlert = Alert.alert;
    Alert.alert = (title, message, buttons, options) => {
      setErrorDialog({
        visible: true,
        title: String(title || 'WorldLink'),
        message: String(message || ''),
        buttons: Array.isArray(buttons) && buttons.length
          ? buttons
          : [{ text: 'OK', style: 'default' }],
      });
    };
    return () => { Alert.alert = nativeAlert; };
  }, []);

  const [authMode, setAuthMode] = useState('login');

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authMethod, setAuthMethod] = useState('email');
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpPhone, setOtpPhone] = useState('');
  const otpInputRefs = useRef([]);

  const [createMenuVisible, setCreateMenuVisible] = useState(false);
  const [createType, setCreateType] = useState('Post');

  const [activityInitialTab, setActivityInitialTab] = useState('ai');

  const ACCOUNT_INDEX_KEY = 'worldlink_saved_account_ids_v1';
  // Store account identifiers only. Supabase rotates refresh tokens, so a
  // copied refresh token becomes stale and must never be reused for switching.
  const rememberAccountSession = async (activeSession) => {
    if (!activeSession?.user?.id) return;
    try {
      const userId = activeSession.user.id;
      await SecureStore.setItemAsync(`worldlink_account_${userId}`, JSON.stringify({
        userId,
        email: activeSession.user.email || '',
      }));
      const raw = await SecureStore.getItemAsync(ACCOUNT_INDEX_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      const ids = Array.isArray(parsed) ? parsed.filter(id => typeof id === 'string') : [];
      await SecureStore.setItemAsync(
        ACCOUNT_INDEX_KEY,
        JSON.stringify([userId, ...ids.filter(id => id !== userId)].slice(0, 5))
      );
    } catch (error) {
      console.log('Could not save account details securely:', error.message);
    }
  };

  const routedUserRef = useRef(null);
  const routeAuthenticatedUser = async userId => {
    setCurrentUserId(userId || null);
    if (!userId) { routedUserRef.current = null; setScreen('Login'); return; }
    if (routedUserRef.current === userId) return;
    routedUserRef.current = userId;
    try {
      const storedPin = await SecureStore.getItemAsync(`worldlink_pin_${userId}`);
      if (storedPin) {
        const biometricEnabled = await SecureStore.getItemAsync(`worldlink_biometric_${userId}`);
        if (biometricEnabled === 'true') {
          const available = await LocalAuthentication.hasHardwareAsync();
          const enrolled = await LocalAuthentication.isEnrolledAsync();
          if (available && enrolled) {
            const result = await LocalAuthentication.authenticateAsync({ promptMessage: 'Unlock WorldLink', cancelLabel: 'Use PIN', disableDeviceFallback: true });
            if (result.success) { setScreen('App'); setTab('Home'); return; }
          }
        }
        setUnlockPin('');
        setScreen('PinUnlock');
      } else {
        setScreen('App');
      }
    } catch (error) {
      console.warn('WorldLink secure unlock unavailable:', error.message);
      setScreen('PinUnlock');
    }
  };

  // ----------------------------------
  // SUPABASE AUTHENTICATION
  // ----------------------------------

  useEffect(() => {
    const connectivityTimer = setInterval(async () => {
      try {
        await fetch('https://tsserwonobwoolkfqhxl.supabase.co/auth/v1/health');
        // Keep the current screen stable after reconnection; the splash offers a retry.
      } catch {
        setOffline(true);
        setScreen('Splash');
      }
    }, 12000);
    return () => clearInterval(connectivityTimer);
  }, []);

  useEffect(() => {
    let mounted = true;

    const initializeAuth = async () => {
      try {
        const savedLanguage = await SecureStore.getItemAsync('worldlink_language');
        if (savedLanguage) setSelectedLanguage(savedLanguage);
        const rememberedEmail = await SecureStore.getItemAsync('worldlink_saved_login_email');
        if (rememberedEmail) { setSavedLoginEmail(rememberedEmail); setEmail(rememberedEmail); }
        // Check actual connectivity because getSession can succeed from local storage while offline.
        await fetch('https://tsserwonobwoolkfqhxl.supabase.co/auth/v1/health');
        const { data, error } = await supabase.auth.getSession();

        if (error) throw error;
        if (!mounted) return;

        const activeSession = data.session;

        setSession(activeSession);
        if (activeSession) rememberAccountSession(activeSession);
        setCurrentUserId(activeSession?.user?.id || null);

        if (activeSession?.user) await routeAuthenticatedUser(activeSession.user.id);
        else setScreen('Login');
        setOffline(false);
      } catch (error) {
        console.log('WorldLink authentication error:', error.message);

        const invalidRefreshToken =
          error?.code === 'refresh_token_not_found' ||
          /refresh_token_not_found|invalid refresh token|refresh token.*not found/i.test(error?.message || '');

        if (mounted && invalidRefreshToken) {
          // A stale/missing refresh token is an expired local session, not an
          // internet outage. Clear only this device's session and request login.
          try { await supabase.auth.signOut({ scope: 'local' }); } catch (_) {}
          setSession(null);
          setCurrentUserId(null);
          routedUserRef.current = null;
          setScreen('Login');
          setOffline(false);
        } else if (mounted) {
          setScreen('Splash');
          setOffline(true);
        }
      } finally {
        if (mounted) setLoading(false);
      }
    };

    initializeAuth();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, newSession) => {
      if (!mounted || onboardingInProgress.current) return;

      setSession(newSession);
      setCurrentUserId(newSession?.user?.id || null);
      if (newSession) rememberAccountSession(newSession);

      if (newSession?.user) routeAuthenticatedUser(newSession.user.id);
      else { routedUserRef.current = null; setScreen('Login'); }
      setOffline(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, []);


  useEffect(() => {
    if (!currentUserId) {
      setProfileAvatarUrl(null);
      return;
    }
    let active = true;
    const loadAvatar = async () => {
      const { data, error } = await supabase.from('profiles')
        .select('avatar_url, preferred_language').eq('id', currentUserId).maybeSingle();
      if (!error && active) {
        setProfileAvatarUrl(data?.avatar_url || null);
        const profileLanguage = data?.preferred_language;
        if (profileLanguage && ['en-US','en-GB','pt','es','fr','sw','ar','de','hi','zh'].includes(profileLanguage)) {
          setSelectedLanguage(profileLanguage);
          SecureStore.setItemAsync('worldlink_language', profileLanguage).catch(() => {});
        }
      }
    };
    loadAvatar();
    const channel = supabase.channel('bottom-profile-avatar-' + currentUserId)
      .on('postgres_changes', {
        event: '*', schema: 'public', table: 'profiles',
        filter: 'id=eq.' + currentUserId,
      }, payload => {
        if (active) setProfileAvatarUrl(payload.new?.avatar_url || null);
      }).subscribe();
    return () => {
      active = false;
      supabase.removeChannel(channel);
    };
  }, [currentUserId]);

  useEffect(() => {
    if (!currentUserId) return;
    let alive = true;
    const writePresence = async online => {
      if (!alive) return;
      const { error } = await supabase.from('worldlink_presence').upsert({
        user_id: currentUserId, is_online: online, last_seen: new Date().toISOString(),
      }, { onConflict: 'user_id' });
      if (error) console.warn('Online status update failed:', error.message);
    };
    writePresence(AppState.currentState === 'active');
    const heartbeat = setInterval(() => {
      if (AppState.currentState === 'active') writePresence(true);
    }, 60000);
    const stateListener = AppState.addEventListener('change', state => writePresence(state === 'active'));
    return () => {
      alive = false;
      clearInterval(heartbeat);
      stateListener.remove();
      supabase.from('worldlink_presence').upsert({
        user_id: currentUserId, is_online: false, last_seen: new Date().toISOString(),
      }, { onConflict: 'user_id' }).then(({ error }) => {
        if (error) console.warn('Offline status update failed:', error.message);
      });
    };
  }, [currentUserId]);

  // ----------------------------------
  // LOGIN
  // ----------------------------------

  const handleLogin = async () => {
    if (!email.trim() || !password.trim()) {
      showError('Missing information', 'Enter your email address and password to continue.');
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
      await rememberAccountSession(data.session);
      setCurrentUserId(data.user.id);
      await routeAuthenticatedUser(data.user.id);
      setTab('Home');

      Alert.alert(
        'Save your login information?',
        'Save your email on this device for quicker sign-in next time? Your password will never be saved here.',
        [
          { text: 'Not now', style: 'cancel', onPress: async () => {
            await SecureStore.deleteItemAsync('worldlink_saved_login_email');
            setSavedLoginEmail('');
          } },
          { text: 'Save', onPress: async () => {
            try {
              await SecureStore.setItemAsync('worldlink_saved_login_email', email.trim());
              setSavedLoginEmail(email.trim());
            } catch (saveError) {
              showError('Could not save login information', saveError.message);
            }
          } },
        ],
      );
    } catch (error) {
      showError('Login unsuccessful', error.message);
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
      showError('Complete your details', 'Fill in all the required fields before creating your account.');
      return;
    }

    if (!/^[a-zA-Z0-9_]{3,20}$/.test(cleanUsername)) {
      showError('Invalid username', 'Use 3–20 letters, numbers or underscores.');
      return;
    }

    if (password.length < 6) {
      showError('Password too short', 'Your password must contain at least 6 characters.');
      return;
    }

    setAuthLoading(true);
    onboardingInProgress.current = true;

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
        await rememberAccountSession(data.session);
        setCurrentUserId(data.user.id);
        setScreen('LanguageOnboarding');
        setTab('Home');
      } else {
        onboardingInProgress.current = false;
        showError('Confirm your email', 'Your WorldLink account has been created. Check your inbox for the confirmation link, then return here and log in.');
        setAuthMode('login');
      }
    } catch (error) {
      onboardingInProgress.current = false;
      if (/network|fetch|internet|offline|timeout/i.test(error.message || '')) {
        setOffline(true);
        setScreen('Splash');
      } else showError('Registration unsuccessful', error.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const saveLanguageAndContinue = async () => {
    try {
      await SecureStore.setItemAsync('worldlink_language', selectedLanguage);
      if (currentUserId) {
        const { error } = await supabase.from('profiles')
          .update({ preferred_language: selectedLanguage })
          .eq('id', currentUserId);
        if (error) throw error;
      }
      setScreen('TermsOnboarding');
    } catch (error) { showError('Could not save language', error.message || 'Please try again.'); }
  };

  const acceptTermsAndContinue = async () => {
    if (!currentUserId) {
      showError('Account session missing', 'Please sign in again before continuing.');
      return;
    }
    setAuthLoading(true);
    try {
      const { error } = await supabase.from('worldlink_terms_acceptances').upsert({
        user_id: currentUserId,
        terms_version: '2026-12-29',
        accepted_at: new Date().toISOString(),
      }, { onConflict: 'user_id' });
      if (error) throw error;
      setScreen('ContentPledge');
    } catch (error) {
      showError('Could not save acceptance', error.message || 'Please try again.');
    } finally {
      setAuthLoading(false);
    }
  };

  const acceptContentRules = async () => {
    if (!contentRulesAccepted) {
      showError('Please confirm', 'Confirm that you will follow the WorldLink content rules before continuing.');
      return;
    }
    setAuthLoading(true);
    try {
      const { error } = await supabase.from('worldlink_content_acceptances').upsert({
        user_id: currentUserId,
        policy_version: '2026-12-29',
        accepted_at: new Date().toISOString(),
        no_nudity_confirmed: true,
      }, { onConflict: 'user_id' });
      if (error) throw error;
      setScreen('PinSetup');
    } catch (error) {
      showError('Could not save confirmation', error.message || 'Please try again.');
    } finally { setAuthLoading(false); }
  };

  const saveOnboardingPin = async () => {
    if (!/^[0-9]{6}$/.test(onboardingPin)) {
      showError('Invalid passcode', 'Choose exactly six digits for your WorldLink app PIN.');
      return;
    }
    if (onboardingPin !== onboardingPinConfirm) {
      showError('Passcodes do not match', 'Enter the same six digits in both fields.');
      return;
    }
    setOnboardingPinBusy(true);
    try {
      const randomBytes = await Crypto.getRandomBytesAsync(16);
      const salt = Array.from(randomBytes).map(byte => byte.toString(16).padStart(2, '0')).join('');
      const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${salt}:${onboardingPin}`);
      await SecureStore.setItemAsync(`worldlink_pin_${currentUserId}`, JSON.stringify({ salt, hash }));
      const hardware = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (hardware && enrolled) {
        const result = await LocalAuthentication.authenticateAsync({
          promptMessage: 'Enable fingerprint or face unlock for WorldLink',
          cancelLabel: 'Skip for now',
          disableDeviceFallback: false,
        });
        if (result.success) await SecureStore.setItemAsync(`worldlink_biometric_${currentUserId}`, 'true');
      }
      setOnboardingPin('');
      setOnboardingPinConfirm('');
      onboardingInProgress.current = false;
      setScreen('App');
      setTab('Home');
      Alert.alert('Welcome to WorldLink', 'Your account and app security are ready.');
    } catch (error) {
      showError('Could not set up security', error.message || 'Please try again.');
    } finally {
      setOnboardingPinBusy(false);
    }
  };

  const retryConnection = async () => {
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.getSession();
      if (error) throw error;
      setSession(data.session);
      setCurrentUserId(data.session?.user?.id || null);
      if (data.session?.user) await routeAuthenticatedUser(data.session.user.id);
      else setScreen('Login');
      setOffline(false);
    } catch (error) {
      setOffline(true);
    } finally {
      setLoading(false);
    }
  };

  // ----------------------------------
  // PHONE NUMBER OTP AUTHENTICATION
  // ----------------------------------

  const normalizePhoneNumber = (value) => {
    let cleaned = String(value || '').trim().replace(/[\s().-]/g, '');
    if (cleaned.startsWith('00')) cleaned = '+' + cleaned.slice(2);
    if (cleaned.startsWith('0')) cleaned = '+254' + cleaned.slice(1);
    else if (/^254\d+$/.test(cleaned)) cleaned = '+' + cleaned;
    else if (/^\d{9}$/.test(cleaned)) cleaned = '+254' + cleaned;
    return cleaned;
  };

  const handleSendPhoneOtp = async () => {
    const formattedPhone = normalizePhoneNumber(phone);
    if (!/^\+[1-9]\d{7,14}$/.test(formattedPhone)) {
      showError('Check your phone number', 'Enter a valid number with country code, for example +254712345678.');
      return;
    }

    const cleanUsername = username.trim().replace(/^@/, '');
    if (authMode === 'register') {
      if (!name.trim() || !cleanUsername) {
        showError('Complete your details', 'Enter your full name and username before creating your account.');
        return;
      }
      if (!/^[a-zA-Z0-9_]{3,20}$/.test(cleanUsername)) {
        showError('Invalid username', 'Use 3–20 letters, numbers or underscores.');
        return;
      }
    }

    setAuthLoading(true);
    try {
      const options = {
        shouldCreateUser: authMode === 'register',
        ...(authMode === 'register' ? {
          data: {
            display_name: name.trim(),
            username: cleanUsername,
            phone: formattedPhone,
          },
        } : {}),
      };
      const { error } = await supabase.auth.signInWithOtp({
        phone: formattedPhone,
        options,
      });
      if (error) throw error;

      setPhone(formattedPhone);
      setOtpPhone(formattedPhone);
      setOtpCode('');
      setOtpSent(true);
      Alert.alert('Verification code sent', 'Check your SMS messages for the WorldLink verification code.');    } catch (error) {
      showError('Could not send code', error.message);
    } finally {
      setAuthLoading(false);
    }
  };

  const handleVerifyPhoneOtp = async () => {
    const token = otpCode.replace(/\s/g, '');
    if (!/^\d{6}$/.test(token)) {
      showError('Enter verification code', 'Enter the 6-digit code sent to your phone.');
      return;
    }

    setAuthLoading(true);
    try {
      const { data, error } = await supabase.auth.verifyOtp({
        phone: otpPhone,
        token,
        type: 'sms',
      });
      if (error) throw error;
      if (!data.session || !data.user) throw new Error('The code was accepted but no login session was returned. Please try again.');

      setSession(data.session);
      await rememberAccountSession(data.session);
      setCurrentUserId(data.user.id);
      setOtpSent(false);
      setOtpCode('');

      if (authMode === 'register') {
        // Phone registration must continue through the same onboarding as
        // email registration: language, Terms, content pledge and app PIN.
        onboardingInProgress.current = true;
        setScreen('LanguageOnboarding');
        setTab('Home');
        Alert.alert('Phone verified', 'Your account has been created. Continue with the WorldLink setup.');
      } else {
        setScreen('App');
        setTab('Home');
        Alert.alert('Welcome to WorldLink', 'Login successful.');
      }
    } catch (error) {
      showError('Verification unsuccessful', error.message);
    } finally {
      setAuthLoading(false);
    }
  };

  // ----------------------------------
  // SWITCH / ADD ACCOUNT
  // ----------------------------------

  const handleSwitchAccount = async () => {
    try {
      if (session) await rememberAccountSession(session);

      const raw = await SecureStore.getItemAsync(ACCOUNT_INDEX_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      const ids = Array.isArray(parsed) ? parsed.filter(id => typeof id === 'string') : [];
      const accounts = [];

      for (const id of ids) {
        const saved = await SecureStore.getItemAsync(`worldlink_account_${id}`);
        if (!saved) continue;
        try {
          const account = JSON.parse(saved);
          if (account?.userId) {
            const safeAccount = {
              userId: account.userId,
              email: typeof account.email === 'string' ? account.email : '',
            };
            accounts.push(safeAccount);
            // Migrate old records by removing their copied access/refresh tokens.
            await SecureStore.setItemAsync(
              `worldlink_account_${id}`,
              JSON.stringify(safeAccount)
            );
          }
        } catch (_) {}
      }

      const otherAccounts = accounts.filter(account => account.userId !== currentUserId);
      const options = otherAccounts.slice(0, 4).map(account => ({
        text: account.email || `Account ${account.userId.slice(0, 8)}`,
        onPress: async () => {
          try {
            // Never call setSession with a previously saved refresh token.
            // Tokens rotate; ask the member to authenticate this account again.
            await supabase.auth.signOut({ scope: 'local' });
            setSession(null);
            setCurrentUserId(null);
            routedUserRef.current = null;
            setScreen('Login');
            setTab('Home');
            setEmail(account.email);
            setPassword('');
            setAuthMode('login');
            setAuthMethod('email');
            setOtpSent(false);
            setOtpCode('');
            setShowPassword(false);
            showError(
              'Sign in to continue',
              'This account is ready. Enter its password to create a fresh secure session.'
            );
          } catch (error) {
            showError('Could not switch account', error.message);
          }
        },
      }));

      options.push({
        text: 'Add another account',
        onPress: async () => {
          try {
            await supabase.auth.signOut({ scope: 'local' });
            setSession(null);
            setCurrentUserId(null);
            routedUserRef.current = null;
            setScreen('Login');
            setTab('Home');
            setEmail('');
            setPassword('');
            setAuthMode('login');
            setAuthMethod('email');
            setOtpSent(false);
            setOtpCode('');
            setShowPassword(false);
          } catch (error) {
            showError('Could not add account', error.message);
          }
        },
      });
      options.push({ text: 'Cancel', style: 'cancel' });
      Alert.alert('Switch account', 'Choose an account. For security, you will sign in again to refresh its session.', options);
    } catch (error) {
      showError('Could not switch account', error.message);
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
              const { error } = await supabase.auth.signOut({ scope: 'local' });

              if (error) throw error;

              setSession(null);
              setCurrentUserId(null);
              setScreen('Login');
              setTab('Home');
              setPassword('');
            } catch (error) {
              showError('Could not log out', error.message);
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
      if (params?.initialType || params?.type) {
        setCreateType(params.initialType || params.type);
        setRouteParams(params);
        setCreateMenuVisible(false);
        setTab('Create');
        setScreen('App');
      } else {
        setCreateMenuVisible(true);
      }
      return;
    }

    if (destination === 'Activity') {
      setActivityInitialTab(params?.initialTab || 'ai');
    }

    setCreateMenuVisible(false);
    setRouteParams({ ...params, returnTo: tab });
    setScreen('App');
    setTab(destination);
  };

  const goBack = () => {
    setCreateMenuVisible(false);
    setScreen('App');
    setTab(routeParams?.returnTo || 'Home');
    // Keep an in-progress story draft when the music sheet is dismissed.
    setRouteParams(routeParams?.returnTo === 'Create' && routeParams?.storyDraft
      ? { storyDraft: routeParams.storyDraft, selectedMusic: routeParams.selectedMusic }
      : {});
  };

  const openCreate = (type) => {
    setRouteParams({});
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

  // Open WorldLink profile links scanned from another device.
  const openProfileFromLink = async (username) => {
    if (!username) return;
    if (!currentUserId) {
      setPendingProfileUsername(username);
      return;
    }
    try {
      const { data, error } = await supabase
        .from('profiles')
        .select('id')
        .eq('username', username)
        .maybeSingle();
      if (error) throw error;
      if (!data?.id) {
        showError('Profile not found', 'This WorldLink username could not be found.');
        return;
      }
      setRouteParams({ userId: data.id, returnTo: 'Home' });
      setScreen('App');
      setTab(data.id === currentUserId ? 'Profile' : 'MemberProfile');
    } catch (error) {
      showError('Could not open profile', error.message || 'Please try the profile link again.');
    }
  };

  useEffect(() => {
    const readProfileUrl = (url) => {
      const match = String(url || '').match(/^worldlink:\/\/profile\/([^/?#]+)/i);
      if (!match) return;
      try {
        openProfileFromLink(decodeURIComponent(match[1]));
      } catch {
        openProfileFromLink(match[1]);
      }
    };
    Linking.getInitialURL().then(readProfileUrl).catch(() => {});
    const subscription = Linking.addEventListener('url', event => readProfileUrl(event.url));
    return () => subscription.remove();
  }, []);

  useEffect(() => {
    if (currentUserId && pendingProfileUsername) {
      const username = pendingProfileUsername;
      setPendingProfileUsername(null);
      openProfileFromLink(username);
    }
  }, [currentUserId, pendingProfileUsername]);

  // ----------------------------------
  // HEADER
  // ----------------------------------

  const Header = () => (
    <View style={styles.header}>
      <TouchableOpacity
        style={styles.headerCreateButton}
        onPress={() => setCreateMenuVisible(true)}
        accessibilityRole="button"
        accessibilityLabel="Create a post, reel or story"
      >
        <Ionicons name="add" size={25} color={C.white} />
      </TouchableOpacity>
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
        {tab === 'Profile' && (
          <TouchableOpacity
            style={styles.headerButton}
            onPress={() => navigate('Menu')}
            accessibilityRole="button"
            accessibilityLabel="Open menu"
          >
            <Ionicons name="menu-outline" size={26} color={C.white} />
          </TouchableOpacity>
        )}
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
            { name: 'Edit Story', icon: 'create-outline' },
            { name: 'Highlights', icon: 'albums-outline' },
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
    <View style={styles.bottomNavShell}>
      <LinearGradient
        colors={['#087BFF', '#713BFF', '#C000F5']}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 0 }}
        style={styles.bottomNavGradientFrame}
      >
        <View style={styles.bottomNav}>
          {NAV_ITEMS.map((item) => {
            const active = tab === item.name;
            const isFavourite = item.name === 'Favourites';
            const isMessages = item.name === 'Messages';
            const isReels = item.name === 'Reels';

            return (
              <TouchableOpacity
                key={item.name}
                style={[styles.navItem, isFavourite && styles.favouriteNavItem]}
                onPress={() => navigate(item.name)}
                activeOpacity={0.78}
                accessibilityRole="button"
                accessibilityLabel={item.label}
                accessibilityState={{ selected: active }}
              >
                {isFavourite ? (
                  <View style={[styles.favouriteNavGlow, active && styles.favouriteNavGlowActive]}>
                    <LinearGradient
                      colors={active ? ['#C000F5', '#563BFF', '#079BFF'] : ['#242038', '#141A31']}
                      start={{ x: 0, y: 0 }}
                      end={{ x: 1, y: 1 }}
                      style={styles.favouriteNavFace}
                    >
                      <NativeText style={styles.favouriteV}>V</NativeText>
                    </LinearGradient>
                  </View>
                ) : item.name === 'Home' && active ? (
                  <LinearGradient
                    colors={['#C000F5', '#563BFF', '#079BFF']}
                    start={{ x: 0, y: 0 }}
                    end={{ x: 1, y: 1 }}
                    style={styles.homeNavActiveFace}
                  >
                    <Ionicons name="home" size={25} color="#FFFFFF" />
                  </LinearGradient>
                ) : isReels ? (
                  <View style={[styles.reelsNavSquare, active && styles.navIconActive]}>
                    <Ionicons name="play" size={17} color={active ? '#FFFFFF' : '#FFFFFF'} />
                  </View>
                ) : item.name === 'Profile' ? (
                  <View style={styles.bottomProfileAvatarWrap}>
                    {profileAvatarUrl ? (
                      <Image
                        key={profileAvatarUrl}
                        source={{ uri: profileAvatarUrl }}
                        style={[styles.bottomProfileAvatar, active && styles.bottomProfileAvatarActive]}
                      />
                    ) : (
                      <View style={[styles.bottomProfileAvatarFallback, active && styles.bottomProfileAvatarActive]}>
                        <Ionicons name="person" size={22} color="#FFFFFF" />
                      </View>
                    )}
                  </View>
                ) : (
                  <View style={styles.navIconWrap}>
                    <Ionicons
                      name={active ? item.activeIcon : item.icon}
                      size={29}
                      color={active ? '#FFFFFF' : '#F7F7FC'}
                    />
                    {isMessages && <View style={styles.messageNavDot} />}
                  </View>
                )}

                <NativeText style={[styles.navLabel, active && styles.navLabelActive, isFavourite && styles.favouriteNavLabel]}>
                  {item.label}
                </NativeText>
                {active && <LinearGradient
                  colors={['#08B9FF', '#713BFF', '#C000F5']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={[styles.navActiveUnderline, isFavourite && styles.favouriteActiveUnderline]}
                />}
              </TouchableOpacity>
            );
          })}
        </View>
      </LinearGradient>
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
            profileAvatarUrl={profileAvatarUrl}
            navigation={navigation}
          />
        );

      case 'Favourites':
        return (
          <HomeScreen
            currentUserId={currentUserId}
            profileAvatarUrl={profileAvatarUrl}
            navigation={navigation}
            initialFeedMode="favourites"
          />
        );

      case 'Stories':
        return <View style={{ flex: 1, backgroundColor: '#000000' }} />;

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
            selectedMusicFromSearch={routeParams?.selectedMusic}
            existingStoryFromHome={routeParams?.existingStory}
            storyDraft={routeParams?.storyDraft}
          />
        );

      case 'Discover':
        return (
          <DiscoverScreen
            currentUserId={currentUserId}
            navigation={navigation}
            onOpenProfile={userId => navigation.navigate('MemberProfile', { userId })}
          />
        );

      case 'Profile':
        return (
          <ProfileScreen
            currentUserId={currentUserId}
            navigation={navigation}
            onSwitchAccount={handleSwitchAccount}
            onAvatarChange={setProfileAvatarUrl}
          />
        );

      case 'MemberProfile':
        return <MemberProfileScreen userId={routeParams?.userId} currentUserId={currentUserId} navigation={navigation} />;

      case 'FollowersFollowing':
        return (
          <FollowersFollowingScreen
            navigation={navigation}
            route={{ params: routeParams }}
          />
        );

      case 'Music':
        return (
          <MusicSearchScreen
            navigation={navigation}
            onSelectTrack={track => {
              setRouteParams(current => ({ ...current, selectedMusic: track }));
              setTab('Notes');
            }}
          />
        );

      case 'Notes':
        return <NotesScreen currentUserId={currentUserId} navigation={navigation} selectedMusicFromSearch={routeParams?.selectedMusic} />;

      case 'LinkAI':
        return <LinkAIScreen navigation={navigation} />;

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
            onLanguageChange={async code => { setSelectedLanguage(code); await SecureStore.setItemAsync('worldlink_language', code); Alert.alert(translate(code, 'languageSaved'), translate(code, 'languageSavedText')); }}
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

  const OfflineSplash = () => (
    <SafeAreaView style={[styles.loadingScreen, { backgroundColor: '#030824', padding: 0, overflow: 'hidden' }]}>
      <StatusBar barStyle="light-content" backgroundColor="#030824" />
      <Image
        source={require('./file_0000000041d48211aad83efff88fc6a6.png')}
        resizeMode="stretch"
        style={{ width: '100%', height: '100%' }}
      />
    </SafeAreaView>
  );

  const LanguageOnboardingScreen = () => {
    const languages = [
      ['en-US', 'English (US)'], ['en-GB', 'English (UK)'],
      ['pt', 'Português'], ['es', 'Español'], ['fr', 'Français'],
      ['sw', 'Kiswahili'], ['ar', 'العربية'], ['de', 'Deutsch'],
      ['hi', 'हिन्दी'], ['zh', '中文'],
    ];
    return (
      <SafeAreaView style={styles.safe}>
        <StatusBar barStyle="light-content" backgroundColor={C.background} />
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 24, justifyContent: 'center' }}>
          <Ionicons name="globe-outline" size={48} color={C.blue} style={{ alignSelf: 'center' }} />
          <Text style={{ color: C.white, fontSize: 25, fontWeight: '900', textAlign: 'center', marginTop: 15 }}>{t('chooseLanguage')}</Text>
          <Text style={{ color: C.muted, fontSize: 14, textAlign: 'center', marginTop: 8, marginBottom: 24 }}>{t('languageHelp')}</Text>
          {languages.map(([code, label]) => (
            <TouchableOpacity key={code} onPress={() => setSelectedLanguage(code)} style={{ minHeight: 52, borderRadius: 12, borderWidth: 1, borderColor: selectedLanguage === code ? C.blue : C.border, backgroundColor: selectedLanguage === code ? '#142B55' : C.surface, paddingHorizontal: 15, marginBottom: 9, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
              <Text style={{ color: C.white, fontSize: 15, fontWeight: selectedLanguage === code ? '800' : '500' }}>{label}</Text>
              <Ionicons name={selectedLanguage === code ? 'radio-button-on' : 'radio-button-off'} size={21} color={selectedLanguage === code ? C.blue : C.muted} />
            </TouchableOpacity>
          ))}
          <TouchableOpacity style={[styles.errorButton, { marginTop: 12 }]} onPress={saveLanguageAndContinue}>
            <Text style={styles.errorButtonText}>{t('continue')}</Text>
          </TouchableOpacity>
        </ScrollView>
      </SafeAreaView>
    );
  };

  const ContentPledgeScreen = () => (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor={C.background} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }}>
        <Ionicons name="shield-checkmark-outline" size={54} color={C.blue} style={{ alignSelf: 'center' }} />
        <Text style={{ color: C.white, fontSize: 25, fontWeight: '900', textAlign: 'center', marginTop: 16 }}>Keep WorldLink safe</Text>
        <Text style={{ color: C.muted, fontSize: 14, textAlign: 'center', lineHeight: 22, marginTop: 10, marginBottom: 22 }}>Before continuing, please confirm that you will not post or share nude or sexually explicit photos or videos, and that you will respect other people and follow WorldLink's Community Guidelines.</Text>
        <TouchableOpacity onPress={() => setContentRulesAccepted(value => !value)} activeOpacity={0.8} style={{ flexDirection: 'row', alignItems: 'center', padding: 16, backgroundColor: C.surface, borderRadius: 14, borderWidth: 1, borderColor: contentRulesAccepted ? C.blue : C.border }}>
          <Ionicons name={contentRulesAccepted ? 'checkbox' : 'square-outline'} size={25} color={contentRulesAccepted ? C.blue : C.muted} />
          <Text style={{ color: C.white, flex: 1, marginLeft: 12, fontSize: 14, lineHeight: 21 }}>I confirm that I will not post nude or sexually explicit images or videos on WorldLink.</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.errorButton, { marginTop: 22, opacity: contentRulesAccepted && !authLoading ? 1 : 0.5 }]} disabled={!contentRulesAccepted || authLoading} onPress={acceptContentRules}>
          {authLoading ? <ActivityIndicator color="#fff" /> : <Text style={styles.errorButtonText}>Agree and continue</Text>}
        </TouchableOpacity>
      </ScrollView>
    </SafeAreaView>
  );

  const PinUnlockScreen = () => (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor={C.background} />
      <View style={{ flex: 1, justifyContent: 'center', padding: 26 }}>
        {profileAvatarUrl ? (
          <Image source={{ uri: profileAvatarUrl }} style={{ width: 92, height: 92, borderRadius: 46, alignSelf: 'center', borderWidth: 3, borderColor: C.blue, marginBottom: 14 }} />
        ) : (
          <View style={{ width: 92, height: 92, borderRadius: 46, alignSelf: 'center', backgroundColor: C.card, borderWidth: 2, borderColor: C.blue, alignItems: 'center', justifyContent: 'center', marginBottom: 14 }}>
            <Ionicons name="person" size={42} color={C.muted} />
          </View>
        )}
        <Text style={{ color: C.white, fontSize: 25, fontWeight: '900', textAlign: 'center', marginTop: 4 }}>Welcome back</Text>
        {!!savedLoginEmail && <Text style={{ color: C.muted, textAlign: 'center', marginTop: 5 }}>{savedLoginEmail}</Text>}
        <Text style={{ color: C.muted, textAlign: 'center', marginTop: 8, marginBottom: 26 }}>Enter your six-digit WorldLink PIN to continue.</Text>
        <TextInput value={unlockPin} onChangeText={v => setUnlockPin(v.replace(/[^0-9]/g, '').slice(0, 6))} keyboardType="number-pad" secureTextEntry maxLength={6} placeholder="••••••" placeholderTextColor={C.muted} style={styles.input} />
        <TouchableOpacity disabled={unlockPin.length !== 6 || unlockBusy} onPress={async () => {
          setUnlockBusy(true);
          try {
            const raw = await SecureStore.getItemAsync(`worldlink_pin_${currentUserId}`);
            if (!raw) throw new Error('No app PIN is saved on this device.');
            const saved = JSON.parse(raw);
            const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, `${saved.salt}:${unlockPin}`);
            if (hash !== saved.hash) throw new Error('That PIN is not correct. Please try again.');
            setUnlockPin('');
            setScreen('App');            setTab('Home');
          } catch (error) { showError('Could not unlock WorldLink', error.message); }
          finally { setUnlockBusy(false); }
        }} style={[styles.errorButton, { opacity: unlockPin.length === 6 && !unlockBusy ? 1 : 0.5 }]}>
          {unlockBusy ? <ActivityIndicator color="#fff" /> : <Text style={styles.errorButtonText}>Unlock</Text>}
        </TouchableOpacity>
        <TouchableOpacity
          onPress={async () => {
            try {
              const enabled = await SecureStore.getItemAsync(`worldlink_biometric_${currentUserId}`);
              if (enabled !== 'true') {
                Alert.alert('Biometric unlock is off', 'Enable fingerprint or face unlock in your WorldLink security settings.');
                return;
              }
              const hardware = await LocalAuthentication.hasHardwareAsync();
              const enrolled = await LocalAuthentication.isEnrolledAsync();
              if (!hardware || !enrolled) {
                Alert.alert('Biometrics unavailable', 'Set up fingerprint or face unlock in your phone settings, then try again.');
                return;
              }
              const result = await LocalAuthentication.authenticateAsync({
                promptMessage: 'Unlock WorldLink',
                cancelLabel: 'Use six-digit PIN',
                disableDeviceFallback: true,
              });
              if (result.success) {
                setUnlockPin('');
                setScreen('App');
                setTab('Home');
              }
            } catch (biometricError) {
              showError('Biometric unlock unavailable', biometricError.message);
            }
          }}
          style={{ padding: 14, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 9 }}
        >
          <Ionicons name="finger-print" size={24} color={C.blue} />
          <Text style={{ color: C.blue, fontWeight: '800' }}>Use fingerprint or face unlock</Text>
        </TouchableOpacity>
        <TouchableOpacity onPress={() => Alert.alert('Forgot app PIN?', 'Sign out and sign in again with your WorldLink account password to set up a new app PIN.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Sign out', style: 'destructive', onPress: () => supabase.auth.signOut() }])} style={{ padding: 16 }}>
          <Text style={{ color: C.blue, textAlign: 'center', fontWeight: '700' }}>Forgot PIN?</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );

  const PinSetupScreen = () => (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="light-content" backgroundColor={C.background} />
      <ScrollView contentContainerStyle={{ flexGrow: 1, justifyContent: 'center', padding: 24 }}>
        <View style={{ alignItems: 'center', marginBottom: 28 }}>
          <Ionicons name="shield-checkmark" size={54} color={C.blue} />
          <Text style={{ color: C.white, fontSize: 25, fontWeight: '900', marginTop: 14 }}>Secure your WorldLink</Text>
          <Text style={{ color: C.muted, textAlign: 'center', marginTop: 8, lineHeight: 21 }}>Create a six-digit app PIN. You can use your phone's fingerprint or face unlock next time when available.</Text>
        </View>
        <Text style={{ color: C.white, fontSize: 13, fontWeight: '700', marginBottom: 7 }}>Create six-digit PIN</Text>
        <TextInput style={styles.input} value={onboardingPin} onChangeText={v => setOnboardingPin(v.replace(/[^0-9]/g, '').slice(0, 6))} keyboardType="number-pad" secureTextEntry maxLength={6} placeholder="••••••" placeholderTextColor={C.muted} />
        <Text style={{ color: C.white, fontSize: 13, fontWeight: '700', marginBottom: 7 }}>Confirm six-digit PIN</Text>
        <TextInput style={styles.input} value={onboardingPinConfirm} onChangeText={v => setOnboardingPinConfirm(v.replace(/[^0-9]/g, '').slice(0, 6))} keyboardType="number-pad" secureTextEntry maxLength={6} placeholder="••••••" placeholderTextColor={C.muted} />
        <TouchableOpacity style={styles.errorButton} disabled={onboardingPinBusy} onPress={saveOnboardingPin}>
          {onboardingPinBusy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.errorButtonText}>Save PIN and continue</Text>}
        </TouchableOpacity>
        <Text style={{ color: C.muted, fontSize: 11, textAlign: 'center', marginTop: 14 }}>This is a device app PIN with optional biometrics, not a platform passkey. Your PIN is stored securely on this device.</Text>
      </ScrollView>
    </SafeAreaView>
  );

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
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 8 : 0}
      >
        <ScrollView
          style={styles.authScroll}
          contentContainerStyle={styles.authContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          automaticallyAdjustKeyboardInsets={Platform.OS === 'ios'}
          showsVerticalScrollIndicator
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

            <View style={styles.authMethodRow}>
              <TouchableOpacity
                style={[styles.authMethodButton, authMethod === 'email' && styles.authMethodButtonActive]}
                onPress={() => { setAuthMethod('email'); setOtpSent(false); setOtpCode(''); }}
                disabled={authLoading}
              >
                <Ionicons name="mail-outline" size={17} color={authMethod === 'email' ? '#FFFFFF' : C.muted} />
                <Text style={[styles.authMethodText, authMethod === 'email' && styles.authMethodTextActive]}>Email</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.authMethodButton, authMethod === 'phone' && styles.authMethodButtonActive]}
                onPress={() => { setAuthMethod('phone'); setOtpSent(false); setOtpCode(''); }}
                disabled={authLoading}
              >
                <Ionicons name="phone-portrait-outline" size={17} color={authMethod === 'phone' ? '#FFFFFF' : C.muted} />
                <Text style={[styles.authMethodText, authMethod === 'phone' && styles.authMethodTextActive]}>Phone OTP</Text>
              </TouchableOpacity>
            </View>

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
              </>
            )}

            {authMethod === 'phone' ? (
              <>
                {!otpSent ? (
                  <TextInput
                    style={styles.input}
                    placeholder="Phone number (e.g. +254712345678)"
                    placeholderTextColor={C.muted}
                    keyboardType="phone-pad"
                    value={phone}
                    onChangeText={setPhone}
                    autoComplete="tel"
                  />
                ) : (
                  <>
                    <Text style={styles.otpHelp}>Enter the 6-digit SMS code sent to {otpPhone}.</Text>
                    <View style={styles.otpInputRow}>
                      {Array.from({ length: 6 }, (_, index) => (
                        <TextInput
                          key={index}
                          ref={ref => { otpInputRefs.current[index] = ref; }}
                          style={styles.otpDigitInput}
                          keyboardType="number-pad"
                          value={otpCode[index] && otpCode[index] !== ' ' ? otpCode[index] : ''}
                          onChangeText={value => {
                            const digit = value.replace(/[^0-9]/g, '').slice(-1);
                            setOtpCode(current => {
                              const digits = Array.from({ length: 6 }, (_, i) => current[i] || ' ');
                              digits[index] = digit || ' ';
                              return digits.join('');
                            });
                            if (digit && index < 5) {
                              otpInputRefs.current[index + 1]?.focus();
                            }
                          }}
                          onKeyPress={({ nativeEvent }) => {
                            if (nativeEvent.key === 'Backspace' && (!otpCode[index] || otpCode[index] === ' ') && index > 0) {
                              otpInputRefs.current[index - 1]?.focus();
                            }
                          }}
                          maxLength={1}
                          contextMenuHidden
                          selectTextOnFocus
                          autoComplete={index === 0 ? 'one-time-code' : 'off'}
                          textContentType={index === 0 ? 'oneTimeCode' : 'none'}
                          accessibilityLabel={`Verification digit ${index + 1} of 6`}
                        />
                      ))}
                    </View>
                    <TouchableOpacity
                      style={styles.resendCodeButton}
                      onPress={handleSendPhoneOtp}
                      disabled={authLoading}
                    >
                      <Text style={styles.switchAuthText}>Resend code</Text>
                    </TouchableOpacity>
                  </>
                )}
              </>
            ) : (
              <>
                {authMode === 'register' && (
                  <TextInput
                    style={styles.input}
                    placeholder="Phone number"
                    placeholderTextColor={C.muted}
                    keyboardType="phone-pad"
                    value={phone}
                    onChangeText={setPhone}
                  />
                )}
                <TextInput
                  style={styles.input}
                  placeholder={t('email')}
                  placeholderTextColor={C.muted}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  value={email}
                  onChangeText={setEmail}
                />
                <View style={styles.passwordInputWrap}>
                  <TextInput
                    style={styles.passwordInput}
                    placeholder={t('password')}
                    placeholderTextColor={C.muted}
                    secureTextEntry={!showPassword}
                    autoCapitalize="none"
                    value={password}
                    onChangeText={setPassword}
                  />
                  <TouchableOpacity
                    style={styles.passwordEyeButton}
                    onPress={() => setShowPassword(current => !current)}
                    activeOpacity={0.7}
                    accessibilityRole="button"
                    accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
                  >
                    <Ionicons
                      name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={22}
                      color={C.muted}
                    />
                  </TouchableOpacity>
                </View>
              </>
            )}

            <TouchableOpacity
              style={[styles.authButton, authLoading && { opacity: 0.6 }]}
              onPress={authMethod === 'phone'
                ? (otpSent ? handleVerifyPhoneOtp : handleSendPhoneOtp)
                : (authMode === 'login' ? handleLogin : handleRegister)}
              disabled={authLoading}
            >
              {authLoading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.authButtonText}>
                  {authMethod === 'phone'
                    ? (otpSent ? 'VERIFY CODE' : 'SEND SMS CODE')
                    : (authMode === 'login' ? t('login') : t('createAccount'))}
                </Text>
              )}
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.switchAuth}
              onPress={() => {
                setShowPassword(false);
                setOtpSent(false);
                setOtpCode('');
                setAuthMode(authMode === 'login' ? 'register' : 'login');
              }}
            >
              <Text style={styles.switchAuthText}>
                {authMode === 'login'
                  ? t('newUser')
                  : t('existingUser')}
              </Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.footerText}>
            WORLDLINK • CONNECT • SHARE • BELONG
          </Text>
        </ScrollView>
      </KeyboardAvoidingView>
            <Modal
        visible={errorDialog.visible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setErrorDialog(current => ({ ...current, visible: false }))}
      >
        <View style={styles.errorBackdrop}>
          <View style={styles.errorCard}>
            <View style={styles.noticeAccent} />
            <View style={styles.errorIconWrap}>
              <Ionicons name="information-circle" size={34} color="#287BFF" />
            </View>
            <Text style={styles.errorEyebrow}>WORLDLINK NOTICE</Text>
            <Text style={styles.errorTitle}>{errorDialog.title}</Text>
            {!!errorDialog.message && <Text style={styles.errorMessage}>{errorDialog.message}</Text>}
            <View style={styles.errorActions}>
              {(errorDialog.buttons?.length ? errorDialog.buttons : [{ text: 'OK' }]).map((button, index) => (
                <TouchableOpacity
                  key={index}
                  style={[
                    styles.errorButton,
                    errorDialog.buttons?.length > 1 && styles.errorButtonMultiple,
                    button.style === 'cancel' && styles.errorButtonSecondary,
                    button.style === 'destructive' && styles.errorButtonDestructive,
                  ]}
                  activeOpacity={0.85}
                  onPress={() => {
                    closeNotice();
                    if (typeof button.onPress === 'function') button.onPress();
                  }}
                >
                  <Text style={styles.errorButtonText}>{button.text || 'OK'}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );

  const sharedNoticeOverlay = (
    <Modal
      visible={errorDialog.visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={closeNotice}
    >
      <View style={styles.errorBackdrop}>
        <View style={styles.errorCard}>
          <View style={styles.noticeAccent} />
          <View style={styles.errorIconWrap}>
            <Ionicons name="information-circle" size={34} color="#287BFF" />
          </View>
          <Text style={styles.errorEyebrow}>WORLDLINK NOTICE</Text>
          <Text style={styles.errorTitle}>{errorDialog.title}</Text>
          {!!errorDialog.message && <Text style={styles.errorMessage}>{errorDialog.message}</Text>}
          <View style={styles.errorActions}>
            {(errorDialog.buttons?.length ? errorDialog.buttons : [{ text: 'OK' }]).map((button, index) => (
              <TouchableOpacity
                key={index}
                style={[
                  styles.errorButton,
                  errorDialog.buttons?.length > 1 && styles.errorButtonMultiple,
                  button.style === 'cancel' && styles.errorButtonSecondary,
                  button.style === 'destructive' && styles.errorButtonDestructive,
                ]}
                activeOpacity={0.85}
                onPress={() => {
                  closeNotice();
                  if (typeof button.onPress === 'function') button.onPress();
                }}
              >
                <Text style={styles.errorButtonText}>{button.text || 'OK'}</Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>
      </View>
    </Modal>
  );

  if (screen === 'LanguageOnboarding') return <><LanguageOnboardingScreen />{sharedNoticeOverlay}</>;
  if (screen === 'TermsOnboarding') {
    return <><TermsScreen onAgree={acceptTermsAndContinue} busy={authLoading} />{sharedNoticeOverlay}</>;
  }
  if (screen === 'ContentPledge') return <><ContentPledgeScreen />{sharedNoticeOverlay}</>;
  if (screen === 'PinSetup') return <><PinSetupScreen />{sharedNoticeOverlay}</>;
  if (screen === 'PinUnlock') return <><PinUnlockScreen />{sharedNoticeOverlay}</>;
  if (screen === 'Splash' || offline) return <><OfflineSplash />{sharedNoticeOverlay}</>;

  // ----------------------------------
  // LOADING
  // ----------------------------------

  if (loading) {
    return <><OfflineSplash />{sharedNoticeOverlay}</>;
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

      {tab !== 'Home' && tab !== 'Messages' && tab !== 'LinkAI' && tab !== 'Reels' && <Header />}

      <View style={styles.screenContainer}>
        {renderScreen()}
      </View>

      {tab !== 'Buy Data' &&
        tab !== 'Notifications' &&
        tab !== 'Security' &&
        tab !== 'AdminVerification' &&
        tab !== 'Menu' &&
        tab !== 'Terms' &&
        tab !== 'LinkAI' &&
        tab !== 'Reels' && (
          <BottomNavigation />
        )}

      <CreateMenu />
            <Modal
        visible={errorDialog.visible}
        transparent
        animationType="fade"
        statusBarTranslucent
        onRequestClose={() => setErrorDialog(current => ({ ...current, visible: false }))}
      >
        <View style={styles.errorBackdrop}>
          <View style={styles.errorCard}>
            <View style={styles.noticeAccent} />
            <View style={styles.errorIconWrap}>
              <Ionicons name="information-circle" size={34} color="#287BFF" />
            </View>
            <Text style={styles.errorEyebrow}>WORLDLINK NOTICE</Text>
            <Text style={styles.errorTitle}>{errorDialog.title}</Text>
            {!!errorDialog.message && <Text style={styles.errorMessage}>{errorDialog.message}</Text>}
            <View style={styles.errorActions}>
              {(errorDialog.buttons?.length ? errorDialog.buttons : [{ text: 'OK' }]).map((button, index) => (
                <TouchableOpacity
                  key={index}
                  style={[
                    styles.errorButton,
                    errorDialog.buttons?.length > 1 && styles.errorButtonMultiple,
                    button.style === 'cancel' && styles.errorButtonSecondary,
                    button.style === 'destructive' && styles.errorButtonDestructive,
                  ]}
                  activeOpacity={0.85}
                  onPress={() => {
                    closeNotice();
                    if (typeof button.onPress === 'function') button.onPress();
                  }}
                >
                  <Text style={styles.errorButtonText}>{button.text || 'OK'}</Text>
                </TouchableOpacity>
              ))}
            </View>
          </View>
        </View>
      </Modal>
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
    // Android edge-to-edge layouts draw behind the system status bar.
    // Reserve its height so WorldLink controls never overlap the clock,
    // signal, network, or battery indicators.
    // Keep the complete app header below Android's system status area.
    paddingTop: Platform.OS === 'android'
      ? Math.max(StatusBar.currentHeight || 0, 34)
      : 0,
  },

  header: {
    minHeight: 68,
    paddingHorizontal: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: C.background,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },

  headerCreateButton: {
    width: 34,
    height: 34,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#26345B',
    marginRight: 7,
  },

  brandContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    minWidth: 0,
  },

  logo: {
    fontSize: 27,
    marginRight: 5,
  },

  brand: {
    color: C.white,
    fontSize: 19,
    fontWeight: '900',
    flexShrink: 1,
  },

  tagline: {
    color: C.muted,
    fontSize: 7,
    letterSpacing: 0.7,
  },

  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    marginLeft: 5,
    flexShrink: 0,
  },

  headerButton: {
    width: 34,
    height: 36,
    borderRadius: 12,
    backgroundColor: C.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },

  screenContainer: {
    flex: 1,
    paddingHorizontal: 0,
    paddingTop: 0,
  },

  bottomNavShell: {
    width: '100%',
    alignSelf: 'center',
    paddingHorizontal: 0,
    paddingTop: 8,
    paddingBottom: 7,
    backgroundColor: '#05050A',
    zIndex: 30,
    elevation: 22,
  },
  bottomNavGradientFrame: {
    width: '100%',
    minHeight: 104,
    paddingTop: 1.5,
    paddingHorizontal: 1,
    borderTopLeftRadius: 31,
    borderTopRightRadius: 31,
    shadowColor: '#713BFF',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.25,
    shadowRadius: 15,
    elevation: 18,
  },
  bottomNav: {
    width: '100%',
    minHeight: 102,
    paddingTop: 11,
    paddingBottom: 7,
    paddingHorizontal: 3,
    backgroundColor: '#05050A',
    borderTopLeftRadius: 30,
    borderTopRightRadius: 30,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-around',
  },
  navItem: {
    flex: 1,
    minWidth: 0,
    height: 78,
    marginHorizontal: 0,
    alignItems: 'center',
    justifyContent: 'flex-end',
    paddingBottom: 5,
    position: 'relative',
  },
  navIconWrap: {
    width: 42,
    height: 37,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  navIconActive: {
    shadowColor: '#7B45FF',
    shadowOpacity: 0.8,
    shadowRadius: 10,
    elevation: 8,
  },
  homeNavActiveFace: {
    width: 39,
    height: 39,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: -2,
  },
  favouriteNavItem: {
    justifyContent: 'flex-end',
    paddingBottom: 5,
    zIndex: 3,
  },
  favouriteNavGlow: {
    width: 65,
    height: 65,
    borderRadius: 23,
    padding: 1.5,
    marginBottom: 0,
    backgroundColor: '#343047',
    shadowColor: '#8A36FF',
    shadowOpacity: 0.45,
    shadowRadius: 10,
    elevation: 12,
  },
  favouriteNavGlowActive: {
    shadowColor: '#8A36FF',
    shadowOpacity: 0.95,
    shadowRadius: 18,
    elevation: 20,
  },
  favouriteNavFace: {
    flex: 1,
    borderRadius: 21.5,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#A47BFF',
  },
  favouriteV: {
    color: '#FFFFFF',
    fontSize: 46,
    lineHeight: 52,
    fontWeight: '900',
    fontStyle: 'italic',
    letterSpacing: -6,
    marginLeft: -4,
    textShadowColor: '#C000F5',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 9,
  },
  navLabel: {
    color: '#A8A8BC',
    fontSize: 10,
    lineHeight: 14,
    fontWeight: '500',
    marginTop: 5,
    textAlign: 'center',
  },
  navLabelActive: {
    color: '#FFFFFF',
    fontWeight: '800',
  },
  favouriteNavLabel: {
    marginTop: 3,
  },
  navActiveUnderline: {
    width: 34,
    height: 3,
    borderRadius: 3,
    position: 'absolute',
    bottom: -1,
  },
  favouriteActiveUnderline: {
    width: 50,
    bottom: -1,
  },
  messageNavDot: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#C000F5',
    borderWidth: 1.5,
    borderColor: '#05050A',
  },
  reelsNavSquare: {
    width: 39,
    height: 36,
    borderRadius: 12,
    borderWidth: 2.2,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  bottomProfileAvatarWrap: {
    width: 38,
    height: 38,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomProfileAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
  },
  bottomProfileAvatarFallback: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bottomProfileAvatarActive: {
    borderColor: '#A45CFF',
    borderWidth: 2.5,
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

  authScroll: {
    flex: 1,
  },

  authContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 36,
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

  passwordInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: C.surface,
    borderColor: C.border,
    borderWidth: 1,
    borderRadius: 13,
    marginBottom: 13,
  },

  passwordInput: {
    flex: 1,
    paddingVertical: 15,
    paddingLeft: 15,
    paddingRight: 8,
    color: C.white,
    fontSize: 14,
  },

  passwordEyeButton: {
    minWidth: 48,
    height: 50,
    alignItems: 'center',
    justifyContent: 'center',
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

  authMethodRow: {
    flexDirection: 'row',
    gap: 9,
    marginBottom: 16,
  },
  authMethodButton: {
    flex: 1,
    minHeight: 43,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surface,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  authMethodButtonActive: {
    backgroundColor: C.blue,
    borderColor: C.blue,
  },
  authMethodText: {
    color: C.muted,
    fontSize: 13,
    fontWeight: '800',
  },
  authMethodTextActive: {
    color: '#FFFFFF',
  },
  otpHelp: {
    color: C.muted,
    fontSize: 12,
    lineHeight: 18,
    marginBottom: 10,
  },
  otpInputRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 7,
    marginBottom: 13,
  },
  otpDigitInput: {
    flex: 1,
    minWidth: 0,
    height: 54,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: C.border,
    backgroundColor: C.surface,
    color: C.white,
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '800',
    paddingHorizontal: 0,
    paddingVertical: 0,
  },
  resendCodeButton: {
    alignSelf: 'flex-end',
    paddingVertical: 4,
    paddingHorizontal: 2,
    marginTop: -5,
    marginBottom: 9,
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

  errorBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(2, 6, 20, 0.82)',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 25,
  },

  errorCard: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: '#151F3D',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#344466',
    paddingHorizontal: 22,
    paddingTop: 0,
    paddingBottom: 21,
    alignItems: 'center',
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.35,
    shadowRadius: 22,
    elevation: 18,
  },

  noticeAccent: {
    width: '100%',
    height: 5,
    backgroundColor: '#287BFF',
    marginBottom: 22,
  },

  errorActions: {
    width: '100%',
    flexDirection: 'row',
    gap: 10,
    marginTop: 21,
  },

  errorButtonMultiple: {
    flex: 1,
    marginTop: 0,
  },

  errorButtonSecondary: {
    backgroundColor: '#263653',
    borderWidth: 1,
    borderColor: '#405477',
  },

  errorButtonDestructive: {
    backgroundColor: '#287BFF',
  },

  errorIconWrap: {
    width: 66,
    height: 66,
    borderRadius: 33,
    backgroundColor: 'rgba(40, 123, 255, 0.13)',
    borderWidth: 1,
    borderColor: 'rgba(40, 123, 255, 0.30)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 15,
  },

  errorEyebrow: {
    color: '#9BA8C7',
    fontSize: 9,
    fontWeight: '900',
    letterSpacing: 2,
    marginBottom: 8,
  },

  errorTitle: {
    color: '#FFFFFF',
    fontSize: 21,
    fontWeight: '900',
    textAlign: 'center',
  },

  errorMessage: {
    color: '#B7C2DC',
    fontSize: 13,
    lineHeight: 20,
    textAlign: 'center',
    marginTop: 10,
  },

  errorButton: {
    flex: 1,
    minWidth: 0,
    marginTop: 0,
    minHeight: 49,
    borderRadius: 14,
    backgroundColor: '#287BFF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  errorButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '900',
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