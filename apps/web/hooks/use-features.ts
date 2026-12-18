"use client";

import { isFeatureHidden, isHrefVisible } from "@nodedr-restaurant/types";
import { useBranch } from "@/hooks/use-branch";
import { useDisplaySettings } from "@/hooks/use-settings";

const NONE: string[] = [];

// Features the current branch hides from menus (Settings > Features). Display
// only: a hidden page still opens from a saved link.
export function useFeatures() {
  const { branchId } = useBranch();
  const { data } = useDisplaySettings(branchId);
  const hidden = data?.branch.hiddenFeatures ?? NONE;
  return {
    hidden,
    isHidden: (key: string) => isFeatureHidden(hidden, key),
    showsHref: (href: string) => isHrefVisible(hidden, href),
  };
}
