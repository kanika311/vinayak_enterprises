"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
const express_1 = require("express");
const auth_1 = require("../middleware/auth");
const validate_1 = require("../middleware/validate");
const rateLimiter_1 = require("../middleware/rateLimiter");
const upload_1 = require("../middleware/upload");
const constants_1 = require("../constants");
const validators_1 = require("../validators");
const authCtrl = __importStar(require("../controllers/authController"));
const productCtrl = __importStar(require("../controllers/productController"));
const moduleCtrl = __importStar(require("../controllers/moduleController"));
const empAdminCtrl = __importStar(require("../controllers/employeeAdminController"));
const empPortalCtrl = __importStar(require("../controllers/employeePortalController"));
const router = (0, express_1.Router)();
// Auth
router.post('/auth/login', rateLimiter_1.authLimiter, validators_1.loginValidation, validate_1.validate, authCtrl.login);
router.post('/auth/forgot-password', authCtrl.forgotPassword);
router.post('/auth/reset-password', authCtrl.resetPassword);
router.get('/auth/me', auth_1.protect, authCtrl.getMe);
router.get('/admins', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.USERS), authCtrl.getAdmins);
router.post('/admins', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.USERS), authCtrl.createAdmin);
router.put('/admins/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.USERS), authCtrl.updateAdmin);
// Dashboard
router.get('/dashboard', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.DASHBOARD), authCtrl.getDashboard);
router.get('/dashboard/notifications', auth_1.protect, authCtrl.getDashboardNotifications);
// Products - Public
router.get('/products', productCtrl.getProducts);
router.get('/products/slug/:slug', productCtrl.getProductBySlug);
// Products - Admin
router.post('/products/upload-image', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.PRODUCTS), upload_1.upload.single('file'), productCtrl.uploadProductImage);
router.get('/products/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.PRODUCTS), productCtrl.getProduct);
router.post('/products', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.PRODUCTS), validators_1.productValidation, validate_1.validate, productCtrl.createProduct);
router.put('/products/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.PRODUCTS), productCtrl.updateProduct);
router.delete('/products/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.PRODUCTS), productCtrl.deleteProduct);
// Categories
router.get('/categories', moduleCtrl.getCategories);
router.get('/categories/slug/:slug', moduleCtrl.getCategoryBySlug);
router.post('/categories', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.CATEGORIES), moduleCtrl.createCategory);
router.put('/categories/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.CATEGORIES), moduleCtrl.updateCategory);
router.delete('/categories/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.CATEGORIES), moduleCtrl.deleteCategory);
// Leads
router.post('/leads', validators_1.leadValidation, validate_1.validate, moduleCtrl.createLead);
router.get('/leads', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.LEADS), moduleCtrl.getLeads);
router.put('/leads/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.LEADS), moduleCtrl.updateLead);
router.post('/leads/:id/notes', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.LEADS), moduleCtrl.addLeadNote);
router.put('/leads/:id/assign', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.LEADS), moduleCtrl.assignLead);
// RFQs
router.post('/rfqs', validators_1.rfqValidation, validate_1.validate, moduleCtrl.createRFQ);
router.get('/rfqs', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.RFQS), moduleCtrl.getRFQs);
router.put('/rfqs/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.RFQS), moduleCtrl.updateRFQ);
router.get('/rfqs/report', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.RFQS), moduleCtrl.getRFQReport);
// Blogs
router.post('/blogs/upload-image', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.BLOGS), upload_1.upload.single('file'), productCtrl.uploadProductImage);
router.get('/blogs', auth_1.optionalAuth, moduleCtrl.getBlogs);
router.get('/blogs/slug/:slug', moduleCtrl.getBlogBySlug);
router.get('/blogs/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.BLOGS), moduleCtrl.getBlogById);
router.post('/blogs', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.BLOGS), validators_1.blogValidation, validate_1.validate, moduleCtrl.createBlog);
router.put('/blogs/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.BLOGS), moduleCtrl.updateBlog);
router.delete('/blogs/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.BLOGS), moduleCtrl.deleteBlog);
// Catalogues
router.get('/catalogues', moduleCtrl.getCatalogues);
router.get('/catalogues/signature', auth_1.protect, moduleCtrl.getCatalogueUploadSignature);
router.post('/catalogues/upload', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.CATALOGUES), upload_1.upload.single('file'), moduleCtrl.uploadCatalogueFile);
router.post('/catalogues', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.CATALOGUES), moduleCtrl.createCatalogue);
router.put('/catalogues/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.CATALOGUES), moduleCtrl.updateCatalogue);
router.post('/catalogues/:id/download', moduleCtrl.trackDownload);
router.delete('/catalogues/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.CATALOGUES), moduleCtrl.deleteCatalogue);
// Testimonials
router.get('/testimonials', auth_1.optionalAuth, moduleCtrl.getTestimonials);
router.post('/testimonials/submit', upload_1.upload.single('photo'), validators_1.testimonialValidation, validate_1.validate, moduleCtrl.submitTestimonial);
router.post('/testimonials', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.TESTIMONIALS), moduleCtrl.createTestimonial);
router.put('/testimonials/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.TESTIMONIALS), moduleCtrl.updateTestimonial);
router.delete('/testimonials/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.TESTIMONIALS), moduleCtrl.deleteTestimonial);
// Customers
router.get('/customers', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.CUSTOMERS), moduleCtrl.getCustomers);
router.post('/customers', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.CUSTOMERS), moduleCtrl.createCustomer);
router.put('/customers/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.CUSTOMERS), moduleCtrl.updateCustomer);
router.delete('/customers/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.CUSTOMERS), moduleCtrl.deleteCustomer);
// Newsletter
router.post('/subscribers', moduleCtrl.subscribe);
router.get('/subscribers', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.NEWSLETTER), moduleCtrl.getSubscribers);
router.get('/subscribers/export', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.NEWSLETTER), moduleCtrl.exportSubscribers);
// Inquiries
router.post('/inquiries', moduleCtrl.createInquiry);
router.get('/inquiries', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.INQUIRIES), moduleCtrl.getInquiries);
router.put('/inquiries/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.INQUIRIES), moduleCtrl.updateInquiry);
// Banners (hero looping background videos)
router.get('/banners/public', moduleCtrl.getPublicBanners);
router.get('/banners', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.PAGES), moduleCtrl.getBanners);
router.post('/banners/upload-video', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.PAGES), upload_1.upload.single('file'), moduleCtrl.uploadBannerVideo);
router.post('/banners', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.PAGES), moduleCtrl.createBanner);
router.put('/banners/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.PAGES), moduleCtrl.updateBanner);
router.delete('/banners/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.PAGES), moduleCtrl.deleteBanner);
// Showcase Videos (Equipment Demos & Lab Tutorials)
router.get('/videos/public', moduleCtrl.getPublicVideos);
router.get('/videos/signature', auth_1.protect, moduleCtrl.getVideoUploadSignature);
router.post('/videos/:id/view', moduleCtrl.trackVideoView);
router.get('/videos', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.MEDIA), moduleCtrl.getShowcaseVideos);
router.post('/videos/upload', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.MEDIA), upload_1.upload.single('file'), moduleCtrl.uploadShowcaseVideo);
router.post('/videos', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.MEDIA), moduleCtrl.createShowcaseVideo);
router.put('/videos/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.MEDIA), moduleCtrl.updateShowcaseVideo);
router.delete('/videos/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.MEDIA), moduleCtrl.deleteShowcaseVideo);
// Media
router.get('/media', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.MEDIA), moduleCtrl.getMedia);
router.post('/media/upload', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.MEDIA), upload_1.upload.single('file'), moduleCtrl.uploadMedia);
router.delete('/media/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.MEDIA), moduleCtrl.deleteMedia);
// Pages CMS
router.get('/pages', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.PAGES), moduleCtrl.getPages);
router.get('/pages/:slug', moduleCtrl.getPageBySlug);
router.put('/pages/:slug', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.PAGES), moduleCtrl.upsertPage);
// Settings
router.get('/settings/public', moduleCtrl.getPublicSettings);
router.get('/settings', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.SETTINGS), moduleCtrl.getSettings);
router.put('/settings', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.SETTINGS), moduleCtrl.updateSettings);
// SEO
router.get('/seo', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.SEO), moduleCtrl.getSEOEntries);
router.put('/seo/:path(*)', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.SEO), moduleCtrl.upsertSEO);
router.get('/sitemap.xml', moduleCtrl.getSitemap);
router.get('/robots.txt', moduleCtrl.getRobotsTxt);
// Analytics
router.post('/analytics/track', moduleCtrl.trackEvent);
router.get('/analytics', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.ANALYTICS), moduleCtrl.getAnalytics);
// ============================================================================
// ADMIN — EMPLOYEE MANAGEMENT & BULK TASK ASSIGNMENT
// ============================================================================
router.get('/admin/employees/leaderboard', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.EMPLOYEES), empAdminCtrl.getLeaderboard);
router.get('/admin/employees', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.EMPLOYEES), empAdminCtrl.listEmployees);
router.post('/admin/employees', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.EMPLOYEES), empAdminCtrl.createEmployee);
router.get('/admin/employees/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.EMPLOYEES), empAdminCtrl.getEmployee);
router.put('/admin/employees/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.EMPLOYEES), empAdminCtrl.updateEmployee);
router.delete('/admin/employees/:id', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.EMPLOYEES), empAdminCtrl.deleteEmployee);
router.put('/admin/employees/:id/permissions', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.EMPLOYEES), empAdminCtrl.updatePermissions);
router.get('/admin/employees/:id/sessions', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.EMPLOYEES), empAdminCtrl.getEmployeeSessions);
router.post('/admin/employees/:id/force-logout', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.EMPLOYEES), empAdminCtrl.forceLogoutEmployee);
// Admin Tasks & Sheet Upload
router.get('/admin/tasks', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.TASKS, constants_1.PERMISSIONS.EMPLOYEES), empAdminCtrl.listTaskBatches);
router.post('/admin/tasks/written', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.TASKS, constants_1.PERMISSIONS.EMPLOYEES), empAdminCtrl.assignWrittenTask);
router.post('/admin/tasks/sheet', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.TASKS, constants_1.PERMISSIONS.EMPLOYEES), upload_1.sheetUpload.single('file'), empAdminCtrl.assignSheetTask);
router.get('/admin/tasks/:batchId/rows', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.TASKS, constants_1.PERMISSIONS.EMPLOYEES), empAdminCtrl.getTaskBatchRows);
router.get('/admin/tasks/:batchId/export', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.TASKS, constants_1.PERMISSIONS.EMPLOYEES), empAdminCtrl.exportTaskBatch);
router.post('/admin/tasks/:batchId/reopen', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.TASKS, constants_1.PERMISSIONS.EMPLOYEES), empAdminCtrl.reopenTaskBatch);
router.delete('/admin/tasks/:batchId', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.TASKS, constants_1.PERMISSIONS.EMPLOYEES), empAdminCtrl.deleteTaskBatch);
// Admin Alerts & Audit Logs
router.post('/admin/employee-alerts', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.EMPLOYEES), empAdminCtrl.sendAlert);
router.get('/admin/employee-alerts', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.EMPLOYEES), empAdminCtrl.listAlerts);
router.get('/admin/audit-logs', auth_1.protect, (0, auth_1.authorize)(constants_1.PERMISSIONS.EMPLOYEES, constants_1.PERMISSIONS.DASHBOARD), empAdminCtrl.getAuditLogs);
// ============================================================================
// EMPLOYEE PORTAL — AUTH, SESSION, DASHBOARD, TASKS CRM & PERMITTED MODULES
// ============================================================================
router.post('/employee/auth/login', rateLimiter_1.authLimiter, validators_1.loginValidation, validate_1.validate, empPortalCtrl.login);
router.get('/employee/auth/me', auth_1.protectEmployee, empPortalCtrl.getMe);
router.post('/employee/auth/logout', auth_1.protectEmployee, empPortalCtrl.logout);
router.post('/employee/session/ping', auth_1.protectEmployee, empPortalCtrl.ping);
router.post('/employee/session/break', auth_1.protectEmployee, empPortalCtrl.toggleBreak);
router.get('/employee/dashboard', auth_1.protectEmployee, (0, auth_1.authorizeEmployee)('dashboard'), empPortalCtrl.getDashboard);
// Employee Tasks CRM
router.get('/employee/tasks/batches', auth_1.protectEmployee, (0, auth_1.authorizeEmployee)('tasks'), empPortalCtrl.getBatches);
router.get('/employee/tasks/batches/:batchId/rows', auth_1.protectEmployee, (0, auth_1.authorizeEmployee)('tasks'), empPortalCtrl.getBatchRows);
router.post('/employee/tasks/batches/:batchId/resync', auth_1.protectEmployee, (0, auth_1.authorizeEmployee)('tasks'), empPortalCtrl.resyncColumns);
router.post('/employee/tasks/batches/:batchId/submit', auth_1.protectEmployee, (0, auth_1.authorizeEmployee)('tasks'), empPortalCtrl.submitBatch);
router.get('/employee/tasks/rows/:rowId', auth_1.protectEmployee, (0, auth_1.authorizeEmployee)('tasks'), empPortalCtrl.getTaskRow);
router.put('/employee/tasks/rows/:rowId', auth_1.protectEmployee, (0, auth_1.authorizeEmployee)('tasks'), empPortalCtrl.updateTaskRow);
router.post('/employee/tasks/rows/:rowId/convert', auth_1.protectEmployee, (0, auth_1.authorizeEmployee)('tasks'), empPortalCtrl.convertTaskRow);
router.post('/employee/tasks/bulk-contacted', auth_1.protectEmployee, (0, auth_1.authorizeEmployee)('tasks'), empPortalCtrl.bulkMarkContacted);
router.post('/employee/tasks/transfer', auth_1.protectEmployee, (0, auth_1.authorizeEmployee)('tasks', 'shareTasks'), empPortalCtrl.bulkTransferLeads);
router.get('/employee/co-employees', auth_1.protectEmployee, (0, auth_1.authorizeEmployee)('tasks', 'shareTasks'), empPortalCtrl.getCoEmployees);
// Employee Alerts
router.get('/employee/alerts', auth_1.protectEmployee, empPortalCtrl.getAlerts);
router.post('/employee/alerts/:alertId/ack', auth_1.protectEmployee, empPortalCtrl.acknowledgeAlert);
// Employee Permitted CRM Modules
router.get('/employee/leads', auth_1.protectEmployee, (0, auth_1.authorizeEmployee)('leads'), empPortalCtrl.getLeads);
router.get('/employee/customers', auth_1.protectEmployee, (0, auth_1.authorizeEmployee)('customers', 'orders'), empPortalCtrl.getCustomers);
router.get('/employee/inquiries', auth_1.protectEmployee, (0, auth_1.authorizeEmployee)('inquiries'), empPortalCtrl.getInquiries);
router.get('/employee/products', auth_1.protectEmployee, (0, auth_1.authorizeEmployee)('products'), empPortalCtrl.getProducts);
router.get('/employee/rfqs', auth_1.protectEmployee, (0, auth_1.authorizeEmployee)('rfqs', 'orders'), empPortalCtrl.getRFQs);
router.get('/employee/catalogues', auth_1.protectEmployee, (0, auth_1.authorizeEmployee)('catalogues'), empPortalCtrl.getCatalogues);
router.get('/employee/audit-logs', auth_1.protectEmployee, (0, auth_1.authorizeEmployee)('auditLogs'), empPortalCtrl.getMyAuditLogs);
exports.default = router;
