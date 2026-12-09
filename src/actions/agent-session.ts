'use server';

import {
  beginSignIn,
  getSessionStatus,
  signOut,
  SsoNotConfiguredError,
  type AgentSessionStatus,
} from '@/server/aws/agent-session';

export interface AgentSignInStart {
  verificationUri: string;
  verificationUriComplete: string;
  userCode: string;
  interval: number;
}

export interface AgentSessionStatusResult {
  status: AgentSessionStatus;
  agentLabel?: string;
  expiresAt?: number;
  error?: string;
}

/** Start the AWS IAM Identity Center device-authorization flow. Never returns credentials. */
export async function beginAgentSignIn(): Promise<AgentSignInStart> {
  try {
    const result = await beginSignIn();
    return {
      verificationUri: result.verificationUri,
      verificationUriComplete: result.verificationUriComplete,
      userCode: result.userCode,
      interval: result.interval,
    };
  } catch (error) {
    if (error instanceof SsoNotConfiguredError) {
      console.error('Agent sign-in not configured', { errorName: error.name });
      throw new Error('sso_not_configured');
    }
    console.error('Agent sign-in failed', {
      errorName: error instanceof Error ? error.name : typeof error,
    });
    throw new Error('sign_in_failed');
  }
}

/** Current agent session state — status, label, expiry. No credentials. */
export async function getAgentSessionStatus(): Promise<AgentSessionStatusResult> {
  return getSessionStatus();
}

/** Clear the in-memory agent session. */
export async function signOutAgent(): Promise<void> {
  signOut();
}
