import type { Look } from './Scenery';
import { TITLE } from './Title';

/** Where everything stands on this screen. The start screen and the intro share it, so one runs into the other without a jump. */
export function plan(w: number, h: number, top: number, bottom: number) {
  const wide = w >= 700, room = h - top - bottom, small = room < 700, dock = Math.min(w, 640) - 32;
  const panel = wide ? 480 : small ? 356 : 404, ledge = Math.max(top + 190, h - bottom - panel);
  const titleW = Math.min(w - 28, wide ? Math.min(680, (ledge - top) * 1.5) : 420), titleY = top + (small ? 40 : 54), art = ledge - top;
  const u = Math.max(0.72, Math.min(1.9, art / 330)), look: Look = { w, h, ledge, u };
  const beast = Math.min(art - (titleY - top) - titleW * TITLE * 0.66, 176 * u, 340);
  return { wide, small, dock, panel, ledge, titleW, titleY, look, beast, medal: Math.min(wide ? 104 : 84, (dock - 4 * 6) / 5) };
}
