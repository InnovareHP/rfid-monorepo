import { getBoardExportColumns } from "@/services/lead/lead-service";
import { useQuery } from "@tanstack/react-query";

// The headers a board export writes, offered as choices in the export picker.
export const useBoardExportColumns = (moduleType: string) =>
  useQuery({
    queryKey: ["board-export-columns", moduleType],
    queryFn: () => getBoardExportColumns(moduleType),
  }).data ?? [];
