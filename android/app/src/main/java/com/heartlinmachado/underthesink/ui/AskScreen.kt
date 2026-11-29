package com.heartlinmachado.underthesink.ui

import android.Manifest
import android.app.Activity
import android.content.pm.PackageManager
import android.view.WindowManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.snapshots.SnapshotStateList
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.heartlinmachado.underthesink.R
import com.heartlinmachado.underthesink.Services
import com.heartlinmachado.underthesink.ai.DeviceState
import com.heartlinmachado.underthesink.core.ANSWER_LANGS
import com.heartlinmachado.underthesink.core.AskAnswer
import com.heartlinmachado.underthesink.core.LOCALES
import com.heartlinmachado.underthesink.core.chooseLanguage
import com.heartlinmachado.underthesink.core.fill
import com.heartlinmachado.underthesink.core.localizeAnswer
import com.heartlinmachado.underthesink.core.nameIn
import com.heartlinmachado.underthesink.core.suggestions
import com.heartlinmachado.underthesink.core.virtualName
import com.heartlinmachado.underthesink.data.ShelfItem
import kotlinx.coroutines.launch

/** One answer, with the selection it was asked about (an answer is current only for that selection). */
data class Asked(val answer: AskAnswer, val askedWith: Set<String>, val label: String, val key: Int)

fun isCurrent(askedWith: Set<String>, selected: Set<String>) = askedWith == selected

/** An answer about products no longer on the shelf is dropped. */
fun stillOnShelf(a: AskAnswer, ids: Set<String>) = a.productIds.all { it.startsWith("virtual:") || it in ids }

/** "chlorine bleach + toilet bowl cleaner", or the question when no product was involved. */
fun earlierLabel(a: AskAnswer, names: Map<String, String>): String {
    val products = a.productIds.map { names[it] ?: virtualName(it, a.question) }
    return if (products.isNotEmpty()) products.joinToString(" + ") else "“${a.question}”"
}

/** Keeps the screen on while the Ask screen is open: Gemini Nano only runs in the foreground. */
@Composable
private fun KeepScreenOn() {
    val activity = LocalContext.current as? Activity ?: return
    DisposableEffect(activity) {
        activity.window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        onDispose { activity.window.clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON) }
    }
}

@Composable
fun AskScreen(
    services: Services,
    items: List<ShelfItem>,
    selected: Set<String>,
    lang: String,
    onLang: (String) -> Unit,
    onClearSelection: () -> Unit,
    openPhotos: (List<String>, String) -> Unit,
    /** Kept by the caller, so answers survive a trip to the shelf (they become "Earlier" rows). */
    answers: SnapshotStateList<Asked> = remember { mutableStateListOf() },
) {
    KeepScreenOn()
    val scope = rememberCoroutineScope()
    val ctx = LocalContext.current
    val keyboard = LocalSoftwareKeyboardController.current
    val focus = LocalFocusManager.current
    val device by services.device.state.collectAsState()
    // Pre-warm: load Nano as soon as Ask opens, so the first question doesn't pay for it.
    LaunchedEffect(Unit) { services.device.refresh(warm = true) }
    val ui = LOCALES.getValue(lang).ui
    var nextKey by remember { mutableIntStateOf((answers.maxOfOrNull { it.key } ?: -1) + 1) }
    var text by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf<String?>(null) }
    var menu by remember { mutableStateOf(false) }
    var listening by remember { mutableStateOf(false) }
    var toldPhoneSpeech by remember { mutableStateOf(false) }
    val open = remember { mutableStateListOf<Int>() }
    val listState = rememberLazyListState()

    val shelf = items.map { it.record }
    val ids = shelf.map { it.id }.toSet()
    fun namesIn(l: String) = shelf.associate { it.id to nameIn(it, l) }
    val fronts = items.associate { it.record.id to it.front }
    val backs = items.associate { it.record.id to it.backs }
    val picked = items.filter { it.record.id in selected }
    val ideas = suggestions(shelf, picked.map { it.record }, lang)

    fun send(q: String, spoken: Boolean = false, forced: String? = null) {
        val question = q.trim()
        if (question.isEmpty() || busy) return
        busy = true
        text = ""
        // The answer is what to look at now: close the keyboard and let go of the question box.
        keyboard?.hide()
        focus.clearFocus()
        if (!spoken) status = null
        scope.launch {
            try {
                val choice = if (forced != null) null else chooseLanguage(question, lang)
                var answerLang = forced ?: choice!!.lang
                if (spoken && choice != null) {
                    answerLang = if (choice.sure) choice.lang else lang
                    if (answerLang != lang) status = fill(LOCALES.getValue(answerLang).ui.switched, mapOf("language" to LOCALES.getValue(answerLang).ui.name))
                }
                if (answerLang != lang) onLang(answerLang)
                // Printed lines in another language: get the on-device translator ready (never blocks).
                services.translator?.let { t ->
                    val pairs = shelf.map { it.language.lowercase().split('-', '_').first() to answerLang }.filter { it.first != it.second }.toSet()
                    scope.launch { runCatching { t.prepare(pairs) } }
                }
                val raw = services.ask(question, shelf, selected.toList()).answer
                val byName = shelf.associate { it.name to nameIn(it, answerLang) }
                val answer = localizeAnswer(raw, answerLang, byName).answer
                answers.add(0, Asked(answer, selected, earlierLabel(answer, namesIn(answerLang)), ++nextKey))
                listState.animateScrollToItem(0)
            } finally {
                busy = false
            }
        }
    }

    val ears = services.ears
    fun listen() {
        val e = ears ?: return
        if (listening) { e.stop(); return }
        status = null
        e.onDevice(lang) { onDevice ->
            if (!onDevice && !toldPhoneSpeech) {
                toldPhoneSpeech = true
                status = androidWords(lang).phoneSpeech
            }
            listening = true
            e.listen(lang, onDevice, { text = it }) { heard ->
                listening = false
                if (heard.isNotBlank()) send(heard, spoken = true)
            }
        }
    }
    val askMic = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { ok -> if (ok) listen() }

    Column(Modifier.fillMaxSize().imePadding()) {
        LazyColumn(
            Modifier.weight(1f).fillMaxWidth().testTag("answers"),
            state = listState,
            contentPadding = androidx.compose.foundation.layout.PaddingValues(Sink.s4),
            verticalArrangement = Arrangement.spacedBy(Sink.s4),
        ) {
            item {
                Column(verticalArrangement = Arrangement.spacedBy(Sink.s2)) {
                    Text(ui.askTitle, style = Sink.h1, modifier = Modifier.semantics { heading() })
                    DeviceLine(device, ui, androidWords(lang)) { scope.launch { services.device.download() } }
                }
            }
            if (picked.isNotEmpty()) item {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Sink.s2)) {
                    Row(Modifier.weight(1f).horizontalScroll(rememberScrollState()).semantics { contentDescription = ui.askingAbout }, horizontalArrangement = Arrangement.spacedBy(Sink.s2)) {
                        picked.forEach { i ->
                            Surface(shape = RoundedCornerShape(24.dp), color = Sink.accentWash) {
                                Row(Modifier.padding(end = Sink.s3), verticalAlignment = Alignment.CenterVertically) {
                                    Box(Modifier.size(40.dp).clip(CircleShape)) { if (i.front != null) SavedPhoto(i.front, Modifier.matchParentSize(), maxEdge = 120) else ProductShape(Modifier.matchParentSize()) }
                                    Text(nameIn(i.record, lang), style = Sink.small.copy(color = Sink.ink), modifier = Modifier.padding(start = Sink.s2))
                                }
                            }
                        }
                    }
                    Ghost(ui.clear, onClearSelection)
                }
            }
            val shown = answers.filter { stillOnShelf(it.answer, ids) }
            if (shown.isEmpty()) item { Text(ui.hint, style = Sink.body.copy(color = Sink.muted)) }
            items(shown, key = { it.key }) { a ->
                val context = CardContext(
                    a.answer.lang ?: "en",
                    services.translator,
                    { id -> namesIn(a.answer.lang ?: "en")[id] ?: virtualName(id, a.answer.question) },
                    { id -> fronts[id] },
                    { id -> backs[id].orEmpty() },
                    openPhotos,
                )
                val card = @Composable {
                    AnswerCard(a.answer, context, services.speaker) { name ->
                        val l = a.answer.lang ?: "en"
                        send("${a.answer.question} ${fill(LOCALES.getValue(l).ui.itWas, mapOf("name" to name))}", forced = l)
                    }
                }
                // An answer for a different selection is never shown as if it were current: it
                // collapses into a dimmed, labelled row and opens only on request.
                if (isCurrent(a.askedWith, selected)) card()
                else Column(verticalArrangement = Arrangement.spacedBy(Sink.s2)) {
                    val isOpen = a.key in open
                    EarlierRow(fill(ui.earlier, mapOf("label" to a.label)), isOpen) { if (isOpen) open.remove(a.key) else open.add(a.key) }
                    if (isOpen) card()
                }
            }
            // Suggested questions: in the list, not the dock, so the dock stays small at any text size.
            if (ideas.isNotEmpty()) item(key = "ideas") {
                Column(Modifier.semantics { contentDescription = ui.suggested }, verticalArrangement = Arrangement.spacedBy(Sink.s2)) {
                    ideas.forEach { s ->
                        OutlinedButton(
                            onClick = { send(s) },
                            enabled = !busy,
                            shape = RoundedCornerShape(24.dp),
                            border = BorderStroke(1.dp, Sink.rule),
                            modifier = Modifier.fillMaxWidth().defaultMinSize(minHeight = Sink.target),
                        ) { Text(s, style = Sink.small.copy(color = Sink.ink), modifier = Modifier.fillMaxWidth()) }
                    }
                }
            }
        }
        // The dock: a status line, then the ask bar (language chip, question, mic, send).
        Surface(color = Sink.paper, shadowElevation = 8.dp) {
            Column(Modifier.padding(horizontal = Sink.s3, vertical = Sink.s2), verticalArrangement = Arrangement.spacedBy(Sink.s2)) {
                status?.let { Text(it, style = Sink.small.copy(color = Sink.ink), modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite }) }
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(Sink.s2)) {
                    Box {
                        val chipName = fill(ui.languageChip, mapOf("language" to ui.name))
                        OutlinedButton(
                            onClick = { menu = true },
                            shape = RoundedCornerShape(Sink.rInner),
                            border = BorderStroke(2.dp, Sink.ink),
                            contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = Sink.s2),
                            modifier = Modifier.defaultMinSize(minWidth = Sink.target, minHeight = 56.dp).testTag("langChip")
                                .semantics { contentDescription = chipName },
                        ) { Text("${ui.short} ▾", style = Sink.strong.copy(color = Sink.ink)) }
                        DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                            ANSWER_LANGS.forEach { l ->
                                val u = LOCALES.getValue(l).ui
                                DropdownMenuItem(
                                    text = { Text("${u.short}   ${u.name}", style = if (l == lang) Sink.strong else Sink.body) },
                                    onClick = { menu = false; onLang(l) },
                                    modifier = Modifier.defaultMinSize(minHeight = Sink.target).semantics {
                                        role = Role.RadioButton
                                        this.selected = l == lang
                                    },
                                )
                            }
                        }
                    }
                    OutlinedTextField(
                        value = text,
                        onValueChange = { text = it },
                        modifier = Modifier.weight(1f).defaultMinSize(minHeight = 56.dp).testTag("question"),
                        placeholder = { Text(ui.placeholder, style = Sink.body.copy(color = Sink.muted), maxLines = 1, overflow = androidx.compose.ui.text.style.TextOverflow.Ellipsis) },
                        textStyle = Sink.body,
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Send),
                        keyboardActions = KeyboardActions(onSend = { send(text) }),
                        shape = RoundedCornerShape(Sink.rInner),
                        colors = OutlinedTextFieldDefaults.colors(focusedBorderColor = Sink.accent, unfocusedBorderColor = Sink.ink),
                        singleLine = false,
                        maxLines = 4,
                    )
                    if (ears != null && ears.available()) {
                        val micLabel = if (listening) ui.stopListening else ui.speak
                        OutlinedButton(
                            onClick = {
                                if (ContextCompat.checkSelfPermission(ctx, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) listen()
                                else askMic.launch(Manifest.permission.RECORD_AUDIO)
                            },
                            shape = RoundedCornerShape(Sink.rInner),
                            border = BorderStroke(2.dp, Sink.accent),
                            contentPadding = androidx.compose.foundation.layout.PaddingValues(0.dp),
                            modifier = Modifier.size(56.dp).testTag("mic").semantics {
                                contentDescription = micLabel
                                stateDescription = if (listening) ui.listening else ""
                            },
                            colors = androidx.compose.material3.ButtonDefaults.outlinedButtonColors(containerColor = if (listening) Sink.accent else Color.Transparent),
                        ) { Icon(painterResource(R.drawable.ic_mic), null, Modifier.size(26.dp), tint = if (listening) Sink.accentInk else Sink.accent) }
                    }
                    androidx.compose.material3.Button(
                        onClick = { send(text) },
                        enabled = !busy && text.isNotBlank(),
                        shape = RoundedCornerShape(Sink.rInner),
                        contentPadding = androidx.compose.foundation.layout.PaddingValues(0.dp),
                        modifier = Modifier.size(56.dp).testTag("send").semantics { contentDescription = if (busy) ui.checking else ui.ask },
                        colors = androidx.compose.material3.ButtonDefaults.buttonColors(containerColor = Sink.accent),
                    ) { Icon(painterResource(R.drawable.ic_send), null, Modifier.size(26.dp), tint = Sink.accentInk) }
                }
                if (busy) Text(ui.checking, style = Sink.small, modifier = Modifier.semantics { liveRegion = LiveRegionMode.Polite })
            }
        }
    }
}

@Composable
private fun DeviceLine(state: DeviceState, ui: com.heartlinmachado.underthesink.core.UiStrings, words: AndroidWords, onDownload: () -> Unit) {
    when (state) {
        DeviceState.DOWNLOADABLE -> Row(verticalAlignment = Alignment.CenterVertically) {
            Text(words.deviceDownloadable, style = Sink.small, modifier = Modifier.weight(1f, fill = false))
            Ghost(ui.deviceGet, onDownload)
        }
        DeviceState.DOWNLOADING -> Text(ui.deviceDownloading, style = Sink.small)
        DeviceState.READY -> Text(ui.deviceReady, style = Sink.small)
        DeviceState.WARMING -> Text(ui.warming, style = Sink.small)
        else -> {}
    }
}
