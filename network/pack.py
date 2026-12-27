"""Rearrange the fixed S42 graph for the single-sample WebAssembly kernel."""
import hashlib, sys, pathlib, json
import numpy as np
import onnx

root = pathlib.Path(__file__).resolve().parent / 'model'
src = pathlib.Path(sys.argv[1]).read_bytes()
assert hashlib.sha256(src).hexdigest() == '30381bf21389e2d25d3edf48fed11bf772336ef3daeee67d1bdae7fb9dd30cb4'
model = onnx.load_from_string(src)
tensors = {x.name:onnx.numpy_helper.to_array(x) for x in model.graph.initializer}
weights = []
def consume(key):
    x = tensors.pop(key)
    if x.ndim == 3:  # groups of eight contiguous output channels
        x = x.reshape(-1,8,*x.shape[1:]).transpose(0,2,3,1)
    assert x.dtype == np.float32
    weights.append(x.astype('<f4',copy=False).tobytes())
def batch(key):
    for suffix in ['weight','bias','running_mean','running_var']:
        consume(key+'.'+suffix)
def linear(key):
    for suffix in ['weight','bias']:
        consume(key+'.'+suffix)
net = 'brain.encoder.net.'
consume(net+'0.weight')
for b in range(40):
    prefix = net+str(b+1)+'.'
    batch(prefix+'res_unit.0')
    # ONNX has already folded the second normalization into the first conv.
    consume('onnx::Conv_'+str(1888+3*b))
    consume('onnx::Conv_'+str(1889+3*b))
    consume(prefix+'res_unit.5.weight')
    linear(prefix+'ca.shared_mlp.0')
    linear(prefix+'ca.shared_mlp.2')
batch(net+'41')
linear(net+'43')
linear(net+'46')
linear('dqn.net')
assert not tensors
data = b''.join(weights)
print(len(data),len(data)//4, hashlib.sha256(data).hexdigest())
size = 1024*1024
root.mkdir(exist_ok=True)
parts = []
for idx, offset in enumerate(range(0,len(data),size)):
    chunk = data[offset:offset+size]
    digest = hashlib.sha256(chunk).hexdigest()
    name = f's42-{idx:02d}-{digest[:10]}.bin'
    (root / name).write_bytes(chunk)
    parts.append(dict(name=name, size=len(chunk), hash=digest))
(root/'parts.json').write_text(json.dumps(parts,indent=2)+'\n')
