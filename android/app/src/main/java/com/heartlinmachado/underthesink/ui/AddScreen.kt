package com.heartlinmachado.underthesink.ui

import android.Manifest
import android.content.pm.PackageManager
import android.graphics.Bitmap
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.view.LifecycleCameraController
import androidx.camera.view.PreviewView
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLifecycleOwner
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import com.heartlinmachado.underthesink.ScanError
import com.heartlinmachado.underthesink.Services
import com.heartlinmachado.underthesink.core.LabelRecord
import com.heartlinmachado.underthesink.core.duplicateOf
import com.heartlinmachado.underthesink.core.fromRawLabel
import com.heartlinmachado.underthesink.data.Photos
import com.heartlinmachado.underthesink.data.ShelfItem
import java.io.File
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.serialization.json.JsonElement

/** A photo taken or picked: the upright picture and its original bytes. */
class Shot(val bitmap: Bitmap)

private sealed interface Phase {
    data object Shooting : Phase
    data object Reading : Phase
    data class Error(val message: String) : Phase
    data class Duplicate(val item: ShelfItem, val existing: LabelRecord) : Phase
}

private const val READ_SECONDS = 20f

/**
 * Add a product: two guided photos (the front, then the back label) with a frame to line the
 * product up in and "hold it flat, in good light", or pictures from the gallery. Then the label is
 * read once in the cloud (needs the internet) and the product joins the shelf on this phone.
 */
@Composable
fun AddScreen(services: Services, onDone: () -> Unit, onCancel: () -> Unit) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()
    var front by remember { mutableStateOf<Shot?>(null) }
    var back by remember { mutableStateOf<Shot?>(null) }
    var phase by remember { mutableStateOf<Phase>(Phase.Shooting) }
    var camOk by remember { mutableStateOf(ContextCompat.checkSelfPermission(ctx, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) }
    val askCam = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { camOk = it }
    val step = if (front == null) "front" else if (back == null) "back" else "done"
    val take: (Bitmap) -> Unit = { b -> if (front == null) front = Shot(b) else back = Shot(b) }
    val pick = rememberLauncherForActivityResult(ActivityResultContracts.PickVisualMedia()) { uri ->
        if (uri != null) scope.launch {
            val b = withContext(Dispatchers.IO) { runCatching { ctx.contentResolver.openInputStream(uri)!!.use { Photos.upright(it.readBytes()) } }.getOrNull() }
            if (b != null) take(b)
        }
    }

    fun read() {
        val f = front ?: return
        val b = back ?: return
        phase = Phase.Reading
        scope.launch {
            try {
                val id = "p-${java.lang.Long.toString(System.currentTimeMillis(), 36)}"
                val (upload, frontJpeg, backJpeg) = withContext(Dispatchers.Default) {
                    Triple(
                        listOf(Photos.jpeg(f.bitmap, Photos.UPLOAD_EDGE, 90), Photos.jpeg(b.bitmap, Photos.UPLOAD_EDGE, 90)),
                        Photos.jpeg(f.bitmap, Photos.CARD_EDGE, 75),
                        Photos.jpeg(b.bitmap, Photos.LABEL_EDGE, 70),
                    )
                }
                val raw: JsonElement = services.scan(upload)
                val record = fromRawLabel(raw, id)
                val item = ShelfItem(
                    record, raw, emptyMap(),
                    services.store.savePhoto("$id-front.jpg", frontJpeg),
                    listOf(services.store.savePhoto("$id-back-1.jpg", backJpeg)),
                    false,
                )
                val existing = duplicateOf(record, services.store.items.value.map { it.record })
                if (existing != null) phase = Phase.Duplicate(item, existing)
                else { services.store.add(item); onDone() }
            } catch (e: ScanError) {
                phase = Phase.Error(e.message ?: "I couldn't read that label.")
            } catch (e: Exception) {
                phase = Phase.Error("I couldn't read that label. Try again with the back label flat and in focus.")
            }
        }
    }

    Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(Sink.s4), verticalArrangement = Arrangement.spacedBy(Sink.s4)) {
        Text("Add a product", style = Sink.h1, modifier = Modifier.semantics { heading() })
        Text("Two photos: the front, then the back label with the warnings and first aid. Hold it flat, in good light.", style = Sink.body)
        if (step != "done" && phase == Phase.Shooting) {
            val title = if (step == "front") "1 of 2: the front" else "2 of 2: the back label"
            val hint = if (step == "front") "The whole bottle inside the frame." else "Warnings and first aid inside the frame."
            Text(title, style = Sink.h2, modifier = Modifier.semantics { heading(); liveRegion = LiveRegionMode.Polite })
            Text(hint, style = Sink.body)
            if (camOk) CameraBox(onShot = take) else Primary("Allow the camera", { askCam.launch(Manifest.permission.CAMERA) }, Modifier.fillMaxWidth())
            Secondary("Choose a photo instead", { pick.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)) }, Modifier.fillMaxWidth().testTag("gallery"))
        }
        Row(horizontalArrangement = Arrangement.spacedBy(Sink.s3)) {
            Taken("Front", front, Modifier.weight(1f)) { front = null; phase = Phase.Shooting }
            Taken("Back label", back, Modifier.weight(1f)) { back = null; phase = Phase.Shooting }
        }
        when (val p = phase) {
            Phase.Reading -> Reading()
            is Phase.Error -> Surface(shape = RoundedCornerShape(Sink.rInner), color = Sink.dangerWash, border = BorderStroke(2.dp, Sink.danger)) {
                Text(p.message, style = Sink.strong, modifier = Modifier.padding(Sink.s4).semantics { liveRegion = LiveRegionMode.Assertive })
            }
            is Phase.Duplicate -> Surface(shape = RoundedCornerShape(Sink.rCard), color = Sink.paper, border = BorderStroke(2.dp, Sink.accent)) {
                Column(Modifier.padding(Sink.s4).testTag("duplicate"), verticalArrangement = Arrangement.spacedBy(Sink.s3)) {
                    Text("Already on your shelf", style = Sink.h2, modifier = Modifier.semantics { heading(); liveRegion = LiveRegionMode.Polite })
                    Text("This looks like the ${p.existing.name} you added before.", style = Sink.body)
                    Primary("Replace", { services.store.add(p.item, replace = p.existing.id); onDone() }, Modifier.fillMaxWidth())
                    Secondary("Keep both", { services.store.add(p.item); onDone() }, Modifier.fillMaxWidth())
                }
            }
            Phase.Shooting -> {}
        }
        if (step == "done" && (phase == Phase.Shooting || phase is Phase.Error)) {
            Primary(if (phase is Phase.Error) "Try again" else "Read the label", { read() }, Modifier.fillMaxWidth().testTag("read"))
        }
        Secondary("Back to shelf", onCancel, Modifier.fillMaxWidth(), enabled = phase != Phase.Reading)
    }
}

@Composable
private fun Taken(label: String, shot: Shot?, modifier: Modifier, onRetake: () -> Unit) {
    Column(modifier, verticalArrangement = Arrangement.spacedBy(Sink.s1)) {
        Box(Modifier.fillMaxWidth().aspectRatio(3f / 4f).clip(RoundedCornerShape(Sink.rInner)).background(Sink.sunk), contentAlignment = Alignment.Center) {
            if (shot != null) Image(shot.bitmap.asImageBitmap(), "$label photo", Modifier.fillMaxSize(), contentScale = ContentScale.Crop)
            else Text(label, style = Sink.small)
        }
        if (shot != null) Ghost("Retake $label".replace("Retake Back label", "Retake back"), onRetake)
    }
}

@Composable
private fun Reading() {
    var s by remember { mutableFloatStateOf(0f) }
    LaunchedEffect(Unit) { while (true) { delay(250); s += 0.25f } }
    Column(verticalArrangement = Arrangement.spacedBy(Sink.s2), modifier = Modifier.semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite }) {
        Text("Reading the label… about ${READ_SECONDS.toInt()} s", style = Sink.strong)
        // Fills to 95% over the usual time; never claims to be done before it is.
        LinearProgressIndicator(progress = { minOf(0.95f, s / READ_SECONDS * 0.95f) }, modifier = Modifier.fillMaxWidth().height(10.dp), color = Sink.accent, trackColor = Sink.sunk)
        Text("This needs the internet, once per product.", style = Sink.small)
    }
}

/** The camera with a frame to line the product up in, and the shutter. */
@Composable
private fun CameraBox(onShot: (Bitmap) -> Unit) {
    val ctx = LocalContext.current
    val owner = LocalLifecycleOwner.current
    val scope = rememberCoroutineScope()
    var busy by remember { mutableStateOf(false) }
    val controller = remember {
        LifecycleCameraController(ctx).apply {
            setEnabledUseCases(LifecycleCameraController.IMAGE_CAPTURE)
            imageCaptureMode = ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY
        }
    }
    LaunchedEffect(owner) { controller.bindToLifecycle(owner) }
    Box(Modifier.fillMaxWidth().aspectRatio(3f / 4f).clip(RoundedCornerShape(Sink.rCard)).background(Color.Black)) {
        AndroidView({ PreviewView(it).apply { this.controller = controller; scaleType = PreviewView.ScaleType.FILL_CENTER } }, Modifier.fillMaxSize())
        // The frame: line the bottle or label up inside it.
        Canvas(Modifier.fillMaxSize().semantics { contentDescription = "Camera. Line the product up inside the frame." }) {
            val w = size.width * 0.72f
            val h = size.height * 0.78f
            drawRoundRect(
                Color.White, Offset((size.width - w) / 2, (size.height - h) / 2), Size(w, h), CornerRadius(24f),
                style = Stroke(width = 6f, pathEffect = PathEffect.dashPathEffect(floatArrayOf(36f, 18f))),
            )
        }
        Text(
            "Hold it flat, in good light",
            style = Sink.strong.copy(color = Color.White),
            modifier = Modifier.align(Alignment.TopCenter).padding(Sink.s3).background(Color.Black.copy(alpha = 0.55f), RoundedCornerShape(8.dp)).padding(horizontal = Sink.s3, vertical = Sink.s1),
        )
        Primary(
            if (busy) "Taking…" else "Take photo",
            {
                if (busy) return@Primary
                busy = true
                val file = File.createTempFile("shot", ".jpg", ctx.cacheDir)
                controller.takePicture(
                    ImageCapture.OutputFileOptions.Builder(file).build(),
                    ContextCompat.getMainExecutor(ctx),
                    object : ImageCapture.OnImageSavedCallback {
                        override fun onImageSaved(r: ImageCapture.OutputFileResults) {
                            scope.launch {
                                val b = withContext(Dispatchers.IO) { runCatching { Photos.upright(file.readBytes()) }.getOrNull().also { file.delete() } }
                                busy = false
                                if (b != null) onShot(b)
                            }
                        }
                        override fun onError(e: ImageCaptureException) { busy = false; file.delete() }
                    },
                )
            },
            Modifier.align(Alignment.BottomCenter).padding(Sink.s4).testTag("shutter"),
            enabled = !busy,
        )
    }
}
