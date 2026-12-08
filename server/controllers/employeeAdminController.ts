import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { asyncHandler, sendResponse, getParam, AppError } from '../utils/helpers';
import * as adminEmpService from '../services/employeeAdminService';
import * as auditService from '../services/auditService';

export const listEmployees = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await adminEmpService.listEmployees({
    page: Number(req.query.page) || 1,
    limit: Number(req.query.limit) || 20,
    search: req.query.search as string | undefined,
    status: req.query.status as string | undefined,
  });
  sendResponse(res, 200, data);
});

export const getEmployee = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await adminEmpService.getEmployeeById(getParam(req.params.id));
  sendResponse(res, 200, data);
});

export const createEmployee = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await adminEmpService.createEmployee(req.body, req.user!);
  sendResponse(res, 201, data, 'Employee created successfully');
});

export const updateEmployee = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await adminEmpService.updateEmployee(getParam(req.params.id), req.body, req.user!);
  sendResponse(res, 200, data, 'Employee updated');
});

export const deleteEmployee = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await adminEmpService.deleteEmployee(getParam(req.params.id), req.user!);
  sendResponse(res, 200, data, 'Employee deleted');
});

export const updatePermissions = asyncHandler(async (req: AuthRequest, res: Response) => {
  const permissions = Array.isArray(req.body.permissions) ? req.body.permissions : [];
  const data = await adminEmpService.updateEmployeePermissions(
    getParam(req.params.id),
    permissions,
    req.user!
  );
  sendResponse(res, 200, data, 'Permissions updated');
});

export const getEmployeeSessions = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await adminEmpService.getEmployeeSessions(getParam(req.params.id), {
    fromDate: req.query.fromDate as string | undefined,
    toDate: req.query.toDate as string | undefined,
    page: Number(req.query.page) || 1,
    limit: Number(req.query.limit) || 30,
  });
  sendResponse(res, 200, data);
});

export const forceLogoutEmployee = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await adminEmpService.forceLogoutEmployee(getParam(req.params.id), req.user!);
  sendResponse(res, 200, data, 'Employee session terminated');
});

export const getLeaderboard = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await adminEmpService.getEmployeeLeaderboard({
    fromDate: req.query.fromDate as string | undefined,
    toDate: req.query.toDate as string | undefined,
  });
  sendResponse(res, 200, data);
});

export const assignWrittenTask = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await adminEmpService.assignWrittenTask(req.body, req.user!);
  sendResponse(res, 201, data, 'Task assigned');
});

export const assignSheetTask = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!req.file) throw new AppError('Spreadsheet file (.xlsx, .xls, .csv) is required', 400);
  const data = await adminEmpService.assignSheetTask(
    {
      employeeId: req.body.employeeId,
      title: req.body.title || req.file.originalname,
      description: req.body.description,
      priority: req.body.priority,
      dueDate: req.body.dueDate,
      whatsappMessage: req.body.whatsappMessage,
      file: req.file,
    },
    req.user!
  );
  sendResponse(res, 201, data, 'Bulk task sheet imported & assigned');
});

export const listTaskBatches = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await adminEmpService.listAdminTaskBatches({
    employeeId: req.query.employeeId as string | undefined,
    status: req.query.status as string | undefined,
    search: req.query.search as string | undefined,
    page: Number(req.query.page) || 1,
    limit: Number(req.query.limit) || 20,
  });
  sendResponse(res, 200, data);
});

export const getTaskBatchRows = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await adminEmpService.getAdminTaskBatchRows(getParam(req.params.batchId), {
    page: Number(req.query.page) || 1,
    limit: Number(req.query.limit) || 25,
    search: req.query.search as string | undefined,
    status: req.query.status as string | undefined,
  });
  sendResponse(res, 200, data);
});

export const exportTaskBatch = asyncHandler(async (req: AuthRequest, res: Response) => {
  const { buffer, filename } = await adminEmpService.exportBatchSheet(getParam(req.params.batchId));
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.send(buffer);
});

export const updateTaskBatchWhatsApp = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await adminEmpService.updateTaskBatchWhatsApp(
    getParam(req.params.batchId),
    req.body.whatsappMessage || '',
    req.user!
  );
  sendResponse(res, 200, data, 'Fixed WhatsApp message updated');
});

export const reopenTaskBatch = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await adminEmpService.reopenTaskBatch(getParam(req.params.batchId), req.user!);
  sendResponse(res, 200, data, 'Task batch reopened');
});

export const deleteTaskBatch = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await adminEmpService.deleteTaskBatch(getParam(req.params.batchId), req.user!);
  sendResponse(res, 200, data, 'Task batch deleted');
});

export const sendAlert = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await adminEmpService.sendAdminAlert(req.body, req.user!);
  sendResponse(res, 201, data, 'Alert sent');
});

export const listAlerts = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await adminEmpService.listAdminAlerts({
    page: Number(req.query.page) || 1,
    limit: Number(req.query.limit) || 20,
  });
  sendResponse(res, 200, data);
});

export const getAuditLogs = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await auditService.getAuditLogs({
    page: Number(req.query.page) || 1,
    limit: Number(req.query.limit) || 30,
    actorRole: req.query.actorRole as string | undefined,
    action: req.query.action as string | undefined,
    search: req.query.search as string | undefined,
  });
  sendResponse(res, 200, data);
});
