import { Link } from "@tanstack/react-router";
import type { Step } from "@/lib/student/paths";

/** The link to where a step is done; a plain element, so a Button can style it. */
export const stepLink = (step: Step, label: string) =>
  step.chapter ? (
    <Link to="/dashboard/cde/$module" params={{ module: step.chapter }}>
      {label}
    </Link>
  ) : (
    <Link to="/dashboard/graduation/$tool" params={{ tool: step.tool ?? "" }}>
      {label}
    </Link>
  );
