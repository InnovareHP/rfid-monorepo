import { useEntitlement } from "@/hooks/use-entitlement";
import type { ExportRange } from "@/lib/helper/csv-download";
import { Button } from "@dashboard/ui/components/button";
import { Checkbox } from "@dashboard/ui/components/checkbox";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@dashboard/ui/components/form";
import { Input } from "@dashboard/ui/components/input";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@dashboard/ui/components/popover";
import { zodResolver } from "@hookform/resolvers/zod";
import { useRouteContext } from "@tanstack/react-router";
import { Download } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

export type { ExportRange };

type ExportCsvButtonProps = {
  onExport: (range: ExportRange) => void;
  columns: string[];
  label?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  className?: string;
};

// Unchecked columns are stored rather than checked ones, so a column that loads later starts included.
const exportSchema = (columns: string[]) =>
  z
    .object({
      from: z.string(),
      to: z.string(),
      excluded: z.array(z.string()),
    })
    .refine((v) => !v.from || !v.to || v.from <= v.to, {
      path: ["to"],
      message: "From must be on or before To.",
    })
    .refine((v) => columns.some((c) => !v.excluded.includes(c)), {
      path: ["excluded"],
      message: "Pick at least one column.",
    });

type ExportFormValues = z.infer<ReturnType<typeof exportSchema>>;

// One gate for every export surface. The plan check lived on the master list
// alone, so four other buttons shipped the feature to plans that had not bought
// it. A plan without export does not see the button at all.
export const ExportCsvButton = ({
  onExport,
  columns,
  label = "Export CSV",
  variant,
  className,
}: ExportCsvButtonProps) => {
  const { activeOrganizationId } = useRouteContext({ from: "__root__" }) as {
    activeOrganizationId: string | null;
  };
  const entitled = useEntitlement(activeOrganizationId ?? "").has("export");

  const [open, setOpen] = useState(false);
  const form = useForm<ExportFormValues>({
    resolver: zodResolver(exportSchema(columns)),
    defaultValues: { from: "", to: "", excluded: [] },
  });
  const [from, to] = form.watch(["from", "to"]);

  if (!entitled) return null;

  const runExport = (values: ExportFormValues) => {
    onExport({
      from: values.from || undefined,
      to: values.to || undefined,
      columns: values.excluded.length
        ? columns.filter((c) => !values.excluded.includes(c))
        : undefined,
    });
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant={variant} className={className}>
          <Download className="h-4 w-4" />
          {label}
        </Button>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-72">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(runExport)} className="space-y-4">
            <div className="space-y-1">
              <p className="text-sm font-medium text-foreground">Date range</p>
              <p className="text-xs text-muted-foreground">
                Leave both empty to export every row.
              </p>
            </div>

            <FormField
              control={form.control}
              name="from"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>From</FormLabel>
                  <FormControl>
                    <Input type="date" max={to || undefined} {...field} />
                  </FormControl>
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="to"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>To</FormLabel>
                  <FormControl>
                    <Input type="date" min={from || undefined} {...field} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="excluded"
              render={({ field }) => (
                <FormItem>
                  <div className="flex items-center justify-between">
                    <FormLabel>Columns</FormLabel>
                    <div className="flex gap-1">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => field.onChange([])}
                      >
                        All
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => field.onChange(columns)}
                      >
                        None
                      </Button>
                    </div>
                  </div>
                  <div className="max-h-48 space-y-2 overflow-y-auto rounded-md border border-border p-2">
                    {columns.map((column) => (
                      <label
                        key={column}
                        className="flex items-center gap-2 text-sm text-foreground"
                      >
                        <Checkbox
                          checked={!field.value.includes(column)}
                          onCheckedChange={(checked) =>
                            field.onChange(
                              checked
                                ? field.value.filter((c) => c !== column)
                                : [...field.value, column]
                            )
                          }
                        />
                        <span className="truncate">{column}</span>
                      </label>
                    ))}
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Button type="submit" className="w-full">
              <Download className="h-4 w-4" />
              Export
            </Button>
          </form>
        </Form>
      </PopoverContent>
    </Popover>
  );
};
