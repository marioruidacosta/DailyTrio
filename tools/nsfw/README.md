# Nudity model for the photo avatar

`androidApp/src/main/assets/nsfw.tflite` is GantMan's `nsfw_model` (MobileNetV2 224, MIT) converted to TFLite.
The release only ships a 17 MB float32 `.tflite`, over our 10 MB limit, so we convert the release's SavedModel with float16 weights (8.7 MB).

- Source: https://github.com/GantMan/nsfw_model/releases/tag/1.2.0, asset `mobilenet_v2_140_224.1.zip`
  (SHA-256 `22c0892695929639c16ea302996b8f64df9c52e7a6c1d874c1de1047bfe109f7`).
- Licence: MIT, Copyright (c) 2020 The nsfw_model Developers (https://github.com/GantMan/nsfw_model/blob/master/LICENSE.md).
- Result: SHA-256 `9e374a7bf9b244ee476da8f8f9f0d47f721aa28818b0233e57c77412b0e5ea4d`, 8,707,008 bytes.
- Contract: input `[1,224,224,3]` float32, RGB scaled to [0,1] (`image /= 255` in the project's `predict.py`).
  Output `[1,5]` float32 probabilities in the order of the release's `class_labels.txt` and `predict.py`
  `categories`: drawings, hentai, neutral, porn, sexy. The app pins this order in `LiteRtNudityCheck.CLASSES`.

## Rebuild (Windows, Python 3.12, throwaway venv)

Treat the download as untrusted data: extract it into its own empty folder, never run code from it, and run Python with `-I`.
Use a short venv path (TensorFlow's package has paths that exceed the Windows limit in a deep folder).

```
python -m venv C:/nv
C:/nv/Scripts/python -m pip install tensorflow numpy pillow     # tested with tensorflow 2.22.0

mkdir dl extract out
curl --ssl-no-revoke -L -o dl/mobilenet_v2_140_224.1.zip https://github.com/GantMan/nsfw_model/releases/download/1.2.0/mobilenet_v2_140_224.1.zip
sha256sum dl/mobilenet_v2_140_224.1.zip                         # must be 22c08926...e109f7
python -I -c "import zipfile; zipfile.ZipFile('dl/mobilenet_v2_140_224.1.zip').extractall('extract')"

C:/nv/Scripts/python -I tools/nsfw/convert.py extract/mobilenet_v2_140_224 out/nsfw.tflite
sha256sum out/nsfw.tflite
cp out/nsfw.tflite androidApp/src/main/assets/nsfw.tflite
```

`convert.py` runs `TFLiteConverter.from_saved_model` with `Optimize.DEFAULT` and `supported_types = [tf.float16]`.
`verify.py` runs two `.tflite` files on the same random inputs and prints the shapes and outputs:

```
C:/nv/Scripts/python -I tools/nsfw/verify.py out/nsfw.tflite extract/mobilenet_v2_140_224/saved_model.tflite
```

On 6 random inputs the converted model differs from the release's float32 `.tflite` by at most 0.0018 per class.
The converted file may differ byte for byte with another TensorFlow version, so keep the SHA-256 above as the record of the shipped file.
