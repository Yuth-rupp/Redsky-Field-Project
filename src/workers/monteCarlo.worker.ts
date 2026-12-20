import { runMonteCarloSimulation, type MonteCarloInput } from '../lib/monteCarlo';

self.onmessage = (event: MessageEvent<{ requestId: number; input: MonteCarloInput }>) => {
  const { requestId, input } = event.data;
  const result = runMonteCarloSimulation(input);
  self.postMessage({ requestId, result });
};
