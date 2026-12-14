# Hugo migration evidence

Classify each form from the output of the Hugo binary that the site pins. A release number
is a search key for primary documentation, not evidence that another migration applies.

| State | Meaning | Action |
|---|---|---|
| `deprecated` | The running build or official documentation marks the form deprecated. | Use the replacement for new or touched code, then rebuild. |
| `removed` | The running build rejects the form, commonly with an `ERROR deprecated:` line. | Replace it and keep the failing line in the migration record. |
| `still supported` | The pinned build accepts the form and current documentation does not deprecate it. | Keep it until a tested migration is worthwhile; do not call it removed. |

## Historical records to verify

| Boundary | Older form | Current form | State and source |
|---|---|---|---|
| 0.158.0 | `languageCode` and `.Language.LanguageCode` | `locale` and `.Language.Locale` | Documented deprecated; current configuration and language-method documentation name the replacements. |
| Current lookup documentation | `layouts/single.html` standard fallback for a regular page | `layouts/page.html` kind-specific regular-page template | `page.html` is the current documented kind-specific form; `layouts/single.html` remains a still-supported standard fallback. |
| Per-project build output | `_build` front matter | `build` front matter | Migrate only when the pin reports the old key. Locate each front-matter boundary before changing it. |

## Safe migration record

For each migration, retain:

1. the exact Hugo version or container tag;
2. the original warning or error line;
3. the source page that documents the replacement; and
4. the before/after build result, including affected routes and languages.

This keeps a deprecation warning, a confirmed removal, and a legacy form that remains
usable as different facts.
