import type { ComponentProps } from "react";

// Permission and CSP headers take effect on document navigations.
export function DocumentLink(props: ComponentProps<"a">) {
  return <a {...props} />;
}
