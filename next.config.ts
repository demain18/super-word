import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  compiler: {
    emotion: true,
  },
  async redirects() {
    // 대표 주소는 www. 결제 알림이 오는 /api는 주소를 바꾸지 않는다.
    // railway.app 주소는 넘기지 않는다. 옛 DNS로 오는 방문을 Vercel이 그 주소로 전달하므로, 넘기면 무한 반복된다
    return [
      {
        source: '/:path((?!api/).*)',
        has: [{ type: 'host' as const, value: 'superword.net' }],
        destination: 'https://www.superword.net/:path',
        permanent: true,
      },
    ];
  },
};

export default nextConfig;
