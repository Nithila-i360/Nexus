import 'server-only';

/**
 * Signed transport to the nexus-tunnel-control Lambda (separate repo:
 * i360/nexus-tunnel-control). The browser can't SigV4-sign a request, so
 * nexus signs with the agent's SSO role credentials and forwards.
 *
 * Every failure mode — not signed in, not configured, or whatever the Lambda
 * returned — collapses into the same `{status, body}` shape so the action
 * layer has exactly one place that maps error codes to copy.
 */

import { AwsClient } from 'aws4fetch';
import { getAgentCredentials, AgentSessionExpired } from './agent-session';
import type { TunnelIdentity } from '@/domain/tunnel-identity';

const FN_URL = process.env.AWS_TUNNEL_FUNCTION_URL;
const REGION = process.env.AWS_TUNNEL_REGION ?? 'eu-north-1';

export interface TunnelLeaseResponse {
  status: number;
  body: {
    error?: string;
    owner?: string | null;
    requestId?: string;
    status?: string;
    url?: string | null;
  };
}

async function call(
  method: 'POST' | 'GET' | 'DELETE',
  identity: TunnelIdentity,
): Promise<TunnelLeaseResponse> {
  if (!FN_URL) return { status: 500, body: { error: 'not_configured' } };

  let aws: AwsClient;
  try {
    const c = await getAgentCredentials();
    aws = new AwsClient({
      accessKeyId: c.accessKeyId,
      secretAccessKey: c.secretAccessKey,
      sessionToken: c.sessionToken,
      service: 'lambda',
      region: REGION,
    });
  } catch (error) {
    if (error instanceof AgentSessionExpired) {
      return { status: 401, body: { error: 'sign_in_required' } };
    }
    throw error;
  }

  const target =
    method === 'GET'
      ? `${FN_URL}?controller=${encodeURIComponent(identity.controller)}`
      : FN_URL;
  const res = await aws.fetch(target, {
    method,
    ...(method === 'GET'
      ? {}
      : {
          body: JSON.stringify(identity),
          headers: { 'content-type': 'application/json' },
        }),
  });
  const body = await res.json().catch(() => ({}));
  return { status: res.status, body };
}

export const openTunnelLease = (identity: TunnelIdentity) =>
  call('POST', identity);
export const getTunnelLease = (identity: TunnelIdentity) =>
  call('GET', identity);
export const closeTunnelLease = (identity: TunnelIdentity) =>
  call('DELETE', identity);
