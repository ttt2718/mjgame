#!/bin/sh
set -eu
cd "$(dirname "$0")"
# Zig 0.14.1 includes Clang + wasm-ld. No WASI or browser-specific imports.
"${ZIG:-zig}" cc -target wasm32-freestanding -O3 -ffreestanding -msimd128 -mbulk-memory \
  -nostdlib -Wl,--no-entry -Wl,--export=weights -Wl,--export=input -Wl,--export=forward \
  -Wl,--strip-all s42.c -o s42.wasm
