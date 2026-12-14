---
name: hugo
description: Use when building, upgrading, or debugging Hugo configuration, templates, content, Hugo Pipes, multilingual output, modules, themes, or deprecation output. For pure Getty Docker, .hugo-version, or CI convention work, use getty-hugo-site only. Use both skills when that work also touches Hugo configuration, templates, content, Pipes, modules, or diagnostics.
---

# Hugo

Treat the project's resolved Hugo version and its build output as the authority. Before
making an API, template-path, or migration claim, check the current Hugo primary
documentation for that claim and the executable the project actually uses.

## Establish the facts

1. Record the site's pin or container tag, then run its normal build and `hugo version`.
2. Build once into a throwaway destination where that does not conflict with the site's
   command. Preserve every `WARN` and `ERROR` line with the version that produced it.
3. Identify whether a changed file belongs to the project, a theme, or another module
   before proposing an override or a dependency update.

[references/deprecations.md](references/deprecations.md) separates documented
historical migrations from a removal reported by the running build.

## Use the current form

| Area | Current form to verify against the pin | Evidence to collect |
|---|---|---|
| Language locale | `locale` in language configuration; `.Language.Locale` in templates | resolved language configuration and rendered language tag |
| Regular page template | `layouts/page.html`, refined under a section directory when needed | the lookup order and a rendered representative page |
| Section and home templates | `layouts/section.html` and `layouts/home.html` | the page kind and rendered output |
| Build metadata | `build` in front matter | the front-matter block and the affected collections |

Hugo's current lookup documentation illustrates `page.html` as the current kind-specific
form for regular pages. `layouts/single.html` remains a still-supported standard fallback;
retain it unless a pin-specific migration is tested.

`build.render` and `build.list` answer different questions. `render: never` excludes a
page from every collection, so it cannot express "listed but no page" with `list: always`.
Use `render: link` when the required result is permalink values without writing a page;
then verify the project's collection behaviour in its build.

When a build reports an old front-matter key, edit the recognised front-matter block of
each affected file and replace the key there. A front-matter-aware edit preserves Markdown
examples and avoids whitespace-sensitive bulk rewrites.

## Build assets before transforming them

Guard the source resource before applying a Hugo Pipes transformation:

```go-html-template
{{ with resources.Get "scss/main.scss" }}
  {{ with . | css.Sass | minify | fingerprint }}
    <link rel="stylesheet" href="{{ .RelPermalink }}" integrity="{{ .Data.Integrity }}" crossorigin="anonymous">
  {{ end }}
{{ end }}
```

`css.Sass` requires Dart Sass when Hugo needs to transpile. Run `hugo env` in the build
environment to see active transpilers. A cache may provide a prior result under the
project's cache policy; make that policy and the CI environment explicit rather than
assuming the cache proves Dart Sass is available.

Keep pipeline inputs in `assets/`; `static/` files are copied without Pipes processing.
Check a processed CSS URL from the generated site rather than inferring it from the source
file's location.

## Languages, modules, and themes

- Use the site's content-language mapping as evidence for a translation. Filename suffixes
  are one supported convention, but validate the resulting `.Translations` and routes
  after a rename.
- Project, theme, and module template directories participate in lookup. A project template
  at the same relative path overrides a module template; inspect the module graph and the
  selected output before adding an override.
- A theme can be delivered through a module, but do not assume every existing theme has
  the same delivery mechanism. Preserve a working arrangement unless the migration has a
  tested reason to change it.

## Verify the change

- Run the pinned build and compare its warnings, errors, routes, and page counts with the
  recorded baseline.
- Render a changed representative page in every affected language and inspect the selected
  template and generated asset URL.
- Report the running Hugo version, the command used, and any migration boundary that was
  confirmed only for that pin.
