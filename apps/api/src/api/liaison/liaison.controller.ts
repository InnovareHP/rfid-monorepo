import { isOrgAdmin } from "@dashboard/shared";
import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Logger,
  Param,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseGuards,
  UsePipes,
} from "@nestjs/common";
import { AuthGuard, Session } from "@thallesp/nestjs-better-auth";
import { ZodValidationPipe } from "nestjs-zod";
import {
  EntitlementGuard,
  RequireFeature,
} from "../../guard/entitlement/entitlement.guard";
import { HipaaGuard } from "../../guard/hipaa/hipaa.guard";
import { SubscriptionGuard } from "../../guard/subscription/subscription.guard";
import {
  PermissionGuard,
  RequirePermission,
} from "../../guard/permission/permission.guard";
import type { Request } from "express";
import { Response } from "express";
import { AuditService } from "../../lib/audit/audit.service";
import { parseColumns } from "../../lib/documents/csv";
import { clientIp } from "../../lib/http/client-ip";
import { LiaisonExportService } from "./liaison-export.service";
import {
  BulkDeleteLogDto,
  CreateExpenseDto,
  CreateMarketingDto,
  CreateMillageDto,
  ImportAccountManagersDto,
  ImportMarketingDto,
  UndoMarketingImportDto,
  UpdateExpenseDto,
  UpdateMarketingDto,
  UpdateMillageDto,
} from "./dto/liaison.schema";
import { LiaisonService } from "./liaison.service";
import { MarketingImportService } from "./marketing-import.service";

@Controller("liaison")
@UseGuards(
  AuthGuard,
  SubscriptionGuard,
  PermissionGuard,
  EntitlementGuard,
  HipaaGuard
)
export class LiaisonController {
  private readonly logger = new Logger(LiaisonController.name);

  constructor(
    private readonly liaisonService: LiaisonService,
    private readonly exportService: LiaisonExportService,
    private readonly importService: MarketingImportService,
    private readonly audit: AuditService
  ) {}

  private sendCsv(res: Response, file: { csv: string; filename: string }) {
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="${file.filename}"`
    );
    res.send(file.csv);
  }

  private exportActor(session: MemberSession, req: Request) {
    return {
      userId: session.session.userId,
      organizationId: session.session.activeOrganizationId,
      role: session.session.memberRole ?? null,
      memberId: isOrgAdmin(session.session.memberRole)
        ? null
        : session.session.memberId,
      ip: clientIp(req),
    };
  }

  private recordBulkDelete(
    session: MemberSession,
    resource: "Mileage" | "Marketing" | "Expense",
    ids: string[]
  ) {
    return this.audit.record({
      actorUserId: session.session.userId ?? null,
      actorOrgId: session.session.activeOrganizationId,
      actorRole: session.session.memberRole ?? null,
      action: `${resource.toLowerCase()}.bulk_delete`,
      resourceType: resource,
      method: "POST",
      path: `/api/liaison/${resource.toLowerCase()}/bulk-delete`,
      metadata: { ids },
    });
  }

  // The csv exports sit ahead of the ":id" routes, which would otherwise match
  // "export" as an id.
  @RequireFeature("export")
  @RequirePermission({ report: ["export"] })
  @Get("mileage/export")
  async exportMileage(
    @Session() session: MemberSession,
    @Req() req: Request,
    @Res() res: Response,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("columns") columns?: string
  ) {
    try {
      const file = await this.exportService.exportMileageCsv(
        this.exportActor(session, req),
        { from, to, columns: parseColumns(columns) }
      );

      this.sendCsv(res, file);
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @RequireFeature("export")
  @RequirePermission({ report: ["export"] })
  @Get("marketing/export")
  async exportMarketing(
    @Session() session: MemberSession,
    @Req() req: Request,
    @Res() res: Response,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("columns") columns?: string
  ) {
    try {
      const file = await this.exportService.exportMarketingCsv(
        this.exportActor(session, req),
        { from, to, columns: parseColumns(columns) }
      );

      this.sendCsv(res, file);
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @RequireFeature("export")
  @RequirePermission({ report: ["export"] })
  @Get("expense/export/csv")
  async exportExpense(
    @Session() session: MemberSession,
    @Req() req: Request,
    @Res() res: Response,
    @Query("from") from?: string,
    @Query("to") to?: string,
    @Query("columns") columns?: string
  ) {
    try {
      const file = await this.exportService.exportExpenseCsv(
        this.exportActor(session, req),
        { from, to, columns: parseColumns(columns) }
      );

      this.sendCsv(res, file);
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @RequirePermission({ log: ["create"] })
  @Post("mileage")
  async createMillage(
    @Body() createMillageDto: CreateMillageDto,
    @Session()
    session: MemberSession
  ) {
    try {
      return await this.liaisonService.createMillage(
        createMillageDto,
        session.session.memberId,
        session.session.userId,
        session.session.activeOrganizationId
      );
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @RequirePermission({ log: ["read"] })
  @Get("mileage")
  async getMillage(
    @Session()
    session: MemberSession,
    @Query("page") page: number = 1,
    @Query("limit") limit: number = 10,
    @Query("filter") filtersQuery: any
  ) {
    try {
      const filter = filtersQuery ? JSON.parse(filtersQuery) : {};
      const filters = {
        filter,
        page: Number(page),
        limit: Number(limit),
      };

      const isOwner = isOrgAdmin(session.session.memberRole);

      return await this.liaisonService.getMillage(
        isOwner ? null : session.session.memberId,
        filters,
        session.session.activeOrganizationId
      );
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @RequirePermission({ log: ["read"] })
  @Get("mileage/:id")
  async getMillageById(
    @Param("id") id: string,
    @Session()
    session: MemberSession
  ) {
    try {
      return await this.liaisonService.getMillageById(
        id,
        session.session.activeOrganizationId
      );
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @RequirePermission({ log: ["update"] })
  @Patch("mileage/:id")
  async updateMillage(
    @Param("id") id: string,
    @Body() updateMillageDto: UpdateMillageDto,
    @Session()
    session: MemberSession
  ) {
    try {
      return await this.liaisonService.updateMillage(
        id,
        updateMillageDto,
        session.session.activeOrganizationId,
        isOrgAdmin(session.session.memberRole) ? null : session.session.memberId
      );
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @RequirePermission({ log: ["delete"] })
  @Delete("mileage/:id")
  async deleteMillage(
    @Param("id") id: string,
    @Session()
    session: MemberSession
  ) {
    try {
      return await this.liaisonService.deleteMillage(
        id,
        session.session.activeOrganizationId,
        isOrgAdmin(session.session.memberRole) ? null : session.session.memberId
      );
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @RequirePermission({ log: ["delete"] })
  @Post("mileage/bulk-delete")
  async bulkDeleteMillage(
    @Body() { ids }: BulkDeleteLogDto,
    @Session()
    session: MemberSession
  ) {
    try {
      await this.liaisonService.bulkDeleteMillage(
        ids,
        session.session.activeOrganizationId,
        isOrgAdmin(session.session.memberRole) ? null : session.session.memberId
      );
      await this.recordBulkDelete(session, "Mileage", ids);
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @RequirePermission({ log: ["create"] })
  @Post("marketing")
  async createMarketing(
    @Body() createMarketingDto: CreateMarketingDto,
    @Session()
    session: MemberSession
  ) {
    try {
      return await this.liaisonService.createMarketing(
        createMarketingDto,
        session.session.memberId,
        session.session.userId,
        session.session.activeOrganizationId
      );
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @RequirePermission({ log: ["read"] })
  @Get("marketing")
  async getMarketing(
    @Session()
    session: MemberSession,
    @Query("page") page: number = 1,
    @Query("limit") limit: number = 10,
    @Query("filter") filtersQuery: any
  ) {
    try {
      const filter = filtersQuery ? JSON.parse(filtersQuery) : {};

      const isOwner = isOrgAdmin(session.session.memberRole);
      const memberId = isOwner ? null : session.session.memberId;
      const filters = {
        filter,
        page: Number(page),
        limit: Number(limit),
      };

      return await this.liaisonService.getMarketing(
        memberId,
        filters,
        session.session.activeOrganizationId
      );
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @RequirePermission({ log: ["read"] })
  @Get("marketing/:id")
  async getMarketingById(
    @Param("id") id: string,
    @Session()
    session: MemberSession
  ) {
    try {
      return await this.liaisonService.getMarketingById(
        id,
        session.session.activeOrganizationId
      );
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @RequirePermission({ log: ["update"] })
  @Patch("marketing/:id")
  async updateMarketing(
    @Param("id") id: string,
    @Body() updateMarketingDto: UpdateMarketingDto,
    @Session()
    session: MemberSession
  ) {
    try {
      return await this.liaisonService.updateMarketing(
        id,
        updateMarketingDto,
        session.session.activeOrganizationId,
        isOrgAdmin(session.session.memberRole) ? null : session.session.memberId
      );
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @RequirePermission({ log: ["delete"] })
  @Delete("marketing/:id")
  async deleteMarketing(
    @Param("id") id: string,
    @Session()
    session: MemberSession
  ) {
    try {
      return await this.liaisonService.deleteMarketing(
        id,
        session.session.activeOrganizationId,
        isOrgAdmin(session.session.memberRole) ? null : session.session.memberId
      );
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @RequirePermission({ log: ["delete"] })
  @Post("marketing/bulk-delete")
  async bulkDeleteMarketing(
    @Body() { ids }: BulkDeleteLogDto,
    @Session()
    session: MemberSession
  ) {
    try {
      await this.liaisonService.bulkDeleteMarketing(
        ids,
        session.session.activeOrganizationId,
        isOrgAdmin(session.session.memberRole) ? null : session.session.memberId
      );
      await this.recordBulkDelete(session, "Marketing", ids);
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  private importActor(session: MemberSession) {
    return {
      memberId: session.session.memberId,
      userId: session.session.userId,
      organizationId: session.session.activeOrganizationId,
    };
  }

  // The data is already committed here, so a failed audit write is logged
  // rather than turned into an error that would hide the undo ids.
  private async recordImport(
    session: MemberSession,
    action: string,
    path: string,
    metadata: Record<string, unknown>
  ) {
    try {
      await this.audit.record({
        actorUserId: session.session.userId ?? null,
        actorOrgId: session.session.activeOrganizationId,
        actorRole: session.session.memberRole ?? null,
        action,
        resourceType: "Marketing",
        method: "POST",
        path: `/api/liaison/marketing/import${path}`,
        metadata,
      });
    } catch (error) {
      this.logger.error(
        `Audit write failed for ${action}`,
        error instanceof Error ? error.stack : undefined
      );
    }
  }

  @RequireFeature("export")
  @RequirePermission({ record: ["import"] })
  @Post("marketing/import")
  @UsePipes(ZodValidationPipe)
  async importMarketing(
    @Body() dto: ImportMarketingDto,
    @Session()
    session: MemberSession
  ) {
    try {
      const result = await this.importService.importMarketing(
        dto,
        this.importActor(session)
      );
      if (result.ids.length) {
        await this.recordImport(session, "marketing.import", "", {
          ids: result.ids,
        });
      }
      return result;
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @RequireFeature("export")
  @RequirePermission({ record: ["import"] })
  @Post("marketing/import/undo")
  @UsePipes(ZodValidationPipe)
  async undoMarketingImport(
    @Body() { ids }: UndoMarketingImportDto,
    @Session()
    session: MemberSession
  ) {
    try {
      const result = await this.importService.undoMarketingImport(
        ids,
        session.session.activeOrganizationId
      );
      if (result.removed) {
        await this.recordImport(session, "marketing.import_undo", "/undo", {
          ids,
        });
      }
      return result;
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @RequireFeature("export")
  @RequirePermission({ record: ["import"] })
  @Post("marketing/import/account-managers")
  @UsePipes(ZodValidationPipe)
  async importAccountManagers(
    @Body() dto: ImportAccountManagersDto,
    @Session()
    session: MemberSession
  ) {
    try {
      const result = await this.importService.importAccountManagers(
        dto,
        this.importActor(session)
      );
      if (!dto.dryRun && result.assigned) {
        await this.recordImport(
          session,
          "marketing.import_account_managers",
          "/account-managers",
          { assigned: result.assigned }
        );
      }
      return result;
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @RequirePermission({ log: ["create"] })
  @Post("expense")
  async createExpense(
    @Body() createExpenseDto: CreateExpenseDto,
    @Session()
    session: MemberSession
  ) {
    try {
      return await this.liaisonService.createExpense(
        createExpenseDto,
        session.session.memberId,
        session.session.userId,
        session.session.activeOrganizationId
      );
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @RequirePermission({ log: ["read"] })
  @Get("expense")
  async getExpense(
    @Query("page") page: number = 1,
    @Query("limit") limit: number = 10,
    @Query("filter") filtersQuery: any,
    @Session()
    session: MemberSession
  ) {
    const filter = filtersQuery ? JSON.parse(filtersQuery) : {};
    const filters = {
      filter,
      page: Number(page),
      limit: Number(limit),
    };

    try {
      const isOwner = isOrgAdmin(session.session.memberRole);
      const organizationId = session.session.activeOrganizationId;
      return await this.liaisonService.getExpense(
        isOwner ? null : session.session.memberId,
        filters,
        organizationId
      );
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @RequireFeature("export")
  @RequirePermission({ report: ["export"] })
  @Get("expense/export")
  async getExpenseExport(
    @Session()
    session: MemberSession,
    @Query("filter") filtersQuery: any,
    @Res() res: Response
  ) {
    try {
      const filter = filtersQuery ? JSON.parse(filtersQuery) : {};

      const filters = {
        filter,
        page: 1,
        limit: 10000,
      };

      const isOwner = isOrgAdmin(session.session.memberRole);
      const organizationId = session.session.activeOrganizationId;
      const pdfBuffer = await this.liaisonService.getExpenseExport(
        isOwner ? null : session.session.memberId,
        filters,
        organizationId
      );

      await this.audit.record({
        actorUserId: session.session.userId ?? null,
        actorOrgId: organizationId,
        actorRole: session.session.memberRole ?? null,
        action: "expense.export",
        resourceType: "Expense",
        method: "GET",
        path: "/api/liaison/expense/export",
        metadata: { format: "pdf", filter },
      });

      res.set({
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="expense-report.pdf"`,
        "Content-Length": pdfBuffer.length,
      });

      res.send(pdfBuffer);
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @RequirePermission({ log: ["update"] })
  @Patch("expense/:id")
  async updateExpense(
    @Param("id") id: string,
    @Body() updateExpenseDto: UpdateExpenseDto,
    @Session()
    session: MemberSession
  ) {
    try {
      return await this.liaisonService.updateExpense(
        id,
        updateExpenseDto,
        session.session.activeOrganizationId,
        isOrgAdmin(session.session.memberRole) ? null : session.session.memberId
      );
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @RequirePermission({ log: ["delete"] })
  @Delete("expense/:id")
  async deleteExpense(
    @Param("id") id: string,
    @Session()
    session: MemberSession
  ) {
    try {
      return await this.liaisonService.deleteExpense(
        id,
        session.session.activeOrganizationId,
        isOrgAdmin(session.session.memberRole) ? null : session.session.memberId
      );
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }

  @RequirePermission({ log: ["delete"] })
  @Post("expense/bulk-delete")
  async bulkDeleteExpense(
    @Body() { ids }: BulkDeleteLogDto,
    @Session()
    session: MemberSession
  ) {
    try {
      await this.liaisonService.bulkDeleteExpense(
        ids,
        session.session.activeOrganizationId,
        isOrgAdmin(session.session.memberRole) ? null : session.session.memberId
      );
      await this.recordBulkDelete(session, "Expense", ids);
    } catch (error) {
      throw new BadRequestException(error.message);
    }
  }
}
