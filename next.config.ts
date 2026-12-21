import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Le client libSQL charge des binaires natifs pour les bases locales (file:) : ne pas les empaqueter
  serverExternalPackages: ['@libsql/client', 'libsql'],
};

export default nextConfig;
