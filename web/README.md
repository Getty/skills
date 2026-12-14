![web](../assets/web.png)

# Web skills

Two companion skills for Hugo sites, with the boundary kept deliberate: `hugo` is the
product reference, while `getty-hugo-site` records Getty's Docker, layout, CI, and deploy
conventions. A Getty site task that touches Hugo internals loads both; a non-Getty Hugo
site normally needs only `hugo`.

## [hugo](hugo/SKILL.md)

Hugo configuration, content, templates, Pipes, multilingual output, modules, themes, and
migration evidence. It starts from the version the site actually resolves and the output it
actually produces, then checks current primary documentation before claiming an API or
lookup path. Its reference separates deprecation, removal, and a legacy form that remains
usable.

**Load when** building, upgrading, or debugging Hugo itself, including a deprecation
warning or a template, asset, language, module, or theme issue.

## [getty-hugo-site](getty-hugo-site/SKILL.md)

Getty's Hugo-site conventions: derive the official Docker image from `.hugo-version`, use
an explicit project mount and working directory, keep CI, artifact, and deploy evidence
separate, and start new sites with the documented repository layout. It routes template,
Pipes, and migration questions to `hugo`.

**Load when** creating or operating a Getty Hugo site, changing its build pin, Docker or CI
setup, repository layout, or deployment boundary.
