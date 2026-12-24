import type { NextConfig } from 'next';
import path from 'node:path';

const config: NextConfig = {
  // Выше по дереву лежат другие проекты, корень сборки указываем явно
  turbopack: { root: path.resolve('.') },
  devIndicators: false,
  agentRules: false,
  experimental: { agentUpgrade: false },
};

export default config;
