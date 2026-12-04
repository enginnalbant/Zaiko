package com.example

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.bootstrap.ZaikoApplication
import com.example.design.components.buttons.ZaikoButton
import com.example.design.components.buttons.ZaikoButtonSize
import com.example.design.components.buttons.ZaikoButtonVariant
import com.example.design.icons.ZaikoIcons
import com.example.design.showcase.DesignSystemGalleryScreen
import com.example.design.theme.ThemeController
import com.example.ui.foundation.FoundationHostScreen
import com.example.ui.foundation.FoundationViewModel
import com.example.ui.theme.ZaikoTheme

private enum class VerificationSurface {
    DESIGN_SYSTEM_GALLERY,
    CORE_INFRASTRUCTURE_CONSOLE
}

/**
 * Zaiko Host Activity.
 * Launches the Precision Commerce Design System Gallery first for visual verification (Blueprint
 * Final Decision) while preserving full access to the Phase 2 Core Infrastructure Console.
 * Business feature screens (Dashboard, Inventory, Procurement) remain excluded until their phases.
 */
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val container = (application as ZaikoApplication).container
        val themeController = ThemeController()

        setContent {
            ZaikoHostRoot(container = container, themeController = themeController)
        }
    }
}

@Composable
private fun ZaikoHostRoot(
    container: com.example.bootstrap.DependencyContainer,
    themeController: ThemeController
) {
    val uiPrefs by themeController.preferences.collectAsStateWithLifecycle()
    var activeSurface by rememberSaveable { mutableStateOf(VerificationSurface.DESIGN_SYSTEM_GALLERY) }

    ZaikoTheme(
        themeMode = uiPrefs.themeMode,
        reducedMotion = uiPrefs.reducedMotion,
        listDensity = uiPrefs.listDensity
    ) {
        when (activeSurface) {
            VerificationSurface.DESIGN_SYSTEM_GALLERY -> {
                DesignSystemGalleryScreen(
                    preferences = uiPrefs,
                    onThemeModeChange = themeController::setThemeMode,
                    onReducedMotionChange = themeController::setReducedMotion,
                    onDensityChange = themeController::setListDensity,
                    onFontScaleChange = themeController::setFontScaleOverride,
                    onOpenCoreConsole = { activeSurface = VerificationSurface.CORE_INFRASTRUCTURE_CONSOLE }
                )
            }
            VerificationSurface.CORE_INFRASTRUCTURE_CONSOLE -> {
                val foundationViewModel: FoundationViewModel = viewModel(
                    factory = FoundationViewModel.Factory(container)
                )
                Box(modifier = Modifier.fillMaxSize()) {
                    FoundationHostScreen(viewModel = foundationViewModel)
                    ZaikoButton(
                        text = "Tasarım Galerisi",
                        onClick = { activeSurface = VerificationSurface.DESIGN_SYSTEM_GALLERY },
                        variant = ZaikoButtonVariant.PRIMARY,
                        size = ZaikoButtonSize.SMALL,
                        leadingIcon = ZaikoIcons.Dashboard,
                        modifier = Modifier
                            .align(Alignment.BottomEnd)
                            .safeDrawingPadding()
                            .padding(16.dp)
                    )
                }
            }
        }
    }
}
