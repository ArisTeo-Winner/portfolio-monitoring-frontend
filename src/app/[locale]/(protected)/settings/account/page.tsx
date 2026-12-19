import { AccountSettingsForm } from "@/components/settings/account-settings-form";
import { DangerZoneCard } from "@/features/account-deletion/components/danger-zone-card";

export default function AccountSettingsPage() {
  return (
    <div className="space-y-4">
      <AccountSettingsForm />
      <DangerZoneCard />
    </div>
  );
}
