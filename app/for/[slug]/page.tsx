import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { LivingWorkingBrief } from "@/components/briefs/living-working-brief"
import { fetchPublishedBrief } from "@/lib/briefs/tracker"

export const dynamic = "force-dynamic"

const genericTitle = "Working Brief"
const genericDescription = "A private working brief from Committed Citizens."

export async function generateMetadata(): Promise<Metadata> {
  return {
    title: genericTitle,
    description: genericDescription,
    robots: {
      index: false,
      follow: false,
      noarchive: true,
      googleBot: {
        index: false,
        follow: false,
        noarchive: true,
      },
    },
    openGraph: {
      title: `${genericTitle} | Committed Citizens`,
      description: genericDescription,
      type: "website",
      images: [
        {
          url: "/og-image.jpg",
          width: 1200,
          height: 630,
          alt: "Committed Citizens",
        },
      ],
    },
    twitter: {
      card: "summary_large_image",
      title: `${genericTitle} | Committed Citizens`,
      description: genericDescription,
      images: ["/og-image.jpg"],
    },
  }
}

export default async function LivingBriefPage({
  params,
}: {
  params: Promise<{ slug: string }>
}) {
  const { slug } = await params
  const data = await fetchPublishedBrief(slug)

  if (!data) {
    notFound()
  }

  return (
    <LivingWorkingBrief
      slug={slug}
      brief={data.brief}
      upcomingBreakfasts={data.upcomingBreakfasts}
    />
  )
}
