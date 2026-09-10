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
  signInWithPassword: (email: string, password: string) => Promise<boolean>;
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

  const verifyDomainAndSendOtp = async (email: string, phoneNumber?: string): Promise<boolean> => {
    clearErrors();
    setIsLoading(true);

    try {
      const cleanEmail = email.trim().toLowerCase();
      const domain = extractDomain(cleanEmail);

      if (!domain) {
        setDomainError('Please enter a valid work email address (e.g. name@intellectdesign.com).');
        setIsLoading(false);
        return false;
      }

      // Strict Domain Whitelist Check (Strictly intellectdesign.com)
      const matchedCompany = checkDomainWhitelist(domain);

      if (!matchedCompany) {
        setDomainError(
          "Oops! We aren't delivering to your company just yet. Please check for spelling mistakes or contact support."
        );
        setIsLoading(false);
        return false;
      }

      if (isSupabaseConfigured()) {
        const { error: sbError } = await supabase.auth.signInWithOtp({
          email: cleanEmail,
          options: {
            emailRedirectTo: 'kitchenco://auth-callback',
            data: {
              phone_number: phoneNumber || '',
              company_domain: domain,
            },
          },
        });

        if (sbError) {
          setError(sbError.message);
          setIsLoading(false);
          return false;
        }
      }

      setOtpSentEmail(cleanEmail);
      setPendingOtpData({ email: cleanEmail, phone: phoneNumber?.trim() });
      setIsLoading(false);
      return true;
    } catch (err: any) {
      setError(err.message || 'An unexpected error occurred during verification.');
      setIsLoading(false);
      return false;
    }
  };

  const signInWithPassword = async (email: string, password: string): Promise<boolean> => {
    clearErrors();
    setIsLoading(true);

    try {
      const cleanEmail = email.trim().toLowerCase();
      const domain = extractDomain(cleanEmail);

      const matchedCompany = checkDomainWhitelist(domain);
      if (!matchedCompany) {
        setDomainError(
          "Oops! We aren't delivering to your company just yet. Please check for spelling mistakes or contact support."
        );
        setIsLoading(false);
        return false;
      }

      // TODO -- Consider implementing this via supabase auth with magic link or OTP instead of password for better security
      if (!password || password.length < 6) {
        setError('Please enter a valid password (at least 6 characters).');
        setIsLoading(false);
        return false;
      }

      if (isSupabaseConfigured()) {
        const { data, error: sbError } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });

        if (sbError) {
          setError(sbError.message);
          setIsLoading(false);
          return false;
        }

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
          role: (profileData?.role as UserRole) || 'user',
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

      // Mock Mode Authentication
      const nameParts = cleanEmail.split('@')[0].split('.');
      const formattedName = nameParts
        .map((p) => p.charAt(0).toUpperCase() + p.slice(1))
        .join(' ');

      const profile: UserProfile = {
        ...MOCK_USER_PROFILE,
        id: `usr_${Date.now()}`,
        email: cleanEmail,
        fullName: formattedName || 'Alex Van Der Berg',
        phoneNumber: '+27 82 555 0192',
        role: 'user',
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
    const domain = extractDomain(cleanEmail);

    const matched = checkDomainWhitelist(domain);
    if (!matched) {
      setDomainError("Oops! We aren't delivering to your company just yet.");
      return false;
    }

    if (isSupabaseConfigured()) {
      const { error: resetErr } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
        redirectTo: 'kitchenco://reset-password',
      });
      if (resetErr) {
        setError(resetErr.message);
        return false;
      }
    }

    return true;
  };

  const signOut = async () => {
    setIsLoading(true);
    try {
      if (isSupabaseConfigured()) {
        await supabase.auth.signOut();
      }
      await AsyncStorage.removeItem(AUTH_STORAGE_KEY);
      setCurrentUser(null);
      setHasPromptedDeliveryDate(false);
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
        signInWithPassword,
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
