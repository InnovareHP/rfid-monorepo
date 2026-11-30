import { axiosClient } from "@/lib/axios-client";
import { columnsParam } from "@/lib/helper/csv-download";
import type {
  BoardStats,
  LeadAnalyze,
  LeadHistoryItem,
} from "@dashboard/shared";

export type ImportColumn = { id: string; name: string; type: string };

export interface ScannedCardResult {
  recordName: string;
  contactInfo: {
    name: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
  };
  fields: Record<string, string | null>;
  columns: { id: string; fieldName: string; fieldType: string }[];
}

export const scanBusinessCard = async (
  file: File
): Promise<ScannedCardResult> => {
  const formData = new FormData();
  formData.append("image", file);
  const response = await axiosClient.post("/api/boards/scan-card", formData);
  return response.data;
};

export const getLeads = async (filters: any) => {
  const response = await axiosClient.get("/api/boards", {
    params: {
      ...filters,
      filter: JSON.stringify(filters.filter),
      moduleType: "LEAD",
    },
  });

  return response.data;
};

// Server assembles the csv so the export lands as one auditable event rather
// than as a burst of page reads indistinguishable from browsing. It answers a
// page at a time, so the loop here stitches them instead of one request holding
// the whole board in memory on either side.
const EXPORT_PAGE_SIZE = 1000;

export const exportBoardCsv = async (
  filters: any,
  moduleType: string = "LEAD"
) => {
  const chunks: string[] = [];
  let filename = `${moduleType.toLowerCase()}-export.csv`;

  for (let page = 1; ; page++) {
    const response = await axiosClient.get("/api/boards/export", {
      params: {
        ...filters,
        filter: JSON.stringify(filters.filter ?? {}),
        columns: columnsParam(filters.columns),
        moduleType,
        page,
        limit: EXPORT_PAGE_SIZE,
      },
    });

    const { csv, hasMore } = response.data as {
      csv: string;
      hasMore: boolean;
      filename: string;
    };

    filename = response.data.filename ?? filename;
    if (csv) chunks.push(csv);
    if (!hasMore) break;
  }

  return {
    blob: new Blob([chunks.join("\r\n")], {
      type: "text/csv;charset=utf-8;",
    }),
    filename,
  };
};

export const getBoardExportColumns = async (
  moduleType: string
): Promise<string[]> => {
  const response = await axiosClient.get("/api/boards/export/columns", {
    params: { moduleType },
  });

  return response.data;
};

export const getBoardStats = async (
  moduleType: string = "LEAD"
): Promise<BoardStats> => {
  const response = await axiosClient.get("/api/boards/stats", {
    params: { moduleType },
  });

  return response.data;
};

export const getLeadColumnOptions = async (moduleType: string = "LEAD") => {
  const response = await axiosClient.get("/api/boards/column", {
    params: { moduleType },
  });

  return response.data as ImportColumn[];
};

export const getColumnOptions = async (moduleType?: string) => {
  const response = await axiosClient.get(`/api/boards/options`, {
    params: {
      moduleType: moduleType || "LEAD",
    },
  });

  return response.data;
};

export const getFollowUpSuggestions = async (
  recordId: string,
  force = false
) => {
  const response = await axiosClient.get(
    `/api/boards/${recordId}/suggestions`,
    { params: force ? { force: true } : undefined }
  );

  return response.data as {
    suggestions: {
      priority: "high" | "medium" | "low";
      action: string;
      reasoning: string;
      timing: string;
    }[];
    riskFactors: string[];
    summary: string;
  };
};

export const getLeadAnalysis = async (leadId: string, moduleType?: string) => {
  const response = await axiosClient.get(`/api/boards/${leadId}/analyze`, {
    params: {
      moduleType: moduleType || "LEAD",
    },
  });

  return response.data as LeadAnalyze;
};

export const seenLeads = async (recordId: string) => {
  const response = await axiosClient.post("/api/boards/notification-state", {
    recordId: recordId,
  });

  return response.data;
};

export const getSpecificLead = async (leadId: string, moduleType?: string) => {
  const response = await axiosClient.get(`/api/boards/${leadId}`, {
    params: {
      moduleType: moduleType || "LEAD",
    },
  });

  return response.data;
};

export const getLeadRecords = async (
  page: number,
  limit: number,
  search?: string
) => {
  const response = await axiosClient.get("/api/boards/records", {
    params: {
      page: page,
      limit: limit,
      moduleType: "LEAD",
      search: search || undefined,
    },
  });
  return response.data;
};

export const updateContactValues = async (
  fieldId: string,
  body: {
    contactNumber: string;
    email: string;
    address: string;
    value: string;
  }
) => {
  const response = await axiosClient.patch(
    `/api/boards/contact-form/${fieldId}`,
    body
  );

  return response.data;
};

export const createLead = async (
  data: any,
  moduleType?: string,
  options?: {
    initialValues?: Record<string, string | null>;
    personContact?: {
      fieldId: string;
      contactNumber?: string;
      email?: string;
      address?: string;
    };
  }
) => {
  const response = await axiosClient.post("/api/boards", {
    recordName: data[0].recordName,
    moduleType: moduleType || "LEAD",
    ...(options?.initialValues && { initialValues: options.initialValues }),
    ...(options?.personContact && { personContact: options.personContact }),
  });

  return response.data;
};

export const createColumn = async (
  fieldType: string,
  columnName: string,
  moduleType?: string
) => {
  const response = await axiosClient.post("/api/boards/column", {
    column_name: columnName,
    fieldType: fieldType,
    moduleType: moduleType || "LEAD",
  });

  return response.data;
};

export const deleteColumnField = async (
  columnId: string,
  moduleType?: string
) => {
  const response = await axiosClient.delete(`/api/boards/column/${columnId}`, {
    params: { moduleType: moduleType || "LEAD" },
  });

  return response.data;
};

export type DeletedColumn = {
  id: string;
  fieldName: string;
  fieldType: string;
  deletedAt: string | null;
  deleter: { id: string; name: string } | null;
};

export const getDeletedColumns = async (moduleType?: string) => {
  const response = await axiosClient.get(`/api/boards/column/trash`, {
    params: { moduleType: moduleType || "LEAD" },
  });

  return response.data as DeletedColumn[];
};

export const restoreColumnField = async (
  columnId: string,
  moduleType?: string
) => {
  const response = await axiosClient.patch(
    `/api/boards/column/${columnId}/restore`,
    null,
    { params: { moduleType: moduleType || "LEAD" } }
  );

  return response.data;
};

export const getLeadHistory = async (filters: any, moduleType?: string) => {
  const response = await axiosClient.get(`/api/boards/history`, {
    params: { ...filters, moduleType: moduleType || "LEAD" },
  });

  return response.data;
};
export const getLeadHistoryMeta = async (moduleType?: string) => {
  const response = await axiosClient.get(`/api/boards/history/meta`, {
    params: { moduleType: moduleType || "LEAD" },
  });

  return response.data;
};

export const getleadValueId = async (fieldId: string, value: string) => {
  const response = await axiosClient.get(
    `/api/boards/contact-info/${fieldId}`,
    {
      params: { value },
    }
  );

  return response.data;
};

export const restoreLeadHistory = async (
  leadId: string | undefined,
  historyId: string,
  eventType: string,
  moduleType?: string
) => {
  const response = await axiosClient.post(`/api/boards/restore-history`, {
    recordId: leadId,
    history_id: historyId,
    event_type: eventType,
    moduleType: moduleType || "LEAD",
  });

  return response.data;
};

export const deleteLead = async (columnIds: string[], moduleType?: string) => {
  const response = await axiosClient.delete(`/api/boards`, {
    data: {
      column_ids: columnIds,
      moduleType: moduleType || "LEAD",
    },
  });

  return response.data;
};

export const getLeadTimeline = async (
  leadId: string,
  limit: number,
  page: number,
  moduleType?: string
) => {
  const response = await axiosClient.get(
    `/api/boards/timeline/${leadId}?take=${limit}&page=${page}&moduleType=${moduleType || "LEAD"}`
  );

  return response.data;
};

export const createLeadTimeline = async (
  leadId: string,
  data: LeadHistoryItem,
  moduleType?: string
) => {
  const response = await axiosClient.post(`/api/boards/timeline/${leadId}`, {
    ...data,
    moduleType: moduleType || "LEAD",
  });

  return response.data;
};

export const editLeadTimeline = async (
  id: string,
  moduleType: string = "LEAD"
) => {
  const response = await axiosClient.patch(`/api/boards/timeline/${id}`, {
    moduleType: moduleType,
  });

  return response.data;
};

export const deleteLeadTimeline = async (
  id: string,
  moduleType: string = "LEAD"
) => {
  const response = await axiosClient.delete(`/api/boards/timeline/${id}`, {
    data: {
      moduleType: moduleType,
    },
  });

  return response.data;
};

export type ImportResult = {
  jobId: string;
  queuedRows: number;
  ignoredColumns: string[];
  createdColumns: string[];
};

export type ImportNewColumn = {
  header: string;
  fieldName: string;
  fieldType: string;
};

export const importLeads = async (input: {
  excelData: Record<string, unknown>[];
  moduleType: string;
  columnMap: Record<string, string>;
  nameColumn: string;
  newColumns: ImportNewColumn[];
}) => {
  const response = await axiosClient.post("/api/boards/csv-import", input);

  return response.data as ImportResult;
};

export const sendBulkEmail = async (data: {
  recordIds: string[];
  emailSubject: string;
  emailBody: string;
  moduleType?: string;
  attachments?: { key: string; name: string }[];
  send_via?: "AUTO" | "GMAIL" | "OUTLOOK";
}) => {
  const response = await axiosClient.post("/api/boards/bulk-email", data, {
    params: {
      moduleType: data.moduleType,
    },
  });
  return response.data as { jobId: string; message: string };
};

// Mirrors the ActivityType enum. FAX is displayable but not creatable here: a
// fax carries a number and goes through its own endpoint.
export type ActivityKind =
  | "CALL"
  | "EMAIL"
  | "MEETING"
  | "NOTE"
  | "FAX"
  | "TEXT"
  | "LINKED_IN"
  | "FACEBOOK"
  | "OTHER";

export type CreatableActivityKind = Exclude<ActivityKind, "FAX">;

export interface Activity {
  id: string;
  attachments?: { name: string }[];
  title: string;
  description: string | null;
  activityType: ActivityKind;
  status: "PENDING" | "COMPLETED" | "CANCELLED";
  dueDate: string | null;
  completedAt: string | null;
  recipientEmail: string | null;
  emailSubject: string | null;
  emailBody: string | null;
  emailSentAt: string | null;
  senderEmail: string | null;
  faxNumber: string | null;
  faxId: string | null;
  faxSentAt: string | null;
  recordingUrl?: string | null;
  direction: "OUTBOUND" | "INBOUND";
  threadToken: string | null;
  openCount: number;
  firstOpenedAt: string | null;
  lastOpenedAt: string | null;
  createdAt: string;
  createdBy: string;
  creator_email: string;
}

export const getActivities = async (
  recordId: string,
  page: number = 1,
  limit: number = 15,
  filters?: { activityType?: string; status?: string }
) => {
  const response = await axiosClient.get(`/api/boards/${recordId}/activities`, {
    params: { page, limit, ...filters },
  });

  return response.data as { data: Activity[]; total: number };
};

export const createActivity = async (data: {
  recordId: string;
  title: string;
  description?: string;
  activityType: CreatableActivityKind;
  dueDate?: string;
  recipientEmail?: string;
  emailSubject?: string;
  emailBody?: string;
  emailAttachments?: { key: string; name: string }[];
  send_via?: "AUTO" | "GMAIL" | "OUTLOOK";
}) => {
  const response = await axiosClient.post("/api/boards/activities", data);
  return response.data;
};

export const completeActivity = async (
  activityId: string,
  data?: {
    emailBody?: string;
    emailSubject?: string;
    recipientEmail?: string;
    send_via?: "AUTO" | "GMAIL" | "OUTLOOK";
  }
) => {
  const response = await axiosClient.post(
    `/api/boards/activities/${activityId}/complete`,
    data || {}
  );
  return response.data;
};

export const updateActivity = async (
  activityId: string,
  data: {
    title?: string;
    description?: string;
    status?: string;
    dueDate?: string;
  }
) => {
  const response = await axiosClient.patch(
    `/api/boards/activities/${activityId}`,
    data
  );
  return response.data;
};

export const deleteActivity = async (activityId: string) => {
  const response = await axiosClient.delete(
    `/api/boards/activities/${activityId}`
  );

  return response.data;
};

export const getGmailAuthUrl = async () => {
  const response = await axiosClient.get("/api/boards/gmail/auth-url");
  return response.data as { url: string };
};

export const getGmailStatus = async () => {
  const response = await axiosClient.get("/api/boards/gmail/status");
  return response.data as { connected: boolean; email: string | null };
};

export const disconnectGmail = async () => {
  const response = await axiosClient.delete("/api/boards/gmail/disconnect");
  return response.data;
};

// ---- Outlook Integration ----

export const getOutlookAuthUrl = async () => {
  const response = await axiosClient.get("/api/boards/outlook/auth-url");
  return response.data as { url: string };
};

export const getOutlookStatus = async () => {
  const response = await axiosClient.get("/api/boards/outlook/status");
  return response.data as { connected: boolean; email: string | null };
};

export const disconnectOutlook = async () => {
  const response = await axiosClient.delete("/api/boards/outlook/disconnect");
  return response.data;
};
