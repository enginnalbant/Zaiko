package com.example.design.icons

import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.automirrored.rounded.Sort
import androidx.compose.material.icons.outlined.Dashboard
import androidx.compose.material.icons.outlined.Inventory2
import androidx.compose.material.icons.outlined.MoreHoriz
import androidx.compose.material.icons.outlined.Notifications
import androidx.compose.material.icons.outlined.ShoppingCart
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.Business
import androidx.compose.material.icons.rounded.CheckCircle
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.CloudOff
import androidx.compose.material.icons.rounded.Dashboard
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.Error
import androidx.compose.material.icons.rounded.FileDownload
import androidx.compose.material.icons.rounded.FilterList
import androidx.compose.material.icons.rounded.History
import androidx.compose.material.icons.rounded.Info
import androidx.compose.material.icons.rounded.Inventory2
import androidx.compose.material.icons.rounded.KeyboardArrowDown
import androidx.compose.material.icons.rounded.LocationOn
import androidx.compose.material.icons.rounded.MoreHoriz
import androidx.compose.material.icons.rounded.MoreVert
import androidx.compose.material.icons.rounded.NorthEast
import androidx.compose.material.icons.rounded.Notifications
import androidx.compose.material.icons.rounded.QrCodeScanner
import androidx.compose.material.icons.rounded.QueryStats
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Remove
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.ShoppingCart
import androidx.compose.material.icons.rounded.SouthWest
import androidx.compose.material.icons.rounded.SwapHoriz
import androidx.compose.material.icons.rounded.Tune
import androidx.compose.material.icons.rounded.Warehouse
import androidx.compose.material.icons.rounded.Warning
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.unit.dp

/**
 * Standardized Material Symbols Rounded Icon Registry (Blueprint Section 6).
 * Enforces a single consistent icon family across the entire application with outlined inactive
 * and rounded/filled active destination states.
 */
object ZaikoIconSizes {
    val xs = 16.dp       // Small metadata indicators
    val sm = 18.dp       // Compact list actions
    val md = 20.dp       // Standard inline icons
    val nav = 24.dp      // Main toolbar and navigation
    val lg = 28.dp       // Important action icons
    val xl = 32.dp       // Empty states and feature indicators
    val xxl = 40.dp      // Large action visuals
    val hero = 48.dp     // Empty-state artwork
}

data class ZaikoNavIconPair(
    val inactive: ImageVector,
    val active: ImageVector
)

object ZaikoIcons {
    // Primary navigation pairs (Outlined inactive / Rounded active)
    val NavDashboard = ZaikoNavIconPair(Icons.Outlined.Dashboard, Icons.Rounded.Dashboard)
    val NavInventory = ZaikoNavIconPair(Icons.Outlined.Inventory2, Icons.Rounded.Inventory2)
    val NavProcurement = ZaikoNavIconPair(Icons.Outlined.ShoppingCart, Icons.Rounded.ShoppingCart)
    val NavMore = ZaikoNavIconPair(Icons.Outlined.MoreHoriz, Icons.Rounded.MoreHoriz)
    val NavNotifications = ZaikoNavIconPair(Icons.Outlined.Notifications, Icons.Rounded.Notifications)

    // Operational actions & domain concepts (Section 6.3)
    val Dashboard: ImageVector = Icons.Rounded.Dashboard
    val Inventory: ImageVector = Icons.Rounded.Inventory2
    val Procurement: ImageVector = Icons.Rounded.ShoppingCart
    val Supplier: ImageVector = Icons.Rounded.Business
    val Analytics: ImageVector = Icons.Rounded.QueryStats
    val Notifications: ImageVector = Icons.Rounded.Notifications
    val Search: ImageVector = Icons.Rounded.Search
    val Add: ImageVector = Icons.Rounded.Add
    val Remove: ImageVector = Icons.Rounded.Remove
    val Edit: ImageVector = Icons.Rounded.Edit
    val Delete: ImageVector = Icons.Rounded.Delete
    val Barcode: ImageVector = Icons.Rounded.QrCodeScanner
    val Warehouse: ImageVector = Icons.Rounded.Warehouse
    val Location: ImageVector = Icons.Rounded.LocationOn
    val Transfer: ImageVector = Icons.Rounded.SwapHoriz
    val StockIn: ImageVector = Icons.Rounded.SouthWest
    val StockOut: ImageVector = Icons.Rounded.NorthEast
    val Filter: ImageVector = Icons.Rounded.FilterList
    val Sort: ImageVector = Icons.AutoMirrored.Rounded.Sort
    val History: ImageVector = Icons.Rounded.History
    val Ai: ImageVector = Icons.Rounded.AutoAwesome
    val Settings: ImageVector = Icons.Rounded.Settings
    val Refresh: ImageVector = Icons.Rounded.Refresh
    val Export: ImageVector = Icons.Rounded.FileDownload
    val Close: ImageVector = Icons.Rounded.Close
    val Back: ImageVector = Icons.AutoMirrored.Rounded.ArrowBack
    val MoreVert: ImageVector = Icons.Rounded.MoreVert
    val Dropdown: ImageVector = Icons.Rounded.KeyboardArrowDown
    val Tune: ImageVector = Icons.Rounded.Tune
    val Offline: ImageVector = Icons.Rounded.CloudOff

    // Semantic status icons (always paired with text + color for accessibility)
    val Success: ImageVector = Icons.Rounded.CheckCircle
    val Warning: ImageVector = Icons.Rounded.Warning
    val Critical: ImageVector = Icons.Rounded.Error
    val Info: ImageVector = Icons.Rounded.Info
}
