const { validateLimit } = require('./services/emissionsThreshold');
const { decimal } = require('./services/precision');
// Main Express API entry point for EcoTrack Hub.
const express = require("express");
const cors = require("cors");
const compression = require("compression");
const { createLoginLimiter } = require('./middleware/loginLimiter');

// Load server-only environment variables from backend/.env.
require("dotenv").config({ path: require("path").join(__dirname, ".env") });

const {
  getDb,
  initDb,
  getAllEmissions,
  insertEmissionRecord,
  findUserByEmail,
  companyExists,
  getEmissionsReport,
  getDashboardData,
  seedUsers,
  getAllCompanies,
  findCompanyByName,
  createCompanyWithUser,
  findCompanyById,
  updateCompany,
  resetCompanyUserPassword,
  setCompanyStatus,
  deleteCompany,
  getEmissionById,
  updateEmissionRecord,
  deleteEmissionRecord,
  getAllProjects,
  getProjectById,
  purchaseCredits,
  getTransactions,
  getCompanyPortfolio,
} = require("./config/db");
const { calculateEmissions: engineCalculate } = require("./services/calculationEngine");
async function calculateEmissions(input) {
 const db=await getDb();const {rows}=await db.query('SELECT * FROM emission_factor_versions WHERE category=$1 AND active',[input.category]);
 if(!rows.length) throw new Error("No active factor for this category.");
 const f=rows[0];return {...engineCalculate(input,{...f,factor:f.factor,unit:f.unit,methodology:f.methodology,defaultScope:f.default_scope,source:f.source_reference}),factorVersionId:f.id};
}
const { hashPassword, verifyPassword, signToken, requireAuth, requireAdmin } = require("./middleware/auth");

const app = express();
const PORT = Number(process.env.PORT || 4000);

const production = process.env.NODE_ENV === 'production' || process.env.RENDER === 'true';
function normalizeOrigin(value) {
  if (!/^https?:\/\/[^/?#@\s\\]+\/?$/i.test(value)) return null;
  try {
    const url = new URL(value);
    if (production && url.protocol !== 'https:') return null;
    return url.origin;
  } catch { return null; }
}
const allowedOrigins = new Set((process.env.FRONTEND_URL || '').split(',')
  .map(value => normalizeOrigin(value.trim())).filter(Boolean));

function isAllowedOrigin(origin) {
  if (origin === undefined) return true;
  const normalized = normalizeOrigin(origin);
  return normalized && (allowedOrigins.has(normalized) ||
    (!production && /^http:\/\/(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(normalized)));
}

// Valid units accepted for each emissions category.
const VALID_UNITS = {
  "Purchased Electricity": ["kWh", "MWh"],
  "Fleet & Fuel": ["L", "liters"],
  Facilities: ["m3", "m³"],
  "Business Travel": ["passenger-km"],
  "Purchased Goods": ["tons", "tonnes"],
  "Logistics & Freight": ["shipments"],
  Other: ["unit", "units"],
};

// Reject before route execution, including simple requests and preflight.
app.use((req, res, next) => {
  res.vary('Origin');
  if (!isAllowedOrigin(req.headers.origin)) {
    return res.status(403).json({ success: false, error: 'Origin is not allowed by CORS.' });
  }
  next();
});
app.use(
  cors({
    origin: true,
    methods: ['GET','HEAD','POST','PUT','PATCH','DELETE','OPTIONS'],
    credentials: true,
    maxAge: 600,
    allowedHeaders: ["Content-Type", "Authorization", "Idempotency-Key"],
  })
);
// Compress larger JSON responses for both company and administration pages.
app.use(compression());
app.use(express.json());

// Return only the safe user fields; never return a password hash.
const publicUser = (user) => ({
  id: user.id,
  email: user.email,
  role: user.role,
  companyId: user.companyId,
});

// Restrict company users to their own company; admins may choose a company.
function resolveCompany(req, res) {
  const requested = req.query.companyId || req.body?.companyId;

  if (req.user.role === "ADMIN") return requested || null;

  if (requested && requested !== req.user.companyId) {
    res.status(403).json({
      success: false,
      error: "You are not authorized to access another company's data.",
    });
    return undefined;
  }

  return req.user.companyId;
}

// Validate inputs before calculating or saving an emissions record.
function validateInput(body) {
  const errors = {};
  const consumption = Number(body.consumption);

  if (!Number.isFinite(consumption) || consumption <= 0) {
    errors.consumption = "Consumption must be a valid positive number.";
  }
  try {
    const amount = decimal(body.consumption);
    if (amount.gt('999999999999') || amount.decimalPlaces() > 8) errors.consumption = 'Use up to 12 integer digits and 8 decimal places.';
  } catch { errors.consumption = 'Consumption must be a valid positive decimal.'; }
  if (!body.category || !VALID_UNITS[body.category]) {
    errors.category = "A supported emission category is required.";
  }
  if (!body.unit || !VALID_UNITS[body.category]?.includes(String(body.unit).trim())) {
    errors.unit = "The unit is not valid for the selected category.";
  }
  if (!body.facility?.trim()) errors.facility = "Facility is required.";
  if (!body.reportingPeriod?.trim()) errors.reportingPeriod = "Reporting period is required.";
  else if (!/^(Current Period|[1-9]\d{3}-(0[1-9]|1[0-2])|(?:January|February|March|April|May|June|July|August|September|October|November|December) [1-9]\d{3})$/.test(body.reportingPeriod.trim())) errors.reportingPeriod="Use YYYY-MM, Month YYYY, or Current Period.";
  else if (!/^(Current Period|[1-9]\d{3}-(0[1-9]|1[0-2])|(?:January|February|March|April|May|June|July|August|September|October|November|December) [1-9]\d{3})$/.test(body.reportingPeriod.trim())) errors.reportingPeriod="Use YYYY-MM, Month YYYY, or Current Period.";

  return errors;
}

// Shape a calculation result into the database record format.
function recordFromCalculation(calculation, companyId) {
  return {
    id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    companyId,
    date: new Date().toISOString(),
    activity: calculation.activity,
    scope: calculation.scope,
    category: calculation.category,
    quantity: `${calculation.input} ${calculation.unit}`,
    emissions:
      calculation.resultTonnes >= 1
        ? `${calculation.resultTonnesExact || calculation.resultTonnes} tCO2e`
        : `${calculation.resultKgExact || calculation.resultKg} kg CO2e`,
    status: calculation.source.startsWith("Built-in") ? "Needs Review" : "Pending",
    facility: calculation.facility,
    conversionFactor: calculation.conversionFactor,
    inputUnit: calculation.unit,
    isNew: true,
    calculationDetails: calculation,
  };
}

require("./services/notifications")(app);

// Public health check for Postman, deployment checks, and local testing.
app.get(["/health", "/api/health"], async (_req, res) => {
  try { await (await getDb()).query("SELECT 1"); res.json({ status: "healthy", service: "ecotrack-backend", database: "postgresql" }); }
  catch { res.status(503).json({status:"unavailable"}); }
});

// Login: verify credentials and return a signed access token.
app.post("/api/auth/login", createLoginLimiter({store: new (require('./middleware/postgresRateLimitStore').PostgresRateLimitStore)(getDb)}), async (req, res, next) => {
  try {
    if (typeof req.body?.email !== 'string' || typeof req.body?.password !== 'string' || req.body.email.length > 320 || req.body.password.length > 1024) {
      return res.status(400).json({ success: false, error: 'Enter a valid email and password.' });
    }
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (!email || !password) {
      return res.status(400).json({ success: false, error: "Email and password are required." });
    }

    const user = await findUserByEmail(email);
    if (!user || !verifyPassword(password, user.passwordHash)) {
      return res.status(401).json({ success: false, error: "Invalid email or password." });
    }

    if (user.role === "COMPANY_USER" && user.companyId) {
      const company = await findCompanyById(user.companyId);
      if (company && company.status === "Inactive") {
        return res.status(403).json({
          success: false,
          error: "This company account has been deactivated. Please contact an administrator.",
        });
      }
    }

    return res.json({ success: true, data: { user: publicUser(user), token: signToken(user) } });
  } catch (error) {
    return next(error);
  }
});

app.post('/api/auth/logout', (req,res,next) => requireAuth(req,res,next,{allowInactiveCompany:true}), async (req, res, next) => {
  try {
    await require('./services/authSessions').revokeSession(req.authToken, req.user.exp);
    res.json({ success: true, data: { signedOut: true } });
  } catch (error) { next(error); }
});

// Calculate an emission only; this route does not write to the database.
app.get('/api/source-references', (_req, res) => {
  res.json({ success: true, data: require('./data/source-references.json') });
});

app.post("/api/emissions/calculate", requireAuth, async (req, res) => {
  const errors = validateInput(req.body || {});
  if (Object.keys(errors).length) {
    return res.status(400).json({ success: false, error: "Validation error.", details: errors });
  }

  try {
    return res.json({ success: true, data: await calculateEmissions(req.body) });
  } catch (_error) {
    return res.status(400).json({ success: false, error: "Unable to calculate emissions. Check that an active factor exists for this category." });
  }
});

// Read-only history shares company dashboard aggregation and tenant resolution.
app.get('/api/emissions/history', requireAuth, async (req,res,next) => {
  const companyId=resolveCompany(req,res); if(companyId===undefined)return;
  try { res.json({success:true,data:await require('./services/emissionsHistory').monthlyHistory(await getDb(),companyId,req.query)}); }
  catch(error) { if(/month|range|bounds/.test(error.message)) return res.status(400).json({success:false,error:error.message}); next(error); }
});

// List saved records for the signed-in company, with optional query filters.
app.get("/api/emissions", requireAuth, async (req, res, next) => {
  try {
    const companyId = resolveCompany(req, res);
    if (companyId === undefined) return;

    const records = await getAllEmissions({ ...req.query, companyId });
    return res.json({ success: true, data: { records, total: records.length } });
  } catch (error) {
    if (/Date bounds/.test(error.message)) return res.status(400).json({success:false,error:error.message});
    return next(error);
  }
});

// Calculate and save a new emissions record for an authorized company.
app.post("/api/emissions", requireAuth, async (req, res, next) => {
  try {
    if (req.user.role === "ADMIN") {
      return res.status(403).json({
        success: false,
        error: "Forbidden: Admins are not permitted to add emissions data.",
      });
    }

    const companyId = resolveCompany(req, res);
    if (companyId === undefined) return;
    if (!companyId) {
      return res.status(400).json({ success: false, error: "CompanyId is required when creating an emission." });
    }
    if (!(await companyExists(companyId))) {
      return res.status(404).json({ success: false, error: "Company not found." });
    }

    const input = req.body?.input !== undefined
      ? { ...req.body, consumption: String(req.body.input).replace(/,/g, "") }
      : req.body;
    const errors = validateInput(input || {});
    if (Object.keys(errors).length) {
      return res.status(400).json({ success: false, error: "Validation error.", details: errors });
    }

    const calculation = await calculateEmissions(input);
    if (input.factorVersionId && String(input.factorVersionId) !== String(calculation.factorVersionId)) {
      return res.status(409).json({ success: false, error: "The emission factor changed after review. Recalculate and review before saving." });
    }
    const record = recordFromCalculation(calculation, companyId);
    await insertEmissionRecord(record, calculation);
    return res.status(201).json({
      success: true,
      message: "Emission record saved successfully.",
      data: { record, calculation },
    });
  } catch (error) {
    return next(error);
  }
});

// Update an existing emissions record for the authorized company (Company User only).
app.put("/api/emissions/:id", requireAuth, async (req, res, next) => {
  try {
    if (req.user.role === "ADMIN") {
      return res.status(403).json({
        success: false,
        error: "Forbidden: Admins are not permitted to edit emissions data.",
      });
    }

    const existing = await getEmissionById(req.params.id);
    if (!existing) {
      return res.status(404).json({ success: false, error: "Emissions record not found." });
    }

    if (existing.companyId !== req.user.companyId) {
      return res.status(403).json({
        success: false,
        error: "You are not authorized to modify another company's emissions.",
      });
    }

    const input = req.body?.input !== undefined
      ? { ...req.body, consumption: String(req.body.input).replace(/,/g, "") }
      : req.body;
    const errors = validateInput(input || {});
    if (Object.keys(errors).length) {
      return res.status(400).json({ success: false, error: "Validation error.", details: errors });
    }

    const calculation = await calculateEmissions(input);
    if (input.factorVersionId && String(input.factorVersionId) !== String(calculation.factorVersionId)) {
      return res.status(409).json({ success: false, error: "The emission factor changed after review. Recalculate and review before saving." });
    }
    const updatedRecord = await updateEmissionRecord(req.params.id, req.user.companyId, calculation);

    return res.json({
      success: true,
      message: "Emission record updated successfully.",
      data: { record: updatedRecord, calculation },
    });
  } catch (error) {
    return next(error);
  }
});

// Permanently delete an emissions record for the authorized company (Company User only).
app.delete("/api/emissions/:id", requireAuth, async (req, res, next) => {
  try {
    if (req.user.role === "ADMIN") {
      return res.status(403).json({
        success: false,
        error: "Forbidden: Admins are not permitted to delete emissions data.",
      });
    }

    const existing = await getEmissionById(req.params.id);
    if (!existing) {
      return res.status(404).json({ success: false, error: "Emissions record not found." });
    }

    if (existing.companyId !== req.user.companyId) {
      return res.status(403).json({
        success: false,
        error: "You are not authorized to delete another company's emissions.",
      });
    }

    await deleteEmissionRecord(req.params.id, req.user.companyId);
    return res.json({
      success: true,
      message: "Emissions record deleted successfully.",
    });
  } catch (error) {
    return next(error);
  }
});

// Build a category report for all, monthly, or yearly records.
app.get("/api/reports", requireAuth, async (req, res, next) => {
  try {
    const companyId = resolveCompany(req, res);
    if (companyId === undefined) return;
    if (!companyId) {
      return res.status(400).json({ success: false, error: "Admins must select a companyId for reports." });
    }
    if (!(await companyExists(companyId))) {
      return res.status(404).json({ success: false, error: "Company not found." });
    }

    const month = typeof req.query.month === "string" ? req.query.month : null;
    const year = typeof req.query.year === "string" ? req.query.year : null;
    if (month && !/^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month)) {
      return res.status(400).json({ success: false, error: "month must use YYYY-MM format." });
    }
    if (year && !/^[1-9]\d{3}$/.test(year)) {
      return res.status(400).json({ success: false, error: "year must use YYYY format." });
    }
    if (month && year) {
      return res.status(400).json({ success: false, error: "Specify either month or year, not both." });
    }

    const report = await getEmissionsReport(companyId, { month, year });
    const label = month || year || "All recorded periods";
    return res.json({
      success: true,
      data: {
        companyId,
        period: {
          from: month ? `${month}-01` : year ? `${year}-01-01` : null,
          to: month ? new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).toISOString().slice(0,10) : year ? `${year}-12-31` : null,
          label,
        },
        ...report,
      },
    });
  } catch (error) {
    return next(error);
  }
});

// Return dashboard totals and category/scope breakdowns for one company.
app.get("/api/dashboard", requireAuth, async (req, res, next) => {
  try {
    const companyId = resolveCompany(req, res);
    if (companyId === undefined) return;
    if (!companyId) {
      return res.status(400).json({ success: false, error: "Admins must select a companyId for the dashboard." });
    }
    if (!(await companyExists(companyId))) {
      return res.status(404).json({ success: false, error: "Company not found." });
    }

    const period = typeof req.query.period === "string" ? req.query.period.trim() : "Current Period";
    const range = typeof req.query.range === "string" ? req.query.range.trim().toUpperCase() : "6M";

    return res.json({ success: true, data: await getDashboardData(companyId, period, range) });
  } catch (error) {
    return next(error);
  }
});

app.get('/api/companies/current',requireAuth,async(req,res,next)=>{
 try{if(req.user.role!=='COMPANY_USER')return res.status(400).json({success:false,error:'Select a company in the administrator workspace.'});const company=await findCompanyById(req.user.companyId);if(!company)return res.status(404).json({success:false,error:'Company not found.'});res.json({success:true,data:company});}catch(e){next(e);}
});

// Return list of all registered companies (Admin-only).
app.get("/api/companies", requireAuth, requireAdmin, async (_req, res, next) => {
  try {
    const companies = await getAllCompanies();
    return res.json({ success: true, data: companies });
  } catch (error) {
    return next(error);
  }
});

// Register a new company and its initial company user (Admin-only).
app.post("/api/companies", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const name = String(req.body?.name || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");

    const errors = {};
    if (!name || name.length < 2) {
      errors.name = "Company name must be at least 2 characters.";
    }
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      errors.email = "A valid corporate email is required.";
    }
    if (!password || password.length < 6) {
      errors.password = "Password must be at least 6 characters.";
    }

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ success: false, error: "Validation error.", details: errors });
    }

    const existingCompany = await findCompanyByName(name);
    if (existingCompany) {
      return res.status(409).json({ success: false, error: "A company with this name already exists." });
    }

    const existingUser = await findUserByEmail(email);
    if (existingUser) {
      return res.status(409).json({ success: false, error: "A user with this email already exists." });
    }

    const passwordHash = hashPassword(password);
    const result = await createCompanyWithUser({ name, email, passwordHash });

    return res.status(201).json({
      success: true,
      message: "Company and user account created successfully.",
      data: {
        company: result.company,
        user: publicUser(result.user),
      },
    });
  } catch (error) {
    return next(error);
  }
});

// Update company name and/or primary user login email (Admin-only).
app.put("/api/companies/:id", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const companyId = req.params.id;
    const name = req.body?.name !== undefined ? String(req.body.name).trim() : undefined;
    const email = req.body?.email !== undefined ? String(req.body.email).trim().toLowerCase() : undefined;

    const errors = {};
    let monthlyEmissionsLimit;
    if (Object.prototype.hasOwnProperty.call(req.body || {}, 'monthlyEmissionsLimit')) {
      try { monthlyEmissionsLimit = validateLimit(req.body.monthlyEmissionsLimit); }
      catch (e) { errors.monthlyEmissionsLimit = e.message; }
    }
    if (name !== undefined && (!name || name.length < 2)) {
      errors.name = "Company name must be at least 2 characters.";
    }
    if (email !== undefined && (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
      errors.email = "A valid corporate email is required.";
    }

    if (Object.keys(errors).length > 0) {
      return res.status(400).json({ success: false, error: "Validation error.", details: errors });
    }

    const company = await findCompanyById(companyId);
    if (!company) {
      return res.status(404).json({ success: false, error: "Company not found." });
    }

    const result = await updateCompany({ companyId, name, email, monthlyEmissionsLimit });
    return res.json({
      success: true,
      message: "Company account updated successfully.",
      data: {
        id: result.company.id,
        name: result.company.name,
        status: result.company.status,
        monthlyEmissionsLimit: result.company.monthlyEmissionsLimit,
        userEmail: result.user?.email,
      },
    });
  } catch (error) {
    if (error.code === "DUPLICATE_EMAIL") {
      return res.status(409).json({ success: false, error: "This email is already registered." });
    }
    if (error.code === "DUPLICATE_NAME") {
      return res.status(409).json({ success: false, error: "A company with this name already exists." });
    }
    return next(error);
  }
});

// Permanently delete a company and its dependent records (Admin-only).
app.delete("/api/companies/:id", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    if (!await deleteCompany(req.params.id)) {
      return res.status(404).json({ success: false, error: "Company not found." });
    }
    return res.json({ success: true, data: { message: "Company deleted successfully." } });
  } catch (error) {
    if (error.code === "ARCHIVE_REQUIRED") return res.status(409).json({ success: false, error: error.message });
    return next(error);
  }
});

// Reset company primary user password (Admin-only).
app.post("/api/companies/:id/reset-password", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const companyId = req.params.id;
    const { newPassword, confirmPassword } = req.body || {};

    if (!newPassword || newPassword.length < 6) {
      return res.status(400).json({
        success: false,
        error: "New password must be at least 6 characters.",
      });
    }

    if (newPassword !== confirmPassword) {
      return res.status(400).json({
        success: false,
        error: "New password and confirmation do not match.",
      });
    }

    const company = await findCompanyById(companyId);
    if (!company) {
      return res.status(404).json({ success: false, error: "Company not found." });
    }

    const passwordHash = hashPassword(newPassword);
    await resetCompanyUserPassword({ companyId, passwordHash });

    return res.json({
      success: true,
      message: "Password reset successfully.",
    });
  } catch (error) {
    return next(error);
  }
});

// Activate or deactivate a company account (Admin-only).
app.post("/api/companies/:id/status", requireAuth, requireAdmin, async (req, res, next) => {
  try {
    const companyId = req.params.id;
    const status = String(req.body?.status || "").trim();

    if (status !== "Active" && status !== "Inactive") {
      return res.status(400).json({
        success: false,
        error: "Status must be either 'Active' or 'Inactive'.",
      });
    }

    const company = await findCompanyById(companyId);
    if (!company) {
      return res.status(404).json({ success: false, error: "Company not found." });
    }

    const updated = await setCompanyStatus({ companyId, status });
    return res.json({
      success: true,
      message: status === "Active" ? "Company reactivated successfully." : "Company deactivated successfully.",
      data: {
        id: updated.id,
        name: updated.name,
        status: updated.status,
      },
    });
  } catch (error) {
    return next(error);
  }
});

// ==========================================
// OFFSET MARKETPLACE & TRANSACTIONS API
// ==========================================

// Return offset projects catalog with optional filters and computed stats.
app.get(["/api/marketplace", "/api/marketplace/projects"], async (req, res, next) => {
  try {
    const category = typeof req.query.category === "string" ? req.query.category : undefined;
    const standard = typeof req.query.standard === "string" ? req.query.standard : undefined;
    const search = typeof req.query.search === "string" ? req.query.search : undefined;

    const data = await getAllProjects({ category, standard, search });
    return res.json({
      success: true,
      data,
    });
  } catch (error) {
    return next(error);
  }
});

// Return single offset project details by ID.
app.get("/api/marketplace/projects/:id", async (req, res, next) => {
  try {
    const project = await getProjectById(req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, error: "Project not found." });
    }
    return res.json({ success: true, data: project });
  } catch (error) {
    return next(error);
  }
});

// Atomic credit purchase; retirement evidence is a separate administrative operation.
// STRICT RBAC: Admins are FORBIDDEN from purchasing credits.
app.post("/api/marketplace/purchase", requireAuth, async (req, res, next) => {
  try {
    if (req.user.role === "ADMIN") {
      return res.status(403).json({
        success: false,
        error: "Forbidden: Admins are not permitted to purchase carbon credits.",
      });
    }

    const { projectId, quantityTCO2e } = req.body || {};
    const idempotencyKey=req.get('Idempotency-Key') || req.body?.idempotencyKey;
    if(typeof idempotencyKey!=='string' || !/^[A-Za-z0-9_.:-]{8,128}$/.test(idempotencyKey)) return res.status(400).json({success:false,error:'A unique idempotencyKey is required for each intended purchase. Reuse it when retrying the same request.'});
    if (typeof projectId !== 'string' || !projectId.trim() || projectId.length>64) {
      return res.status(400).json({ success: false, error: "Project ID is required." });
    }

    const qty = Number(quantityTCO2e);
    try { require('./services/precision').creditQuantity(quantityTCO2e); }
    catch (error) { return res.status(422).json({success:false,error:error.message}); }
    if (!Number.isFinite(qty) || qty <= 0) {
      return res.status(422).json({
        success: false,
        error: "Requested quantity must be a positive number.",
      });
    }

    const result = await purchaseCredits({
      companyId: req.user.companyId,
      projectId,
      quantityTCO2e,
      idempotencyKey,
    });

    return res.status(200).json({
      success: true,
      message: "Carbon credits purchased and transaction registered.",
      data: result,
    });
  } catch (error) {
    if(error.status===409 || error.status===400) return res.status(error.status).json({success:false,error:error.message});
    // If quantity exceeds available or validation error, return 422
    if (error.message && (error.message.includes("exceeds available") || error.message.includes("Project not found") || error.message.includes("positive number") || error.message.includes("not active"))) {
      return res.status(422).json({ success: false, error: error.message });
    }
    return next(error);
  }
});

// Return transaction ledger.
// COMPANY_USER: strictly their own company transactions.
// ADMIN: selected company transactions or all if no company selected.
app.get("/api/transactions", requireAuth, async (req, res, next) => {
  try {
    const companyId = resolveCompany(req, res);
    if (companyId === undefined) return;

    const status = typeof req.query.status === "string" ? req.query.status : undefined;
    const project = typeof req.query.project === "string" ? req.query.project : undefined;
    const search = typeof req.query.search === "string" ? req.query.search : undefined;

    const transactions = await getTransactions(companyId, { status, project, search });
    return res.json({
      success: true,
      data: {
        transactions,
        total: transactions.length,
      },
    });
  } catch (error) {
    return next(error);
  }
});

// Authorized purchase data / PDF are selected from the ledger, never client-supplied fields.
async function purchaseDocumentRow(req){
 const {rows}=await (await getDb()).query(`SELECT t.id,t.transaction_id,t.certificate_id,t.company_id,t.project_id,t.credits_tco2e::text,t.price_per_tonne::text,t.subtotal::text,t.service_fee::text,t.total_amount::text,t.status,t.created_at,COALESCE(t.document_snapshot->>'companyName',c.name) AS company_name,COALESCE(t.document_snapshot->>'projectName',p.name) AS project_name,COALESCE(t.document_snapshot->>'standard',p.standard) AS standard,COALESCE(t.document_snapshot->>'registryRef',p.registry_ref) AS registry_ref,COALESCE(t.document_snapshot->>'certificationEvidence',p.certification_evidence) AS certification_evidence,t.document_snapshot IS NOT NULL AS snapshot_preserved
 FROM transactions t JOIN companies c ON c.id=t.company_id JOIN offset_projects p ON p.id=t.project_id WHERE t.id=$1 AND ($2::text IS NULL OR t.company_id=$2)`,[req.params.id,req.user.role==='ADMIN'?null:req.user.companyId]);
 return rows[0];
}
app.get('/api/transactions/:id',requireAuth,async(req,res,next)=>{
 try{const row=await purchaseDocumentRow(req);if(!row)return res.status(404).json({success:false,error:'Purchase record not found for this account.'});res.json({success:true,data:row});}catch(e){next(e);}
});
app.get('/api/transactions/:id/document',requireAuth,async(req,res,next)=>{
 try{const row=await purchaseDocumentRow(req);if(!row)return res.status(404).json({success:false,error:'Purchase record not found for this account.'});
 const pdf=await require('./services/purchasePdf').purchasePdf(row);
 res.set({'Content-Type':'application/pdf','Content-Disposition':`attachment; filename="ecotrack-purchase-${row.id.replace(/[^A-Za-z0-9_-]/g,'')}.pdf"`,'Cache-Control':'no-store'}).send(pdf);
 }catch(e){next(e);}
});

// Return aggregated offset portfolio for a company.
app.get("/api/marketplace/portfolio", requireAuth, async (req, res, next) => {
  try {
    const companyId = resolveCompany(req, res);
    if (companyId === undefined) return;
    if (!companyId) {
      return res.status(400).json({ success: false, error: "Admins must select a companyId for portfolio view." });
    }

    const portfolio = await getCompanyPortfolio(companyId);
    return res.json({
      success: true,
      data: portfolio,
    });
  } catch (error) {
    return next(error);
  }
});

// Consistent fallback responses for unknown routes and unexpected errors.
require("./services/adminRoutes")(app);

app.use((_req, res) => res.status(404).json({ success: false, error: "Route not found." }));
app.use((error, _req, res, _next) => {
  console.error("Backend error:", error.message);
  res.status(500).json({ success: false, error: "Unexpected server error." });
});

// Verify the schema, seed demo users, then start the HTTP server.
async function start() {
  if (production && !allowedOrigins.size) throw new Error('Configure an HTTPS FRONTEND_URL.');
  if (production && (process.env.SEED_DEMO_USERS === 'true' || process.env.SEED_DEMO_PROJECTS === 'true')) {
    throw new Error('Disable demo seeding on hosted services.');
  }
  await initDb();
  const password = process.env.SEED_PASSWORD || "EcoTrackDemo!2026";
  if (process.env.SEED_DEMO_USERS === "true") await seedUsers([
    { id: "usr-admin-david", email: "admin@ecotrack.test", passwordHash: hashPassword(password), role: "ADMIN", companyId: null },
    { id: "usr-company-a", email: "companya@ecotrack.test", passwordHash: hashPassword(password), role: "COMPANY_USER", companyId: "company-a" },
    { id: "usr-company-b", email: "companyb@ecotrack.test", passwordHash: hashPassword(password), role: "COMPANY_USER", companyId: "company-b" },
  ]);
  app.listen(PORT, () => console.log(`EcoTrack backend listening on port ${PORT}`));
}

if (require.main === module) {
  start().catch((error) => {
    console.error("Backend startup failed:", error.message);
    process.exit(1);
  });
}

module.exports = { app, start, VALID_UNITS };
