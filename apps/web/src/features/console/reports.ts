// The engine reports what it has scheduled, and the page shows it once it is
// heard.
import type { HitKind, StepReport } from '../../shared/engine/core';

export type Report = { readonly t: number } & (
  | { readonly kind: 'step'; readonly step: StepReport }
  | { readonly kind: HitKind; readonly value?: number }
);

const waiting: Array<Report> = [];

export const report = (one: Report) => {
  waiting.push(one);
};

export const nextHeard = (now: number) => {
  waiting.sort((a, b) => a.t - b.t);
  return waiting.length > 0 && waiting[0].t <= now
    ? waiting.shift()
    : undefined;
};

export const forgetReports = () => {
  waiting.length = 0;
};

export const forgetCounts = () => {
  const others = waiting.filter(({ kind }) => kind !== 'count');
  waiting.splice(0, waiting.length, ...others);
};
