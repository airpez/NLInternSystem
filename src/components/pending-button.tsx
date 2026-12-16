"use client";

import { useFormStatus } from "react-dom";

import { Button } from "@/components/ui/button";

export function PendingButton({
  idle,
  pending,
  variant = "outline",
}: {
  idle: string;
  pending: string;
  variant?: "outline" | "default" | "ghost";
}) {
  const status = useFormStatus();
  return (
    <Button disabled={status.pending} type="submit" variant={variant}>
      {status.pending ? pending : idle}
    </Button>
  );
}
