import sys, numpy as np, tensorflow as tf
a = tf.lite.Interpreter(model_path=sys.argv[1]); b = tf.lite.Interpreter(model_path=sys.argv[2])
for i in (a, b): i.allocate_tensors()
print("in", a.get_input_details()[0]["shape"], a.get_input_details()[0]["dtype"].__name__)
print("out", a.get_output_details()[0]["shape"], a.get_output_details()[0]["dtype"].__name__)
rng = np.random.default_rng(1)
worst = 0
for n in range(6):
    x = rng.random((1, 224, 224, 3), dtype=np.float32) if n < 3 else np.clip(rng.normal(0.5, 0.3, (1,224,224,3)), 0, 1).astype(np.float32)
    r = []
    for i in (a, b):
        i.set_tensor(i.get_input_details()[0]["index"], x); i.invoke()
        r.append(i.get_tensor(i.get_output_details()[0]["index"])[0])
    print(np.round(r[0], 4), np.round(r[1], 4)); worst = max(worst, float(np.abs(r[0]-r[1]).max()))
print("max abs diff", worst)
