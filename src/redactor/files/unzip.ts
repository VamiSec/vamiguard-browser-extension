// ROLE: a minimal ZIP reader, so .docx / .xlsx (which are ZIP files) can be
// read without a dependency. Decompression uses the browser's built-in
// DecompressionStream.
//
// ponytail: no ZIP64 or multi-disk support - Office files never need them.

const SIG_END = 0x06054b50 // "end of central directory" record
const SIG_CENTRAL = 0x02014b50 // one entry in the central directory

const inflate = async (data: Uint8Array) => {
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream("deflate-raw"))
  return new Uint8Array(await new Response(stream).arrayBuffer())
}

export interface ZipEntry {
  name: string
  data: Uint8Array // uncompressed bytes
}

// The text of every entry whose name passes `wanted`, decoded as UTF-8.
// Throws if `buffer` is not a ZIP file (e.g. a password-protected Office
// file, which is a different container).
export const readZipEntries = async (
  buffer: ArrayBuffer,
  wanted: (name: string) => boolean
): Promise<Map<string, string>> => {
  const decoder = new TextDecoder()
  const entries = await readZip(buffer, wanted)
  return new Map(entries.map((e) => [e.name, decoder.decode(e.data)]))
}

// Every entry (or those passing `wanted`), in file order, as raw bytes -
// images and other binary parts included, so a file can be rebuilt (zip.ts).
export const readZip = async (
  buffer: ArrayBuffer,
  wanted: (name: string) => boolean = () => true
): Promise<ZipEntry[]> => {
  const view = new DataView(buffer)
  const bytes = new Uint8Array(buffer)

  // The end record sits in the last 22 bytes + up to 64 KB of comment.
  let end = -1
  for (let i = buffer.byteLength - 22; i >= Math.max(0, buffer.byteLength - 65557); i -= 1) {
    if (view.getUint32(i, true) === SIG_END) {
      end = i
      break
    }
  }
  if (end < 0) throw new Error("not a ZIP file")

  const count = view.getUint16(end + 10, true)
  let pos = view.getUint32(end + 16, true) // start of the central directory
  const decoder = new TextDecoder()
  const result: ZipEntry[] = []

  for (let n = 0; n < count; n += 1) {
    if (view.getUint32(pos, true) !== SIG_CENTRAL) throw new Error("bad ZIP directory")
    const method = view.getUint16(pos + 10, true) // 0 = stored, 8 = deflate
    const size = view.getUint32(pos + 20, true)
    const nameLen = view.getUint16(pos + 28, true)
    const extraLen = view.getUint16(pos + 30, true)
    const commentLen = view.getUint16(pos + 32, true)
    const local = view.getUint32(pos + 42, true)
    const name = decoder.decode(bytes.subarray(pos + 46, pos + 46 + nameLen))
    pos += 46 + nameLen + extraLen + commentLen

    if (!wanted(name)) continue
    // The data starts after the entry's local header (its own name + extra).
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true)
    const raw = bytes.subarray(start, start + size)
    if (method !== 0 && method !== 8) throw new Error(`unsupported compression ${method}`)
    result.push({ name, data: method === 8 ? await inflate(raw) : raw.slice() })
  }
  return result
}
