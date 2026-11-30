// Interactive simulators for lessons ("sim" blocks). Each one lets the learner run a mechanism and watch it work.
// Add a simulator here and reference its id from a lesson with sim("<id>", title, task).
import type { ReactNode } from "react";
import { RateLimiterSimulator } from "./RateLimiterSimulator";

const SIMULATORS: Record<string, () => ReactNode> = {
  "rate-limiter": () => <RateLimiterSimulator />,
};

export const SIMULATOR_IDS = Object.keys(SIMULATORS);

export default function Simulator({ id }: { id: string }) {
  const render = SIMULATORS[id];
  return render ? <>{render()}</> : <p className="muted">ההדמיה הזאת עוד לא זמינה.</p>;
}
