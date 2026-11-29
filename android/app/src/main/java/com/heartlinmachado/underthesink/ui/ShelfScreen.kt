package com.heartlinmachado.underthesink.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.GridItemSpan
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import com.heartlinmachado.underthesink.R
import com.heartlinmachado.underthesink.core.displayName
import com.heartlinmachado.underthesink.core.hazardBadge
import com.heartlinmachado.underthesink.core.safetyStrings
import com.heartlinmachado.underthesink.data.ShelfItem

/**
 * One product card. Selected and keyboard/switch focus look different: selected is a thick blue
 * frame, a blue wash and a check; focus is a dark outer ring. Long-press opens the same menu as ⋯.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
private fun Tile(item: ShelfItem, selected: Boolean, lang: String, onToggle: () -> Unit, onRemove: () -> Unit) {
    val r = item.record
    var menu by remember { mutableStateOf(false) }
    var focused by remember { mutableStateOf(false) }
    val shown = displayName(r.name)
    val shape = RoundedCornerShape(Sink.rCard)
    Box(
        Modifier
            .border(if (focused) 3.dp else 0.dp, if (focused) Sink.ink else Color.Transparent, RoundedCornerShape(Sink.rCard + 4.dp))
            .padding(4.dp),
    ) {
        Surface(
            shape = shape,
            color = if (selected) Sink.accentWash else Sink.paper,
            border = BorderStroke(if (selected) 3.dp else 1.dp, if (selected) Sink.accent else Sink.rule),
            shadowElevation = 1.dp,
            modifier = Modifier.fillMaxWidth(),
        ) {
            Column(
                Modifier
                    .onFocusChanged { focused = it.isFocused }
                    .combinedClickable(role = Role.Checkbox, onClick = onToggle, onLongClick = { menu = true })
                    .semantics(mergeDescendants = true) {
                        contentDescription = r.name
                        this.selected = selected
                        stateDescription = if (selected) "Selected" else "Not selected"
                    }
                    .padding(Sink.s2),
                verticalArrangement = Arrangement.spacedBy(Sink.s2),
            ) {
                Box(Modifier.fillMaxWidth().aspectRatio(1f).clip(RoundedCornerShape(Sink.rInner))) {
                    if (item.front != null) SavedPhoto(item.front, Modifier.matchParentSize(), maxEdge = 400) else ProductShape(Modifier.matchParentSize())
                    if (selected) Box(
                        Modifier.align(Alignment.TopStart).padding(Sink.s2).size(36.dp).clip(CircleShape).background(Sink.accent),
                        contentAlignment = Alignment.Center,
                    ) { Icon(painterResource(R.drawable.ic_check), null, Modifier.size(22.dp), tint = Color.White) }
                }
                Text(shown, style = Sink.strong, modifier = Modifier.padding(horizontal = Sink.s1))
                hazardBadge(r)?.let { Box(Modifier.padding(horizontal = Sink.s1, vertical = Sink.s1)) { Badge(it, safetyStrings(lang)) } }
            }
        }
        Box(Modifier.align(Alignment.TopEnd).padding(Sink.s2)) {
            IconButton(
                onClick = { menu = true },
                modifier = Modifier.size(Sink.target).clip(CircleShape).background(Sink.paper.copy(alpha = 0.92f)).semantics { contentDescription = "More for ${r.name}" },
            ) { Icon(painterResource(R.drawable.ic_more), null, tint = Sink.ink) }
            DropdownMenu(expanded = menu, onDismissRequest = { menu = false }) {
                DropdownMenuItem(
                    text = { Text("Remove", style = Sink.body) },
                    onClick = { menu = false; onRemove() },
                    modifier = Modifier.semantics { contentDescription = "Remove ${r.name}" },
                )
                DropdownMenuItem(text = { Text("Cancel", style = Sink.body) }, onClick = { menu = false })
            }
        }
    }
}

@Composable
fun EmptyShelf(samples: List<Pair<String, String>>, onAdd: () -> Unit, onSample: (String) -> Unit) {
    Column(
        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(Sink.s5),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(Sink.s4),
    ) {
        Image(painterResource(R.drawable.ic_mark), null, Modifier.size(72.dp))
        Text("Your cleaning shelf is empty", style = Sink.h1, textAlign = TextAlign.Center, modifier = Modifier.semantics { heading() })
        Text(
            "Take two photos of each product: the front and the back label. I read each label once, then answer from what's printed on it.",
            style = Sink.body, textAlign = TextAlign.Center,
        )
        Primary("Add a product", onAdd, Modifier.fillMaxWidth())
        if (samples.isNotEmpty()) {
            Text("Or try a sample shelf", style = Sink.h3, modifier = Modifier.semantics { heading() })
            samples.forEach { (id, name) -> Secondary(name, { onSample(id) }, Modifier.fillMaxWidth()) }
        }
    }
}

@Composable
fun ShelfScreen(
    items: List<ShelfItem>,
    selected: Set<String>,
    samples: List<Pair<String, String>>,
    onToggle: (String) -> Unit,
    onAdd: () -> Unit,
    onAsk: () -> Unit,
    onSample: (String) -> Unit,
    onRemove: (String) -> Unit,
    /** The answer language: the badge's word under the printed one. */
    lang: String = "en",
) {
    if (items.isEmpty()) return EmptyShelf(samples, onAdd, onSample)
    val n = selected.size
    Column(Modifier.fillMaxSize()) {
        LazyVerticalGrid(
            GridCells.Adaptive(160.dp),
            Modifier.weight(1f).testTag("shelf"),
            contentPadding = PaddingValues(Sink.s3),
            verticalArrangement = Arrangement.spacedBy(Sink.s2),
            horizontalArrangement = Arrangement.spacedBy(Sink.s2),
        ) {
            item(span = { GridItemSpan(maxLineSpan) }) {
                Column(Modifier.padding(Sink.s1), verticalArrangement = Arrangement.spacedBy(Sink.s2)) {
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Column(Modifier.weight(1f)) {
                            Text("Your cleaning shelf", style = Sink.h1, modifier = Modifier.semantics { heading() })
                            Text("${items.size} products, saved on this phone", style = Sink.small)
                        }
                    }
                    Secondary("+ Add a product", onAdd)
                    Text(if (n > 0) "$n selected. Tap a product to add or remove it." else "Select products to ask about them together.", style = Sink.small)
                }
            }
            items(items, key = { it.record.id }) { i ->
                Tile(i, i.record.id in selected, lang, { onToggle(i.record.id) }, { onRemove(i.record.id) })
            }
        }
        Surface(color = Sink.paper, shadowElevation = 8.dp) {
            Primary(if (n > 0) "Ask about these ($n)" else "Ask about your shelf", onAsk, Modifier.fillMaxWidth().padding(Sink.s3).testTag("askAbout"))
        }
    }
}
