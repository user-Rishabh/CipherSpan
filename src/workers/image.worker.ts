import { decodeImage } from '@/adapters/local/image-decoder'
import { serveImages, type ImageWorkerScope } from '@/core/similarity/image-worker-host'

// The project compiles against the DOM library, which types `self` as a window.
serveImages(self as unknown as ImageWorkerScope, decodeImage)
