import { useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { useState, useEffect, useRef } from 'react';
import { authService } from '@/services/auth';
import { useToast } from '@/hooks/use-toast';
import { useAuth } from '@/hooks/useAuth';
import { profileService, type Profile, UpdateProfileData } from '@/services/profile';
import { Loader2, Camera, User, MapPin, Phone, Mail } from 'lucide-react';
import AddressInput from '@/components/ui/AddressInput';
import { Skeleton } from '@/components/ui/skeleton';
import { getStorageUrlSafe } from '@/utils/storage';
import SportInterests from '@/components/SportInterests';

export default function Profile() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isUpdating, setIsUpdating] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [formData, setFormData] = useState<UpdateProfileData>({});
  const [selectedAddress, setSelectedAddress] = useState<any>(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [revokeOthers, setRevokeOthers] = useState(false);
  const [passwordSaved, setPasswordSaved] = useState(false);
  const [isChangingPassword, setIsChangingPassword] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { toast } = useToast();
  const { user, setUser, signOutOthers } = useAuth();
  const navigate = useNavigate();

  // Suppress external widget errors (Lindy AI, etc.)
  useEffect(() => {
    const originalConsoleError = console.error;
    const errorFilter = (message: string) => {
      // Filter out external widget errors that don't affect our app
      if (
        message.includes('RelayNetwork') ||
        message.includes('AppInitializersQuery') ||
        message.includes('_app-99e55cd6713a1e28.js')
      ) {
        // These are external widget errors, we can ignore them
        return true;
      }
      return false;
    };

    // Only suppress if it's an external widget error
    console.error = (...args: any[]) => {
      const message = args.join(' ');
      if (!errorFilter(message)) {
        originalConsoleError.apply(console, args);
      }
    };

    return () => {
      console.error = originalConsoleError;
    };
  }, []);

  // Load profile on component mount
  useEffect(() => {
    if (user) {
      loadProfile();
    } else {
      setIsLoading(false);
    }
  }, [user]);

  const loadProfile = async () => {
    try {
      setIsLoading(true);
      const profileData = await profileService.getProfile();
      setProfile(profileData);
      setFormData({
        email: profileData.email || '',
        location: profileData.location || '',
        phone: profileData.phone || '',
      });
    } catch (error: any) {
      console.error('Profile load error:', error);
      
      // Handle 401 Unauthorized errors
      if (error?.response?.status === 401 || error?.message?.includes('Unauthorized')) {
        toast({
          title: 'Authentication Required',
          description: 'Your session has expired. Please log in again.',
          variant: 'destructive',
        });
        // Clear invalid auth data
        localStorage.removeItem('auth_token');
        localStorage.removeItem('user');
        // Redirect to signin after a short delay
        setTimeout(() => {
          window.location.href = '/signin';
        }, 2000);
        return;
      }
      
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to load profile',
        variant: 'destructive',
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleInputChange = (field: keyof UpdateProfileData, value: string) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (file) {
      console.log('File selected:', file.name, file.size, file.type);
      setFormData(prev => ({
        ...prev,
        profile_picture: file
      }));
    }
  };

  const handleImageClick = () => {
    console.log('Image click handler called');
    console.log('File input ref:', fileInputRef.current);
    fileInputRef.current?.click();
  };

  const handleSave = async () => {
    try {
      setIsUpdating(true);
      console.log('Saving profile with form data:', formData);
      const updatedProfile = await profileService.updateProfile(formData);
      setProfile(updatedProfile);
      if (user) {
        const nextUser = { ...user, ...updatedProfile };
        authService.setStoredUser(nextUser);
        setUser(nextUser);
      }
      setIsEditing(false);
      toast({
        title: 'Success',
        description: 'Profile updated successfully',
      });
    } catch (error) {
      console.error('Profile update error:', error);
      toast({
        title: 'Error',
        description: error instanceof Error ? error.message : 'Failed to update profile',
        variant: 'destructive',
      });
    } finally {
      setIsUpdating(false);
    }
  };

  const handleCancel = () => {
    if (profile) {
      setFormData({
        email: profile.email || '',
        location: profile.location || '',
        phone: profile.phone || '',
      });
    }
    setIsEditing(false);
  };

  const handlePasswordChange = async (event: React.FormEvent) => {
    event.preventDefault();
    if (newPassword !== confirmPassword) {
      toast({ title: 'Error', description: 'The new passwords do not match.', variant: 'destructive' });
      return;
    }
    setIsChangingPassword(true);
    try {
      await profileService.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
        new_password_confirmation: confirmPassword,
        revoke_other_sessions: revokeOthers,
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSaved(true);
      toast({ title: 'Password updated', description: revokeOthers ? 'Other devices will be signed out once the server confirms it.' : 'Your password was changed on this account.' });
    } catch (error) {
      toast({ title: 'Error', description: error instanceof Error ? error.message : 'Failed to change password', variant: 'destructive' });
    } finally {
      setIsChangingPassword(false);
    }
  };

  const handleSignOutOthers = async () => {
    const { error } = await signOutOthers();
    if (error) {
      toast({ title: 'Other devices are still signed in', description: 'The server did not confirm those sessions were ended.', variant: 'destructive' });
      return;
    }
    setPasswordSaved(false);
    setRevokeOthers(false);
    toast({ title: 'Other devices signed out', description: 'This device stays signed in.' });
  };

  const handleDeleteAccount = async () => {
    if (!confirm('Delete your account? This signs you out everywhere and cannot be undone.')) return;
    try {
      await profileService.deleteAccount();
      setUser(null);
      navigate('/signin');
    } catch (error) {
      toast({ title: 'Error', description: error instanceof Error ? error.message : 'Failed to delete account', variant: 'destructive' });
    }
  };

  const getInitials = (firstName: string, lastName: string) => {
    return `${firstName.charAt(0)}${lastName.charAt(0)}`.toUpperCase();
  };

  if (!user) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <Card className="w-full max-w-md bg-white">
          <CardHeader>
            <CardTitle className="text-center">Login Required</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground text-center mb-4">
              You need to be logged in to view your profile.
            </p>
            <Button onClick={() => navigate('/signin')} className="w-full">
              Go to Login
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (isLoading) {
    return (
      <div className="min-h-screen bg-white p-4">
        <p role="status" className="sr-only">Loading profile...</p>
        <div className="max-w-2xl mx-auto space-y-6">
          <Skeleton className="h-8 w-48" />
          <Card>
            <CardHeader>
              <Skeleton className="h-6 w-32" />
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex items-center gap-4">
                <Skeleton className="h-20 w-20 rounded-full" />
                <div className="space-y-2 flex-1">
                  <Skeleton className="h-4 w-32" />
                  <Skeleton className="h-4 w-24" />
                </div>
              </div>
              <div className="space-y-4">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  if (!profile) {
    return (
      <div className="min-h-screen bg-white flex items-center justify-center">
        <Card className="w-full max-w-md bg-white">
          <CardHeader>
            <CardTitle className="text-center">Profile Not Found</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-muted-foreground text-center">
              Unable to load your profile. Please try again.
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background p-4">
      <div className="max-w-2xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Profile</h1>
            <p className="text-muted-foreground">Manage your account settings</p>
          </div>
        </div>

        {/* Profile Card */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <User className="h-5 w-5" />
              Personal Information
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-6">
            {/* Profile Picture Section */}
            <div className="flex items-center gap-4">
              <div className="relative">
                <Avatar className="h-20 w-20 cursor-pointer hover:opacity-80 transition-opacity" onClick={handleImageClick}>
                  <AvatarImage 
                    src={profile.profile_picture ? 
                      (profile.profile_picture.startsWith('http') ? 
                        profile.profile_picture : 
                        getStorageUrlSafe(profile.profile_picture)
                      ) : undefined
                    }
                    alt={profile.full_name}
                    style={{ objectFit: 'cover' }}
                  />
                  <AvatarFallback className="text-lg">
                    {getInitials(profile.first_name, profile.last_name)}
                  </AvatarFallback>
                </Avatar>
                <div 
                  className="absolute -bottom-1 -right-1 bg-primary text-primary-foreground rounded-full p-1 cursor-pointer hover:bg-primary/80" 
                  onClick={(e) => {
                    e.stopPropagation();
                    console.log('Camera icon clicked');
                    handleImageClick();
                  }}
                >
                  <Camera className="h-3 w-3" />
                </div>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleFileSelect}
                  className="hidden"
                  style={{ display: 'none' }}
                />
              </div>
              <div>
                <h3 className="font-semibold text-lg">{profile.full_name}</h3>
                <p className="text-muted-foreground">{profile.email}</p>
                {profile.email_verified_at && (
                  <span className="text-xs text-green-600 bg-green-100 px-2 py-1 rounded-full">
                    Email Verified
                  </span>
                )}
              </div>
            </div>

            {/* Form Fields */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="first_name">First Name</Label>
                <Input
                  id="first_name"
                  value={profile.first_name}
                  disabled
                  className="bg-gray-50"
                />
                <p className="text-xs text-muted-foreground">
                  First name cannot be changed
                </p>
              </div>

              <div className="space-y-2">
                <Label htmlFor="last_name">Last Name</Label>
                <Input
                  id="last_name"
                  value={profile.last_name}
                  disabled
                  className="bg-gray-50"
                />
                <p className="text-xs text-muted-foreground">
                  Last name cannot be changed
                </p>
              </div>

              <div className="space-y-2">
                <AddressInput
                  value={isEditing ? formData.location || '' : profile.location || ''}
                  onChange={(value) => handleInputChange('location', value)}
                  onAddressSelect={(address) => {
                    setSelectedAddress(address);
                    handleInputChange('location', address.formatted_address);
                  }}
                  placeholder="Enter your address or location"
                  label="Address/Location"
                  disabled={!isEditing}
                  showPostcodeSearch={true}
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="phone" className="flex items-center gap-2">
                  <Phone className="h-4 w-4" />
                  Phone Number
                </Label>
                <Input
                  id="phone"
                  value={isEditing ? formData.phone || '' : profile.phone || ''}
                  onChange={(e) => handleInputChange('phone', e.target.value)}
                  disabled={!isEditing}
                  placeholder="Enter your phone number"
                />
              </div>

              <div className="space-y-2 sm:col-span-2">
                <Label htmlFor="email" className="flex items-center gap-2">
                  <Mail className="h-4 w-4" />
                  Email Address
                </Label>
                <Input
                  id="email"
                  type="email"
                  value={isEditing ? formData.email || '' : profile.email}
                  onChange={(e) => handleInputChange('email', e.target.value)}
                  disabled={!isEditing}
                  placeholder="Enter your email address"
                />
                {!isEditing && (
                  <p className="text-xs text-muted-foreground">
                    Click "Edit Profile" to change your email
                  </p>
                )}
              </div>
            </div>

            {/* Action Buttons */}
            <div className="flex gap-3 pt-4">
              {!isEditing ? (
                <>
                  <Button onClick={() => setIsEditing(true)} className="flex-1 sm:flex-none">
                    Edit Profile
                  </Button>
                  <Button 
                    variant="outline" 
                    onClick={handleImageClick}
                    className="flex-1 sm:flex-none"
                  >
                    Upload Photo
                  </Button>

                </>
              ) : (
                <>
                  <Button 
                    onClick={handleSave} 
                    disabled={isUpdating}
                    className="flex-1 sm:flex-none"
                  >
                    {isUpdating ? (
                      <>
                        <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                        Saving...
                      </>
                    ) : (
                      'Save Changes'
                    )}
                  </Button>
                  <Button 
                    variant="outline" 
                    onClick={handleCancel}
                    className="flex-1 sm:flex-none"
                  >
                    Cancel
                  </Button>
                </>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Sport Interests Section */}
        <SportInterests />

        <Card>
          <CardHeader>
            <CardTitle>Password</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handlePasswordChange} className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="current_password">Current password</Label>
                <Input id="current_password" type="password" autoComplete="current-password" value={currentPassword} onChange={e => setCurrentPassword(e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="new_password">New password</Label>
                <Input id="new_password" type="password" autoComplete="new-password" minLength={8} value={newPassword} onChange={e => setNewPassword(e.target.value)} required />
              </div>
              <div className="space-y-2">
                <Label htmlFor="confirm_new_password">Confirm new password</Label>
                <Input id="confirm_new_password" type="password" autoComplete="new-password" minLength={8} value={confirmPassword} onChange={e => setConfirmPassword(e.target.value)} required />
              </div>
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" className="mt-1" checked={revokeOthers} onChange={e => setRevokeOthers(e.target.checked)} />
                <span>Also sign out of other devices</span>
              </label>
              <Button type="submit" disabled={isChangingPassword}>{isChangingPassword ? 'Saving...' : 'Update password'}</Button>
              {passwordSaved && !revokeOthers && (
                <Button type="button" variant="outline" onClick={handleSignOutOthers}>Sign out of other devices</Button>
              )}
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Delete account</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <p className="text-sm text-muted-foreground">Deleting the account ends every signed-in session.</p>
            <Button variant="destructive" onClick={handleDeleteAccount}>Delete account</Button>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
