import type { ReactNode, SVGProps } from "react";

/** Gold line icons for the five-step method cards. They inherit the gold from `currentColor`. */
function MethodIcon({ children, ...props }: SVGProps<SVGSVGElement> & { children: ReactNode }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.5}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      {...props}
    >
      {children}
    </svg>
  );
}

/** II SEE: a windshield framing the road ahead. */
export function WindshieldIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <MethodIcon {...props}>
      <path d="M3 17.5 5 8c4.5-2.2 9.5-2.2 14 0l2 9.5" />
      <path d="M10.5 6.2h3" />
      <path d="M12 10v1.6M12 13.4V15M12 16.8v.7" />
      <path d="M8.5 17.5 11 10.5M15.5 17.5 13 10.5" />
    </MethodIcon>
  );
}

/** II LEARN: an open driving handbook. */
export function HandbookIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <MethodIcon {...props}>
      <path d="M12 6.5v12.5M12 6.5C9.700 5 6 4.800 3 5.800v12c3-1 6.700-.8 9 .7 2.300-1.500 6-1.700 9-.7v-12c-3-1-6.700-.8-9 .7Z" />
      <path d="M5.500 8.500c1.500-.3 3-.2 4.500.4M5.500 11.500c1.500-.3 3-.2 4.500.4M14 8.900c1.500-.6 3-.7 4.500-.4M14 11.900c1.500-.6 3-.7 4.500-.4" />
    </MethodIcon>
  );
}

/** II EXPERIENCE: a fork in the road, one decision splitting into two paths. */
export function ForkIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <MethodIcon {...props}>
      <path d="M12 21v-8.500M12 12.500 5.500 6M12 12.500 18.500 6" />
      <path d="M5 10.500V5.500h5M19 10.500V5.500h-5" />
      <path d="M12 18.500v.5" />
    </MethodIcon>
  );
}

/** II PRACTICE: a steering wheel with the coach's speech bubble. */
export function WheelCoachIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <MethodIcon {...props}>
      <circle cx="10" cy="15" r="6.500" />
      <circle cx="10" cy="15" r="1.500" />
      <path d="M3.600 14.200 8.500 15M16.400 14.200 11.500 15M10 16.500v5" />
      <path d="M14 3h7v5h-3.200L15.600 10V8H14Z" />
      <path d="M16 5.500h.01M17.500 5.500h.01M19 5.500h.01" strokeWidth={2.200} />
    </MethodIcon>
  );
}

/** II MASTER: a shield and check mark over lane lines. */
export function ShieldLanesIcon(props: SVGProps<SVGSVGElement>) {
  return (
    <MethodIcon {...props}>
      <path d="M12 3 18.500 5.500V11c0 3.600-2.500 6-6.500 7.500C8 17 5.500 14.600 5.500 11V5.500Z" />
      <path d="m9 11 2.200 2.200L15.200 9" />
      <path d="M3 21.500 5.500 18.500M21 21.500l-2.500-3M12 20.500v1" />
    </MethodIcon>
  );
}
