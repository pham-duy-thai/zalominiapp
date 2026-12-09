import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { getAccessToken } from 'zmp-sdk/apis';
import { api, ApiError, post } from './api';
import type { Patient, Tokens, User } from './types';
import { previewEnabled } from './preview-mode';
interface Session {
  user: User;
  patients: Patient[];
  patient: Patient | null;
}
interface SessionContextValue {
  session: Session | null;
  authenticating: boolean;
  authError: unknown;
  authenticate(): Promise<void>;
  logout(): Promise<void>;
  selectPatient(id: string): Promise<void>;
  refreshPatients(): Promise<void>;
  updatePatient(patient: Patient): void;
}
const Context = createContext<SessionContextValue | null>(null);
export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [authenticating, setAuthenticating] = useState(true);
  const [authError, setError] = useState<unknown>(null);
  const client = useQueryClient();
  const running = useRef<Promise<void> | null>(null);
  const active = useRef(true);
  function clear() {
    api.setTokens(null);
    setSession(null);
    client.clear();
  }
  async function authenticate() {
    if (running.current) return running.current;
    setAuthenticating(true);
    setError(null);
    running.current = (async () => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        if (import.meta.env.DEV && previewEnabled()) {
          const { previewPatients } = await import('./preview-data');
          api.setTokens({ accessToken: 'local-preview-only', refreshToken: '', expiresIn: 0 });
          setSession({
            user: { id: 'preview', email: null, role: 'PATIENT' },
            patients: previewPatients,
            patient: null,
          });
          return;
        }
        let accessToken: string;
        try {
          accessToken = await Promise.race([
            getAccessToken(),
            new Promise<never>((_, reject) => {
              timer = setTimeout(() => reject(new ApiError('ZALO_SDK_UNAVAILABLE', 503)), 10000);
            }),
          ]);
        } catch {
          throw new ApiError('ZALO_SDK_UNAVAILABLE', 503);
        } finally {
          clearTimeout(timer);
        }
        if (!accessToken) throw new ApiError('ZALO_SDK_UNAVAILABLE', 503);
        const response = await api.publicRequest<Tokens & { user: User; patients: Patient[] }>(
          '/auth/zalo',
          post({ accessToken }),
        );
        if (!active.current) return;
        api.setTokens(response.data);
        api.setPatientId(null);
        client.clear();
        setSession({ user: response.data.user, patients: response.data.patients, patient: null });
      } catch (error) {
        if (active.current) {
          clear();
          setError(error);
        }
      } finally {
        if (active.current) setAuthenticating(false);
        running.current = null;
      }
    })();
    return running.current;
  }
  useEffect(() => {
    active.current = true;
    api.onExpired(clear);
    void authenticate();
    return () => {
      active.current = false;
    };
  }, []);
  async function selectPatient(id: string) {
    if (client.isMutating()) throw new ApiError('PROFILE_SWITCH_BUSY', 409);
    if (!session?.patients.some((p) => p.id === id))
      throw new ApiError('ACTIVE_PATIENT_FORBIDDEN', 403);
    await client.cancelQueries();
    client.clear();
    api.setPatientId(id);
    try {
      const patient = (await api.request<Patient>('/patients/me')).data;
      setSession((current) => (current ? { ...current, patient } : null));
    } catch (error) {
      api.setPatientId(null);
      setSession((current) => (current ? { ...current, patient: null } : null));
      throw error;
    }
  }
  async function refreshPatients() {
    const patients = (await api.request<Patient[]>('/patient-links')).data;
    setSession((current) =>
      current
        ? {
            ...current,
            patients,
            patient:
              current.patient && patients.some((p) => p.id === current.patient!.id)
                ? current.patient
                : null,
          }
        : null,
    );
  }
  async function logout() {
    try {
      await api.request('/auth/logout', post());
    } finally {
      clear();
    }
  }
  function updatePatient(patient: Patient) {
    setSession((current) =>
      current
        ? {
            ...current,
            patient,
            patients: current.patients.map((p) => (p.id === patient.id ? { ...p, ...patient } : p)),
          }
        : null,
    );
  }
  return (
    <Context.Provider
      value={{
        session,
        authenticating,
        authError,
        authenticate,
        logout,
        selectPatient,
        refreshPatients,
        updatePatient,
      }}
    >
      {children}
    </Context.Provider>
  );
}
export function useSession() {
  const value = useContext(Context);
  if (!value) throw new Error('SessionProvider is required');
  return value;
}
