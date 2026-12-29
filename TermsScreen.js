
import React from 'react';
import {
  View,
  Text as NativeText,
  ScrollView,
  StyleSheet,
  SafeAreaView,
  StatusBar,
  TouchableOpacity,
  ActivityIndicator,
} from 'react-native';
import { LocalizedText as Text } from './translations';

const termsSections = [
  {
    title: '1. Acceptance of Terms',
    description:
      'By accessing or using WorldLink, you agree to comply with these Terms and Conditions. If you do not agree, please discontinue using the platform.',
  },
  {
    title: '2. Account Registration',
    description:
      'Users must provide accurate information when creating an account. You are responsible for maintaining the security of your account and protecting your login credentials. Do not impersonate another person.',
  },
  {
    title: '3. User Responsibilities',
    description:
      'Users must treat others respectfully. Harassment, threats, bullying, discrimination, abusive behavior and unlawful activities are prohibited.',
  },
  {
    title: '4. Privacy and Personal Information',
    description:
      'WorldLink respects user privacy. Users should avoid sharing passwords, financial information or other sensitive personal information publicly. Our Privacy Policy explains how personal information is handled.',
  },
  {
    title: '5. Messaging and Communication',
    description:
      'WorldLink provides messaging and communication features. Users must not send spam, threats, abusive messages, fraudulent links or unwanted harmful content.',
  },
  {
    title: '6. Calls and Video Calls',
    description:
      'Users must use voice and video calling features responsibly. Recording, sharing or distributing another person’s private communications without appropriate permission is prohibited.',
  },
  {
    title: '7. Fraud and Impersonation',
    description:
      'Scams, fraudulent transactions, impersonation, misleading identities and attempts to steal another person’s information are prohibited.',
  },
  {
    title: '8. Posts, Stories and Reels',
    description:
      'Users are responsible for the content they publish. Uploaded photos, videos, stories and reels must respect other people’s rights. Harmful, abusive, misleading or unlawful content is not permitted.',
  },
  {
    title: '9. Copyright and Intellectual Property',
    description:
      'Users must respect copyright, trademarks and intellectual property rights. Do not upload or distribute content that you do not own or have permission to use.',
  },
  {
    title: '10. Music and Media',
    description:
      'Music and other media available through WorldLink must be used according to applicable copyright licenses and permissions. Users must not misuse copyrighted material.',
  },
  {
    title: '11. Reporting and Moderation',
    description:
      'Users can report inappropriate accounts, messages and content. WorldLink may review reports and take appropriate action, including removing content or restricting accounts.',
  },
  {
    title: '12. Account Suspension and Termination',
    description:
      'WorldLink reserves the right to restrict or suspend accounts that violate these Terms, subject to applicable laws and platform policies.',
  },
  {
    title: '13. Service Availability',
    description:
      'We aim to provide reliable services, but some features may occasionally be unavailable because of maintenance, technical problems or third-party service interruptions.',
  },
  {
    title: '14. Third-Party Services',
    description:
      'WorldLink may integrate third-party services. Their services may be governed by separate terms and privacy policies.',
  },
  {
    title: '15. Changes to These Terms',
    description:
      'WorldLink may update these Terms and Conditions when necessary. Updated terms will be published through the platform.',
  },
  {
    title: '16. Contact Us',
    description:
      'For questions, concerns or complaints regarding these Terms and Conditions, please contact the WorldLink support team through the official Contact Us page.',
  },
];

export default function TermsScreen({ onAgree, busy = false }) {
  return (
    <SafeAreaView style={styles.container}>
      <StatusBar
        backgroundColor="#0756B5"
        barStyle="light-content"
      />

      <View style={styles.header}>
        <Text style={styles.headerTitle}>
          Terms & Conditions
        </Text>
        <Text style={styles.headerSubtitle}>
          WorldLink User Agreement
        </Text>
      </View>

      <ScrollView
        style={styles.scrollView}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        <View style={styles.introCard}>
          <Text style={styles.introTitle}>
            Welcome to WorldLink
          </Text>
          <Text style={styles.introText}>
            These Terms and Conditions explain the rules
            and responsibilities that apply when using
            WorldLink and its services.
          </Text>
        </View>

        {termsSections.map((section, index) => (
          <View
            key={index}
            style={styles.section}
          >
            <Text style={styles.sectionTitle}>
              {section.title}
            </Text>

            <Text style={styles.sectionDescription}>
              {section.description}
            </Text>
          </View>
        ))}

        {onAgree && (
          <View style={styles.agreementNote}>
            <Text style={styles.agreementText}>By tapping Agree and continue, you confirm that you have read and accept the WorldLink Terms & Conditions.</Text>
          </View>
        )}
        <View style={styles.footer}>
          <Text style={styles.footerTitle}>
            Thank you for using WorldLink
          </Text>
          <Text style={styles.footerText}>
            Connect. Communicate. Share.
          </Text>
          <Text style={styles.copyright}>
            © {new Date().getFullYear()} WorldLink.
            All rights reserved.
          </Text>
        </View>
      </ScrollView>
      {onAgree && (
        <View style={styles.agreeFooter}>
          <TouchableOpacity style={styles.agreeButton} activeOpacity={0.85} disabled={busy} onPress={onAgree}>
            {busy ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.agreeButtonText}>Agree and continue</Text>}
          </TouchableOpacity>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  agreementNote: { backgroundColor: '#EAF2FF', borderRadius: 12, padding: 14, marginTop: 10, marginBottom: 10 },
  agreementText: { color: '#334155', fontSize: 12, lineHeight: 19, textAlign: 'center' },
  agreeFooter: { backgroundColor: '#F5F8FC', paddingHorizontal: 18, paddingTop: 10, paddingBottom: 16, borderTopWidth: 1, borderTopColor: '#E5EAF2' },
  agreeButton: { minHeight: 54, backgroundColor: '#1877F2', borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  agreeButtonText: { color: '#FFFFFF', fontSize: 16, fontWeight: '800' },

  container: {
    flex: 1,
    backgroundColor: '#F5F8FC',
  },

  header: {
    backgroundColor: '#0756B5',
    paddingHorizontal: 22,
    paddingVertical: 25,
  },

  headerTitle: {
    color: '#FFFFFF',
    fontSize: 23,
    fontWeight: 'bold',
  },

  headerSubtitle: {
    color: '#DCEBFF',
    fontSize: 14,
    marginTop: 6,
  },

  scrollView: {
    flex: 1,
  },

  content: {
    padding: 18,
    paddingBottom: 35,
  },

  introCard: {
    backgroundColor: '#FFFFFF',
    padding: 18,
    borderRadius: 14,
    marginBottom: 18,
    borderLeftWidth: 4,
    borderLeftColor: '#0756B5',
  },

  introTitle: {
    fontSize: 19,
    fontWeight: 'bold',
    color: '#0756B5',
    marginBottom: 9,
  },

  introText: {
    fontSize: 14,
    lineHeight: 23,
    color: '#475569',
  },

  section: {
    backgroundColor: '#FFFFFF',
    padding: 17,
    borderRadius: 12,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: '#E5EAF2',
  },

  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#123B70',
    marginBottom: 9,
  },

  sectionDescription: {
    fontSize: 14,
    lineHeight: 23,
    color: '#475569',
  },

  footer: {
    alignItems: 'center',
    paddingVertical: 25,
  },

  footerTitle: {
    fontSize: 17,
    fontWeight: 'bold',
    color: '#0756B5',
  },

  footerText: {
    fontSize: 14,
    color: '#64748B',
    marginTop: 7,
  },

  copyright: {
    fontSize: 12,
    color: '#94A3B8',
    marginTop: 15,
    textAlign: 'center',
  },
});

