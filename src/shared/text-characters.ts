// Character rules that more than one contract uses; a second copy of a rule could drift from the first.

// Control characters: C0, DEL and C1. The same rule is a CHECK on public.files.filename and public.customers.name.
export function hasControlCharacter(text: string): boolean {
  for (const char of text) {
    const code = char.codePointAt(0) ?? 0;
    if (code <= 0x1f || (code >= 0x7f && code <= 0x9f)) return true;
  }
  return false;
}

// The one character that Postgres refuses in a text value.
export function hasNul(text: string): boolean {
  return text.includes('\u0000');
}
