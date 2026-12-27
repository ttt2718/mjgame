#!/bin/sh
# Build the checked-in bridge from its corresponding, editable Rust source.
# Requires Rust 1.90.0 and rustup target add wasm32-unknown-unknown.
set -eu
cd "$(dirname "$0")"
work="$(mktemp -d)"
trap 'rm -rf "$work"' EXIT
tar xzf libriichi-src.tar.gz -C "$work"
(
    cd "$work/encoder"
    # Use a fixed prefix for dependency paths in panic and location strings.
    export RUSTFLAGS="--remap-path-prefix=${CARGO_HOME:-$HOME/.cargo}=/home/agent/.cargo"
    cargo build --locked --release --target wasm32-unknown-unknown
)
cp "$work/encoder/target/wasm32-unknown-unknown/release/riichi.wasm" ./riichi.wasm
node --test encoder.test.mjs
