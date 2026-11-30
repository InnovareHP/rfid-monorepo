// Limited features a super admin switches on per organization, independent of plan.
export const ORG_FEATURE_FLAGS = ["aircall"] as const;

export type OrgFeatureFlag = (typeof ORG_FEATURE_FLAGS)[number];

export const ORG_FEATURE_FLAG_LABELS: Record<OrgFeatureFlag, string> = {
  aircall: "Aircall calling & call recordings",
};

export const isOrgFeatureFlag = (value: unknown): value is OrgFeatureFlag =>
  ORG_FEATURE_FLAGS.includes(value as OrgFeatureFlag);
