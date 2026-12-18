"use client";

import {
  COUNTER_QR_PRESET,
  FEATURE_GROUP_LABELS,
  FEATURES,
  normalizeHiddenFeatures,
  type FeatureGroup,
} from "@nodedr-restaurant/types";
import { SettingsTabs } from "@/components/settings/settings-tabs";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { QueryError } from "@/components/ui/query-error";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { useBranch } from "@/hooks/use-branch";
import { useSettings, useUpdateBranchSettings } from "@/hooks/use-settings";
import { useI18n } from "@/lib/i18n/context";
import { toast } from "@/lib/toast";

const GROUPS = Object.keys(FEATURE_GROUP_LABELS) as FeatureGroup[];

// Settings > Features: switch off what this branch does not use so menus,
// settings tabs and the dashboard only show what is needed. Display only:
// nothing is deleted and a hidden page still opens from a saved link.
export default function FeaturesSettingsPage() {
  const { t } = useI18n();
  const { branchId } = useBranch();
  const { data, isLoading, isError, error, refetch, isFetching } = useSettings(branchId);
  const update = useUpdateBranchSettings(branchId);
  const hidden = data?.branch.hiddenFeatures ?? [];

  const save = (next: string[], message: string) =>
    update.mutate(
      { hiddenFeatures: normalizeHiddenFeatures(next) },
      {
        onSuccess: () => toast.success(message),
        onError: (e) => toast.error(e instanceof Error ? e.message : t("Could not save")),
      },
    );

  const toggle = (key: string, label: string, shown: boolean) =>
    save(
      shown ? hidden.filter((k) => k !== key) : [...hidden, key],
      shown ? t("{name} shown", { name: t(label) }) : t("{name} hidden", { name: t(label) }),
    );

  return (
    <div className="flex flex-col gap-6">
      <div>
        <h1 className="text-[32px] font-semibold tracking-tight text-foreground">{t("Settings")}</h1>
        <p className="text-sm text-muted-foreground">{t("Restaurant, branch, and staff configuration")}</p>
      </div>

      <SettingsTabs />

      <Card className="flex flex-col gap-4 p-6">
        <div className="flex flex-col gap-1">
          <h2 className="text-[18px] font-medium text-foreground">{t("Features")}</h2>
          <p className="text-sm text-muted-foreground">
            {t("Turn off what this branch does not use. A feature that is off leaves the menu, the settings tabs and the dashboard for everyone at this branch. Nothing is deleted or stopped: its data stays, orders keep working, and you can turn it back on here any time.")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!data || update.isPending}
            onClick={() => save([...COUNTER_QR_PRESET], t("Showing only what a counter / QR outlet needs"))}
          >
            {t("Counter / QR outlet only")}
          </Button>
          <Button
            type="button"
            size="sm"
            variant="outline"
            disabled={!data || update.isPending || hidden.length === 0}
            onClick={() => save([], t("All features shown"))}
          >
            {t("Show all")}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          {t("Counter / QR outlet only keeps POS, orders, tables, menu, kitchen display, reports, QR ordering and printing, and hides the rest.")}{" "}
          {t("POS and Settings are always shown.")}
        </p>
      </Card>

      {isError ? (
        <QueryError error={error} what={t("the settings")} onRetry={() => void refetch()} retrying={isFetching} />
      ) : isLoading || !data ? (
        <Skeleton className="h-96 rounded-xl" />
      ) : (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {GROUPS.map((group) => (
            <Card key={group} className="flex flex-col gap-3 p-6">
              <h3 className="text-base font-semibold text-foreground">{t(FEATURE_GROUP_LABELS[group])}</h3>
              {FEATURES.filter((f) => f.group === group).map((f) => {
                const shown = !hidden.includes(f.key);
                const id = `feature-${f.key}`;
                return (
                  <div key={f.key} className="flex items-center justify-between gap-4 rounded-lg border border-border p-3">
                    <div className="flex min-w-0 flex-col gap-0.5">
                      <Label htmlFor={id}>{t(f.label)}</Label>
                      <p className="text-xs text-muted-foreground">{t(f.description)}</p>
                    </div>
                    <Switch
                      id={id}
                      checked={shown}
                      disabled={update.isPending}
                      onCheckedChange={(v) => toggle(f.key, f.label, v)}
                    />
                  </div>
                );
              })}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
