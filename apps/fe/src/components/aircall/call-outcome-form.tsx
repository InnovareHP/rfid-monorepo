import { getApiErrorMessage } from "@/lib/helper/helper";
import {
  type AircallRecordMatch,
  type CallConsent,
} from "@/services/aircall/aircall-service";
import { Button } from "@dashboard/ui/components/button";
import {
  DialogFormBody,
  DialogFormFooter,
} from "@dashboard/ui/components/dialog";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@dashboard/ui/components/form";
import {
  RadioGroup,
  RadioGroupItem,
} from "@dashboard/ui/components/radio-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@dashboard/ui/components/select";
import { Spinner } from "@dashboard/ui/components/spinner";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

const outcomeSchema = z.object({
  recordId: z.string().min(1, "Choose the record this call belongs to"),
  recording: z.enum(["GRANTED", "DECLINED", "SKIPPED"], {
    message: "Choose what happens to the recording",
  }),
});

type OutcomeValues = z.infer<typeof outcomeSchema>;

const RECORDING_OPTIONS = [
  { value: "GRANTED", label: "Caller agreed: save the recording" },
  { value: "DECLINED", label: "Caller declined: delete the recording" },
  { value: "SKIPPED", label: "Not asked: don't save the recording" },
] as const;

type CallOutcomeFormProps = {
  logCall: (values: {
    recordId: string;
    consent: CallConsent | null;
  }) => Promise<unknown>;
  candidates: AircallRecordMatch[];
  defaultRecordId: string;
  onDone: () => void;
};

export const CallOutcomeForm = ({
  logCall,
  candidates,
  defaultRecordId,
  onDone,
}: CallOutcomeFormProps) => {
  const queryClient = useQueryClient();
  const form = useForm<OutcomeValues>({
    resolver: zodResolver(outcomeSchema),
    defaultValues: { recordId: defaultRecordId },
  });

  const decideMutation = useMutation({
    mutationFn: (values: OutcomeValues) =>
      logCall({
        recordId: values.recordId,
        consent: values.recording === "SKIPPED" ? null : values.recording,
      }),
    onSuccess: (_data, values) => {
      queryClient.invalidateQueries({
        queryKey: ["activities", values.recordId],
      });
      toast.success(
        values.recording === "GRANTED"
          ? "Call logged. The recording appears on the record in a minute or two."
          : "Call logged without a recording."
      );
      onDone();
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Failed to log the call")),
  });

  return (
    <Form {...form}>
      <DialogFormBody className="space-y-5">
        <FormField
          control={form.control}
          name="recordId"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Record</FormLabel>
              <Select value={field.value} onValueChange={field.onChange}>
                <FormControl>
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder="Choose a record" />
                  </SelectTrigger>
                </FormControl>
                <SelectContent>
                  {candidates.map((candidate) => (
                    <SelectItem key={candidate.id} value={candidate.id}>
                      {candidate.recordName}
                      {candidate.moduleLabel && ` (${candidate.moduleLabel})`}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <FormMessage />
            </FormItem>
          )}
        />
        <FormField
          control={form.control}
          name="recording"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Recording</FormLabel>
              <FormDescription>
                The call is logged on the record whichever you choose.
              </FormDescription>
              <FormControl>
                <RadioGroup
                  value={field.value}
                  onValueChange={field.onChange}
                  className="gap-3"
                >
                  {RECORDING_OPTIONS.map((option) => (
                    <div key={option.value} className="flex items-center gap-2">
                      <RadioGroupItem
                        value={option.value}
                        id={`recording-${option.value}`}
                      />
                      <label
                        htmlFor={`recording-${option.value}`}
                        className="cursor-pointer text-sm text-foreground"
                      >
                        {option.label}
                      </label>
                    </div>
                  ))}
                </RadioGroup>
              </FormControl>
              <FormMessage />
            </FormItem>
          )}
        />
      </DialogFormBody>
      <DialogFormFooter>
        <Button
          onClick={form.handleSubmit((values) => decideMutation.mutate(values))}
          disabled={decideMutation.isPending}
        >
          {decideMutation.isPending && <Spinner />}
          Save
        </Button>
      </DialogFormFooter>
    </Form>
  );
};
