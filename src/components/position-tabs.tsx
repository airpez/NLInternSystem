"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";

import { Badge } from "@/components/ui/badge";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { positionTab, type PositionTab } from "@/lib/employment-type";

export function PositionTabs({
  tab,
  applicantCount,
  form,
  scoring,
  applicants,
}: {
  tab: PositionTab;
  applicantCount: number;
  form: React.ReactNode;
  scoring: React.ReactNode;
  applicants: React.ReactNode;
}) {
  const router = useRouter();
  const pathname = usePathname();
  const searchParams = useSearchParams();

  function selectTab(next: string) {
    const value = positionTab(next);
    const params = new URLSearchParams(searchParams.toString());
    params.set("tab", value);
    for (const key of ["formNotice", "added", "changed", "removed", "lost", "hasRubric"]) params.delete(key);
    router.push(`${pathname}?${params.toString()}`);
  }

  return (
    <Tabs value={tab} onValueChange={selectTab}>
      <TabsList aria-label="Position sections">
        <TabsTrigger value="form">Form Controls</TabsTrigger>
        <TabsTrigger value="scoring">Scoring Rubric</TabsTrigger>
        <TabsTrigger value="applicants">
          Applicants
          <Badge variant="neutral">{applicantCount}</Badge>
        </TabsTrigger>
      </TabsList>
      <TabsContent value="form">{form}</TabsContent>
      <TabsContent value="scoring">{scoring}</TabsContent>
      <TabsContent value="applicants">{applicants}</TabsContent>
    </Tabs>
  );
}
