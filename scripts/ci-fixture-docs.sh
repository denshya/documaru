#!/usr/bin/env bash
set -euo pipefail

# Creates a throwaway docs folder used to exercise the action in CI.
# The router globs docs/** and the app requires an index page and a 404 page.

mkdir -p docs/learn

printf "# Welcome\n\nHello from documaru CI.\n" > docs/index.md
printf "# Page not found\n" > docs/404.md
printf "# Learn\n\nLearning stuff.\n" > docs/learn/index.md
printf "# Deep dive\n\nDeep page.\n" > docs/learn/deep.md

mkdir -p docs/_components
printf 'import "./shared.css"\n\nexport const Shared = "Shared component"\n' > docs/_components/shared.js
printf '.fixture-shared { color: rgb(65, 43, 21); }\n' > docs/_components/shared.css
printf 'import "./fixture.css"\nimport { Shared } from "./_components/shared.js"\n\n# Styled\n\n<div class="fixture-accent">{Shared}</div>\n' > docs/styled.mdx
printf 'import { Shared } from "./_components/shared.js"\n\n# Styled Two\n\n<div class="fixture-shared">{Shared}</div>\n' > docs/styled-two.mdx
printf '.fixture-accent { color: rgb(12, 34, 56); }\n' > docs/fixture.css
