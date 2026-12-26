// Builds and draws the 3D characters in the background, so the page never freezes.
import { createSanta } from './santaModel';
import { createSleigh } from './sleighModel';
import { createPeek } from './peekModel';

const create = { santa: createSanta, sleigh: createSleigh, peek: createPeek };
let model;

self.onmessage = ({ data }) => {
  if (data.canvas) model = create[data.kind](data.canvas, data.view);
  if (data.size) model.resize(data.size);
  if (data.pose) model.update(data.pose);
  if (data.pose) self.postMessage('drawn');
};
