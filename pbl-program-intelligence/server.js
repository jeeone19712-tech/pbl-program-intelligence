const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const path = require('path');
const { query, getDbType } = require('./db');
const { classifyRisk, explainRisk, generateDeterministicDiscussionPoints } = require('./riskEngine');

const app = express();

// Security: Helmet for HTTP response security headers
app.use(
  helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'", "'unsafe-inline'"],
        styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
        fontSrc: ["'self'", 'https://fonts.gstatic.com'],
        imgSrc: ["'self'", 'data:', 'blob:', 'http:', 'https:'],
        connectSrc: ["'self'", 'http://localhost:5050', 'http://127.0.0.1:5050']
      }
    },
    crossOriginEmbedderPolicy: false
  })
);

// Security: Rate limiting to prevent DoS attacks on APIs
const apiLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 1000, // Limit each IP to 1000 requests per window
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: 'Too many requests from this IP, please try again later.' }
});

app.use('/api/', apiLimiter);

// Security: Controlled CORS configuration
const allowedOrigins = process.env.ALLOWED_ORIGINS
  ? process.env.ALLOWED_ORIGINS.split(',')
  : ['http://localhost:5050', 'http://localhost:5173', 'http://127.0.0.1:5050', 'http://127.0.0.1:5173'];

app.use(
  cors({
    origin: function (origin, callback) {
      // Allow requests with no origin (like mobile apps, curl, or same-origin static files)
      if (!origin || allowedOrigins.indexOf(origin) !== -1 || process.env.NODE_ENV !== 'production') {
        callback(null, true);
      } else {
        callback(new Error('Blocked by CORS policy'));
      }
    },
    methods: ['GET', 'POST', 'PATCH'],
    credentials: true
  })
);

app.use(express.json({ limit: '1mb' }));

// Serve static evidence images from candidate package
const imagesDir = path.join(__dirname, '..', 'candidate_package', '03_Grant_Reporting_Evidence', 'images');
app.use('/evidence-images', express.static(imagesDir));

// Serve Frontend static build
const publicDir = path.join(__dirname, 'public');
app.use(express.static(publicDir));

/**
 * Health & Config check
 */
app.get('/api/health', (req, res) => {
  res.json({
    status: 'online',
    database: getDbType(),
    environment: process.env.NODE_ENV || 'development',
    timestamp: new Date().toISOString()
  });
});

/**
 * Filter Options (Months, Districts, Blocks, Classes, Subjects)
 */
app.get('/api/filters', async (req, res) => {
  try {
    const monthsRes = await query('SELECT DISTINCT reporting_month FROM pbl_school_responses ORDER BY reporting_month ASC');
    const districtsRes = await query('SELECT DISTINCT district_name FROM pbl_school_responses ORDER BY district_name ASC');
    const blocksRes = await query('SELECT DISTINCT block_details, district_name FROM pbl_school_responses ORDER BY block_details ASC');
    const grantsRes = await query('SELECT DISTINCT grant_id, donor, grant_name FROM grant_profiles ORDER BY grant_id ASC');

    res.json({
      months: monthsRes.rows.map(r => r.reporting_month),
      districts: districtsRes.rows.map(r => r.district_name),
      blocks: blocksRes.rows.map(r => ({ block: r.block_details, district: r.district_name })),
      classes: ['Class 6', 'Class 7', 'Class 8', 'Classes 6, 7 and 8'],
      subjects: ['Math and Science', 'Science', 'Math'],
      grants: grantsRes.rows
    });
  } catch (err) {
    console.error('Error fetching filters:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * Core Program Review Analytics
 * Uses strictly parameterized SQL queries to prevent SQL injection
 */
app.get('/api/analytics', async (req, res) => {
  try {
    const { month = '2025-09', district, block, grade, subject } = req.query;

    const allMonths = ['2025-07', '2025-08', '2025-09'];
    const currentMonthIdx = allMonths.indexOf(month);
    const prevMonth = currentMonthIdx > 0 ? allMonths[currentMonthIdx - 1] : null;

    function buildFilter(m) {
      let conditions = ['reporting_month = $' + 1];
      let params = [m];
      let pIdx = 2;

      if (district) {
        conditions.push(`district_name = $${pIdx++}`);
        params.push(String(district).trim());
      }
      if (block) {
        conditions.push(`block_details = $${pIdx++}`);
        params.push(String(block).trim());
      }
      if (grade) {
        conditions.push(`conducted_classes LIKE $${pIdx++}`);
        params.push(`%${String(grade).trim()}%`);
      }
      if (subject) {
        conditions.push(`subjects LIKE $${pIdx++}`);
        params.push(`%${String(subject).trim()}%`);
      }
      return { where: conditions.join(' AND '), params };
    }

    // Current Month Metrics
    const currFilter = buildFilter(month);
    const currSql = `
      SELECT
        COUNT(*) as total_schools,
        SUM(CASE WHEN pbl_conducted = true THEN 1 ELSE 0 END) as participating_schools,
        SUM(CASE WHEN evidence_submitted = true THEN 1 ELSE 0 END) as schools_with_evidence,
        SUM(derived_total_enrollment) as total_enrollment,
        SUM(derived_total_attendance) as total_attendance
      FROM pbl_school_responses
      WHERE ${currFilter.where}
    `;
    const currRes = await query(currSql, currFilter.params);
    const row = currRes.rows[0];

    const totalSchools = parseInt(row.total_schools || 0);
    const participatingSchools = parseInt(row.participating_schools || 0);
    const schoolsWithEvidence = parseInt(row.schools_with_evidence || 0);
    const totalEnrollment = parseInt(row.total_enrollment || 0);
    const totalAttendance = parseInt(row.total_attendance || 0);

    const participationRate = totalSchools > 0 ? participatingSchools / totalSchools : 0;
    const evidenceRate = totalSchools > 0 ? schoolsWithEvidence / totalSchools : 0;
    const attendanceRate = totalEnrollment > 0 ? totalAttendance / totalEnrollment : 0;

    // Previous Month Metrics for MoM
    let momParticipation = 0;
    let momEvidence = 0;
    let momAttendance = 0;

    if (prevMonth) {
      const prevFilter = buildFilter(prevMonth);
      const prevSql = `
        SELECT
          COUNT(*) as total_schools,
          SUM(CASE WHEN pbl_conducted = true THEN 1 ELSE 0 END) as participating_schools,
          SUM(CASE WHEN evidence_submitted = true THEN 1 ELSE 0 END) as schools_with_evidence,
          SUM(derived_total_enrollment) as total_enrollment,
          SUM(derived_total_attendance) as total_attendance
        FROM pbl_school_responses
        WHERE ${prevFilter.where}
      `;
      const prevRes = await query(prevSql, prevFilter.params);
      const pRow = prevRes.rows[0];
      const pTotal = parseInt(pRow.total_schools || 0);
      const pPart = parseInt(pRow.participating_schools || 0);
      const pEvid = parseInt(pRow.schools_with_evidence || 0);
      const pEnr = parseInt(pRow.total_enrollment || 0);
      const pAtt = parseInt(pRow.total_attendance || 0);

      const pPartRate = pTotal > 0 ? pPart / pTotal : 0;
      const pEvidRate = pTotal > 0 ? pEvid / pTotal : 0;
      const pAttRate = pEnr > 0 ? pAtt / pEnr : 0;

      momParticipation = participationRate - pPartRate;
      momEvidence = evidenceRate - pEvidRate;
      momAttendance = attendanceRate - pAttRate;
    }

    const participationExpl = explainRisk('PBL Participation Rate', participationRate, 0.75, prevMonth ? momParticipation : null);
    const evidenceExpl = explainRisk('Evidence Submission Rate', evidenceRate, 0.75, prevMonth ? momEvidence : null);
    const attendanceExpl = explainRisk('Student Attendance Rate', attendanceRate, 0.75, prevMonth ? momAttendance : null);

    // Monthly Trend Data
    const trendSql = `
      SELECT
        reporting_month,
        COUNT(*) as total_schools,
        SUM(CASE WHEN pbl_conducted = true THEN 1 ELSE 0 END) as participating_schools,
        SUM(CASE WHEN evidence_submitted = true THEN 1 ELSE 0 END) as schools_with_evidence,
        SUM(derived_total_enrollment) as total_enrollment,
        SUM(derived_total_attendance) as total_attendance
      FROM pbl_school_responses
      GROUP BY reporting_month
      ORDER BY reporting_month ASC
    `;
    const trendRes = await query(trendSql);
    const trends = trendRes.rows.map(t => {
      const tot = parseInt(t.total_schools);
      const part = parseInt(t.participating_schools);
      const evid = parseInt(t.schools_with_evidence);
      const enr = parseInt(t.total_enrollment);
      const att = parseInt(t.total_attendance);
      return {
        month: t.reporting_month,
        totalSchools: tot,
        participatingSchools: part,
        participationRate: tot > 0 ? part / tot : 0,
        schoolsWithEvidence: evid,
        evidenceRate: tot > 0 ? evid / tot : 0,
        attendanceRate: enr > 0 ? att / enr : 0
      };
    });

    // District Performance Ranking
    const districtSql = `
      SELECT
        district_name,
        COUNT(*) as total_schools,
        SUM(CASE WHEN pbl_conducted = true THEN 1 ELSE 0 END) as participating_schools,
        SUM(CASE WHEN evidence_submitted = true THEN 1 ELSE 0 END) as schools_with_evidence,
        SUM(derived_total_enrollment) as total_enrollment,
        SUM(derived_total_attendance) as total_attendance
      FROM pbl_school_responses
      WHERE reporting_month = $1
      GROUP BY district_name
    `;
    const districtRes = await query(districtSql, [month]);
    const districts = districtRes.rows.map(d => {
      const tot = parseInt(d.total_schools);
      const part = parseInt(d.participating_schools);
      const evid = parseInt(d.schools_with_evidence);
      const pRate = tot > 0 ? part / tot : 0;
      const eRate = tot > 0 ? evid / tot : 0;
      return {
        district_name: d.district_name,
        total_schools: tot,
        participating_schools: part,
        participation_rate: pRate,
        schools_with_evidence: evid,
        evidence_rate: eRate,
        risk_status: classifyRisk(eRate)
      };
    }).sort((a, b) => b.evidence_rate - a.evidence_rate);

    // Block Performance Ranking
    let blockFilterClause = 'WHERE reporting_month = $1';
    let blockParams = [month];
    if (district) {
      blockFilterClause += ' AND district_name = $2';
      blockParams.push(district);
    }
    const blockSql = `
      SELECT
        block_details,
        district_name,
        COUNT(*) as total_schools,
        SUM(CASE WHEN pbl_conducted = true THEN 1 ELSE 0 END) as participating_schools,
        SUM(CASE WHEN evidence_submitted = true THEN 1 ELSE 0 END) as schools_with_evidence
      FROM pbl_school_responses
      ${blockFilterClause}
      GROUP BY block_details, district_name
    `;
    const blockRes = await query(blockSql, blockParams);
    const blocks = blockRes.rows.map(b => {
      const tot = parseInt(b.total_schools);
      const part = parseInt(b.participating_schools);
      const evid = parseInt(b.schools_with_evidence);
      const pRate = tot > 0 ? part / tot : 0;
      const eRate = tot > 0 ? evid / tot : 0;
      return {
        block_details: b.block_details,
        district_name: b.district_name,
        total_schools: tot,
        participating_schools: part,
        participation_rate: pRate,
        schools_with_evidence: evid,
        evidence_rate: eRate,
        risk_status: classifyRisk(eRate)
      };
    }).sort((a, b) => b.evidence_rate - a.evidence_rate);

    const kpis = {
      totalSchools,
      participatingSchools,
      schoolsWithEvidence,
      totalEnrollment,
      totalAttendance,
      participationRate,
      evidenceRate,
      attendanceRate,
      participationRatePct: (participationRate * 100).toFixed(1) + '%',
      evidenceRatePct: (evidenceRate * 100).toFixed(1) + '%',
      attendanceRatePct: (attendanceRate * 100).toFixed(1) + '%',
      momParticipation,
      momEvidence,
      momAttendance
    };

    const discussionPoints = generateDeterministicDiscussionPoints(
      kpis,
      { highPerformers: districts.slice(0, 5), lowPerformers: [...districts].reverse().slice(0, 5) },
      { highPerformers: blocks.slice(0, 5), lowPerformers: [...blocks].reverse().slice(0, 5) }
    );

    res.json({
      selectedMonth: month,
      filters: { district, block, grade, subject },
      kpis: {
        ...kpis,
        participationRisk: participationExpl,
        evidenceRisk: evidenceExpl,
        attendanceRisk: attendanceExpl
      },
      trends,
      districts: {
        all: districts,
        top: districts.slice(0, 5),
        bottom: [...districts].reverse().slice(0, 5)
      },
      blocks: {
        all: blocks,
        top: blocks.slice(0, 5),
        bottom: [...blocks].reverse().slice(0, 5)
      },
      discussionPoints
    });
  } catch (err) {
    console.error('Error computing analytics:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * Grant Reporting Assistant API
 */
app.get('/api/grant-assistant', async (req, res) => {
  try {
    const { grant_id = 'GRANT_AA_2025', month = '2025-08' } = req.query;

    const financeRes = await query(
      `SELECT * FROM grant_profiles WHERE grant_id = $1 AND reporting_month = $2`,
      [grant_id, month]
    );

    const perfRes = await query(
      `SELECT * FROM grant_performance_reports WHERE grant_id = $1 AND reporting_month = $2`,
      [grant_id, month]
    );

    const evidenceRes = await query(
      `SELECT * FROM evidence_media_records WHERE grant_id = $1 AND reporting_month = $2`,
      [grant_id, month]
    );

    const finance = financeRes.rows[0] || null;
    const perf = perfRes.rows[0] || null;
    const evidence = evidenceRes.rows;

    let groundedNarrative = '';
    const factsUsed = [];

    if (finance && perf) {
      const utilPct = (parseFloat(finance.cumulative_utilization_rate) * 100).toFixed(1);
      const compPct = (parseFloat(perf.pbl_completion_rate) * 100).toFixed(1);
      const evidPct = (parseFloat(perf.evidence_submission_rate) * 100).toFixed(1);
      const attPct = (parseFloat(perf.attendance_rate) * 100).toFixed(1);

      factsUsed.push(
        `Grant: ${finance.grant_name} (${finance.grant_id}) for ${finance.donor}`,
        `Reporting Cycle: ${month} (End Date: ${perf.period_end_date})`,
        `Covered Districts: ${finance.covered_districts}`,
        `Budget Line: ${finance.budget_line} with Approved Budget: ${finance.approved_budget_units} units`,
        `Cumulative Utilization: ${finance.cumulative_utilized_units} units (${utilPct}%)`,
        `School Reach: ${perf.schools_completed_pbl} of ${perf.sampled_school_records} schools completed PBL (${compPct}%)`,
        `Evidence Submission: ${perf.schools_with_evidence} schools submitted verified evidence (${evidPct}%)`,
        `Student Participation: ${perf.total_attendance} attendees of ${perf.total_enrollment} enrolled (${attPct}%)`,
        `Linked Media Assets: ${evidence.length} verified image/news artifacts indexed`
      );

      groundedNarrative = `### Executive Grant Progress Summary: ${finance.grant_name} (${month})

**1. Strategic Scope & Geography**
Supported by **${finance.donor}**, the initiative focuses on empowering experiential learning across districts: *${finance.covered_districts}*. During the **${month}** reporting period, the program maintained active implementation under status **${perf.report_status}**.

**2. Programmatic Milestones & Implementation Evidence**
- **School Engagement:** Out of ${perf.sampled_school_records} target schools, **${perf.schools_completed_pbl} schools (${compPct}%)** successfully conducted and completed their monthly Project-Based Learning modules.
- **Evidence Verification:** **${perf.schools_with_evidence} schools (${evidPct}%)** compiled and submitted verified evidence portfolios containing photo documentation and student journals.
- **Student Attendance:** A total of **${perf.total_attendance}** student attendances were registered across core PBL Science and Math sessions out of **${perf.total_enrollment}** enrolled learners (**${attPct}% attendance rate**).
- **Milestone Highlight:** ${perf.milestone_summary}

**3. Financial Stewardship & Resource Utilization**
- Approved Budget Allocation: **${finance.approved_budget_units} units** under budget line *${finance.budget_line}*.
- Monthly Utilization: **${finance.monthly_utilized_units} units** deployed during this cycle.
- Cumulative Utilization: **${finance.cumulative_utilized_units} units** reaching a **${utilPct}%** burn rate.
- Financial Notes: ${finance.finance_note}

**4. Verified Evidence & Media Documentation**
The progress cited above is corroborated by ${evidence.length} cataloged visual and press artifacts:
${evidence.map((e, idx) => `${idx + 1}. **[${e.record_type.toUpperCase()}] ${e.title}** (${e.district}): ${e.summary_or_caption} *(File: ${e.file_name})*`).join('\n')}

**5. Operational Risk Assessment**
The overall grant implementation risk is currently rated as **${perf.risk_status}**. Program leads are directing proactive coaching sessions to districts with lower evidence yields to guarantee 100% compliance prior to the next donor milestone.`;
    }

    res.json({
      grant_id,
      month,
      finance,
      performance: perf,
      evidence,
      factsUsed,
      narrative: groundedNarrative,
      aiMode: 'deterministic_grounded_fallback'
    });
  } catch (err) {
    console.error('Error fetching grant assistant data:', err);
    res.status(500).json({ error: 'Internal server error' });
  }
});

/**
 * Action Items API
 */
app.get('/api/actions', async (req, res) => {
  try {
    const actionsRes = await query('SELECT * FROM program_action_items ORDER BY id DESC');
    res.json(actionsRes.rows);
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.post('/api/actions', async (req, res) => {
  try {
    const { title, description, target_type, target_name, owner, priority, status = 'Open', due_date, linked_metric } = req.body;
    
    // Basic sanitization
    if (!title || !owner) {
      return res.status(400).json({ error: 'Title and Owner are required fields.' });
    }

    const insertRes = await query(
      `INSERT INTO program_action_items (title, description, target_type, target_name, owner, priority, status, due_date, linked_metric)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING *`,
      [
        String(title).slice(0, 255),
        description ? String(description).slice(0, 1000) : '',
        String(target_type || 'District'),
        String(target_name || ''),
        String(owner).slice(0, 100),
        String(priority || 'High'),
        String(status || 'Open'),
        due_date || null,
        linked_metric ? String(linked_metric).slice(0, 100) : ''
      ]
    );
    res.json({ success: true, item: insertRes.rows[0] });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

app.patch('/api/actions/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    await query('UPDATE program_action_items SET status = $1 WHERE id = $2', [status, parseInt(id)]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Internal server error' });
  }
});

// Single Page Application Fallback Route (compatible with Express 5 / path-to-regexp v8)
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/evidence-images') && !req.path.startsWith('/assets')) {
    return res.sendFile(path.join(publicDir, 'index.html'));
  }
  next();
});

const PORT = process.env.PORT || 5050;
if (process.env.NODE_ENV !== 'test' && !process.env.VERCEL) {
  app.listen(PORT, () => {
    console.log(`[Server] PBL Program Intelligence Platform secured and running on port ${PORT}`);
  });
}

module.exports = app;
