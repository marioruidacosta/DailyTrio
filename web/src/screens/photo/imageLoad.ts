/** Decodes a picked file or a made JPEG into an image the page can draw and the model can read. Rejects when it is not a picture. */
export function loadImage(source: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(source)
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      URL.revokeObjectURL(url)
      resolve(img)
    }
    img.onerror = () => {
      URL.revokeObjectURL(url)
      reject(new Error('not an image'))
    }
    img.src = url
  })
}
