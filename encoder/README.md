# Mortal 局面编码器

雀研采用 [Equim 的 Mortal / libriichi](https://github.com/Equim-chan/Mortal/tree/0cff2b52982be5b1163aa9a62fb01f03ce91e0d2/libriichi) 编码局面。Copyright (C) 2021–2022 Equim，代码按 GNU AGPL-3.0-or-later 发布。完整许可证在源码包的 `LICENSE` 内。依赖的作者和许可见 [THIRD-PARTY.txt](./THIRD-PARTY.txt)。

2026-12-27 移植到雀研时，保留了上游的手牌状态、向听、和牌、点数、单人进张搜索、局面特征、动作掩码及终局和牌判断。去除 Python 绑定、训练、对局模拟、多线程等不需要的模块，关闭并行依赖和系统随机数，增加单线程 WebAssembly 输入输出接口。[wasm.patch](./wasm.patch) 展示保留文件相对上游的全部修改。它供审阅，构建时直接使用已经修改好的源码。

## 源码和构建

[libriichi-src.tar.gz](./libriichi-src.tar.gz) 包含本版本完整 Rust 源码、查表数据、单元测试、Cargo.toml 和 Cargo.lock。网页运行时使用已编译好的 [riichi.wasm](./riichi.wasm)，首次构建网页只需正常执行项目的 npm 命令。仅在重新编译编码器时需要 Rust。

用 Rust 1.90.0、Node.js 22 或更高版本，从仓库根目录执行下列命令。第一次编译时 Cargo 会按照锁文件获取依赖。

```sh
rustup toolchain install 1.90.0 --profile minimal --target wasm32-unknown-unknown
RUSTUP_TOOLCHAIN=1.90.0 sh encoder/build.sh
```

若要修改源码或运行上游保留的 Rust 测试，可以在独立目录中解压。修改后直接在解压得到的 encoder 目录编译，将生成的 target/wasm32-unknown-unknown/release/riichi.wasm 复制回本仓库 encoder 目录，同时更新源码归档。

```sh
work=$(mktemp -d)
tar -xzf encoder/libriichi-src.tar.gz -C "$work"
cd "$work/encoder"
cargo +1.90.0 test --locked --release
cargo +1.90.0 build --locked --release --target wasm32-unknown-unknown
```

## 使用和验证

[JS 封装](../src/encoder.js) 在 Worker 内载入一次。每次只传当前座位知晓的 MJAI 记录，从 start_kyoku 开始，其他座位的配牌和摸牌均记作 `?`。每次由记录构造独立 PlayerState。v4 返回 1,012 × 34 个 float32 特征、46 个动作标志和上游 rule_based_agari 函数的结果。模型推理在另外的模块完成。最终出牌始终取与桌面规则引擎合法动作的交集。

执行 `node --test encoder/encoder.test.mjs` 检查输入验证、赤五、立直后的第二次决策、两个暗杠的选择和南四局和牌判断。构建产物不需要网络导入、共享内存或服务器推理。
