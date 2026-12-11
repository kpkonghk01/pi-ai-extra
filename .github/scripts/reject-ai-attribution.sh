#!/usr/bin/env bash
# Fails when the text on stdin carries AI attribution: a Co-Authored-By trailer that names Claude
# or an Anthropic address, or a line that opens "Generated with Claude Code" (after any emoji or
# markup, such as "🤖 Generated with [Claude Code](…)"). Commits and PR descriptions in this repo
# carry only the change itself. Other mentions of Claude pass: a model the packages serve, or the
# footer quoted inside a sentence. Prints each offending line with its line number.
set -uo pipefail

trailer='^[[:space:]]*co-authored-by:.*(claude|anthropic)'
footer='^[^[:alnum:]]*generated[[:space:]]+(with|by)[[:space:]]+[^[:alnum:]]*claude[[:space:]]+code'
pattern="$trailer|$footer"

grep -Ein -- "$pattern"
case $? in
  0) exit 1 ;; # found attribution
  1) exit 0 ;; # none
  *) exit 2 ;; # grep failed
esac
