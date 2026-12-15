#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
echo "Babin Sticker Studio — isolated Mac TEST launcher"
echo "This will not replace the installed application or open live inventory."
read -r -p "Enter the independently reviewed and approved full commit SHA: " sha
exec node scripts/internal-mac-launcher.mjs "$sha"
