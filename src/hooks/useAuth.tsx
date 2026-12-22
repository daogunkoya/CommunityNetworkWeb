import { useState, useEffect, createContext, useContext } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { accessTokenFrom, authService, type LogoutScope } from '@/services/auth';
import { profileService } from '@/services/profile';
import { AuthUser, LoginCredentials, RegisterData } from '@/types/auth';

interface AuthContextType {
  user: AuthUser | null;
  loading: boolean;
  isLoggedIn: boolean;
  setUser: (user: AuthUser | null) => void;
  signUp: (email: string, password: string, userData: any) => Promise<{ error: any }>;
  signIn: (email: string, password: string) => Promise<{ error: any }>;
  signOut: (scope?: Extract<LogoutScope, 'current' | 'all'>) => Promise<{ error: any }>;
  signOutLocally: () => void;
  signOutOthers: () => Promise<{ error: any }>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const queryClient = useQueryClient();
  const [user, setUser] = useState<AuthUser | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    // Check for stored user on app load
    const checkAuth = async () => {
      try {
        const storedUser = authService.getStoredUser();
        if (storedUser && authService.isAuthenticated()) {
          setUser(storedUser);

          // Fetch fresh profile data in background to ensure 'role' and other fields are up-to-date
          try {
            const freshProfile = await profileService.getProfile();
            if (freshProfile) {
              const updatedUser = { ...storedUser, ...freshProfile };
              setUser(updatedUser);
              authService.setStoredUser(updatedUser);
            }
          } catch (syncError) {
            console.warn('Silent profile sync failed:', syncError);
          }
        }
      } catch (error) {
        console.error('Auth check error:', error);
      } finally {
        setLoading(false);
      }
    };

    checkAuth();
    const clearSession = () => {
      queryClient.clear();
      setUser(null);
    };
    window.addEventListener('auth:unauthorized', clearSession);
    return () => window.removeEventListener('auth:unauthorized', clearSession);
  }, [queryClient]);

  const signUp = async (email: string, password: string, userData: any) => {
    try {
      const registerData = {
        first_name: userData.first_name,
        last_name: userData.last_name,
        email,
        password,
        password_confirmation: userData.password_confirmation ?? userData.passwordConfirmation ?? '',
        location: userData.location,
        gender: userData.gender,
        date_of_birth: userData.date_of_birth,
        phone: userData.phone,
        bio: userData.bio,
        interests: userData.interests,
        skill_level: userData.skill_level,
      };

      const response = await authService.register(registerData);

      // Check if response is successful and has the expected data structure
      if (!response.success || !response.data || !response.data.user) {
        throw new Error(response.message || 'Registration failed - invalid response structure');
      }

      const requiresVerification = Boolean(response.requires_verification || response.data?.requires_verification || !response.data?.token);
      if (!requiresVerification) {
        authService.setStoredUser(response.data.user);
        authService.setStoredToken(accessTokenFrom(response.data.token));
        setUser(response.data.user);
      }

      return { error: null };
    } catch (error: any) {
      return { error };
    }
  };

  const signIn = async (email: string, password: string) => {
    try {
      const credentials: LoginCredentials = { email, password };
      const response = await authService.login(credentials);


      // Check if response is successful and has the expected data structure
      if (!response.success || !response.data || !response.data.user) {
        throw new Error(response.message || 'Login failed - invalid response structure');
      }

      // Store user and token in localStorage
      authService.setStoredUser(response.data.user);
      // Handle both string and object token formats
      authService.setStoredToken(accessTokenFrom(response.data.token));

      setUser(response.data.user);
      return { error: null };
    } catch (error: any) {
      return { error };
    }
  };

  const endSession = async (scope: Extract<LogoutScope, 'current' | 'all'>) => {
    try {
      await authService.logout(scope);
      queryClient.clear();
      setUser(null);
      return { error: null };
    } catch (error: any) {
      return { error };
    }
  };

  const signOut = (scope: Extract<LogoutScope, 'current' | 'all'> = 'current') => endSession(scope);

  const signOutLocally = () => {
    authService.signOutOnThisDevice();
    queryClient.clear();
    setUser(null);
  };

  const signOutOthers = async () => {
    try {
      await authService.logout('others');
      return { error: null };
    } catch (error: any) {
      return { error };
    }
  };

  return (
    <AuthContext.Provider value={{
      user,
      loading,
      isLoggedIn: !!user,
      setUser,
      signUp,
      signIn,
      signOut,
      signOutLocally,
      signOutOthers
    }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}
