import { NextResponse } from "next/server"
import {
  briefRespondBodySchema,
  isValidOpaqueSlug,
  NO_STORE_PRIVATE_HEADERS,
  postBriefResponse,
} from "@/lib/briefs/tracker"

export const dynamic = "force-dynamic"

export async function POST(
  request: Request,
  context: { params: Promise<{ slug: string }> },
) {
  const { slug } = await context.params

  if (!isValidOpaqueSlug(slug)) {
    return NextResponse.json(
      { error: "Not found" },
      { status: 404, headers: NO_STORE_PRIVATE_HEADERS },
    )
  }

  let raw: unknown
  try {
    raw = await request.json()
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400, headers: NO_STORE_PRIVATE_HEADERS },
    )
  }

  const parsed = briefRespondBodySchema.safeParse(raw)
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid response fields" },
      { status: 400, headers: NO_STORE_PRIVATE_HEADERS },
    )
  }

  if (parsed.data.website && parsed.data.website.trim().length > 0) {
    return NextResponse.json(
      { ok: true, ignored: true },
      { status: 200, headers: NO_STORE_PRIVATE_HEADERS },
    )
  }

  const clientIp =
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    request.headers.get("x-real-ip")?.trim() ||
    undefined

  const result = await postBriefResponse(slug, parsed.data, clientIp)

  return NextResponse.json(result.body, {
    status: result.status,
    headers: NO_STORE_PRIVATE_HEADERS,
  })
}
