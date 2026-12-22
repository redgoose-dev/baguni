#!/bin/sh
set -eu

volume=''
container=''
cleanup() {
  if [ -n "$container" ]; then docker rm -f "$container" >/dev/null; fi
  if [ -n "$volume" ]; then docker volume rm "$volume" >/dev/null; fi
}
trap cleanup EXIT
trap 'exit 1' INT TERM

for arch in arm64 amd64; do
  image="baguni:restart-$arch"
  docker build --platform "linux/$arch" -t "$image" .
  docker run --rm --platform "linux/$arch" --network none \
    -v "$PWD/tests:/app/tests:ro" "$image" bun run test:aot

  volume=$(docker volume create)
  container=$(docker run -d --platform "linux/$arch" --network none \
    -v "$volume:/app/data" -v "$PWD/tests:/app/tests:ro" "$image")
  docker exec "$container" bun tests/fixtures/docker-volume.js prepare
  docker restart "$container" >/dev/null
  docker exec "$container" bun tests/fixtures/docker-volume.js verify
  docker stop "$container" >/dev/null
  test "$(docker inspect -f '{{.State.ExitCode}}' "$container")" = 0
  cleanup
  container=''
  volume=''
done
