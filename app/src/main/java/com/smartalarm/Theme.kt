package com.smartalarm

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Typography
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

val Night = Color(0xFF0E0F1A)
val Panel = Color(0xFF181A2B)
val PanelHigh = Color(0xFF242741)
val Amber = Color(0xFFFFB05C)
val Coral = Color(0xFFFF7A6B)
val Lavender = Color(0xFFB9A7FF)
val Ink = Color(0xFFECEAF4)
val Muted = Color(0xFFA3A1B8)

private val scheme = darkColorScheme(
    primary = Amber,
    onPrimary = Color(0xFF2A1600),
    primaryContainer = Color(0xFF4A2F12),
    onPrimaryContainer = Color(0xFFFFDDB8),
    secondary = Coral,
    onSecondary = Color(0xFF3A0B05),
    secondaryContainer = Color(0xFF3B2233),
    onSecondaryContainer = Color(0xFFFFD9D3),
    tertiary = Lavender,
    background = Night,
    onBackground = Ink,
    surface = Night,
    onSurface = Ink,
    surfaceVariant = PanelHigh,
    onSurfaceVariant = Muted,
    surfaceContainer = Panel,
    surfaceContainerHigh = PanelHigh,
    outline = Color(0xFF4A4D68),
    outlineVariant = Color(0xFF34364F),
    error = Color(0xFFFF6B6B),
    onError = Color(0xFF2B0000),
)

@Composable
fun SmartTheme(content: @Composable () -> Unit) {
    MaterialTheme(colorScheme = scheme, typography = Typography(), content = content)
}
