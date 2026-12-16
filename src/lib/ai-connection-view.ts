export type AiConnectionView = {
  id: string;
  provider: string;
  providerLabel: string;
  model: string;
  label: string;
  maskedKey: string;
  source: "environment" | "saved";
  status: string;
  active: boolean;
  removable: boolean;
};
