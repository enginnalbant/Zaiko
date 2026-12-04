# Zaiko Precision Commerce Design System Specification

## 1. Visual Identity
- **Direction**: Precision Commerce — modern enterprise clarity, high data legibility, restrained Japanese-inspired minimalism, custom Material 3 native Android surfaces.
- **Excluded**: Liquid Glass, glassmorphism, excessive blur, neon glows, heavy card shadows, wallpaper-based dynamic color overrides.
- **Localization**: 100% Turkish (`tr-TR`) user-facing strings; English internal identifiers and documentation.

## 2. Token Architecture (`com.example.design.tokens`)
- **Colors** (`Colors.kt`): Zaiko Red (`#8E1823`), Action Red (`#B82A35`), Dark Accent Red (`#E04B56`), Graphite (`#171C25`), Slate (`#252D39`), Porcelain (`#F4F5F7`), Pure White (`#FFFFFF`), Neutral 950–100 scale, Light & Dark semantic palettes (`Success #18794E`, `Warning #B7791F`, `Critical #B4232E`, `Info #2463A6`).
- **Typography** (`Typography.kt`): Static `Inter` (400/500/600/700) + `Roboto Mono` (400/500/600) TTF resources with full Turkish diacritics (`İ/I ı/i Ş/ş Ğ/ğ Ç/ç Ö/ö Ü/ü`), `sp`-scaled Material 3 hierarchy, and `tnum` tabular numerals.
- **Spacing & Breakpoints** (`Spacing.kt`): 4dp/8dp grid (`space1`–`space12`), Compact `<600dp`, Medium `600..839dp`, Expanded `>=840dp`, minimum `48dp` touch targets.
- **Shapes & Borders** (`Shapes.kt`): `6dp`, `10dp`, `12dp` (buttons), `14dp` (standard cards), `18dp` (primary/elevated cards), `24dp` (dialogs/sheets), `CircleShape`; `1dp` default / `1.5dp` selected & critical / `2dp` focused borders.
- **Elevations & Motion** (`Elevations.kt`, `Motion.kt`): Subtle tonal levels `0/1/3/6/12dp`; motion timings `100–420ms` honoring `reducedMotion`.

## 3. Completion Gate Components (`com.example.design.components` & `patterns`)
- Theme: `ZaikoPrecisionTheme`, `ZaikoLightColorScheme`, `ZaikoDarkColorScheme`, `ThemeController`.
- Icons: `ZaikoIcons` (Material Symbols Rounded + Outlined inactive pairs) & `CustomIcons` (`ZaikoBrandMark`, `StockHealthVectorIcon`, `StockCoverageVectorIcon`, `DemandTrendVectorIcon`).
- Components: `ZaikoBadge`, `ZaikoButton` (Primary, Secondary, Outlined, Text, Destructive, Icon, FAB), `ZaikoCard` family (Standard, Elevated, KPI, AI Insight, Alert, Stock Row), `ZaikoInputs` (Text, Numeric with unit, Search, Quantity Stepper, Dropdown, Toggle, Validation Message), `ZaikoConfirmationDialog`, `ZaikoModalBottomSheet`, `ZaikoBottomNavigationBar`, `ZaikoNavigationRail`, `ZaikoTopAppBar`, native vector Compose Canvas charts (`ZaikoStockTrendChart`, `ZaikoStockStatusDonutChart`, `ZaikoHorizontalBarChart`, `ZaikoStockHealthGauge`).
- Patterns: `ZaikoSectionHeader`, `ZaikoLoadingSkeletonCard`, `ZaikoEmptyState`, `ZaikoErrorState`, `ZaikoOfflineStatusChip`.
- Verification Gallery: `DesignSystemGalleryScreen` (`com.example.design.showcase`).
