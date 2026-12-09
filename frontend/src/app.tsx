import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HashRouter, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom';
import { App as ZaloApp, ZMPRouter } from 'zmp-ui';
import { ApiError } from './lib/api';
import { SessionProvider, useSession } from './lib/session';
import { Layout } from './components/layout';
import { ToastProvider } from './components/ui';
import { Home } from './pages/home';
import { Login } from './pages/login';
import { Booking } from './pages/booking';
import { Appointments } from './pages/appointments';
import { Records, RecordDetail, Results } from './pages/records';
import { Invoices, InvoiceDetail } from './pages/invoices';
import { Notifications } from './pages/notifications';
import { Queue } from './pages/queue';
import { Profile, EditProfile } from './pages/profile';
import { PatientProfiles, LinkPatientProfile } from './pages/patient-profiles';
import { Hospital } from './pages/hospital';
import { Feedback } from './pages/feedback';
import { Chat } from './pages/chat';
import { Help } from './pages/help';
import type { ReactNode } from 'react';
const client = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 30000,
      refetchOnWindowFocus: false,
      retry: (count, error) =>
        error instanceof ApiError && [401, 403, 404, 422, 429].includes(error.status)
          ? false
          : count < 1,
    },
    mutations: { retry: false },
  },
});
function Router({ children }: { children: ReactNode }) {
  return window.APP_ID ? (
    <ZMPRouter>{children}</ZMPRouter>
  ) : (
    <HashRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      {children}
    </HashRouter>
  );
}
function Protected() {
  const { session } = useSession();
  const location = useLocation();
  return session?.patient ? (
    <Outlet />
  ) : session ? (
    <Navigate to="/profiles" state={{ from: location.pathname + location.search }} replace />
  ) : (
    <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />
  );
}
function AccountProtected() {
  const { session } = useSession();
  const location = useLocation();
  return session ? (
    <Outlet />
  ) : (
    <Navigate to="/login" state={{ from: location.pathname + location.search }} replace />
  );
}
function Entry() {
  const { session } = useSession();
  return session && !session.patient ? <Navigate to="/profiles" replace /> : <Home />;
}
export function App() {
  return (
    <ZaloApp theme="light">
      <QueryClientProvider client={client}>
        <SessionProvider>
          <ToastProvider>
            <Router>
              <Routes>
                <Route element={<Layout />}>
                  <Route index element={<Entry />} />
                  <Route path="login" element={<Login />} />
                  <Route path="hospital" element={<Hospital />} />
                  <Route path="help" element={<Help />} />
                  <Route path="chat" element={<Chat />} />
                  <Route element={<AccountProtected />}>
                    <Route path="profiles" element={<PatientProfiles />} />
                    <Route path="profiles/link" element={<LinkPatientProfile />} />
                  </Route>
                  <Route element={<Protected />}>
                    <Route path="feedback" element={<Feedback />} />
                    <Route path="booking" element={<Booking />} />
                    <Route path="appointments" element={<Appointments />} />
                    <Route path="queue" element={<Queue />} />
                    <Route path="records" element={<Records />} />
                    <Route path="records/:id" element={<RecordDetail />} />
                    <Route path="results" element={<Results />} />
                    <Route path="invoices" element={<Invoices />} />
                    <Route path="invoices/:id" element={<InvoiceDetail />} />
                    <Route path="notifications" element={<Notifications />} />
                    <Route path="profile" element={<Profile />} />
                    <Route path="profile/edit" element={<EditProfile />} />
                  </Route>
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Route>
              </Routes>
            </Router>
          </ToastProvider>
        </SessionProvider>
      </QueryClientProvider>
    </ZaloApp>
  );
}
