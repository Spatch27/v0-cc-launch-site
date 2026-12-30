/** @type {import('next').NextConfig} */
const permanentRedirects = [
  ['/outputs', '/outcomes'],
  ['/insights/listen-all-of-y-all', '/insights/listen-all-of-yall'],
  ['/insights/building-resilient-marketing-systems', '/insights'],
  ['/insights/case-for-marketing-product-teams', '/insights'],
  ['/insights/embedded-consultancy-model', '/insights'],
  ['/insights/rethinking-marketing-velocity', '/insights'],
  ['/insights/marketing-operations-competitive-advantage', '/insights'],
  ['/insights/removing-operational-drag', '/insights'],
]

const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  compiler: {
    styledComponents: true,
  },
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '*.public.blob.vercel-storage.com',
        pathname: '/**',
      },
      {
        protocol: 'https',
        hostname: 'cdn.sanity.io',
        pathname: '/images/**',
      },
    ],
  },
  async headers() {
    const privateBriefHeaders = [
      { key: 'X-Robots-Tag', value: 'noindex, nofollow, noarchive' },
      { key: 'Referrer-Policy', value: 'no-referrer' },
      { key: 'Cache-Control', value: 'no-store, private' },
    ]
    return [
      { source: '/for/:path*', headers: privateBriefHeaders },
      { source: '/api/for/:path*', headers: privateBriefHeaders },
    ]
  },
  async redirects() {
    return permanentRedirects.map(([source, destination]) => ({
      source,
      destination,
      statusCode: 301,
    }))
  },
}

export default nextConfig
