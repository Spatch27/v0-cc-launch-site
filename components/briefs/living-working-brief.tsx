"use client"

import { Fragment, useId, useState, type FormEvent, type ReactNode } from "react"
import { Check, ChevronDown, Send } from "lucide-react"
import type {
  CardReaction,
  PublicBriefSnapshot,
  PublicBriefSnapshotSource,
  UpcomingBreakfastOption,
} from "@/lib/briefs/tracker"

interface CardFeedback {
  reaction?: CardReaction
  note: string
}

interface ThreadMessage {
  role: "cc" | "user"
  text: string
}

const CARD_REACTION_LABELS: Record<CardReaction, string> = {
  spot_on: "Spot on",
  not_quite: "Not quite",
  different_priority: "Different priority",
}

// Six strict typographic styles across the brief page
const TYPE_PAGE_TITLE =
  "font-display text-4xl font-bold leading-[1.0] tracking-[-0.025em] text-brand-dark sm:text-5xl lg:text-[3.25rem]"
const TYPE_SECTION_HEADING =
  "font-display text-3xl font-bold leading-snug tracking-[-0.02em] text-brand-dark sm:text-4xl"
const TYPE_CARD_TITLE =
  "font-display text-xl font-bold leading-snug tracking-[-0.015em] text-brand-dark sm:text-2xl"
const TYPE_EYEBROW =
  "text-xs font-semibold uppercase tracking-[0.14em] text-[#5a5654]"
const TYPE_BODY = "text-[17px] leading-relaxed text-brand-dark"
const TYPE_SMALL = "text-sm leading-relaxed text-[#5a5654]"

function createIdempotencyKey(): string {
  if (
    typeof crypto !== "undefined" &&
    typeof crypto.randomUUID === "function"
  ) {
    return crypto.randomUUID()
  }
  return `brief-${Date.now()}-${Math.random().toString(36).slice(2, 12)}`
}

function renderTextWithFootnotes(
  text: string,
  sources: PublicBriefSnapshotSource[],
): ReactNode {
  if (sources.length === 0) {
    return text
  }

  const markerToIndex = new Map<string, number>()
  sources.forEach((source, index) => {
    if (source.marker) {
      markerToIndex.set(source.marker, index)
    }
  })

  if (markerToIndex.size === 0) {
    return text
  }

  const escapedMarkers = Array.from(markerToIndex.keys())
    .sort((a, b) => b.length - a.length)
    .map((m) => m.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"))

  const regex = new RegExp(`(${escapedMarkers.join("|")})`, "g")
  const parts = text.split(regex)

  return parts.map((part, partIndex) => {
    const sourceIndex = markerToIndex.get(part)
    if (sourceIndex === undefined) {
      return <Fragment key={partIndex}>{part}</Fragment>
    }
    const source = sources[sourceIndex]
    return (
      <a
        key={partIndex}
        href={`#source-${sourceIndex + 1}`}
        aria-label={`Jump to source ${sourceIndex + 1}: ${source.label}`}
        className="ml-0.5 align-super text-xs font-semibold text-brand-dark underline decoration-brand-pink decoration-2 underline-offset-2 transition-colors hover:decoration-brand-dark"
      >
        {part}
      </a>
    )
  })
}

export function LivingWorkingBrief({
  slug,
  brief,
  upcomingBreakfasts,
}: {
  slug: string
  brief: PublicBriefSnapshot
  upcomingBreakfasts: UpcomingBreakfastOption[]
}) {
  const baseId = useId()
  const senderFirstName = brief.senderName.split(" ")[0] || brief.senderName

  const [honeypot, setHoneypot] = useState("")
  const [statusAnnouncement, setStatusAnnouncement] = useState("")

  const [feedbackByCard, setFeedbackByCard] = useState<
    Record<string, CardFeedback>
  >({})
  const [editingCardId, setEditingCardId] = useState<string | null>(null)
  const [draftReaction, setDraftReaction] = useState<CardReaction>("spot_on")
  const [draftNote, setDraftNote] = useState("")
  const [openAnswerDrafts, setOpenAnswerDrafts] = useState<
    Record<string, string>
  >({})
  const [editingOpenCardId, setEditingOpenCardId] = useState<string | null>(
    null,
  )
  const [cardSavingId, setCardSavingId] = useState<string | null>(null)
  const [cardErrorById, setCardErrorById] = useState<Record<string, string>>(
    {},
  )

  const [messages, setMessages] = useState<ThreadMessage[]>([
    { role: "cc", text: brief.chatOpeningMessage },
  ])
  const [chatInput, setChatInput] = useState("")
  const [chatSending, setChatSending] = useState(false)
  const [chatError, setChatError] = useState<string | null>(null)
  const [focusLabel, setFocusLabel] = useState<string | null>(null)

  const [selectedBreakfast, setSelectedBreakfast] = useState<string>(
    upcomingBreakfasts[0]
      ? `${upcomingBreakfasts[0].locale} · ${upcomingBreakfasts[0].monthLabel}`
      : "",
  )
  const [breakfastEmail, setBreakfastEmail] = useState("")
  const [breakfastSending, setBreakfastSending] = useState(false)
  const [breakfastSent, setBreakfastSent] = useState(false)
  const [breakfastError, setBreakfastError] = useState<string | null>(null)

  const updatedCount = Object.keys(feedbackByCard).length
  const hasUpdates = updatedCount > 0 || Boolean(focusLabel)

  async function postRespond(
    payload: Record<string, unknown>,
  ): Promise<{ ok: true } | { ok: false; error: string }> {
    try {
      const response = await fetch(`/api/for/${encodeURIComponent(slug)}/respond`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...payload,
          idempotencyKey: createIdempotencyKey(),
          website: honeypot,
        }),
      })

      if (response.ok) {
        return { ok: true }
      }

      if (response.status === 429) {
        return {
          ok: false,
          error: "Too many notes sent just now. Please wait a few minutes and try again.",
        }
      }
      if (response.status === 404) {
        return {
          ok: false,
          error: `This brief is no longer accepting updates. You can email ${brief.senderEmail} directly.`,
        }
      }
      return {
        ok: false,
        error: `Could not save that just now. Please try again, or email ${brief.senderEmail} directly.`,
      }
    } catch {
      return {
        ok: false,
        error: `Could not reach the server just now. Please try again, or email ${brief.senderEmail} directly.`,
      }
    }
  }

  function openCardEditor(cardId: string, preset: CardReaction) {
    const existing = feedbackByCard[cardId]
    setEditingCardId(cardId)
    setDraftReaction(preset)
    setDraftNote(existing?.note ?? "")
    setCardErrorById((prev) => {
      const next = { ...prev }
      delete next[cardId]
      return next
    })
  }

  async function saveCardReaction(cardId: string, cardTitle: string) {
    setCardSavingId(cardId)
    setCardErrorById((prev) => {
      const next = { ...prev }
      delete next[cardId]
      return next
    })

    const trimmedNote = draftNote.trim()
    const result = await postRespond({
      kind: "card_reaction",
      cardId,
      cardTitle,
      reaction: draftReaction,
      ...(trimmedNote ? { comment: trimmedNote } : {}),
    })

    setCardSavingId(null)

    if (!result.ok) {
      setCardErrorById((prev) => ({ ...prev, [cardId]: result.error }))
      setStatusAnnouncement(result.error)
      return
    }

    setFeedbackByCard((prev) => ({
      ...prev,
      [cardId]: { reaction: draftReaction, note: trimmedNote },
    }))
    setEditingCardId(null)
    setDraftNote("")
    setStatusAnnouncement(
      `Saved ${CARD_REACTION_LABELS[draftReaction]} for ${cardTitle}.`,
    )
  }

  async function saveOpenAnswer(cardId: string, cardTitle: string) {
    const trimmed = (openAnswerDrafts[cardId] ?? "").trim()
    if (!trimmed) return

    setCardSavingId(cardId)
    setCardErrorById((prev) => {
      const next = { ...prev }
      delete next[cardId]
      return next
    })

    const result = await postRespond({
      kind: "open_answer",
      cardId,
      cardTitle,
      comment: trimmed,
    })

    setCardSavingId(null)

    if (!result.ok) {
      setCardErrorById((prev) => ({ ...prev, [cardId]: result.error }))
      setStatusAnnouncement(result.error)
      return
    }

    setFeedbackByCard((prev) => ({
      ...prev,
      [cardId]: { note: trimmed },
    }))
    setEditingOpenCardId(null)
    setStatusAnnouncement(`Saved your answer for ${cardTitle}.`)
  }

  function openOpenAnswerEditor(cardId: string) {
    setOpenAnswerDrafts((prev) => ({
      ...prev,
      [cardId]: feedbackByCard[cardId]?.note ?? "",
    }))
    setEditingOpenCardId(cardId)
    setCardErrorById((prev) => {
      const next = { ...prev }
      delete next[cardId]
      return next
    })
  }

  async function sendMessage(
    text: string,
    meta?: { via: "starter_chip"; intent: string },
  ): Promise<boolean> {
    const trimmed = text.trim()
    if (!trimmed || chatSending) return false

    setChatSending(true)
    setChatError(null)

    const result = await postRespond({
      kind: "message",
      comment: trimmed,
      ...(meta ? { payload: meta } : {}),
    })

    setChatSending(false)

    if (!result.ok) {
      setChatError(result.error)
      setStatusAnnouncement(result.error)
      return false
    }

    const lower = trimmed.toLowerCase()
    const isPricingQuestion =
      lower.includes("price") ||
      lower.includes("pricing") ||
      lower.includes("cost") ||
      lower.includes("fee") ||
      lower.includes("budget") ||
      lower.includes("charge")

    const reply = isPricingQuestion
      ? `${senderFirstName} will happily talk through scope and fees directly. Your note has been sent to ${senderFirstName}, or you can email ${brief.senderEmail} below.`
      : `Shared directly with ${senderFirstName}. You can add more context anytime, sharpen any of the notes above, or email ${senderFirstName} below.`

    setMessages((prev) => [
      ...prev,
      { role: "user", text: trimmed },
      { role: "cc", text: reply },
    ])

    if (meta?.intent) {
      setFocusLabel(meta.intent)
    }

    setStatusAnnouncement(`Message shared with ${senderFirstName}.`)
    return true
  }

  async function handleChatSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const current = chatInput
    const sent = await sendMessage(current)
    if (sent) {
      setChatInput("")
    }
  }

  async function handleBreakfastSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (breakfastSending) return

    setBreakfastSending(true)
    setBreakfastError(null)

    const trimmedEmail = breakfastEmail.trim()
    const comment = selectedBreakfast
      ? `Interested in CMO Breakfast: ${selectedBreakfast}`
      : "Interested in upcoming CMO Breakfasts"

    const result = await postRespond({
      kind: "breakfast_interest",
      comment,
      ...(trimmedEmail ? { responderEmail: trimmedEmail } : {}),
      payload: {
        selectedBreakfast: selectedBreakfast || null,
        marketingConsent: false,
      },
    })

    setBreakfastSending(false)

    if (!result.ok) {
      setBreakfastError(result.error)
      setStatusAnnouncement(result.error)
      return
    }

    setBreakfastSent(true)
    setStatusAnnouncement(
      `Breakfast interest shared with ${senderFirstName}.`,
    )
  }

  return (
    <div className="min-h-screen w-full bg-brand-light pt-[4.5rem] pb-[calc(4rem+var(--cc-mobile-nav-offset))] text-brand-dark md:pb-16 lg:pt-[5.5rem]">
      {/* Unlayered overrides so critical inline border resets in app/layout.tsx never wash out accents */}
      <style>{`
        .cc-brief-pink-left { border-left: 4px solid #fc66a7; }
        .cc-brief-border-dark { border-color: #181716; }
        .cc-brief-border-muted { border-color: rgba(24, 23, 22, 0.25); }
        .cc-brief-border-muted:hover { border-color: #181716; }
        .cc-brief-divider { border-color: rgba(24, 23, 22, 0.15); }
        .cc-brief-divider-subtle { border-color: rgba(24, 23, 22, 0.1); }
        .cc-brief-input { border: 0; border-bottom: 2px solid rgba(24, 23, 22, 0.25); }
        .cc-brief-input:focus { border-bottom-color: #fc66a7; outline: none; }
        .cc-brief-details summary::-webkit-details-marker { display: none; }
      `}</style>

      {/* Top pink brand accent rule directly beneath fixed header */}
      <div className="h-1 w-full bg-brand-pink" aria-hidden="true" />

      {/* Screen-reader live status announcements */}
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {statusAnnouncement}
      </div>

      {/* Hidden honeypot field shared by client-side brief responses */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -left-[9999px] h-0 w-0 overflow-hidden"
      >
        <label htmlFor={`${baseId}-website`}>Leave this field empty</label>
        <input
          id={`${baseId}-website`}
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={honeypot}
          onChange={(e) => setHoneypot(e.target.value)}
        />
      </div>

      {/* Unified Two-Column Grid with Sticky 'Prepared for' Plaque */}
      <div className="mx-auto grid max-w-[1180px] grid-cols-1 gap-x-12 gap-y-12 px-6 py-10 lg:grid-cols-[minmax(0,740px)_minmax(18rem,1fr)] lg:px-8 lg:py-16">
        {/* 1. Hero (Row 1, Col 1) */}
        <header className="space-y-5 lg:col-start-1 lg:row-start-1">
          <p className={TYPE_EYEBROW}>Living Working Brief · Private</p>

          <h1 className={TYPE_PAGE_TITLE}>{brief.headline}</h1>

          <div className="space-y-4">
            <p className={TYPE_BODY}>{brief.openingPrimary}</p>
            <p className={TYPE_BODY}>{brief.openingSecondary}</p>
          </div>
        </header>

        {/* Sticky 'Prepared for' Card (Right Track Spanning Full Page) */}
        <div className="lg:col-start-2 lg:row-start-1 lg:row-span-5">
          <aside
            aria-label="Brief details"
            className="border border-[#cbc4c4] bg-brand-white p-6 lg:sticky lg:top-28"
          >
            <p className={TYPE_EYEBROW}>Prepared for</p>
            <p className={`mt-2 break-words ${TYPE_CARD_TITLE}`}>
              {brief.company}
            </p>
            <div className="mt-2 space-y-0.5">
              <p className={TYPE_BODY}>{brief.recipientName}</p>
              <p className={TYPE_SMALL}>{brief.role}</p>
            </div>

            <div className="mt-5 space-y-4 border-t border-[#cbc4c4] pt-4">
              <div className="space-y-1">
                <p className={TYPE_EYEBROW}>From</p>
                <p className={TYPE_SMALL}>
                  <span className="text-brand-dark">
                    {brief.senderName} · Committed Citizens
                  </span>
                </p>
              </div>

              <div
                aria-live="polite"
                className={`flex flex-wrap items-center justify-between gap-2 border px-3 py-2 ${
                  hasUpdates
                    ? "cc-brief-border-dark bg-brand-yellow-light text-brand-dark"
                    : "border-[#cbc4c4] bg-[#faf9f8] text-brand-dark"
                }`}
              >
                <span className="inline-flex items-center gap-2 text-sm font-medium text-brand-dark">
                  {hasUpdates ? (
                    <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <span
                      className="inline-block h-2 w-2 shrink-0 rounded-full bg-brand-pink"
                      aria-hidden="true"
                    />
                  )}
                  {hasUpdates
                    ? `${updatedCount} of ${brief.cards.length} notes updated`
                    : `${brief.cards.length} notes · 0 updated`}
                </span>
              </div>

              {focusLabel && (
                <p className={TYPE_SMALL}>
                  <strong className="font-semibold text-brand-dark">
                    Focus:
                  </strong>{" "}
                  {focusLabel}
                </p>
              )}
            </div>
          </aside>
        </div>

        {/* 2. What We Think We Know (Row 2, Col 1) */}
        <section
          aria-labelledby={`${baseId}-picture-heading`}
          className="cc-brief-divider space-y-8 border-t pt-12 lg:col-start-1 lg:row-start-2"
        >
          <div className="space-y-2">
            <p className={TYPE_EYEBROW}>Outside-in picture</p>
            <h2
              id={`${baseId}-picture-heading`}
              className={TYPE_SECTION_HEADING}
            >
              What we think we know
            </h2>
            <p className={TYPE_BODY}>
              We’ve kept public facts separate from our hunches and open
              questions. Correct anything that’s out of date or off-target.
            </p>
          </div>

          <div className="space-y-6">
            {brief.cards.map((card, idx) => {
              const fb = feedbackByCard[card.id]
              const isOpenQuestion = card.responseMode === "open_answer"
              const isEditing = editingCardId === card.id
              const isEditingOpen = editingOpenCardId === card.id
              const isSaving = cardSavingId === card.id
              const cardError = cardErrorById[card.id]
              const openDraft = openAnswerDrafts[card.id] ?? ""
              const badgeLabel = isOpenQuestion
                ? "Answered by you"
                : `Updated by you${
                    fb?.reaction ? ` · ${CARD_REACTION_LABELS[fb.reaction]}` : ""
                  }`

              return (
                <article
                  key={card.id}
                  className="cc-brief-pink-left space-y-5 border border-[#cbc4c4] bg-brand-white p-6 sm:p-8"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className={TYPE_EYEBROW}>
                      {String(idx + 1).padStart(2, "0")} · {card.tag}
                    </p>

                    {fb && (
                      <span className="cc-brief-border-dark inline-flex items-center gap-1.5 rounded-[4px] border bg-brand-yellow-light px-2.5 py-1 text-sm font-semibold text-brand-dark">
                        <Check className="h-4 w-4" aria-hidden="true" />
                        {badgeLabel}
                      </span>
                    )}
                  </div>

                  <h3 className={TYPE_CARD_TITLE}>{card.title}</h3>

                  <div className="space-y-4">
                    <p className={TYPE_BODY}>
                      {renderTextWithFootnotes(card.leadText, brief.sources)}
                    </p>
                    {card.hunchText && (
                      <p className={TYPE_BODY}>
                        <strong className="font-semibold">Our hunch: </strong>
                        {renderTextWithFootnotes(card.hunchText, brief.sources)}
                      </p>
                    )}
                  </div>

                  {fb &&
                    fb.note &&
                    (isOpenQuestion ? !isEditingOpen : !isEditing) && (
                      <div className="border border-[#cbc4c4] bg-[#faf9f8] px-4 py-3">
                        <p className={TYPE_EYEBROW}>
                          {isOpenQuestion ? "Your answer" : "Your note"}
                        </p>
                        <p className={`mt-1 break-words ${TYPE_BODY}`}>
                          “{fb.note}”
                        </p>
                      </div>
                    )}

                  {isOpenQuestion ? (
                    <div className="cc-brief-divider-subtle border-t pt-5">
                      {fb && !isEditingOpen ? (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className={TYPE_SMALL}>
                            Shared directly with {senderFirstName}.
                          </span>
                          <button
                            type="button"
                            onClick={() => openOpenAnswerEditor(card.id)}
                            className="cursor-pointer text-sm font-semibold text-brand-dark underline decoration-brand-pink decoration-2 underline-offset-4 hover:decoration-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-pink"
                          >
                            Edit answer
                          </button>
                        </div>
                      ) : (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault()
                            void saveOpenAnswer(card.id, card.title)
                          }}
                          className="space-y-3"
                        >
                          <div className="flex flex-wrap items-end gap-4 sm:flex-nowrap">
                            <label
                              htmlFor={`${baseId}-answer-${card.id}`}
                              className="sr-only"
                            >
                              Answer for {card.title}
                            </label>
                            <input
                              id={`${baseId}-answer-${card.id}`}
                              type="text"
                              value={openDraft}
                              onChange={(e) =>
                                setOpenAnswerDrafts((prev) => ({
                                  ...prev,
                                  [card.id]: e.target.value,
                                }))
                              }
                              disabled={isSaving}
                              placeholder="Share a quick thought…"
                              className="cc-brief-input min-w-0 flex-1 bg-transparent px-0 py-2.5 text-sm text-brand-dark placeholder:text-[#5a5654]/80 disabled:opacity-60"
                            />
                            <div className="flex shrink-0 items-center gap-3">
                              {fb && isEditingOpen && (
                                <button
                                  type="button"
                                  disabled={isSaving}
                                  onClick={() => setEditingOpenCardId(null)}
                                  className="cursor-pointer text-sm font-medium text-[#5a5654] hover:text-brand-dark hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-pink"
                                >
                                  Cancel
                                </button>
                              )}
                              <button
                                type="submit"
                                disabled={!openDraft.trim() || isSaving}
                                className="cc-brief-border-dark cursor-pointer rounded-[4px] border-2 bg-brand-light px-5 py-2 text-sm font-semibold text-brand-dark transition-colors hover:bg-brand-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-pink disabled:cursor-not-allowed disabled:opacity-45"
                              >
                                {isSaving ? "Saving…" : "Save"}
                              </button>
                            </div>
                          </div>
                          <p className={TYPE_SMALL}>
                            Goes straight to {senderFirstName}. Nothing is
                            published or shared.
                          </p>
                        </form>
                      )}
                    </div>
                  ) : (
                    <>
                      <div className="cc-brief-divider-subtle flex flex-wrap items-center gap-2 border-t pt-5">
                        {(
                          ["spot_on", "not_quite", "different_priority"] as const
                        ).map((r) => {
                          const active =
                            (isEditing && draftReaction === r) ||
                            (!isEditing && fb?.reaction === r)
                          return (
                            <button
                              key={r}
                              type="button"
                              aria-pressed={active}
                              disabled={isSaving}
                              onClick={() => openCardEditor(card.id, r)}
                              className={`cursor-pointer rounded-[4px] border px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-pink disabled:opacity-60 ${
                                active
                                  ? "cc-brief-border-dark bg-brand-dark text-brand-white"
                                  : "cc-brief-border-muted bg-[#faf9f8] text-brand-dark hover:bg-brand-light"
                              }`}
                            >
                              {CARD_REACTION_LABELS[r]}
                            </button>
                          )
                        })}
                        {fb && !isEditing && fb.reaction && (
                          <button
                            type="button"
                            onClick={() =>
                              openCardEditor(card.id, fb.reaction as CardReaction)
                            }
                            className="ml-auto cursor-pointer text-sm font-semibold text-brand-dark underline decoration-brand-pink decoration-2 underline-offset-4 hover:decoration-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-pink"
                          >
                            Edit note
                          </button>
                        )}
                      </div>

                      {isEditing && (
                        <form
                          onSubmit={(e) => {
                            e.preventDefault()
                            void saveCardReaction(card.id, card.title)
                          }}
                          className="cc-brief-divider-subtle space-y-4 border-t bg-[#faf9f8] p-4 sm:p-5"
                        >
                          <label
                            htmlFor={`${baseId}-note-${card.id}`}
                            className={`block ${TYPE_SMALL}`}
                          >
                            Optional: add a line to sharpen this note
                          </label>
                          <input
                            id={`${baseId}-note-${card.id}`}
                            type="text"
                            value={draftNote}
                            onChange={(e) => setDraftNote(e.target.value)}
                            disabled={isSaving}
                            placeholder="Add a quick line of context…"
                            className="cc-brief-input w-full bg-transparent px-0 py-2 text-sm text-brand-dark placeholder:text-[#5a5654]/80 disabled:opacity-60"
                          />
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <span className={TYPE_SMALL}>
                              Goes straight to {senderFirstName}.
                            </span>
                            <div className="flex items-center gap-3">
                              <button
                                type="button"
                                disabled={isSaving}
                                onClick={() => setEditingCardId(null)}
                                className="cursor-pointer text-sm font-medium text-[#5a5654] hover:text-brand-dark hover:underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-pink"
                              >
                                Cancel
                              </button>
                              <button
                                type="submit"
                                disabled={isSaving}
                                className="cc-brief-border-dark cursor-pointer rounded-[4px] border-2 bg-brand-light px-4 py-1.5 text-sm font-semibold text-brand-dark transition-colors hover:bg-brand-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-pink disabled:cursor-not-allowed disabled:opacity-60"
                              >
                                {isSaving ? "Saving…" : "Update note"}
                              </button>
                            </div>
                          </div>
                        </form>
                      )}
                    </>
                  )}

                  {cardError && (
                    <p
                      role="alert"
                      className="rounded-[4px] border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
                    >
                      {cardError}
                    </p>
                  )}
                </article>
              )
            })}
          </div>
        </section>

        {/* 3. Set Us Straight, or Ask Us Anything (Row 3, Col 1) */}
        <section
          aria-labelledby={`${baseId}-conversation-heading`}
          className="cc-brief-divider space-y-6 border-t pt-12 lg:col-start-1 lg:row-start-3"
        >
          <div className="space-y-2">
            <p className={TYPE_EYEBROW}>
              Add context · Set us straight · Ask a question
            </p>
            <h2
              id={`${baseId}-conversation-heading`}
              className={TYPE_SECTION_HEADING}
            >
              Set us straight, or ask us anything
            </h2>
            <p className={TYPE_BODY}>
              Share how your team is actually set up, tell us where we’ve got
              the wrong end of the stick, or ask how we work with other teams.
            </p>
          </div>

          <div className="space-y-5 border border-[#cbc4c4] bg-brand-white p-6 sm:p-8">
            <div className="space-y-3">
              {messages.map((message, index) => (
                <div
                  key={index}
                  className={`w-full border p-4 sm:p-5 ${
                    message.role === "user"
                      ? "border-[#cbc4c4] bg-[#f6f4f4]"
                      : "cc-brief-pink-left border-[#cbc4c4] bg-brand-white"
                  }`}
                >
                  <p className={`mb-1 ${TYPE_EYEBROW}`}>
                    {message.role === "user" ? "You" : "Committed Citizens"}
                  </p>
                  <p className={`break-words ${TYPE_BODY}`}>{message.text}</p>
                </div>
              ))}
            </div>

            <form
              onSubmit={(e) => {
                void handleChatSubmit(e)
              }}
              className="cc-brief-divider-subtle flex flex-wrap items-end gap-4 border-t pt-5 sm:flex-nowrap"
            >
              <label htmlFor={`${baseId}-chat-input`} className="sr-only">
                Add context, set us straight, or ask a question
              </label>
              <input
                id={`${baseId}-chat-input`}
                type="text"
                value={chatInput}
                onChange={(e) => setChatInput(e.target.value)}
                disabled={chatSending}
                placeholder="Add context, set us straight, or ask a question…"
                className="cc-brief-input min-w-0 flex-1 bg-transparent px-0 py-2.5 text-sm text-brand-dark placeholder:text-[#5a5654]/80 disabled:opacity-60"
              />
              <button
                type="submit"
                disabled={!chatInput.trim() || chatSending}
                className="cc-brief-border-dark group inline-flex shrink-0 cursor-pointer items-center gap-2.5 rounded-[4px] border-2 bg-brand-light px-6 py-2.5 text-sm font-semibold text-brand-dark transition-colors hover:bg-brand-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-pink disabled:cursor-not-allowed disabled:opacity-45"
              >
                <span>{chatSending ? "Sending…" : "Send"}</span>
                <Send
                  className="h-4 w-4 transition-transform group-hover:translate-x-0.5 motion-reduce:transition-none"
                  aria-hidden="true"
                />
              </button>
            </form>

            {chatError && (
              <p
                role="alert"
                className="rounded-[4px] border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
              >
                {chatError}
              </p>
            )}

            {brief.starterChips.length > 0 && (
              <div className="flex flex-col gap-2 pt-1">
                {brief.starterChips.map((chip) => (
                  <button
                    key={`${chip.intent}-${chip.prompt}`}
                    type="button"
                    disabled={chatSending}
                    onClick={() => {
                      void sendMessage(chip.prompt, {
                        via: "starter_chip",
                        intent: chip.intent,
                      })
                    }}
                    className="cc-brief-border-muted w-full cursor-pointer rounded-[4px] border bg-[#faf9f8] px-4 py-2.5 text-left text-sm leading-relaxed text-brand-dark transition-colors hover:bg-brand-light focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-pink disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    <span className="mr-1.5 font-semibold">{chip.intent}:</span>
                    “{chip.prompt}”
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* 4. Why We Think We Could Help (Row 4, Col 1) */}
        <section
          aria-labelledby={`${baseId}-proof-heading`}
          className="cc-brief-divider space-y-8 border-t pt-12 lg:col-start-1 lg:row-start-4"
        >
          <div className="space-y-3">
            <p className={TYPE_EYEBROW}>Why we think we could help</p>
            <h2
              id={`${baseId}-proof-heading`}
              className={TYPE_SECTION_HEADING}
            >
              {brief.proofHeading}
            </h2>
            <p className={TYPE_BODY}>{brief.proofBody}</p>
          </div>

          {/* Native details element: always collapsed by default */}
          <details className="cc-brief-details group border border-[#cbc4c4] bg-brand-white">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-3 bg-[#faf9f8] px-6 py-4 text-left text-sm font-semibold text-brand-dark transition-colors hover:bg-[#f2efef] focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-pink">
              <span>Curious how we’d tackle this in six weeks?</span>
              <ChevronDown
                className="h-5 w-5 shrink-0 transition-transform group-open:rotate-180 motion-reduce:transition-none"
                aria-hidden="true"
              />
            </summary>

            <div className="border-t border-[#cbc4c4] bg-brand-white">
              {brief.sixWeekSteps.map((step, index) => (
                <div
                  key={step.label}
                  className={`space-y-1.5 px-6 py-5 ${
                    index > 0 ? "cc-brief-divider-subtle border-t" : ""
                  }`}
                >
                  <p className={TYPE_EYEBROW}>{step.label}</p>
                  <p className="text-[17px] font-semibold leading-snug text-brand-dark">
                    {step.title}
                  </p>
                  <p className={TYPE_BODY}>{step.detail}</p>
                </div>
              ))}
            </div>
          </details>
        </section>

        {/* 5. Quiet Close, Optional Breakfast & Sources Footer (Row 5, Col 1) */}
        <div className="cc-brief-divider space-y-10 border-t pt-12 lg:col-start-1 lg:row-start-5">
          {brief.showBreakfastCta && (
            <section
              aria-labelledby={`${baseId}-breakfast-heading`}
              className="space-y-5 border border-[#cbc4c4] bg-brand-white p-6 sm:p-8"
            >
              <div className="space-y-2">
                <p className={TYPE_EYEBROW}>CMO Breakfasts</p>
                <h2
                  id={`${baseId}-breakfast-heading`}
                  className={TYPE_CARD_TITLE}
                >
                  Join a small, off-the-record table
                </h2>
                <p className={TYPE_BODY}>
                  We occasionally host small breakfasts for CMOs and marketing
                  directors to trade notes on what is actually working. No
                  slides and no pitch.
                </p>
              </div>

              {breakfastSent ? (
                <div
                  aria-live="polite"
                  className="cc-brief-border-dark flex items-start gap-2.5 border bg-brand-yellow-light px-4 py-3 text-sm font-medium text-brand-dark"
                >
                  <Check className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    Thanks. We have passed your note to {senderFirstName} and
                    will only use this to follow up about the breakfast.
                  </span>
                </div>
              ) : (
                <form
                  onSubmit={(e) => {
                    void handleBreakfastSubmit(e)
                  }}
                  className="space-y-4"
                >
                  {upcomingBreakfasts.length > 0 && (
                    <fieldset className="space-y-2">
                      <legend className={`mb-2 ${TYPE_SMALL}`}>
                        Which upcoming session suits you?
                      </legend>
                      <div className="flex flex-wrap gap-2">
                        {upcomingBreakfasts.map((option) => {
                          const label = `${option.locale} · ${option.monthLabel}`
                          const active = selectedBreakfast === label
                          return (
                            <button
                              key={label}
                              type="button"
                              aria-pressed={active}
                              onClick={() => setSelectedBreakfast(label)}
                              className={`cursor-pointer rounded-[4px] border px-3.5 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-pink ${
                                active
                                  ? "cc-brief-border-dark bg-brand-dark text-brand-white"
                                  : "cc-brief-border-muted bg-[#faf9f8] text-brand-dark hover:bg-brand-light"
                              }`}
                            >
                              {label}
                            </button>
                          )
                        })}
                      </div>
                    </fieldset>
                  )}

                  <div className="flex flex-wrap items-end gap-4 sm:flex-nowrap">
                    <div className="min-w-0 flex-1">
                      <label
                        htmlFor={`${baseId}-breakfast-email`}
                        className={`block ${TYPE_SMALL}`}
                      >
                        Your work email (optional)
                      </label>
                      <input
                        id={`${baseId}-breakfast-email`}
                        type="email"
                        value={breakfastEmail}
                        onChange={(e) => setBreakfastEmail(e.target.value)}
                        disabled={breakfastSending}
                        placeholder="you@company.co.uk"
                        className="cc-brief-input mt-1 w-full bg-transparent px-0 py-2 text-sm text-brand-dark placeholder:text-[#5a5654]/80 disabled:opacity-60"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={breakfastSending}
                      className="cc-brief-border-dark shrink-0 cursor-pointer rounded-[4px] border-2 bg-brand-light px-5 py-2.5 text-sm font-semibold text-brand-dark transition-colors hover:bg-brand-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-pink disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {breakfastSending
                        ? "Sending…"
                        : `Let ${senderFirstName} know I’d like an invite`}
                    </button>
                  </div>

                  {breakfastError && (
                    <p
                      role="alert"
                      className="rounded-[4px] border border-red-300 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
                    >
                      {breakfastError}
                    </p>
                  )}

                  <p className={TYPE_SMALL}>
                    Only used for breakfast invitations. Not a mailing list.
                  </p>
                </form>
              )}
            </section>
          )}

          <div className="space-y-4 border border-[#cbc4c4] bg-brand-white p-6 sm:p-8">
            <p className={TYPE_EYEBROW}>Email {senderFirstName}</p>
            <p className={TYPE_BODY}>
              {brief.closeNote ??
                `Easier to just reply? Write to ${senderFirstName} directly.`}
            </p>
            <a
              href={`mailto:${brief.senderEmail}`}
              className="cc-brief-border-dark inline-flex items-center rounded-[4px] border-2 bg-brand-light px-5 py-2.5 text-sm font-semibold text-brand-dark transition-colors hover:bg-brand-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-pink"
            >
              {brief.senderEmail}
            </a>
          </div>

          {brief.sources.length > 0 && (
            <div className="cc-brief-divider space-y-2 border-t pt-6">
              <p className={TYPE_EYEBROW}>Sources</p>
              <div className="space-y-1.5">
                {brief.sources.map((source, index) => (
                  <p
                    key={`${source.marker}-${source.url}`}
                    id={`source-${index + 1}`}
                    className={`scroll-mt-28 ${TYPE_SMALL}`}
                  >
                    <span className="mr-1.5 font-semibold text-brand-dark">
                      {source.marker}
                    </span>
                    <a
                      href={source.url}
                      target="_blank"
                      rel="noreferrer"
                      className="break-words text-brand-dark underline decoration-brand-pink underline-offset-4 transition-colors hover:decoration-brand-dark focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-pink"
                    >
                      {source.label}
                    </a>
                  </p>
                ))}
              </div>
            </div>
          )}

          <div className="cc-brief-divider space-y-2 border-t pt-6">
            <p className={TYPE_SMALL}>
              Your notes stay between us. We don’t share them, we don’t publish
              them, and we don’t put you on a mailing list.
            </p>
            <p className={TYPE_SMALL}>
              Private link · Not listed on Google · Committed Citizens
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
