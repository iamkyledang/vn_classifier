/** Promise wrapper around the training worker. */
let worker;
let seq = 0;
const pending = new Map();

function getWorker() {
  if (!worker) {
    worker = new Worker(new URL('../workers/train-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const job = pending.get(data.id);
      if (!job) return;
      if (data.type === 'progress') job.onProgress?.(data.msg, data.progress);
      else {
        pending.delete(data.id);
        if (data.type === 'done') job.resolve(data.result);
        else job.reject(new Error(data.error));
      }
    };
    worker.onerror = (e) => {
      pending.forEach((job) => job.reject(new Error(e.message || 'Worker failed')));
      pending.clear();
    };
  }
  return worker;
}

export function runJob(type, payload, onProgress) {
  return new Promise((resolve, reject) => {
    seq += 1;
    pending.set(seq, { resolve, reject, onProgress });
    getWorker().postMessage({ id: seq, type, payload });
  });
}
