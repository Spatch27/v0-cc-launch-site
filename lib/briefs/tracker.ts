import { z } from "zod"

export const OPAQUE_SLUG_RE = /^[a-z0-9]{10,32}$/

export const NO_STORE_PRIVATE_HEADERS = {
  "Cache-Control": "no-store, private",
  "X-Robots-Tag": "noindex, nofollow, noarchive",
  "Referrer-Policy": "no-referrer",
} as const

export function isValidOpaqueSlug(slug: string): boolean {
  return OPAQUE_SLUG_RE.test(slug)
}

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value)
    return parsed.protocol === "https:" || parsed.protocol === "http:"
  } catch {
    return false
  }
}

export const cardReactionSchema = z.enum([
  "spot_on",
  "not_quite",
  "different_priority",
])

export type CardReaction = z.infer<typeof cardReactionSchema>

export const publicBriefCardSchema = z.object({
  id: z.string().min(1),
  tag: z.string().min(1),
  title: z.string().min(1),
  responseMode: z.enum(["reaction", "open_answer"]),
  leadText: z.string().min(1),
  hunchText: z.string().optional(),
})

export type PublicBriefSnapshotCard = z.infer<typeof publicBriefCardSchema>

export const publicBriefSourceSchema = z.object({
  marker: z.string().min(1),
  label: z.string().min(1),
  url: z.string().refine(isHttpUrl, "Source URL must use http or https"),
})

export type PublicBriefSnapshotSource = z.infer<typeof publicBriefSourceSchema>

export const publicBriefStarterChipSchema = z.object({
  intent: z.enum(["Set us straight", "Add context", "Ask a question"]),
  prompt: z.string().min(1),
})

export const publicBriefSixWeekStepSchema = z.object({
  label: z.string().min(1),
  title: z.string().min(1),
  detail: z.string().min(1),
})

export const publicBriefSnapshotSchema = z.object({
  company: z.string().min(1),
  shortCompany: z.string().min(1),
  recipientName: z.string().min(1),
  role: z.string().min(1),
  senderName: z.string().min(1),
  senderEmail: z.string().email(),
  headline: z.string().min(1),
  openingPrimary: z.string().min(1),
  openingSecondary: z.string().min(1),
  cards: z.array(publicBriefCardSchema),
  sources: z.array(publicBriefSourceSchema),
  chatOpeningMessage: z.string().min(1),
  starterChips: z.array(publicBriefStarterChipSchema),
  proofHeading: z.string().min(1),
  proofBody: z.string().min(1),
  sixWeekSteps: z.array(publicBriefSixWeekStepSchema),
  showBreakfastCta: z.boolean(),
  closeNote: z.string().optional(),
})

export type PublicBriefSnapshot = z.infer<typeof publicBriefSnapshotSchema>

export const upcomingBreakfastSchema = z.object({
  locale: z.string().min(1),
  monthLabel: z.string().min(1),
})

export type UpcomingBreakfastOption = z.infer<typeof upcomingBreakfastSchema>

export const publicBriefPayloadSchema = z.object({
  brief: publicBriefSnapshotSchema,
  revision: z.number().int().nonnegative(),
  upcomingBreakfasts: z.array(upcomingBreakfastSchema),
})

export type PublicBriefPayload = z.infer<typeof publicBriefPayloadSchema>

export const briefRespondBodySchema = z
  .object({
    kind: z.enum([
      "card_reaction",
      "open_answer",
      "message",
      "breakfast_interest",
    ]),
    cardId: z.string().trim().min(1).max(120).optional(),
    cardTitle: z.string().trim().max(200).optional(),
    reaction: cardReactionSchema.optional(),
    comment: z.string().trim().max(2000).optional(),
    responderName: z.string().trim().min(1).max(160).optional(),
    responderEmail: z.string().trim().email().max(254).optional(),
    payload: z.record(z.string(), z.unknown()).optional(),
    idempotencyKey: z.string().trim().min(8).max(128),
    website: z.string().max(500).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.kind === "card_reaction") {
      if (!val.cardId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["cardId"],
          message: "cardId is required for card_reaction",
        })
      }
      if (!val.reaction) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["reaction"],
          message: "reaction is required for card_reaction",
        })
      }
    }
    if (val.kind === "open_answer") {
      if (!val.cardId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["cardId"],
          message: "cardId is required for open_answer",
        })
      }
      if (!val.comment || val.comment.length === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["comment"],
          message: "comment is required for open_answer",
        })
      }
    }
    if (val.kind === "message" && (!val.comment || val.comment.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["comment"],
        message: "comment is required for message",
      })
    }
  })

export type BriefRespondInput = z.infer<typeof briefRespondBodySchema>

function getTrackerBaseUrl(): string {
  const raw =
    process.env.TRACKER_BRIEF_API_URL?.trim() ||
    "https://tracker.committedcitizens.co.uk"
  return raw.replace(/\/+$/, "")
}

function getBriefApiSecret(): string | null {
  const secret = process.env.BRIEF_API_SECRET?.trim()
  return secret ? secret : null
}

function buildDevFixtureSnapshot(showBreakfastCta: boolean): PublicBriefSnapshot {
  return {
    company: "Northbridge Logistics",
    shortCompany: "Northbridge",
    recipientName: "Alex Taylor",
    role: "Chief Marketing Officer",
    senderName: "Tim Burley",
    senderEmail: "tim@committedcitizens.co.uk",
    headline: "Bringing two regional marketing teams onto one operating rhythm",
    openingPrimary:
      "Thank you for taking the time to look at this. We put together a short outside-in note based on public reporting and the themes that tend to surface after a regional merger. As a quick reminder, we are not here to do Northbridge’s marketing. We support the teams that do the work, across team, process, tech and data, so they can do the best work of their careers.",
    openingSecondary:
      "Everything below is a working note rather than a fixed view. Tap any card to tell us where we are close, where we have missed the mark, or what matters more right now.",
    cards: [
      {
        id: "dev-card-1",
        tag: "Public fact",
        title: "Two commercial sites running under one group brand",
        responseMode: "reaction",
        leadText:
          "Northbridge completed its acquisition of Midland Freight earlier this year¹ and moved to a single commercial leadership structure across Leeds and Bristol.",
        hunchText:
          "Bringing two campaign calendars and reporting definitions together often slows approvals long before teams have time to rethink the wider strategy.",
      },
      {
        id: "dev-card-2",
        tag: "Public fact · Our hunch",
        title: "Hiring across CRM and regional demand",
        responseMode: "reaction",
        leadText:
          "Recent public role listings point to renewed investment in CRM operations and regional partner marketing².",
        hunchText:
          "When data sits across two legacy platforms, new hires frequently spend their first quarter reconciling spreadsheets instead of shipping work.",
      },
      {
        id: "dev-card-3",
        tag: "Open question",
        title: "Where is hand-off friction showing up most clearly?",
        responseMode: "open_answer",
        leadText:
          "Between regional sales teams, brand sign-off and CRM execution, where does work currently sit waiting longest before it reaches customers?",
      },
    ],
    sources: [
      {
        marker: "¹",
        label: "Northbridge Logistics annual trading update (fictional dev fixture)",
        url: "https://example.com/northbridge-annual-update",
      },
      {
        marker: "²",
        label: "Northbridge Logistics careers page (fictional dev fixture)",
        url: "https://example.com/northbridge-careers",
      },
    ],
    chatOpeningMessage:
      "This is a private note prepared for Alex. Add context about how the team is set up today, tell us what we have got wrong, or ask how we typically work alongside internal teams.",
    starterChips: [
      {
        intent: "Set us straight",
        prompt: "We have already merged the CRM; sign-off speed is the real issue.",
      },
      {
        intent: "Add context",
        prompt: "Our main focus next quarter is aligning Leeds and Bristol reporting.",
      },
      {
        intent: "Ask a question",
        prompt: "How do you work alongside an existing internal marketing team?",
      },
    ],
    proofHeading: "Turning a three-week campaign turnaround into six days",
    proofBody:
      "Before founding Committed Citizens, we worked with a multi-site B2B services business navigating a similar post-acquisition squeeze. Rather than proposing a new platform or replacing their team, we mapped how a single brief moved from request to live campaign, removed four duplicated review steps, and handed the simpler workflow straight back to their internal leads.",
    sixWeekSteps: [
      {
        label: "Weeks 1–2",
        title: "See where time actually goes",
        detail:
          "Shadow one live campaign end to end with the people doing the work, spotting hand-offs, waiting time and duplicated approvals.",
      },
      {
        label: "Weeks 3–4",
        title: "Fix one bottleneck in the open",
        detail:
          "Redesign the brief, review path and shared reporting view for one agreed workflow so the team feels the difference quickly.",
      },
      {
        label: "Weeks 5–6",
        title: "Hand it back clearly documented",
        detail:
          "Run the improved workflow live, adjust what catches, and leave plain documentation your team can own and refine without us.",
      },
    ],
    showBreakfastCta,
  }
}

function getDevFixtureBrief(opaqueSlug: string): PublicBriefPayload | null {
  if (process.env.NODE_ENV === "production") {
    return null
  }
  if (opaqueSlug === "demo12345678") {
    return {
      brief: buildDevFixtureSnapshot(false),
      revision: 1,
      upcomingBreakfasts: [],
    }
  }
  if (opaqueSlug === "demo12345679") {
    return {
      brief: buildDevFixtureSnapshot(true),
      revision: 1,
      upcomingBreakfasts: [
        { locale: "London", monthLabel: "February 2027" },
        { locale: "Bristol", monthLabel: "March 2027" },
      ],
    }
  }
  return null
}

export async function fetchPublishedBrief(
  opaqueSlug: string,
): Promise<PublicBriefPayload | null> {
  if (!isValidOpaqueSlug(opaqueSlug)) {
    return null
  }

  const secret = getBriefApiSecret()
  if (!secret) {
    return getDevFixtureBrief(opaqueSlug)
  }

  const url = `${getTrackerBaseUrl()}/api/public-briefs/${encodeURIComponent(opaqueSlug)}`

  let response: Response
  try {
    response = await fetch(url, {
      method: "GET",
      headers: {
        Authorization: `Bearer ${secret}`,
        Accept: "application/json",
      },
      cache: "no-store",
    })
  } catch {
    return null
  }

  if (!response.ok) {
    return null
  }

  let json: unknown
  try {
    json = await response.json()
  } catch {
    return null
  }

  const parsed = publicBriefPayloadSchema.safeParse(json)
  if (!parsed.success) {
    return null
  }

  return parsed.data
}

export async function postBriefResponse(
  opaqueSlug: string,
  body: BriefRespondInput,
  clientIp?: string,
): Promise<{ status: number; body: Record<string, unknown> }> {
  if (!isValidOpaqueSlug(opaqueSlug)) {
    return { status: 404, body: { error: "Not found" } }
  }

  const secret = getBriefApiSecret()
  if (!secret) {
    if (
      process.env.NODE_ENV !== "production" &&
      getDevFixtureBrief(opaqueSlug)
    ) {
      return {
        status: 200,
        body: { ok: true, id: "dev-fixture", deduplicated: false },
      }
    }
    return { status: 503, body: { error: "Brief service is unavailable" } }
  }

  const headers: Record<string, string> = {
    Authorization: `Bearer ${secret}`,
    "Content-Type": "application/json",
    Accept: "application/json",
  }
  if (clientIp) {
    headers["x-forwarded-for"] = clientIp
  }

  const url = `${getTrackerBaseUrl()}/api/public-briefs/${encodeURIComponent(opaqueSlug)}/respond`

  let response: Response
  try {
    response = await fetch(url, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      cache: "no-store",
    })
  } catch {
    return { status: 502, body: { error: "Unable to reach brief service" } }
  }

  if (response.ok) {
    let data: unknown = null
    try {
      data = await response.json()
    } catch {
      return { status: 200, body: { ok: true } }
    }
    if (data && typeof data === "object" && !Array.isArray(data)) {
      const record = data as Record<string, unknown>
      return {
        status: 200,
        body: {
          ok: true,
          ...(typeof record.id === "string" ? { id: record.id } : {}),
          ...(typeof record.deduplicated === "boolean"
            ? { deduplicated: record.deduplicated }
            : {}),
          ...(typeof record.ignored === "boolean"
            ? { ignored: record.ignored }
            : {}),
        },
      }
    }
    return { status: 200, body: { ok: true } }
  }

  if (response.status === 400) {
    return { status: 400, body: { error: "Invalid response payload" } }
  }
  if (response.status === 404) {
    return { status: 404, body: { error: "Brief not found" } }
  }
  if (response.status === 429) {
    return {
      status: 429,
      body: { error: "Too many submissions. Please wait a few minutes." },
    }
  }

  return { status: 502, body: { error: "Unable to save response" } }
}
