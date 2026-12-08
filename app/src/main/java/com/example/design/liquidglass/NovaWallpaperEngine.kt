package com.example.design.liquidglass

import androidx.compose.runtime.Immutable

/**
 * NOVA WALLPAPER ENGINE — ANDROID JETPACK COMPOSE PARITY LAYER
 * Direct Wallpaper-to-Liquid-Glass Architecture (Z = 0, Zero Intermediate Layer).
 */
enum class NovaWallpaperContentType(val id: String) {
    STATIC_IMAGE("static-image"),
    VIDEO("video"),
    ANIMATED_IMAGE("animated-image"),
    SCENE_2D("2d-scene"),
    ANIMATED_2D("animated-2d"),
    CANVAS_SCENE("canvas-scene"),
    PROCEDURAL_SCENE("procedural-scene"),
    SCENE_3D("3d-scene")
}

enum class NovaWallpaperScalingMode {
    COVER, CONTAIN, STRETCH, CENTER, TILE, CUSTOM, SPAN
}

enum class NovaWallpaperPerformanceProfile(val maxFps: Int, val maxVramMb: Int) {
    EFFICIENCY(30, 48),
    BALANCED(60, 128),
    HIGH_QUALITY(90, 256),
    ULTRA(144, 512)
}

@Immutable
data class NovaWallpaperBackdropDescriptor(
    val wallpaperId: String,
    val contentType: NovaWallpaperContentType,
    val widthPx: Int,
    val heightPx: Int,
    val colorSpace: NovaColorSpaceStandard = NovaColorSpaceStandard.DISPLAY_P3,
    val generation: Long = 1L,
    val isPaused: Boolean = false
)
