import React, { Suspense, lazy } from 'react';
import { BrowserRouter as Router, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ThemeProvider, useTheme } from './contexts/ThemeContext';
import { RemoteSessionProvider } from './components/RemoteControl';
import Layout from './components/layout/Layout';
import { FullScreenLoader } from './components/layout/FullScreenLoader';
import LoginPage from './pages/LoginPage';
import DashboardPage from './pages/DashboardPage';
import TicketsPage from './pages/TicketsPage';
import CreateTicketPage from './pages/CreateTicketPage';
import TicketDetailPage from './pages/TicketDetailPage';
import ComingSoonPage from './pages/ComingSoonPage';
import UsersPage from './pages/UsersPage';

const RemoteViewerPage = lazy(() => import('./pages/RemoteViewerPage'));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30 * 1000,
      refetchOnWindowFocus: false,
      retry: 1,
    },
  },
});

const ProtectedRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <FullScreenLoader label="Verificando sesión…" />;
  return isAuthenticated ? <>{children}</> : <Navigate to="/login" replace />;
};

const PublicRoute: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();
  if (loading) return <FullScreenLoader label="Verificando sesión…" />;
  return isAuthenticated ? <Navigate to="/dashboard" replace /> : <>{children}</>;
};

const AppRoutes: React.FC = () => (
  <Routes>
    <Route
      path="/login"
      element={
        <PublicRoute>
          <LoginPage />
        </PublicRoute>
      }
    />
    {/* Remote viewer runs full-window, without the app shell */}
    <Route
      path="/remote/:sessionId"
      element={
        <ProtectedRoute>
          <Suspense fallback={<FullScreenLoader label="Abriendo sesión remota…" />}>
            <RemoteViewerPage />
          </Suspense>
        </ProtectedRoute>
      }
    />
    <Route
      path="/"
      element={
        <ProtectedRoute>
          <Layout />
        </ProtectedRoute>
      }
    >
      <Route index element={<Navigate to="/dashboard" replace />} />
      <Route path="dashboard" element={<DashboardPage />} />
      <Route path="tickets" element={<TicketsPage />} />
      <Route path="tickets/new" element={<CreateTicketPage />} />
      <Route path="tickets/:id" element={<TicketDetailPage />} />
      <Route path="admin/tickets" element={<TicketsPage />} />
      <Route path="admin/users" element={<UsersPage />} />
      <Route path="admin/reports" element={<ComingSoonPage kind="reportes" />} />
    </Route>
    <Route path="*" element={<Navigate to="/login" replace />} />
  </Routes>
);

const ThemedToaster: React.FC = () => {
  const { theme } = useTheme();
  return (
    <Toaster
      richColors
      theme={theme}
      position="bottom-right"
      closeButton
      toastOptions={{ style: { fontFamily: 'inherit' } }}
    />
  );
};

const App: React.FC = () => (
  <ThemeProvider>
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <Router>
          <RemoteSessionProvider>
            <AppRoutes />
          </RemoteSessionProvider>
        </Router>
      </AuthProvider>
      <ThemedToaster />
    </QueryClientProvider>
  </ThemeProvider>
);

export default App;
