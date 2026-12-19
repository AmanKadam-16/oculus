import { Waypoints } from "lucide-react";

interface OculusLogoProps {
  className?: string;
}

export function OculusLogo({ className = "h-8 w-8" }: OculusLogoProps) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-lg bg-zinc-900 text-white shadow-card dark:bg-zinc-100 dark:text-zinc-900 ${className}`}
      aria-hidden="true"
    >
      <Waypoints className="h-[18px] w-[18px]" strokeWidth={2} />
    </span>
  );
}
