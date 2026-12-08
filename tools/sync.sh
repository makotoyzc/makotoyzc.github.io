#!/bin/zsh
# Copy what each project's export_web.py wrote (its web/ folder) into the site.
# Only page code (*.js) and data (*.json) are copied; tests and notes stay in COMP2026.
set -e
SITE=${0:A:h:h}
A=~/Documents/GitHub/COMP2026/agentic

copy() {   # copy <source web folder> <site folder> <js files...>
  local src=$1 dst=$2; shift 2
  [[ -d $src ]] || { echo "skip: no $src"; return; }
  mkdir -p $dst/data; (( $# )) && mkdir -p $dst/js
  for f in "$@"; do cp $src/$f $dst/js/; done
  cp $src/*.json(N) $dst/data/
  rm -f $dst/data/package.json $dst/data/*_test.json(N)
  ls -la $dst/data
}

copy $A/13_Generative_Models/Rydberg_Snapshots/web  $SITE/rydberg   rydberg_model.js rydberg_exact.js rydberg_schmidt.js
copy $A/08_Optimization_and_the_CC/Fullerene_GA/web  $SITE/fullerene c60_viewer.js
copy $A/12_Reinforcement_Learning/RL_QEC_Codes/web    $SITE/qec
