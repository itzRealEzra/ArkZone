# ArkZone lobby v1 — verification

- Manual cloud Chrome: launched the lobby, opened Operations, switched to Rook in Operators, toggled contrast, closed with Escape, and opened Journal. The temporary cloud tab was closed afterward.
- Built production with Vite. Headless Chromium 158 desktop (1440×900) and phone touch emulation (390×844): 16/16 grouped checks passed. All art decodes, each navigation route works, the four dossiers open, settings persist, Escape restores focus, and no runtime or network errors were observed. This is emulation, not a physical iPhone test.
- QA found a doubled asset path for two production sprites and an unsupported icon glyph. Both were fixed and retested.
- Scope is lobby only. No combat level, progression, backend or monetization was built.
