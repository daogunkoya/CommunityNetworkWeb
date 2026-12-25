import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { MatchGrinderLogo } from '@/components/MatchGrinderLogo';
import { Footer } from '@/components/Footer';
import { Button } from '@/components/ui/button';
import { useAuth } from '@/hooks/useAuth';
import { profileService } from '@/services/profile';
import { signInUrl } from '@/lib/returnTo';

const DeleteAccount = () => {
  const navigate = useNavigate();
  const { user, setUser } = useAuth();
  const [isDeleting, setIsDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [deleted, setDeleted] = useState(false);

  const handleDelete = async () => {
    if (!confirm('Delete your MatchGrinder account? This signs you out everywhere and cannot be undone.')) return;
    setIsDeleting(true);
    setError(null);
    try {
      await profileService.deleteAccount();
      setUser(null);
      setDeleted(true);
    } catch (deleteError) {
      setError(deleteError instanceof Error ? deleteError.message : 'Failed to delete account');
    } finally {
      setIsDeleting(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-gray-50 to-gray-100 flex flex-col">
      <div className="container mx-auto px-4 py-8 max-w-3xl flex-1">
        <div className="mb-8 text-center">
          <div className="flex justify-center mb-4">
            <MatchGrinderLogo />
          </div>
          <h1 className="text-4xl font-bold text-gray-900 mb-2">Delete your MatchGrinder account</h1>
          <p className="text-gray-600">
            This page explains how to delete a MatchGrinder account and the data stored with it.
          </p>
        </div>

        <div className="bg-white rounded-lg shadow-lg p-8 space-y-8">
          {deleted ? (
            <section>
              <h2 className="text-2xl font-semibold text-gray-900 mb-3">Account deleted</h2>
              <p className="text-gray-700 leading-relaxed">
                Your MatchGrinder account has been deleted and every signed-in session was ended.
              </p>
              <Button className="mt-4" onClick={() => navigate('/')}>Back to MatchGrinder</Button>
            </section>
          ) : (
            <>
              <section>
                <h2 className="text-2xl font-semibold text-gray-900 mb-3">How to request deletion</h2>
                <ol className="list-decimal list-inside space-y-2 text-gray-700">
                  <li>Open this page at https://matchgrinder.com/delete-account. You do not need to reinstall the app.</li>
                  <li>If you can sign in, sign in first. After you are signed in, this page shows a delete button, and your MatchGrinder profile also has Delete account.</li>
                  <li>If you cannot sign in, email privacy@matchgrinder.com or use the contact form and ask us to delete the account. Include the email address on the account.</li>
                </ol>
                <p className="text-gray-700 leading-relaxed mt-4">
                  MatchGrinder does not delete an account just because someone typed an email address. We confirm the request by signing in, or by checking the contact request against the account.
                </p>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-gray-900 mb-3">What is deleted</h2>
                <ul className="list-disc list-inside space-y-2 text-gray-700">
                  <li>Your MatchGrinder account and profile, including name, email, date of birth, and optional phone, bio, location, and photo</li>
                  <li>Sports interests and skill levels stored on the account</li>
                  <li>Every signed-in session for that account</li>
                  <li>Messages, device tokens, and other records that the service removes with the account</li>
                  <li>Games and tournaments that nobody else joined, and tournaments that are still drafts</li>
                </ul>
              </section>

              <section>
                <h2 className="text-2xl font-semibold text-gray-900 mb-3">What is kept</h2>
                <p className="text-gray-700 leading-relaxed">
                  If other people joined a game or a published tournament, that event is cancelled and the record is kept. Those participants are notified, and the organiser is reassigned to another participant. The account itself is then deleted and every session is revoked. Records required for legal, security, or fraud-prevention reasons may also be kept. MatchGrinder does not define a separate retention period in the application code.
                </p>
              </section>

              {user ? (
                <section>
                  <h2 className="text-2xl font-semibold text-gray-900 mb-3">Delete this signed-in account</h2>
                  <p className="text-gray-700 leading-relaxed mb-4">
                    You are signed in as {user.email}. Deleting the account ends every session and cannot be undone.
                  </p>
                  {error && <p role="alert" className="text-red-700 mb-3">{error}</p>}
                  <Button variant="destructive" onClick={handleDelete} disabled={isDeleting}>
                    {isDeleting ? 'Deleting...' : 'Delete my MatchGrinder account'}
                  </Button>
                </section>
              ) : (
                <section>
                  <h2 className="text-2xl font-semibold text-gray-900 mb-3">Request deletion without the app</h2>
                  <div className="flex flex-col sm:flex-row gap-3">
                    <Button asChild>
                      <Link to={signInUrl('/delete-account')}>Sign in to delete your account</Link>
                    </Button>
                    <Button asChild variant="outline">
                      <Link to="/contact">Request deletion through Contact</Link>
                    </Button>
                  </div>
                  <p className="text-gray-700 leading-relaxed mt-4">
                    You can also email{' '}
                    <a className="text-blue-600 hover:underline" href="mailto:privacy@matchgrinder.com?subject=MatchGrinder%20account%20deletion%20request">
                      privacy@matchgrinder.com
                    </a>
                    .
                  </p>
                </section>
              )}
            </>
          )}
        </div>
      </div>
      <Footer />
    </div>
  );
};

export default DeleteAccount;
