import { lazy, Suspense } from "react";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useParams } from "react-router-dom";
import { AuthProvider, useAuth } from "@/hooks/useAuth";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { CanonicalTags } from '@/components/CanonicalTags';

const Layout = lazy(() => import("@/components/Layout").then(module => ({ default: module.Layout })));
const NotFound = lazy(() => import("./pages/NotFound"));
const LandingPage = lazy(() => import("./pages/LandingPage"));
const PrivacyPolicy = lazy(() => import("./pages/PrivacyPolicy"));
const TermsOfService = lazy(() => import("./pages/TermsOfService"));
const Contact = lazy(() => import("./pages/Contact"));
const AccountRecovery = lazy(() => import('./pages/AccountRecovery'));
const Eula = lazy(() => import("./pages/Eula"));
const RegistrationFlow = lazy(() => import('./components/auth/RegistrationFlow').then(module => ({ default: module.RegistrationFlow })));
const SigninFlow = lazy(() => import('./components/auth/SigninFlow').then(module => ({ default: module.SigninFlow })));
const Home = lazy(() => import("./pages/Home"));
const Discussion = lazy(() => import("./pages/Discussion"));
const Games = lazy(() => import("./pages/Games"));
const Tournament = lazy(() => import("./pages/Tournament"));
const TournamentDetail = lazy(() => import("./pages/TournamentDetail"));
const GameDetail = lazy(() => import("./pages/GameDetail"));
const DiscussionDetail = lazy(() => import("./pages/DiscussionDetail"));
const Messages = lazy(() => import("./pages/Messages"));
const Profile = lazy(() => import("./pages/Profile"));
const AdminReports = lazy(() => import("./pages/AdminReports"));
const DeleteAccount = lazy(() => import("./pages/DeleteAccount"));

const queryClient = new QueryClient();

function DiscussionApiPathRedirect() {
  const { id } = useParams<{ id: string }>();
  return <Navigate to={`/discussion/${id}`} replace />;
}

function RouteFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50">
      <div className="text-center">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-4"></div>
        <p className="text-gray-600">Loading...</p>
      </div>
    </div>
  );
}

// Component to handle routing based on authentication status
const AppRoutes = () => {
  const { user, loading } = useAuth();

  // Show loading spinner while checking authentication
  if (loading) {
    return <RouteFallback />;
  }

  return (
    <Suspense fallback={<RouteFallback />}>
      <Routes>
        {/* Public routes - always accessible */}
        <Route path="/signin" element={<SigninFlow />} />
        <Route path="/auth" element={<Navigate to="/signin" replace />} />
        <Route path="/register" element={<RegistrationFlow />} />
        <Route path="/privacy" element={<PrivacyPolicy />} />
        <Route path="/terms" element={<TermsOfService />} />
        <Route path="/eula" element={<Eula />} />
        <Route path="/contact" element={<Contact />} />
        <Route path="/delete-account" element={<DeleteAccount />} />
        <Route path="/forgot-password" element={<AccountRecovery />} />
        <Route path="/reset-password" element={<AccountRecovery />} />
        <Route path="/verify-email" element={<AccountRecovery />} />
        <Route path="/resend-verification" element={<AccountRecovery />} />

        {/* Landing page - always show for root path */}
        <Route path="/" element={<LandingPage />} />

        {/* Protected routes - dashboard and app features */}
        <Route path="/dashboard" element={
          <ProtectedRoute>
            <Layout>
              <Home />
            </Layout>
          </ProtectedRoute>
        } />
        <Route path="/discussion" element={
          <ProtectedRoute>
            <Layout>
              <Discussion />
            </Layout>
          </ProtectedRoute>
        } />
        <Route path="/discussion/:id" element={
          <ProtectedRoute>
            <Layout>
              <DiscussionDetail />
            </Layout>
          </ProtectedRoute>
        } />
        <Route path="/discussions/:id" element={
          <ProtectedRoute>
            <DiscussionApiPathRedirect />
          </ProtectedRoute>
        } />
        <Route path="/games" element={
          <ProtectedRoute>
            <Layout>
              <Games />
            </Layout>
          </ProtectedRoute>
        } />
        <Route path="/games/:id" element={
          <ProtectedRoute>
            <Layout>
              <GameDetail />
            </Layout>
          </ProtectedRoute>
        } />
        <Route path="/tournament" element={
          <ProtectedRoute>
            <Layout>
              <Tournament />
            </Layout>
          </ProtectedRoute>
        } />
        <Route path="/tournament/:id" element={
          <ProtectedRoute>
            <Layout>
              <TournamentDetail />
            </Layout>
          </ProtectedRoute>
        } />
        <Route path="/messages" element={
          <ProtectedRoute>
            <Layout>
              <Messages />
            </Layout>
          </ProtectedRoute>
        } />
        <Route path="/profile" element={
          <ProtectedRoute>
            <Layout>
              <Profile />
            </Layout>
          </ProtectedRoute>
        } />

        {/* Admin Protected Routes */}
        <Route path="/admin/reports" element={
          <ProtectedRoute requireAdmin={true}>
            <Layout>
              <AdminReports />
            </Layout>
          </ProtectedRoute>
        } />

        {/* Catch-all route */}
        <Route path="*" element={<NotFound />} />
      </Routes>
    </Suspense>
  );
};

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <AuthProvider>
        <Toaster />
        <Sonner />
        <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
          <CanonicalTags />
          <AppRoutes />
        </BrowserRouter>
      </AuthProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
