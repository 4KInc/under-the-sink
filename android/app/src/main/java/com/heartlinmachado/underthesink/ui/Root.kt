package com.heartlinmachado.underthesink.ui

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.heartlinmachado.underthesink.R
import com.heartlinmachado.underthesink.Services
import com.heartlinmachado.underthesink.core.safetyStrings
import com.heartlinmachado.underthesink.core.startLanguage

private enum class Screen { SHELF, ADD, ASK }

/** The whole app, given its services (real ones in MainActivity, fakes in tests). */
@Composable
fun SinkRoot(services: Services) {
    val items by services.store.items.collectAsState()
    val samples = remember { services.samples() }
    var screen by rememberSaveable { mutableStateOf(Screen.SHELF) }
    var selected by rememberSaveable { mutableStateOf(setOf<String>()) }
    var lang by rememberSaveable { mutableStateOf(startLanguage(services.languages)) }
    var viewing by remember { mutableStateOf<Pair<List<String>, String>?>(null) }
    var sampleMenu by remember { mutableStateOf(false) }
    val answers = remember { mutableStateListOf<Asked>() }
    val sampleList = samples.map { it.id to it.name }
    fun useSample(id: String) {
        val s = samples.firstOrNull { it.id == id } ?: return
        services.store.set(s.items)
        selected = emptySet()
        answers.clear()
        screen = Screen.SHELF
    }
    BackHandler(enabled = viewing != null || screen != Screen.SHELF) {
        if (viewing != null) viewing = null else screen = Screen.SHELF
    }
    // Selections only name products still on the shelf.
    val ids = items.map { it.record.id }.toSet()
    if (!ids.containsAll(selected)) selected = selected.intersect(ids)

    SinkTheme {
        Box(Modifier.fillMaxSize().background(Sink.ground).windowInsetsPadding(WindowInsets.safeDrawing)) {
            Column(Modifier.fillMaxSize()) {
                Row(Modifier.fillMaxWidth().padding(horizontal = Sink.s4, vertical = Sink.s2), verticalAlignment = Alignment.CenterVertically) {
                    Image(painterResource(R.drawable.ic_mark), null, Modifier.size(36.dp))
                    Text("Under the Sink", style = Sink.h2, modifier = Modifier.padding(start = Sink.s2).weight(1f).semantics { heading() })
                    if (items.isNotEmpty() && sampleList.isNotEmpty()) Box {
                        Secondary("Samples ▾", { sampleMenu = true })
                        DropdownMenu(expanded = sampleMenu, onDismissRequest = { sampleMenu = false }) {
                            sampleList.forEach { (id, name) ->
                                DropdownMenuItem(text = { Text(name, style = Sink.body) }, onClick = { sampleMenu = false; useSample(id) }, modifier = Modifier.defaultMinSize(minHeight = Sink.target))
                            }
                        }
                    }
                }
                if (items.isNotEmpty() && screen != Screen.ADD) Tabs(screen == Screen.ASK) { screen = if (it) Screen.ASK else Screen.SHELF }
                Box(Modifier.weight(1f)) {
                    when {
                        screen == Screen.ADD -> AddScreen(services, onDone = { screen = Screen.SHELF }, onCancel = { screen = Screen.SHELF })
                        screen == Screen.ASK && items.isNotEmpty() -> AskScreen(
                            services, items, selected, lang, { lang = it }, { selected = emptySet() },
                            { urls, title -> viewing = urls to title }, answers,
                        )
                        else -> ShelfScreen(
                            items, selected, sampleList,
                            onToggle = { id -> selected = if (id in selected) selected - id else selected + id },
                            onAdd = { screen = Screen.ADD },
                            onAsk = { screen = Screen.ASK },
                            onSample = ::useSample,
                            onRemove = { id -> services.store.remove(id); selected = selected - id },
                            lang = lang,
                        )
                    }
                }
                Text(
                    safetyStrings(lang).disclaimer,
                    style = Sink.small,
                    modifier = Modifier.fillMaxWidth().background(Sink.ground).padding(horizontal = Sink.s4, vertical = Sink.s2).testTag("disclaimer"),
                )
            }
            viewing?.let { (urls, title) -> PhotoViewer(urls, title) { viewing = null } }
        }
    }
}

@Composable
private fun Tabs(ask: Boolean, onPick: (Boolean) -> Unit) {
    Row(
        Modifier.fillMaxWidth().padding(horizontal = Sink.s4).clip(RoundedCornerShape(28.dp)).background(Sink.sunk).padding(4.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
    ) {
        listOf(false to "Shelf", true to "Ask").forEach { (isAsk, label) ->
            val on = ask == isAsk
            Surface(
                onClick = { onPick(isAsk) },
                shape = RoundedCornerShape(24.dp),
                color = if (on) Sink.paper else Color.Transparent,
                shadowElevation = if (on) 1.dp else 0.dp,
                modifier = Modifier.weight(1f).defaultMinSize(minHeight = Sink.target).testTag("tab-$label").semantics {
                    role = Role.Tab
                    selected = on
                },
            ) {
                Box(contentAlignment = Alignment.Center) { Text(label, style = Sink.strong.copy(color = if (on) Sink.ink else Sink.muted), modifier = Modifier.padding(Sink.s2)) }
            }
        }
    }
}

/** The label photos, full screen, with Close. */
@Composable
fun PhotoViewer(urls: List<String>, title: String, onClose: () -> Unit) {
    Column(Modifier.fillMaxSize().background(Color.Black)) {
        Row(Modifier.fillMaxWidth().padding(Sink.s3), verticalAlignment = Alignment.CenterVertically) {
            Text(title, style = Sink.h3.copy(color = Color.White), modifier = Modifier.weight(1f).semantics { heading() })
            Primary("Close", onClose)
        }
        Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(Sink.s3)) {
            urls.forEachIndexed { i, u ->
                SavedPhoto(u, Modifier.fillMaxWidth(), maxEdge = 2000, crop = false, description = "$title, photo ${i + 1} of ${urls.size}")
            }
        }
    }
}
