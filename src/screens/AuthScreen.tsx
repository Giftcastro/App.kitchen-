import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Alert,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { useTheme } from '../theme/ThemeContext';
import { typography } from '../theme';
import { useAuth } from '../context/AuthContext';
import { BrandHeader } from '../components/BrandHeader';
import { SegmentedSwitcher, AuthMode } from '../components/SegmentedSwitcher';
import { SetPasswordModal } from '../components/SetPasswordModal';

/**
 * AuthScreen Component
 * Handles user authentication flows including:
 * - Domain-gated first-time access (registration)
 * - Sign-in for existing users
 * - Password reset and post-link password creation
 *
 * Features:
 * - Segmented switcher to toggle between Sign In and First-Time Access modes
 * - Inline error banners for domain and general errors
 * - Form validation with user feedback
 * - Post-link password creation modal for first-time users
 *
 * @param {Object} props - The props for the AuthScreen component.
 * @returns {JSX.Element} The rendered AuthScreen component.
 * @component
 * @example
 * return (
 *   <AuthScreen />
 * );
 * @constructor
 */
export const AuthScreen: React.FC = () => {
  const { theme } = useTheme();
  const {
    isLoading,
    error,
    domainError,
    otpSentEmail,
    pendingOtpData,
    isPasswordModalVisible,
    verifyDomainAndSendOtp,
    signInWithPassword,
    setPasswordAndCompleteProfile,
    forgotPassword,
    clearErrors,
    openPasswordModalForPendingUser,
    closePasswordModal,
  } = useAuth();

  const [mode, setMode] = useState<AuthMode>('sign_in');

  // Sign In Form States
  const [signInEmail, setSignInEmail] = useState<string>('@intellectdesign.com');
  const [signInPassword, setSignInPassword] = useState<string>('');
  const [showSignInPassword, setShowSignInPassword] = useState<boolean>(false);

  // First-Time Access Form States (with added phone number field per user request)
  const [registerEmail, setRegisterEmail] = useState<string>('');
  const [registerPhone, setRegisterPhone] = useState<string>('');

  // Forgot password state
  const [isForgotPasswordView, setIsForgotPasswordView] = useState<boolean>(false);
  const [forgotPasswordEmail, setForgotPasswordEmail] = useState<string>('');
  const [isForgotPasswordLoading, setIsForgotPasswordLoading] = useState<boolean>(false);

  const handleModeChange = (newMode: AuthMode) => {
    clearErrors();
    setIsForgotPasswordView(false);
    setMode(newMode);
  };

  const handleSignInSubmit = async () => {
    if (!signInEmail) {
      Alert.alert('Missing Email', 'Please enter your corporate email address.');
      return;
    }
    if (!signInPassword) {
      Alert.alert('Missing Password', 'Please enter your password.');
      return;
    }

    await signInWithPassword(signInEmail, signInPassword);
  };

  const handleFirstTimeSubmit = async () => {
    if (!registerEmail) {
      Alert.alert('Missing Email', 'Please enter your corporate work email.');
      return;
    }

    await verifyDomainAndSendOtp(registerEmail);
  };

  const handleForgotPasswordSubmit = async () => {
    if (!forgotPasswordEmail) {
      Alert.alert('Missing Email', 'Please enter your corporate work email address.');
      return;
    }

    setIsForgotPasswordLoading(true);
    const sent = await forgotPassword(forgotPasswordEmail);
    setIsForgotPasswordLoading(false);

    if (sent) {
      Alert.alert(
        'Password Reset Link Sent',
        `A secure reset link has been dispatched to ${forgotPasswordEmail}. Please check your corporate inbox.`,
        [
          {
            text: 'Return to Sign In',
            onPress: () => {
              setSignInEmail(forgotPasswordEmail);
              setIsForgotPasswordView(false);
            },
          },
        ]
      );
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: theme.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardContainer}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.scrollContent}
        >
          {/* 1. Centered Brand Header with enlarged official logo */}
          <BrandHeader />

          {/* 2. Segmented Mode Switcher (hidden during forgot password view) */}
          {!isForgotPasswordView && (
            <SegmentedSwitcher activeMode={mode} onModeChange={handleModeChange} />
          )}

          {/* Domain Error Inline Banner */}
          {domainError ? (
            <View style={[styles.domainErrorCard, { backgroundColor: theme.errorSurface, borderColor: theme.errorBorder }]}>
              <Ionicons name="warning" size={20} color={theme.error} />
              <View style={styles.errorTextContainer}>
                <Text style={[styles.errorHeading, { color: theme.error }]}>Corporate Whitelist Gate</Text>
                <Text style={[styles.domainErrorText, { color: theme.textPrimary }]}>{domainError}</Text>
              </View>
            </View>
          ) : null}

          {/* General Error Banner */}
          {error && !domainError ? (
            <View style={[styles.generalErrorCard, { backgroundColor: theme.errorSurface, borderColor: theme.errorBorder }]}>
              <Ionicons name="alert-circle" size={18} color={theme.error} />
              <Text style={[styles.generalErrorText, { color: theme.error }]}>{error}</Text>
            </View>
          ) : null}

          {/* 3. Form Views */}
          {isForgotPasswordView ? (
            /* Mode C: Forgot Password (Email only) */
            <View style={[styles.formCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
              <Text style={[styles.cardTitle, { color: theme.textPrimary }]}>Forgot Password</Text>
              <Text style={[styles.cardSubtitle, { color: theme.textSecondary }]}>
                Enter your registered corporate email address to receive a secure link to reset your password.
              </Text>

              <View style={styles.inputContainer}>
                <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Corporate Email</Text>
                <View style={[styles.inputBox, { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder }]}>
                  <Ionicons name="mail-outline" size={18} color={theme.textSecondary} />
                  <TextInput
                    style={[styles.input, { color: theme.textPrimary }]}
                    placeholder="name@intellectdesign.com"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    value={forgotPasswordEmail}
                    onChangeText={setForgotPasswordEmail}
                  />
                </View>
              </View>

              <TouchableOpacity
                activeOpacity={0.85}
                disabled={isForgotPasswordLoading}
                onPress={handleForgotPasswordSubmit}
                style={[styles.primaryButton, { backgroundColor: theme.primary }, isForgotPasswordLoading && styles.buttonDisabled]}
              >
                {isForgotPasswordLoading ? (
                  <ActivityIndicator color={theme.textInverse} />
                ) : (
                  <Text style={[styles.primaryButtonText, { color: theme.textInverse }]}>Send Password Reset Link</Text>
                )}
              </TouchableOpacity>

              <TouchableOpacity
                onPress={() => setIsForgotPasswordView(false)}
                style={styles.forgotPasswordButton}
              >
                <Text style={[styles.forgotPasswordText, { color: theme.textSecondary }]}>← Back to Sign In</Text>
              </TouchableOpacity>
            </View>
          ) : mode === 'sign_in' ? (
            /* Mode A: Sign In Form */
            <View style={[styles.formCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
              {/* Corporate Email Input */}
              <View style={styles.inputContainer}>
                <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Corporate Email</Text>
                <View style={[styles.inputBox, { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder }]}>
                  <Ionicons name="mail-outline" size={18} color={theme.textSecondary} />
                  <TextInput
                    style={[styles.input, { color: theme.textPrimary }]}
                    placeholder="name@intellectdesign.com"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    value={signInEmail}
                    onChangeText={setSignInEmail}
                  />
                </View>
              </View>

              {/* Password Input with Eye Toggle */}
              <View style={styles.inputContainer}>
                <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Password</Text>
                <View style={[styles.inputBox, { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder }]}>
                  <Ionicons name="lock-closed-outline" size={18} color={theme.textSecondary} />
                  <TextInput
                    style={[styles.input, { color: theme.textPrimary }]}
                    placeholder="••••••••"
                    placeholderTextColor={theme.textMuted}
                    secureTextEntry={!showSignInPassword}
                    autoCapitalize="none"
                    autoCorrect={false}
                    value={signInPassword}
                    onChangeText={setSignInPassword}
                  />
                  <TouchableOpacity
                    onPress={() => setShowSignInPassword(!showSignInPassword)}
                    hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                  >
                    <Ionicons
                      name={showSignInPassword ? 'eye-off-outline' : 'eye-outline'}
                      size={20}
                      color={theme.textSecondary}
                    />
                  </TouchableOpacity>
                </View>
              </View>

              {/* Action: Solid Button */}
              <TouchableOpacity
                activeOpacity={0.85}
                disabled={isLoading}
                onPress={handleSignInSubmit}
                style={[styles.primaryButton, { backgroundColor: theme.primary }, isLoading && styles.buttonDisabled]}
              >
                {isLoading ? (
                  <ActivityIndicator color={theme.textInverse} />
                ) : (
                  <Text style={[styles.primaryButtonText, { color: theme.textInverse }]}>Sign In</Text>
                )}
              </TouchableOpacity>

              {/* Forgot Password Link */}
              <TouchableOpacity
                onPress={() => {
                  setForgotPasswordEmail(signInEmail);
                  setIsForgotPasswordView(true);
                }}
                style={styles.forgotPasswordButton}
              >
                <Text style={[styles.forgotPasswordText, { color: theme.textSecondary }]}>Forgot Password?</Text>
              </TouchableOpacity>
            </View>
          ) : (
            /* Mode B: First-Time Access (Registration - Corporate Email only) */
            <View style={[styles.formCard, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>
              {/* Explanatory Banner */}
              <View style={[styles.infoBanner, { backgroundColor: theme.surfaceElevated, borderColor: theme.surfaceBorderLight }]}>
                <Ionicons name="shield-checkmark" size={20} color={theme.textPrimary} />
                <Text style={[styles.infoBannerText, { color: theme.textSecondary }]}>
                  Kitchen Co. is strictly available to registered corporate partners. Please enter your work email to verify your company.
                </Text>
              </View>

              {/* Work Email Address */}
              <View style={styles.inputContainer}>
                <Text style={[styles.inputLabel, { color: theme.textSecondary }]}>Work Email Address</Text>
                <View style={[styles.inputBox, { backgroundColor: theme.inputBackground, borderColor: theme.inputBorder }]}>
                  <Ionicons name="business-outline" size={18} color={theme.textSecondary} />
                  <TextInput
                    style={[styles.input, { color: theme.textPrimary }]}
                    placeholder="name@intellectdesign.com"
                    placeholderTextColor={theme.textMuted}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    value={registerEmail}
                    onChangeText={setRegisterEmail}
                  />
                </View>
              </View>

              {/* Action: Verify Domain Button */}
              <TouchableOpacity
                activeOpacity={0.85}
                disabled={isLoading}
                onPress={handleFirstTimeSubmit}
                style={[styles.primaryButton, { backgroundColor: theme.primary }, isLoading && styles.buttonDisabled]}
              >
                {isLoading ? (
                  <ActivityIndicator color={theme.textInverse} />
                ) : (
                  <Text style={[styles.primaryButtonText, { color: theme.textInverse }]}>Verify Domain & Continue</Text>
                )}
              </TouchableOpacity>

              {/* Success Card when OTP is dispatched */}
              {otpSentEmail ? (
                <View style={[styles.successCard, { backgroundColor: theme.successSurface, borderColor: theme.successBorder }]}>
                  <Ionicons name="mail" size={24} color={theme.success} />
                  <View style={styles.successTextContainer}>
                    <Text style={[styles.successHeading, { color: theme.success }]}>Access Link Dispatched</Text>
                    <Text style={[styles.successMessage, { color: theme.textSecondary }]}>
                      We sent a verification link to <Text style={[styles.boldText, { color: theme.textPrimary }]}>{otpSentEmail}</Text>. Check your corporate inbox to continue.
                    </Text>
                  </View>
                  <TouchableOpacity
                    onPress={openPasswordModalForPendingUser}
                    style={[styles.completeSetupBtn, { backgroundColor: theme.primary }]}
                  >
                    <Text style={[styles.completeSetupBtnText, { color: theme.textInverse }]}>
                      Set Password & Enter →
                    </Text>
                  </TouchableOpacity>
                </View>
              ) : null}
            </View>
          )}

          {/* Quick Demo Helper Hint */}
          {/*<View style={[styles.demoPill, { backgroundColor: theme.surface, borderColor: theme.surfaceBorder }]}>*/}
          {/*  <Ionicons name="information-circle-outline" size={14} color={theme.textMuted} />*/}
          {/*  <Text style={[styles.demoPillText, { color: theme.textSecondary }]}>*/}
          {/*    Whitelisted Demo Domain: <Text style={[styles.boldText, { color: theme.textPrimary }]}>@intellectdesign.com</Text>*/}
          {/*  </Text>*/}
          {/*</View>*/}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* 4. Post-Link Password Creation Modal */}
      <SetPasswordModal
        visible={isPasswordModalVisible}
        email={pendingOtpData?.email || otpSentEmail || ''}
        initialPhone={pendingOtpData?.phone || registerPhone}
        isLoading={isLoading}
        errorMessage={error}
        onClose={closePasswordModal}
        onSavePassword={setPasswordAndCompleteProfile}
      />
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  keyboardContainer: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 20,
    paddingBottom: 30,
  },
  domainErrorCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 12,
    marginBottom: 12,
  },
  errorTextContainer: {
    flex: 1,
  },
  errorHeading: {
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 2,
  },
  domainErrorText: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
  },
  generalErrorCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    padding: 12,
    gap: 8,
    marginBottom: 12,
  },
  generalErrorText: {
    fontSize: 13,
    fontWeight: '500',
    flex: 1,
  },
  formCard: {
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    marginTop: 14,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 3,
  },
  cardTitle: {
    fontSize: 22,
    fontWeight: '800',
    fontFamily: typography.heading,
    marginBottom: 6,
  },
  cardSubtitle: {
    fontSize: 13,
    fontFamily: typography.body,
    lineHeight: 18,
    marginBottom: 16,
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    borderWidth: 1,
    borderRadius: 14,
    padding: 14,
    gap: 12,
    marginBottom: 18,
  },
  infoBannerText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
  },
  inputContainer: {
    marginBottom: 16,
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    marginBottom: 6,
  },
  inputBox: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderRadius: 12,
    paddingHorizontal: 14,
    height: 50,
    gap: 10,
  },
  input: {
    flex: 1,
    fontSize: 15,
  },
  primaryButton: {
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 5,
  },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: '800',
    color: '#FFFFFF',
    letterSpacing: 0.2,
  },
  whiteButton: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    paddingVertical: 16,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 8,
    shadowColor: '#FFFFFF',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 6,
    elevation: 3,
  },
  whiteButtonText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#121212',
    letterSpacing: 0.2,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  forgotPasswordButton: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 14,
    marginTop: 4,
  },
  forgotPasswordText: {
    fontSize: 13,
    fontWeight: '600',
  },
  successCard: {
    marginTop: 18,
    borderWidth: 1,
    borderRadius: 14,
    padding: 16,
    alignItems: 'center',
    gap: 8,
  },
  successTextContainer: {
    alignItems: 'center',
  },
  successHeading: {
    fontSize: 15,
    fontWeight: '700',
    marginBottom: 4,
  },
  successMessage: {
    fontSize: 13,
    fontWeight: '400',
    textAlign: 'center',
    lineHeight: 18,
  },
  boldText: {
    fontWeight: '700',
  },
  completeSetupBtn: {
    marginTop: 6,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 10,
  },
  completeSetupBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  demoPill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 18,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 20,
    alignSelf: 'center',
    borderWidth: 1,
  },
  demoPillText: {
    fontSize: 12,
  },
});
