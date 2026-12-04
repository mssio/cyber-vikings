// @vitest-environment node
import { expect, test } from "vitest"

import { parsePhoneMessage } from "../../src/net/protocol.js"

const id = "3f1c2a9e-8b4d-4c1a-9e2f-7a6b5c4d3e2f"

test.each([
  "",
  "{",
  "null",
  "true",
  "42",
  "[]",
  "{}",
  '{"t":1}',
  '{"t":"__proto__"}',
  '{"t":"constructor"}',
  '{"t":"toString"}',
  '{"t":"hasOwnProperty"}',
  '{"t":"aim","a":1e309}',
  '{"t":"aim","a":"1"}',
  '{"t":"aim","a":[]}',
  '{"t":"aim","a":null}',
  '{"t":"fire","on":1}',
  '{"t":"fire","on":"true"}',
  '{"t":"vote","option":""}',
  '{"t":"vote","option":123}',
  '{"t":"vote","option":"abcdefghijklmnopq"}',
  '{"t":"hello","id":"1","name":"Ada"}',
  ...["é", "😺", "<script>", "a".repeat(11)].map((name) =>
    JSON.stringify({ t: "hello", id, name }),
  ),
  "[".repeat(1000) + "]".repeat(1000),
  "[".repeat(250) + "]".repeat(250),
])("rejects malformed input (%#)", (raw) => {
  expect(parsePhoneMessage(raw)).toMatchObject({ ok: false })
})

test.each([
  '{"t":"ping","__proto__":{"polluted":true}}',
  '{"t":"ping","toString":17}',
])("discards unexpected fields (%#)", (raw) => {
  expect(parsePhoneMessage(raw)).toEqual({ ok: true, msg: { t: "ping" } })
})
