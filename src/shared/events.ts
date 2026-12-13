// ROLE: report to the company what VamiGuard hid (managed mode only).
// The content script sends counts per data type after each Redact; the
// background keeps them in a queue (chrome.storage) and sends them to the
// Enterprise server, so nothing is lost while the server can't be reached.
// Events carry types and counts only, never the text.

import { managedStore, serverOf } from "./policy"
import type { PolicyDataType } from "./types"

export const EVENT_REPORT = "vamiguard:event" // content script -> background

export type EventDataType = PolicyDataType | "company"

export interface QueuedEvent {
  at: string
  site: string
  dataType: EventDataType
  outcome: "redacted" | "blocked" | "alerted" | "sent_anyway"
  count: number
}

// Placeholder type (<EMAIL_1> -> EMAIL) -> the console's data type.
const DATA_TYPE: Record<string, EventDataType> = {
  EMAIL: "email",
  PHONE: "phone",
  CC: "credit_card",
  PASSWORD: "password",
  TOKEN: "api_key",
  SSN: "national_id",
  IPV4: "ip_address",
  PASSPORT: "passport",
  PERSON: "names_addresses",
  ADDRESS: "names_addresses",
  ORGANIZATION: "names_addresses",
  CUSTOM: "company"
}

// "<EMAIL_1>", "<EMAIL_2>", "<FR_SIRET_1>" -> one event per data type with its count.
export const eventsFromPlaceholders = (placeholders: string[], site: string): QueuedEvent[] => {
  const counts = new Map<EventDataType, number>()
  for (const ph of placeholders) {
    const type = ph.replace(/^<|_\d+>$/g, "")
    const dataType = DATA_TYPE[type] ?? "national_id" // every other type is a national pack
    counts.set(dataType, (counts.get(dataType) ?? 0) + 1)
  }
  const at = new Date().toISOString()
  return [...counts].map(([dataType, count]) => ({ at, site, dataType, outcome: "redacted", count }))
}

const QUEUE_KEY = "eventQueue"
const MAX_QUEUED = 500 // ponytail: drops the oldest beyond this; a week offline is far below it

const readQueue = async (): Promise<QueuedEvent[]> =>
  (await chrome.storage.local.get([QUEUE_KEY]))?.[QUEUE_KEY] ?? []

export const queueEvents = async (events: QueuedEvent[]) => {
  if (!events.length || !(await managedStore.get())) return
  const queue = [...(await readQueue()), ...events].slice(-MAX_QUEUED)
  await chrome.storage.local.set({ [QUEUE_KEY]: queue })
}

let flushing: Promise<void> | null = null

// Sends the queue in order; stops at the first failure and keeps the rest.
export const flushEvents = () =>
  (flushing ??= (async () => {
    try {
      const managed = await managedStore.get()
      if (!managed) return chrome.storage.local.remove(QUEUE_KEY)
      const queue = await readQueue()
      let sent = 0
      for (const event of queue) {
        // The server takes the company, device and email from the token.
        const ok = await fetch(`${serverOf(managed)}/api/events`, {
          method: "POST",
          headers: { "Content-Type": "application/json", Authorization: `Bearer ${managed.deviceToken}` },
          body: JSON.stringify(event)
        }).then(
          (res) => res.ok || (res.status >= 400 && res.status < 500), // a refused event is dropped, not retried forever
          () => false
        )
        if (!ok) break
        sent++
      }
      if (!sent) return
      // Events queued while sending stay for the next flush.
      const rest = (await readQueue()).slice(sent)
      await chrome.storage.local.set({ [QUEUE_KEY]: rest })
    } finally {
      flushing = null
    }
  })())
