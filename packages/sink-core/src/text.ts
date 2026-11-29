/**
 * Text that reaches a pattern is NFC-normalized first: speech input, keyboards and some labels
 * give "á" as "a" + a combining accent, which no pattern would match. Case is folded by the
 * patterns themselves (`iu`: Unicode simple case folding), never by rewriting the text, because
 * some matches are quoted back as printed.
 */
export const nfc = (s: string): string => s.normalize("NFC");
