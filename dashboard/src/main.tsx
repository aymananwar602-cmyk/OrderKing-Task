import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createBrowserRouter, Navigate, RouterProvider } from 'react-router';
import { Toaster } from 'sonner';
import { AuthProvider, RequireAdmin } from './auth/AuthProvider';
import { Shell } from './components/Shell';
import './index.css';
import { ApiError } from './lib/api';
import { useTheme } from './lib/theme';
import { Dashboard } from './pages/Dashboard';
import { Login } from './pages/Login';
import { PrintQr } from './pages/PrintQr';
import { ProofTrail } from './pages/ProofTrail';
import { ResetPassword } from './pages/ResetPassword';
import { Rooms } from './pages/Rooms';

const client = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 10_000,
      // Trying again helps with a dropped connection, not with a refused request.
      retry: (count, error) => count < 2 && !(error instanceof ApiError && error.statusCode >= 400 && error.statusCode < 500),
    },
  },
});

const router = createBrowserRouter([
  { path: '/login', element: <Login /> },
  { path: '/reset-password', element: <ResetPassword /> },
  {
    element: <RequireAdmin />,
    children: [
      { path: '/rooms/print', element: <PrintQr /> },
      {
        element: <Shell />,
        children: [
          { path: '/', element: <Dashboard /> },
          { path: '/rooms', element: <Rooms /> },
          { path: '/proof', element: <ProofTrail /> },
        ],
      },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);

const ThemedToaster = () => <Toaster theme={useTheme()} richColors position="top-right" />;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={client}>
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>
      <ThemedToaster />
    </QueryClientProvider>
  </StrictMode>,
);
