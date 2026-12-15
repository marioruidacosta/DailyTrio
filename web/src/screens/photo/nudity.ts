import type { NSFWJS } from 'nsfwjs/core'
import { reloadIfUpdatePending } from '../../pwa/register'

/** Where the site serves the MobileNetV2 (224) files (`scripts/copy-assets.mjs` puts them there). Never a CDN. */
const modelUrl = () => `${import.meta.env.BASE_URL}nsfw/`

/** The model's class names mapped to the Android score names (drawings, hentai, neutral, porn, sexy). */
const SCORE_NAMES: Record<string, string> = {
  Drawing: 'drawings', Hentai: 'hentai', Neutral: 'neutral', Porn: 'porn', Sexy: 'sexy',
}

let model: Promise<NSFWJS> | null = null

/**
 * The model, loaded once per page. TensorFlow.js and nsfwjs are about 1.5 MB of script and the model 3.5 MB,
 * so both are imported here and only here, and only when something asks: the Today and Board screens never do.
 * `nsfwjs/core` is used because the package's main entry also bundles the model files as script.
 */
function loadModel(): Promise<NSFWJS> {
  model ??= (async () => {
    const [tf, nsfw] = await Promise.all([import('@tensorflow/tfjs'), import('nsfwjs/core')])
    await tf.ready()
    return nsfw.load(modelUrl(), { size: 224 })
  })().catch((e) => {
    model = null // a failed load (offline) is tried again next time
    // After a deploy the old lazy chunks are gone from the site: only the new build can load the model. The photo
    // screen holds no typed input, so reloading now loses nothing.
    reloadIfUpdatePending()
    throw e
  })
  return model
}

/** Starts the model load ahead of the first check; a failure here is left for the check itself to report. */
export function warmUpNudityModel(): void {
  loadModel().catch(() => undefined)
}

/** The model's probability for each class, by Android's names. Throws when the model cannot load or run. */
export async function checkNudity(img: HTMLImageElement): Promise<Record<string, number>> {
  const predictions = await (await loadModel()).classify(img, 5)
  const scores: Record<string, number> = {}
  for (const p of predictions) scores[SCORE_NAMES[p.className] ?? p.className.toLowerCase()] = p.probability
  return scores
}
