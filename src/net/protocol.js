// Wire format shared by the relay, the host bridge and the phone page.
// Every parse returns { ok: true, msg } or { ok: false, error } and never throws.
// The returned msg is a fresh object holding only the known fields.

export const MAX_BYTES = 512
export const MAX_HOST_BYTES = 4096
export const NAME_RE = /^[A-Za-z0-9 _-]{1,10}$/
export const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

const MAX_OPTION_LENGTH = 16
const QUESTION_ID_RE = /^[a-z0-9-]{1,24}$/
const ANSWER_CHOICES = 4
export const TARGETS = ["firewall", "cool0", "cool1", "core", "defend"]
const encoder = new TextEncoder()

const fail = (error) => ({ ok: false, error })
const pass = (msg) => ({ ok: true, msg })

const isPlainObject = (value) =>
  typeof value === "object" && value !== null && !Array.isArray(value)

function decode(raw, maxBytes) {
  if (typeof raw !== "string") return fail("not a string")
  if (encoder.encode(raw).length > maxBytes) return fail("too large")
  let data
  try {
    data = JSON.parse(raw)
  } catch {
    return fail("not json")
  }
  if (!isPlainObject(data)) return fail("not an object")
  if (typeof data.t !== "string") return fail("missing type")
  return pass(data)
}

const PHONE = {
  hello: ({ id, name }) =>
    typeof id === "string" &&
    UUID_RE.test(id) &&
    typeof name === "string" &&
    NAME_RE.test(name)
      ? pass({ t: "hello", id, name })
      : fail("bad hello"),
  aim: ({ a }) =>
    typeof a === "number" && Number.isFinite(a)
      ? pass({ t: "aim", a })
      : fail("bad aim"),
  target: ({ which }) =>
    TARGETS.includes(which) ? pass({ t: "target", which }) : fail("bad target"),
  answer: ({ q, choice }) =>
    typeof q === "string" &&
    QUESTION_ID_RE.test(q) &&
    Number.isInteger(choice) &&
    choice >= 0 &&
    choice < ANSWER_CHOICES
      ? pass({ t: "answer", q, choice })
      : fail("bad answer"),
  fire: ({ on }) =>
    typeof on === "boolean" ? pass({ t: "fire", on }) : fail("bad fire"),
  special: () => pass({ t: "special" }),
  vote: ({ option }) =>
    typeof option === "string" &&
    option.length > 0 &&
    option.length <= MAX_OPTION_LENGTH
      ? pass({ t: "vote", option })
      : fail("bad vote"),
  ping: () => pass({ t: "ping" }),
}

const HOST = {
  status: ({ to, data }) =>
    typeof to === "string" && UUID_RE.test(to) && isPlainObject(data)
      ? pass({ t: "status", to, data })
      : fail("bad status"),
  broadcast: ({ data }) =>
    isPlainObject(data)
      ? pass({ t: "broadcast", data })
      : fail("bad broadcast"),
  ping: () => pass({ t: "ping" }),
}

function parseWith(table, raw, maxBytes) {
  const decoded = decode(raw, maxBytes)
  if (!decoded.ok) return decoded
  const { t } = decoded.msg
  if (!Object.hasOwn(table, t)) return fail("unknown type")
  return table[t](decoded.msg)
}

export function parsePhoneMessage(raw) {
  return parseWith(PHONE, raw, MAX_BYTES)
}

export function parseHostMessage(raw) {
  return parseWith(HOST, raw, MAX_HOST_BYTES)
}

export function encode(msg) {
  return JSON.stringify(msg)
}
