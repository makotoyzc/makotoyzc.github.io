// Talk mode for the Rydberg page: the shared assets/talk.js, warming the exact solutions for
// the detuning sweeps when the talk opens.
import { initTalk as init } from "../assets/talk.js";
import { prefetch } from "./solver.js";

const GRID = Array.from({ length: 81 }, (_, k) => Math.round((-1 + 0.05 * k) * 100) / 100);

export const initTalk = () => init({ onOpen: () => prefetch(GRID) });
