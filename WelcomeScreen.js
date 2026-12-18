
import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  StatusBar,
  SafeAreaView,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';

export default function WelcomeScreen({
  onGetStarted,
  onLogin,
}) {
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        backgroundColor="#071426"
        barStyle="light-content"
      />

      <View style={styles.top}>
        <View style={styles.brandIcon}>
          <Ionicons
            name="globe-outline"
            size={35}
            color="#FFFFFF"
          />
        </View>

        <Text style={styles.brandName}>WorldLink</Text>
      </View>

      <View style={styles.illustration}>
        <View style={styles.outerCircle}>
          <View style={styles.middleCircle}>
            <View style={styles.innerCircle}>
              <Ionicons
                name="people"
                size={76}
                color="#FFFFFF"
              />
            </View>
          </View>

          <View style={[styles.floatingIcon, styles.iconOne]}>
            <Ionicons name="chatbubble" size={24} color="#FFFFFF" />
          </View>

          <View style={[styles.floatingIcon, styles.iconTwo]}>
            <Ionicons name="heart" size={24} color="#FFFFFF" />
          </View>

          <View style={[styles.floatingIcon, styles.iconThree]}>
            <Ionicons name="videocam" size={24} color="#FFFFFF" />
          </View>

          <View style={[styles.floatingIcon, styles.iconFour]}>
            <Ionicons name="camera" size={23} color="#FFFFFF" />
          </View>
        </View>
      </View>

      <View style={styles.content}>
        <Text style={styles.heading}>
          Welcome to{'\n'}
          <Text style={styles.blueText}>WorldLink</Text>
        </Text>

        <Text style={styles.description}>
          Your world, connected in one place.
          Discover people, share your moments,
          watch videos and stay connected with
          the people who matter.
        </Text>

        <View style={styles.features}>
          <View style={styles.feature}>
            <Ionicons name="people-outline" size={20} color="#4B9BFF" />
            <Text style={styles.featureText}>Connect</Text>
          </View>

          <View style={styles.feature}>
            <Ionicons name="images-outline" size={20} color="#4B9BFF" />
            <Text style={styles.featureText}>Share</Text>
          </View>

          <View style={styles.feature}>
            <Ionicons name="play-circle-outline" size={20} color="#4B9BFF" />
            <Text style={styles.featureText}>Discover</Text>
          </View>
        </View>

        <TouchableOpacity
          style={styles.primaryButton}
          activeOpacity={0.85}
          onPress={onGetStarted}
        >
          <Text style={styles.primaryButtonText}>
            Create Account
          </Text>
          <Ionicons name="arrow-forward" size={21} color="#FFFFFF" />
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.loginButton}
          activeOpacity={0.8}
          onPress={onLogin}
        >
          <Text style={styles.loginText}>
            Already a member?{' '}
            <Text style={styles.loginHighlight}>Log In</Text>
          </Text>
        </TouchableOpacity>
      </View>

      <Text style={styles.bottomText}>
        CONNECTING PEOPLE, EVERYWHERE.
      </Text>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#071426',
    paddingHorizontal: 25,
  },
  top: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 20,
  },
  brandIcon: {
    width: 47,
    height: 47,
    borderRadius: 15,
    backgroundColor: '#1877F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  brandName: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '900',
    marginLeft: 12,
  },
  illustration: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outerCircle: {
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: '#102B4A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  middleCircle: {
    width: 205,
    height: 205,
    borderRadius: 105,
    backgroundColor: '#174477',
    alignItems: 'center',
    justifyContent: 'center',
  },
  innerCircle: {
    width: 145,
    height: 145,
    borderRadius: 75,
    backgroundColor: '#1877F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingIcon: {
    position: 'absolute',
    width: 49,
    height: 49,
    borderRadius: 17,
    backgroundColor: '#256DC4',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: '#071426',
  },
  iconOne: {
    top: 12,
    left: 35,
  },
  iconTwo: {
    top: 35,
    right: 25,
    backgroundColor: '#E84C83',
  },
  iconThree: {
    bottom: 20,
    left: 25,
    backgroundColor: '#7458D9',
  },
  iconFour: {
    bottom: 10,
    right: 35,
    backgroundColor: '#159B91',
  },
  content: {
    paddingBottom: 15,
  },
  heading: {
    color: '#FFFFFF',
    fontSize: 37,
    fontWeight: '900',
    lineHeight: 45,
    textAlign: 'center',
  },
  blueText: {
    color: '#4B9BFF',
  },
  description: {
    color: '#AAB8C9',
    fontSize: 14,
    lineHeight: 23,
    textAlign: 'center',
    marginTop: 15,
    paddingHorizontal: 5,
  },
  features: {
    flexDirection: 'row',
    justifyContent: 'space-evenly',
    marginTop: 25,
    marginBottom: 28,
  },
  feature: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  featureText: {
    color: '#DCE7F5',
    fontSize: 13,
    marginLeft: 6,
    fontWeight: '600',
  },
  primaryButton: {
    height: 57,
    backgroundColor: '#1877F2',
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    flexDirection: 'row',
    gap: 12,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },
  loginButton: {
    alignItems: 'center',
    paddingVertical: 20,
  },
  loginText: {
    color: '#AAB8C9',
    fontSize: 14,
  },
  loginHighlight: {
    color: '#4B9BFF',
    fontWeight: '800',
  },
  bottomText: {
    color: '#647991',
    fontSize: 9,
    fontWeight: '700',
    letterSpacing: 2,
    textAlign: 'center',
    marginBottom: 15,
  },
});
