import React, { useState, useEffect, useRef } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { toast } from 'sonner';
import { accessTokenFrom, authService } from '@/services/auth';
import { useAuth } from '@/hooks/useAuth';
import { clearReturnPath, readReturnPath } from '@/lib/returnTo';
import { isAtLeastMinimumAge, maximumDateOfBirthForMinimumAge } from '@/lib/age';
import { SocialAuthError } from '@/types/auth';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

interface GoogleAuthButtonProps {
  onSuccess?: (user: any) => void;
  onError?: (error: any) => void;
  className?: string;
}

export function GoogleAuthButton({ onSuccess, onError, className }: GoogleAuthButtonProps) {
  const navigate = useNavigate();
  const location = useLocation();
  const { setUser } = useAuth();
  const returnTo = readReturnPath(location.search, (location.state as { from?: { pathname?: string; search?: string } } | null)?.from);
  const returnToRef = useRef(returnTo);
  returnToRef.current = returnTo;
  const [isLoading, setIsLoading] = useState(false);
  const [googleInitialized, setGoogleInitialized] = useState(false);
  const [pendingGoogle, setPendingGoogle] = useState<{
    token: string;
    userData: { id: string; email: string; name: string; picture?: string };
  } | null>(null);
  const [dateOfBirth, setDateOfBirth] = useState('');
  const [dateError, setDateError] = useState<string | null>(null);
  const googleButtonRef = useRef<HTMLDivElement>(null);

  // Initialize Google Identity Services
  useEffect(() => {
    const initializeGoogle = () => {
      if (window.google && window.google.accounts) {
        window.google.accounts.id.initialize({
          client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID,
          callback: handleGoogleResponse,
        });
        setGoogleInitialized(true);
      } else {
        // Fallback: load Google Identity Services script
        const script = document.createElement('script');
        script.src = 'https://accounts.google.com/gsi/client';
        script.async = true;
        script.defer = true;
        script.onload = () => {
          if (window.google && window.google.accounts) {
            window.google.accounts.id.initialize({
              client_id: import.meta.env.VITE_GOOGLE_CLIENT_ID,
              callback: handleGoogleResponse,
            });
            setGoogleInitialized(true);
          }
        };
        document.head.appendChild(script);
      }
    };

    initializeGoogle();
  }, []);

  const finishGoogleSignIn = async (
    googleUserData: { token: string; userData: { id: string; email: string; name: string; picture?: string } },
    birthDate?: string,
  ) => {
    const authResult = await authService.socialAuth({
      provider: 'google',
      token: googleUserData.token,
      userData: googleUserData.userData,
      dateOfBirth: birthDate,
    });

    if (!authResult.success || !authResult.data || !authResult.data.user) {
      throw new Error(authResult.message || 'Google authentication failed - invalid response structure');
    }

    localStorage.setItem('auth_token', accessTokenFrom(authResult.data.token));
    localStorage.setItem('user', JSON.stringify(authResult.data.user));
    setUser(authResult.data.user);
    toast.success('Welcome back! You have been logged in successfully.');
    clearReturnPath();
    navigate(returnToRef.current, { replace: true });
    if (onSuccess) onSuccess(authResult.data.user);
  };

  const handleGoogleResponse = async (response: any) => {
    setIsLoading(true);
    setDateError(null);

    try {
      const payload = JSON.parse(atob(response.credential.split('.')[1]));
      const googleUserData = {
        token: response.credential as string,
        userData: {
          id: payload.sub as string,
          email: payload.email as string,
          name: `${payload.given_name || ''} ${payload.family_name || ''}`.trim(),
          picture: payload.picture as string | undefined,
        },
      };

      try {
        await finishGoogleSignIn(googleUserData);
      } catch (error: any) {
        if (error instanceof SocialAuthError && error.requiresDateOfBirth) {
          setPendingGoogle(googleUserData);
          return;
        }
        throw error;
      }
    } catch (error: any) {
      toast.error(error.message || 'Google authentication failed');
      if (onError) onError(error);
    } finally {
      setIsLoading(false);
    }
  };

  const submitGoogleDateOfBirth = async () => {
    if (!pendingGoogle) return;
    if (!dateOfBirth) {
      setDateError('Date of birth is required to create an account.');
      return;
    }
    if (!isAtLeastMinimumAge(dateOfBirth)) {
      setDateError('You must be at least 13 years old.');
      return;
    }
    setIsLoading(true);
    setDateError(null);
    try {
      await finishGoogleSignIn(pendingGoogle, dateOfBirth);
      setPendingGoogle(null);
    } catch (error: any) {
      setDateError(error.message || 'Google authentication failed');
      toast.error(error.message || 'Google authentication failed');
      if (onError) onError(error);
    } finally {
      setIsLoading(false);
    }
  };

  const handleGoogleAuth = async () => {
    if (!googleInitialized || !window.google?.accounts) {
      toast.error('Google sign-in is unavailable. Please try again shortly.');
      return;
    }
    
    try {
      // Trigger Google One Tap or Sign-In
      window.google.accounts.id.prompt((notification: any) => {
        if (notification.isNotDisplayed() || notification.isSkippedMoment()) {
          const host = googleButtonRef.current;
          if (!host) {
            toast.error('Google sign-in is unavailable. Please try again shortly.');
            return;
          }
          host.replaceChildren();
          window.google.accounts.id.renderButton(
            host,
            { theme: 'outline', size: 'large', text: 'signin_with' }
          );
        }
      });
    } catch (error: any) {
      toast.error(error.message || 'Google authentication failed');
    }
  };

  if (pendingGoogle) {
    return (
      <div className={className}>
        <div className="space-y-3 rounded-lg border border-slate-200 p-4">
          <p className="text-sm text-slate-700">
            A new Google account needs a date of birth. You must be at least 13 years old.
          </p>
          <div className="space-y-2">
            <Label htmlFor="google-date-of-birth">Date of birth</Label>
            <Input
              id="google-date-of-birth"
              type="date"
              value={dateOfBirth}
              max={maximumDateOfBirthForMinimumAge()}
              onChange={event => setDateOfBirth(event.target.value)}
            />
          </div>
          {dateError && <p role="alert" className="text-sm text-red-700">{dateError}</p>}
          <Button className="w-full" onClick={submitGoogleDateOfBirth} disabled={isLoading}>
            {isLoading ? 'Creating account...' : 'Continue with Google'}
          </Button>
          <Button
            className="w-full"
            variant="outline"
            disabled={isLoading}
            onClick={() => {
              setPendingGoogle(null);
              setDateOfBirth('');
              setDateError(null);
            }}
          >
            Back
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={className}>
      <Button
        onClick={handleGoogleAuth}
        disabled={isLoading}
        className="w-full bg-[#0B57D0] hover:bg-[#0842A0] text-white"
        variant="outline"
      >
        {isLoading ? (
          'Loading...'
        ) : (
          <>
            <svg className="mr-2 h-4 w-4" viewBox="0 0 24 24">
              <path
                fill="currentColor"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="currentColor"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="currentColor"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
              />
              <path
                fill="currentColor"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
              />
            </svg>
            Continue with Google
          </>
        )}
      </Button>
      <div id="google-signin-button" ref={googleButtonRef} className="mt-2 flex justify-center" />
    </div>
  );
}
