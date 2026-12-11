#!/usr/bin/env bash
# Fails when the text on stdin carries AI attribution: a Co-Authored-By trailer that names Claude
# or an Anthropic address, or a "Generated with Claude Code" footer. Commits and PR descriptions
# in this repo carry only the change itself. Other mentions of Claude (a model the packages
# serve) pass. Prints each offending line with its line number.
set -uo pipefail

pattern='^[[:space:]]*co-authored-by:.*(claude|anthropic)|generated with \[?claude code'

grep -Ein -- "$pattern"
case $? in
  0) exit 1 ;; # found attribution
  1) exit 0 ;; # none
  *) exit 2 ;; # grep failed
esac
