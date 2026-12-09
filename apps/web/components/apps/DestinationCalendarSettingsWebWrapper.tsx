import { useState } from "react";

import { aimRestrictDestinationChoices } from "@calcom/features/calendars/lib/aimDestinationChoices";
import { useLocale } from "@calcom/lib/hooks/useLocale";
import type { RouterOutputs } from "@calcom/trpc/react";
import { trpc } from "@calcom/trpc/react";
import useMeQuery from "@calcom/trpc/react/hooks/useMeQuery";
import {
  type ReminderMinutes,
  reminderSchema,
} from "@calcom/trpc/server/routers/viewer/calendars/setDestinationReminder.schema";
import { Button } from "@calcom/ui/components/button";
import { showToast } from "@calcom/ui/components/toast";
import { DestinationCalendarSettings } from "../../../../packages/platform/atoms/destination-calendar/DestinationCalendar";
import { AtomsWrapper } from "../../../../packages/platform/atoms/src/components/atoms-wrapper";
export const DestinationCalendarSettingsWebWrapper = ({
  connectedCalendars,
}: {
  connectedCalendars?: RouterOutputs["viewer"]["calendars"]["connectedCalendars"];
}): JSX.Element | null => {
  const { t } = useLocale();
  const { data: me } = useMeQuery();
  const calendars = trpc.viewer.calendars.connectedCalendars.useQuery(undefined, {
    initialData: connectedCalendars,
  });
  const utils = trpc.useUtils();
  // AIM: the choice is saved only with the Save button, and the result is always announced.
  // Upstream saved on every change without a word, so advisors could not tell whether it took
  // ("it doesn't save"). `pending` is the calendar picked but not saved yet.
  type Choice = { externalId: string; integration: string; delegationCredentialId?: string };
  const [pending, setPending] = useState<Choice | null>(null);
  const mutation = trpc.viewer.calendars.setDestinationCalendar.useMutation({
    onSuccess: async () => {
      await utils.viewer.calendars.connectedCalendars.invalidate();
      setPending(null);
      showToast("Saved. New bookings will be added to this calendar.", "success");
    },
    onError: (error) => {
      showToast(`Not saved: ${error.message}`, "error");
    },
  });

  const reminderMutation = trpc.viewer.calendars.setDestinationReminder.useMutation({
    onSuccess: () => {
      showToast(t("reminder_updated"), "success");
      utils.viewer.calendars.connectedCalendars.invalidate();
    },
    onError: () => {
      showToast(t("error_updating_reminder"), "error");
    },
  });

  if (!calendars.data?.connectedCalendars || calendars.data.connectedCalendars.length < 1) {
    return null;
  }

  const handleReminderChange = (value: ReminderMinutes): void => {
    const destCal = calendars.data.destinationCalendar;
    if (destCal?.credentialId) {
      reminderMutation.mutate({
        credentialId: destCal.credentialId,
        integration: destCal.integration,
        defaultReminder: value,
      });
    }
  };

  const validatedReminderValue = reminderSchema.safeParse(
    calendars.data.destinationCalendar?.customCalendarReminder
  );
  let reminderValue: ReminderMinutes = null;
  if (validatedReminderValue.success) {
    reminderValue = validatedReminderValue.data;
  }

  return (
    <AtomsWrapper>
      <DestinationCalendarSettings
        // AIM: every writable calendar, own Annuity Gator calendar first and listed once (aimDestinationChoices).
        connectedCalendars={aimRestrictDestinationChoices(calendars.data.connectedCalendars, me?.email)}
        isPending={mutation.isPending}
        destinationCalendar={calendars.data.destinationCalendar}
        value={pending?.externalId ?? calendars.data.destinationCalendar?.externalId}
        hidePlaceholder
        onChange={(choice) =>
          setPending(choice.externalId === calendars.data.destinationCalendar?.externalId ? null : choice)
        }
        onReminderChange={handleReminderChange}
        reminderValue={reminderValue}
        isReminderPending={reminderMutation.isPending}
      />
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <Button
          size="sm"
          disabled={!pending}
          loading={mutation.isPending}
          onClick={() => pending && mutation.mutate(pending)}>
          {t("save")}
        </Button>
        {pending ? (
          <span className="text-subtle text-sm">Not saved yet: press Save to use this calendar.</span>
        ) : null}
      </div>
      <p className="text-subtle mt-2 text-sm">
        Bookings added to a calendar other than your Annuity Gator calendar are not visible to the ops team.
      </p>
    </AtomsWrapper>
  );
};
