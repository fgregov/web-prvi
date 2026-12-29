#!/bin/bash
# phget.sh map res names... -> phx/<name>_<map>.jpg
M=$1; R=$2; shift 2; for n in "$@"; do echo $n; done | xargs -P 8 -I{} sh -c '[ -s phx/{}_'$M'.jpg ] || curl -sf --retry 2 -o phx/{}_'$M'.jpg https://dl.polyhaven.org/file/ph-assets/Textures/jpg/'$R'/{}/{}_'$M'_'$R'.jpg || echo miss {}'
