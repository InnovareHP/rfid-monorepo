import { getApiErrorMessage } from "@/lib/helper/helper";
import {
  decideAircallCall,
  type AircallRecordMatch,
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
  consent: z.enum(["GRANTED", "DECLINED"], {
    message: "Say whether the caller agreed to be recorded",
  }),
});

type OutcomeValues = z.infer<typeof outcomeSchema>;

const CONSENT_OPTIONS = [
  { value: "GRANTED", label: "Yes, save the recording" },
  { value: "DECLINED", label: "No, delete the recording" },
] as const;

type CallOutcomeFormProps = {
  callId: number;
  candidates: AircallRecordMatch[];
  defaultRecordId: string;
  onDone: () => void;
};

export const CallOutcomeForm = ({
  callId,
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
    mutationFn: (values: OutcomeValues) => decideAircallCall(callId, values),
    onSuccess: (_data, values) => {
      queryClient.invalidateQueries({
        queryKey: ["activities", values.recordId],
      });
      toast.success(
        values.consent === "GRANTED"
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
          name="consent"
          render={({ field }) => (
            <FormItem>
              <FormLabel>Did the caller agree to be recorded?</FormLabel>
              <FormDescription>
                Either way the call is logged on the record.
              </FormDescription>
              <FormControl>
                <RadioGroup
                  value={field.value}
                  onValueChange={field.onChange}
                  className="gap-3"
                >
                  {CONSENT_OPTIONS.map((option) => (
                    <div key={option.value} className="flex items-center gap-2">
                      <RadioGroupItem
                        value={option.value}
                        id={`consent-${option.value}`}
                      />
                      <label
                        htmlFor={`consent-${option.value}`}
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
        <Button type="button" variant="outline" onClick={onDone}>
          Don't log
        </Button>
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
