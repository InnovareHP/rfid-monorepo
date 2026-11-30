import { IntegrationCard } from "@/components/integrations/integration-card";
import { ProviderLogo } from "@/components/integrations/provider-logo";
import { getApiErrorMessage } from "@/lib/helper/helper";
import {
  connectAircall,
  disconnectAircall,
  type AircallStatus,
} from "@/services/aircall/aircall-service";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@dashboard/ui/components/form";
import { Input } from "@dashboard/ui/components/input";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Phone } from "lucide-react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

const connectSchema = z.object({
  apiId: z.string().trim().min(1, "API ID is required"),
  apiToken: z.string().trim().min(1, "API token is required"),
});

type ConnectValues = z.infer<typeof connectSchema>;

type AircallConnectCardProps = {
  status?: AircallStatus;
  canManage: boolean;
};

export const AircallConnectCard = ({
  status,
  canManage,
}: AircallConnectCardProps) => {
  const queryClient = useQueryClient();
  const form = useForm<ConnectValues>({
    resolver: zodResolver(connectSchema),
    defaultValues: { apiId: "", apiToken: "" },
    mode: "onChange",
  });

  const invalidate = () => {
    queryClient.invalidateQueries({ queryKey: ["aircall-status"] });
    queryClient.invalidateQueries({ queryKey: ["aircall-users"] });
    queryClient.invalidateQueries({ queryKey: ["aircall-me"] });
  };

  const connectMutation = useMutation({
    mutationFn: connectAircall,
    onSuccess: () => {
      invalidate();
      form.reset();
      toast.success("Aircall connected");
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Failed to connect Aircall")),
  });

  const disconnectMutation = useMutation({
    mutationFn: disconnectAircall,
    onSuccess: () => {
      invalidate();
      toast.success("Aircall disconnected");
    },
    onError: (error) =>
      toast.error(getApiErrorMessage(error, "Failed to disconnect Aircall")),
  });

  return (
    <IntegrationCard
      name="Aircall"
      description="Call from records with the Aircall dialer and save consented recordings. Paste an API ID and token from the Aircall Dashboard (owner or admin only)."
      logo={
        <ProviderLogo
          src="/branding/Integrations/aircall.png"
          alt="Aircall"
          fallback={<Phone className="size-8 text-primary" />}
        />
      }
      connected={Boolean(status?.connected)}
      connectedDetail={`Connected with API ID ending in …${status?.apiIdLast4 ?? ""}`}
      onConnect={form.handleSubmit((values) => connectMutation.mutate(values))}
      onDisconnect={() => disconnectMutation.mutate()}
      isConnecting={connectMutation.isPending}
      isDisconnecting={disconnectMutation.isPending}
      disabled={!canManage || !form.formState.isValid}
      disabledHint={
        canManage ? undefined : "Only an owner or admin can connect Aircall."
      }
    >
      {!status?.connected && canManage && (
        <Form {...form}>
          <form className="mt-4 space-y-3">
            <FormField
              control={form.control}
              name="apiId"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>API ID</FormLabel>
                  <FormControl>
                    <Input autoComplete="off" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="apiToken"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>API token</FormLabel>
                  <FormControl>
                    <Input type="password" autoComplete="off" {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </form>
        </Form>
      )}
    </IntegrationCard>
  );
};
