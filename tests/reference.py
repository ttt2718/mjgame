"""Offline numerical check for the S42 browser implementation.

python tests/reference.py model.onnx decisions.bin [--atol 0.0005]

Each row is little-endian float32: 1012 x 34 observation (channel major),
46 binary mask entries, 46 browser Q values. Only legal scores are compared.
Uses ONNX for reading the original tensors and NumPy for every operation.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path

# Small matrices are much faster without a BLAS thread pool.
os.environ["OPENBLAS_NUM_THREADS"] = "1"
os.environ["MKL_NUM_THREADS"] = "1"

import numpy as np
import onnx

SHA256 = "30381bf21389e2d25d3edf48fed11bf772336ef3daeee67d1bdae7fb9dd30cb4"
RECORD = np.dtype([("obs", "<f4", (1012, 34)), ("mask", "<f4", 46), ("q", "<f4", 46)])


def mish(x):
    return x * np.tanh(np.logaddexp(0, x))


def conv(x, w, bias=None):
    # Gather zero-padded 3-tile windows and apply the original FP32 filters.
    n, channels, width = x.shape
    padded = np.pad(x, ((0, 0), (0, 0), (1, 1)))
    windows = np.lib.stride_tricks.sliding_window_view(padded, 3, axis=2)
    rows = windows.transpose(0, 2, 1, 3).reshape(n * width, 3 * channels)
    y = rows @ w.reshape(w.shape[0], -1).T
    if bias is not None:
        y += bias
    return y.reshape(n, width, -1).transpose(0, 2, 1)


def load_weights(path):
    if hashlib.sha256(path.read_bytes()).hexdigest() != SHA256:
        raise ValueError("Expected the original xzhe121/Mortal-S42-onnx FP32 graph")
    graph = onnx.load(path, load_external_data=False).graph
    w = {v.name: onnx.numpy_helper.to_array(v) for v in graph.initializer}
    # The exporter folded the middle batch norms into these convolutions.
    filters = [[w[key] for key in node.input[1:]] for node in graph.node if node.op_type == "Conv"]
    return w, filters


def evaluate(weights, obs, legal):
    w, filters = weights

    def linear(x, name):
        return x @ w[name + ".weight"].T + w[name + ".bias"]

    def norm(x, name):
        gain, bias, mean, var = (w[name + "." + key][None, :, None]
                                 for key in ("weight", "bias", "running_mean", "running_var"))
        return (x - mean) / np.sqrt(var + np.float32(0.001)) * gain + bias

    def attention(x, name):
        return linear(mish(linear(x, name + ".0")), name + ".2")

    base = "brain.encoder.net."
    x = conv(obs, *filters[0])
    for i in range(1, 41):
        name = base + str(i)
        y = conv(mish(norm(x, name + ".res_unit.0")), *filters[2*i - 1])
        y = conv(mish(y), *filters[2*i])
        mlp = name + ".ca.shared_mlp"
        logits = attention(y.mean(axis=2), mlp) + attention(y.max(axis=2), mlp)
        gate = np.exp(-np.logaddexp(0, -logits))
        x = x + y * gate[:, :, None]

    x = mish(conv(mish(norm(x, base + "41")), *filters[-1]))
    latent = mish(linear(x.reshape(len(x), -1), base + "46"))
    head = linear(latent, "dqn.net")
    value, advantage = head[:, :1], head[:, 1:]
    # Dueling DQN centers the advantage over the legal subset only.
    center = np.where(legal, advantage, 0).sum(axis=1, keepdims=True)
    center /= legal.sum(axis=1, keepdims=True).astype(np.float32)
    return np.where(legal, value + advantage - center, -np.inf)


def compare(weights, data):
    if not np.isfinite(data["obs"]).all() or not np.isin(data["mask"], [0, 1]).all():
        raise ValueError("Invalid observation or legal action mask")
    legal = data["mask"].astype(bool)
    if not legal.any(axis=1).all() or not np.isfinite(data["q"][legal]).all():
        raise ValueError("Every row must contain a legal action and finite legal scores")
    browser = np.where(legal, data["q"], -np.inf)
    reference = np.empty_like(browser)
    for i in range(0, len(data), 8):
        batch = slice(i, i + 8)
        reference[batch] = evaluate(weights, data["obs"][batch], legal[batch])
    if not np.isfinite(reference[legal]).all():
        raise ValueError("Reference scores must be finite on all legal actions")

    delta = np.zeros_like(reference)
    np.subtract(reference, browser, out=delta, where=legal)
    delta = np.abs(delta)
    row, action = map(int, np.unravel_index(np.argmax(np.where(legal, delta, -1)), delta.shape))
    # Stable sorting gives the lower action id priority for exactly equal Qs.
    # Illegal ids form identical tails on both sides even with < 5 legal moves.
    actual = np.argsort(-browser, axis=1, kind="stable")
    expected = np.argsort(-reference, axis=1, kind="stable")
    differences = np.flatnonzero(actual[:, 0] != expected[:, 0])
    return {
        "records": len(data),
        "multi_action_records": int((legal.sum(axis=1) > 1).sum()),
        "legal_scores": int(legal.sum()),
        "top1_matches": len(data) - len(differences),
        "top1_accuracy": 1 - len(differences) / len(data),
        "ordered_top5_matches": int((actual[:, :5] == expected[:, :5]).all(axis=1).sum()),
        "full_ranking_matches": int((actual == expected).all(axis=1).sum()),
        "mean_abs_error": float(delta[legal].mean(dtype=np.float64)),
        "max_abs_error": float(delta[row, action]),
        "worst": {"row": row, "action": action, "reference": float(reference[row, action]),
                  "browser": float(browser[row, action])},
        "first_top1_mismatches": [
            {"row": int(i), "reference": int(expected[i, 0]), "browser": int(actual[i, 0]),
             "regret": float(reference[i, expected[i, 0]] - reference[i, actual[i, 0]])}
            for i in differences[:10]
        ],
    }


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("model", type=Path)
    parser.add_argument("records", type=Path)
    parser.add_argument("--atol", type=float, default=0.0005)
    args = parser.parse_args()
    size = args.records.stat().st_size
    if not size or size % RECORD.itemsize:
        parser.error(f"Expected one or more complete {RECORD.itemsize}-byte records")
    report = compare(load_weights(args.model), np.memmap(args.records, dtype=RECORD, mode="r"))
    print(json.dumps(report, indent=2))
    if report["max_abs_error"] > args.atol or report["top1_matches"] != report["records"]:
        raise SystemExit(1)
