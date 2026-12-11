#!/bin/bash
# Robot Daily Exam: prepare this machine once (Linux x64).
# Install first, yourself: Docker (with the compose plugin), uv, and Harbor 0.20.0 (uv tool install harbor==0.20.0).
#
#   bash setup.sh [<rde-images-1204.tar>]
#
# It makes the images ready, checks the packages, and leaves alone what is already there, so it is safe to run again.
#   The three prebuilt images: pulled from ghcr.io. When the file rde-images-1204.tar is in this folder (or is named
#     on the command line), they are loaded from it instead, with no network. They are the same bytes on every
#     machine: rde:1204-world (the venue, the people, the judge, every asset), rde:1204-render (Blender: the robot's
#     colour cameras and the day's replay video), rde:1204-agent (the examinee's container with Claude Code and Codex).
#   The 17 exam packages: they come with the repository, in envs/robot-daily-exam/. They are checked against the
#     images; when they are missing or belong to another release, they are fetched again from Harbor Hub.
set -euo pipefail
cd "$(dirname "$0")"
export PATH=$PATH:$HOME/.local/bin
say() { echo "[setup] $*"; }
REPO=ghcr.io/haochen2115/rde; REL=1204; DATASET=robot-daily-exam/robot-daily-exam@v$REL
IMAGES="$REPO:$REL-world $REPO:$REL-render $REPO:$REL-agent"
have() { for i in $IMAGES; do docker image inspect "$i" > /dev/null 2>&1 || return 1; done; }
docker info > /dev/null 2>&1 || { echo "Docker is not reachable (is the daemon running? is DOCKER_HOST right?)" >&2; exit 1; }
docker compose version > /dev/null 2>&1 || { echo "the Docker compose plugin is missing" >&2; exit 1; }
command -v uv > /dev/null || { echo "uv is missing: curl -LsSf https://astral.sh/uv/install.sh | sh   (or: pip install uv)" >&2; exit 1; }
command -v harbor > /dev/null || { echo "harbor is missing: uv tool install harbor==0.20.0" >&2; exit 1; }
HV=$(harbor --version 2>&1 | tail -1); say "harbor: $HV"
case $HV in *0.20.0*) ;; *) say "note: the exams were verified with Harbor 0.20.0, this is another version" ;; esac
TAR=${1:-rde-images-$REL.tar}
if have; then
  say "the images are already here"
elif [ -f "$TAR" ]; then
  say "loading $TAR ($(du -h "$TAR" | cut -f1); ten minutes and more)"
  docker load -i "$TAR" > /dev/null
  have || { echo "$TAR did not hold all of: $IMAGES" >&2; exit 1; }
else
  [ $# -ge 1 ] && { echo "no images file $TAR" >&2; exit 1; }
  for i in $IMAGES; do
    docker image inspect "$i" > /dev/null 2>&1 && continue
    say "pulling $i (the three together: 12 GB to download, 21 GB on disk)"
    docker pull -q "$i" > /dev/null
  done
fi
docker volume create rde-scene-cache > /dev/null      # the compiled scenes, kept between exams
for i in $IMAGES; do say "image: $i  $(docker image inspect "$i" --format '{{.Id}}' | cut -c8-19)  $(docker image inspect "$i" --format '{{.Size}}' | awk '{printf "%.1f GB", $1/1e9}')"; done
# the packages must be the ones that go with these images (a package names its world image)
PK=envs/robot-daily-exam
pk_ok() {
  [ "$(ls -d $PK/rdev3-* 2> /dev/null | wc -l | tr -d ' ')" -ge 17 ] || return 1
  for d in $PK/rdev3-*; do grep -qs "$REPO:$REL-world" "$d/environment/docker-compose.yaml" || return 1; done
}
if pk_ok; then
  say "the exam packages in $PK/ go with these images"
else
  say "the exam packages in $PK/ are missing or belong to another release: fetching $DATASET from Harbor Hub"
  harbor download "$DATASET" -o envs --overwrite > /dev/null
  pk_ok || { echo "the download did not leave the 17 packages of $DATASET in $PK/" >&2; exit 1; }
fi
say "packages in $PK/: $(ls -d $PK/rdev3-* | wc -l | tr -d ' ')"
say "done. Next: evals/README.md, step 4 (check that the simulator comes up on this machine)"
