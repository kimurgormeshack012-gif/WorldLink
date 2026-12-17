
import React, { useState } from 'react';

import {
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  Alert,
  ActivityIndicator,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { supabase } from './supabase';

const menuSections = [
  {
    title: 'YOUR ACCOUNT',
    items: [
      { title: 'Your profile', icon: 'person-circle-outline', key: 'Profile' },
      { title: 'Accounts Center', icon: 'people-outline', key: 'AccountsCenter' },
      { title: 'Settings and preferences', icon: 'settings-outline', key: 'Settings' },
    ],
  },
  {
    title: 'PRIVACY AND SECURITY',
    items: [
      { title: 'Privacy', icon: 'lock-closed-outline', key: 'Privacy' },
      { title: 'Security', icon: 'shield-checkmark-outline', key: 'Security' },
      { title: 'Blocked accounts', icon: 'person-remove-outline', key: 'BlockedAccounts' },
      { title: 'Close Friends', icon: 'star-outline', key: 'CloseFriends' },
    ],
  },
  {
    title: 'YOUR WORLDLINK',
    items: [
      { title: 'Notifications', icon: 'notifications-outline', key: 'Notifications' },
      { title: 'Saved', icon: 'bookmark-outline', key: 'Saved' },
      { title: 'Archive', icon: 'archive-outline', key: 'Archive' },
      { title: 'Your activity', icon: 'time-outline', key: 'YourActivity' },
      { title: 'Badges and achievements', icon: 'trophy-outline', key: 'Badges' },
    ],
  },
  {
    title: 'CREATOR TOOLS',
    items: [
      { title: 'Verification requests', icon: 'checkmark-circle-outline', key: 'Verification' },
      { title: 'Live settings', icon: 'videocam-outline', key: 'LiveSettings' },
      { title: 'Link AI settings', icon: 'sparkles-outline', key: 'LinkAISettings' },
    ],
  },
  {
    title: 'MORE INFORMATION',
    items: [
      { title: 'Help and support', icon: 'help-circle-outline', key: 'Help' },
      { title: 'About WorldLink', icon: 'information-circle-outline', key: 'About' },
    ],
  },
];

export default function MenuScreen({
  navigation,
  onNavigate,
  onClose,
  currentUser,
  onLogout,
}) {
  const [loggingOut, setLoggingOut] = useState(false);

  const handleNavigation = (key) => {
    if (onNavigate) {
      onNavigate(key);
      return;
    }

    if (navigation?.navigate) {
      navigation.navigate(key);
      return;
    }

    Alert.alert(
      'WorldLink',
      `${key} screen is not connected yet.`
    );
  };

  const handleLogout = () => {
    Alert.alert(
      'Log out',
      'Are you sure you want to log out of WorldLink?',
      [
        {
          text: 'Cancel',
          style: 'cancel',
        },
        {
          text: 'Log out',
          style: 'destructive',
          onPress: performLogout,
        },
      ]
    );
  };

  const performLogout = async () => {
    try {
      setLoggingOut(true);

      const { error } = await supabase.auth.signOut();

      if (error) throw error;

      if (onLogout) {
        onLogout();
      }

      if (navigation?.reset) {
        navigation.reset({
          index: 0,
          routes: [{ name: 'Login' }],
        });
      }

    } catch (error) {
      Alert.alert('Logout failed', error.message);
    } finally {
      setLoggingOut(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar barStyle="light-content" />

      {/* Header */}
      <View style={styles.header}>
        <TouchableOpacity
          style={styles.closeButton}
          onPress={onClose || (() => navigation?.goBack())}
        >
          <Ionicons name="arrow-back" size={25} color="#fff" />
        </TouchableOpacity>

        <Text style={styles.headerTitle}>Menu</Text>

        <TouchableOpacity
          onPress={() => handleNavigation('Settings')}
        >
          <Ionicons
            name="settings-outline"
            size={25}
            color="#fff"
          />
        </TouchableOpacity>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
      >
        {/* WorldLink profile */}
        <TouchableOpacity
          style={styles.profileCard}
          onPress={() => handleNavigation('Profile')}
        >
          <View style={styles.avatar}>
            <Ionicons
              name="person"
              size={30}
              color="#fff"
            />
          </View>

          <View style={styles.profileDetails}>
            <Text style={styles.profileName}>
              {currentUser?.user_metadata?.display_name ||
                currentUser?.display_name ||
                'Your profile'}
            </Text>

            <Text style={styles.profileEmail}>
              {currentUser?.email || 'View your WorldLink profile'}
            </Text>
          </View>

          <Ionicons
            name="chevron-forward"
            size={22}
            color="#aaa"
          />
        </TouchableOpacity>

        {/* Menu sections */}
        {menuSections.map((section, index) => (
          <View key={section.title} style={styles.section}>

            <Text style={styles.sectionTitle}>
              {section.title}
            </Text>

            {section.items.map((item) => (
              <TouchableOpacity
                key={item.key}
                style={styles.menuItem}
                activeOpacity={0.7}
                onPress={() => handleNavigation(item.key)}
              >
                <Ionicons
                  name={item.icon}
                  size={23}
                  color="#d5d9e8"
                  style={styles.menuIcon}
                />

                <Text style={styles.menuText}>
                  {item.title}
                </Text>

                <Ionicons
                  name="chevron-forward"
                  size={19}
                  color="#777"
                />
              </TouchableOpacity>
            ))}

            {index !== menuSections.length - 1 && (
              <View style={styles.divider} />
            )}
          </View>
        ))}

        {/* Logout */}
        <TouchableOpacity
          style={styles.logoutButton}
          onPress={handleLogout}
          disabled={loggingOut}
        >
          {loggingOut ? (
            <ActivityIndicator color="#ff5555" />
          ) : (
            <>
              <Ionicons
                name="log-out-outline"
                size={23}
                color="#ff5555"
              />

              <Text style={styles.logoutText}>
                Log Out
              </Text>
            </>
          )}
        </TouchableOpacity>

        <Text style={styles.footer}>
          WorldLink · Connect Your World
        </Text>

        <Text style={styles.version}>
          Version 1.0.0
        </Text>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#080D20',
  },

  header: {
    height: 60,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#202943',
  },

  closeButton: {
    padding: 5,
  },

  headerTitle: {
    color: '#fff',
    fontSize: 21,
    fontWeight: 'bold',
  },

  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 20,
    margin: 12,
    backgroundColor: '#111A33',
    borderRadius: 15,
  },

  avatar: {
    width: 55,
    height: 55,
    borderRadius: 30,
    backgroundColor: '#287BFF',
    alignItems: 'center',
    justifyContent: 'center',
  },

  profileDetails: {
    flex: 1,
    marginLeft: 14,
  },

  profileName: {
    color: '#fff',
    fontSize: 16,
    fontWeight: 'bold',
  },

  profileEmail: {
    color: '#929bb5',
    fontSize: 12,
    marginTop: 5,
  },

  section: {
    paddingHorizontal: 18,
    marginTop: 13,
  },

  sectionTitle: {
    color: '#8290b5',
    fontSize: 11,
    fontWeight: 'bold',
    letterSpacing: 1,
    marginBottom: 10,
    marginTop: 8,
  },

  menuItem: {
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
  },

  menuIcon: {
    width: 38,
  },

  menuText: {
    color: '#fff',
    fontSize: 14,
    flex: 1,
  },

  divider: {
    height: 1,
    backgroundColor: '#202943',
    marginTop: 12,
  },

  logoutButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginHorizontal: 18,
    marginTop: 30,
    padding: 15,
    borderRadius: 12,
    backgroundColor: '#251525',
  },

  logoutText: {
    color: '#ff5555',
    fontSize: 15,
    fontWeight: 'bold',
    marginLeft: 10,
  },

  footer: {
    color: '#8490ad',
    textAlign: 'center',
    marginTop: 25,
    fontSize: 13,
  },

  version: {
    color: '#59647f',
    textAlign: 'center',
    marginTop: 7,
    marginBottom: 30,
    fontSize: 11,
  },
});
