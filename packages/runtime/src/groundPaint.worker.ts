/** Worker: paints one row band of the ground map off the main thread and transfers the pixels back. */
import { paintBand, type GroundSpec } from './groundPaint';

const scope = self as unknown as {
  onmessage: ((ev: MessageEvent) => void) | null;
  postMessage(msg: unknown, transfer?: Transferable[]): void;
};
scope.onmessage = (ev: MessageEvent) => {
  const { spec, y0, y1 } = ev.data as { spec: GroundSpec; y0: number; y1: number };
  const band = paintBand(spec, y0, y1);
  scope.postMessage({ y0, y1, rgba: band.rgba, my0: band.my0, maskRows: band.maskRows, maskRgba: band.maskRgba }, [band.rgba.buffer, band.maskRgba.buffer]);
};
