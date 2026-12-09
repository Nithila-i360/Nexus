import slugify from 'slugify';
import { parseTunnelUrl } from '@/lib/tunnel-url';

const SAFE_TARGET = /^[A-Za-z0-9.-]+$/;

/** `.ppx` profile pointing Proxifier at the tunnel's SOCKS5 endpoint, so a
 *  support agent can route their own machine's traffic (e.g. a device's
 *  local admin UI) through the on-site network.
 *
 *  When `deviceIps` is non-empty, only those addresses are proxied and
 *  everything else goes direct — otherwise an agent's unrelated traffic
 *  (background app chatter, other tabs) would ride along on the tunnel's
 *  SOCKS5 connection for no reason. Falls back to proxying everything when
 *  no device IPs are known yet, so the profile still works. */
export function buildProfile(host: string, port: string, deviceIps: string[]) {
  // These land unescaped in XML (and `;` splits rule targets), so anything
  // that isn't a plain hostname/IP is rejected or dropped — never written.
  if (!SAFE_TARGET.test(host) || !/^\d{1,5}$/.test(port) || +port > 65535) {
    throw new Error('Invalid tunnel endpoint');
  }
  deviceIps = deviceIps.filter((ip) => SAFE_TARGET.test(ip));
  const devicesRule = deviceIps.length
    ? `        <Rule enabled="true">
            <Name>Site devices</Name>
            <Targets>${deviceIps.join('; ')}</Targets>
            <Action type="Proxy">100</Action>
        </Rule>
`
    : '';
  const defaultAction = deviceIps.length
    ? '<Action type="Direct"/>'
    : '<Action type="Proxy">100</Action>';

  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<ProxifierProfile version="101" platform="MacOSX" product_id="2" product_minver="200">
    <Options>
        <Resolve>
            <AutoModeDetection enabled="true"/>
            <ViaProxy enabled="false">
                <TryLocalDnsFirst enabled="false"/>
            </ViaProxy>
            <ExclusionList ExcludeSimpleHostnames="true" ExcludeLocalhost="true" ExcludeSelfHostname="true" ExcludeLocalDomain="true">localhost;%SimpleHostnames%;%ComputerName%;*.local;
</ExclusionList>
        </Resolve>
        <Encryption mode="basic"/>
        <HttpProxiesSupport enabled="false"/>
        <HandleDirectConnections enabled="false"/>
        <ConnectionLoopDetection enabled="true"/>
        <ProcessServices enabled="true"/>
        <ProcessOtherUsers enabled="true"/>
        <BlockUDP443 enabled="false"/>
    </Options>
    <ProxyList>
        <Proxy id="100" type="SOCKS5">
            <Address>${host}</Address>
            <Port>${port}</Port>
            <Options>0</Options>
        </Proxy>
    </ProxyList>
    <ChainList/>
    <RuleList>
        <Rule enabled="true">
            <Name>Localhost</Name>
            <Targets>localhost; 127.0.0.1; ::1; %ComputerName%</Targets>
            <Action type="Direct"/>
        </Rule>
${devicesRule}        <Rule enabled="true">
            <Name>Default</Name>
            ${defaultAction}
        </Rule>
    </RuleList>
</ProxifierProfile>
`;
}

/** Deterministic, stable per-gate filename: readable gate name up front,
 *  the gate's IOT_CONTROLLER device id trailing right before the
 *  extension (same convention as a content-hashed build filename). No
 *  date suffix — this name must stay identical across re-downloads and
 *  tunnel reopens, since it's the exact name Proxifier's folder-mode
 *  auto-update keeps re-requesting for as long as this profile stays
 *  loaded. */
export function proxifierProfileFilename(
  gateName: string,
  controllerDeviceId: string,
): string {
  const slug = slugify(gateName, { lower: true, strict: true });
  return `${slug}.nexus.${controllerDeviceId}.ppx`;
}

/** Triggers a browser download of a `.ppx` profile for `tunnelUrl`, named
 *  deterministically after the gate and its controller device id (see
 *  `proxifierProfileFilename`) so Proxifier's own Auto Update can keep
 *  re-requesting the exact same name later. `deviceIps` scopes the proxy
 *  to just the gate's known devices (see `buildProfile`). */
export function downloadProxifierProfile(
  tunnelUrl: string,
  gateName: string,
  controllerDeviceId: string,
  deviceIps: string[] = [],
) {
  const { host, port } = parseTunnelUrl(tunnelUrl);
  const blob = new Blob([buildProfile(host, port, deviceIps)], {
    type: 'application/xml',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = proxifierProfileFilename(gateName, controllerDeviceId);
  link.click();
  URL.revokeObjectURL(url);
}
