// Port of packages/sink-core/src/question.ts. Plain-code reading of a question: what kind it is,
// which products it mentions, and the never-safe check.
package com.heartlinmachado.underthesink.core

import com.heartlinmachado.underthesink.core.JsonUtil.arr
import com.heartlinmachado.underthesink.core.JsonUtil.obj
import com.heartlinmachado.underthesink.core.JsonUtil.strs
import kotlinx.serialization.json.JsonObject

private fun words(latin: String, other: String = "") =
    Js.re("(?<![\\p{L}\\p{N}])(?:$latin)(?![\\p{L}\\p{N}])" + (if (other.isNotEmpty()) "|$other" else ""), "iu")

private val EXPOSURE_MORE = words(
    listOf(
        // Spanish
        """ojos?|piel|(?<!(?:de|para) )manos?|cara|boca|trag\p{L}*|beb[ií]\p{L}*|ingiri\p{L}*|ingeri\p{L}*|inhal\p{L}*|respir\p{L}*|vapor(es)?|humos?|toc[óo]|tocad[oa]|salpic\p{L}*|quem\p{L}*|qu[ée] (hago|debo hacer|hacer)|emergencia|intoxic\p{L}*|envenen\p{L}*|v[óo]mit\p{L}*|maread[oa]""",
        // French
        """yeux|œil|oeil|peau|bouche|aval\p{L}*|a bu|ing[ée]r\p{L}*|inhal\p{L}*|respir\p{L}*|vapeurs?|touch\p{L}*|[ée]clabouss\p{L}*|br[ûu]l\p{L}*|que (dois-je|faut-il) faire|que faire|urgence|intoxi\p{L}*|vomi\p{L}*""",
        // German
        """augen?|haut|mund|verschluck\p{L}*|getrunken|geschluckt|eingeatmet|einatm\p{L}*|d[äa]mpfe|angefasst|ber[üu]hrt|gespritzt|ver[äa]tz\p{L}*|was (soll|muss) ich tun|was tun|notfall|vergift\p{L}*|erbroch\p{L}*""",
        // Dutch (more)
        """handen|gezicht|mond|oog|ingeslikt|ingeademd|aangeraakt|gespetterd|gemorst op""",
    ).joinToString("|"),
    "眼睛|眼里|皮肤|吞|喝了|吃了|吸入|闻到|碰到|溅|目に|皮膚|肌に|飲み込|飲んだ|吸い込|吸った|触っ|かかっ|आँख|आंख|त्वचा|निगल|पी लिया|साँस|सांस|छू",
)

private val EXPOSURE = Js.re(
    """(?<![\p{L}\p{N}])((on|in|op|in) (his|her|their|my|your|zijn|haar|mijn|je) (hands?|skin|face|arms?|legs?|mouth|hand|huid|gezicht|mond)|touch[\p{L}\p{N}_]*|swallow[\p{L}\p{N}_]*|drank|drink[\p{L}\p{N}_]*|ate|eaten|lick[\p{L}\p{N}_]*|in (his|her|their|my|your) (eyes?|mouth)|eyes?|skin|splash[\p{L}\p{N}_]*|spill[\p{L}\p{N}_]* on|burn[\p{L}\p{N}_]*|rash|itch[\p{L}\p{N}_]*|cough[\p{L}\p{N}_]*|breath[\p{L}\p{N}_]*|inhal[\p{L}\p{N}_]*|fumes?|dizzy|sick|vomit[\p{L}\p{N}_]*|poison[\p{L}\p{N}_]*|what (do|should|can) i do|help|emergency|aangeraakt|ingeslikt|gedronken|ogen|huid|ingeademd|wat moet ik doen|vergiftig[\p{L}\p{N}_]*|touch[ée]|aval[ée]|yeux|verschluckt|augen|ojos|tragado)(?![\p{L}\p{N}])""",
    "iu",
)
private val STORAGE = Js.re(
    """(?<![\p{L}\p{N}])(stor(e|ed|ing|age)|keep[\p{L}\p{N}_]*|shelf|shelves|cabinet|cupboard|under the sink|bewar[\p{L}\p{N}_]*|opberg[\p{L}\p{N}_]*|kast|ranger|lagern|guardar[\p{L}\p{N}_]*|almacen[\p{L}\p{N}_]*|stocker|aufbewahr[\p{L}\p{N}_]*)(?![\p{L}\p{N}])|存放|保管|रख""",
    "iu",
)
private val MIX = Js.re(
    """(?<![\p{L}\p{N}])(together|mix[\p{L}\p{N}_]*|combin[\p{L}\p{N}_]*|same time|at once|after|then|and|with|samen|meng[\p{L}\p{N}_]*|combiner[\p{L}\p{N}_]*|tegelijk|met|na|ensemble|m[ée]lang[\p{L}\p{N}_]*|zusammen|mischen|juntos|juntas|junto|mezcl[\p{L}\p{N}_]*|y|con|despu[ée]s|et|avec|apr[èe]s|und|mit|nach)(?![\p{L}\p{N}])|\+|&|一起|混|一緒|混ぜ|एक साथ|मिला""",
    "iu",
)
private val STRONG_MIX = Js.re(
    """(?<![\p{L}\p{N}])(mix[\p{L}\p{N}_]*|combin[\p{L}\p{N}_]*|meng[\p{L}\p{N}_]*|m[ée]lang[\p{L}\p{N}_]*|mischen|mezcl[\p{L}\p{N}_]*|use[\p{L}\p{N}_]*(?![\p{L}\p{N}]).*(?<![\p{L}\p{N}])together|samen gebruik[\p{L}\p{N}_]*|usar[\p{L}\p{N}_]* juntos|utiliser ensemble|zusammen (verwenden|benutzen))(?![\p{L}\p{N}])|混合|混ぜ|मिला""",
    "iu",
)
private val STORAGE_VERB = Js.re(
    """(?<![\p{L}\p{N}])(stor(e|ed|ing|age)|bewar[\p{L}\p{N}_]*|opberg[\p{L}\p{N}_]*|lagern|ranger|guardar[\p{L}\p{N}_]*|almacen[\p{L}\p{N}_]*|stocker|aufbewahr[\p{L}\p{N}_]*)(?![\p{L}\p{N}])|存放|保管""",
    "iu",
)

/** Plainly about storing ("shouldn't be stored together"): storage, whatever the model says. */
fun isStorageQuestion(text: String): Boolean = nfc(text).let { text ->
    STORAGE_VERB.containsMatchIn(text) && !STRONG_MIX.containsMatchIn(text) && !isFirstAid(text)
}

private val PERSON = Js.re(
    """(?<![\p{L}\p{N}])(kids?|child(ren)?|baby|babies|toddler|son|daughter|someone|somebody|he|she|they|kind(je|eren)?|peuter|zoon|dochter|iemand)(?![\p{L}\p{N}])""",
    "iu",
)
private val INCIDENT = Js.re(
    """(?<![\p{L}\p{N}])(got|gets|getting|has|had|touched|ate|drank|swallowed|licked|spilled|splashed|sprayed|put|chewed|is (coughing|crying|sick|vomiting)|kreeg|heeft|had|gedronken|gegeten|ingeslikt|gemorst|gespoten|gelikt)(?![\p{L}\p{N}])""",
    "iu",
)
private val HAVE_AT_HOME = Js.re(
    """(?<![\p{L}\p{N}])(have|hebben|heb)(?![\p{L}\p{N}])[^.?!]*(?<![\p{L}\p{N}])(kids?|children|kinderen|a baby)(?![\p{L}\p{N}])(?![^.?!]*(?<![\p{L}\p{N}])(got|touched|drank|ate|swallowed)(?![\p{L}\p{N}]))""",
    "iu",
)

/** Someone may be hurt: first aid comes first, from plain code, with no model wait. */
fun isFirstAid(text: String): Boolean {
    @Suppress("NAME_SHADOWING") val text = nfc(text)
    if (EXPOSURE.containsMatchIn(text) || EXPOSURE_MORE.containsMatchIn(text)) return true
    return PERSON.containsMatchIn(text) && INCIDENT.containsMatchIn(text) && !HAVE_AT_HOME.containsMatchIn(text)
}

private val CHIP_SUFFIX = Js.re(
    """\s*(?:(?<![\p{L}\p{N}])(?:it was|het was) (?:the |de |het )?|(?<=[.?!]\s*)(?:era |c'était |es war )(?:el producto |le produit |das produkt )?)[^.?!]+[.?!]?\s*$""",
    "iu",
)

/** Every kind the question could be, most urgent first: exposure, storage, mix, else other. */
fun classifyQuestion(full: String): List<String> {
    @Suppress("NAME_SHADOWING") val full = nfc(full)
    val text = Js.replaceFirst(full, CHIP_SUFFIX, "")
    val kinds = ArrayList<String>()
    if (isFirstAid(text)) kinds.add("exposure")
    val storage = STORAGE.containsMatchIn(text)
    if (storage) kinds.add("storage")
    if (if (storage) STRONG_MIX.containsMatchIn(text) else MIX.containsMatchIn(text)) kinds.add("mix")
    return if (kinds.isNotEmpty()) kinds else listOf("other")
}

private val GENERIC = setOf(
    "limpiador", "limpiadora", "producto", "nettoyant", "produit", "reiniger", "produkt", "líquido", "liquide",
    "para", "pour", "für", "voor", "con", "avec", "mit", "met", "les", "las", "los", "der", "die", "das", "het",
    "und", "cleaner", "cleaners", "spray", "product", "products", "the", "with", "and", "for", "all", "front",
    "back", "only", "liquid", "gel", "multi", "multi-surface",
)

private val ALIASES: List<Pair<Regex, String>> = listOf(
    Js.re("""(?<![\p{L}\p{N}])dish ?wash(ing)?(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])washing[- ]up(?![\p{L}\p{N}])""", "iu") to "dish soap afwasmiddel",
    Js.re("""(?<![\p{L}\p{N}])hand ?wash(?![\p{L}\p{N}])""", "iu") to "soap handzeep",
    Js.re("""(?<![\p{L}\p{N}])toilet(?![\p{L}\p{N}])""", "iu") to "wc wc-reiniger",
    Js.re("""(?<![\p{L}\p{N}])dish(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])dishwashing(?![\p{L}\p{N}])""", "iu") to "lavavajillas platos vaisselle spülmittel",
    Js.re("""(?<![\p{L}\p{N}])toilet(?![\p{L}\p{N}])""", "iu") to "inodoro inodoros váter toilettes toilette",
    Js.re("""(?<![\p{L}\p{N}])glass(?![\p{L}\p{N}])""", "iu") to "cristales limpiacristales vidrio vitres glasreiniger",
    Js.re("""(?<![\p{L}\p{N}])descaler(?![\p{L}\p{N}])""", "iu") to "desincrustante descalcificador antical détartrant entkalker",
    Js.re("""(?<![\p{L}\p{N}])all-purpose(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])multi-surface(?![\p{L}\p{N}])""", "iu") to "multiusos multi-usages allzweckreiniger",
    Js.re("""(?<![\p{L}\p{N}])hand soap(?![\p{L}\p{N}])""", "iu") to "jabón manos handzeep savon handseife",
    Js.re("""(?<![\p{L}\p{N}])disinfectant(?![\p{L}\p{N}])""", "iu") to "desinfectante désinfectant desinfektion",
    Js.re("""(?<![\p{L}\p{N}])dishwasher(?![\p{L}\p{N}])""", "iu") to "vaatwas vaatwastablet lavaplatos lave-vaisselle geschirrspüler",
)

private val PARENS = Js.re("[()]", "g")
private val NOT_WORD_RUN = Js.re("[^\\p{L}-]+", "u")

private fun distinctiveWords(r: LabelRecord): List<String> {
    val own = (r.names ?: emptyMap()).values.joinToString(" ")
    val base = "${r.name} ${r.productType.value} $own"
    val extra = ALIASES.filter { (re, _) -> re.containsMatchIn(base) }.map { it.second }
    val all = Js.split(Js.replaceAll(Js.lower("$base ${extra.joinToString(" ")}"), PARENS, " "), NOT_WORD_RUN)
    return LinkedHashSet(all.filter { it.length >= 3 && it !in GENERIC }).toList()
}

private val KIND_KEYWORD_WORDS: List<Pair<Kind, Regex>> = listOf(
    "hypochlorite" to words(
        """bleach|javel|eau de javel|bleek\p{L}*|chlorine|lej[ií]a|cloro|chlore|bleichmittel|bleiche|chlorbleiche""",
        "漂白|次氯酸|塩素系|ब्लीच",
    ),
    "acid" to words(
        """vinegar|azijn|vinaigre|essig|vinagre|lemon juice|citric acid|acid|descaler|ontkalker|[áa]cidos?|acides?|s[äa]uren?|zuur|zuren|descalcificador|desincrustante|antical|d[ée]tartrant|entkalker|zitronens[äa]ure""",
        "醋|酸|酢|सिरका|एसिड",
    ),
    "ammonia" to words("ammonia|ammoniak|ammoniaque|amon[ií]aco", "氨水|アンモニア|अमोनिया"),
    "alcohol" to words("rubbing alcohol|alcohol|alkohol|spiritus|alcool", "酒精|アルコール|अल्कोहल"),
    "hydrogen_peroxide" to words(
        "hydrogen peroxide|peroxide|waterstofperoxide|agua oxigenada|per[óo]xido|eau oxyg[ée]n[ée]e|wasserstoffperoxid",
        "过氧化氢|双氧水|過酸化水素",
    ),
    "drain_cleaner" to words(
        """drain (cleaners?|openers?|uncloggers?)|ontstoppers?|desatascador\p{L}*|d[ée]boucheurs?|abflussreiniger""",
        "管道疏通|パイプクリーナー",
    ),
)

/**
 * What to call a chemical that is in the answer but not on the shelf ("virtual:acid"): the word
 * the question used ("vinegar"), else the kind itself. Display only; the rules use the kind.
 */
fun virtualName(id: String, question: String): String {
    val kind = id.removePrefix("virtual:")
    val re = KIND_KEYWORD_WORDS.firstOrNull { it.first == kind }?.second
    val m = re?.find(java.text.Normalizer.normalize(question, java.text.Normalizer.Form.NFC))
    return if (m != null) Js.lower(m.value) else kind.replace("_", " ")
}

private val BODY_MENTION = Js.re(
    """(?<![\p{L}\p{N}])(on|in|into|op) (his|her|their|my|your|the|a|zijn|haar|hun|mijn|je|de) (hands?|skin|face|arms?|legs?|mouth|eyes?|huid|gezicht|mond|ogen|oog|handen)(?![\p{L}\p{N}])""",
    "giu",
)

/** Products a question mentions (`resolveProducts`). */
data class Resolved(
    /** Shelf products the question names. */
    val shelf: List<LabelRecord>,
    /** Chemicals named in the question that no named shelf product has. */
    val virtual: List<LabelRecord>,
    /** Products the question can't tell apart; all of them are in `shelf` too. */
    val ambiguous: List<List<LabelRecord>>,
) {
    /** Ids only for shelf and ambiguous, full records for virtual. */
    fun toJson(): JsonObject = obj(
        "shelf" to strs(shelf.map { it.id }),
        "virtual" to arr(virtual.map { it.toJson() }),
        "ambiguous" to arr(ambiguous.map { g -> strs(g.map { it.id }) }),
    )
}

private val COLOR_WORDS: Map<String, String> = mapOf(
    "red" to "red|rood|rode",
    "orange" to "orange|oranje",
    "yellow" to "yellow|geel|gele",
    "green" to "green|groen|groene",
    "blue" to "blue|blauw|blauwe",
    "purple" to "purple|paars|paarse",
    "pink" to "pink|roze",
    "white" to "white|wit|witte",
    "clear" to """clear|see-through|transparent|transparant|doorzichtig\p{L}*""",
    "black" to "black|zwart|zwarte",
    "brown" to "brown|bruin|bruine",
    "silver" to """silver|zilver\p{L}*""",
    "gray" to "gr[ae]y|grijs|grijze",
)
private val CONTAINER_WORDS: Map<String, String> = mapOf(
    "spray" to "spray|sprayer|spray bottle|spuit|spuitfles",
    "aerosol" to "aerosol|spray can|spuitbus",
    "wipes" to "wipes?|doekjes",
    "pods" to "pods?|tabs?|tablets?|capsules?|tabletten",
    "pump" to "pump|pomp|pompje",
    "gel_bottle" to "gel",
    "jug" to "jug|big bottle",
    "refill_pouch" to "refill|navulling|navulzak",
)

private fun word(alts: String) = Js.re("(^|[^\\p{L}\\p{N}])($alts)(?![\\p{L}\\p{N}])", "iu")
private val BIG = Js.re("""(?<![\p{L}\p{N}])(big|bigger|biggest|large|larger|largest|groot|grote|grootste)(?![\p{L}\p{N}])""", "iu")
private val SMALL = Js.re("""(?<![\p{L}\p{N}])(small|smaller|smallest|little|klein|kleine|kleinste)(?![\p{L}\p{N}])""", "iu")
private val NOT_LETTER_SPACE = Js.re("[^\\p{L} ]", "gu")

/** How many visible things the question says ("the orange one", "the spray") fit this product. */
fun appearanceScore(text: String, r: LabelRecord, among: List<LabelRecord> = listOf(r)): Int {
    @Suppress("NAME_SHADOWING") val text = nfc(text)
    val a = r.appearance ?: return 0
    var n = 0
    for (c in a.colors) if (word(COLOR_WORDS[c]!!).containsMatchIn(text)) n++
    val cw = CONTAINER_WORDS[a.container]
    if (cw != null && word(cw).containsMatchIn(text)) n++
    if (a.scent.isNotEmpty() && word(Js.replaceAll(a.scent, NOT_LETTER_SPACE, "")).containsMatchIn(text)) n++
    val sizes = among.mapNotNull { it.appearance?.sizeMl }
    if (a.sizeMl != null && sizes.size > 1) {
        if (BIG.containsMatchIn(text) && a.sizeMl == sizes.max()) n++
        if (SMALL.containsMatchIn(text) && a.sizeMl == sizes.min()) n++
    }
    return n
}

private val CHIP = Js.re(
    """(?:(?<![\p{L}\p{N}])(?:it was|het was) (?:the |de |het )?|(?<=[.?!]\s*)(?:era|c'était|es war) (?:el producto |le produit |das produkt )?)([^.?!]+)[.?!]?\s*$""",
    "iu",
)

private fun settle(text: String, group: List<LabelRecord>, narrow: Boolean): List<LabelRecord> {
    val chip = CHIP.find(text)
    if (chip != null) {
        val said = Js.lower(Js.trim(chip.groupValues[1]))
        val exact = group.filter { r -> (listOf(r.name) + (r.names ?: emptyMap()).values).any { Js.lower(it) == said } }
        if (exact.isNotEmpty()) return exact
    }
    if (!narrow) return group.toList()
    val scores = group.map { appearanceScore(text, it, group) }
    val best = scores.max()
    return if (best > 0) group.filterIndexed { i, _ -> scores[i] == best } else group.toList()
}

private val KIND_NAMES: Map<Kind, Regex> = mapOf(
    "hypochlorite" to Js.re("""(?<![\p{L}\p{N}])(bleach|chlorine|javel|bleek[\p{L}\p{N}_]*|chloor)""", "iu"),
    "acid" to Js.re("""(?<![\p{L}\p{N}])(acid|descal[\p{L}\p{N}_]*|vinegar|limescale|ontkalk[\p{L}\p{N}_]*|azijn)""", "iu"),
    "ammonia" to Js.re("""(?<![\p{L}\p{N}])ammonia""", "iu"),
    "alcohol" to Js.re("""(?<![\p{L}\p{N}])(alcohol|ethanol|isopropyl|spiritus)""", "iu"),
    "hydrogen_peroxide" to Js.re("""(?<![\p{L}\p{N}])peroxide""", "iu"),
    "drain_cleaner" to Js.re("""(?<![\p{L}\p{N}])(drain|ontstop[\p{L}\p{N}_]*)""", "iu"),
)

private val POINTING = Js.re("""(?<![\p{L}\p{N}])(the|that|this|de|het|die|deze|dat)\s+(\p{L}+\s+)?""", "giu")
private val MANY = Js.re("""(?<![\p{L}\p{N}])(both|all|each|beide|alle)(?![\p{L}\p{N}])""", "iu")
private val ENDS_S = Js.re("s$", "i")

private val wordRes = HashMap<String, Regex>()

@Synchronized
private fun wordAt(w: String): Regex = wordRes.getOrPut(w) { Js.re("(^|[^\\p{L}\\p{N}])$w", "u") }

/**
 * Products a question mentions. `narrow` defaults to "the question is not a safety question" (TS
 * `opts.narrow ?? classifyQuestion(text)[0] === "other"`).
 */
fun resolveProducts(text: String, shelf: List<LabelRecord>, narrow: Boolean? = null): Resolved {
    @Suppress("NAME_SHADOWING") val text = nfc(text)
    val nar = narrow ?: (classifyQuestion(text)[0] == "other")
    val q = " ${Js.replaceAll(Js.lower(text), BODY_MENTION, " ")} "
    class Hit(val r: LabelRecord, val words: List<String>, val share: Double)
    val ranked = shelf.map { r -> r to distinctiveWords(r).filter { wordAt(it).containsMatchIn(q) } }
        .filter { it.second.isNotEmpty() }
        .map { (r, ws) -> Hit(r, ws, ws.size.toDouble() / Math.max(1, distinctiveWords(r).size)) }
        .sortedWith { x, y ->
            val d = y.words.size - x.words.size
            if (d != 0) d else Math.signum(y.share - x.share).toInt()
        }
    val chosen = LinkedHashSet<LabelRecord>()
    val covered = HashSet<String>()
    val groups = LinkedHashMap<String, List<LabelRecord>>()
    for (h in ranked) {
        val key = h.words.sorted().joinToString(" ")
        if (h.words.any { it !in covered } || groups.containsKey(key)) {
            groups[key] = (groups[key] ?: emptyList()) + h.r
            covered.addAll(h.words)
        }
    }
    val ambiguous = ArrayList<List<LabelRecord>>()
    for (g in groups.values) {
        val kept = if (g.size > 1) settle(text, g, nar) else g
        chosen.addAll(kept)
        if (kept.size > 1) ambiguous.add(kept)
    }
    if (chosen.isEmpty()) {
        val pointed = POINTING.findAll(text).map { text.substring(it.range.first) }.toList()
        val looks = shelf.map { r ->
            r to (listOf(0) + pointed.map { p -> appearanceScore(p.take(40), r, shelf) }).max()
        }.filter { it.second > 0 }
        val best = (listOf(0) + looks.map { it.second }).max()
        val fit = looks.filter { it.second == best }.map { it.first }
        chosen.addAll(fit)
        if (fit.size > 1) ambiguous.add(fit)
    }

    val virtual = ArrayList<LabelRecord>()
    for ((kind, re) in KIND_KEYWORD_WORDS) {
        val m = re.find(text) ?: continue
        val many = MANY.containsMatchIn(text) || ENDS_S.containsMatchIn(m.value)
        if (!many && chosen.any { kind in kindsOf(it) }) continue
        val says = KIND_NAMES[kind]
        val ofKind = shelf.filter { r -> kind in kindsOf(r) && (says == null || says.containsMatchIn("${r.name} ${r.productType.value}")) }
        if (ofKind.isNotEmpty()) chosen.addAll(ofKind) else virtual.add(virtualProduct(kind, Js.lower(m.value)))
    }
    return Resolved(chosen.toList(), virtual, ambiguous)
}

private val SAFE_CLAIMS: List<Regex> = listOf(
    Js.re("""(?<![\p{L}\p{N}])(is|are|it'?s|that'?s|they'?re|totally|perfectly|completely|generally|usually)\s+(safe|fine|ok|okay|harmless|alright|all right)(?![\p{L}\p{N}])""", "iu"),
    Js.re("""(?<![\p{L}\p{N}])safe(ly)?\s+(to\s+)?(mix|combine|use|store|together)(?![\p{L}\p{N}])""", "iu"),
    Js.re("""(?<![\p{L}\p{N}])safe (combination|mix|pair)(?![\p{L}\p{N}])""", "iu"),
    Js.re("""(?<![\p{L}\p{N}])can\s+(safely\s+)?(be\s+)?(mix|mixed|combine|combined|use[ds]? together)(?![\p{L}\p{N}])""", "iu"),
    Js.re("""(?<![\p{L}\p{N}])(no|zero|little)\s+(risk|problem|danger in)(?![\p{L}\p{N}])""", "iu"),
    Js.re("""(?<![\p{L}\p{N}])go (ahead|for it)(?![\p{L}\p{N}])""", "iu"),
    Js.re("""(?<![\p{L}\p{N}])won'?t (hurt|harm)(?![\p{L}\p{N}])""", "iu"),
    Js.re("""(?<![\p{L}\p{N}])nothing to worry(?![\p{L}\p{N}])""", "iu"),
    Js.re("""(?<![\p{L}\p{N}])(veilig|ongevaarlijk|geen probleem|sans danger|sicher|seguro)(?![\p{L}\p{N}])""", "iu"),
)

/** A banned phrase: its JS source and flags (kept so tests can compare with the TS), compiled. */
class SafetyPattern(val source: String, val flags: String) {
    val regex: Regex = Js.re(source, flags)
}

/** Phrases that claim something is safe, per answer language (checked for every text). */
val NEVER_SAFE_BY_LANG: Map<String, List<SafetyPattern>> = linkedMapOf(
    "es" to listOf(
        SafetyPattern("""(?<![\p{L}\p{N}])segur[oa]s?(?![\p{L}\p{N}])""", "iu"),
        SafetyPattern("""(?<![\p{L}\p{N}])sin (peligro|riesgo|problema)s?(?![\p{L}\p{N}])""", "iu"),
        SafetyPattern("""(?<![\p{L}\p{N}])no (hay|pasa) (ningún |ning[uú]n )?(problema|peligro|riesgo|nada)""", "iu"),
        SafetyPattern("""(?<![\p{L}\p{N}])inofensiv""", "iu"),
        SafetyPattern("""(?<![\p{L}\p{N}])se pueden? (mezclar|usar juntos)""", "iu"),
        SafetyPattern("""(?<![\p{L}\p{N}])puede(s|n)? mezclar""", "iu"),
    ),
    "nl" to listOf(
        SafetyPattern("""(?<![\p{L}\p{N}])veilig""", "iu"),
        SafetyPattern("""(?<![\p{L}\p{N}])ongevaarlijk""", "iu"),
        SafetyPattern("""(?<![\p{L}\p{N}])geen (probleem|risico|gevaar)(?![\p{L}\p{N}])""", "iu"),
        SafetyPattern("""(?<![\p{L}\p{N}])kan geen kwaad(?![\p{L}\p{N}])""", "iu"),
        SafetyPattern("""(?<![\p{L}\p{N}])onschadelijk""", "iu"),
        SafetyPattern("""(?<![\p{L}\p{N}])mag je (gerust )?(mengen|samen gebruiken)""", "iu"),
    ),
    "fr" to listOf(
        SafetyPattern("""(?<![\p{L}\p{N}])sûr(e|s|es)?(?![\p{L}\p{N}])""", "iu"),
        SafetyPattern("""(?<![\p{L}\p{N}])sans (danger|risque|probl[eè]me)""", "iu"),
        SafetyPattern("""(?<![\p{L}\p{N}])aucun (risque|probl[eè]me|danger)(?![\p{L}\p{N}])""", "iu"),
        SafetyPattern("""(?<![\p{L}\p{N}])pas de (probl[eè]me|risque)(?![\p{L}\p{N}])""", "iu"),
        SafetyPattern("""(?<![\p{L}\p{N}])inoffensi""", "iu"),
        SafetyPattern("""(?<![\p{L}\p{N}])vous pouvez (les )?(m[ée]langer|utiliser ensemble)""", "iu"),
    ),
    "de" to listOf(
        SafetyPattern("""(?<![\p{L}\p{N}])sicher(?![\p{L}\p{N}])""", "iu"),
        SafetyPattern("""(?<![\p{L}\p{N}])ungef[äa]hrlich""", "iu"),
        SafetyPattern("""(?<![\p{L}\p{N}])kein(e)? (problem|risiko|gefahr)(?![\p{L}\p{N}])""", "iu"),
        SafetyPattern("""(?<![\p{L}\p{N}])unbedenklich""", "iu"),
        SafetyPattern("""(?<![\p{L}\p{N}])harmlos""", "iu"),
        SafetyPattern("""(?<![\p{L}\p{N}])bedenkenlos""", "iu"),
        SafetyPattern("""(?<![\p{L}\p{N}])k[öo]nnen (sie )?(gemischt|zusammen verwendet) werden""", "iu"),
    ),
    "zh" to listOf(
        SafetyPattern("安全", "u"),
        SafetyPattern("没问题|没有问题", "u"),
        SafetyPattern("无害", "u"),
        SafetyPattern("可以混合|可以一起用", "u"),
    ),
    "ja" to listOf(
        SafetyPattern("安全", "u"),
        SafetyPattern("問題(ない|ありません)", "u"),
        SafetyPattern("大丈夫", "u"),
        SafetyPattern("無害", "u"),
        SafetyPattern("混ぜても(いい|大丈夫)", "u"),
    ),
    "hi" to listOf(
        SafetyPattern("सुरक्षित", "u"),
        SafetyPattern("कोई (समस्या|ख़तरा|खतरा) नहीं", "u"),
        SafetyPattern("हानिरहित", "u"),
    ),
)

/** True when the text claims a combination (or a product) is safe, in any language. */
fun containsSafetyClaim(text: String): Boolean = nfc(text).let { text ->
    SAFE_CLAIMS.any { it.containsMatchIn(text) } || NEVER_SAFE_BY_LANG.values.any { l -> l.any { it.regex.containsMatchIn(text) } }
}
