
import React, { useEffect, useRef } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Animated,
  StatusBar,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export default function LogoScreen({ onFinish }) {
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.8)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.timing(fadeAnim, {
        toValue: 1,
        duration: 900,
        useNativeDriver: true,
      }),
      Animated.spring(scaleAnim, {
        toValue: 1,
        friction: 6,
        tension: 50,
        useNativeDriver: true,
      }),
    ]).start();

    const timer = setTimeout(() => {
      onFinish?.();
    }, 2500);

    return () => clearTimeout(timer);
  }, []);

  return (
    <View style={styles.container}>
      <StatusBar
        backgroundColor="#071426"
        barStyle="light-content"
      />

      <Animated.View
        style={[
          styles.logoContainer,
          {
            opacity: fadeAnim,
            transform: [{ scale: scaleAnim }],
          },
        ]}
      >
        <View style={styles.logoCircle}>
          <Ionicons
            name="globe-outline"
            size={65}
            color="#FFFFFF"
          />
          <View style={styles.logoSmallCircle}>
            <Ionicons
              name="link"
              size={23}
              color="#071426"
            />
          </View>
        </View>

        <Text style={styles.logoText}>WorldLink</Text>

        <Text style={styles.tagline}>
          Connect. Share. Discover.
        </Text>
      </Animated.View>

      <View style={styles.footer}>
        <Text style={styles.footerText}>
          YOUR WORLD. YOUR CONNECTION.
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#071426',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoContainer: {
    alignItems: 'center',
  },
  logoCircle: {
    width: 125,
    height: 125,
    borderRadius: 38,
    backgroundColor: '#1877F2',
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 15,
    shadowColor: '#1877F2',
    shadowOpacity: 0.4,
    shadowRadius: 20,
  },
  logoSmallCircle: {
    position: 'absolute',
    right: 13,
    bottom: 13,
    width: 37,
    height: 37,
    borderRadius: 20,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: {
    color: '#FFFFFF',
    fontSize: 36,
    fontWeight: '900',
    marginTop: 25,
    letterSpacing: 0.5,
  },
  tagline: {
    color: '#A8B8CC',
    fontSize: 15,
    marginTop: 10,
    letterSpacing: 1,
  },
  footer: {
    position: 'absolute',
    bottom: 45,
  },
  footerText: {
    color: '#71839B',
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 2,
  },
});
