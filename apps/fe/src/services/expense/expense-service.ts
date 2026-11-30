import { axiosClient } from "@/lib/axios-client";
import {
  columnsParam,
  requestCsv,
  type ExportRange,
} from "@/lib/helper/csv-download";

export const getExpenseLogs = async (filters?: any) => {
  const response = await axiosClient.get("/api/liaison/expense", {
    params: {
      ...filters,
      filter: filters?.filter ? JSON.stringify(filters.filter) : undefined,
    },
  });

  // Return response data directly - API should handle pagination and return { data, columns, nextPage }
  // If API doesn't return columns, provide empty array for compatibility
  const data = response.data;

  return {
    ...data,
    columns: data.columns || [],
  };
};

export const exportExpenseLogs = async (filters?: any) => {
  const response = await axiosClient.get("/api/liaison/expense/export", {
    params: {
      ...filters,
      filter: filters?.filter ? JSON.stringify(filters.filter) : undefined,
    },
    responseType: "blob", // ✅ REQUIRED
  });

  const blob = new Blob([response.data], {
    type: "application/pdf",
  });

  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");

  link.href = url;
  link.download = "expense-report.pdf";
  document.body.appendChild(link);
  link.click();

  link.remove();
  window.URL.revokeObjectURL(url);
};

export const exportExpenseCsv = async (range: ExportRange) =>
  requestCsv(
    "/api/liaison/expense/export/csv",
    { ...range, columns: columnsParam(range.columns) },
    "expense-report.csv"
  );

export const createExpenseLog = async (data: any) => {
  const response = await axiosClient.post("/api/liaison/expense", {
    ...data,
  });

  return response.data;
};

export const updateExpenseLog = async (id: string, data: any) => {
  const response = await axiosClient.put(`/api/liaison/expense/${id}`, {
    id,
    ...data,
  });

  return response.data;
};

export const bulkDeleteExpenseLogs = async (ids: string[]) => {
  const response = await axiosClient.post("/api/liaison/expense/bulk-delete", {
    ids,
  });

  return response.data;
};
