# Zaiko Mandatory Development Rules

These 20 persistent rules govern all development phases of Zaiko:

1. Use native Android development with Kotlin.
2. Use Jetpack Compose for all application interfaces.
3. Follow Clean Architecture principles and modular boundaries.
4. Preserve the established Core Infrastructure.
5. Never create duplicate shared engines or services.
6. All database operations must pass through repositories.
7. All business operations must execute through Use Cases.
8. All stock changes must create immutable movement records.
9. All important operations must be transactional.
10. Do not allow AI models to execute arbitrary SQL.
11. AI recommendations must use verified database evidence.
12. All critical operational actions require authorization.
13. All user-facing content must be Turkish (`tr-TR`).
14. All internal identifiers and technical documentation must remain in English.
15. No Liquid Glass architecture or design components.
16. Preserve offline-first functionality.
17. Support adaptive Android layouts and device resources.
18. No destructive database migrations.
19. Test each architectural change before continuing.
20. Do not implement features outside the current phase.
