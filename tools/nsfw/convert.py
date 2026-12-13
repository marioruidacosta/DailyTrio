import sys, hashlib
import tensorflow as tf
src, out = sys.argv[1], sys.argv[2]
conv = tf.lite.TFLiteConverter.from_saved_model(src)
conv.optimizations = [tf.lite.Optimize.DEFAULT]
conv.target_spec.supported_types = [tf.float16]
data = conv.convert()
open(out, "wb").write(data)
print(len(data), hashlib.sha256(data).hexdigest())
