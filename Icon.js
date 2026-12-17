
import React from 'react';
import {
  TouchableOpacity,
  View,
  StyleSheet,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';

// WorldLink icon library
const ICONS = {
  home: 'home-outline',
  homeActive: 'home',
  discover: 'compass-outline',
  discoverActive: 'compass',
  create: 'add-circle-outline',
  messages: 'chatbubbles-outline',
  messagesActive: 'chatbubbles',
  profile: 'person-circle-outline',
  profileActive: 'person-circle',

  stories: 'camera-outline',
  reels: 'play-circle-outline',
  notifications: 'notifications-outline',
  buyData: 'wallet-outline',

  like: 'heart-outline',
  liked: 'heart',
  comment: 'chatbubble-outline',
  share: 'paper-plane-outline',
  save: 'bookmark-outline',

  search: 'search-outline',
  menu: 'menu-outline',
  settings: 'settings-outline',
  edit: 'create-outline',
  image: 'image-outline',
  video: 'videocam-outline',
  send: 'send-outline',
  close: 'close-circle-outline',
  back: 'arrow-back-outline',
  more: 'ellipsis-horizontal',
  add: 'add-outline',
  logout: 'log-out-outline',
  lock: 'lock-closed-outline',
  fingerprint: 'finger-print-outline',
  eye: 'eye-outline',
  check: 'checkmark-circle-outline',
  help: 'help-circle-outline',
};

export default function Icon({
  name,
  size = 24,
  color = '#FFFFFF',
  onPress,
  badge,
  style,
  disabled = false,
}) {
  const iconName = ICONS[name] || name;

  const icon = (
    <View style={[styles.iconContainer, style]}>
      <Ionicons
        name={iconName}
        size={size}
        color={color}
      />

      {badge !== undefined && badge !== null && badge !== false && (
        <View style={styles.badge}>
          <View style={styles.badgeDot} />
        </View>
      )}
    </View>
  );

  if (!onPress) {
    return icon;
  }

  return (
    <TouchableOpacity
      onPress={onPress}
      disabled={disabled}
      activeOpacity={0.7}
      hitSlop={{
        top: 10,
        bottom: 10,
        left: 10,
        right: 10,
      }}
      accessibilityRole="button"
      accessibilityLabel={name}
      style={styles.button}
    >
      {icon}
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  button: {
    alignItems: 'center',
    justifyContent: 'center',
  },

  iconContainer: {
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },

  badge: {
    position: 'absolute',
    top: -2,
    right: -2,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#FF3040',
    alignItems: 'center',
    justifyContent: 'center',
  },

  badgeDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#FFFFFF',
  },
});
