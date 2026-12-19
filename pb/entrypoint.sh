#!/bin/sh
# Go does not look at the container's memory limit: without GOMEMLIMIT it lets the heap grow until the kernel kills
# the process. A burst of guests leaves many throwaway JS runtimes behind (see --hooksPool in the Dockerfile); at 70%
# of the limit, Go collects them before that, and the rest stays for uploads in /tmp and thumbnails being decoded.
if [ -z "$GOMEMLIMIT" ]; then
  limit=''
  if [ -r /sys/fs/cgroup/memory.max ]; then
    limit=$(cat /sys/fs/cgroup/memory.max)
  elif [ -r /sys/fs/cgroup/memory/memory.limit_in_bytes ]; then
    limit=$(cat /sys/fs/cgroup/memory/memory.limit_in_bytes)
  fi
  # cgroup v1 writes "no limit" as a number close to 2^63.
  case "$limit" in
    '' | max | *[!0-9]*) ;;
    *) [ "${#limit}" -le 15 ] && export GOMEMLIMIT=$((limit / 10 * 7)) ;;
  esac
fi
exec "$@"
