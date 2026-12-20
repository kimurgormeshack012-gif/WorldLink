
import React, { useState } from 'react';
import {
  SafeAreaView,
  View,
  Text,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  StatusBar,
  Alert,
  ActivityIndicator,
} from 'react-native';

import { Ionicons } from '@expo/vector-icons';
import { supabase } from './supabase';

const TERMS_VERSION = '1.0';

export default function TermsScreen({ navigation, onAccepted, readOnly = false }) {
  const [accepted, setAccepted] = useState(false);
  const [loading, setLoading] = useState(false);
  const [declined, setDeclined] = useState(false);

  const sections = [
    {
      title: '1. Respectful Community',
      text:
        'WorldLink is designed to provide a safe and respectful environment. Every user must treat other people with dignity, kindness and respect.',
    },
    {
      title: '2. Prohibited Sexual Content',
      text:
        'Sexual exploitation, sexually explicit content, sexual harassment, grooming and inappropriate sexual interactions are strictly prohibited. Content involving the sexual exploitation of minors is never allowed.',
    },
    {
      title: '3. Harassment and Bullying',
      text:
        'Threatening, bullying, stalking, intimidating, humiliating or repeatedly targeting another person is prohibited.',
    },
    {
      title: '4. Violence and Dangerous Activities',
      text:
        'Threats, encouragement of violence, promotion of dangerous activities and content intended to cause harm to others are not permitted.',
    },
    {
      title: '5. Hate and Discrimination',
      text:
        'Content that promotes hatred, discrimination or abuse against individuals or groups is prohibited.',
    },
    {
      title: '6. Privacy and Personal Information',
      text:
        'Do not publish another person’s private information, images or personal conversations without appropriate permission. Respect everyone's privacy.',
    },
    {
      title: '7. Fraud and Impersonation',
      text:
        'Scams, fraudulent transactions, impersonation, misleading identities and attempts to steal another person’s information are prohibited.',
    },
    {
      title: '8. Posts, Stories and Reels',
      text:
        'All posts, Stories, Reels, comments and messages must follow these rules. Upload only content that you have the right to share.',
    },
    {
      title: '9. Spam and Harmful Links',
      text:
        'Do not distribute spam, malicious links, deceptive advertisements or content intended to compromise another user’s account or device.',
    },
    {
      title: '10. Reporting and Moderation',
      text:
        'Users may report content or accounts that violate these rules. WorldLink may review reports, remove violating content, restrict features or suspend accounts when appropriate.',
    },
    {
      title: '11. Account Responsibility',
      text:
        'You are responsible for activity carried out through your account. Keep your login credentials secure and notify the platform if you suspect unauthorized access.',
    },
    {
      title: '12. Agreement',
      text:
        'By accepting these Terms and Conditions, you confirm that you have read and agree to follow the WorldLink community rules. These rules may be updated when necessary.',
    },
  ];

  const saveAcceptance = async () => {
    if (!accepted) {
      Alert.alert(
        'Acceptance Required',
        'Please read the terms and tick the acceptance box before continuing.'
      );
      return;
    }

    try {
      setLoading(true);

      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError) throw authError;

      if (!user) {
        throw new Error(
          'No signed-in user was found. Please sign in again.'
        );
      }

      const { error } = await supabase
        .from('terms_acceptances')
        .upsert(
          {
            user_id: user.id,
            terms_version: TERMS_VERSION,
            accepted: true,
            accepted_at: new Date().toISOString(),
          },
          {
            onConflict: 'user_id,terms_version',
          }
        );

      if (error) throw error;

      Alert.alert(
        'Welcome to WorldLink!',
        'Your acceptance has been saved successfully.',
        [
          {
            text: 'Continue',
            onPress: () => {
              if (onAccepted) {
                onAccepted();
              } else if (navigation?.replace) {
                navigation.replace('Home');
              } else {
                navigation?.navigate?.('Home');
              }
            },
          },
        ]
      );
    } catch (error) {
      Alert.alert(
        'Unable to Save',
        error.message ||
          'Your acceptance could not be saved. Please try again.'
      );
    } finally {
      setLoading(false);
    }
  };

  const refuseTerms = () => {
    Alert.alert(
      'Terms Not Accepted',
      'You cannot use WorldLink without agreeing to its Terms and Conditions. You may leave this screen or sign out.',
      [
        {
          text: 'Go Back',
          style: 'cancel',
        },
        {
          text: 'Sign Out',
          style: 'destructive',
          onPress: async () => {
            await supabase.auth.signOut();
            setDeclined(true);
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        barStyle="light-content"
        backgroundColor="#080D1C"
      />

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        <View style={styles.logoContainer}>
          <View style={styles.logoCircle}>
            <Ionicons
              name="globe-outline"
              size={38}
              color="#FFFFFF"
            />
          </View>

          <Text style={styles.brand}>WORLDLINK</Text>
          <Text style={styles.tagline}>
            Connect. Share. Respect.
          </Text>
        </View>

        <View style={styles.headingContainer}>
          <View style={styles.headingIcon}>
            <Ionicons
              name="shield-checkmark"
              size={27}
              color="#35A7FF"
            />
          </View>

          <Text style={styles.heading}>
            Terms & Conditions
          </Text>

          <Text style={styles.subtitle}>
            Please read our community rules carefully before
            continuing to WorldLink.
          </Text>
        </View>

        <View style={styles.notice}>
          <Ionicons
            name="information-circle"
            size={23}
            color="#35A7FF"
          />

          <Text style={styles.noticeText}>
            WorldLink is committed to a safe, respectful and
            responsible online community. Harmful and abusive
            activities are not tolerated.
          </Text>
        </View>

        <View style={styles.rulesContainer}>
          {sections.map((section, index) => (
            <View
              key={index}
              style={styles.rule}
            >
              <View style={styles.ruleNumber}>
                <Text style={styles.ruleNumberText}>
                  {index + 1}
                </Text>
              </View>

              <View style={styles.ruleContent}>
                <Text style={styles.ruleTitle}>
                  {section.title}
                </Text>

                <Text style={styles.ruleText}>
                  {section.text}
                </Text>
              </View>
            </View>
          ))}
        </View>

        {readOnly ? (
          <TouchableOpacity
            style={styles.acceptButton}
            onPress={() => navigation?.goBack?.()}
            activeOpacity={0.85}
          >
            <Text style={styles.acceptButtonText}>Done</Text>
            <Ionicons name="checkmark" size={20} color="#FFFFFF" />
          </TouchableOpacity>
        ) : (
          <>
            <TouchableOpacity
              activeOpacity={0.8}
              style={styles.checkboxRow}
              onPress={() => setAccepted(!accepted)}
            >
              <View style={[styles.checkbox, accepted && styles.checkboxActive]}>
                {accepted && <Ionicons name="checkmark" size={18} color="#FFFFFF" />}
              </View>
              <Text style={styles.checkboxText}>
                I have read and agree to the WorldLink Terms & Conditions and Community Guidelines.
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.acceptButton, (!accepted || loading) && styles.acceptButtonDisabled]}
              disabled={!accepted || loading}
              onPress={saveAcceptance}
              activeOpacity={0.85}
            >
              {loading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <>
                  <Text style={styles.acceptButtonText}>Accept & Continue</Text>
                  <Ionicons name="arrow-forward" size={20} color="#FFFFFF" />
                </>
              )}
            </TouchableOpacity>

            <TouchableOpacity style={styles.declineButton} onPress={refuseTerms} disabled={loading}>
              <Text style={styles.declineText}>I Do Not Agree</Text>
            </TouchableOpacity>
          </>
        )}

        <Text style={styles.footer}>
          WorldLink • Community Guidelines • Version {TERMS_VERSION}
        </Text>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#080D1C',
  },

  scrollContent: {
    paddingHorizontal: 22,
    paddingTop: 30,
    paddingBottom: 45,
  },

  logoContainer: {
    alignItems: 'center',
    marginBottom: 35,
  },

  logoCircle: {
    width: 76,
    height: 76,
    borderRadius: 24,
    backgroundColor: '#1769D2',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },

  brand: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '900',
    letterSpacing: 3,
  },

  tagline: {
    color: '#91A0BA',
    fontSize: 13,
    marginTop: 5,
  },

  headingContainer: {
    alignItems: 'center',
    marginBottom: 23,
  },

  headingIcon: {
    width: 55,
    height: 55,
    borderRadius: 18,
    backgroundColor: '#122747',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },

  heading: {
    color: '#FFFFFF',
    fontSize: 25,
    fontWeight: '800',
    textAlign: 'center',
  },

  subtitle: {
    color: '#A6B1C5',
    fontSize: 14,
    lineHeight: 22,
    textAlign: 'center',
    marginTop: 10,
  },

  notice: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#10213B',
    borderWidth: 1,
    borderColor: '#1D4775',
    borderRadius: 15,
    padding: 15,
    marginBottom: 25,
  },

  noticeText: {
    flex: 1,
    color: '#C6D9F3',
    fontSize: 13,
    lineHeight: 21,
    marginLeft: 11,
  },

  rulesContainer: {
    backgroundColor: '#10182A',
    borderRadius: 18,
    padding: 16,
    borderWidth: 1,
    borderColor: '#202B42',
  },

  rule: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 23,
  },

  ruleNumber: {
    width: 29,
    height: 29,
    borderRadius: 10,
    backgroundColor: '#193D6D',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },

  ruleNumberText: {
    color: '#65B7FF',
    fontWeight: '800',
    fontSize: 13,
  },

  ruleContent: {
    flex: 1,
  },

  ruleTitle: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 7,
  },

  ruleText: {
    color: '#AAB6CB',
    fontSize: 13,
    lineHeight: 21,
  },

  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginTop: 25,
    marginBottom: 22,
  },

  checkbox: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: '#60708D',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
  },

  checkboxActive: {
    backgroundColor: '#1877F2',
    borderColor: '#1877F2',
  },

  checkboxText: {
    flex: 1,
    color: '#DCE4F2',
    fontSize: 13,
    lineHeight: 21,
  },

  acceptButton: {
    height: 55,
    backgroundColor: '#1877F2',
    borderRadius: 14,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 10,
  },

  acceptButtonDisabled: {
    backgroundColor: '#34445E',
    opacity: 0.65,
  },

  acceptButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '800',
  },

  declineButton: {
    alignItems: 'center',
    padding: 17,
    marginTop: 5,
  },

  declineText: {
    color: '#FF7777',
    fontSize: 14,
    fontWeight: '700',
  },

  footer: {
    color: '#68758D',
    fontSize: 11,
    textAlign: 'center',
    marginTop: 15,
  },
});
