import type { CsvColumn } from "@/lib/export-csv";
import { Button } from "@dashboard/ui/components/button";
import { Checkbox } from "@dashboard/ui/components/checkbox";
import {
  Form,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@dashboard/ui/components/form";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@dashboard/ui/components/popover";
import { zodResolver } from "@hookform/resolvers/zod";
import { Download } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";

type ExportCsvButtonProps<T> = {
  columns: CsvColumn<T>[];
  onExport: (columns: CsvColumn<T>[]) => void;
  disabled?: boolean;
  pending?: boolean;
  className?: string;
};

const schema = z.object({
  excluded: z.array(z.string()),
});

type ExportFormValues = z.infer<typeof schema>;

// Unchecked headers are stored rather than checked ones, so every column starts included.
export function ExportCsvButton<T>({
  columns,
  onExport,
  disabled,
  pending,
  className,
}: ExportCsvButtonProps<T>) {
  const [open, setOpen] = useState(false);
  const headers = columns.map((c) => c.header);
  const form = useForm<ExportFormValues>({
    resolver: zodResolver(
      schema.refine((v) => headers.some((h) => !v.excluded.includes(h)), {
        path: ["excluded"],
        message: "Pick at least one column.",
      })
    ),
    defaultValues: { excluded: [] },
  });

  const runExport = ({ excluded }: ExportFormValues) => {
    onExport(columns.filter((c) => !excluded.includes(c.header)));
    setOpen(false);
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          size="sm"
          className={className}
          disabled={disabled || pending}
        >
          <Download className="h-4 w-4" />
          {pending ? "Exporting..." : "Export CSV"}
        </Button>
      </PopoverTrigger>

      <PopoverContent align="end" className="w-64">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(runExport)} className="space-y-4">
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
                        onClick={() => field.onChange(headers)}
                      >
                        None
                      </Button>
                    </div>
                  </div>
                  <div className="max-h-48 space-y-2 overflow-y-auto rounded-md border border-border p-2">
                    {headers.map((header) => (
                      <label
                        key={header}
                        className="flex items-center gap-2 text-sm text-foreground"
                      >
                        <Checkbox
                          checked={!field.value.includes(header)}
                          onCheckedChange={(checked) =>
                            field.onChange(
                              checked
                                ? field.value.filter((h) => h !== header)
                                : [...field.value, header]
                            )
                          }
                        />
                        <span className="truncate">{header}</span>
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
}
