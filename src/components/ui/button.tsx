import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center cursor-pointer gap-2 whitespace-nowrap rounded-xl text-sm font-medium transition-all disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg:not([class*='size-'])]:size-4 shrink-0 [&_svg]:shrink-0 outline-none focus-visible:border-ring focus-visible:ring-ring/50 focus-visible:ring-[3px] aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive",
  {
    variants: {
      variant: {
        // Metallic gold with dark-green text, like the "Drive safer." ribbon on the logo.
        default:
          "bg-[linear-gradient(180deg,#ffe08a_0%,#f1bd2a_48%,#c98a0b_100%)] font-semibold text-primary-foreground shadow-[inset_0_1px_0_rgb(255_255_255_/_0.55),0_6px_18px_-8px_rgb(241_189_42_/_0.6)] hover:brightness-110 active:brightness-95",
        destructive:
          "bg-destructive font-semibold text-[#2a0606] hover:brightness-110 focus-visible:ring-destructive/30",
        outline:
          "border border-gold/55 bg-transparent text-foreground hover:bg-gold/10 hover:border-gold",
        secondary:
          "border border-emerald/40 bg-brand-green/40 text-foreground hover:bg-brand-green/60",
        ghost:
          "text-foreground hover:bg-gold/10",
        link: "text-primary underline-offset-4 hover:underline",
      },
      size: {
        default: "h-9 px-4 py-2 has-[>svg]:px-3",
        sm: "h-8 rounded-md gap-1.5 px-3 has-[>svg]:px-2.5",
        lg: "h-10 rounded-lg px-6 has-[>svg]:px-4",
        icon: "size-9",
        "icon-sm": "size-8",
        "icon-lg": "size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

function Button({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean;
  }) {
  const Comp = asChild ? Slot : "button";

  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  );
}

export { Button, buttonVariants };
