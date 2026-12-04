package com.example

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.bootstrap.ZaikoApplication
import com.example.ui.foundation.FoundationHostScreen
import com.example.ui.foundation.FoundationViewModel
import com.example.ui.theme.ZaikoTheme

/**
 * Single Phase 1 host activity for Zaiko.
 * Strictly excludes business feature pages and multi-screen navigation per Blueprint Section 20.
 */
class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        val container = (application as ZaikoApplication).container
        setContent {
            ZaikoTheme {
                val foundationViewModel: FoundationViewModel = viewModel(
                    factory = FoundationViewModel.Factory(container)
                )
                FoundationHostScreen(viewModel = foundationViewModel)
            }
        }
    }
}
