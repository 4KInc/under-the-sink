// Port of packages/sink-core/src/words.ts and rules.ts: every fixed safety sentence, and the fixed
// chemistry (which hazard kinds must never meet, and spotting a kind named in text).
package com.heartlinmachado.underthesink.core

/** Every fixed sentence the app shows about safety (words.ts). Nothing here says "safe". */
object WORDS {
    const val dontUseTogether = "Don't use these together"
    const val dontMix = "Don't mix them"
    fun cantConfirm(name: String) = "I can't confirm what's in $name."
    fun labelSaysDontMix(name: String) = "The $name label says not to mix it with other products."
    const val noPrintedDanger = "No danger is printed on these labels, but cleaners shouldn't be mixed."
    const val oneThenOther = "Use one, rinse, then the other."
    const val whichProducts = "Which products do you mean?"
    const val nameTwo = "Name two products from your shelf, or add the one you mean."

    const val exposureHeadline = "What the label says to do"
    const val exposureUnknownProduct = "I don't know which product it was. Check its label."
    const val noFirstAidPrinted = "I couldn't find first-aid text on this label. Check the label itself."
    const val firstAidUnsure = "I may not have read all of the first-aid text. Check the label itself."
    const val emergency =
        "If someone swallowed it, is having trouble breathing, or got it in their eyes: call emergency services now (911 / 112)."
    const val poisonControlUS = "Poison Control: 1-800-222-1222"
    const val whichProductWasIt = "Which product was it?"
    const val whichOne = "Which one?"
    const val firstAidNoRouteMatch =
        "The label doesn't say what to do for this exactly. Here is all of its first-aid text."

    const val careHeadline = "Take care with these"
    const val careDangerousPairs = "Never use these together:"
    const val careSignalWords = "These labels carry a danger or warning word:"
    const val careNothingPrinted =
        "No danger or warning word is printed on these labels. Still, use one product at a time and rinse in between."

    const val storeApart = "Keep these apart"
    const val storeNoReaction =
        "Nothing on these labels says they react with each other. Keep each one closed, in its own bottle, out of children's reach."

    const val infoHeadline = "Here's what these labels say"
    const val infoNote = "I only go by what the labels say. Use one product at a time and rinse in between."

    const val onDevice = "Instant · offline-ready"
    const val online = "Answered online"
    const val generalRule = "General rule, not from a label"

    /** The string-valued entries, in TS key order. */
    val strings: Map<String, String> = linkedMapOf(
        "dontUseTogether" to dontUseTogether, "dontMix" to dontMix, "noPrintedDanger" to noPrintedDanger,
        "oneThenOther" to oneThenOther, "whichProducts" to whichProducts, "nameTwo" to nameTwo,
        "exposureHeadline" to exposureHeadline, "exposureUnknownProduct" to exposureUnknownProduct,
        "noFirstAidPrinted" to noFirstAidPrinted, "firstAidUnsure" to firstAidUnsure, "emergency" to emergency,
        "poisonControlUS" to poisonControlUS, "whichProductWasIt" to whichProductWasIt, "whichOne" to whichOne,
        "firstAidNoRouteMatch" to firstAidNoRouteMatch, "careHeadline" to careHeadline,
        "careDangerousPairs" to careDangerousPairs, "careSignalWords" to careSignalWords,
        "careNothingPrinted" to careNothingPrinted, "storeApart" to storeApart, "storeNoReaction" to storeNoReaction,
        "infoHeadline" to infoHeadline, "infoNote" to infoNote, "onDevice" to onDevice, "online" to online,
        "generalRule" to generalRule,
    )
}

/** A hazard class, or "drain_cleaner" (any two drain cleaners are a dangerous pair). */
typealias Kind = String

data class PairRule(val id: String, val a: Kind, val b: Kind, val reason: String)

val DANGEROUS_PAIRS: List<PairRule> = listOf(
    PairRule("bleach+acid", "hypochlorite", "acid", "Bleach and acids together release chlorine gas, which harms your lungs."),
    PairRule("bleach+ammonia", "hypochlorite", "ammonia", "Bleach and ammonia together release chloramine gas, which harms your lungs."),
    PairRule("bleach+alcohol", "hypochlorite", "alcohol", "Bleach and alcohol together can make chloroform and other harmful gases."),
    PairRule(
        "bleach+peroxide", "hypochlorite", "hydrogen_peroxide",
        "Bleach and hydrogen peroxide react strongly with each other and can splash or burn.",
    ),
    PairRule(
        "peroxide+acid", "hydrogen_peroxide", "acid",
        "Hydrogen peroxide and acids such as vinegar together make peracetic acid, which burns skin, eyes and lungs.",
    ),
    PairRule("drain+drain", "drain_cleaner", "drain_cleaner", "Two drain cleaners together can react violently, boil and splash."),
)

val KIND_WORDS: Map<Kind, String> = linkedMapOf(
    "hypochlorite" to "bleach",
    "acid" to "acids",
    "ammonia" to "ammonia",
    "alcohol" to "alcohol",
    "hydrogen_peroxide" to "hydrogen peroxide",
    "quaternary_ammonium" to "disinfectants",
    "solvent" to "solvents",
    "pesticide" to "pesticides",
    "enzyme_or_surfactant" to "detergents",
    "unknown" to "other products",
    "drain_cleaner" to "drain cleaners",
)

/** The record's kinds, in insertion order (classes, then drain_cleaner). */
fun kindsOf(r: LabelRecord): Set<Kind> {
    val k = LinkedHashSet<Kind>(r.hazardClasses.value)
    if (r.isDrainCleaner.value) k.add("drain_cleaner")
    return k
}

/** Unknown class, or the reader wasn't sure of the classes: the safety layer can't confirm. */
fun isUncertain(r: LabelRecord): Boolean =
    "unknown" in r.hazardClasses.value || r.hazardClasses.confidence < LOW_CONFIDENCE

/** Every rule that fires for this pair, in table order. */
fun matchPairRules(a: LabelRecord, b: LabelRecord): List<PairRule> {
    val ka = kindsOf(a)
    val kb = kindsOf(b)
    return DANGEROUS_PAIRS.filter { (it.a in ka && it.b in kb) || (it.b in ka && it.a in kb) }
}

private val NAMED: List<Pair<Kind, Regex>> = listOf(
    "hypochlorite" to Js.re("""(?<![\p{L}\p{N}])(bleach[\p{L}\p{N}_]*|chlorine|hypochlori[\p{L}\p{N}_]*|javel[\p{L}\p{N}_]*|bleek[\p{L}\p{N}_]*|chloor[\p{L}\p{N}_]*|chlore|chlor|lej[ií]a|cloro|bleichmittel|chlorbleiche)(?![\p{L}\p{N}])""", "iu"),
    "acid" to Js.re("""(?<![\p{L}\p{N}])(acids?|acidic|vinegar|zuur|zuren|zure|azijn|acides?|vinaigre|s[äa]uren?|essig|[áa]cidos?|vinagre|descal[\p{L}\p{N}_]*|ontkalk[\p{L}\p{N}_]*|d[ée]tartrant[\p{L}\p{N}_]*|entkalk[\p{L}\p{N}_]*|kalkreiniger|kalkaanslag ?reiniger)(?![\p{L}\p{N}])""", "iu"),
    "ammonia" to Js.re("""(?<![\p{L}\p{N}])(ammonia|ammoniak|ammoniaque|amon[ií]aco|ammonium hydroxide|ammoniumhydroxide)(?![\p{L}\p{N}])""", "iu"),
    "alcohol" to Js.re("""(?<![\p{L}\p{N}])(rubbing alcohol|alcohol|alkohol|spiritus|isopropanol|ethanol)(?![\p{L}\p{N}])""", "iu"),
    "hydrogen_peroxide" to Js.re("""(?<![\p{L}\p{N}])(hydrogen peroxide|peroxide|waterstofperoxide|eau oxyg[ée]n[ée]e|wasserstoffperoxid|per[óo]xido)(?![\p{L}\p{N}])""", "iu"),
    "drain_cleaner" to Js.re("""(?<![\p{L}\p{N}])(drain (cleaners?|openers?)|ontstopp[\p{L}\p{N}_]*|d[ée]boucheur[\p{L}\p{N}_]*|abflussreiniger|destapacaños)(?![\p{L}\p{N}])""", "iu"),
    "enzyme_or_surfactant" to Js.re("""(?<![\p{L}\p{N}])(detergents?)(?![\p{L}\p{N}])""", "iu"),
    "quaternary_ammonium" to Js.re("""(?<![\p{L}\p{N}])(quaternary|quats?)(?![\p{L}\p{N}])""", "iu"),
)

private val GAS_MENTIONS: List<Regex> = listOf(
    Js.re("""\(\s*(chlorine|chloor|chlore|chlor|cloro)\s*\)""", "gi"),
    Js.re("""(?<![\p{L}\p{N}])(chlorine|chloor|chlor|cloro)[\s-]?gas[\p{L}\p{N}_]*""", "giu"),
    Js.re("""(?<![\p{L}\p{N}])(such as|like|zoals|comme|wie|como)\s+(chlorine|chloor|chlore|chlor|cloro)(?![\p{L}\p{N}])""", "giu"),
)

/** Kinds named in text, in table order. */
fun namedKinds(text: String): Set<Kind> {
    @Suppress("NAME_SHADOWING") val text = nfc(text)
    var t = text
    for (re in GAS_MENTIONS) t = Js.replaceAll(t, re, " ")
    val out = LinkedHashSet<Kind>()
    for ((kind, re) in NAMED) if (re.containsMatchIn(t)) out.add(kind)
    return out
}

private val TYPE_WORDS: List<Pair<Regex, Regex>> = listOf(
    Js.re("""(?<![\p{L}\p{N}])toilet ?(bowl )?cleaners?(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])toiletreinig[\p{L}\p{N}_]*|(?<![\p{L}\p{N}])wc-?reinig[\p{L}\p{N}_]*""", "iu") to Js.re("toilet|wc", "i"),
    Js.re("""(?<![\p{L}\p{N}])rust removers?(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])roestverwijder[\p{L}\p{N}_]*""", "iu") to Js.re("rust|roest", "i"),
    Js.re("""(?<![\p{L}\p{N}])oven cleaners?(?![\p{L}\p{N}])|(?<![\p{L}\p{N}])ovenreinig[\p{L}\p{N}_]*""", "iu") to Js.re("oven", "i"),
)

/** True when the text names the other product's own type (by its name or product type). */
fun namesProductType(text: String, other: LabelRecord): Boolean {
    @Suppress("NAME_SHADOWING") val text = nfc(text)
    val otherType = "${other.name} ${other.productType.value}"
    return TYPE_WORDS.any { (re, matches) -> re.containsMatchIn(text) && matches.containsMatchIn(otherType) }
}
