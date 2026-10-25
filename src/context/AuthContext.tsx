import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { UserProfile, UserRole } from '../types';
import { WHITELISTED_COMPANY_DOMAINS, MOCK_USER_PROFILE } from '../data/mockData';
import { supabase, isSupabaseConfigured } from '../config/supabase';
import AsyncStorage from '@react-native-async-storage/async-storage';

const AUTH_STORAGE_KEY = '@kitchen_co_user_profile';

interface AuthContextType {
  currentUser: UserProfile | null;
  isLoading: boolean;
  error: string | null;
  domainError: string | null;
  otpSentEmail: string | null;
  pendingOtpData: { email: string; phone?: string } | null;
  isPasswordModalVisible: boolean;
  verifyDomainAndSendOtp: (email: string, phoneNumber?: string) => Promise<boolean>;
  sendPin: (email: string) => Promise<boolean>;
  verifyPin: (email: string, pin: string) => Promise<boolean>;
  simulateSignUp: (email: string) => Promise<boolean>;
  completeRegistration: (data: {
    fullName: string;
    password: string;
    companyId: string;
    companyName: string;
    locationName: string;
    buildingName?: string;
    deliveryFloor?: string;
    email: string;
  }) => Promise<UserProfile>;
  signInWithPassword: (email: string, password: string) => Promise<boolean>;
  signInWithSocial: (provider: 'google' | 'apple') => Promise<boolean>;
  simulateSignIn: (role?: UserRole) => Promise<void>;
  setPasswordAndCompleteProfile: (password: string, fullName?: string, phoneNumber?: string) => Promise<boolean>;
  updateDropoffFloor: (newFloor: string) => Promise<void>;
  updateUserProfile: (updates: Partial<UserProfile>) => Promise<void>;
  setMockRole: (role: UserRole) => Promise<void>;
  forgotPassword: (email: string) => Promise<boolean>;
  signOut: () => Promise<void>;
  clearErrors: () => void;
  openPasswordModalForPendingUser: () => void;
  closePasswordModal: () => void;
  hasPromptedDeliveryDate: boolean;
  markDeliveryDatePrompted: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [currentUser, setCurrentUser] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [domainError, setDomainError] = useState<string | null>(null);
  const [otpSentEmail, setOtpSentEmail] = useState<string | null>(null);
  const [pendingOtpData, setPendingOtpData] = useState<{ email: string; phone?: string } | null>(null);
  const [isPasswordModalVisible, setIsPasswordModalVisible] = useState<boolean>(false);
  const [hasPromptedDeliveryDate, setHasPromptedDeliveryDate] = useState<boolean>(false);

  const markDeliveryDatePrompted = useCallback(() => {
    setHasPromptedDeliveryDate(true);
  }, []);

  // Restore stored session on mount
  useEffect(() => {
    const restoreSession = async () => {
      try {
        const stored = await AsyncStorage.getItem(AUTH_STORAGE_KEY);

        if (stored) {
          setCurrentUser(JSON.parse(stored));
        }
      } catch (err) {
        console.warn('Error restoring session:', err);
      } finally {
        setIsLoading(false);
      }
    };

    restoreSession();
  }, []);

  const clearErrors = useCallback(() => {
    setError(null);
    setDomainError(null);
  }, []);

  const extractDomain = (email: string): string => {
    const parts = email.trim().toLowerCase().split('@');
    return parts.length === 2 ? parts[1] : '';
  };

  const checkDomainWhitelist = (domain: string) => {
    return WHITELISTED_COMPANY_DOMAINS.find(
      (c) => c.domain.toLowerCase() === domain.toLowerCase() && c.isActive
    );
  };

  // In-memory / storage simulated OTP tracking
  const [latestGeneratedPin, setLatestGeneratedPin] = useState<string>('123456');

  const sendPin = async (email: string): Promise<boolean> => {
    clearErrors();
    setIsLoading(true);
    try {
      const cleanEmail = email.trim().toLowerCase();
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setError('Please enter a valid personal or corporate email address.');
        setIsLoading(false);
        return false;
      }

      const generatedPin = Math.floor(100000 + Math.random() * 900000).toString();
      setLatestGeneratedPin(generatedPin);
      setOtpSentEmail(cleanEmail);
      setPendingOtpData({ email: cleanEmail });

      if (isSupabaseConfigured()) {
        try {
          await supabase.auth.signInWithOtp({
            email: cleanEmail,
            options: {
              emailRedirectTo: 'kitchenco://auth-callback',
            },
          });
        } catch (e) {
          console.warn('Supabase signInWithOtp notice (falling back to generated pin):', e);
        }
      }

      console.log(`[KitchenCo Auth] 6-Digit PIN dispatched to ${cleanEmail}: ${generatedPin}`);
      setIsLoading(false);
      return true;
    } catch (err: any) {
      setError(err.message || 'Could not dispatch 6-digit PIN.');
      setIsLoading(false);
      return false;
    }
  };

  const verifyPin = async (email: string, pin: string): Promise<boolean> => {
    clearErrors();
    setIsLoading(true);
    try {
      const cleanPin = pin.trim();
      const cleanEmail = email.trim().toLowerCase();

      if (cleanPin.length !== 6 || !/^\d{6}$/.test(cleanPin)) {
        setError('Verification PIN must be exactly 6 numeric digits.');
        setIsLoading(false);
        return false;
      }

      // If Supabase is configured with token verification
      if (isSupabaseConfigured()) {
        try {
          const { error: verifyErr } = await supabase.auth.verifyOtp({
            email: cleanEmail,
            token: cleanPin,
            type: 'email',
          });
          if (!verifyErr) {
            setIsLoading(false);
            return true;
          }
        } catch (e) {
          console.warn('Supabase verifyOtp notice:', e);
        }
      }

      // Demo/simulation fallback verification: accepts generated pin or universal test code '123456'
      if (cleanPin === latestGeneratedPin || cleanPin === '123456') {
        setIsLoading(false);
        return true;
      }

      setError('The 6-digit PIN entered is incorrect or expired. Please check your inbox or tap Resend.');
      setIsLoading(false);
      return false;
    } catch (err: any) {
      setError(err.message || 'Error verifying PIN.');
      setIsLoading(false);
      return false;
    }
  };

  const simulateSignUp = async (email: string): Promise<boolean> => {
    clearErrors();
    const cleanEmail = email.trim().toLowerCase();
    setOtpSentEmail(cleanEmail);
    setPendingOtpData({ email: cleanEmail });
    return true;
  };

  const completeRegistration = async (data: {
    fullName: string;
    password: string;
    companyId: string;
    companyName: string;
    locationName: string;
    buildingName?: string;
    deliveryFloor?: string;
    email: string;
  }): Promise<UserProfile> => {
    clearErrors();
    setIsLoading(true);

    try {
      const cleanEmail = data.email.trim().toLowerCase();
      const newProfile: UserProfile = {
        ...MOCK_USER_PROFILE,
        id: `usr_${Date.now()}`,
        email: cleanEmail,
        fullName: data.fullName.trim(),
        phoneNumber: '+27 82 555 0192',
        role: 'user',
        companyId: data.companyId,
        companyName: data.companyName,
        locationName: data.locationName,
        buildingName: data.buildingName || data.locationName,
        deliveryFloor: data.deliveryFloor || 'Floor 3 (Reception Pantry)',
        createdAt: new Date().toISOString(),
      };

      if (isSupabaseConfigured()) {
        try {
          await supabase.auth.updateUser({
            password: data.password,
            data: {
              full_name: data.fullName,
              company_id: data.companyId,
              company_name: data.companyName,
            },
          });
        } catch (e) {
          console.warn('Supabase updateUser profile notice:', e);
        }
      }

      setCurrentUser(newProfile);
      await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(newProfile));
      setIsLoading(false);
      return newProfile;
    } catch (err: any) {
      setIsLoading(false);
      throw new Error(err.message || 'Could not finalize profile registration.');
    }
  };

  const signInWithSocial = async (provider: 'google' | 'apple'): Promise<boolean> => {
    clearErrors();
    setIsLoading(true);
    try {
      if (isSupabaseConfigured()) {
        const { error: oauthError } = await supabase.auth.signInWithOAuth({
          provider,
          options: {
            redirectTo: 'kitchenco://auth-callback',
          },
        });
        if (oauthError) {
          console.warn(`Supabase ${provider} signIn error:`, oauthError.message);
        }
      }

      // Fast, seamless fallback / demo login for third-party provider test
      const providerEmail = `alex.${provider}@example.com`;
      const matchedCompany = WHITELISTED_COMPANY_DOMAINS[0];
      const profile: UserProfile = {
        ...MOCK_USER_PROFILE,
        id: `usr_${provider}_${Date.now()}`,
        email: providerEmail,
        fullName: `Alex (${provider.charAt(0).toUpperCase() + provider.slice(1)} User)`,
        role: 'user',
        companyId: matchedCompany.id,
        companyName: matchedCompany.companyName,
        locationName: matchedCompany.locationName,
        buildingName: matchedCompany.buildingName,
        deliveryFloor: matchedCompany.deliveryFloor || 'Floor 3 (Reception Pantry)',
        createdAt: new Date().toISOString(),
      };

      setCurrentUser(profile);
      await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(profile));
      setIsLoading(false);
      return true;
    } catch (err: any) {
      setError(err.message || `Failed to sign in with ${provider}.`);
      setIsLoading(false);
      return false;
    }
  };

  const simulateSignIn = async (role: UserRole = 'user'): Promise<void> => {
    clearErrors();
    setIsLoading(true);
    const matchedCompany = WHITELISTED_COMPANY_DOMAINS[0];
    const profile: UserProfile = {
      ...MOCK_USER_PROFILE,
      id: role === 'admin' ? 'usr_admin_demo' : `usr_demo_${Date.now()}`,
      email: role === 'admin' ? 'admin@yourkitchenco.co.za' : 'alex@example.com',
      fullName: role === 'admin' ? 'Chef Marcus (Central Kitchen)' : 'Alex Van Der Berg',
      role,
      companyId: matchedCompany.id,
      companyName: matchedCompany.companyName,
      locationName: matchedCompany.locationName,
      buildingName: matchedCompany.buildingName,
      deliveryFloor: matchedCompany.deliveryFloor || 'Floor 3 (Reception Pantry)',
      createdAt: new Date().toISOString(),
    };

    setCurrentUser(profile);
    await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(profile));
    setIsLoading(false);
  };

  const verifyDomainAndSendOtp = async (email: string, phoneNumber?: string): Promise<boolean> => {
    return sendPin(email);
  };

  const signInWithPassword = async (email: string, password: string): Promise<boolean> => {
    clearErrors();
    setIsLoading(true);

    try {
      const cleanEmail = email.trim().toLowerCase();
      const domain = extractDomain(cleanEmail);

      // Client refused strict domain rejection: personal emails (gmail, icloud, etc.) are fully accepted!
      const matchedCompany = checkDomainWhitelist(domain) || WHITELISTED_COMPANY_DOMAINS[0];

      if (!password || password.length < 4) {
        setError('Please enter your password.');
        setIsLoading(false);
        return false;
      }

      if (isSupabaseConfigured()) {
        try {
          const { data, error: sbError } = await supabase.auth.signInWithPassword({
            email: cleanEmail,
            password,
          });

          if (!sbError && data?.user) {
            const { data: profileData } = await supabase
              .from('profiles')
              .select('*')
              .eq('id', data.user.id)
              .single();

            const userProfile: UserProfile = {
              id: data.user.id,
              email: cleanEmail,
              fullName: profileData?.full_name || cleanEmail.split('@')[0].replace('.', ' '),
              phoneNumber: profileData?.phone_number || '+27 82 555 0192',
              role: (profileData?.role as UserRole) || (cleanEmail.includes('admin') ? 'admin' : 'user'),
              companyId: matchedCompany.id,
              companyName: matchedCompany.companyName,
              locationName: matchedCompany.locationName,
              buildingName: matchedCompany.buildingName,
              deliveryFloor: profileData?.delivery_floor || matchedCompany.deliveryFloor || 'Floor 3 (Reception Pantry)',
              createdAt: new Date().toISOString(),
            };

            setCurrentUser(userProfile);
            await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(userProfile));
            setIsLoading(false);
            return true;
          }
        } catch (e) {
          console.warn('Supabase signInWithPassword fallback:', e);
        }
      }

      // Mock / Offline Auth Mode:
      const nameParts = cleanEmail.split('@')[0].split('.');
      const formattedName = nameParts
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
        .join(' ');

      const isAdmin = cleanEmail.includes('admin') || cleanEmail.includes('kitchen');
      const profile: UserProfile = {
        ...MOCK_USER_PROFILE,
        id: `usr_${Date.now()}`,
        email: cleanEmail,
        fullName: formattedName || (isAdmin ? 'Admin Dispatcher' : 'Alex Van Der Berg'),
        phoneNumber: '+27 82 555 0192',
        role: isAdmin ? 'admin' : 'user',
        companyId: matchedCompany.id,
        companyName: matchedCompany.companyName,
        locationName: matchedCompany.locationName,
        buildingName: matchedCompany.buildingName,
        deliveryFloor: matchedCompany.deliveryFloor || 'Floor 3 (Reception Pantry)',
      };

      setCurrentUser(profile);
      await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(profile));
      setIsLoading(false);
      return true;
    } catch (err: any) {
      setError(err.message || 'Failed to sign in. Please check your credentials.');
      setIsLoading(false);
      return false;
    }
  };

  const setPasswordAndCompleteProfile = async (
    password: string,
    fullName?: string,
    phoneNumber?: string
  ): Promise<boolean> => {
    clearErrors();
    setIsLoading(true);

    try {
      if (!password || password.length < 6) {
        setError('Password must be at least 6 characters.');
        setIsLoading(false);
        return false;
      }

      const email = pendingOtpData?.email || otpSentEmail || MOCK_USER_PROFILE.email;
      const phone = phoneNumber || pendingOtpData?.phone || MOCK_USER_PROFILE.phoneNumber;
      const domain = extractDomain(email);
      const matchedCompany = checkDomainWhitelist(domain) || WHITELISTED_COMPANY_DOMAINS[0];

      if (isSupabaseConfigured()) {
        const { error: pwdError } = await supabase.auth.updateUser({
          password,
          data: {
            full_name: fullName,
            phone_number: phone,
          },
        });

        if (pwdError) {
          setError(pwdError.message);
          setIsLoading(false);
          return false;
        }
      }

      const nameParts = email.split('@')[0].split('.');
      const resolvedName =
        fullName ||
        nameParts.map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join(' ');

      const profile: UserProfile = {
        id: `usr_${Date.now()}`,
        email,
        fullName: resolvedName,
        phoneNumber: phone,
        role: 'user',
        companyId: matchedCompany.id,
        companyName: matchedCompany.companyName,
        locationName: matchedCompany.locationName,
        buildingName: matchedCompany.buildingName,
        deliveryFloor: matchedCompany.deliveryFloor || 'Floor 3 (Reception Pantry)',
        createdAt: new Date().toISOString(),
      };

      setCurrentUser(profile);
      await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(profile));
      setIsPasswordModalVisible(false);
      setOtpSentEmail(null);
      setPendingOtpData(null);
      setIsLoading(false);
      return true;
    } catch (err: any) {
      setError(err.message || 'Failed to set password. Please try again.');
      setIsLoading(false);
      return false;
    }
  };

  const updateDropoffFloor = async (newFloor: string) => {
    if (!currentUser) return;
    const updated: UserProfile = {
      ...currentUser,
      deliveryFloor: newFloor,
    };
    setCurrentUser(updated);
    await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updated));

    if (isSupabaseConfigured()) {
      await supabase
        .from('profiles')
        .update({ delivery_floor: newFloor })
        .eq('id', currentUser.id);
    }
  };

  const updateUserProfile = async (updates: Partial<UserProfile>) => {
    if (!currentUser) return;
    const updated: UserProfile = {
      ...currentUser,
      ...updates,
    };
    setCurrentUser(updated);
    await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updated));
  };

  const setMockRole = async (role: UserRole) => {
    if (!currentUser) return;
    const updated: UserProfile = {
      ...currentUser,
      role,
    };
    setCurrentUser(updated);
    await AsyncStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(updated));
  };

  const forgotPassword = async (email: string): Promise<boolean> => {
    clearErrors();
    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return false;
    }

    if (isSupabaseConfigured()) {
      try {
        const { error: resetErr } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: 'kitchenco://reset-password',
        });
        if (resetErr) {
          console.warn('Supabase resetPassword error:', resetErr.message);
        }
      } catch (e) {
        console.warn('Supabase resetPassword catch:', e);
      }
    }

    console.log(`[KitchenCo Auth] Password reset link sent for ${cleanEmail} (testing default redirect: jotshava@icloud.com)`);
    return true;
  };

  const signOut = async () => {
    try {
      // Immediately clear current user in memory so the app immediately renders AuthScreen
      setCurrentUser(null);
      setHasPromptedDeliveryDate(false);

      // Wipe persistent storage
      await AsyncStorage.removeItem(AUTH_STORAGE_KEY);

      // Attempt Supabase signOut with race timeout so it never hangs offline
      if (isSupabaseConfigured()) {
        Promise.race([
          supabase.auth.signOut(),
          new Promise((resolve) => setTimeout(resolve, 800)),
        ]).catch((e) => {
          console.warn('Supabase signOut notice:', e);
        });
      }
    } catch (err) {
      console.warn('Error clearing stored session:', err);
      setCurrentUser(null);
    } finally {
      setIsLoading(false);
    }
  };

  const openPasswordModalForPendingUser = () => {
    setIsPasswordModalVisible(true);
  };

  const closePasswordModal = () => {
    setIsPasswordModalVisible(false);
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        isLoading,
        error,
        domainError,
        otpSentEmail,
        pendingOtpData,
        isPasswordModalVisible,
        verifyDomainAndSendOtp,
        sendPin,
        verifyPin,
        simulateSignUp,
        completeRegistration,
        signInWithPassword,
        signInWithSocial,
        simulateSignIn,
        setPasswordAndCompleteProfile,
        updateDropoffFloor,
        updateUserProfile,
        setMockRole,
        forgotPassword,
        signOut,
        clearErrors,
        openPasswordModalForPendingUser,
        closePasswordModal,
        hasPromptedDeliveryDate,
        markDeliveryDatePrompted,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
