'use client';

/**
 * AgentSessionProvider — the client-side "who is the support agent" state.
 *
 * The sign-in itself runs on the nexus server (AWS IAM Identity Center
 * device flow — see src/server/aws/agent-session.ts and
 * src/actions/agent-session.ts). This provider drives the dialog, opens
 * the AWS approval tab, and polls agent-session status via React Query
 * until the server reports the outcome. It never sees credentials — only
 * `{ status, agentLabel, expiresAt, error }`.
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  queryOptions,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  beginAgentSignIn,
  getAgentSessionStatus,
  signOutAgent,
  type AgentSessionStatusResult,
} from '@/actions/agent-session';
import { AgentSignInDialog } from './agent-sign-in-dialog';

const EXPIRING_WINDOW_MS = 15 * 60 * 1000;
const SUCCESS_DISMISS_MS = 1000;
const CLOCK_TICK_MS = 30 * 1000;
const AUTHORIZING_POLL_MS = 3000;
/** While signed in, re-read the server's expiry — the server renews the token
 *  and may also have lost the session (restart). */
const SIGNED_IN_POLL_MS = 60 * 1000;

const QUERY_KEY = ['agent-session'];

/** Status with the time-derived variants folded in, for rendering. */
export type DerivedAgentStatus =
  'signed-out' | 'authorizing' | 'signed-in' | 'expiring' | 'expired' | 'error';

interface DeviceAuth {
  verificationUri: string;
  verificationUriComplete: string;
  userCode: string;
}

interface AgentSessionContextValue {
  agentLabel?: string;
  derivedAgentStatus: DerivedAgentStatus;
  minutesLeft: number | null;
  error?: string;
  /** true while the agent can perform privileged actions (signed-in or expiring) */
  isSignedIn: boolean;
  dialogOpen: boolean;
  deviceAuth: DeviceAuth | null;
  openSignInDialog: () => void;
  closeSignInDialog: () => void;
  signOut: () => void;
  reauthenticate: () => void;
  /** dev affordance: push the current session past its expiry, client-side only */
  forceExpire: () => void;
  /** Opens the dialog and resolves once sign-in completes; rejects on cancel/failure. */
  requestSignIn: () => Promise<void>;
}

const AgentSessionContext = createContext<AgentSessionContextValue | null>(
  null,
);

export function AgentSessionProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [deviceAuth, setDeviceAuth] = useState<DeviceAuth | null>(null);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const [forcedExpiresAt, setForcedExpiresAt] = useState<number | null>(null);
  const successTimerRef = useRef<ReturnType<typeof setTimeout>>(undefined);
  const pendingSignInRef = useRef<{
    resolve: () => void;
    reject: (reason?: unknown) => void;
  } | null>(null);

  const statusQuery = useQuery(
    queryOptions<AgentSessionStatusResult>({
      queryKey: QUERY_KEY,
      queryFn: getAgentSessionStatus,
      refetchInterval: (query) => {
        const current = query.state.data?.status;
        if (current === 'authorizing') return AUTHORIZING_POLL_MS;
        return current === 'signed-in' ? SIGNED_IN_POLL_MS : false;
      },
    }),
  );
  const data = statusQuery.data;
  const status = data?.status ?? 'signed-out';

  // Local clock so "expiring" / "expired" are derived, never stored. Only
  // runs while there is a live session to count down.
  useEffect(() => {
    if (status !== 'signed-in') return;
    const id = setInterval(() => setNow(Date.now()), CLOCK_TICK_MS);
    return () => clearInterval(id);
  }, [status]);

  useEffect(() => () => clearTimeout(successTimerRef.current), []);

  const settlePendingSignIn = useCallback(
    (outcome: 'resolve' | 'reject', reason?: unknown) => {
      const pending = pendingSignInRef.current;
      pendingSignInRef.current = null;
      if (!pending) return;
      if (outcome === 'resolve') pending.resolve();
      else pending.reject(reason);
    },
    [],
  );

  // Auto-dismiss the dialog shortly after the server reports a successful
  // sign-in, and settle any pending requestSignIn() caller.
  useEffect(() => {
    if (status !== 'signed-in') return;
    settlePendingSignIn('resolve');
    clearTimeout(successTimerRef.current);
    successTimerRef.current = setTimeout(
      () => setDialogOpen(false),
      SUCCESS_DISMISS_MS,
    );
  }, [status, settlePendingSignIn]);

  useEffect(() => {
    if (status === 'error') {
      settlePendingSignIn('reject', new Error(data?.error ?? 'sign-in failed'));
    }
  }, [status, data?.error, settlePendingSignIn]);

  const beginSignInMutation = useMutation({
    mutationFn: beginAgentSignIn,
    onSuccess: (result) => {
      setDeviceAuth({
        verificationUri: result.verificationUri,
        verificationUriComplete: result.verificationUriComplete,
        userCode: result.userCode,
      });
      window.open(result.verificationUriComplete, '_blank', 'noopener');
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
    onError: (err) => settlePendingSignIn('reject', err),
  });

  const signOutMutation = useMutation({
    mutationFn: signOutAgent,
    onSuccess: () => {
      setDeviceAuth(null);
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });

  const { mutate: beginSignIn } = beginSignInMutation;
  const { mutate: signOutRequest } = signOutMutation;

  const openSignInDialog = useCallback(() => {
    setDialogOpen(true);
    setForcedExpiresAt(null);
    if (status === 'authorizing') return; // already in flight
    setDeviceAuth(null);
    beginSignIn();
  }, [status, beginSignIn]);

  const closeSignInDialog = useCallback(() => {
    clearTimeout(successTimerRef.current);
    setDialogOpen(false);
    settlePendingSignIn('reject', new Error('cancelled'));
    if (status === 'authorizing') signOutRequest();
  }, [status, signOutRequest, settlePendingSignIn]);

  const signOut = useCallback(() => {
    setForcedExpiresAt(null);
    signOutRequest();
  }, [signOutRequest]);

  const reauthenticate = useCallback(() => {
    openSignInDialog();
  }, [openSignInDialog]);

  const requestSignIn = useCallback(
    () =>
      new Promise<void>((resolve, reject) => {
        if (status === 'signed-in') {
          resolve();
          return;
        }
        pendingSignInRef.current = { resolve, reject };
        openSignInDialog();
      }),
    [status, openSignInDialog],
  );

  const forceExpire = useCallback(() => {
    if (status !== 'signed-in') return;
    setForcedExpiresAt(Date.now() - 1000);
    setNow(Date.now());
  }, [status]);

  const effectiveExpiresAt = forcedExpiresAt ?? data?.expiresAt;
  const msLeft =
    status === 'signed-in' && effectiveExpiresAt != null
      ? effectiveExpiresAt - now
      : null;
  const minutesLeft = msLeft == null ? null : Math.floor(msLeft / 60000);

  const derivedAgentStatus: DerivedAgentStatus =
    status === 'signed-in'
      ? msLeft != null && msLeft <= 0
        ? 'expired'
        : msLeft != null && msLeft < EXPIRING_WINDOW_MS
          ? 'expiring'
          : 'signed-in'
      : beginSignInMutation.isError && status === 'signed-out' && dialogOpen
        ? 'error'
        : status;

  const isSignedIn =
    derivedAgentStatus === 'signed-in' || derivedAgentStatus === 'expiring';

  const value = useMemo<AgentSessionContextValue>(
    () => ({
      agentLabel: data?.agentLabel,
      derivedAgentStatus,
      minutesLeft,
      error:
        data?.error ??
        (beginSignInMutation.isError
          ? 'Could not reach AWS. Try again.'
          : undefined),
      isSignedIn,
      dialogOpen,
      deviceAuth,
      openSignInDialog,
      closeSignInDialog,
      signOut,
      reauthenticate,
      forceExpire,
      requestSignIn,
    }),
    [
      data,
      derivedAgentStatus,
      minutesLeft,
      beginSignInMutation.isError,
      isSignedIn,
      dialogOpen,
      deviceAuth,
      openSignInDialog,
      closeSignInDialog,
      signOut,
      reauthenticate,
      forceExpire,
      requestSignIn,
    ],
  );

  return (
    <AgentSessionContext.Provider value={value}>
      {children}
      <AgentSignInDialog />
    </AgentSessionContext.Provider>
  );
}

/**
 * Read the agent session. Throws outside the provider — a chip rendered
 * without the layout wrapper is a wiring mistake.
 */
export function useAgentSession(): AgentSessionContextValue {
  const context = useContext(AgentSessionContext);
  if (!context) {
    throw new Error(
      'useAgentSession must be used within an AgentSessionProvider',
    );
  }
  return context;
}
