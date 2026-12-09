import { Response } from 'express';
import { AuthRequest } from '../middleware/auth';
import { asyncHandler, sendResponse, getParam } from '../utils/helpers';
import * as empService from '../services/employeePortalService';
import * as auditService from '../services/auditService';
import * as catalogueService from '../services/catalogueService';
import Employee from '../models/Employee';

export const login = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.loginEmployee(req.body.email, req.body.password, {
    ipAddress: req.ip,
    userAgent: req.headers['user-agent'],
  });
  sendResponse(res, 200, data, 'Employee login successful');
});

export const getMe = asyncHandler(async (req: AuthRequest, res: Response) => {
  const employee = await Employee.findById(req.employee!.id).select('-password').lean();
  sendResponse(res, 200, {
    id: employee?._id,
    name: employee?.name,
    email: employee?.email,
    phone: employee?.phone,
    role: 'EMPLOYEE',
    permissions: employee?.permissions || [],
    idleTimeoutMinutes: employee?.idleTimeoutMinutes || 30,
    monthlySalary: employee?.monthlySalary || 0,
    incentiveAmount: employee?.incentiveAmount || 0,
    dailyTarget: employee?.dailyTarget || 25,
    presence: employee?.presence || 'online',
    avatar: employee?.avatar,
  });
});

export const logout = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.logoutEmployee(req.employee!.id, req.employee!.sessionId, 'manual');
  sendResponse(res, 200, data, 'Logged out');
});

export const ping = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.pingSession(req.employee!.id, req.employee!.sessionId, req.body);
  sendResponse(res, 200, data);
});

export const toggleBreak = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.toggleBreak(
    req.employee!.id,
    req.employee!.sessionId,
    req.body.action,
    req.body.reason
  );
  sendResponse(res, 200, data);
});

export const getDashboard = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.getEmployeeDashboard(req.employee!.id);
  sendResponse(res, 200, data);
});

export const getBatches = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.getEmployeeBatches(req.employee!.id);
  sendResponse(res, 200, data);
});

export const getBatchRows = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.getBatchRows(req.employee!.id, getParam(req.params.batchId), {
    page: Number(req.query.page) || 1,
    limit: Number(req.query.limit) || 25,
    search: req.query.search as string | undefined,
    status: req.query.status as string | undefined,
    followUpFrom: req.query.followUpFrom as string | undefined,
    followUpTo: req.query.followUpTo as string | undefined,
    followUpTime: req.query.followUpTime as string | undefined,
  });
  sendResponse(res, 200, data);
});

export const resyncColumns = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.resyncBatchColumns(req.employee!.id, getParam(req.params.batchId));
  sendResponse(res, 200, data, 'Columns resynced');
});

export const getTaskRow = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.getTaskRowById(req.employee!.id, getParam(req.params.rowId));
  sendResponse(res, 200, data);
});

export const updateTaskRow = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.updateTaskRow(
    req.employee!.id,
    req.employee!.name,
    getParam(req.params.rowId),
    req.body
  );
  sendResponse(res, 200, data, 'Lead updated');
});

export const convertTaskRow = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.convertTaskRow(
    req.employee!.id,
    req.employee!.name,
    getParam(req.params.rowId),
    req.body.targetModule
  );
  sendResponse(res, 200, data, 'Lead converted successfully');
});

export const unconvertTaskRow = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.unconvertTaskRow(
    req.employee!.id,
    req.employee!.name,
    getParam(req.params.rowId)
  );
  sendResponse(res, 200, data, 'Lead conversion reverted');
});

export const bulkMarkContacted = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.bulkMarkContacted(
    req.employee!.id,
    req.employee!.name,
    req.body.rowIds || []
  );
  sendResponse(res, 200, data, 'Selected leads marked as Contacted');
});

export const bulkTransferLeads = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.bulkTransferLeads(
    req.employee!.id,
    req.employee!.name,
    req.body
  );
  sendResponse(res, 200, data, 'Leads transferred successfully');
});

export const submitBatch = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.submitBatchToAdmin(
    req.employee!.id,
    req.employee!.name,
    getParam(req.params.batchId)
  );
  sendResponse(res, 200, data, 'Task batch submitted to Admin');
});

export const getAlerts = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.getEmployeeAlerts(req.employee!.id);
  sendResponse(res, 200, data);
});

export const acknowledgeAlert = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.acknowledgeAlert(req.employee!.id, getParam(req.params.alertId));
  sendResponse(res, 200, data);
});

export const getCoEmployees = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.getCoEmployees(req.employee!.id);
  sendResponse(res, 200, data);
});

export const getLeads = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.getEmployeePermittedLeads(
    Number(req.query.page) || 1,
    Number(req.query.limit) || 25,
    req.query.search as string | undefined
  );
  sendResponse(res, 200, data);
});

export const getCustomers = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.getEmployeePermittedCustomers(
    Number(req.query.page) || 1,
    Number(req.query.limit) || 25,
    req.query.search as string | undefined
  );
  sendResponse(res, 200, data);
});

export const createCustomer = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.createEmployeeCustomer(
    req.employee!.id,
    req.employee!.name,
    req.body
  );
  sendResponse(res, 201, data, 'Customer created');
});

export const updateCustomer = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.updateEmployeeCustomer(
    req.employee!.id,
    req.employee!.name,
    getParam(req.params.id),
    req.body
  );
  sendResponse(res, 200, data, 'Customer updated');
});

export const deleteCustomer = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.deleteEmployeeCustomer(
    req.employee!.id,
    req.employee!.name,
    getParam(req.params.id)
  );
  sendResponse(res, 200, data, 'Customer deleted');
});

export const getInquiries = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.getEmployeePermittedInquiries(
    Number(req.query.page) || 1,
    Number(req.query.limit) || 25,
    req.query.search as string | undefined
  );
  sendResponse(res, 200, data);
});

export const getProducts = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.getEmployeePermittedProducts(
    Number(req.query.page) || 1,
    Number(req.query.limit) || 25,
    req.query.search as string | undefined
  );
  sendResponse(res, 200, data);
});

export const getCategories = asyncHandler(async (_req: AuthRequest, res: Response) => {
  const data = await empService.getEmployeeCategories();
  sendResponse(res, 200, data);
});

export const createProduct = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.createEmployeeProduct(
    req.employee!.id,
    req.employee!.name,
    req.body
  );
  sendResponse(res, 201, data, 'Product created');
});

export const updateProduct = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.updateEmployeeProduct(
    req.employee!.id,
    req.employee!.name,
    getParam(req.params.id),
    req.body
  );
  sendResponse(res, 200, data, 'Product updated');
});

export const deleteProduct = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.deleteEmployeeProduct(
    req.employee!.id,
    req.employee!.name,
    getParam(req.params.id)
  );
  sendResponse(res, 200, data, 'Product deleted');
});

export const getBlogs = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.getEmployeePermittedBlogs(
    Number(req.query.page) || 1,
    Number(req.query.limit) || 25,
    req.query.search as string | undefined
  );
  sendResponse(res, 200, data);
});

export const createBlog = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.createEmployeeBlog(
    req.employee!.id,
    req.employee!.name,
    req.body
  );
  sendResponse(res, 201, data, 'Blog post created');
});

export const updateBlog = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.updateEmployeeBlog(
    req.employee!.id,
    req.employee!.name,
    getParam(req.params.id),
    req.body
  );
  sendResponse(res, 200, data, 'Blog post updated');
});

export const deleteBlog = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.deleteEmployeeBlog(
    req.employee!.id,
    req.employee!.name,
    getParam(req.params.id)
  );
  sendResponse(res, 200, data, 'Blog post deleted');
});

export const getRFQs = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.getEmployeePermittedRFQs(
    Number(req.query.page) || 1,
    Number(req.query.limit) || 25
  );
  sendResponse(res, 200, data);
});

export const getCatalogues = asyncHandler(async (_req: AuthRequest, res: Response) => {
  const data = await empService.getEmployeePermittedCatalogues();
  sendResponse(res, 200, data);
});

export const uploadCatalogue = asyncHandler(async (req: AuthRequest, res: Response) => {
  if (!req.file) {
    return sendResponse(res, 400, null, 'PDF file is required');
  }
  const catalogue = await catalogueService.uploadCatalogue(req.file, req.body?.title);
  sendResponse(res, 201, catalogue, 'Catalogue / Pricing PDF uploaded');
});

export const sendLeadEmail = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await empService.sendEmployeeLeadEmail(
    req.employee!.id,
    req.employee!.name,
    req.employee!.email,
    req.body
  );
  sendResponse(
    res,
    200,
    data,
    data.sentViaSmtp ? 'Email sent with attachments' : 'Mailto link generated'
  );
});

export const getMyAuditLogs = asyncHandler(async (req: AuthRequest, res: Response) => {
  const data = await auditService.getAuditLogs({
    page: Number(req.query.page) || 1,
    limit: Number(req.query.limit) || 25,
    actorId: req.employee!.id,
  });
  sendResponse(res, 200, data);
});
