import { cn } from "@/lib/utils";

export function Card({ className, ...props }: React.ComponentProps<"section">) {
  return (
    <section
      className={cn("rounded-xl border border-border bg-card shadow-[0_1px_0_rgba(28,25,21,0.04)]", className)}
      {...props}
    />
  );
}
