#!/bin/bash
# Robot Daily Exam: prepare this machine once (Linux x64). No network is used.
# Install first, yourself: Docker (with the compose plugin), uv, and Harbor 0.20.0 (uv tool install harbor==0.20.0).
#
#   bash setup.sh [<images file>] [<rde-envs-v1.1.tgz>]
#
# It loads the three prebuilt images from the images file as it is (do not unpack it) and unpacks the exam packages
# into envs/. Defaults: the files in this folder. What is already there is left alone, so it is safe to run again.
# The images: rde-world:v1.1 (the venue, the people, the judge, every asset), rde-render:v1 (Blender: the robot's
# colour cameras), rde-agent:v1 (the examinee's container with Claude Code and Codex).
# The images file is rde-images-v1.1.tar. The older rde-images-v1.tar works too: rde-world:v1.1 is rde-world:v1 with
# one file replaced (images/world-v1.1/: colour camera images go out as JPEG), and is then built here in seconds.
set -euo pipefail
cd "$(dirname "$0")"
export PATH=$PATH:$HOME/.local/bin
say() { echo "[setup] $*"; }
IMAGES="rde-world:v1.1 rde-render:v1 rde-agent:v1"
has() { docker image inspect "$1" > /dev/null 2>&1; }
have() { for i in $IMAGES; do has "$i" || return 1; done; }
docker info > /dev/null 2>&1 || { echo "Docker is not reachable (is the daemon running? is DOCKER_HOST right?)" >&2; exit 1; }
docker compose version > /dev/null 2>&1 || { echo "the Docker compose plugin is missing" >&2; exit 1; }
command -v uv > /dev/null || { echo "uv is missing: curl -LsSf https://astral.sh/uv/install.sh | sh   (or: pip install uv)" >&2; exit 1; }
command -v harbor > /dev/null || { echo "harbor is missing: uv tool install harbor==0.20.0" >&2; exit 1; }
HV=$(harbor --version 2>&1 | tail -1); say "harbor: $HV"
case $HV in *0.20.0*) ;; *) say "note: the exams were verified with Harbor 0.20.0, this is another version" ;; esac
TAR=; TGZ=rde-envs-v1.1.tgz
for a in "$@"; do case $a in *.tgz|*.tar.gz) TGZ=$a ;; *) TAR=$a ;; esac; done
[ -n "$TAR" ] || { TAR=rde-images-v1.1.tar; [ -f "$TAR" ] || { [ -f rde-images-v1.tar ] && TAR=rde-images-v1.tar; }; }
if have; then
  say "the images are already here"
else
  if ! { has rde-world:v1 && has rde-render:v1 && has rde-agent:v1; }; then
    [ -f "$TAR" ] || { echo "no images file $TAR: bash setup.sh <path to rde-images-v1.1.tar>" >&2; exit 1; }
    say "loading $TAR ($(du -h "$TAR" | cut -f1); ten minutes and more)"
    docker load -i "$TAR" > /dev/null
  fi
  if ! has rde-world:v1.1; then      # an images file of v1: the one changed file goes on top, here, offline
    has rde-world:v1 || { echo "$TAR held neither rde-world:v1.1 nor rde-world:v1" >&2; exit 1; }
    docker build -q -t rde-world:v1.1 images/world-v1.1 > /dev/null 2>&1 || { echo "could not build rde-world:v1.1 from images/world-v1.1" >&2; exit 1; }
    say "built rde-world:v1.1 from rde-world:v1 (images/world-v1.1)"
  fi
  have || { echo "the images are not all here: $IMAGES" >&2; exit 1; }
fi
docker volume create rde-scene-cache > /dev/null      # the compiled scenes, kept between exams
for i in $IMAGES; do say "image: $i  $(docker image inspect "$i" --format '{{.Id}}' | cut -c8-19)  $(docker image inspect "$i" --format '{{.Size}}' | awk '{printf "%.1f GB", $1/1e9}')"; done
if grep -qs "rde-world:v1.1" envs/rdev3-home-10d-nav/environment/docker-compose.yaml; then
  say "the exam packages are already in envs/"
elif [ -f "$TGZ" ]; then
  tar xzf "$TGZ" -C envs; say "unpacked $TGZ into envs/"
else
  say "no exam packages yet: only envs/examples/ can be run. bash setup.sh <path to rde-envs-v1.1.tgz> adds the exams"
fi
say "packages: $(ls -d envs/rdev3-* envs/examples/rdev3-* 2>/dev/null | wc -l | tr -d ' ')"
say "done. Next: evals/README.md, step 4 (the ground-truth robot on the one-request exam, about 14 minutes)"
