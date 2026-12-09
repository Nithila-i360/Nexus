import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  // @napi-rs/keyring resolves its platform-specific native binding via a
  // runtime require() the bundler can't statically analyze ("Cannot find
  // module as expression is too dynamic") — excluding it from bundling lets
  // Node's own require load it directly, same as any other native module.
  serverExternalPackages: ['@napi-rs/keyring'],
};

export default nextConfig;
