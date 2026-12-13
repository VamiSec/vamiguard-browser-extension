/// <reference types="chrome"/>
import iconBase64 from "data-base64:../assets/icon.png"

import { OFFSCREEN_URL, PDF_OFFSCREEN, PDF_REQUEST } from "./redactor/files/pdfMessages"
import { NER_OFFSCREEN, NER_PREPARE, NER_REQUEST, type NerReply } from "./redactor/layers/ner/messages"
import { EVENT_REPORT, flushEvents, queueEvents } from "./shared/events"
import { effectiveSettings, joinFromIt, managedStore, refreshPolicy } from "./shared/policy"

// ---------------------------------------------------------------------------
// PDF reading: the content script can't load pdf.js (it runs on every page),
// so it sends the file here and we pass it to the hidden offscreen page
// (src/tabs/offscreen.tsx), opened the first time it is needed.
// ---------------------------------------------------------------------------

let opening: Promise<void> | null = null

const ensureOffscreen = async () => {
  if (await chrome.offscreen.hasDocument()) return
  opening ??= chrome.offscreen
    .createDocument({
      url: OFFSCREEN_URL,
      reasons: [chrome.offscreen.Reason.DOM_PARSER, chrome.offscreen.Reason.WORKERS],
      justification:
        "Read the text of PDF files, and run the local name/address detection model, to check them before they are sent"
    })
    .finally(() => (opening = null))
  await opening
}

// Right after it is created, the offscreen page may still be loading its
// script, so nothing listens yet ("Receiving end does not exist"). Try again
// for a moment instead of failing the first PDF or the first Layer 2 scan.
const sendToOffscreen = async (message: object) => {
  for (let attempt = 1; ; attempt++) {
    try {
      return await chrome.runtime.sendMessage(message)
    } catch (error) {
      const notListening = `${error?.message}`.includes("Receiving end does not exist")
      if (!notListening || attempt >= 30) throw error
      await new Promise((resolve) => setTimeout(resolve, 100))
    }
  }
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== PDF_REQUEST) return
  ensureOffscreen()
    .then(() => sendToOffscreen({ type: PDF_OFFSCREEN, data: message.data }))
    .then(
      (reply) => sendResponse(reply ?? { error: "unreadable", detail: "background: offscreen page gave no reply" }),
      (error) => {
        console.log("[VamiGuard] PDF relay to the offscreen page failed:", error)
        sendResponse({ error: "unreadable", detail: `background: ${error?.message ?? error}` })
      }
    )
  return true // the reply comes later
})

// ---------------------------------------------------------------------------
// Layer 2 (Enhanced mode): same relay for GLiNER, which also lives in the
// offscreen page (layers/ner/). The download (472 MB) starts as soon as the
// user switches to Enhanced, not at the first prompt.
// ---------------------------------------------------------------------------

chrome.runtime.onMessage.addListener((message, _sender, sendResponse: (reply: NerReply) => void) => {
  if (message?.type !== NER_REQUEST) return
  ensureOffscreen()
    .then(() => sendToOffscreen({ type: NER_OFFSCREEN, text: message.text }))
    .then(
      (reply) => sendResponse(reply ?? { status: "failed", detail: "background: offscreen page gave no reply" }),
      (error) => sendResponse({ status: "failed", detail: `background: ${error?.message ?? error}` })
    )
  return true // the reply comes later
})

const prepareNer = () =>
  ensureOffscreen()
    .then(() => sendToOffscreen({ type: NER_PREPARE }))
    .catch(() => {}) // no reply is expected

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local") return
  if (changes.settings) {
    const { newValue, oldValue } = changes.settings
    if (newValue?.protectionMode === "enhanced" && oldValue?.protectionMode !== "enhanced") prepareNer()
  }
  // A company policy can switch Enhanced on too.
  if (changes.managed) {
    effectiveSettings().then((s) => s.protectionMode === "enhanced" && prepareNer()).catch(() => {})
  }
})

chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (
    changeInfo.status === 'complete' &&
    tab.url &&
    (tab.url.includes('copilot.microsoft.com') || tab.url.includes('cloud.microsoft'))
  ) {
    chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: () => {
        console.log('[VamiGuard] injected via scripting API')
      }
    }).catch(err => console.log('[VamiGuard] inject error:', err))
  }
})

// ---------------------------------------------------------------------------
// Toolbar icon: coloured while protection is on, grey while it is paused.
//
// There is a single source image (assets/icon.png). The grey version is made
// from it on the fly, so there is no second file to keep in sync.
// ---------------------------------------------------------------------------

const ICON_SIZES = [16, 32, 48, 128]
let sourceIcon: Promise<ImageBitmap> | null = null

// Decodes the embedded PNG directly. (fetch() of a data: URL is refused in the
// service worker, so it is not used here.)
const loadIcon = () => {
  sourceIcon ??= Promise.resolve().then(() => {
    // Plasmo hands over a full "data:image/png;base64,..." URL whose payload is
    // percent-encoded (%2B, %2F, %3D). Keep the payload and undo that encoding;
    // both steps are no-ops if a bare base64 string is ever returned.
    const payload = iconBase64.replace(/^data:[^,]*,/, "")
    const binary = atob(decodeURIComponent(payload))
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
    return createImageBitmap(new Blob([bytes], { type: "image/png" }))
  })
  // A failed load must not be cached, or every later update would fail too.
  sourceIcon.catch(() => (sourceIcon = null))
  return sourceIcon
}

// Replaces every pixel's colour by its brightness, keeping transparency.
const toGrey = (image: ImageData) => {
  const px = image.data
  for (let i = 0; i < px.length; i += 4) {
    const grey = 0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2]
    px[i] = px[i + 1] = px[i + 2] = grey
    px[i + 3] = px[i + 3] * 0.9
  }
  return image
}

const updateToolbarIcon = async (active: boolean) => {
  try {
    const bitmap = await loadIcon()
    const imageData: Record<number, ImageData> = {}
    for (const size of ICON_SIZES) {
      const ctx = new OffscreenCanvas(size, size).getContext("2d")!
      ctx.drawImage(bitmap, 0, 0, size, size)
      const pixels = ctx.getImageData(0, 0, size, size)
      imageData[size] = active ? pixels : toGrey(pixels)
    }
    await chrome.action.setIcon({ imageData })
    await chrome.action.setTitle({
      title: active ? "VamiGuard: protection active" : "VamiGuard: protection paused"
    })
    console.log(`[VamiGuard] toolbar icon set: ${active ? "colour" : "grey"}`)
  } catch (error) {
    console.log("[VamiGuard] could not update toolbar icon:", error)
  }
}

// Same rule as the content script: anything not explicitly `false` is ON.
const syncToolbarIcon = () =>
  effectiveSettings()
    .then((settings) => updateToolbarIcon(settings.enablePiiRedactor !== false))
    .catch(() => updateToolbarIcon(true))

// The icon is not remembered across browser restarts or service-worker
// restarts, so set it every time this script starts.
syncToolbarIcon()
chrome.runtime.onStartup.addListener(syncToolbarIcon)
chrome.runtime.onInstalled.addListener(syncToolbarIcon)

// React instantly when the popup flips the Protection switch.
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName !== "local" || !(changes.settings || changes.managed)) return
  syncToolbarIcon()
})
console.log("[VamiGuard] background started")

// ---------------------------------------------------------------------------
// Managed mode: send what was hidden to the company (queued while offline),
// and pick up newly published policies, every 5 minutes.
// ---------------------------------------------------------------------------

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type !== EVENT_REPORT) return
  queueEvents(message.events ?? []).then(flushEvents).catch(() => {})
})

const syncWithCompany = async () => {
  await joinFromIt().catch(() => null) // installed by Intune: link to the company, no code to type
  const managed = await managedStore.get()
  if (!managed) return
  await refreshPolicy(managed)
  await flushEvents()
}

chrome.alarms.create("vamiguard:company-sync", { periodInMinutes: 5 })
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === "vamiguard:company-sync") syncWithCompany().catch(() => {})
// IT changed the Intune settings while the browser was open.
chrome.storage.onChanged.addListener((_changes, areaName) => {
  if (areaName === "managed") syncWithCompany().catch(() => {})
})
})
syncWithCompany().catch(() => {})
