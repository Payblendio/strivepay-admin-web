import type { ComponentType } from "react";
import { IconCheck } from "@tabler/icons-react";

export type StepperItem = { key: string; label: string; icon: ComponentType<{ size?: number; stroke?: number }> };

/**
 * Horizontal progress through a multi-step form. Finished steps show a tick, the current step is filled and
 * announced to screen readers, later steps are outlined. `complete` ticks every step (the form is finished).
 */
export function Stepper({ steps, current, complete = false }: { steps: StepperItem[]; current: number; complete?: boolean }) {
  return (
    <ol className="ops-stepper" aria-label="Progress">
      {steps.map((step, index) => {
        const state = complete || index < current ? "done" : index === current ? "current" : "todo";
        const Icon = step.icon;
        return (
          <li key={step.key} className={`ops-step ${state}`} aria-current={state === "current" ? "step" : undefined}>
            <span className="ops-step-dot" aria-hidden="true">{state === "done" ? <IconCheck size={18} stroke={2.6} /> : <Icon size={18} stroke={2} />}</span>
            <span className="ops-step-label">
              <small>Step {index + 1}</small>
              <strong>{step.label}</strong>
            </span>
            <span className="ops-sr-only">{state === "done" ? "completed" : state === "current" ? "current step" : "not started"}</span>
          </li>
        );
      })}
    </ol>
  );
}
