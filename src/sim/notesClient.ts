import type { Advice } from "./notes";
import type { AdviceRequest } from "./notes.worker";

/** Asks for advice in a worker. Returns a function that abandons the request. */
export function requestAdvice(request: AdviceRequest, onDone: (advice: Advice | null) => void): () => void {
  const worker = new Worker(new URL("./notes.worker.ts", import.meta.url));
  const finish = (advice: Advice | null) => {
    worker.terminate();
    onDone(advice);
  };
  worker.onmessage = (event: MessageEvent<Advice | null>) => finish(event.data);
  worker.onerror = () => finish(null);
  worker.postMessage(request);
  return () => worker.terminate();
}
