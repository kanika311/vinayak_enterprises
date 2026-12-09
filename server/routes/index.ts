import { Router } from 'express';
import { protect, authorize, optionalAuth, protectEmployee, authorizeEmployee } from '../middleware/auth';
import { validate } from '../middleware/validate';
import { authLimiter } from '../middleware/rateLimiter';
import { upload, sheetUpload } from '../middleware/upload';
import { PERMISSIONS } from '../constants';
import {
  loginValidation,
  productValidation,
  leadValidation,
  rfqValidation,
  blogValidation,
  testimonialValidation,
} from '../validators';
import * as authCtrl from '../controllers/authController';
import * as productCtrl from '../controllers/productController';
import * as moduleCtrl from '../controllers/moduleController';
import * as empAdminCtrl from '../controllers/employeeAdminController';
import * as empPortalCtrl from '../controllers/employeePortalController';

const router = Router();

// Auth
router.post('/auth/login', authLimiter, loginValidation, validate, authCtrl.login);
router.post('/auth/forgot-password', authCtrl.forgotPassword);
router.post('/auth/reset-password', authCtrl.resetPassword);
router.get('/auth/me', protect, authCtrl.getMe);
router.post('/auth/change-password', protect, authCtrl.changePassword);
router.get('/admins', protect, authorize(PERMISSIONS.USERS), authCtrl.getAdmins);
router.post('/admins', protect, authorize(PERMISSIONS.USERS), authCtrl.createAdmin);
router.put('/admins/:id', protect, authorize(PERMISSIONS.USERS), authCtrl.updateAdmin);
router.delete('/admins/:id', protect, authorize(PERMISSIONS.USERS), authCtrl.deleteAdmin);

// Dashboard
router.get('/dashboard', protect, authorize(PERMISSIONS.DASHBOARD), authCtrl.getDashboard);
router.get('/dashboard/notifications', protect, authCtrl.getDashboardNotifications);

// Products - Public
router.get('/products', productCtrl.getProducts);
router.get('/products/slug/:slug', productCtrl.getProductBySlug);

// Products - Admin
router.post('/products/upload-image', protect, authorize(PERMISSIONS.PRODUCTS), upload.single('file'), productCtrl.uploadProductImage);
router.get('/products/:id', protect, authorize(PERMISSIONS.PRODUCTS), productCtrl.getProduct);
router.post('/products', protect, authorize(PERMISSIONS.PRODUCTS), productValidation, validate, productCtrl.createProduct);
router.put('/products/:id', protect, authorize(PERMISSIONS.PRODUCTS), productCtrl.updateProduct);
router.delete('/products/:id', protect, authorize(PERMISSIONS.PRODUCTS), productCtrl.deleteProduct);

// Categories
router.get('/categories', moduleCtrl.getCategories);
router.get('/categories/slug/:slug', moduleCtrl.getCategoryBySlug);
router.post('/categories', protect, authorize(PERMISSIONS.CATEGORIES), moduleCtrl.createCategory);
router.put('/categories/:id', protect, authorize(PERMISSIONS.CATEGORIES), moduleCtrl.updateCategory);
router.delete('/categories/:id', protect, authorize(PERMISSIONS.CATEGORIES), moduleCtrl.deleteCategory);

// Leads
router.post('/leads', leadValidation, validate, moduleCtrl.createLead);
router.get('/leads', protect, authorize(PERMISSIONS.LEADS), moduleCtrl.getLeads);
router.put('/leads/:id', protect, authorize(PERMISSIONS.LEADS), moduleCtrl.updateLead);
router.post('/leads/:id/notes', protect, authorize(PERMISSIONS.LEADS), moduleCtrl.addLeadNote);
router.put('/leads/:id/assign', protect, authorize(PERMISSIONS.LEADS), moduleCtrl.assignLead);

// RFQs
router.post('/rfqs', rfqValidation, validate, moduleCtrl.createRFQ);
router.get('/rfqs', protect, authorize(PERMISSIONS.RFQS), moduleCtrl.getRFQs);
router.put('/rfqs/:id', protect, authorize(PERMISSIONS.RFQS), moduleCtrl.updateRFQ);
router.get('/rfqs/report', protect, authorize(PERMISSIONS.RFQS), moduleCtrl.getRFQReport);

// Blogs
router.post('/blogs/upload-image', protect, authorize(PERMISSIONS.BLOGS), upload.single('file'), productCtrl.uploadProductImage);
router.get('/blogs', optionalAuth, moduleCtrl.getBlogs);
router.get('/blogs/slug/:slug', moduleCtrl.getBlogBySlug);
router.get('/blogs/:id', protect, authorize(PERMISSIONS.BLOGS), moduleCtrl.getBlogById);
router.post('/blogs', protect, authorize(PERMISSIONS.BLOGS), blogValidation, validate, moduleCtrl.createBlog);
router.put('/blogs/:id', protect, authorize(PERMISSIONS.BLOGS), moduleCtrl.updateBlog);
router.delete('/blogs/:id', protect, authorize(PERMISSIONS.BLOGS), moduleCtrl.deleteBlog);

// Catalogues
router.get('/catalogues', moduleCtrl.getCatalogues);
router.get('/catalogues/signature', protect, moduleCtrl.getCatalogueUploadSignature);
router.post('/catalogues/upload', protect, authorize(PERMISSIONS.CATALOGUES), upload.single('file'), moduleCtrl.uploadCatalogueFile);
router.post('/catalogues', protect, authorize(PERMISSIONS.CATALOGUES), moduleCtrl.createCatalogue);
router.put('/catalogues/:id', protect, authorize(PERMISSIONS.CATALOGUES), moduleCtrl.updateCatalogue);
router.post('/catalogues/:id/download', moduleCtrl.trackDownload);
router.delete('/catalogues/:id', protect, authorize(PERMISSIONS.CATALOGUES), moduleCtrl.deleteCatalogue);

// Testimonials
router.get('/testimonials', optionalAuth, moduleCtrl.getTestimonials);
router.post('/testimonials/submit', upload.single('photo'), testimonialValidation, validate, moduleCtrl.submitTestimonial);
router.post('/testimonials', protect, authorize(PERMISSIONS.TESTIMONIALS), moduleCtrl.createTestimonial);
router.put('/testimonials/:id', protect, authorize(PERMISSIONS.TESTIMONIALS), moduleCtrl.updateTestimonial);
router.delete('/testimonials/:id', protect, authorize(PERMISSIONS.TESTIMONIALS), moduleCtrl.deleteTestimonial);

// Customers
router.get('/customers', protect, authorize(PERMISSIONS.CUSTOMERS), moduleCtrl.getCustomers);
router.post('/customers', protect, authorize(PERMISSIONS.CUSTOMERS), moduleCtrl.createCustomer);
router.put('/customers/:id', protect, authorize(PERMISSIONS.CUSTOMERS), moduleCtrl.updateCustomer);
router.delete('/customers/:id', protect, authorize(PERMISSIONS.CUSTOMERS), moduleCtrl.deleteCustomer);

// Newsletter
router.post('/subscribers', moduleCtrl.subscribe);
router.get('/subscribers', protect, authorize(PERMISSIONS.NEWSLETTER), moduleCtrl.getSubscribers);
router.get('/subscribers/export', protect, authorize(PERMISSIONS.NEWSLETTER), moduleCtrl.exportSubscribers);

// Inquiries
router.post('/inquiries', moduleCtrl.createInquiry);
router.get('/inquiries', protect, authorize(PERMISSIONS.INQUIRIES), moduleCtrl.getInquiries);
router.put('/inquiries/:id', protect, authorize(PERMISSIONS.INQUIRIES), moduleCtrl.updateInquiry);

// Banners (hero looping background videos)
router.get('/banners/public', moduleCtrl.getPublicBanners);
router.get('/banners', protect, authorize(PERMISSIONS.PAGES), moduleCtrl.getBanners);
router.post('/banners/upload-video', protect, authorize(PERMISSIONS.PAGES), upload.single('file'), moduleCtrl.uploadBannerVideo);
router.post('/banners', protect, authorize(PERMISSIONS.PAGES), moduleCtrl.createBanner);
router.put('/banners/:id', protect, authorize(PERMISSIONS.PAGES), moduleCtrl.updateBanner);
router.delete('/banners/:id', protect, authorize(PERMISSIONS.PAGES), moduleCtrl.deleteBanner);

// Showcase Videos (Equipment Demos & Lab Tutorials)
router.get('/videos/public', moduleCtrl.getPublicVideos);
router.get('/videos/signature', protect, moduleCtrl.getVideoUploadSignature);
router.post('/videos/:id/view', moduleCtrl.trackVideoView);
router.get('/videos', protect, authorize(PERMISSIONS.MEDIA), moduleCtrl.getShowcaseVideos);
router.post('/videos/upload', protect, authorize(PERMISSIONS.MEDIA), upload.single('file'), moduleCtrl.uploadShowcaseVideo);
router.post('/videos', protect, authorize(PERMISSIONS.MEDIA), moduleCtrl.createShowcaseVideo);
router.put('/videos/:id', protect, authorize(PERMISSIONS.MEDIA), moduleCtrl.updateShowcaseVideo);
router.delete('/videos/:id', protect, authorize(PERMISSIONS.MEDIA), moduleCtrl.deleteShowcaseVideo);

// Media
router.get('/media', protect, authorize(PERMISSIONS.MEDIA), moduleCtrl.getMedia);
router.post('/media/upload', protect, authorize(PERMISSIONS.MEDIA), upload.single('file'), moduleCtrl.uploadMedia);
router.delete('/media/:id', protect, authorize(PERMISSIONS.MEDIA), moduleCtrl.deleteMedia);

// Pages CMS
router.get('/pages', protect, authorize(PERMISSIONS.PAGES), moduleCtrl.getPages);
router.get('/pages/:slug', moduleCtrl.getPageBySlug);
router.put('/pages/:slug', protect, authorize(PERMISSIONS.PAGES), moduleCtrl.upsertPage);

// Settings
router.get('/settings/public', moduleCtrl.getPublicSettings);
router.get('/settings', protect, authorize(PERMISSIONS.SETTINGS), moduleCtrl.getSettings);
router.put('/settings', protect, authorize(PERMISSIONS.SETTINGS), moduleCtrl.updateSettings);

// SEO
router.get('/seo', protect, authorize(PERMISSIONS.SEO), moduleCtrl.getSEOEntries);
router.put('/seo/:path(*)', protect, authorize(PERMISSIONS.SEO), moduleCtrl.upsertSEO);
router.get('/sitemap.xml', moduleCtrl.getSitemap);
router.get('/robots.txt', moduleCtrl.getRobotsTxt);

// Analytics
router.post('/analytics/track', moduleCtrl.trackEvent);
router.get('/analytics', protect, authorize(PERMISSIONS.ANALYTICS), moduleCtrl.getAnalytics);

// ============================================================================
// ADMIN — EMPLOYEE MANAGEMENT & BULK TASK ASSIGNMENT
// ============================================================================
router.get('/admin/employees/leaderboard', protect, authorize(PERMISSIONS.EMPLOYEES), empAdminCtrl.getLeaderboard);
router.get('/admin/employees', protect, authorize(PERMISSIONS.EMPLOYEES), empAdminCtrl.listEmployees);
router.post('/admin/employees', protect, authorize(PERMISSIONS.EMPLOYEES), empAdminCtrl.createEmployee);
router.get('/admin/employees/:id', protect, authorize(PERMISSIONS.EMPLOYEES), empAdminCtrl.getEmployee);
router.put('/admin/employees/:id', protect, authorize(PERMISSIONS.EMPLOYEES), empAdminCtrl.updateEmployee);
router.delete('/admin/employees/:id', protect, authorize(PERMISSIONS.EMPLOYEES), empAdminCtrl.deleteEmployee);
router.put('/admin/employees/:id/permissions', protect, authorize(PERMISSIONS.EMPLOYEES), empAdminCtrl.updatePermissions);
router.get('/admin/employees/:id/sessions', protect, authorize(PERMISSIONS.EMPLOYEES), empAdminCtrl.getEmployeeSessions);
router.post('/admin/employees/:id/force-logout', protect, authorize(PERMISSIONS.EMPLOYEES), empAdminCtrl.forceLogoutEmployee);

// Admin Tasks & Sheet Upload
router.get('/admin/tasks', protect, authorize(PERMISSIONS.TASKS, PERMISSIONS.EMPLOYEES), empAdminCtrl.listTaskBatches);
router.post('/admin/tasks/written', protect, authorize(PERMISSIONS.TASKS, PERMISSIONS.EMPLOYEES), empAdminCtrl.assignWrittenTask);
router.post('/admin/tasks/sheet', protect, authorize(PERMISSIONS.TASKS, PERMISSIONS.EMPLOYEES), sheetUpload.single('file'), empAdminCtrl.assignSheetTask);
router.get('/admin/tasks/:batchId/rows', protect, authorize(PERMISSIONS.TASKS, PERMISSIONS.EMPLOYEES), empAdminCtrl.getTaskBatchRows);
router.get('/admin/tasks/:batchId/export', protect, authorize(PERMISSIONS.TASKS, PERMISSIONS.EMPLOYEES), empAdminCtrl.exportTaskBatch);
router.put('/admin/tasks/:batchId/whatsapp-message', protect, authorize(PERMISSIONS.TASKS, PERMISSIONS.EMPLOYEES), empAdminCtrl.updateTaskBatchWhatsApp);
router.post('/admin/tasks/:batchId/reopen', protect, authorize(PERMISSIONS.TASKS, PERMISSIONS.EMPLOYEES), empAdminCtrl.reopenTaskBatch);
router.delete('/admin/tasks/:batchId', protect, authorize(PERMISSIONS.TASKS, PERMISSIONS.EMPLOYEES), empAdminCtrl.deleteTaskBatch);

// Admin Alerts & Audit Logs
router.post('/admin/employee-alerts', protect, authorize(PERMISSIONS.EMPLOYEES), empAdminCtrl.sendAlert);
router.get('/admin/employee-alerts', protect, authorize(PERMISSIONS.EMPLOYEES), empAdminCtrl.listAlerts);
router.get('/admin/audit-logs', protect, authorize(PERMISSIONS.EMPLOYEES, PERMISSIONS.DASHBOARD), empAdminCtrl.getAuditLogs);

// ============================================================================
// EMPLOYEE PORTAL — AUTH, SESSION, DASHBOARD, TASKS CRM & PERMITTED MODULES
// ============================================================================
router.post('/employee/auth/login', authLimiter, loginValidation, validate, empPortalCtrl.login);
router.get('/employee/auth/me', protectEmployee, empPortalCtrl.getMe);
router.post('/employee/auth/logout', protectEmployee, empPortalCtrl.logout);
router.post('/employee/session/ping', protectEmployee, empPortalCtrl.ping);
router.post('/employee/session/break', protectEmployee, empPortalCtrl.toggleBreak);

router.get('/employee/dashboard', protectEmployee, authorizeEmployee('dashboard'), empPortalCtrl.getDashboard);

// Employee Tasks CRM
router.get('/employee/tasks/batches', protectEmployee, authorizeEmployee('tasks'), empPortalCtrl.getBatches);
router.get('/employee/tasks/batches/:batchId/rows', protectEmployee, authorizeEmployee('tasks'), empPortalCtrl.getBatchRows);
router.post('/employee/tasks/batches/:batchId/resync', protectEmployee, authorizeEmployee('tasks'), empPortalCtrl.resyncColumns);
router.post('/employee/tasks/batches/:batchId/submit', protectEmployee, authorizeEmployee('tasks'), empPortalCtrl.submitBatch);
router.get('/employee/tasks/rows/:rowId', protectEmployee, authorizeEmployee('tasks'), empPortalCtrl.getTaskRow);
router.put('/employee/tasks/rows/:rowId', protectEmployee, authorizeEmployee('tasks'), empPortalCtrl.updateTaskRow);
router.post('/employee/tasks/rows/:rowId/convert', protectEmployee, authorizeEmployee('tasks'), empPortalCtrl.convertTaskRow);
router.post('/employee/tasks/rows/:rowId/unconvert', protectEmployee, authorizeEmployee('tasks'), empPortalCtrl.unconvertTaskRow);
router.post('/employee/tasks/bulk-contacted', protectEmployee, authorizeEmployee('tasks'), empPortalCtrl.bulkMarkContacted);
router.post('/employee/tasks/transfer', protectEmployee, authorizeEmployee('tasks', 'shareTasks'), empPortalCtrl.bulkTransferLeads);
router.get('/employee/co-employees', protectEmployee, authorizeEmployee('tasks', 'shareTasks'), empPortalCtrl.getCoEmployees);

// Employee Alerts
router.get('/employee/alerts', protectEmployee, empPortalCtrl.getAlerts);
router.post('/employee/alerts/:alertId/ack', protectEmployee, empPortalCtrl.acknowledgeAlert);

// Employee Permitted CRM Modules
router.get('/employee/leads', protectEmployee, authorizeEmployee('leads'), empPortalCtrl.getLeads);
router.get('/employee/customers', protectEmployee, authorizeEmployee('customers', 'orders'), empPortalCtrl.getCustomers);
router.post('/employee/customers', protectEmployee, authorizeEmployee('customers', 'orders'), empPortalCtrl.createCustomer);
router.put('/employee/customers/:id', protectEmployee, authorizeEmployee('customers', 'orders'), empPortalCtrl.updateCustomer);
router.delete('/employee/customers/:id', protectEmployee, authorizeEmployee('customers', 'orders'), empPortalCtrl.deleteCustomer);
router.get('/employee/inquiries', protectEmployee, authorizeEmployee('inquiries'), empPortalCtrl.getInquiries);
router.get('/employee/products', protectEmployee, authorizeEmployee('products', 'productsCreate', 'productsEdit', 'productsDelete'), empPortalCtrl.getProducts);
router.get('/employee/categories', protectEmployee, authorizeEmployee('products', 'productsCreate', 'productsEdit'), empPortalCtrl.getCategories);
router.post('/employee/products', protectEmployee, authorizeEmployee('productsCreate'), empPortalCtrl.createProduct);
router.put('/employee/products/:id', protectEmployee, authorizeEmployee('productsEdit'), empPortalCtrl.updateProduct);
router.delete('/employee/products/:id', protectEmployee, authorizeEmployee('productsDelete'), empPortalCtrl.deleteProduct);
router.get('/employee/blogs', protectEmployee, authorizeEmployee('blogs', 'blogsCreate', 'blogsEdit', 'blogsDelete'), empPortalCtrl.getBlogs);
router.post('/employee/blogs', protectEmployee, authorizeEmployee('blogsCreate'), empPortalCtrl.createBlog);
router.put('/employee/blogs/:id', protectEmployee, authorizeEmployee('blogsEdit'), empPortalCtrl.updateBlog);
router.delete('/employee/blogs/:id', protectEmployee, authorizeEmployee('blogsDelete'), empPortalCtrl.deleteBlog);
router.get('/employee/rfqs', protectEmployee, authorizeEmployee('rfqs', 'orders'), empPortalCtrl.getRFQs);
router.get('/employee/catalogues', protectEmployee, authorizeEmployee('catalogues', 'tasks'), empPortalCtrl.getCatalogues);
router.post('/employee/catalogues/upload', protectEmployee, authorizeEmployee('catalogues', 'tasks'), upload.single('file'), empPortalCtrl.uploadCatalogue);
router.post('/employee/tasks/send-email', protectEmployee, authorizeEmployee('tasks'), empPortalCtrl.sendLeadEmail);
router.get('/employee/audit-logs', protectEmployee, authorizeEmployee('auditLogs'), empPortalCtrl.getMyAuditLogs);

export default router;
