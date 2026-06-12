const express = require('express');
const fs = require('fs').promises;
const path = require('path');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'reports.json');
const METRICS_FILE = path.join(__dirname, 'metrics.json');

app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname)));

const DEFAULT_METRICS = {
  totalVisits: 0,
  totalSubmissions: 0,
  awarenessPageVisits: 0
};

async function readMetrics() {
  try {
    const raw = await fs.readFile(METRICS_FILE, 'utf8');
    const data = JSON.parse(raw || '{}');
    return { ...DEFAULT_METRICS, ...data };
  } catch (e) {
    return { ...DEFAULT_METRICS };
  }
}

async function writeMetrics(metrics) {
  await fs.writeFile(METRICS_FILE, JSON.stringify(metrics, null, 2), 'utf8');
}

async function incrementMetric(key) {
  const metrics = await readMetrics();
  metrics[key] = (metrics[key] || 0) + 1;
  await writeMetrics(metrics);
  return metrics;
}

app.post('/api/report', async (req, res) => {
  try {
    const { reporterEmail, suspiciousUrl, suspiciousMessage } = req.body;
    const report = {
      id: Date.now(),
      reporterEmail: reporterEmail || null,
      suspiciousUrl: suspiciousUrl || null,
      suspiciousMessage: suspiciousMessage || null,
      receivedAt: new Date().toISOString()
    };

    // Ensure the data file exists and is an array
    let data = [];
    try {
      const raw = await fs.readFile(DATA_FILE, 'utf8');
      data = JSON.parse(raw || '[]');
      if (!Array.isArray(data)) data = [];
    } catch (e) {
      // file might not exist; we'll create it
      data = [];
    }

    data.push(report);
    await fs.writeFile(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');

    res.json({ success: true, reportId: report.id });
  } catch (err) {
    console.error('Failed to save report', err);
    res.status(500).json({ success: false, error: 'Failed to save report' });
  }
});

app.get('/api/reports', async (req, res) => {
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    const data = JSON.parse(raw || '[]');
    res.json({ success: true, reports: data });
  } catch (e) {
    res.json({ success: true, reports: [] });
  }
});

app.get('/api/metrics', async (req, res) => {
  try {
    const [metrics, rawReports] = await Promise.all([
      readMetrics(),
      fs.readFile(DATA_FILE, 'utf8').catch(() => '[]')
    ]);

    const reports = JSON.parse(rawReports || '[]');
    const totalVisits = metrics.totalVisits;
    const totalSubmissions = metrics.totalSubmissions;
    const reportingCount = Array.isArray(reports) ? reports.length : 0;
    const awarenessPageVisits = metrics.awarenessPageVisits;
    const clickThroughRate = totalVisits > 0 ? Number(((totalSubmissions / totalVisits) * 100).toFixed(1)) : 0;

    res.json({
      success: true,
      metrics: {
        totalVisits,
        totalSubmissions,
        reportingCount,
        awarenessPageVisits,
        clickThroughRate
      }
    });
  } catch (e) {
    console.error('Failed to load metrics', e);
    res.status(500).json({ success: false, error: 'Failed to load metrics' });
  }
});

app.post('/api/visit', async (req, res) => {
  try {
    const metrics = await incrementMetric('totalVisits');
    res.json({ success: true, metrics });
  } catch (e) {
    console.error('Failed to increment visit', e);
    res.status(500).json({ success: false, error: 'Failed to increment visit' });
  }
});

app.post('/api/submit-credential', async (req, res) => {
  try {
    const metrics = await incrementMetric('totalSubmissions');
    res.json({ success: true, metrics });
  } catch (e) {
    console.error('Failed to count credential submission', e);
    res.status(500).json({ success: false, error: 'Failed to count credential submission' });
  }
});

app.post('/api/awareness', async (req, res) => {
  try {
    const metrics = await incrementMetric('awarenessPageVisits');
    res.json({ success: true, metrics });
  } catch (e) {
    console.error('Failed to count awareness visit', e);
    res.status(500).json({ success: false, error: 'Failed to count awareness visit' });
  }
});

app.listen(PORT, () => {
  console.log(`Phishing report server listening on http://localhost:${PORT}`);
});
