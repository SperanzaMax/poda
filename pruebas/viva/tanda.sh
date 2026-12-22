#!/bin/bash
# corre la tanda completa de a 3; salta lo ya hecho. uso: tanda.sh modelo semillas...
cd "$(dirname "$0")"; M=$1; shift; O=${SALIDAS:-${TMPDIR:-/tmp}/poda-viva}; export SALIDAS=$O; mkdir -p "$O"
for s in "$@"; do for t in denso facil; do for b in poda fabrica; do [ -s $O/${b}_${t}_${M}_$s.json ] || echo "$t $b $s"; done; done; done | xargs -P 3 -L 1 bash -c 'TIPO=$0 timeout 170 nice -n 5 python3 viva.py $1 $2 '$M' || echo "NO TERMINÓ $0 $1 $2"'
