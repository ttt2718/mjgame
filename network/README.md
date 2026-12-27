# Mortal v4 · S42 端侧网络

雀研使用 [haor/Mortal-S42](https://huggingface.co/haor/Mortal-S42/tree/524981f21a929e3c3b269f65af79b84163bd02ca) 的 S42.8k，四人半庄、40 个残差块、192 通道、Dueling DQN。[模型说明](./model-identity.json) 与 [原声明](./NOTICE) 随权重保留。2026-12-27 适配浏览器的变更包括将 [xzhe121 的 ONNX 版](https://huggingface.co/xzhe121/Mortal-S42-onnx/tree/2f7ad48bc29dadd9805b1897f3c5b97b76c0d41a) 浮点张量按 SIMD 读取顺序排列并分包，使用 C 和 JS 实现单样本前向计算。没有重新训练或量化。模型权重采用 [Apache 2.0](LICENSE)，网络结构来自 [Mortal](https://github.com/Equim-chan/Mortal/blob/0cff2b52982be5b1163aa9a62fb01f03ce91e0d2/mortal/model.py)，Copyright © 2021–2022 Equim。集成和推理代码使用 [GNU AGPL v3 或更新版本](LICENSE.AGPL)。

常规构建直接使用已提交的二进制文件。选择重建时，从项目根目录运行以下命令，使用 Zig 0.14.1、Python 3.12、onnx 1.19.1 与 numpy。

```sh
curl -fL https://huggingface.co/xzhe121/Mortal-S42-onnx/resolve/2f7ad48bc29dadd9805b1897f3c5b97b76c0d41a/model.onnx -o /tmp/s42.onnx
python network/pack.py /tmp/s42.onnx
sh network/build.sh
npm run build
```

打包脚本会核对 ONNX 原件的 SHA-256。按照 parts.json 顺序连接权重应有 43,374,780 字节，SHA-256 为 `f56e26ed940d8a2c513ee75baf991a93c5e483744d6d89af59e566856cd487d7`。前向计算只需导入标准数学函数 Math.exp。单线程 Worker 在一块连续内存上复用权重，无需 GPU、共享内存或远程计算。编码器的编译说明见 [encoder](../encoder/README.md)，精度检查见 [独立计算脚本](../tests/reference.py)。
