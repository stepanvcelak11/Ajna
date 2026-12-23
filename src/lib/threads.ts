// Run the on-device models on several CPU cores when the page is cross-origin isolated
// (the service worker adds the headers). Otherwise ONNX Runtime falls back to one thread.
export function enableThreads(env: { backends: { onnx: unknown }; remoteHost?: string }) {
  // tests can serve the models from a local server
  try {
    const host = localStorage.getItem('ajna-model-host');
    if (host) env.remoteHost = host;
  } catch {
    /* ignore */
  }
  const wasm = (env.backends.onnx as { wasm?: { numThreads?: number } }).wasm;
  if (!wasm) return;
  wasm.numThreads = self.crossOriginIsolated ? Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1)) : 1;
}
