package com.heartlinmachado.underthesink.core

import java.text.Normalizer

/**
 * Text that reaches a pattern is NFC-normalized first (port of text.ts): speech input, keyboards
 * and some labels give "á" as "a" + a combining accent. Case is folded by the patterns (`iu`).
 */
fun nfc(s: String): String = Normalizer.normalize(s, Normalizer.Form.NFC)
