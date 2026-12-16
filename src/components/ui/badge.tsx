import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva("inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium", {
  variants: {
    variant: {
      neutral: "bg-[#ece7dc] text-[#3d3832]",
      accent: "bg-[#d7e6e4] text-[#14343a]",
      warning: "bg-warning-bg text-warning",
      muted: "border border-[#c9bfb0] bg-transparent text-[#6f675e]",
      accentOutline: "border border-[#1f6f78] bg-[#f4fbfa] text-[#14343a]",
    },
  },
  defaultVariants: { variant: "neutral" },
});

export function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}
