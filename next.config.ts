import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  compiler: {
    emotion: true,
  },
  async redirects() {
    // 대표 주소는 www. 결제 알림이 오는 /api는 주소를 바꾸지 않는다
    return ['superword.net', 'web-production-0e9050b8.up.railway.app'].map((host) => ({
      source: '/:path((?!api/).*)',
      has: [{ type: 'host' as const, value: host }],
      destination: 'https://www.superword.net/:path',
      permanent: true,
    }));
  },
};

export default nextConfig;
