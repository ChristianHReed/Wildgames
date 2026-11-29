// Packing text small for the browser's store: saved games and maps shrink to a fraction of their
// size, so there is room for more of them and for whatever the game keeps next.
//
// LZW over the text's characters, written 15 bits to a character (each one between U+0020 and
// U+801F, so never half of a surrogate pair and safe in any browser's store). Characters seen for
// the first time go in as they are; everything after that as growing phrases.

/** what a packed text starts with, so a plain one (from before packing) is still read as it is */
export const PACKED = "LZ1:";

const LIT8 = 0;
const LIT16 = 1;
const END = 2;
/** the phrase book stops growing here, to keep its memory in bounds on very long texts */
const MAX = 1 << 20;

const bitsFor = (n: number) => 32 - Math.clz32(n);

/** Packs a text. pack(t) always unpacks to exactly t. */
export function pack(text: string): string {
  const out: number[] = [];
  let acc = 0;
  let have = 0;
  const put = (value: number, width: number) => {
    for (let i = 0; i < width; i++) {
      acc = (acc << 1) | ((value >> i) & 1);
      if (++have === 15) {
        out.push(acc + 32);
        acc = 0;
        have = 0;
      }
    }
  };
  // the phrase book as a tree: each phrase's code leads, by its next character, to a longer phrase
  const first = new Map<number, number>();
  const longer: (Map<number, number> | undefined)[] = [];
  let next = 3;
  // an entry made but not yet known to the reader, who learns it on reading the next code
  let pending = false;
  const emit = (code: number) => {
    put(code, bitsFor(next - (pending ? 1 : 0) + 1));
    pending = false;
  };
  /** the phrase so far, by its code (-1: none) */
  let w = -1;
  for (let i = 0; i < text.length; i++) {
    const k = text.charCodeAt(i);
    const one = first.get(k);
    if (one === undefined) {
      // a character never seen before ends the phrase and goes in as it is
      if (w >= 0) emit(w);
      w = -1;
      emit(k < 256 ? LIT8 : LIT16);
      put(k, k < 256 ? 8 : 16);
      if (next < MAX) first.set(k, next++);
      continue;
    }
    if (w < 0) {
      w = one;
      continue;
    }
    const on = longer[w]?.get(k);
    if (on !== undefined) {
      w = on;
      continue;
    }
    emit(w);
    if (next < MAX) {
      (longer[w] ??= new Map()).set(k, next++);
      pending = true;
    }
    w = one;
  }
  if (w >= 0) emit(w);
  emit(END);
  // the last character's bits, padded
  if (have) out.push((acc << (15 - have)) + 32);
  let s = PACKED;
  for (let i = 0; i < out.length; i += 4096) s += String.fromCharCode(...out.slice(i, i + 4096));
  return s;
}

/** Unpacks a packed text; a text that was never packed comes back as it is. Throws on a damaged one. */
export function unpack(text: string): string {
  if (!text.startsWith(PACKED)) return text;
  let pos = PACKED.length;
  let acc = 0;
  let have = 0;
  const get = (width: number) => {
    let value = 0;
    for (let i = 0; i < width; i++) {
      if (!have) {
        if (pos >= text.length) throw new Error("packed text cut short");
        acc = text.charCodeAt(pos++) - 32;
        have = 15;
      }
      have--;
      value |= ((acc >> have) & 1) << i;
    }
    return value;
  };
  const book: string[] = ["", "", ""];
  const parts: string[] = [];
  let prev: string | null = null;
  for (;;) {
    const code = get(bitsFor(book.length + 1));
    if (code === END) break;
    if (code === LIT8 || code === LIT16) {
      const c = String.fromCharCode(get(code === LIT8 ? 8 : 16));
      if (book.length < MAX) book.push(c);
      parts.push(c);
      prev = null;
      continue;
    }
    let entry: string;
    if (code < book.length) entry = book[code]!;
    else if (code === book.length && prev !== null) entry = prev + prev[0];
    else throw new Error("packed text damaged");
    parts.push(entry);
    if (prev !== null && book.length < MAX) book.push(prev + entry[0]);
    prev = entry;
  }
  return parts.join("");
}
