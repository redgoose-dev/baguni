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
  runner="baguni:tests-$arch"
  docker build --target test --platform "linux/$arch" -t "$runner" .
  docker run --rm --platform "linux/$arch" --network none \
    -v "$PWD/tests:/app/tests:ro" "$runner"

  volume=$(docker volume create)
  container=$(docker run -d --platform "linux/$arch" --network none \
    -v "$volume:/app/data" "$image")
  if docker exec "$container" ./dist/baguni healthcheck; then
    echo "Unexpected healthy status before installation" >&2
    exit 1
  fi
  password=$(bun -e 'console.log(crypto.randomUUID())')
  docker exec "$container" ./dist/baguni install --id restart --name Test \
    --email test@example.com --password "$password"
  for phase in prepare verify; do
    if [ "$phase" = verify ]; then docker restart "$container" >/dev/null; fi
    docker run --rm --platform "linux/$arch" --network "container:$container" \
      -v "$PWD/tests:/app/tests:ro" -e TEST_PASSWORD="$password" \
      "$runner" tests/fixtures/docker-volume.js "$phase"
    docker exec "$container" ./dist/baguni healthcheck
  done
  docker stop "$container" >/dev/null
  test "$(docker inspect -f '{{.State.ExitCode}}' "$container")" = 0
  cleanup
  container=''
  volume=''
done
