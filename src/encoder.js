// AGPL-3.0-or-later. Worker-local bindings for the WebAssembly port of
// Equim-chan/Mortal's PlayerState (source and build: ../encoder/).
const ROWS = [0,938,942,934,1012]
const CAPACITY = 65536

export async function loadEncoder(source = './riichi.wasm') {
  if (typeof source === 'string' || source instanceof URL) {
    const response = await fetch(source)
    if (!response.ok) throw new Error('无法读取 Mortal 局面编码器')
    source = await response.arrayBuffer()
  }
  const {instance} = await WebAssembly.instantiate(source, {})
  const w = instance.exports
  const text = new TextEncoder(), decoder = new TextDecoder()
  const input = w.input()
  return function encode(player, events, version = 4, atKanSelect = false) {
    if (!Number.isInteger(player) || player < 0 || player > 3 ||
        !Number.isInteger(version) || !ROWS[version] || !Array.isArray(events)) {
      throw new Error('Mortal 局面参数无效')
    }
    const data = text.encode(JSON.stringify(events))
    if (data.length > CAPACITY) throw new Error('Mortal 局面过长')
    new Uint8Array(w.memory.buffer, input, data.length).set(data)
    const result = w.encode(data.length, player, version, +!!atKanSelect)
    if (result < 0) {
      const error = decoder.decode(new Uint8Array(w.memory.buffer, w.error(), w.error_len()))
      throw new Error('Mortal 编码失败 · '+error)
    }
    // Memory may have grown and the next call will reuse the same buffers.
    // Always provide the caller with independent arrays.
    const obs = new Float32Array(w.memory.buffer, w.observation(), ROWS[version]*34).slice()
    const mask = new Uint8Array(w.memory.buffer, w.mask(), 46).slice()
    return {obs,mask,agariGuard:result === 1}
  }
}
