/**
 * One choice among a few, as a single control: the only toggle group on the
 * site (docs/adr/0044). The chosen segment is raised and set heavier, so
 * the state reads without colour.
 *
 * `label` names the group for a screen reader; `lead` prints it (or a term
 * that explains it) in front, for a choice the segments do not explain.
 */

import type { ReactNode } from "react";

type Props<T extends string | number> = {
  label: string;
  lead?: ReactNode;
  options: readonly { value: T; label: ReactNode }[];
  /** Null when none of them is in force, e.g. a window dragged by hand. */
  value: T | null;
  onChange: (value: T) => void;
};

export function Segmented<T extends string | number>({
  label,
  lead,
  options,
  value,
  onChange,
}: Props<T>) {
  return (
    <div className="seg-field">
      {lead && <span className="filter-label">{lead}</span>}
      <div className="seg" role="group" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            aria-pressed={value === o.value}
            onClick={() => onChange(o.value)}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
