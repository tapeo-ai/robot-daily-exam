#!/bin/bash
# Robot Daily Exam: prepare this machine once (Linux x64). No network is used.
# Install first, yourself: Docker (with the compose plugin), uv, and Harbor 0.20.0 (uv tool install harbor==0.20.0).
#
#   bash setup.sh [<rde-images-v3.tar>] [<rde-envs-v3.tgz>]
#
# It loads the three prebuilt images from the first file as it is (do not unpack it) and unpacks the exam packages from
# the second into envs/. Defaults: the two files in this folder. What is already there is left alone, so it is safe to
# run again. The images are the same bytes on every machine: rde-world:v3 (the venue, the people, the judge, every
# asset), rde-render:v3 (Blender: the robot's colour cameras and the day's replay video), rde-agent:v3 (the examinee's
# container with Claude Code and Codex).
set -euo pipefail
cd "$(dirname "$0")"
export PATH=$PATH:$HOME/.local/bin
say() { echo "[setup] $*"; }
IMAGES="rde-world:v3 rde-render:v3 rde-agent:v3"
have() { for i in $IMAGES; do docker image inspect "$i" > /dev/null 2>&1 || return 1; done; }
docker info > /dev/null 2>&1 || { echo "Docker is not reachable (is the daemon running? is DOCKER_HOST right?)" >&2; exit 1; }
docker compose version > /dev/null 2>&1 || { echo "the Docker compose plugin is missing" >&2; exit 1; }
command -v uv > /dev/null || { echo "uv is missing: curl -LsSf https://astral.sh/uv/install.sh | sh   (or: pip install uv)" >&2; exit 1; }
command -v harbor > /dev/null || { echo "harbor is missing: uv tool install harbor==0.20.0" >&2; exit 1; }
HV=$(harbor --version 2>&1 | tail -1); say "harbor: $HV"
case $HV in *0.20.0*) ;; *) say "note: the exams were verified with Harbor 0.20.0, this is another version" ;; esac
TAR=rde-images-v3.tar; TGZ=rde-envs-v3.tgz
for a in "$@"; do case $a in *.tgz|*.tar.gz) TGZ=$a ;; *) TAR=$a ;; esac; done
if have; then
  say "the images are already here"
else
  [ -f "$TAR" ] || { echo "no images file $TAR: bash setup.sh <path to rde-images-v3.tar>" >&2; exit 1; }
  say "loading $TAR ($(du -h "$TAR" | cut -f1); ten minutes and more)"
  docker load -i "$TAR" > /dev/null
  have || { echo "$TAR did not hold all of: $IMAGES" >&2; exit 1; }
fi
docker volume create rde-scene-cache > /dev/null      # the compiled scenes, kept between exams
for i in $IMAGES; do say "image: $i  $(docker image inspect "$i" --format '{{.Id}}' | cut -c8-19)  $(docker image inspect "$i" --format '{{.Size}}' | awk '{printf "%.1f GB", $1/1e9}')"; done
# the packages in envs/ must be the ones that go with these images (a package names its world image)
pk_ok() { for d in envs/rdev3-*-10d-*; do grep -qs "rde-world:v3" "$d/environment/docker-compose.yaml" || return 1; done; ls -d envs/rdev3-*-10d-* > /dev/null 2>&1; }
if pk_ok; then
  say "the exam packages are already in envs/"
elif [ -f "$TGZ" ]; then
  for d in envs/rdev3-*; do [ -d "$d" ] && rm -rf "$d"; done      # (packages of other images: replaced)
  tar xzf "$TGZ" -C envs; say "unpacked $TGZ into envs/"
else
  say "no exam packages yet: only envs/examples/ can be run. bash setup.sh <path to rde-envs-v3.tgz> adds the exams"
fi
say "packages in envs/: $(ls -d envs/rdev3-* 2>/dev/null | wc -l | tr -d ' ')"
say "done. Next: evals/README.md, step 4 (the ground-truth robot on the one-request exam, about 10 minutes)"
