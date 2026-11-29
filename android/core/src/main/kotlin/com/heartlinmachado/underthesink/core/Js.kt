// Support for the port of packages/sink-core (no TS counterpart): the JavaScript semantics the
// TypeScript relies on (regex syntax and flags, String.split, trim, toLowerCase, Number(),
// String(number), Math.round), so Kotlin on the JVM and on Android (ICU regex) behaves exactly like
// the web. Pattern sources in the port are copied verbatim from the TS and translated here.
package com.heartlinmachado.underthesink.core

import java.math.BigDecimal

object Js {
    /** JS `\s`: WhiteSpace and LineTerminator (ECMA-262), not Java's ASCII-only set or ICU's. */
    const val WS = "\\t\\n\\u000B\\f\\r \\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000\\uFEFF"
    private val WS_CHARS: Set<Char> = buildSet {
        addAll(listOf('\t', '\n', '\u000B', '\u000C', '\r', ' ', ' ', ' '))
        for (c in ' '..' ') add(c)
        addAll(listOf(' ', ' ', ' ', ' ', '　', '﻿'))
    }

    /** Lookbehinds must be bounded in Java and ICU; JS allows `*`. Long enough for any real text. */
    private const val LOOKBEHIND_MAX = 1000

    private val cache = HashMap<String, Regex>()

    /**
     * A JS regex literal (source + flags) as a Java/ICU regex with the same meaning:
     * - `\b \B \w \W \d \D \s \S` spelled out as JS defines them (ASCII word characters; with `iu`
     *   also U+017F and U+212A, which fold to s and k; JS whitespace);
     * - `.` excludes only JS line terminators; `$` is the end of input; `\p{Script=X}` → `\p{sc=X}`;
     * - `/i` without Java's flags: every letter in the pattern is expanded into the exact set of
     *   characters JS treats as equal (non-`u`: same `toUpperCase`; `u`: same simple case fold), so
     *   the JVM (ASCII-only CASE_INSENSITIVE) and Android ICU (full Unicode folding) agree;
     * - `[` and `&` in a class are literal; a bare `{` is literal; `*`/`+` inside a lookbehind are
     *   bounded.
     */
    @Synchronized
    fun re(src: String, flags: String = ""): Regex {
        val key = "$flags/$src"
        cache[key]?.let { return it }
        val r = Regex(translate(src, 'i' in flags, 'u' in flags))
        cache[key] = r
        return r
    }

    internal fun translate(src: String, ic: Boolean, uni: Boolean): String {
        val wordChars = if (ic && uni) "A-Za-z0-9_\\u017F\\u212A" else "A-Za-z0-9_"
        val w = "[$wordChars]"
        val wb = "(?:(?<=$w)(?!$w)|(?<!$w)(?=$w))"
        val nwb = "(?:(?<=$w)(?=$w)|(?<!$w)(?!$w))"
        val sb = StringBuilder()
        var inClass = false
        var classStart = false
        val groups = ArrayList<Boolean>() // true = lookbehind
        fun inLookbehind() = groups.any { it }
        var k = 0
        while (k < src.length) {
            val ch = src[k]
            if (ch == '\\' && k + 1 < src.length) {
                val n = src[k + 1]
                var consumed = 2
                val piece = when (n) {
                    'd' -> if (inClass) "0-9" else "[0-9]"
                    'D' -> if (inClass) error("\\D in class") else "[^0-9]"
                    'w' -> if (inClass) wordChars else w
                    'W' -> if (inClass) error("\\W in class") else "[^$wordChars]"
                    's' -> if (inClass) WS else "[$WS]"
                    'S' -> if (inClass) error("\\S in class") else "[^$WS]"
                    'b' -> if (inClass) "\\x08" else wb
                    'B' -> nwb
                    'p', 'P' -> {
                        val end = src.indexOf('}', k)
                        require(src[k + 2] == '{' && end > 0) { "bad \\p in $src" }
                        consumed = end + 1 - k
                        val name = src.substring(k + 3, end).replace("Script=", "sc=")
                        "\\$n{$name}"
                    }
                    'u' -> {
                        consumed = 6
                        "\\u" + src.substring(k + 2, k + 6)
                    }
                    else -> {
                        if (n.isLetter()) error("unsupported escape \\$n in $src")
                        "\\" + n
                    }
                }
                sb.append(piece)
                k += consumed
                classStart = false
                continue
            }
            if (inClass) {
                when {
                    ch == ']' && !classStart -> {
                        inClass = false
                        sb.append(']')
                    }
                    ch == '[' || ch == '&' -> sb.append('\\').append(ch)
                    ch == '-' && (classStart || (k + 1 < src.length && src[k + 1] == ']')) -> sb.append("\\-")
                    k + 2 < src.length && src[k + 1] == '-' && src[k + 2] != ']' -> {
                        // A range lo-hi (hi may be an escape: not used by the sources).
                        val hi = src[k + 2]
                        require(hi != '\\') { "escaped range end in $src" }
                        sb.append(classChar(ch)).append('-').append(classChar(hi))
                        if (ic) for (c in ch..hi) for (v in variants(c, uni)) if (v !in ch..hi) sb.append(classChar(v))
                        k += 2
                    }
                    else -> {
                        if (ic) for (v in variants(ch, uni)) sb.append(classChar(v)) else sb.append(classChar(ch))
                    }
                }
                classStart = false
                k++
                continue
            }
            when (ch) {
                '[' -> {
                    inClass = true
                    sb.append('[')
                    if (k + 1 < src.length && src[k + 1] == '^') {
                        sb.append('^')
                        k++
                    }
                    require(k + 1 >= src.length || src[k + 1] != ']') { "empty JS class not supported" }
                    classStart = true
                }
                '(' -> {
                    val lb = src.startsWith("(?<=", k) || src.startsWith("(?<!", k)
                    groups.add(lb)
                    val prefix = listOf("(?<=", "(?<!", "(?:", "(?=", "(?!").firstOrNull { src.startsWith(it, k) } ?: "("
                    sb.append(prefix)
                    k += prefix.length
                    continue
                }
                ')' -> {
                    groups.removeAt(groups.size - 1)
                    sb.append(')')
                }
                '.' -> sb.append("[^\\n\\r\\u2028\\u2029]")
                '$' -> sb.append("\\z")
                '{' -> {
                    val m = Regex("\\{\\d+(,\\d*)?\\}").matchAt(src, k)
                    if (m != null) {
                        sb.append(m.value)
                        k += m.value.length
                        continue
                    }
                    sb.append("\\{")
                }
                '}' -> sb.append("\\}")
                '*' -> sb.append(if (inLookbehind()) "{0,$LOOKBEHIND_MAX}" else "*")
                '+' -> sb.append(if (inLookbehind()) "{1,$LOOKBEHIND_MAX}" else "+")
                '?', '|', '^' -> sb.append(ch)
                else -> {
                    val vs = if (ic) variants(ch, uni) else listOf(ch)
                    if (vs.size == 1) sb.append(literal(ch)) else sb.append('[').append(vs.joinToString("") { classChar(it) }).append(']')
                }
            }
            k++
        }
        require(!inClass && groups.isEmpty()) { "unbalanced $src" }
        return sb.toString()
    }

    private fun literal(c: Char): String = when {
        c in 'a'..'z' || c in 'A'..'Z' || c in '0'..'9' || c == ' ' || c == '_' -> c.toString()
        c.code < 128 -> "\\" + c
        c.isLetterOrDigit() -> c.toString()
        else -> "\\u" + "%04X".format(c.code)
    }

    private fun classChar(c: Char): String = when {
        c == '\\' || c == ']' || c == '[' || c == '^' || c == '-' || c == '&' -> "\\" + c
        c.code > 127 && !c.isLetterOrDigit() -> "\\u" + "%04X".format(c.code)
        else -> c.toString()
    }

    // ---- case-insensitive equivalence (ECMA-262 Canonicalize)

    private fun canonNonUnicode(c: Char): Char {
        val u = c.toString().uppercase()
        if (u.length != 1) return c
        val uc = u[0]
        return if (c.code >= 128 && uc.code < 128) c else uc
    }

    private fun canonUnicode(c: Char): Char {
        if (c == 'İ' || c == 'ı') return c
        val up = Character.toUpperCase(c.code)
        val f = Character.toLowerCase(up)
        return if (f > 0xFFFF) c else f.toChar()
    }

    private val classesNonU: Map<Char, List<Char>> by lazy { buildClasses(::canonNonUnicode) }
    private val classesU: Map<Char, List<Char>> by lazy { buildClasses(::canonUnicode) }

    private fun buildClasses(canon: (Char) -> Char): Map<Char, List<Char>> {
        val m = HashMap<Char, MutableList<Char>>()
        for (i in 0..0xFFFF) {
            val c = i.toChar()
            if (c.isSurrogate()) continue
            m.getOrPut(canon(c)) { ArrayList(2) }.add(c)
        }
        return m
    }

    /** Every character JS's `/i` (or `/iu`) treats as the same as `c`, `c` first. */
    fun variants(c: Char, uni: Boolean): List<Char> {
        if (!c.isLetter() && c.code < 128) return listOf(c)
        val key = if (uni) canonUnicode(c) else canonNonUnicode(c)
        val all = (if (uni) classesU else classesNonU)[key] ?: return listOf(c)
        return listOf(c) + all.filter { it != c }
    }

    // ---- strings

    /** JS String.prototype.trim. */
    fun trim(s: String): String {
        var a = 0
        var b = s.length
        while (a < b && s[a] in WS_CHARS) a++
        while (b > a && s[b - 1] in WS_CHARS) b--
        return s.substring(a, b)
    }

    /** JS `\s+` split (`t.split(/\s+/)`). */
    fun isWs(c: Char) = c in WS_CHARS

    /** JS toLowerCase / toUpperCase (locale-independent, full mapping). */
    fun lower(s: String) = s.lowercase()
    fun upper(s: String) = s.uppercase()

    /** `s.replace(re, x)` without /g: only the first match, `x` literal. */
    fun replaceFirst(s: String, re: Regex, with: String): String {
        val m = re.find(s) ?: return s
        return s.substring(0, m.range.first) + with + s.substring(m.range.last + 1)
    }

    /** `s.replace(re, x)` with /g, `x` literal. */
    fun replaceAll(s: String, re: Regex, with: String): String = re.replace(s) { with }

    /** `s.replace("x", y)` with a string pattern: the first occurrence only, `y` literal. */
    fun replaceFirst(s: String, find: String, with: String): String {
        val i = s.indexOf(find)
        return if (i < 0) s else s.substring(0, i) + with + s.substring(i + find.length)
    }

    /** JS String.prototype.split with a regex (ECMA-262 @@split; no captures used here). */
    fun split(s: String, re: Regex): List<String> {
        if (s.isEmpty()) return if (re.matchAt(s, 0) != null) emptyList() else listOf(s)
        val out = ArrayList<String>()
        var p = 0
        var q = 0
        while (q < s.length) {
            val m = re.matchAt(s, q)
            if (m == null) {
                q++
                continue
            }
            val e = m.range.last + 1
            if (e == p) {
                q++
                continue
            }
            out.add(s.substring(p, q))
            p = e
            q = p
        }
        out.add(s.substring(p))
        return out
    }

    /** JS `String(n)` for a number. */
    fun num(d: Double): String {
        if (d.isNaN()) return "NaN"
        if (d.isInfinite()) return if (d > 0) "Infinity" else "-Infinity"
        if (d == 0.0) return "0"
        val a = Math.abs(d)
        if (a >= 1e21 || a < 1e-6) {
            val bd = BigDecimal(d.toString()).stripTrailingZeros()
            val digits = bd.unscaledValue().abs().toString()
            val exp = digits.length - 1 - bd.scale()
            val mant = if (digits.length == 1) digits else digits[0] + "." + digits.substring(1)
            return (if (d < 0) "-" else "") + mant + "e" + (if (exp >= 0) "+" else "-") + Math.abs(exp)
        }
        if (d == Math.floor(d)) return BigDecimal(d).toPlainString()
        return BigDecimal(d.toString()).stripTrailingZeros().toPlainString()
    }

    /** JS `String(v)` for the values `fill` accepts. */
    fun str(v: Any?): String = when (v) {
        null -> "null"
        is String -> v
        is Double -> num(v)
        is Float -> num(v.toDouble())
        is Number -> num(v.toDouble())
        else -> v.toString()
    }

    /** JS `Math.round`. */
    fun round(x: Double): Double {
        if (x.isNaN() || x.isInfinite() || Math.abs(x) >= 4503599627370496.0) return x
        val r = Math.round(x).toDouble()
        return if (r == 0.0 && (x < 0 || 1 / x < 0)) -0.0 else r
    }
}
